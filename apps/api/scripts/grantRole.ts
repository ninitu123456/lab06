/** Gán vai trò cho một tài khoản đã đăng nhập ít nhất 1 lần: `npm run role:grant -- <email hoặc uid> moderator` */
import { z } from 'zod';
import { createDatabase } from '../src/lib/prisma.js';
import { ROLES, type RoleName } from '../src/lib/roles.js';
import { createPrismaUserRepository } from '../src/repositories/userRepository.js';

const roleNames = Object.keys(ROLES) as [RoleName, ...RoleName[]];
const args = z.tuple([z.string().min(1), z.enum(roleNames)]).safeParse(process.argv.slice(2));
const url = process.env.DATABASE_URL;

if (!args.success || !url) {
  process.stderr.write(
    args.success ? 'DATABASE_URL is not set\n' : `Usage: npm run role:grant -- <email|uid> <${roleNames.join('|')}>\n`,
  );
  process.exitCode = 1;
} else {
  const [account, role] = args.data;
  const db = createDatabase(url);
  try {
    const matches = await db.user.findMany({
      where: { OR: [{ firebaseUid: account }, { email: account }] },
      select: { firebaseUid: true },
      take: 2,
    });
    if (matches.length !== 1) {
      // Email không phải khoá duy nhất: trùng thì bắt buộc dùng uid, không đoán.
      throw new Error(matches.length === 0 ? 'No such user: sign in to the app once first' : 'Ambiguous email: use the uid');
    }
    await createPrismaUserRepository(db).grantRole(matches[0]!.firebaseUid, role);
    process.stdout.write(`Granted ${role}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

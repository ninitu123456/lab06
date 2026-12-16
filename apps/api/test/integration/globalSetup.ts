import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';
import { createDatabase } from '../../src/lib/prisma.js';

/** Dựng lại database test từ đầu bằng chính các migration sẽ chạy ở production. */
export default async function setup(project: TestProject) {
  const url = new URL(String(project.config.env.DATABASE_URL));
  const name = url.pathname.slice(1);
  // Database này bị xoá mỗi lần chạy: tên không kết thúc bằng _test thì có thể là dữ liệu thật.
  if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error(`Refusing to reset "${name}": the name must end with _test`);

  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const admin = createDatabase(adminUrl.href);
  try {
    // Tên database không truyền được dưới dạng tham số; đã được kiểm tra bằng regex ở trên.
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await admin.$disconnect();
  }
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: 'pipe',
  });
}

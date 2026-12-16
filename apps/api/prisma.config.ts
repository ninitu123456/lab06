import { defineConfig } from 'prisma/config';

// Prisma 7 không tự đọc .env: các script db:* nạp file bằng `node --env-file-if-exists`.
// `prisma generate` không cần database nên không bắt buộc có DATABASE_URL (CI, máy mới clone).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DATABASE_URL ?? '' },
});

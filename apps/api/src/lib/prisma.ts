import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export type Database = PrismaClient;

/** Prisma 7 nói chuyện với PostgreSQL qua driver `pg`; hết giờ kết nối thì báo lỗi thay vì treo request. */
export function createDatabase(connectionString: string): Database {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000, max: 10 }),
  });
}

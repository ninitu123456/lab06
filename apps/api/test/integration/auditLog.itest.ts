import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/lib/prisma.js';
import { createPrismaAuditLogRepository, type AuditEntry } from '../../src/repositories/auditLogRepository.js';

const db = createDatabase(process.env.DATABASE_URL!);
const audit = createPrismaAuditLogRepository(db);
afterAll(() => db.$disconnect());

// Không dọn bảng giữa các test: không dọn được. Mỗi test dùng targetId riêng.
const entry = (over: Partial<AuditEntry> = {}): AuditEntry => ({
  correlationId: randomUUID(),
  targetId: randomUUID(),
  targetType: 'post',
  action: 'verify',
  outcome: 'requested',
  actorUid: 'uid-mod',
  ...over,
});

describe('moderation_audit_log is append-only in PostgreSQL itself', () => {
  it.each([
    ['UPDATE', `UPDATE moderation_audit_log SET actor_uid = 'someone-else'`],
    ['DELETE', 'DELETE FROM moderation_audit_log'],
    ['TRUNCATE', 'TRUNCATE moderation_audit_log'],
  ])('rejects a raw %s and keeps the row', async (operation, sql) => {
    const row = entry();
    await audit.append(row);
    await expect(db.$executeRawUnsafe(sql)).rejects.toThrow(
      `moderation_audit_log is append-only: ${operation} is not allowed`,
    );
    expect(await audit.listByTarget(row.targetId, 10)).toMatchObject([row]);
  });

  it('rejects changes through the Prisma model API as well', async () => {
    const row = entry();
    await audit.append(row);
    const where = { targetId: row.targetId };
    await expect(db.moderationAuditLog.updateMany({ where, data: { reason: 'sửa' } })).rejects.toThrow(/append-only/);
    await expect(db.moderationAuditLog.deleteMany({ where })).rejects.toThrow(/append-only/);
  });
});

describe('audit log repository', () => {
  it('stores SQL in user input as plain data (parameterised INSERT)', async () => {
    const reason = `'); DROP TABLE moderation_audit_log; --`;
    const row = entry({ reason });
    await audit.append(row);
    expect(await audit.listByTarget(row.targetId, 10)).toMatchObject([{ reason }]);
  });

  it('lists the history of one target, newest first', async () => {
    const row = entry();
    await audit.append(row);
    await audit.append({ ...row, outcome: 'completed' });
    expect((await audit.listByTarget(row.targetId, 10)).map((item) => item.outcome)).toEqual(['completed', 'requested']);
  });

  it('allows one result per review, never both completed and failed', async () => {
    const row = entry();
    await audit.append(row);
    await audit.append({ ...row, outcome: 'completed' });
    await expect(audit.append({ ...row, outcome: 'failed' })).rejects.toThrow();
  });

  it('finds reviews that were requested but never finished', async () => {
    const stuck = entry();
    const finished = entry();
    await audit.append(stuck);
    await audit.append(finished);
    await audit.append({ ...finished, outcome: 'completed' });
    const ids = (await audit.listUnfinished(new Date(Date.now() + 60_000))).map((item) => item.correlationId);
    expect(ids).toContain(stuck.correlationId);
    expect(ids).not.toContain(finished.correlationId);
    expect(await audit.listUnfinished(new Date(0))).toEqual([]);
  });

  it('answers a history query from the (target_id, action_timestamp) index', async () => {
    // Nhật ký không xoá được dòng nào, nên dữ liệu mẫu phải được rollback: để lại 5000 dòng dở dang sẽ làm
    // `reconcile` trong moderation.itest.ts quá hạn khi file đó chạy sau file này.
    let text = '';
    const undo = new Error('rollback');
    const run = db.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO moderation_audit_log (correlation_id, target_id, target_type, action, outcome, actor_uid)
        SELECT gen_random_uuid(), 'bulk-' || n, 'post', 'verify', 'requested', 'uid-bulk' FROM generate_series(1, 5000) AS n`;
      await tx.$executeRaw`ANALYZE moderation_audit_log`;
      const plan = await tx.$queryRaw<Record<string, string>[]>`
        EXPLAIN SELECT * FROM moderation_audit_log WHERE target_id = 'bulk-42' ORDER BY action_timestamp DESC LIMIT 20`;
      text = plan.map((line) => line['QUERY PLAN']).join('\n');
      throw undo;
    });
    await expect(run).rejects.toBe(undo);
    expect(text).toContain('moderation_audit_log_target_id_action_timestamp_idx');
    expect(text).not.toContain('Seq Scan');
  });
});

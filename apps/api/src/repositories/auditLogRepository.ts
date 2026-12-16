import type { AuditOutcome, ModerationAction } from '../generated/prisma/enums.js';
import type { Database } from '../lib/prisma.js';

export interface AuditEntry {
  /** Nối dòng `requested` với dòng kết quả của cùng một lần kiểm duyệt. */
  correlationId: string;
  targetId: string;
  targetType: 'post';
  action: ModerationAction;
  outcome: AuditOutcome;
  actorUid: string;
  reason?: string;
}
export interface AuditRecord extends AuditEntry {
  actionTimestamp: Date;
}

/** Chỉ có ghi thêm và đọc. Không có hàm sửa hay xoá, và database cũng từ chối hai việc đó. */
export interface AuditLogRepository {
  append(entry: AuditEntry): Promise<void>;
  listByTarget(targetId: string, limit: number): Promise<AuditRecord[]>;
  /** Các lần kiểm duyệt đã ghi ý định nhưng chưa có kết quả (server sập giữa chừng). */
  listUnfinished(before: Date): Promise<AuditRecord[]>;
}

const toRecord = (row: Omit<AuditRecord, 'reason' | 'targetType'> & { reason: string | null }): AuditRecord => ({
  correlationId: row.correlationId,
  targetId: row.targetId,
  targetType: 'post',
  action: row.action,
  outcome: row.outcome,
  actorUid: row.actorUid,
  ...(row.reason ? { reason: row.reason } : {}),
  actionTimestamp: row.actionTimestamp,
});

export function createPrismaAuditLogRepository(db: Database): AuditLogRepository {
  return {
    async append({ correlationId, targetId, targetType, action, outcome, actorUid, reason }) {
      // Tagged template: mỗi ${} là một tham số ($1, $2…) gửi tách khỏi câu lệnh, không nối chuỗi vào SQL.
      await db.$executeRaw`
        INSERT INTO moderation_audit_log
          (correlation_id, target_id, target_type, action, outcome, actor_uid, reason)
        VALUES
          (${correlationId}::uuid, ${targetId}, ${targetType}, ${action}::moderation_action,
           ${outcome}::audit_outcome, ${actorUid}, ${reason ?? null})`;
    },
    async listByTarget(targetId, limit) {
      const rows = await db.moderationAuditLog.findMany({
        where: { targetId },
        orderBy: [{ actionTimestamp: 'desc' }, { id: 'desc' }],
        take: limit,
      });
      return rows.map(toRecord);
    },
    async listUnfinished(before) {
      const rows = await db.$queryRaw<(Omit<AuditRecord, 'reason'> & { reason: string | null })[]>`
        SELECT correlation_id AS "correlationId", target_id AS "targetId", target_type AS "targetType",
               action, outcome, actor_uid AS "actorUid", reason, action_timestamp AS "actionTimestamp"
        FROM moderation_audit_log AS intent
        WHERE intent.outcome = 'requested' AND intent.action_timestamp < ${before}
          AND NOT EXISTS (
            SELECT 1 FROM moderation_audit_log AS result
            WHERE result.correlation_id = intent.correlation_id AND result.outcome <> 'requested')
        ORDER BY intent.id`;
      return rows.map(toRecord);
    },
  };
}

/** Bản in-memory cho unit test, giữ ràng buộc "mỗi lần kiểm duyệt một kết quả" như index trong PostgreSQL. */
export function createInMemoryAuditLogRepository(): AuditLogRepository & { rows: AuditRecord[] } {
  const rows: AuditRecord[] = [];
  const hasResult = (correlationId: string) =>
    rows.some((row) => row.correlationId === correlationId && row.outcome !== 'requested');
  return {
    rows,
    async append(entry) {
      if (entry.outcome !== 'requested' && hasResult(entry.correlationId)) throw new Error('duplicate audit result');
      rows.push({ ...entry, actionTimestamp: new Date() });
    },
    async listByTarget(targetId, limit) {
      return rows.filter((row) => row.targetId === targetId).reverse().slice(0, limit);
    },
    async listUnfinished(before) {
      return rows.filter(
        (row) => row.outcome === 'requested' && row.actionTimestamp < before && !hasResult(row.correlationId),
      );
    },
  };
}

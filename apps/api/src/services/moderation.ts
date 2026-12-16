import { randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errorHandler.js';
import type { AuditEntry, AuditLogRepository, AuditRecord } from '../repositories/auditLogRepository.js';
import type { PostRecord, PostRepository } from '../repositories/postRepository.js';

/** Ý định cũ hơn mốc này mà chưa có kết quả thì coi như request đã chết (dài hơn mọi timeout của MongoDB). */
export const RECONCILE_AFTER_MS = 60_000;

export interface VerifyResult {
  post: PostRecord;
  alreadyVerified: boolean;
}

export interface ModerationService {
  verifyPost(postId: string, actorUid: string): Promise<VerifyResult>;
  history(postId: string): Promise<AuditRecord[]>;
  reconcile(): Promise<number>;
}

/**
 * Xác minh bài = sửa MongoDB + ghi nhật ký PostgreSQL, hai database không có transaction chung.
 *
 *   1. PostgreSQL: ghi ý định (`requested`)   lỗi -> dừng, MongoDB chưa bị đụng tới
 *   2. MongoDB: đánh dấu bài, kèm correlationId  lỗi -> không đoán; `reconcile` sẽ xem lại
 *   3. PostgreSQL: ghi kết quả (`completed`)  lỗi -> `reconcile` ghi bù
 *
 * Nhờ thứ tự này không bao giờ có bài được xác minh mà nhật ký không biết, dù server sập ở bước nào.
 */
export function createModerationService(
  posts: PostRepository,
  audit: AuditLogRepository,
  now: () => Date = () => new Date(),
): ModerationService {
  /** Kết quả là phần ghi bù được, nên lỗi ở đây không làm hỏng thao tác đã thành công. */
  const recordResult = async (entry: AuditEntry) => {
    try {
      await audit.append(entry);
    } catch (error) {
      console.error(`[api] audit result not recorded, will reconcile (${entry.correlationId}):`, error);
    }
  };

  return {
    async verifyPost(postId, actorUid) {
      const current = await posts.findById(postId);
      if (!current) throw new HttpError(404, 'Post not found');
      if (current.verifiedAt) return { post: current, alreadyVerified: true };

      const intent: AuditEntry = {
        correlationId: randomUUID(),
        targetId: postId,
        targetType: 'post',
        action: 'verify',
        outcome: 'requested',
        actorUid,
      };
      try {
        await audit.append(intent);
      } catch (error) {
        console.error('[api] cannot write the audit log, verification refused:', error);
        throw new HttpError(503, 'Audit log is unavailable, the post was not changed');
      }

      let post: PostRecord | null;
      try {
        post = await posts.markVerified(postId, intent.correlationId, now());
      } catch (error) {
        // Timeout không cho biết MongoDB đã ghi hay chưa: ghi "failed" lúc này có thể là nói sai.
        console.error(`[api] verification outcome unknown, will reconcile (${intent.correlationId}):`, error);
        throw new HttpError(503, 'Could not confirm the verification, try again shortly');
      }
      if (post) {
        await recordResult({ ...intent, outcome: 'completed' });
        return { post, alreadyVerified: false };
      }

      // Moderator khác vừa xác minh trước, hoặc bài vừa bị xoá.
      await recordResult({ ...intent, outcome: 'failed', reason: 'already verified or deleted' });
      const latest = await posts.findById(postId);
      if (!latest) throw new HttpError(404, 'Post not found');
      return { post: latest, alreadyVerified: true };
    },

    history: (postId) => audit.listByTarget(postId, 50),

    /** Ghi bù kết quả cho các lần kiểm duyệt dở dang, dựa trên correlationId thật sự nằm trong MongoDB. */
    async reconcile() {
      const unfinished = await audit.listUnfinished(new Date(now().getTime() - RECONCILE_AFTER_MS));
      let settled = 0;
      for (const { correlationId, targetId, targetType, action, actorUid } of unfinished) {
        try {
          const applied = (await posts.findVerificationId(targetId)) === correlationId;
          await audit.append({
            correlationId,
            targetId,
            targetType,
            action,
            actorUid,
            outcome: applied ? 'completed' : 'failed',
            reason: 'reconciled after an interrupted request',
          });
          settled += 1;
        } catch (error) {
          // Nhật ký không xoá được dòng nào: một dòng lỗi không được chặn các dòng sau nó.
          console.error(`[api] cannot reconcile ${correlationId}:`, error);
        }
      }
      return settled;
    },
  };
}

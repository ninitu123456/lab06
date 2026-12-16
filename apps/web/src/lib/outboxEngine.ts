import { UploadError } from './mediaUpload';
import type { OutboxStore } from './outbox';
import { toSyncFailure, transition, type SyncEvent } from './postSync';
import { sendPost, type SendPostOptions } from './sendPost';
import type { OutboxEntry } from '../types/outbox';
import type { Post } from '../types/post';

/** Giữ ảnh xem trước thêm một lúc sau khi bài rời hàng đợi, để card không nháy khung trống. */
const PREVIEW_REVOKE_DELAY_MS = 5_000;

/** Một bài đang nằm trong hàng đợi, kèm ảnh để vẽ card. */
export interface QueuedPost extends OutboxEntry {
  previewUrl: string | null;
}

export interface Draft {
  clientRequestId: string;
  username: string;
  caption: string;
  media: File;
}

/** Kết quả của một lần gửi, để form biết nên xoá nội dung hay giữ lại. */
export type SendOutcome = 'synced' | 'queued' | 'failed' | 'discarded';
export type SendCallbacks = Pick<SendPostOptions, 'onPhase' | 'onProgress'>;

export interface OutboxEngineDeps {
  authorUid: string;
  openStore: () => Promise<OutboxStore>;
  getIdToken: () => Promise<string>;
  onSynced: (post: Post) => void;
  isOnline?: () => boolean;
  send?: typeof sendPost;
}

export type OutboxEngine = ReturnType<typeof createOutboxEngine>;

/**
 * Điều phối hàng đợi của MỘT người dùng: giữ trạng thái để UI đọc (useSyncExternalStore),
 * ghi lại vào OutboxStore và chạy pipeline gửi bài. Không phụ thuộc React nên test được bằng Vitest.
 */
export function createOutboxEngine({
  authorUid,
  openStore,
  getIdToken,
  onSynced,
  isOnline = () => navigator.onLine,
  send = sendPost,
}: OutboxEngineDeps) {
  const entries = new Map<string, OutboxEntry>();
  const media = new Map<string, File>();
  const previews = new Map<string, string>();
  const running = new Map<string, { promise: Promise<SendOutcome>; controller: AbortController }>();
  const listeners = new Set<() => void>();
  let snapshot: QueuedPost[] = [];
  let storePromise: Promise<OutboxStore> | null = null;

  const store = () => (storePromise ??= openStore());

  const emit = () => {
    snapshot = [...entries.values()]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((entry) => ({ ...entry, previewUrl: previews.get(entry.clientRequestId) ?? entry.mediaUrl ?? null }));
    for (const listener of listeners) listener();
  };

  const save = async (entry: OutboxEntry) => {
    entries.set(entry.clientRequestId, entry);
    emit();
    try {
      await (await store()).put(entry);
    } catch (error) {
      // Hết dung lượng hoặc DB bị khoá: bài vẫn nằm trong bộ nhớ, vẫn gửi được khi tab còn mở.
      console.error('[outbox] cannot persist queued post:', error);
    }
  };

  const forget = async (id: string) => {
    entries.delete(id);
    media.delete(id);
    const preview = previews.get(id);
    previews.delete(id);
    if (preview) setTimeout(() => URL.revokeObjectURL(preview), PREVIEW_REVOKE_DELAY_MS);
    emit();
    try {
      await (await store()).remove(id);
    } catch (error) {
      console.error('[outbox] cannot remove queued post:', error);
    }
  };

  /** Áp một sự kiện lên bài; trả về null nếu bài đã bị gỡ khỏi hàng đợi trong lúc chờ. */
  const apply = async (id: string, event: SyncEvent): Promise<OutboxEntry | null> => {
    const current = entries.get(id);
    if (!current) return null;
    const next = transition(current, event);
    if (next !== current) await save(next);
    return next;
  };

  const attempt = async (id: string, controller: AbortController, callbacks: SendCallbacks): Promise<SendOutcome> => {
    const entry = await apply(id, { type: 'start' });
    if (!entry) return 'discarded';
    try {
      const file = media.get(id);
      if (!file && !entry.mediaUrl) throw new UploadError('Ảnh của bài không còn, hãy chọn lại ảnh');
      const post = await send({
        ...callbacks,
        clientRequestId: id,
        caption: entry.caption,
        // Đã có mediaUrl thì sendPost không đọc file nữa.
        media: file ?? new File([], 'uploaded'),
        mediaUrl: entry.mediaUrl,
        getIdToken,
        signal: controller.signal,
        onUploaded: async (mediaUrl) => {
          await apply(id, { type: 'uploaded', mediaUrl });
        },
      });
      // Thêm bài thật TRƯỚC khi gỡ bài chờ: hai bên ghép theo clientRequestId nên không có lúc nào trống.
      onSynced(post);
      await forget(id);
      return 'synced';
    } catch (error) {
      const next = await apply(id, { type: 'error', failure: toSyncFailure(error) });
      if (!next) return 'discarded';
      return next.status === 'pending' ? 'queued' : 'failed';
    }
  };

  /** Mỗi bài chỉ có 1 lượt gửi tại một thời điểm; gọi lại khi đang gửi thì nhận kết quả của lượt đó. */
  const run = (id: string, callbacks: SendCallbacks = {}): Promise<SendOutcome> => {
    const active = running.get(id);
    if (active) return active.promise;
    const controller = new AbortController();
    const promise = attempt(id, controller, callbacks).finally(() => running.delete(id));
    running.set(id, { promise, controller });
    return promise;
  };

  const runIfOnline = async (id: string, callbacks?: SendCallbacks): Promise<SendOutcome> =>
    isOnline() ? run(id, callbacks) : 'queued';

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,

    /** Nạp lại hàng đợi đã lưu. Bài đang `syncing` là của phiên trước bị ngắt giữa chừng -> gửi lại từ đầu. */
    async load() {
      try {
        for (const entry of await (await store()).list(authorUid)) {
          if (entries.has(entry.clientRequestId)) continue;
          const resumable = entry.mediaUrl !== undefined;
          entries.set(entry.clientRequestId, {
            ...entry,
            status: resumable && entry.status !== 'failed' ? 'pending' : 'failed',
            lastError: resumable ? entry.lastError : 'Ảnh không được giữ lại sau khi tải lại trang, hãy chọn lại ảnh',
          });
        }
        emit();
      } catch (error) {
        console.error('[outbox] cannot read queued posts:', error);
      }
    },

    /** Ảnh xem trước của một bài, dùng chung cho card optimistic và card trong hàng đợi. */
    previewFor(id: string, file: File): string {
      const url = previews.get(id) ?? URL.createObjectURL(file);
      previews.set(id, url);
      return url;
    },

    /** Đưa bài vào hàng đợi rồi gửi ngay nếu có mạng. Cùng clientRequestId thì gửi lại đúng bài cũ. */
    async submit(draft: Draft, callbacks?: SendCallbacks): Promise<SendOutcome> {
      const { clientRequestId: id, username, caption, media: file } = draft;
      media.set(id, file);
      if (entries.has(id)) {
        await apply(id, { type: 'retry' });
      } else {
        await save({
          clientRequestId: id,
          authorUid,
          username,
          caption,
          status: 'pending',
          attempts: 0,
          createdAt: new Date().toISOString(),
        });
      }
      return runIfOnline(id, callbacks);
    },

    async retry(id: string, callbacks?: SendCallbacks): Promise<SendOutcome> {
      const entry = await apply(id, { type: 'retry' });
      return entry ? runIfOnline(id, callbacks) : 'discarded';
    },

    /** Người dùng bỏ bài: dừng request đang chạy và xoá khỏi hàng đợi. */
    async discard(id: string) {
      const active = running.get(id);
      await forget(id);
      active?.controller.abort(new UploadError('Đã huỷ đăng bài', null, 'aborted'));
    },
  };
}

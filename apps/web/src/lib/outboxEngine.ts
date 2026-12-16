import { isSameSubmission } from './feed';
import { UploadError } from './mediaUpload';
import type { OutboxStore } from './outbox';
import { backoffMs, toSyncFailure, transition, type SyncEvent } from './postSync';
import { sendPost, type SendPostOptions } from './sendPost';
import type { OutboxEntry } from '../types/outbox';
import type { Post } from '../types/post';

/** Giữ ảnh xem trước thêm một lúc sau khi bài rời hàng đợi, để card không nháy khung trống. */
const PREVIEW_REVOKE_DELAY_MS = 5_000;
const MISSING_IMAGE = 'Ảnh của bài không còn trên máy, hãy huỷ và đăng lại';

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
  lock?: ExclusiveLock;
}

/** Chạy `task` nếu chưa ai giữ khoá `name`; đang có người giữ thì trả về null, không chờ. */
export type ExclusiveLock = <T>(name: string, task: () => Promise<T>) => Promise<T | null>;

/**
 * Khoá giữa các tab (Web Locks): mọi tab cùng nhận sự kiện `online`, chỉ một tab được gửi mỗi bài.
 * Trình duyệt không hỗ trợ thì cứ gửi: server vẫn chống trùng bằng clientRequestId.
 */
const webLock: ExclusiveLock = async (name, task) => {
  if (!('locks' in navigator)) return task();
  return navigator.locks.request(name, { ifAvailable: true }, async (lock) => (lock ? task() : null));
};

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
  lock = webLock,
}: OutboxEngineDeps) {
  const entries = new Map<string, OutboxEntry>();
  const media = new Map<string, File>();
  const previews = new Map<string, string>();
  const running = new Map<string, { promise: Promise<SendOutcome>; controller: AbortController }>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Bài chắc chắn đã có trong store: nếu sau đó biến mất nghĩa là tab khác đã gửi xong hoặc đã huỷ. */
  const persisted = new Set<string>();
  /** Bài đã thấy trên server trong lúc còn đang gửi: lượt gửi đó tính là thành công. */
  const settled = new Set<string>();
  const listeners = new Set<() => void>();
  let knownPosts: Post[] = [];
  let started = false;
  let snapshot: QueuedPost[] = [];
  let storePromise: Promise<OutboxStore> | null = null;

  const store = () => (storePromise ??= openStore());

  const emit = () => {
    snapshot = [...entries.values()]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((entry) => ({ ...entry, previewUrl: previews.get(entry.clientRequestId) ?? entry.mediaUrl ?? null }));
    for (const listener of listeners) listener();
  };

  const cancelTimer = (id: string) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
  };

  /** Ảnh xem trước của một bài, dùng chung cho card optimistic và card trong hàng đợi. */
  const previewFor = (id: string, file: File): string => {
    const url = previews.get(id) ?? URL.createObjectURL(file);
    previews.set(id, url);
    return url;
  };

  const save = async (entry: OutboxEntry, file?: File) => {
    entries.set(entry.clientRequestId, entry);
    emit();
    try {
      await (await store()).put(entry, file);
      persisted.add(entry.clientRequestId);
    } catch (error) {
      // Hết dung lượng hoặc DB bị khoá: bài vẫn nằm trong bộ nhớ, vẫn gửi được khi tab còn mở.
      console.error('[outbox] cannot persist queued post:', error);
    }
  };

  const forget = async (id: string) => {
    entries.delete(id);
    media.delete(id);
    persisted.delete(id);
    cancelTimer(id);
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

  /** Bài biến khỏi hàng đợi giữa chừng: hoặc bài thật đã về, hoặc người dùng đã huỷ. */
  const goneOutcome = (id: string): SendOutcome => (settled.delete(id) ? 'synced' : 'discarded');

  const handledElsewhere = async (id: string): Promise<boolean> => {
    if (!persisted.has(id)) return false;
    try {
      return (await (await store()).get(id)) === null;
    } catch {
      return false; // không đọc được store: cứ gửi, server chống trùng
    }
  };

  const attempt = async (id: string, controller: AbortController, callbacks: SendCallbacks): Promise<SendOutcome> => {
    if (await handledElsewhere(id)) {
      await forget(id);
      return 'discarded';
    }
    const entry = await apply(id, { type: 'start' });
    if (!entry) return goneOutcome(id);
    try {
      const file = media.get(id);
      if (!file && !entry.mediaUrl) throw new UploadError(MISSING_IMAGE);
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
      if (!next) return goneOutcome(id);
      if (next.status === 'failed') return 'failed';
      scheduleRetry(next);
      return 'queued';
    }
  };

  /** Mỗi bài chỉ có 1 lượt gửi tại một thời điểm; gọi lại khi đang gửi thì nhận kết quả của lượt đó. */
  const run = (id: string, callbacks: SendCallbacks = {}): Promise<SendOutcome> => {
    const active = running.get(id);
    if (active) return active.promise;
    const controller = new AbortController();
    cancelTimer(id);
    const promise = lock(`outbox:${id}`, () => attempt(id, controller, callbacks))
      .then((outcome): SendOutcome => {
        if (outcome) return outcome;
        // Tab khác đang gửi bài này: xem lại sau, nếu nó đã rời store thì lần sau chỉ dọn card.
        const entry = entries.get(id);
        if (entry) scheduleRetry(entry);
        return 'queued';
      })
      .finally(() => {
        running.delete(id);
        settled.delete(id);
      });
    running.set(id, { promise, controller });
    return promise;
  };

  /** Trình duyệt báo có mạng mà request vẫn rớt (Wi-Fi chập chờn): tự thử lại, giãn cách tăng dần. */
  const scheduleRetry = (entry: OutboxEntry) => {
    if (!started) return;
    const id = entry.clientRequestId;
    cancelTimer(id);
    timers.set(id, setTimeout(() => void runIfOnline(id), backoffMs(entry.attempts)));
  };

  const runIfOnline = async (id: string, callbacks?: SendCallbacks): Promise<SendOutcome> =>
    isOnline() ? run(id, callbacks) : 'queued';

  /** Bài đang `syncing` trong store là của phiên trước bị ngắt giữa chừng -> đưa về hàng đợi. */
  const load = async () => {
    try {
      const outbox = await store();
      for (const entry of await outbox.list(authorUid)) {
        const id = entry.clientRequestId;
        const file = await outbox.getMedia(id);
        if (entries.has(id)) continue;
        if (file) {
          media.set(id, file);
          previewFor(id, file);
        }
        const resumable = file !== null || entry.mediaUrl !== undefined;
        persisted.add(id);
        entries.set(id, {
          ...entry,
          status: resumable && entry.status !== 'failed' ? 'pending' : 'failed',
          lastError: resumable ? entry.lastError : MISSING_IMAGE,
        });
      }
      emit();
      settle(knownPosts);
    } catch (error) {
      console.error('[outbox] cannot read queued posts:', error);
    }
  };

  /**
   * Đối chiếu hàng đợi với các bài thật trên feed (Pusher hoặc GET /posts). Trùng tác giả và clientRequestId
   * nghĩa là server ĐÃ lưu, dù response bị mất hay timeout: bỏ bài chờ, dừng request và banner lỗi của nó.
   */
  const settle = (posts: Post[]) => {
    knownPosts = posts;
    for (const entry of [...entries.values()]) {
      if (!posts.some((post) => isSameSubmission(post, entry))) continue;
      const id = entry.clientRequestId;
      const active = running.get(id);
      if (active) settled.add(id);
      void forget(id);
      active?.controller.abort(new UploadError('Bài đã được lưu', null, 'aborted'));
    }
  };

  /** Gửi lần lượt mọi bài đang chờ, cũ nhất trước. Mất mạng lại giữa chừng thì dừng. */
  const flush = async () => {
    const waiting = snapshot.filter((entry) => entry.status === 'pending');
    for (const { clientRequestId } of waiting) {
      if (!started || !isOnline()) return;
      await run(clientRequestId);
    }
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,

    /** Nạp hàng đợi đã lưu rồi gửi ngay; từ đó mỗi lần có mạng trở lại thì gửi tiếp. */
    async start() {
      started = true;
      window.addEventListener('online', flush);
      await load();
      await flush();
    },

    /** Dừng hẳn (đăng xuất, unmount). Bài đang gửi dở trở lại hàng đợi, chờ lần mở app sau. */
    stop() {
      started = false;
      window.removeEventListener('online', flush);
      for (const id of [...timers.keys()]) cancelTimer(id);
      for (const { controller } of running.values()) {
        controller.abort(new UploadError('Đã dừng đồng bộ', null, 'aborted'));
      }
    },

    flush,
    settle,

    previewFor,

    /** Đưa bài vào hàng đợi rồi gửi ngay nếu có mạng. Cùng clientRequestId thì gửi lại đúng bài cũ. */
    async submit(draft: Draft, callbacks?: SendCallbacks): Promise<SendOutcome> {
      const { clientRequestId: id, username, caption, media: file } = draft;
      media.set(id, file);
      if (entries.has(id)) {
        await apply(id, { type: 'retry' });
      } else {
        await save(
          {
            clientRequestId: id,
            authorUid,
            username,
            caption,
            status: 'pending',
            attempts: 0,
            createdAt: new Date().toISOString(),
          },
          file,
        );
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

import { OutboxEntrySchema, type OutboxEntry } from '../types/outbox';

export const OUTBOX_DB_NAME = 'lab06-outbox';
export const OUTBOX_DB_VERSION = 1;
const POSTS_STORE = 'posts';
const AUTHOR_INDEX = 'by-author';

/** Hàng đợi bài chưa gửi được. clientRequestId là khoá chính nên 1 lần đăng chỉ có 1 dòng. */
export interface OutboxStore {
  put(entry: OutboxEntry): Promise<void>;
  get(clientRequestId: string): Promise<OutboxEntry | null>;
  /** Bài của một người dùng, cũ nhất trước (gửi theo đúng thứ tự đăng). */
  list(authorUid: string): Promise<OutboxEntry[]>;
  remove(clientRequestId: string): Promise<void>;
}

const oldestFirst = (a: OutboxEntry, b: OutboxEntry) => a.createdAt.localeCompare(b.createdAt);

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Chỉ coi là đã ghi khi transaction `complete`: request thành công vẫn có thể bị abort (hết dung lượng). */
function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/**
 * Migration cộng dồn: mỗi bước nâng đúng 1 version, nên máy đang ở version nào cũng lên được bản mới nhất.
 * Không sửa bước đã phát hành, chỉ thêm bước mới.
 */
function upgrade(db: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    const posts = db.createObjectStore(POSTS_STORE, { keyPath: 'clientRequestId' });
    posts.createIndex(AUTHOR_INDEX, 'authorUid');
  }
}

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, OUTBOX_DB_VERSION);
    request.onupgradeneeded = (event) => upgrade(request.result, event.oldVersion);
    request.onsuccess = () => {
      const db = request.result;
      // Tab khác đang chạy bản app mới hơn cần nâng version: nhả kết nối để không chặn nó.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function openOutbox(
  factory: IDBFactory = indexedDB,
  name: string = OUTBOX_DB_NAME,
): Promise<OutboxStore> {
  const db = await openDatabase(factory, name);

  return {
    async put(entry) {
      const tx = db.transaction(POSTS_STORE, 'readwrite');
      tx.objectStore(POSTS_STORE).put(OutboxEntrySchema.parse(entry));
      await transactionDone(tx);
    },
    async get(clientRequestId) {
      const row: unknown = await requestResult(
        db.transaction(POSTS_STORE).objectStore(POSTS_STORE).get(clientRequestId),
      );
      const parsed = OutboxEntrySchema.safeParse(row);
      return parsed.success ? parsed.data : null;
    },
    async list(authorUid) {
      const rows: unknown[] = await requestResult(
        db.transaction(POSTS_STORE).objectStore(POSTS_STORE).index(AUTHOR_INDEX).getAll(authorUid),
      );
      // Một dòng hỏng không được làm kẹt cả hàng đợi: bỏ qua dòng đó, các bài còn lại vẫn được gửi.
      return rows
        .flatMap((row) => {
          const parsed = OutboxEntrySchema.safeParse(row);
          return parsed.success ? [parsed.data] : [];
        })
        .sort(oldestFirst);
    },
    async remove(clientRequestId) {
      const tx = db.transaction(POSTS_STORE, 'readwrite');
      tx.objectStore(POSTS_STORE).delete(clientRequestId);
      await transactionDone(tx);
    },
  };
}

/** Dùng khi trình duyệt chặn IndexedDB: vẫn đăng và thử lại được, chỉ mất bài chờ khi đóng tab. */
export function createMemoryOutbox(): OutboxStore {
  const rows = new Map<string, OutboxEntry>();
  return {
    async put(entry) {
      rows.set(entry.clientRequestId, OutboxEntrySchema.parse(entry));
    },
    async get(clientRequestId) {
      return rows.get(clientRequestId) ?? null;
    },
    async list(authorUid) {
      return [...rows.values()].filter((entry) => entry.authorUid === authorUid).sort(oldestFirst);
    },
    async remove(clientRequestId) {
      rows.delete(clientRequestId);
    },
  };
}

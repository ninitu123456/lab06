import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { User } from 'firebase/auth';
import { createMemoryOutbox, openOutbox } from '../lib/outbox';
import { createOutboxEngine, type QueuedPost } from '../lib/outboxEngine';
import type { Post } from '../types/post';

const EMPTY: QueuedPost[] = [];
const noSubscription = () => () => {};

/** Hàng đợi của người dùng đang đăng nhập; đăng xuất thì không còn bài nào được hiện hay gửi. */
export function useOutbox(user: User | null, onSynced: (post: Post) => void) {
  const engine = useMemo(
    () =>
      user
        ? createOutboxEngine({
            authorUid: user.uid,
            // Trình duyệt chặn IndexedDB -> hàng đợi trong bộ nhớ, không làm hỏng việc đăng bài.
            openStore: () => openOutbox().catch(() => createMemoryOutbox()),
            getIdToken: () => user.getIdToken(),
            onSynced,
          })
        : null,
    [user, onSynced],
  );

  useEffect(() => {
    if (!engine) return;
    void engine.start();
    return () => engine.stop();
  }, [engine]);

  const queued = useSyncExternalStore(engine?.subscribe ?? noSubscription, engine?.getSnapshot ?? (() => EMPTY));
  return { engine, queued };
}

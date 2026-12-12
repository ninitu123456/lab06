import { useCallback, useEffect, useState } from 'react';
import Pusher from 'pusher-js';
import { env } from '../lib/env';
import { mergePost, mergePosts } from '../lib/feed';
import { PostListSchema, PostSchema, type Post } from '../types/post';

const FEED_CHANNEL = 'posts';
const INSERTED_EVENT = 'inserted';

export type FeedStatus = 'loading' | 'ready' | 'error';

export function useSocialFeed(initialPosts: Post[] = []) {
  const [posts, setPosts] = useState<Post[]>(initialPosts);
  const [status, setStatus] = useState<FeedStatus>('loading');

  // 1) Tải feed ĐÚNG 1 LẦN khi mount (có AbortController để huỷ khi unmount).
  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const res = await fetch('/api/v2/posts', { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = PostListSchema.safeParse(await res.json());
        if (!parsed.success) throw new Error('Invalid /api/v2/posts payload');
        setPosts((prev) => mergePosts(prev, parsed.data));
        setStatus('ready');
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('[feed] initial load failed:', error);
        setStatus('error');
      }
    };

    void load();
    return () => controller.abort();
  }, []);

  // 2) Real-time DELTA: chỉ merge post mới vào state, KHÔNG refetch cả /posts.
  useEffect(() => {
    const pusher = new Pusher(env.VITE_PUSHER_KEY, { cluster: env.VITE_PUSHER_CLUSTER });
    const channel = pusher.subscribe(FEED_CHANNEL);

    const handleInserted = (rawDoc: unknown) => {
      // Payload từ mạng là `unknown` -> bắt buộc qua Zod trước khi vào state.
      const parsed = PostSchema.safeParse(rawDoc);
      if (!parsed.success) return;
      setPosts((prev) => mergePost(prev, parsed.data));
    };

    channel.bind(INSERTED_EVENT, handleInserted);

    // Teardown bắt buộc: không để listener/WebSocket rò rỉ khi unmount
    // (StrictMode mount 2 lần trong dev sẽ lộ ngay nếu thiếu bước này).
    return () => {
      channel.unbind_all();
      pusher.unsubscribe(FEED_CHANNEL);
      pusher.disconnect();
    };
  }, []);

  // Dùng khi chính user vừa đăng bài: thêm ngay vào feed, Pusher echo sau đó bị dedupe.
  const addPost = useCallback((post: Post) => {
    setPosts((prev) => mergePost(prev, post));
  }, []);

  return { posts, status, addPost };
}
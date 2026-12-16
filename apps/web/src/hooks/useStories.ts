import { useCallback, useEffect, useState } from 'react';
import { activeStories, mergeById, mergeManyById } from '../lib/feed';
import { acquirePusher } from '../lib/realtime';
import { StoryListSchema, StorySchema, type Story } from '../types/story';

const STORIES_CHANNEL = 'stories';
const INSERTED_EVENT = 'inserted';
/** Chu kỳ dọn story hết hạn phía client (server cũng lọc expiresAt > now). */
const PRUNE_INTERVAL_MS = 30_000;

export type StoriesStatus = 'loading' | 'ready' | 'error';

export function useStories() {
  const [stories, setStories] = useState<Story[]>([]);
  const [status, setStatus] = useState<StoriesStatus>('loading');

  // 1) Tải story còn hạn ĐÚNG 1 LẦN khi mount.
  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      try {
        const res = await fetch('/api/v2/stories', { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = StoryListSchema.safeParse(await res.json());
        if (!parsed.success) throw new Error('Invalid /api/v2/stories payload');
        setStories((prev) => activeStories(mergeManyById(prev, parsed.data), new Date()));
        setStatus('ready');
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('[stories] initial load failed:', error);
        setStatus('error');
      }
    };

    void load();
    return () => controller.abort();
  }, []);

  // 2) Real-time delta qua kênh 'stories' (dùng chung 1 kết nối Pusher với feed).
  useEffect(() => {
    const { pusher, release } = acquirePusher();
    const channel = pusher.subscribe(STORIES_CHANNEL);

    const handleInserted = (rawDoc: unknown) => {
      const parsed = StorySchema.safeParse(rawDoc);
      if (!parsed.success) return;
      setStories((prev) => mergeById(prev, parsed.data));
    };

    channel.bind(INSERTED_EVENT, handleInserted);
    return () => {
      channel.unbind(INSERTED_EVENT, handleInserted);
      pusher.unsubscribe(STORIES_CHANNEL);
      release();
    };
  }, []);

  // 3) Story tự biến mất khi quá 24 giờ, không cần tải lại trang.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setStories((prev) => activeStories(prev, new Date()));
    }, PRUNE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Dùng khi chính user vừa đăng story: hiện ngay, Pusher echo sau đó bị dedupe theo _id.
  const addStory = useCallback((story: Story) => {
    setStories((prev) => mergeById(prev, story));
  }, []);

  return { stories, status, addStory };
}
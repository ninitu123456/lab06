import { describe, expect, it } from 'vitest';
import { activeStories, mergeById, mergeManyById } from './feed';
import { StorySchema, type Story } from '../types/story';

const NOW = new Date('2026-12-16T08:00:00.000Z');
const HOUR = 60 * 60 * 1000;

const makeStory = (id: string, expiresInMs: number): Story => ({
  _id: id,
  authorUid: 'uid-1',
  username: 'tu_test',
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/s.jpg',
  expiresAt: new Date(NOW.getTime() + expiresInMs).toISOString(),
  createdAt: new Date(NOW.getTime() + expiresInMs - 24 * HOUR).toISOString(),
});

describe('StorySchema (contract with /api/v2/stories)', () => {
  it('accepts the shape returned by the API', () => {
    const fromApi = {
      ...makeStory('664f1a2b3c4d5e6f7a8b9c0d', 24 * HOUR),
      caption: 'Sáng nay',
      clientRequestId: '7d444840-9dc0-41d4-a716-446655440000',
      updatedAt: NOW.toISOString(),
    };
    expect(StorySchema.safeParse(fromApi).success).toBe(true);
  });

  it('rejects a story without expiresAt', () => {
    const withoutExpiry: Partial<Story> = makeStory('a', HOUR);
    delete withoutExpiry.expiresAt;
    expect(StorySchema.safeParse(withoutExpiry).success).toBe(false);
  });
});

describe('mergeById / mergeManyById (stories)', () => {
  it('prepends a new story and ignores a duplicate _id (Pusher echo)', () => {
    const list = [makeStory('a', HOUR)];
    const withB = mergeById(list, makeStory('b', 2 * HOUR));
    expect(withB.map((s) => s._id)).toEqual(['b', 'a']);
    expect(mergeById(withB, makeStory('b', 2 * HOUR))).toBe(withB);
  });

  it('keeps realtime stories first on initial load', () => {
    const realtime = [makeStory('c', 3 * HOUR)];
    const loaded = [makeStory('c', 3 * HOUR), makeStory('b', 2 * HOUR)];
    expect(mergeManyById(realtime, loaded).map((s) => s._id)).toEqual(['c', 'b']);
  });
});

describe('activeStories', () => {
  it('drops stories whose expiresAt is in the past or exactly now', () => {
    const list = [makeStory('alive', HOUR), makeStory('edge', 0), makeStory('dead', -1)];
    expect(activeStories(list, NOW).map((s) => s._id)).toEqual(['alive']);
  });

  it('returns the same array when nothing expired (no extra re-render)', () => {
    const list = [makeStory('a', HOUR), makeStory('b', 2 * HOUR)];
    expect(activeStories(list, NOW)).toBe(list);
  });
});
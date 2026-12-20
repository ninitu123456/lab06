import type { ReelRecord, ReelSummary } from '../domain/reel.js';
import type { ReelRepository } from './reelRepository.js';

function toSummary(reel: ReelRecord): ReelSummary {
  return {
    _id: reel._id,
    title: reel.title,
    videoUrl: reel.videoUrl,
    posterUrl: reel.posterUrl,
    width: reel.width,
    height: reel.height,
    durationSec: reel.durationSec,
    authorUid: reel.authorUid,
    createdAt: reel.createdAt,
  };
}

/** Bản in-memory cho test. */
export function createMemoryReelRepository(now: () => Date = () => new Date()): ReelRepository {
  const store = new Map<string, ReelRecord>();
  let counter = 0;

  return {
    async list() {
      return [...store.values()].reverse().map(toSummary);
    },

    async findById(id) {
      return store.get(id) ?? null;
    },

    async create(input, authorUid) {
      counter += 1;
      const record: ReelRecord = {
        _id: (0xb000 + counter).toString(16).padStart(24, '0'),
        ...input,
        authorUid,
        createdAt: now().toISOString(),
      };
      store.set(record._id, record);
      return record;
    },

    async remove(id) {
      return store.delete(id);
    },
  };
}
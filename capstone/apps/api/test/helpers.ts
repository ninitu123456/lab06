import { createApp, type AppDeps } from '../src/app.js';
import { createCloudinarySigner } from '../src/lib/cloudinary.js';
import { createSafePublisher } from '../src/lib/pusher.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createMemoryDossierRepository } from '../src/repositories/memoryDossierRepository.js';
import { createMemoryPetitionRepository } from '../src/repositories/memoryPetitionRepository.js';
import { createMemoryReelRepository } from '../src/repositories/memoryReelRepository.js';

/** Giá trị GIẢ chỉ dùng cho test — không phải secret thật. */
export const TEST_SECRET = 'test-secret-not-real';
export const TEST_NOW_MS = 1_765_600_000_000;
export const PETITION_ID = 'aaaaaaaaaaaaaaaaaaaaaaa1';

/** 2 người dùng giả để test quyền tác giả / ký trùng. */
export const TOKENS = { tu: 'token-tu', other: 'token-other' } as const;

export interface PublishedEvent {
  channel: string;
  event: string;
  data: unknown;
}

export function buildTestApp(overrides: Partial<AppDeps> = {}) {
  const published: PublishedEvent[] = [];
  const fixedNow = () => new Date('2026-12-20T08:00:00.000Z');
  const dossiers = createMemoryDossierRepository(fixedNow);
  const petitions = createMemoryPetitionRepository([
    { _id: PETITION_ID, title: 'Petition thử nghiệm', description: 'Dữ liệu test', signatureCount: 0, goal: 3 },
  ]);
  const reels = createMemoryReelRepository(fixedNow);

  const app = createApp({
    authGuard: createAuthGuard(async (token) => {
      if (token === TOKENS.tu) return { uid: 'uid-tu', email: 'tu@example.com', name: 'tu_test' };
      if (token === TOKENS.other) return { uid: 'uid-other' };
      throw new Error('invalid');
    }),
    signMedia: createCloudinarySigner(
      { cloudName: 'test-cloud', apiKey: '111111111111111', apiSecret: TEST_SECRET, folder: 's3t-pulse' },
      () => TEST_NOW_MS,
    ),
    publisher: createSafePublisher(async (channel, event, data) => {
      published.push({ channel, event, data });
    }),
    dossiers,
    petitions,
    reels,
    ...overrides,
  });

  return { app, dossiers, petitions, reels, published };
}
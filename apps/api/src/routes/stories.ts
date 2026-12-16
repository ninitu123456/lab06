import { Router, type RequestHandler } from 'express';
import { sendReplay } from '../lib/idempotency.js';
import { publishBestEffort } from '../lib/publish.js';
import { CreateStorySchema } from '../lib/schemas.js';
import { STORY_TTL_MS } from '../models/Story.js';
import { DuplicateClientRequestError } from '../repositories/postRepository.js';
import type { StoryRepository } from '../repositories/storyRepository.js';

export interface StoriesDeps {
  authGuard: RequestHandler;
  resolveUsername: (uid: string, fallback?: string) => Promise<string>;
  publishStoryInserted: (story: unknown) => Promise<void>;
  isAllowedMediaUrl: (url: string) => boolean;
  storyRepo: StoryRepository;
  /** Đồng hồ inject được để test story hết hạn mà không phải chờ 24 giờ. */
  now: () => Date;
}

export function createStoriesRouter({
  authGuard,
  resolveUsername,
  publishStoryInserted,
  isAllowedMediaUrl,
  storyRepo,
  now,
}: StoriesDeps) {
  const router = Router();

  // GET /api/v2/stories — story còn hạn, mới nhất trước.
  router.get('/', async (_req, res) => {
    res.json(await storyRepo.listActive(now(), 50));
  });

  // POST /api/v2/stories — JSON { mediaUrl, caption?, clientRequestId? }; ảnh đã lên Cloudinary qua /media/sign.
  router.post('/', authGuard, async (req, res) => {
    const { mediaUrl, caption, clientRequestId } = CreateStorySchema.parse(req.body);
    if (!isAllowedMediaUrl(mediaUrl)) {
      res.status(400).json({ error: 'mediaUrl must come from our Cloudinary folder' });
      return;
    }

    const user = req.user!;
    if (clientRequestId) {
      const existing = await storyRepo.findByClientRequestId(user.uid, clientRequestId);
      if (existing) {
        sendReplay(res, existing);
        return;
      }
    }

    const username = await resolveUsername(user.uid, user.name ?? user.email);
    const expiresAt = new Date(now().getTime() + STORY_TTL_MS);
    try {
      const story = await storyRepo.create({
        authorUid: user.uid,
        username,
        mediaUrl,
        caption: caption || undefined,
        clientRequestId,
        expiresAt,
      });
      // Delta real-time: kênh 'stories', sự kiện 'inserted'.
      await publishBestEffort('stories/inserted', () => publishStoryInserted(story));
      res.status(201).json(story);
    } catch (error) {
      if (error instanceof DuplicateClientRequestError && clientRequestId) {
        const existing = await storyRepo.findByClientRequestId(user.uid, clientRequestId);
        if (existing) {
          sendReplay(res, existing);
          return;
        }
      }
      throw error;
    }
  });

  return router;
}
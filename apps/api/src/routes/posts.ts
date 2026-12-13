import { Router, type RequestHandler } from 'express';
import { CreatePostSchema } from '../lib/schemas.js';
import { Post } from '../models/Post.js';

// PLANTED DEFECT (ci-gate-demo): type error.
export const demo: number = 'not a number';

export interface PostsDeps {
  authGuard: RequestHandler;
  resolveUsername: (uid: string, fallback?: string) => Promise<string>;
  publishInserted: (post: unknown) => Promise<void>;
  isAllowedMediaUrl: (url: string) => boolean;
}

export function createPostsRouter({ authGuard, resolveUsername, publishInserted, isAllowedMediaUrl }: PostsDeps) {
  const router = Router();

  // GET /api/v2/posts — 20 bài mới nhất, dùng index { createdAt: -1 } + lean().
  router.get('/', async (_req, res) => {
    const posts = await Post.find().sort({ createdAt: -1 }).limit(20).lean();
    res.json(posts);
  });

  // POST /api/v2/posts — bước 3: chỉ nhận JSON { caption, mediaUrl }.
  router.post('/', authGuard, async (req, res) => {
    const { caption, mediaUrl } = CreatePostSchema.parse(req.body);
    if (!isAllowedMediaUrl(mediaUrl)) {
      res.status(400).json({ error: 'mediaUrl must come from our Cloudinary folder' });
      return;
    }

    const user = req.user!;
    const username = await resolveUsername(user.uid, user.name ?? user.email);
    const created = await Post.create({ authorUid: user.uid, username, caption, mediaUrl });
    const post = created.toJSON();

    // Delta real-time: phát đúng 1 document mới, client merge theo _id.
    await publishInserted(post);
    res.status(201).json(post);
  });

  return router;
}
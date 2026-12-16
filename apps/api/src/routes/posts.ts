import { Router, type RequestHandler } from 'express';
import { sendReplay } from '../lib/idempotency.js';
import { publishBestEffort } from '../lib/publish.js';
import { CreatePostSchema } from '../lib/schemas.js';
import { DuplicateClientRequestError, type PostRecord, type PostRepository } from '../repositories/postRepository.js';

export interface PostsDeps {
  authGuard: RequestHandler;
  resolveUsername: (uid: string, fallback?: string) => Promise<string>;
  publishInserted: (post: PostRecord) => Promise<void>;
  /** Ném HttpError nếu URL không phải ảnh hợp lệ đã nằm trên Cloudinary của app. */
  verifyUploadedImage: (url: string) => Promise<void>;
  postRepo: PostRepository;
}

export function createPostsRouter({ authGuard, resolveUsername, publishInserted, verifyUploadedImage, postRepo }: PostsDeps) {
  const router = Router();

  // GET /api/v2/posts — 20 bài mới nhất.
  router.get('/', async (_req, res) => {
    res.json(await postRepo.listLatest(20));
  });

  // POST /api/v2/posts — bước 3: chỉ nhận JSON { caption, mediaUrl, clientRequestId? }.
  router.post('/', authGuard, async (req, res) => {
    const { caption, mediaUrl, clientRequestId } = CreatePostSchema.parse(req.body);

    const user = req.user!;

    // Idempotency: request lặp lại (double-click, retry mạng) trả về bài đã tạo, KHÔNG tạo bài mới.
    if (clientRequestId) {
      const existing = await postRepo.findByClientRequestId(user.uid, clientRequestId);
      if (existing) {
        sendReplay(res, existing);
        return;
      }
    }

    await verifyUploadedImage(mediaUrl); // sau bước idempotency: gửi lại bài cũ không tốn thêm lượt gọi Cloudinary
    const username = await resolveUsername(user.uid, user.name ?? user.email);
    try {
      const post = await postRepo.create({ authorUid: user.uid, username, caption, mediaUrl, clientRequestId });
      // Delta real-time: phát đúng 1 document mới (kèm clientRequestId để client bỏ card optimistic).
      await publishBestEffort('posts/inserted', () => publishInserted(post));
      res.status(201).json(post);
    } catch (error) {
      // 2 request cùng clientRequestId tới gần như đồng thời: request thua trả về bài của request thắng.
      if (error instanceof DuplicateClientRequestError && clientRequestId) {
        const existing = await postRepo.findByClientRequestId(user.uid, clientRequestId);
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
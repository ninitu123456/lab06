import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { signDirectUpload, uploadAvatarBuffer } from '../lib/cloudinary.js';
import { sniffImageType } from '../lib/magicBytes.js';
import { ALLOWED_MEDIA_TYPES, MAX_MEDIA_BYTES, SignRequestSchema } from '../lib/schemas.js';
import type { RateLimiter } from '../lib/rateLimiter.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createRateLimit } from '../middleware/rateLimit.js';

// Multer >= 2.3.0 (đã vá GHSA-qvfw-j98x-7q72). Memory storage CHỈ cho avatar nhỏ.
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MEDIA_BYTES, files: 1, fields: 0, parts: 2 },
  // fileFilter đồng bộ: chặn sớm theo MIME khai báo (lớp 1, có thể bị giả mạo).
  fileFilter: (_req, file, cb) => {
    if ((ALLOWED_MEDIA_TYPES as readonly string[]).includes(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, 'Unsupported media type'));
  },
});

export function createMediaRouter(authGuard: RequestHandler, signLimiter?: RateLimiter) {
  const router = Router();
  const signGuards = signLimiter ? [authGuard, createRateLimit(signLimiter)] : [authGuard];

  // POST /api/v2/media/sign — bước 1 của direct upload.
  router.post('/sign', ...signGuards, (req, res) => {
    SignRequestSchema.parse(req.body); // sai MIME hoặc > 5MB -> ZodError -> 400
    res.json(signDirectUpload());
  });

  // POST /api/v2/media/avatar — proxy avatar nhỏ (≤ 5MB) qua Multer memory.
  router.post('/avatar', authGuard, avatarUpload.single('avatar'), async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Missing avatar file');
    // Lớp 2: magic bytes — không tin file.mimetype do client gửi.
    const realType = sniffImageType(req.file.buffer);
    if (!realType || realType !== req.file.mimetype) {
      throw new HttpError(400, 'File content does not match an allowed image type');
    }
    const uploaded = await uploadAvatarBuffer(req.file.buffer, req.user!.uid);
    res.status(201).json({ avatarUrl: uploaded.secure_url });
  });

  return router;
}
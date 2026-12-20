import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { SignMedia } from '../lib/cloudinary.js';
import {
  ALL_MEDIA_MIME_TYPES,
  kindOf,
  MAGIC_HEADER_LENGTH,
  MEDIA_RULES,
  sniffMediaType,
} from '../lib/magicBytes.js';
import { HttpError } from '../middleware/errorHandler.js';

// Client chỉ gửi METADATA + 16 byte đầu file (base64), KHÔNG gửi binary.
const SignRequestSchema = z.object({
  mimeType: z.enum(ALL_MEDIA_MIME_TYPES),
  size: z.number().int().positive(),
  magic: z.base64().max(64),
});

export function createMediaRouter(authGuard: RequestHandler, signMedia: SignMedia) {
  const router = Router();

  // POST /api/v2/media/sign — bước 1 của signed direct upload.
  router.post('/sign', authGuard, (req, res) => {
    const { mimeType, size, magic } = SignRequestSchema.parse(req.body);
    const kind = kindOf(mimeType);

    if (size > MEDIA_RULES[kind].maxBytes) {
      throw new HttpError(400, `File exceeds ${MEDIA_RULES[kind].maxBytes / 1024 / 1024}MB limit for ${kind}`);
    }

    // Lớp 2 của magic-byte: MIME khai báo phải khớp chữ ký nhị phân thật.
    const header = Buffer.from(magic, 'base64').subarray(0, MAGIC_HEADER_LENGTH);
    const sniffed = sniffMediaType(header);
    if (sniffed !== mimeType) {
      throw new HttpError(400, `File content (${sniffed ?? 'unknown'}) does not match declared type ${mimeType}`);
    }

    res.json(signMedia(kind));
  });

  return router;
}
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** express.json() ném lỗi có sẵn mã HTTP: JSON hỏng hoặc body quá lớn là lỗi của client, không phải 500. */
const BODY_ERRORS: Partial<Record<string, HttpError>> = {
  'entity.parse.failed': new HttpError(400, 'Malformed JSON body'),
  'entity.too.large': new HttpError(413, 'Request body is too large'),
};

function toHttpError(err: unknown): HttpError | undefined {
  if (err instanceof HttpError) return err;
  if (err instanceof Error && 'type' in err && typeof err.type === 'string') return BODY_ERRORS[err.type];
  return undefined;
}

/** Thay trang 404 mặc định: Express trả HTML và ghi đè CSP của app. */
export const notFoundHandler: RequestHandler = () => {
  throw new HttpError(404, 'Not Found');
};

// Express 5 tự chuyển lỗi/promise reject từ async handler tới đây — không cần try/catch thủ công.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({ error: 'Validation failed', issues: err.issues });
    return;
  }
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.code });
    return;
  }
  const httpError = toHttpError(err);
  if (httpError) {
    res.status(httpError.status).json({ error: httpError.message });
    return;
  }
  console.error('[api] unhandled error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
}
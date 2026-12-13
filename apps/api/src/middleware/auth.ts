import type { NextFunction, Request, Response } from 'express';

export interface AuthUser {
  uid: string;
  email?: string;
  name?: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export type VerifyIdToken = (token: string) => Promise<AuthUser>;

/** Firebase Bearer guard: thiếu/sai token -> 401 ngay, không chạm tới handler. */
export function createAuthGuard(verifyIdToken: VerifyIdToken) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer (.+)$/.exec(header);
    if (!match?.[1]) {
      res.status(401).json({ error: 'Missing Bearer token' });
      return;
    }
    try {
      req.user = await verifyIdToken(match[1]);
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}
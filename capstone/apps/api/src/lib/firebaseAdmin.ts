import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { VerifyIdToken } from '../middleware/auth.js';

/**
 * Firebase Admin (v10+ modular). verifyIdToken CHỈ cần projectId: SDK tải public key của Google
 * để kiểm chữ ký JWT -> không cần service account -> không có file bí mật nào trên Railway.
 * Trả về hàm verify để inject vào createAuthGuard -> test không cần Firebase thật.
 */
export function createFirebaseVerifier(projectId: string): VerifyIdToken {
  const auth = getAuth(initializeApp({ projectId }));

  return async (token) => {
    const decoded = await auth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  };
}
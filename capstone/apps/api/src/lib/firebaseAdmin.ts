import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { VerifyIdToken } from '../middleware/auth.js';

/**
 * Firebase Admin (v10+ modular). Service account đọc từ GOOGLE_APPLICATION_CREDENTIALS (file ngoài repo).
 * Trả về hàm verify để inject vào createAuthGuard -> test không cần Firebase thật.
 */
export function createFirebaseVerifier(projectId: string): VerifyIdToken {
  const auth = getAuth(initializeApp({ credential: applicationDefault(), projectId }));

  return async (token) => {
    const decoded = await auth.verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  };
}
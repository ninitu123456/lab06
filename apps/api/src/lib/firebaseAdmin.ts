import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { env } from '../env.js';

// Đọc service account từ GOOGLE_APPLICATION_CREDENTIALS (file nằm ngoài repo).
const app = initializeApp({ credential: applicationDefault(), projectId: env.FIREBASE_PROJECT_ID });

export const adminAuth = getAuth(app);
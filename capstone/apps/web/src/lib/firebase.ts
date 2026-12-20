import { initializeApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

// Firebase v10+ modular: chỉ import hàm cần dùng -> tree-shaking.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every((value) => value.length > 0);

let auth: Auth | null = null;

/** Khởi tạo lười: thiếu env (CI, test) -> null, app vẫn chạy ở chế độ chỉ đọc. */
export function getFirebaseAuth(): Auth | null {
  if (!isFirebaseConfigured) return null;
  auth ??= getAuth(initializeApp(firebaseConfig));
  return auth;
}
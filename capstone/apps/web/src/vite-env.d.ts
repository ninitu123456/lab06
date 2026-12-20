/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_PUSHER_KEY?: string;
  readonly VITE_PUSHER_CLUSTER?: string;
  /** CHỈ Playwright đặt = 'true' khi build test. Không bao giờ đặt trên Vercel. */
  readonly VITE_E2E_FAKE_AUTH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
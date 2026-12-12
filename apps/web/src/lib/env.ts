import { z } from 'zod';

// Chỉ biến VITE_* mới được Vite đưa vào client bundle.
// Firebase web config và Pusher key là định danh public (không phải secret),
// nhưng vẫn để trong .env (gitignored) và validate bằng Zod lúc khởi động.
// Secret thật (Pusher secret, R2 Secret Key, Cloudinary API Secret...) KHÔNG BAO GIỜ đặt tiền tố VITE_.
const ClientEnvSchema = z.object({
  VITE_FIREBASE_API_KEY: z.string().min(1),
  VITE_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  VITE_FIREBASE_PROJECT_ID: z.string().min(1),
  VITE_FIREBASE_APP_ID: z.string().min(1),
  VITE_PUSHER_KEY: z.string().min(1),
  VITE_PUSHER_CLUSTER: z.string().min(1),
});

export type ClientEnv = z.infer<typeof ClientEnvSchema>;

const parsed = ClientEnvSchema.safeParse(import.meta.env);

if (!parsed.success) {
  const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Missing/invalid env vars in apps/web/.env: ${missing}`);
}

export const env: ClientEnv = parsed.data;
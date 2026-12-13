import { z } from 'zod';

// Secret của server: KHÔNG có tiền tố VITE_, không bao giờ vào bundle client.
const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().startsWith('mongodb'),
  WEB_ORIGIN: z.url().default('http://localhost:5173'),

  FIREBASE_PROJECT_ID: z.string().min(1),
  // Đường dẫn tới file service-account JSON nằm NGOÀI repo.
  GOOGLE_APPLICATION_CREDENTIALS: z.string().min(1),

  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  CLOUDINARY_FOLDER: z.string().min(1).default('evidence-feed'),

  PUSHER_APP_ID: z.string().min(1),
  PUSHER_KEY: z.string().min(1),
  PUSHER_SECRET: z.string().min(1),
  PUSHER_CLUSTER: z.string().min(1),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

const parsed = ServerEnvSchema.safeParse(process.env);
if (!parsed.success) {
  const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Missing/invalid env vars in apps/api/.env: ${missing}`);
}

export const env: ServerEnv = parsed.data;
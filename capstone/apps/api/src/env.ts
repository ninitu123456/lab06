import { z } from 'zod';

/** Đúng dạng trình duyệt gửi trong header Origin: không đường dẫn, không dấu / ở cuối, không `*`. */
const isWebOrigin = (value: string) =>
  /^https?:\/\//.test(value) && URL.canParse(value) && new URL(value).origin === value;

// Secret của server: KHÔNG có tiền tố VITE_, không bao giờ vào bundle client.
export const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(5100),
  MONGODB_URI: z.string().startsWith('mongodb'),
  WEB_ORIGIN: z
    .string()
    .default('http://localhost:5175')
    .transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.string().refine(isWebOrigin, { error: 'expected an origin such as https://example.com' }))),
  FIREBASE_PROJECT_ID: z.string().min(1),
  /** Không còn bắt buộc: verifyIdToken chỉ cần FIREBASE_PROJECT_ID. */
  GOOGLE_APPLICATION_CREDENTIALS: z.string().min(1).optional(),

  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
  CLOUDINARY_FOLDER: z.string().min(1).default('s3t-pulse'),

  PUSHER_APP_ID: z.string().min(1),
  PUSHER_KEY: z.string().min(1),
  PUSHER_SECRET: z.string().min(1),
  PUSHER_CLUSTER: z.string().min(1),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

/** Hàm thuần (test được): env thiếu/sai -> ném lỗi nêu đúng tên biến, KHÔNG in giá trị. */
export function loadEnv(source: NodeJS.ProcessEnv): ServerEnv {
  const parsed = ServerEnvSchema.safeParse(source);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))].join(', ');
    throw new Error(`Missing/invalid env vars in capstone/apps/api/.env: ${fields}`);
  }
  return parsed.data;
}
import { z } from 'zod';

// Secret của server: KHÔNG có tiền tố VITE_, không bao giờ vào bundle client.
const optionalUrl = (...schemes: string[]) =>
  z.preprocess(
    // `DATABASE_URL=` để trống trong .env nghĩa là không dùng, không phải cấu hình sai.
    (value) => (value === '' ? undefined : value),
    z
      .string()
      .refine((url) => schemes.some((scheme) => url.startsWith(scheme)), { error: 'unexpected URL scheme' })
      .optional(),
  );

/** Đúng dạng trình duyệt gửi trong header Origin: không có đường dẫn, không có dấu / ở cuối, không có `*`. */
const isWebOrigin = (value: string) =>
  /^https?:\/\//.test(value) && URL.canParse(value) && new URL(value).origin === value;

const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().startsWith('mongodb'),
  // Bonus A2. Thiếu một trong hai thì tính năng tương ứng tắt (có log), các route HW1 vẫn chạy.
  DATABASE_URL: optionalUrl('postgresql://', 'postgres://'),
  REDIS_URL: optionalUrl('redis://', 'rediss://'),
  // Change stream cần MongoDB replica set; server tự kiểm tra và bỏ qua nếu không hỗ trợ.
  CHANGE_STREAM_ENABLED: z.stringbool().default(true),
  // Bonus A4. Để trống thì nút gợi ý mô tả báo chưa cấu hình.
  GOOGLE_GENERATIVE_AI_API_KEY: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.8-flash'),
  CAPTION_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(10),
  UPLOAD_SIGN_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
  // Nhiều origin thì cách nhau bằng dấu phẩy.
  WEB_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.string().refine(isWebOrigin, { error: 'expected an origin such as https://example.com' }))),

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
import { z } from 'zod';

export const SignInSchema = z.object({
  email: z.email({ error: 'Email không hợp lệ' }),
  password: z.string().min(6, { error: 'Mật khẩu tối thiểu 6 ký tự' }),
});

export const SignUpSchema = SignInSchema.extend({
  username: z
    .string()
    .trim()
    .min(3, { error: 'Username tối thiểu 3 ký tự' })
    .max(30, { error: 'Username tối đa 30 ký tự' })
    .regex(/^[a-zA-Z0-9_.]+$/, { error: 'Chỉ dùng chữ, số, dấu _ và .' }),
});

// Kiểu TS được suy ra từ schema -> compile-time và runtime luôn khớp nhau.
export type SignInPayload = z.infer<typeof SignInSchema>;
export type SignUpPayload = z.infer<typeof SignUpSchema>;

export type AuthMode = 'signin' | 'signup';

/** Lỗi theo từng field, dùng để hiển thị dưới mỗi input. */
export type FieldErrors = Partial<Record<keyof SignUpPayload, string>>;
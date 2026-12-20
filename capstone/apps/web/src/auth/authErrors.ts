const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email hoặc mật khẩu không đúng',
  'auth/invalid-email': 'Email không hợp lệ',
  'auth/user-disabled': 'Tài khoản này đã bị khoá',
  'auth/too-many-requests': 'Thử sai quá nhiều lần, hãy thử lại sau ít phút',
  'auth/network-request-failed': 'Mất kết nối mạng, kiểm tra Internet rồi thử lại',
};

const FALLBACK = 'Đăng nhập thất bại, vui lòng thử lại';

/** Đổi mã lỗi Firebase thành câu tiếng Việt (không lộ chi tiết kỹ thuật, không phân biệt "sai email" hay "sai mật khẩu"). */
export function authErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return MESSAGES[error.code] ?? FALLBACK;
  }
  return FALLBACK;
}
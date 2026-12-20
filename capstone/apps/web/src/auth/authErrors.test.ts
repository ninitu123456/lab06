import { describe, expect, it } from 'vitest';
import { authErrorMessage } from './authErrors';

describe('authErrorMessage', () => {
  it('maps known Firebase codes to Vietnamese messages', () => {
    expect(authErrorMessage({ code: 'auth/invalid-credential' })).toBe('Email hoặc mật khẩu không đúng');
    expect(authErrorMessage({ code: 'auth/too-many-requests' })).toContain('thử lại sau');
  });

  it('falls back for unknown codes and non-Firebase errors', () => {
    expect(authErrorMessage({ code: 'auth/something-new' })).toBe('Đăng nhập thất bại, vui lòng thử lại');
    expect(authErrorMessage(new Error('boom'))).toBe('Đăng nhập thất bại, vui lòng thử lại');
    expect(authErrorMessage(null)).toBe('Đăng nhập thất bại, vui lòng thử lại');
  });
});
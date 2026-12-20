import { createContext, useContext } from 'react';

export interface PulseUser {
  uid: string;
  email: string | null;
}

/** unavailable = chưa cấu hình VITE_FIREBASE_* -> chỉ đọc. */
export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'unavailable';

export interface AuthValue {
  status: AuthStatus;
  user: PulseUser | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** ID token mới (Firebase tự refresh) để gắn vào header Bearer. */
  getIdToken: () => Promise<string>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
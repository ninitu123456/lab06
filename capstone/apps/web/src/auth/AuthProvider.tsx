import { onAuthStateChanged, signInWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '../lib/apiClient';
import { getFirebaseAuth } from '../lib/firebase';
import { AuthContext, type AuthStatus, type AuthValue, type PulseUser } from './authContext';

interface AuthState {
  status: AuthStatus;
  user: PulseUser | null;
}

const E2E_USER: PulseUser = { uid: 'e2e-user', email: 'e2e@example.com' };

/**
 * Đăng nhập GIẢ chỉ cho Playwright: cần CẢ build với VITE_E2E_FAKE_AUTH=true LẪN chạy trên localhost.
 * Bản deploy không đặt biến này -> Vite thay bằng undefined lúc build -> nhánh giả bị loại khỏi bundle.
 * API trong E2E là mock (page.route), token giả không bao giờ tới server thật.
 */
function isE2eFakeAuth(): boolean {
  return (
    import.meta.env.VITE_E2E_FAKE_AUTH === 'true' && ['localhost', '127.0.0.1'].includes(window.location.hostname)
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const fake = isE2eFakeAuth();
  const auth = fake ? null : getFirebaseAuth();
  const [state, setState] = useState<AuthState>(() => {
    if (fake) return { status: 'signedIn', user: E2E_USER };
    return auth ? { status: 'loading', user: null } : { status: 'unavailable', user: null };
  });

  // Firebase giữ phiên (IndexedDB) và báo lại khi đăng nhập/đăng xuất/hết hạn.
  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (firebaseUser) => {
      setState(
        firebaseUser
          ? { status: 'signedIn', user: { uid: firebaseUser.uid, email: firebaseUser.email } }
          : { status: 'signedOut', user: null },
      );
    });
  }, [auth]);

  const value = useMemo<AuthValue>(
    () => ({
      ...state,
      async signIn(email, password) {
        if (fake) {
          setState({ status: 'signedIn', user: E2E_USER });
          return;
        }
        if (!auth) throw new Error('Firebase chưa được cấu hình');
        await signInWithEmailAndPassword(auth, email, password);
      },
      async signOut() {
        if (fake) {
          setState({ status: 'signedOut', user: null });
          return;
        }
        if (auth) await firebaseSignOut(auth);
      },
      async getIdToken() {
        if (fake) {
          if (state.status !== 'signedIn') throw new ApiError('Bạn cần đăng nhập để thực hiện thao tác này', 401);
          return 'e2e-fake-token';
        }
        const current = auth?.currentUser;
        if (!current) throw new ApiError('Bạn cần đăng nhập để thực hiện thao tác này', 401);
        return current.getIdToken();
      },
    }),
    [auth, fake, state],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
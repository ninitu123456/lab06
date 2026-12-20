import { onAuthStateChanged, signInWithEmailAndPassword, signOut as firebaseSignOut } from 'firebase/auth';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '../lib/apiClient';
import { getFirebaseAuth } from '../lib/firebase';
import { AuthContext, type AuthStatus, type AuthValue, type PulseUser } from './authContext';

interface AuthState {
  status: AuthStatus;
  user: PulseUser | null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const auth = getFirebaseAuth();
  const [state, setState] = useState<AuthState>(() =>
    auth ? { status: 'loading', user: null } : { status: 'unavailable', user: null },
  );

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
        if (!auth) throw new Error('Firebase chưa được cấu hình');
        await signInWithEmailAndPassword(auth, email, password);
      },
      async signOut() {
        if (auth) await firebaseSignOut(auth);
      },
      async getIdToken() {
        const current = auth?.currentUser;
        if (!current) throw new ApiError('Bạn cần đăng nhập để thực hiện thao tác này', 401);
        return current.getIdToken();
      },
    }),
    [auth, state],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
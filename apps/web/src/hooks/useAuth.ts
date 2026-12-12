import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import type { SignInPayload, SignUpPayload } from '../types/auth';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);

  // Legacy bug (p.5): useEffect(..., [user, username]) -> mỗi lần gõ phím
  // lại huỷ + đăng ký lại onAuthStateChanged (network storm).
  // Fix: đăng ký đúng 1 lần khi mount ([]), trả về unsubscribe để cleanup.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setInitializing(false);
    });
    return unsubscribe;
  }, []);

  const signIn = async ({ email, password }: SignInPayload): Promise<void> => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const signUp = async ({ email, password, username }: SignUpPayload): Promise<void> => {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    // displayName được ghi 1 lần lúc đăng ký, không phụ thuộc state username khi gõ.
    await updateProfile(credential.user, { displayName: username });
    // updateProfile không bắn lại onAuthStateChanged -> reload để UI có displayName mới.
    await credential.user.reload();
    setUser(auth.currentUser);
  };

  const signOut = async (): Promise<void> => {
    await firebaseSignOut(auth);
  };

  return { user, initializing, signIn, signUp, signOut };
}
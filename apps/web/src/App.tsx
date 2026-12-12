import { useState } from 'react';
import { AuthDialog } from './components/AuthDialog';
import { useAuth } from './hooks/useAuth';
import type { AuthMode } from './types/auth';
import './App.css';

export default function App() {
  const { user, initializing, signIn, signUp, signOut } = useAuth();
  const [dialogMode, setDialogMode] = useState<AuthMode>('signin');
  const [dialogOpen, setDialogOpen] = useState(false);

  const openDialog = (mode: AuthMode) => {
    setDialogMode(mode);
    setDialogOpen(true);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="logo">S3T Evidence Feed</h1>

        <nav aria-label="Tài khoản" className="auth-nav">
          {initializing ? (
            <span aria-live="polite">Đang kiểm tra phiên…</span>
          ) : user ? (
            <>
              <span>
                Xin chào, <strong>{user.displayName ?? user.email}</strong>
              </span>
              <button type="button" onClick={signOut}>
                Đăng xuất
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => openDialog('signin')}>
                Đăng nhập
              </button>
              <button type="button" onClick={() => openDialog('signup')}>
                Đăng ký
              </button>
            </>
          )}
        </nav>
      </header>

      {/* Thay <center> (HTML4 obsolete) bằng <main> + CSS flex. */}
      <main className="app-main">
        <p>
          {user
            ? 'Bạn đã đăng nhập. Feed sẽ được xây ở Exercise 0.2.'
            : 'Hãy đăng nhập để xem feed.'}
        </p>
      </main>

      <AuthDialog
        mode={dialogMode}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSignIn={signIn}
        onSignUp={signUp}
      />
    </div>
  );
}
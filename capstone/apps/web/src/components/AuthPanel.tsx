import { useState } from 'react';
import { useAuth } from '../auth/authContext';
import { SignInDialog } from './SignInDialog';

export function AuthPanel() {
  const { status, user, signOut } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);

  let content;
  if (status === 'unavailable') {
    content = <span>Đăng nhập chưa bật: thiếu biến VITE_FIREBASE_* trong apps/web/.env.</span>;
  } else if (status === 'loading') {
    content = <span role="status">Đang kiểm tra đăng nhập…</span>;
  } else if (status === 'signedIn' && user) {
    content = (
      <>
        <span>
          Đã đăng nhập: <strong>{user.email ?? user.uid}</strong>
        </span>
        <button className="button button--ghost" type="button" onClick={() => void signOut()}>
          Đăng xuất
        </button>
      </>
    );
  } else {
    content = (
      <>
        <span>Đăng nhập để tạo và chỉnh sửa hồ sơ.</span>
        <button className="button" type="button" onClick={() => setDialogOpen(true)}>
          Đăng nhập
        </button>
      </>
    );
  }

  return (
    <div className="auth-panel">
      {content}
      {status === 'unavailable' ? null : <SignInDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />}
    </div>
  );
}
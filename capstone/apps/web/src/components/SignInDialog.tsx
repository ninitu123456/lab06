import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/authContext';
import { authErrorMessage } from '../auth/authErrors';

interface SignInDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * <dialog> native + showModal(): trình duyệt tự bẫy focus, Esc đóng, trả focus về nút đã mở,
 * phần nền bị inert -> không cần tự viết focus trap.
 */
export function SignInDialog({ open, onClose }: SignInDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleClose = () => {
    setError(null);
    onClose();
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    if (!email || !password) {
      setError('Nhập đủ email và mật khẩu');
      return;
    }

    setPending(true);
    setError(null);
    try {
      await signIn(email, password);
      handleClose();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby="signin-title" onClose={handleClose}>
      <form className="stack" onSubmit={handleSubmit} noValidate>
        <h2 id="signin-title">Đăng nhập</h2>

        <div className="field">
          <label htmlFor="signin-email">Email</label>
          <input id="signin-email" name="email" type="email" autoComplete="email" required />
        </div>

        <div className="field">
          <label htmlFor="signin-password">Mật khẩu</label>
          <input id="signin-password" name="password" type="password" autoComplete="current-password" required />
        </div>

        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}

        <div className="form-actions">
          {/* aria-disabled thay cho disabled: nút không mất focus khi đang gửi. */}
          <button className="button" type="submit" aria-disabled={pending}>
            {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </button>
          <button className="button button--ghost" type="button" onClick={handleClose}>
            Huỷ
          </button>
        </div>
      </form>
    </dialog>
  );
}
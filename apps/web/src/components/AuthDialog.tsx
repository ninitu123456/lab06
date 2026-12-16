import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { FirebaseError } from 'firebase/app';
import {
  SignInSchema,
  SignUpSchema,
  type AuthMode,
  type FieldErrors,
  type SignInPayload,
  type SignUpPayload,
} from '../types/auth';

interface AuthDialogProps {
  mode: AuthMode;
  open: boolean;
  onClose: () => void;
  onSignIn: (payload: SignInPayload) => Promise<void>;
  onSignUp: (payload: SignUpPayload) => Promise<void>;
}

export function AuthDialog({ mode, open, onClose, onSignIn, onSignUp }: AuthDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // useId(): id ổn định, duy nhất -> nối <label htmlFor> với <input id> (WCAG 1.3.1).
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const usernameId = `${baseId}-username`;
  const emailId = `${baseId}-email`;
  const passwordId = `${baseId}-password`;

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Đồng bộ prop `open` với API native của <dialog>.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Đóng dialog (Huỷ, Esc, hoặc submit thành công) -> xoá lỗi cũ ngay trong event,
  // không cần thêm useEffect reset state (tránh render dây chuyền).
  const handleClose = () => {
    setFieldErrors({});
    setFormError(null);
    onClose();
  };

  // Native form onSubmit (Enter cũng submit được), không dùng onClick ở button.
  // Input không controlled -> gõ phím không gây re-render hay side effect nào.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const raw = Object.fromEntries(new FormData(event.currentTarget));
    const schema = mode === 'signup' ? SignUpSchema : SignInSchema;
    const result = schema.safeParse(raw);

    if (!result.success) {
      const errors: FieldErrors = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof FieldErrors;
        errors[field] ??= issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        // An toàn: mode === 'signup' thì result đến từ SignUpSchema.
        await onSignUp(result.data as SignUpPayload);
      } else {
        await onSignIn(result.data);
      }
      handleClose();
    } catch (error) {
      setFormError(error instanceof FirebaseError ? error.code : 'Đã xảy ra lỗi, thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === 'signup' ? 'Đăng ký' : 'Đăng nhập';

  return (
    <dialog ref={dialogRef} className="auth-dialog" aria-labelledby={titleId} onClose={handleClose}>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <h2 id={titleId}>{title}</h2>

        {mode === 'signup' && (
          <div className="field">
            <label htmlFor={usernameId}>Username</label>
            <input
              id={usernameId}
              name="username"
              type="text"
              autoComplete="username"
              aria-invalid={fieldErrors.username ? true : undefined}
              aria-describedby={fieldErrors.username ? `${usernameId}-error` : undefined}
            />
            {fieldErrors.username && (
              <p id={`${usernameId}-error`} className="field-error">
                {fieldErrors.username}
              </p>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor={emailId}>Email</label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? `${emailId}-error` : undefined}
          />
          {fieldErrors.email && (
            <p id={`${emailId}-error`} className="field-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor={passwordId}>Mật khẩu</label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={fieldErrors.password ? `${passwordId}-error` : undefined}
          />
          {fieldErrors.password && (
            <p id={`${passwordId}-error`} className="field-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        {formError && (
          <p role="alert" className="form-error">
            {formError}
          </p>
        )}

        <div className="actions">
          <button type="button" onClick={handleClose}>
            Huỷ
          </button>
          {/* aria-disabled, không dùng disabled: nút đang giữ focus mà bị disabled thì focus rơi ra ngoài (WCAG 2.4.3). */}
          <button type="submit" aria-disabled={submitting}>
            {submitting ? 'Đang xử lý…' : title}
          </button>
        </div>
      </form>
    </dialog>
  );
}
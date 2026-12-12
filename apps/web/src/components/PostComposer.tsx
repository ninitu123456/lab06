import { useId, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { ALLOWED_MEDIA_TYPES, ComposerSchema, PostSchema, type Post } from '../types/post';

interface PostComposerProps {
  user: User;
  onCreated: (post: Post) => void;
}

export function PostComposer({ user, onCreated }: PostComposerProps) {
  const baseId = useId();
  const captionId = `${baseId}-caption`;
  const mediaId = `${baseId}-media`;
  const errorId = `${baseId}-error`;

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;

    // Native browser FormData: tự lấy mọi field theo `name`, kể cả File.
    // KHÔNG import package Node 'form-data' (làm vỡ Vite bundle).
    const formData = new FormData(form);

    const result = ComposerSchema.safeParse({
      caption: formData.get('caption'),
      media: formData.get('media'),
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ');
      return;
    }
    // Gửi caption đã trim.
    formData.set('caption', result.data.caption);

    setError(null);
    setSubmitting(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/v2/posts', {
        method: 'POST',
        // KHÔNG tự set 'Content-Type': trình duyệt tự sinh
        // 'multipart/form-data; boundary=----...' đúng chuẩn.
        headers: { Authorization: `Bearer ${idToken}` },
        body: formData,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const created = PostSchema.safeParse(await res.json());
      if (!created.success) throw new Error('Phản hồi API không đúng PostSchema');

      onCreated(created.data);
      form.reset();
    } catch (err) {
      setError(
        err instanceof Error ? `Đăng bài thất bại: ${err.message}` : 'Đăng bài thất bại',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      className="composer"
      onSubmit={handleSubmit}
      aria-describedby={error ? errorId : undefined}
      noValidate
    >
      <h2>Đăng bằng chứng mới</h2>

      <div className="field">
        <label htmlFor={captionId}>Mô tả</label>
        <textarea id={captionId} name="caption" rows={3} maxLength={500} />
      </div>

      <div className="field">
        <label htmlFor={mediaId}>Ảnh (JPEG/PNG/WebP, tối đa 5MB)</label>
        <input id={mediaId} name="media" type="file" accept={ALLOWED_MEDIA_TYPES.join(',')} />
      </div>

      {error && (
        <p id={errorId} role="alert" className="form-error">
          {error}
        </p>
      )}

      <div className="actions">
        <button type="submit" disabled={submitting}>
          {submitting ? 'Đang đăng…' : 'Đăng bài'}
        </button>
      </div>
    </form>
  );
}
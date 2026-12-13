import { useId, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { requestUploadSignature, UploadError, uploadToCloudinary } from '../lib/mediaUpload';
import { CreatePostSchema } from '../types/media';
import { ALLOWED_MEDIA_TYPES, ComposerSchema, PostSchema, type Post } from '../types/post';

interface PostComposerProps {
  user: User;
  onCreated: (post: Post) => void;
}

type Phase = 'idle' | 'signing' | 'uploading' | 'saving';

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Đăng bài',
  signing: 'Đang xin chữ ký…',
  uploading: 'Đang tải ảnh lên…',
  saving: 'Đang lưu bài…',
};

export function PostComposer({ user, onCreated }: PostComposerProps) {
  const baseId = useId();
  const captionId = `${baseId}-caption`;
  const mediaId = `${baseId}-media`;
  const errorId = `${baseId}-error`;
  const progressId = `${baseId}-progress`;

  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const busy = phase !== 'idle';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;

    // Native browser FormData chỉ dùng để ĐỌC form (không import package Node 'form-data').
    const formData = new FormData(form);
    const result = ComposerSchema.safeParse({
      caption: formData.get('caption'),
      media: formData.get('media'),
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ');
      return;
    }

    const { caption, media } = result.data;
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress(0);

    try {
      const idToken = await user.getIdToken();

      // BƯỚC 1 — Xin chữ ký ngắn hạn (chỉ gửi metadata).
      setPhase('signing');
      const signed = await requestUploadSignature(media, idToken, controller.signal);

      // BƯỚC 2 — Upload binary thẳng lên Cloudinary, không đi qua RAM của Express.
      setPhase('uploading');
      const uploaded = await uploadToCloudinary(media, signed, setProgress, controller.signal);

      // BƯỚC 3 — Lưu metadata nhẹ (caption + CDN URL) vào MongoDB qua Express.
      setPhase('saving');
      const payload = CreatePostSchema.parse({ caption, mediaUrl: uploaded.secure_url });
      const res = await fetch('/api/v2/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) throw new UploadError(`Lưu bài thất bại (HTTP ${res.status})`, res.status);

      const created = PostSchema.safeParse(await res.json());
      if (!created.success) throw new UploadError('Phản hồi API không đúng PostSchema');

      onCreated(created.data);
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng bài thất bại');
    } finally {
      abortRef.current = null;
      setPhase('idle');
    }
  };

  return (
    <form
      className="composer"
      onSubmit={handleSubmit}
      aria-describedby={error ? errorId : undefined}
      aria-busy={busy}
      noValidate
    >
      <h2>Đăng bằng chứng mới</h2>

      <div className="field">
        <label htmlFor={captionId}>Mô tả</label>
        <textarea id={captionId} name="caption" rows={3} maxLength={500} disabled={busy} />
      </div>

      <div className="field">
        <label htmlFor={mediaId}>Ảnh (JPEG/PNG/WebP, tối đa 5MB)</label>
        <input
          id={mediaId}
          name="media"
          type="file"
          accept={ALLOWED_MEDIA_TYPES.join(',')}
          disabled={busy}
        />
      </div>

      {phase === 'uploading' && (
        <div className="field">
          <label htmlFor={progressId}>Tiến độ tải ảnh: {progress}%</label>
          <progress id={progressId} className="upload-progress" max={100} value={progress} />
        </div>
      )}

      {error && (
        <p id={errorId} role="alert" className="form-error">
          {error}
        </p>
      )}

      <div className="actions">
        {busy && (
          <button type="button" onClick={() => abortRef.current?.abort()}>
            Huỷ
          </button>
        )}
        <button type="submit" disabled={busy}>
          {PHASE_LABEL[phase]}
        </button>
      </div>
    </form>
  );
}
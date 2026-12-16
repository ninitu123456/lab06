import { useId, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { requestUploadSignature, UploadError, uploadToCloudinary } from '../lib/mediaUpload';
import { ALLOWED_MEDIA_TYPES } from '../types/post';
import { CreateStorySchema, StoryComposerSchema, StorySchema, type Story } from '../types/story';

interface StoryComposerProps {
  user: User;
  onCreated: (story: Story) => void;
}

type Phase = 'idle' | 'signing' | 'uploading' | 'saving';

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Đăng story',
  signing: 'Đang xin chữ ký…',
  uploading: 'Đang tải ảnh lên…',
  saving: 'Đang lưu story…',
};

/** Đăng story 24 giờ: tái dùng đúng pipeline signed direct upload 3 bước của bài viết. */
export function StoryComposer({ user, onCreated }: StoryComposerProps) {
  const baseId = useId();
  const captionId = `${baseId}-caption`;
  const mediaId = `${baseId}-media`;
  const hintId = `${baseId}-hint`;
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

    const formData = new FormData(form);
    const result = StoryComposerSchema.safeParse({
      caption: formData.get('caption') ?? '',
      media: formData.get('media'),
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Dữ liệu không hợp lệ');
      return;
    }

    const { caption, media } = result.data;
    // 1 id cho 1 lần đăng: retry mạng / bấm lặp không tạo story thứ 2 (server trả lại story cũ).
    const clientRequestId = crypto.randomUUID();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress(0);

    try {
      const idToken = await user.getIdToken();

      // BƯỚC 1 — Xin chữ ký ngắn hạn (chỉ gửi metadata, chữ ký sống tối đa ttl = 3600s).
      setPhase('signing');
      const signed = await requestUploadSignature(media, idToken, controller.signal);

      // BƯỚC 2 — Upload binary thẳng lên Cloudinary.
      setPhase('uploading');
      const uploaded = await uploadToCloudinary(media, signed, setProgress, controller.signal);

      // BƯỚC 3 — Lưu metadata story (server tự đặt expiresAt = now + 24 giờ).
      setPhase('saving');
      const payload = CreateStorySchema.parse({
        mediaUrl: uploaded.secure_url,
        caption: caption || undefined,
        clientRequestId,
      });
      const res = await fetch('/api/v2/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) throw new UploadError(`Lưu story thất bại (HTTP ${res.status})`, res.status);

      const created = StorySchema.safeParse(await res.json());
      if (!created.success) throw new UploadError('Phản hồi API không đúng StorySchema');

      onCreated(created.data);
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đăng story thất bại');
    } finally {
      abortRef.current = null;
      setPhase('idle');
    }
  };

  return (
    <form
      className="composer"
      onSubmit={handleSubmit}
      aria-labelledby={`${baseId}-title`}
      aria-describedby={error ? `${hintId} ${errorId}` : hintId}
      aria-busy={busy}
      noValidate
    >
      <h2 id={`${baseId}-title`}>Đăng story</h2>
      <p id={hintId} className="hint">
        Story tự biến mất sau 24 giờ.
      </p>

      <div className="field">
        <label htmlFor={mediaId}>Ảnh story (JPEG/PNG/WebP, tối đa 5MB)</label>
        <input
          id={mediaId}
          name="media"
          type="file"
          accept={ALLOWED_MEDIA_TYPES.join(',')}
          disabled={busy}
        />
      </div>

      <div className="field">
        <label htmlFor={captionId}>Chú thích (không bắt buộc)</label>
        <input id={captionId} name="caption" type="text" maxLength={150} disabled={busy} />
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
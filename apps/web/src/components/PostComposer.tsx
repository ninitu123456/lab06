import { useId, useRef, useState, useTransition, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import type { FeedPost } from '../lib/feed';
import { UploadError } from '../lib/mediaUpload';
import { sendPost, type SendPhase } from '../lib/sendPost';
import { nextSubmission, type Submission } from '../lib/submission';
import { ALLOWED_MEDIA_TYPES, ComposerSchema, type Post } from '../types/post';

interface PostComposerProps {
  user: User;
  /** Thêm card tạm ngay lập tức (React 19 useOptimistic) — phải gọi trong transition. */
  onOptimistic: (temp: FeedPost) => void;
  onCreated: (post: Post) => void;
}

type Phase = 'idle' | SendPhase;

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Đăng bài',
  signing: 'Đang xin chữ ký…',
  uploading: 'Đang tải ảnh lên…',
  saving: 'Đang lưu bài…',
};

/** Thời gian giữ blob preview sau khi đăng xong, để card tạm không bị vỡ ảnh lúc chuyển sang card thật. */
const PREVIEW_REVOKE_DELAY_MS = 5_000;

export function PostComposer({ user, onOptimistic, onCreated }: PostComposerProps) {
  const baseId = useId();
  const captionId = `${baseId}-caption`;
  const mediaId = `${baseId}-media`;
  const errorId = `${baseId}-error`;
  const progressId = `${baseId}-progress`;

  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [isPending, startTransition] = useTransition();
  const abortRef = useRef<AbortController | null>(null);
  // Lần đăng chưa thành công gần nhất: bấm lại cùng nội dung thì dùng lại clientRequestId.
  const submissionRef = useRef<Submission | null>(null);

  // isPending bật NGAY khi bấm (trước cả lúc xin token) -> chặn double-submit từ phía client.
  const busy = isPending || phase !== 'idle';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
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
    // 1 id cho 1 nội dung đăng: dùng để (1) server chống tạo trùng kể cả khi bấm lại, (2) ghép card tạm với bài thật.
    submissionRef.current = nextSubmission(submissionRef.current, caption, media);
    const { clientRequestId } = submissionRef.current;
    const previewUrl = URL.createObjectURL(media);
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress(0);

    startTransition(async () => {
      // Card tạm hiện ngay; React tự gỡ nó khi transition kết thúc (thành công hay lỗi).
      onOptimistic({
        _id: `optimistic-${clientRequestId}`,
        authorUid: user.uid,
        username: user.displayName ?? user.email ?? 'Bạn',
        caption,
        mediaUrl: previewUrl,
        clientRequestId,
        createdAt: new Date().toISOString(),
        pending: true,
      });

      try {
        // Xin chữ ký → upload thẳng Cloudinary → lưu bài; mỗi bước có timeout nên card tạm không bao giờ kẹt.
        const created = await sendPost({
          clientRequestId,
          caption,
          media,
          getIdToken: () => user.getIdToken(),
          signal: controller.signal,
          onPhase: setPhase,
          onProgress: setProgress,
        });

        // Cập nhật sau await phải bọc lại trong startTransition để đi cùng lúc với việc gỡ card tạm.
        submissionRef.current = null;
        startTransition(() => onCreated(created));
        form.reset();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Đăng bài thất bại');
      } finally {
        abortRef.current = null;
        setPhase('idle');
        window.setTimeout(() => URL.revokeObjectURL(previewUrl), PREVIEW_REVOKE_DELAY_MS);
      }
    });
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
        <textarea id={captionId} name="caption" rows={3} maxLength={500} readOnly={busy} />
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
          <button type="button" onClick={() => abortRef.current?.abort(new UploadError('Đã huỷ đăng bài', null, 'aborted'))}>
            Huỷ
          </button>
        )}
        {/* aria-disabled (KHÔNG dùng disabled): nút đang giữ focus mà bị disabled thì focus rơi ra <body> (WCAG 2.4.3).
            Bấm lặp đã bị chặn bằng `if (busy) return` trong handleSubmit. */}
        <button type="submit" aria-disabled={busy}>
          {PHASE_LABEL[phase]}
        </button>
      </div>
    </form>
  );
}
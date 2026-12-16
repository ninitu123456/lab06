import { useId, useRef, useState, useTransition, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { CaptionSuggestion } from './CaptionSuggestion';
import { FailedPosts } from './FailedPosts';
import { ImageField } from './ImageField';
import { temporaryPostId, type FeedPost } from '../lib/feed';
import type { Draft, OutboxEngine, QueuedPost, SendCallbacks, SendOutcome } from '../lib/outboxEngine';
import type { SendPhase } from '../lib/sendPost';
import { nextSubmission, type Submission } from '../lib/submission';
import { ComposerSchema } from '../types/post';

interface PostComposerProps {
  user: User;
  outbox: OutboxEngine;
  failedPosts: QueuedPost[];
  /** Thêm card tạm ngay lập tức (React 19 useOptimistic) — phải gọi trong transition. */
  onOptimistic: (temp: FeedPost) => void;
}

const MAX_CAPTION = 500; // phải khớp ComposerSchema

type Phase = 'idle' | SendPhase;

const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Đăng bài',
  signing: 'Đang xin chữ ký…',
  uploading: 'Đang tải ảnh lên…',
  saving: 'Đang lưu bài…',
};

export function PostComposer({ user, outbox, failedPosts, onOptimistic }: PostComposerProps) {
  const baseId = useId();
  const captionId = `${baseId}-caption`;
  const errorId = `${baseId}-error`;
  const progressId = `${baseId}-progress`;

  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [isPending, startTransition] = useTransition();
  const [sendingId, setSendingId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);
  // Lần đăng chưa thành công gần nhất: bấm lại cùng nội dung thì dùng lại clientRequestId.
  const submissionRef = useRef<Submission | null>(null);

  // isPending bật NGAY khi bấm (trước cả lúc xin token) -> chặn double-submit từ phía client.
  const busy = isPending || phase !== 'idle';

  /** Chạy một lượt gửi (đăng mới hoặc thử lại): card tạm hiện ngay và tự gỡ khi lượt gửi kết thúc. */
  const runSend = (
    card: { clientRequestId: string; username: string; caption: string; mediaUrl: string },
    send: (callbacks: SendCallbacks) => Promise<SendOutcome>,
  ) => {
    setError(null);
    setProgress(0);
    setSendingId(card.clientRequestId);

    startTransition(async () => {
      onOptimistic({
        ...card,
        _id: temporaryPostId(card.clientRequestId),
        authorUid: user.uid,
        createdAt: new Date().toISOString(),
        pending: true,
      });

      const outcome = await send({ onPhase: setPhase, onProgress: setProgress });

      // Đã gửi xong hoặc đã nằm an toàn trong hàng đợi: form sẵn sàng cho bài mới.
      // Thất bại hoặc bị huỷ: giữ nội dung để người dùng sửa, bấm lại vẫn dùng đúng clientRequestId cũ.
      const done = outcome === 'synced' || outcome === 'queued';
      if (done && submissionRef.current?.clientRequestId === card.clientRequestId) {
        submissionRef.current = null;
        formRef.current?.reset();
      }
      setSendingId(null);
      setPhase('idle');
    });
  };

  const acceptSuggestion = (text: string) => {
    const caption = captionRef.current;
    if (!caption) return;
    caption.value = text.slice(0, MAX_CAPTION);
    caption.focus(); // nút "Dùng gợi ý này" biến mất: đưa người dùng tới chữ vừa được điền
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    // Native browser FormData chỉ dùng để ĐỌC form (không import package Node 'form-data').
    const formData = new FormData(event.currentTarget);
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
    const draft: Draft = {
      clientRequestId,
      username: user.displayName ?? user.email ?? 'Bạn',
      caption,
      media,
    };
    runSend(
      { clientRequestId, username: draft.username, caption, mediaUrl: outbox.previewFor(clientRequestId, media) },
      (callbacks) => outbox.submit(draft, callbacks),
    );
  };

  const handleRetry = (post: QueuedPost) => {
    const { clientRequestId, username, caption, previewUrl } = post;
    // Banner biến mất sau khi bấm: giữ focus trong form (WCAG 2.4.3).
    submitRef.current?.focus();
    runSend({ clientRequestId, username, caption, mediaUrl: previewUrl ?? '' }, (callbacks) =>
      outbox.retry(clientRequestId, callbacks),
    );
  };

  const handleDiscard = (clientRequestId: string) => {
    submitRef.current?.focus();
    void outbox.discard(clientRequestId);
  };

  return (
    <form
      ref={formRef}
      className="composer"
      onSubmit={handleSubmit}
      aria-describedby={error ? errorId : undefined}
      aria-busy={busy}
      noValidate
    >
      <h2>Đăng bằng chứng mới</h2>

      <div className="field">
        <label htmlFor={captionId}>Mô tả</label>
        <textarea ref={captionRef} id={captionId} name="caption" rows={3} maxLength={MAX_CAPTION} readOnly={busy} />
      </div>
      <CaptionSuggestion
        getDraft={() => captionRef.current?.value ?? ''}
        getIdToken={() => user.getIdToken()}
        onAccept={acceptSuggestion}
        disabled={busy}
      />

      <ImageField label="Ảnh (JPEG/PNG/WebP, tối đa 5MB)" disabled={busy} onCheck={setError} />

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

      <FailedPosts posts={failedPosts} busy={busy} onRetry={handleRetry} onDiscard={(post) => handleDiscard(post.clientRequestId)} />

      <div className="actions">
        {busy && (
          <button type="button" onClick={() => sendingId && handleDiscard(sendingId)}>
            Huỷ
          </button>
        )}
        {/* aria-disabled (KHÔNG dùng disabled): nút đang giữ focus mà bị disabled thì focus rơi ra <body> (WCAG 2.4.3).
            Bấm lặp đã bị chặn bằng `if (busy) return` trong handleSubmit. */}
        <button ref={submitRef} type="submit" aria-disabled={busy}>
          {PHASE_LABEL[phase]}
        </button>
      </div>
    </form>
  );
}
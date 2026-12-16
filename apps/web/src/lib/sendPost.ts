import { requestUploadSignature, UploadError, uploadToCloudinary } from './mediaUpload';
import { withTimeout } from './timeout';
import { CreatePostSchema } from '../types/media';
import { PostSchema, type Post } from '../types/post';

export type SendPhase = 'signing' | 'uploading' | 'saving';

export const SIGN_TIMEOUT_MS = 15_000;
export const UPLOAD_TIMEOUT_MS = 120_000; // 5MB trên mạng di động chậm (~0,4 Mbps) vẫn kịp
export const SAVE_TIMEOUT_MS = 15_000;

export interface SendPostOptions {
  clientRequestId: string;
  caption: string;
  media: File;
  /** Có khi ảnh đã lên Cloudinary ở lần gửi trước: bỏ qua bước ký và upload. */
  mediaUrl?: string;
  getIdToken: () => Promise<string>;
  signal: AbortSignal;
  onPhase?: (phase: SendPhase) => void;
  onProgress?: (percent: number) => void;
  onUploaded?: (mediaUrl: string) => void | Promise<void>;
}

/** Pipeline 3 bước của một bài viết, dùng chung cho lần bấm Đăng và mọi lần gửi lại. */
export async function sendPost(options: SendPostOptions): Promise<Post> {
  const { clientRequestId, caption, media, getIdToken, signal, onPhase, onProgress, onUploaded } = options;

  let mediaUrl = options.mediaUrl;
  if (!mediaUrl) {
    onPhase?.('signing');
    const signed = await withTimeout(SIGN_TIMEOUT_MS, 'Xin chữ ký', signal, async (step) =>
      requestUploadSignature(media, await getIdToken(), step),
    );
    onPhase?.('uploading');
    const uploaded = await withTimeout(UPLOAD_TIMEOUT_MS, 'Tải ảnh', signal, (step) =>
      uploadToCloudinary(media, signed, onProgress ?? (() => {}), step),
    );
    mediaUrl = uploaded.secure_url;
    await onUploaded?.(mediaUrl);
  }

  onPhase?.('saving');
  const payload = CreatePostSchema.parse({ caption, mediaUrl, clientRequestId });
  return withTimeout(SAVE_TIMEOUT_MS, 'Lưu bài', signal, async (step) => {
    // Lấy token lại: upload có thể lâu hơn phần hạn còn lại của token cũ (Firebase tự cache).
    const idToken = await getIdToken();
    const res = await fetch('/api/v2/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(payload),
      signal: step,
    });
    if (!res.ok) throw new UploadError(`Lưu bài thất bại (HTTP ${res.status})`, res.status);
    const created = PostSchema.safeParse(await res.json());
    if (!created.success) throw new UploadError('Phản hồi API không đúng PostSchema');
    return created.data;
  });
}

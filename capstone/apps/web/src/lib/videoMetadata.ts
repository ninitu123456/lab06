import { UploadError } from './mediaUpload';

export interface VideoMetadata {
  duration: number;
  width: number;
  height: number;
}

/**
 * Đọc độ dài + kích thước video NGAY TRÊN MÁY (chỉ tải metadata, không phát),
 * để chặn video quá dài TRƯỚC khi tốn băng thông upload.
 */
export function readVideoMetadata(file: File): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;

    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
    };

    video.onloadedmetadata = () => {
      const metadata = { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
      cleanup();
      if (!Number.isFinite(metadata.duration) || metadata.width === 0 || metadata.height === 0) {
        reject(new UploadError('Không đọc được độ dài / kích thước video'));
        return;
      }
      resolve(metadata);
    };
    video.onerror = () => {
      cleanup();
      reject(new UploadError('Trình duyệt không đọc được video này (thử MP4 H.264)'));
    };

    video.src = url;
  });
}
import { z } from 'zod';

export const MAX_REEL_SECONDS = 60;
/** 60 giây × 60fps. */
export const MAX_TELEMETRY_FRAMES = 3600;

export const TelemetryFrameSchema = z.strictObject({
  t: z.number().min(0),
  fps: z.number().min(0).max(240),
  recoilX: z.number().min(-100).max(100),
  recoilY: z.number().min(-100).max(100),
});
export type TelemetryFrame = z.infer<typeof TelemetryFrameSchema>;

const isCloudinaryVideo = (url: string) => new URL(url).pathname.includes('/video/upload/');

export const ReelCreateSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120),
    videoUrl: z
      .url({ protocol: /^https$/, hostname: /^res\.cloudinary\.com$/ })
      .refine(isCloudinaryVideo, { error: 'videoUrl must be a Cloudinary video upload' }),
    width: z.number().int().positive().max(4096),
    height: z.number().int().positive().max(4096),
    durationSec: z.number().positive().max(MAX_REEL_SECONDS),
    telemetry: z.array(TelemetryFrameSchema).max(MAX_TELEMETRY_FRAMES).default([]),
  })
  .refine((reel) => reel.telemetry.every((frame) => frame.t <= reel.durationSec + 1), {
    error: 'Telemetry extends beyond the video duration',
    path: ['telemetry'],
  });
export type ReelCreate = z.infer<typeof ReelCreateSchema>;

export interface ReelRecord {
  _id: string;
  title: string;
  videoUrl: string;
  posterUrl: string;
  width: number;
  height: number;
  durationSec: number;
  telemetry: TelemetryFrame[];
  authorUid: string;
  createdAt: string;
}

/** Danh sách không kèm telemetry (có thể ~180KB/reel) -> trang Reels tải nhanh. */
export type ReelSummary = Omit<ReelRecord, 'telemetry'>;

/**
 * Poster = khung hình ở giây 0, Cloudinary tự cắt từ video (so_0), thu về 720px, xuất .jpg.
 * https://res.cloudinary.com/c/video/upload/v1/x.mp4 -> .../video/upload/so_0,w_720,c_limit/v1/x.jpg
 */
export function derivePosterUrl(videoUrl: string): string {
  return videoUrl
    .replace('/video/upload/', '/video/upload/so_0,w_720,c_limit/')
    .replace(/\.(mp4|webm|mov)$/i, '.jpg');
}
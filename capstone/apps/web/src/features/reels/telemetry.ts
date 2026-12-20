import { z } from 'zod';
import { UploadError } from '../../lib/mediaUpload';
import { TelemetryFrameSchema, type TelemetryFrame } from '../../types/contracts';

export const MAX_REEL_SECONDS = 60;
export const MAX_TELEMETRY_FRAMES = 3600;

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/**
 * Tìm kiếm nhị phân: khung cuối cùng có t <= time (O(log n), gọi mỗi khung hình nên phải rẻ).
 * Trả -1 nếu time trước khung đầu tiên.
 */
export function findFrameIndex(frames: readonly TelemetryFrame[], time: number): number {
  let low = 0;
  let high = frames.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const frame = frames[mid];
    if (frame && frame.t <= time) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

export interface TelemetrySummary {
  frames: number;
  avgFps: number;
  minFps: number;
  peakRecoil: number;
}

export function summarizeTelemetry(frames: readonly TelemetryFrame[]): TelemetrySummary | null {
  if (frames.length === 0) return null;
  let totalFps = 0;
  let minFps = Infinity;
  let peakRecoil = 0;
  for (const frame of frames) {
    totalFps += frame.fps;
    minFps = Math.min(minFps, frame.fps);
    peakRecoil = Math.max(peakRecoil, Math.hypot(frame.recoilX, frame.recoilY));
  }
  return {
    frames: frames.length,
    avgFps: round(totalFps / frames.length, 1),
    minFps: round(minFps, 1),
    peakRecoil: round(peakRecoil, 2),
  };
}

/**
 * Telemetry GIẢ LẬP tất định (cùng độ dài -> cùng kết quả): loạt bắn 0.6s mỗi 2s,
 * độ giật dọc tăng dần theo viên, lệch ngang ngẫu nhiên nhỏ, FPS tụt nhẹ khi bắn và tụt sâu mỗi 10s.
 */
export function generateSampleTelemetry(durationSec: number, fps = 60): TelemetryFrame[] {
  let seed = 42;
  const random = () => {
    seed = (seed * 16807) % 2147483647; // Park–Miller: luôn nằm trong phạm vi số nguyên an toàn
    return seed / 2147483647;
  };

  const total = Math.min(Math.floor(durationSec * fps), MAX_TELEMETRY_FRAMES);
  const frames: TelemetryFrame[] = [];
  for (let i = 0; i < total; i += 1) {
    const t = i / fps;
    const phase = t % 2;
    const firing = phase < 0.6;
    const shot = Math.floor(phase * 10);
    const stutter = t % 10 < 0.5;
    frames.push({
      t: round(t, 3),
      fps: stutter ? 47 : round(firing ? 58 + random() * 2 : 60, 1),
      recoilX: firing ? round((random() - 0.5) * 1.2, 2) : 0,
      recoilY: firing ? round(1 + shot * 0.4 + random() * 0.3, 2) : 0,
    });
  }
  return frames;
}

const TelemetryFileSchema = z.array(TelemetryFrameSchema).min(1).max(MAX_TELEMETRY_FRAMES);

/** File .json người dùng chọn: không tin nội dung -> parse Zod, bỏ khung ngoài video, sắp theo thời gian. */
export function parseTelemetryFile(text: string, durationSec: number): TelemetryFrame[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new UploadError('File telemetry không phải JSON hợp lệ');
  }
  const parsed = TelemetryFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new UploadError(
      `Telemetry phải là mảng 1–${MAX_TELEMETRY_FRAMES} khung dạng { t, fps, recoilX, recoilY }`,
    );
  }
  return parsed.data.filter((frame) => frame.t <= durationSec + 0.5).sort((a, b) => a.t - b.t);
}
import type { TelemetryFrame } from '../../types/contracts';

export interface HudSize {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export type FpsLevel = 'good' | 'warn' | 'bad';

export interface HudModel {
  fpsText: string;
  fpsLevel: FpsLevel;
  recoilText: string;
  timeText: string;
  crosshair: Point;
  trail: Point[];
}

/** Số khung (~0.5s ở 60fps) dùng để vẽ vệt giật. */
export const TRAIL_FRAMES = 30;

export function fpsLevel(fps: number): FpsLevel {
  if (fps >= 55) return 'good';
  if (fps >= 30) return 'warn';
  return 'bad';
}

/**
 * Phần THUẦN của HUD (test được, không cần canvas): khung telemetry -> chữ + toạ độ cần vẽ.
 * Độ giật: X sang phải là dương, Y lên trên là dương (nòng súng bị hất lên).
 * Giảm chuyển động: tâm ngắm đứng yên, không vẽ vệt.
 */
export function computeHudModel(
  frames: readonly TelemetryFrame[],
  index: number,
  size: HudSize,
  reducedMotion: boolean,
): HudModel | null {
  const frame = frames[index];
  if (!frame || size.width === 0 || size.height === 0) return null;

  const scale = size.height / 40;
  const center = { x: size.width / 2, y: size.height / 2 };
  const toPoint = (f: TelemetryFrame): Point => ({ x: center.x + f.recoilX * scale, y: center.y - f.recoilY * scale });

  return {
    fpsText: `${Math.round(frame.fps)} FPS`,
    fpsLevel: fpsLevel(frame.fps),
    recoilText: `Giật X ${frame.recoilX.toFixed(2)} · Y ${frame.recoilY.toFixed(2)}`,
    timeText: `${frame.t.toFixed(2)}s`,
    crosshair: reducedMotion ? center : toPoint(frame),
    trail: reducedMotion ? [] : frames.slice(Math.max(0, index - TRAIL_FRAMES + 1), index + 1).map(toPoint),
  };
}

const FPS_COLORS: Record<FpsLevel, string> = { good: '#4ade80', warn: '#fbbf24', bad: '#f87171' };

/** Phần vẽ: chỉ gọi API canvas, không tính toán logic. */
export function drawHud(ctx: CanvasRenderingContext2D, size: HudSize, model: HudModel | null): void {
  ctx.clearRect(0, 0, size.width, size.height);
  if (!model) return;

  // Bảng số liệu góc trên trái: chữ trắng/màu trên nền đen 70% -> đủ tương phản trên mọi khung hình.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
  ctx.fillRect(12, 12, 210, 74);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillStyle = FPS_COLORS[model.fpsLevel];
  ctx.fillText(model.fpsText, 22, 20);
  ctx.font = '500 14px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(model.recoilText, 22, 44);
  ctx.fillText(model.timeText, 22, 64);

  // Vệt giật: mờ dần về quá khứ.
  model.trail.forEach((point, i) => {
    ctx.globalAlpha = (i + 1) / model.trail.length;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(point.x, point.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // Tâm ngắm.
  const { x, y } = model.crosshair;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.lineTo(x - 4, y);
  ctx.moveTo(x + 4, y);
  ctx.lineTo(x + 12, y);
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x, y - 4);
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x, y + 12);
  ctx.stroke();
}
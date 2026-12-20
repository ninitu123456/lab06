import { useEffect, useRef, type RefObject } from 'react';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { TelemetryFrame } from '../../types/contracts';
import { computeHudModel, drawHud, type HudSize } from './hudModel';
import { findFrameIndex } from './telemetry';

interface TelemetryHudProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  frames: readonly TelemetryFrame[];
}

/**
 * HUD 60fps: toàn bộ vòng vẽ chạy NGOÀI React (ref + canvas), không setState mỗi khung
 * -> không re-render, không rớt khung.
 * - requestVideoFrameCallback: gọi đúng 1 lần cho mỗi khung video được hiển thị (đồng bộ tuyệt đối);
 *   trình duyệt không hỗ trợ -> requestAnimationFrame.
 * - Video dừng/tua -> dừng vòng lặp, chỉ vẽ lại 1 lần.
 */
export function TelemetryHud({ videoRef, frames }: TelemetryHudProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!video || !canvas || !ctx) return;

    const supportsVideoFrames = typeof video.requestVideoFrameCallback === 'function';
    let size: HudSize = { width: 0, height: 0 };
    let lastIndex = -2;
    let rafId = 0;
    let videoFrameId = 0;

    function draw(force = false) {
      if (!video || !ctx) return;
      const index = findFrameIndex(frames, video.currentTime);
      if (index === lastIndex && !force) return; // cùng khung telemetry -> không vẽ lại
      lastIndex = index;
      drawHud(ctx, size, computeHudModel(frames, index, size, reducedMotion));
    }

    function stop() {
      cancelAnimationFrame(rafId);
      if (supportsVideoFrames && video) video.cancelVideoFrameCallback(videoFrameId);
    }

    function loop() {
      draw();
      if (!video || video.paused || video.ended) return;
      if (supportsVideoFrames) videoFrameId = video.requestVideoFrameCallback(loop);
      else rafId = requestAnimationFrame(loop);
    }

    function start() {
      stop();
      loop();
    }

    function redraw() {
      draw(true);
    }

    // Canvas nét trên màn hình HiDPI: nhân devicePixelRatio (giới hạn 2 cho nhẹ).
    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      size = { width: rect.width, height: rect.height };
      redraw();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    video.addEventListener('play', start);
    video.addEventListener('pause', redraw);
    video.addEventListener('seeked', redraw);
    video.addEventListener('loadeddata', redraw);
    resize();
    if (!video.paused) start();

    return () => {
      stop();
      observer.disconnect();
      video.removeEventListener('play', start);
      video.removeEventListener('pause', redraw);
      video.removeEventListener('seeked', redraw);
      video.removeEventListener('loadeddata', redraw);
    };
  }, [videoRef, frames, reducedMotion]);

  // Trang trí trực quan; số liệu dạng chữ nằm ở figcaption (aria-describedby của video).
  return <canvas ref={canvasRef} className="reel-hud" aria-hidden="true" />;
}
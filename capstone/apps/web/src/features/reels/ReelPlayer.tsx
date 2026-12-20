import { useId, useMemo, useRef } from 'react';
import type { Reel } from '../../types/contracts';
import { TelemetryHud } from './TelemetryHud';
import { summarizeTelemetry } from './telemetry';

export function ReelPlayer({ reel }: { reel: Reel }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const summaryId = useId();
  const summary = useMemo(() => summarizeTelemetry(reel.telemetry), [reel.telemetry]);

  return (
    <figure className="reel-player">
      <div className="reel-player__stage">
        {/* width/height thật -> trình duyệt giữ chỗ đúng tỉ lệ, không nhảy layout (CLS = 0). */}
        <video
          ref={videoRef}
          src={reel.videoUrl}
          poster={reel.posterUrl}
          width={reel.width}
          height={reel.height}
          controls
          playsInline
          preload="metadata"
          aria-describedby={summaryId}
        />
        {reel.telemetry.length > 0 ? <TelemetryHud videoRef={videoRef} frames={reel.telemetry} /> : null}
      </div>
      <figcaption className="reel-player__caption">
        <strong>{reel.title}</strong>
        <span id={summaryId}>
          {summary
            ? `Telemetry ${summary.frames} khung: FPS trung bình ${summary.avgFps}, thấp nhất ${summary.minFps}; độ giật đỉnh ${summary.peakRecoil}.`
            : 'Reel này không có telemetry.'}{' '}
          Dài {reel.durationSec.toFixed(1)} giây, {reel.width}×{reel.height}.
        </span>
      </figcaption>
    </figure>
  );
}
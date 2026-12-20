import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../../auth/authContext';
import { isAbortError } from '../../lib/apiClient';
import { requestUploadSignature, uploadToCloudinary, UploadError } from '../../lib/mediaUpload';
import { createReel } from '../../lib/reelApi';
import { readVideoMetadata } from '../../lib/videoMetadata';
import { usePulseDispatch } from '../../state/pulseContext';
import type { Reel } from '../../types/contracts';
import { generateSampleTelemetry, MAX_REEL_SECONDS, parseTelemetryFile } from './telemetry';

type Phase = { name: 'idle' } | { name: 'uploading'; progress: number } | { name: 'saving' };

export function ReelUploadForm({ onCreated }: { onCreated: (reel: Reel) => void }) {
  const { getIdToken } = useAuth();
  const announce = usePulseDispatch();
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const busy = phase.name !== 'idle';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title') ?? '').trim();
    const video = data.get('video');
    const telemetryFile = data.get('telemetry');
    const useSample = data.get('sampleTelemetry') === 'on';

    const fail = (message: string, fieldName: string) => {
      setError(message);
      const field = form.elements.namedItem(fieldName);
      if (field instanceof HTMLElement) field.focus();
    };
    if (title.length === 0 || title.length > 120) return fail('Nhập tiêu đề dài 1–120 ký tự', 'title');
    if (!(video instanceof File) || video.size === 0) return fail('Chọn một video MP4 hoặc WebM', 'video');

    const controller = new AbortController();
    controllerRef.current = controller;
    setError(null);
    setPhase({ name: 'uploading', progress: 0 });

    try {
      const metadata = await readVideoMetadata(video);
      if (metadata.duration > MAX_REEL_SECONDS) {
        throw new UploadError(`Reel dài tối đa ${MAX_REEL_SECONDS} giây (video này ${Math.round(metadata.duration)} giây)`);
      }

      let telemetry = useSample ? generateSampleTelemetry(metadata.duration) : [];
      if (telemetryFile instanceof File && telemetryFile.size > 0) {
        telemetry = parseTelemetryFile(await telemetryFile.text(), metadata.duration);
      }

      const signed = await requestUploadSignature(video, 'video', await getIdToken(), controller.signal);
      const uploaded = await uploadToCloudinary(
        video,
        signed,
        (progress) => setPhase({ name: 'uploading', progress }),
        controller.signal,
      );

      setPhase({ name: 'saving' });
      const reel = await createReel(
        {
          title,
          videoUrl: uploaded.secure_url,
          width: metadata.width,
          height: metadata.height,
          durationSec: Math.min(MAX_REEL_SECONDS, Math.round(metadata.duration * 100) / 100),
          telemetry,
        },
        await getIdToken(),
      );

      form.reset();
      announce({ type: 'announce', message: `Đã đăng reel "${reel.title}"` });
      onCreated(reel);
    } catch (err) {
      if (isAbortError(err)) return;
      const message = err instanceof Error ? err.message : 'Đăng reel thất bại';
      setError(message);
      announce({ type: 'announce', message: `Đăng reel thất bại: ${message}` });
    } finally {
      setPhase({ name: 'idle' });
    }
  }

  return (
    <form className="stack reel-upload" onSubmit={handleSubmit} noValidate aria-busy={busy}>
      <div className="field">
        <label htmlFor="reel-title">Tiêu đề</label>
        <input id="reel-title" name="title" maxLength={120} readOnly={busy} />
      </div>

      <div className="field">
        <label htmlFor="reel-video">Video handcam</label>
        <input
          id="reel-video"
          name="video"
          type="file"
          accept="video/mp4,video/webm"
          aria-describedby="reel-video-hint"
          disabled={busy}
        />
        <p id="reel-video-hint" className="field__hint">
          MP4 hoặc WebM, tối đa {MAX_REEL_SECONDS} giây và 50MB. Nên quay 60fps.
        </p>
      </div>

      <div className="field">
        <label htmlFor="reel-telemetry">File telemetry (.json, không bắt buộc)</label>
        <input
          id="reel-telemetry"
          name="telemetry"
          type="file"
          accept="application/json,.json"
          aria-describedby="reel-telemetry-hint"
          disabled={busy}
        />
        <p id="reel-telemetry-hint" className="field__hint">
          Mảng các khung {'{ t, fps, recoilX, recoilY }'}, t tính bằng giây.
        </p>
      </div>

      <label className="checkbox">
        <input type="checkbox" name="sampleTelemetry" defaultChecked disabled={busy} />
        Không có file thì dùng telemetry mẫu (giả lập)
      </label>

      {phase.name === 'uploading' ? (
        <p className="upload-progress">
          <progress max={100} value={phase.progress} aria-label="Tiến độ tải video" /> {phase.progress}%
        </p>
      ) : null}
      {phase.name === 'saving' ? <p role="status">Đang lưu reel…</p> : null}

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}

      <div className="form-actions">
        <button className="button" type="submit" aria-disabled={busy}>
          {busy ? 'Đang đăng…' : 'Đăng reel'}
        </button>
      </div>
    </form>
  );
}
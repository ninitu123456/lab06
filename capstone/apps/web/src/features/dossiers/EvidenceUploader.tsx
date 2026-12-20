import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { useAuth } from '../../auth/authContext';
import { isAbortError } from '../../lib/apiClient';
import { describeApiError } from '../../lib/dossierApi';
import { requestUploadSignature, uploadToCloudinary } from '../../lib/mediaUpload';
import { usePulseDispatch } from '../../state/pulseContext';
import type { EvidenceItem } from '../../types/contracts';

interface EvidenceUploaderProps {
  disabled: boolean;
  remaining: number;
  onAdd: (item: EvidenceItem) => void;
}

/** Signed direct upload (commit 6): kiểm tra magic bytes -> xin chữ ký -> upload thẳng Cloudinary kèm tiến độ. */
export function EvidenceUploader({ disabled, remaining, onAdd }: EvidenceUploaderProps) {
  const id = useId();
  const { getIdToken } = useAuth();
  const announce = usePulseDispatch();
  const [caption, setCaption] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  // Rời trang giữa chừng -> huỷ upload, không tốn băng thông.
  useEffect(() => () => controllerRef.current?.abort(), []);

  const uploading = progress !== null;
  const blocked = disabled || uploading || remaining <= 0;

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || blocked) return;

    const controller = new AbortController();
    controllerRef.current = controller;
    setError(null);
    setProgress(0);

    try {
      const token = await getIdToken();
      const signed = await requestUploadSignature(file, 'image', token, controller.signal);
      const uploaded = await uploadToCloudinary(file, signed, setProgress, controller.signal);
      const label = (caption.trim() || file.name.replace(/\.[^.]+$/, '')).slice(0, 120) || 'Ảnh bằng chứng';
      onAdd({ id: uploaded.public_id, label, mediaUrl: uploaded.secure_url });
      setCaption('');
      announce({ type: 'announce', message: `Đã tải lên ảnh "${label}". Nhớ bấm Lưu hồ sơ.` });
    } catch (err) {
      if (isAbortError(err)) return;
      const message = describeApiError(err, 'Tải ảnh lên thất bại');
      setError(message);
      announce({ type: 'announce', message: `Tải ảnh thất bại: ${message}` });
    } finally {
      setProgress(null);
      input.value = '';
    }
  }

  return (
    <fieldset className="uploader">
      <legend>Thêm ảnh bằng chứng</legend>

      <div className="field">
        <label htmlFor={`${id}-caption`}>Mô tả ảnh (không bắt buộc)</label>
        <input
          id={`${id}-caption`}
          value={caption}
          maxLength={120}
          onChange={(event) => setCaption(event.target.value)}
          disabled={blocked}
        />
      </div>

      <div className="field">
        <label htmlFor={`${id}-file`}>Chọn ảnh</label>
        <input
          id={`${id}-file`}
          name="evidence"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-describedby={`${id}-hint`}
          onChange={(event) => void handleFile(event)}
          disabled={blocked}
        />
        <p id={`${id}-hint`} className="field__hint">
          JPEG, PNG hoặc WebP, tối đa 5MB. Còn thêm được {Math.max(remaining, 0)} ảnh.
        </p>
      </div>

      {uploading ? (
        <p className="upload-progress">
          <progress max={100} value={progress} aria-label="Tiến độ tải ảnh" /> {progress}%
        </p>
      ) : null}

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
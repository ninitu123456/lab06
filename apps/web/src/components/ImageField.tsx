import { useId, type ChangeEvent } from 'react';
import { NOT_AN_IMAGE, readImageType } from '../lib/imageFile';
import { ALLOWED_MEDIA_TYPES } from '../types/post';

interface ImageFieldProps {
  label: string;
  disabled: boolean;
  /** Chạy mỗi lần chọn file: null khi file dùng được, hoặc câu báo lỗi. */
  onCheck: (error: string | null) => void;
}

/** Ô chọn ảnh dùng chung cho bài viết và story: báo ngay khi file không phải ảnh, không đợi tới lúc bấm Đăng. */
export function ImageField({ label, disabled, onCheck }: ImageFieldProps) {
  const id = useId();

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    onCheck(null);
    if (!file || (await readImageType(file))) return;
    if (input.files?.[0] !== file) return; // đã chọn file khác trong lúc đọc
    input.value = '';
    onCheck(NOT_AN_IMAGE);
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name="media"
        type="file"
        accept={ALLOWED_MEDIA_TYPES.join(',')}
        disabled={disabled}
        onChange={handleChange}
      />
    </div>
  );
}

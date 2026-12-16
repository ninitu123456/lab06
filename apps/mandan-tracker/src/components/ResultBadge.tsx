import { RESULT_SHORT } from '../lib/format';
import { RESULT_LABEL, type Result } from '../lib/streaks';

interface ResultBadgeProps {
  result: Result;
}

/**
 * Badge kết quả: luôn có CHỮ (T/H/B) + tên đầy đủ cho trình đọc màn hình,
 * màu chỉ là tín hiệu phụ (WCAG 1.4.1 Use of Color).
 */
export function ResultBadge({ result }: ResultBadgeProps) {
  return (
    <span className={`result-badge result-badge--${result}`}>
      <span aria-hidden="true">{RESULT_SHORT[result]}</span>
      <span className="visually-hidden">{RESULT_LABEL[result]}</span>
    </span>
  );
}
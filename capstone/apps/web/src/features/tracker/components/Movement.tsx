import { describeMovement } from '../lib/format';

interface MovementProps {
  /** Dương = lên hạng, âm = tụt hạng. */
  movement: number;
}

/** Mũi tên chỉ để nhìn; trình đọc màn hình nghe câu đầy đủ ("Tụt 1 bậc"). */
export function Movement({ movement }: MovementProps) {
  const kind = movement > 0 ? 'up' : movement < 0 ? 'down' : 'same';
  const arrow = { up: '▲', down: '▼', same: '–' }[kind];
  return (
    <span className={`movement movement--${kind}`}>
      <span aria-hidden="true">
        {arrow}
        {movement !== 0 && ` ${Math.abs(movement)}`}
      </span>
      <span className="visually-hidden">{describeMovement(movement)}</span>
    </span>
  );
}

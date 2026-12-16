import { describeMovement } from '../lib/format';
import type { StandingsDelta } from '../lib/standings';

interface RelegationDeltaProps {
  delta: StandingsDelta;
  round: number;
}

export function RelegationDelta({ delta, round }: RelegationDeltaProps) {
  const isBottom = delta.position === delta.size;
  const place = delta.isSecondFromBottom ? 'Áp chót bảng' : isBottom ? 'Bét bảng' : delta.inRelegationZone ? 'Trong nhóm xuống hạng' : 'An toàn';

  const cards = [
    {
      title: 'Vị trí',
      value: `${delta.position} / ${delta.size}`,
      detail: `${place}. ${describeMovement(delta.movement)} (vòng trước hạng ${delta.previousPosition})`,
    },
    ...(delta.gapAbove === null
      ? []
      : [
          {
            title: delta.isSecondFromBottom ? 'Để thoát áp chót' : 'Kém đội ngay trên',
            value: `Kém ${delta.gapAbove} điểm`,
            detail: `${delta.teamAbove} (hạng ${delta.position - 1})`,
          },
        ]),
    {
      title: 'Tới vùng an toàn',
      value: delta.inRelegationZone ? `Kém ${delta.gapToSafety} điểm` : 'Đang an toàn',
      detail: `Mốc an toàn: ${delta.safetyTeam}`,
    },
    ...(isBottom ? [] : [{ title: 'Trên đội bét bảng', value: `Hơn ${delta.gapToBottom} điểm`, detail: delta.bottomTeam }]),
  ];

  return (
    <section aria-labelledby="delta-title">
      <h2 id="delta-title" className="section-title">
        Cuộc chiến trụ hạng sau vòng {round}
      </h2>
      <ul className="stat-cards">
        {cards.map((card) => (
          <li key={card.title} className="stat-card">
            <h3 className="stat-card__title">{card.title}</h3>
            <p className="stat-card__value">{card.value}</p>
            <p className="stat-card__detail">{card.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

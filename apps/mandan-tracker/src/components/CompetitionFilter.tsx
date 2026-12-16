import { COMPETITION_LABEL, COMPETITIONS, type Competition } from '../data/schema';

export type CompetitionFilterValue = Competition | 'all';

interface CompetitionFilterProps {
  value: CompetitionFilterValue;
  onChange: (value: CompetitionFilterValue) => void;
}

const OPTIONS: Array<{ value: CompetitionFilterValue; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  ...COMPETITIONS.map((competition) => ({ value: competition, label: COMPETITION_LABEL[competition] })),
];

/** Radio native trong <fieldset>/<legend>: dùng được bằng Tab + phím mũi tên, không cần ARIA tự chế. */
export function CompetitionFilter({ value, onChange }: CompetitionFilterProps) {
  return (
    <fieldset className="filter">
      <legend>Lọc theo giải đấu</legend>
      <div className="filter__options">
        {OPTIONS.map((option) => (
          <label key={option.value} className="filter__option">
            <input
              type="radio"
              name="competition"
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
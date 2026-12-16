import type { Result } from '../lib/streaks';
import { ResultBadge } from './ResultBadge';

interface FormGuideProps {
  form: Result[];
}

export function FormGuide({ form }: FormGuideProps) {
  return (
    <section aria-labelledby="form-title">
      <h3 id="form-title" className="subsection-title">
        Phong độ {form.length} trận gần nhất
      </h3>
      <p id="form-hint" className="section-hint">
        Mới nhất đứng đầu. T = thắng, H = hoà, B = thua.
      </p>
      {form.length === 0 ? (
        <p>Chưa có trận nào.</p>
      ) : (
        <ol className="form-guide" aria-describedby="form-hint">
          {form.map((result, index) => (
            // Danh sách cố định, không sắp xếp lại -> index làm key là an toàn.
            <li key={index}>
              <ResultBadge result={result} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
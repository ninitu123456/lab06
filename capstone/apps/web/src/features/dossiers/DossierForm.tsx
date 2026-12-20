import { useReducer, type FormEvent } from 'react';
import { useAuth } from '../../auth/authContext';
import { createDossier, describeApiError, updateDossier } from '../../lib/dossierApi';
import { usePulseDispatch } from '../../state/pulseContext';
import { DOSSIER_STATUSES, type Dossier, type DossierStatus } from '../../types/contracts';
import {
  createFormState,
  dossierFormReducer,
  isDirty,
  validateDossier,
  valuesFromDossier,
  type FormValues,
} from './dossierFormMachine';
import { EvidenceUploader } from './EvidenceUploader';
import { STATUS_LABELS, thumbnailUrl } from './presentation';

const MAX_EVIDENCE = 10;

interface DossierFormProps {
  /** Có dossierId -> sửa (PATCH), không có -> tạo mới (POST). */
  dossierId?: string;
  initial: FormValues;
  onSaved: (dossier: Dossier) => void;
}

const isStatus = (value: string): value is DossierStatus => (DOSSIER_STATUSES as readonly string[]).includes(value);

export function DossierForm({ dossierId, initial, onSaved }: DossierFormProps) {
  const [state, dispatch] = useReducer(dossierFormReducer, initial, createFormState);
  const { getIdToken } = useAuth();
  const announce = usePulseDispatch();
  const { values, errors, phase } = state;
  const busy = phase === 'submitting';
  const dirty = isDirty(state);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const fieldErrors = validateDossier(values);
    dispatch({ type: 'submit' });

    const firstInvalid = Object.keys(fieldErrors)[0];
    if (firstInvalid) {
      const field = form.elements.namedItem(firstInvalid);
      if (field instanceof HTMLElement) field.focus();
      announce({ type: 'announce', message: 'Biểu mẫu còn lỗi, hãy kiểm tra các trường được đánh dấu' });
      return;
    }

    try {
      const token = await getIdToken();
      const saved = dossierId ? await updateDossier(dossierId, values, token) : await createDossier(values, token);
      dispatch({ type: 'resolve', values: valuesFromDossier(saved) });
      announce({ type: 'announce', message: `Đã lưu hồ sơ "${saved.title}"` });
      onSaved(saved);
    } catch (err) {
      const message = describeApiError(err, 'Không lưu được hồ sơ');
      dispatch({ type: 'reject', message });
      announce({ type: 'announce', message: `Lưu thất bại: ${message}` });
    }
  }

  const describedBy = (field: string, hint?: string) =>
    [hint, errors[field as keyof typeof errors] ? `dossier-${field}-error` : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <form className="stack dossier-form" onSubmit={handleSubmit} noValidate aria-busy={busy}>
      <div className="field">
        <label htmlFor="dossier-title">Tiêu đề</label>
        <input
          id="dossier-title"
          name="title"
          value={values.title}
          maxLength={140}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={describedBy('title')}
          onChange={(event) => dispatch({ type: 'field', field: 'title', value: event.target.value })}
          readOnly={busy}
        />
        {errors.title ? (
          <p id="dossier-title-error" className="field__error">
            {errors.title}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="dossier-summary">Tóm tắt</label>
        <textarea
          id="dossier-summary"
          name="summary"
          rows={5}
          value={values.summary}
          maxLength={2000}
          aria-invalid={Boolean(errors.summary)}
          aria-describedby={describedBy('summary', 'dossier-summary-count')}
          onChange={(event) => dispatch({ type: 'field', field: 'summary', value: event.target.value })}
          readOnly={busy}
        />
        <p id="dossier-summary-count" className="field__hint">
          {values.summary.length}/2000 ký tự
        </p>
        {errors.summary ? (
          <p id="dossier-summary-error" className="field__error">
            {errors.summary}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="dossier-status">Trạng thái</label>
        <select
          id="dossier-status"
          name="status"
          value={values.status}
          aria-invalid={Boolean(errors.status)}
          onChange={(event) => {
            if (isStatus(event.target.value)) dispatch({ type: 'status', value: event.target.value });
          }}
          disabled={busy}
        >
          {DOSSIER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </div>

      <section aria-labelledby="evidence-heading" className="stack">
        <h3 id="evidence-heading">Bằng chứng ({values.evidence.length}/{MAX_EVIDENCE})</h3>
        {values.evidence.length === 0 ? (
          <p className="field__hint">Chưa có bằng chứng nào.</p>
        ) : (
          <ul className="evidence-grid">
            {values.evidence.map((item) => (
              <li key={item.id} className="evidence-item">
                {item.mediaUrl ? (
                  <img src={thumbnailUrl(item.mediaUrl, 240, 160)} alt={item.label} width={240} height={160} loading="lazy" />
                ) : null}
                <span>{item.label}</span>
                <button
                  className="button button--ghost"
                  type="button"
                  aria-disabled={busy}
                  onClick={() => dispatch({ type: 'evidence/remove', id: item.id })}
                >
                  Gỡ<span className="visually-hidden"> ảnh {item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {errors.evidence ? (
          <p id="dossier-evidence-error" className="field__error">
            {errors.evidence}
          </p>
        ) : null}
        <EvidenceUploader
          disabled={busy}
          remaining={MAX_EVIDENCE - values.evidence.length}
          onAdd={(item) => dispatch({ type: 'evidence/add', item })}
        />
      </section>

      {state.submitError ? (
        <p className="alert" role="alert">
          {state.submitError}
        </p>
      ) : null}

      <div className="form-actions">
        <button className="button" type="submit" aria-disabled={busy}>
          {busy ? 'Đang lưu…' : dossierId ? 'Lưu thay đổi' : 'Tạo hồ sơ'}
        </button>
        {dirty && !busy ? (
          <button className="button button--ghost" type="button" onClick={() => dispatch({ type: 'reset', values: state.initial })}>
            Hoàn tác thay đổi
          </button>
        ) : null}
        {phase === 'saved' && !dirty ? <span className="form-status">Đã lưu ✓</span> : null}
      </div>
    </form>
  );
}
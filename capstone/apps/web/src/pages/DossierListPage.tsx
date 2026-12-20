import { useMemo } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/authContext';
import { AuthPanel } from '../components/AuthPanel';
import { STATUS_LABELS, formatDateTime } from '../features/dossiers/presentation';
import { useApiResource } from '../hooks/useApiResource';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { DOSSIERS_URL } from '../lib/dossierApi';
import { filterDossiers } from '../lib/filters';
import { usePulseDispatch, usePulseState } from '../state/pulseContext';
import { DOSSIER_STATUSES, DossierListSchema, type Dossier, type DossierStatus } from '../types/contracts';

const NO_DOSSIERS: Dossier[] = [];
const isStatusFilter = (value: string): value is DossierStatus | 'all' =>
  value === 'all' || (DOSSIER_STATUSES as readonly string[]).includes(value);

export default function DossierListPage() {
  useDocumentTitle('Hồ sơ bằng chứng');
  const { dossierFilter } = usePulseState();
  const dispatch = usePulseDispatch();
  const { status: authStatus } = useAuth();
  const { data, error, status, reload } = useApiResource(DOSSIERS_URL, DossierListSchema);

  const all = data ?? NO_DOSSIERS;
  const visible = useMemo(() => filterDossiers(all, dossierFilter), [all, dossierFilter]);
  const filtering = dossierFilter.status !== 'all' || dossierFilter.query.trim() !== '';

  return (
    <>
      <h1>Hồ sơ bằng chứng</h1>
      <p className="lead">Hồ sơ cộng đồng #JusticeForHimassTanVuu: mọi người đều đọc được, chỉ tác giả sửa được hồ sơ của mình.</p>

      <AuthPanel />
      {authStatus === 'signedIn' ? (
        <p>
          <Link className="button" to="/dossier/new">
            + Tạo hồ sơ mới
          </Link>
        </p>
      ) : null}

      <search className="toolbar" aria-label="Lọc hồ sơ">
        <div className="field">
          <label htmlFor="dossier-query">Tìm kiếm</label>
          <input
            id="dossier-query"
            type="search"
            value={dossierFilter.query}
            placeholder="Ví dụ: chung ket"
            onChange={(event) => dispatch({ type: 'dossierFilter/query', query: event.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="dossier-status-filter">Trạng thái</label>
          <select
            id="dossier-status-filter"
            value={dossierFilter.status}
            onChange={(event) => {
              if (isStatusFilter(event.target.value)) dispatch({ type: 'dossierFilter/status', status: event.target.value });
            }}
          >
            <option value="all">Tất cả</option>
            {DOSSIER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {filtering ? (
          <button className="button button--ghost" type="button" onClick={() => dispatch({ type: 'dossierFilter/reset' })}>
            Xoá bộ lọc
          </button>
        ) : null}
      </search>

      {status === 'error' && !data ? (
        <div className="alert" role="alert">
          <p>Không tải được danh sách hồ sơ: {error.message}</p>
          <button className="button" type="button" onClick={reload}>
            Thử lại
          </button>
        </div>
      ) : null}

      {status === 'loading' && !data ? <p role="status">Đang tải hồ sơ…</p> : null}

      {data ? (
        <>
          <p role="status" className="field__hint">
            Hiển thị {visible.length}/{all.length} hồ sơ
          </p>
          {visible.length === 0 ? (
            <p>{filtering ? 'Không có hồ sơ nào khớp bộ lọc.' : 'Chưa có hồ sơ nào.'}</p>
          ) : (
            <ul className="card-grid">
              {visible.map((dossier) => (
                <li key={dossier._id} className="card">
                  <h2 className="card__title">
                    <Link to={`/dossier/${dossier._id}`}>{dossier.title}</Link>
                  </h2>
                  <p className={`badge badge--${dossier.status}`}>{STATUS_LABELS[dossier.status]}</p>
                  {dossier.summary ? <p className="card__text card__text--clamp">{dossier.summary}</p> : null}
                  <p className="field__hint">
                    {dossier.evidence.length} bằng chứng · cập nhật {formatDateTime(dossier.updatedAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </>
  );
}
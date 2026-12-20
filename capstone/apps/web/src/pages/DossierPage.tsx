import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/authContext';
import { AuthPanel } from '../components/AuthPanel';
import { DossierForm } from '../features/dossiers/DossierForm';
import { EMPTY_VALUES, valuesFromDossier } from '../features/dossiers/dossierFormMachine';
import { STATUS_LABELS, formatDateTime, thumbnailUrl } from '../features/dossiers/presentation';
import { useApiResource } from '../hooks/useApiResource';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { deleteDossier, describeApiError, dossierUrl } from '../lib/dossierApi';
import { usePulseDispatch } from '../state/pulseContext';
import { DossierSchema } from '../types/contracts';

/** Xoá 2 bước ngay trên trang (không dùng window.confirm). */
function DeleteDossier({ dossierId, title }: { dossierId: string; title: string }) {
  const navigate = useNavigate();
  const announce = usePulseDispatch();
  const { getIdToken } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteDossier(dossierId, await getIdToken());
      announce({ type: 'announce', message: `Đã xoá hồ sơ "${title}"` });
      await navigate('/dossiers', { replace: true });
    } catch (err) {
      setError(describeApiError(err, 'Không xoá được hồ sơ'));
      setDeleting(false);
    }
  }

  return (
    <section className="danger-zone" aria-labelledby="danger-heading">
      <h2 id="danger-heading">Xoá hồ sơ</h2>
      {confirming ? (
        <div className="form-actions">
          <p>Xoá vĩnh viễn "{title}"? Thao tác này không hoàn tác được.</p>
          <button className="button button--danger" type="button" aria-disabled={deleting} onClick={() => void handleDelete()} autoFocus>
            {deleting ? 'Đang xoá…' : 'Xác nhận xoá'}
          </button>
          <button className="button button--ghost" type="button" onClick={() => setConfirming(false)}>
            Huỷ
          </button>
        </div>
      ) : (
        <button className="button button--ghost" type="button" onClick={() => setConfirming(true)}>
          Xoá hồ sơ này…
        </button>
      )}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

export default function DossierPage() {
  const { id = '' } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { status: authStatus, user } = useAuth();
  const resource = useApiResource(isNew ? null : dossierUrl(id), DossierSchema);
  // Chuyển giữa 2 hồ sơ: bỏ dữ liệu cũ của id trước.
  const dossier = !isNew && resource.data?._id === id ? resource.data : null;

  useDocumentTitle(isNew ? 'Tạo hồ sơ mới' : (dossier?.title ?? 'Hồ sơ'));

  const backLink = (
    <p>
      <Link to="/dossiers">← Tất cả hồ sơ</Link>
    </p>
  );

  if (isNew) {
    return (
      <>
        {backLink}
        <h1>Tạo hồ sơ mới</h1>
        {authStatus === 'signedIn' ? (
          <DossierForm initial={EMPTY_VALUES} onSaved={(saved) => void navigate(`/dossier/${saved._id}`, { replace: true })} />
        ) : (
          <AuthPanel />
        )}
      </>
    );
  }

  if (!dossier) {
    return (
      <>
        {backLink}
        {resource.status === 'error' ? (
          <>
            <h1>Không mở được hồ sơ</h1>
            <div className="alert" role="alert">
              <p>{describeApiError(resource.error, 'Đã có lỗi xảy ra')}</p>
              <button className="button" type="button" onClick={resource.reload}>
                Thử lại
              </button>
            </div>
          </>
        ) : (
          <>
            <h1>Hồ sơ</h1>
            <p role="status">Đang tải hồ sơ…</p>
          </>
        )}
      </>
    );
  }

  const isOwner = user?.uid === dossier.authorUid;

  return (
    <>
      {backLink}
      <article className="stack">
        <h1>{dossier.title}</h1>
        <p>
          <span className={`badge badge--${dossier.status}`}>{STATUS_LABELS[dossier.status]}</span>{' '}
          <span className="field__hint">Cập nhật {formatDateTime(dossier.updatedAt)}</span>
        </p>
        {dossier.summary ? <p className="dossier-summary">{dossier.summary}</p> : null}

        <h2>Bằng chứng</h2>
        {dossier.evidence.length === 0 ? (
          <p>Chưa có bằng chứng.</p>
        ) : (
          <ul className="evidence-grid">
            {dossier.evidence.map((item) => (
              <li key={item.id} className="evidence-item">
                {item.mediaUrl ? (
                  <a href={item.mediaUrl} target="_blank" rel="noreferrer">
                    <img src={thumbnailUrl(item.mediaUrl, 240, 160)} alt={item.label} width={240} height={160} loading="lazy" />
                    <span className="visually-hidden"> (mở ảnh gốc ở tab mới)</span>
                  </a>
                ) : null}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
        )}
      </article>

      {isOwner ? (
        <>
          <section className="stack" aria-labelledby="edit-heading">
            <h2 id="edit-heading">Chỉnh sửa hồ sơ</h2>
            {/* key theo updatedAt: lưu xong tải lại -> form khởi tạo lại từ dữ liệu mới của server. */}
            <DossierForm
              key={dossier.updatedAt}
              dossierId={dossier._id}
              initial={valuesFromDossier(dossier)}
              onSaved={resource.reload}
            />
          </section>
          <DeleteDossier dossierId={dossier._id} title={dossier.title} />
        </>
      ) : authStatus !== 'signedIn' ? (
        <AuthPanel />
      ) : null}
    </>
  );
}
import { useEffect, useState } from 'react';
import { useAuth } from '../../auth/authContext';
import { ApiError, isAbortError } from '../../lib/apiClient';
import { describePetitionError, fetchMySignature, signPetition } from '../../lib/petitionApi';
import { usePulseDispatch, usePulseState } from '../../state/pulseContext';
import type { Petition } from '../../types/contracts';
import { displayedCount, progressPercent } from './petitionMath';

const numberFormat = new Intl.NumberFormat('vi-VN');

interface PetitionCardProps {
  petition: Petition;
  liveCount: number | undefined;
}

export function PetitionCard({ petition, liveCount }: PetitionCardProps) {
  const { status: authStatus, getIdToken } = useAuth();
  const { signedPetitionIds } = usePulseState();
  const dispatch = usePulseDispatch();
  const signed = signedPetitionIds.includes(petition._id);

  const [confirmed, setConfirmed] = useState<number | null>(null);
  const [optimisticFloor, setOptimisticFloor] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const count = displayedCount({ server: petition.signatureCount, live: liveCount, confirmed, optimisticFloor });
  const percent = progressPercent(count, petition.goal);
  const pending = optimisticFloor !== null;
  const headingId = `petition-${petition._id}-title`;

  // Tải lại trang sau khi đã ký -> hỏi server để khoá nút.
  useEffect(() => {
    if (authStatus !== 'signedIn' || signed) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const me = await fetchMySignature(petition._id, await getIdToken(), controller.signal);
        if (me.signed) dispatch({ type: 'petition/signed', petitionId: petition._id });
      } catch (err) {
        if (!isAbortError(err)) console.warn('[pulse-web] could not load signature status', err);
      }
    })();
    return () => controller.abort();
  }, [authStatus, signed, petition._id, getIdToken, dispatch]);

  async function handleSign() {
    if (signed || pending || authStatus !== 'signedIn') return;
    setError(null);
    setOptimisticFloor(count + 1);

    try {
      const updated = await signPetition(petition._id, await getIdToken());
      setConfirmed(updated.signatureCount);
      dispatch({ type: 'petition/signed', petitionId: petition._id });
      dispatch({
        type: 'announce',
        message: `Cảm ơn bạn đã ký. Petition hiện có ${numberFormat.format(updated.signatureCount)} chữ ký.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        dispatch({ type: 'petition/signed', petitionId: petition._id });
        dispatch({ type: 'announce', message: 'Bạn đã ký petition này trước đó.' });
      } else {
        const message = describePetitionError(err);
        setError(message);
        dispatch({ type: 'announce', message: `Ký thất bại: ${message}` });
      }
    } finally {
      setOptimisticFloor(null); // lỗi -> số tự trở về như cũ (rollback)
    }
  }

  let label = 'Ký tên ủng hộ';
  if (authStatus !== 'signedIn') label = 'Đăng nhập để ký';
  else if (signed) label = 'Bạn đã ký ✓';
  else if (pending) label = 'Đang ký…';

  return (
    <article className="petition-card" aria-labelledby={headingId}>
      <h2 id={headingId}>{petition.title}</h2>
      {petition.description ? <p className="petition-card__text">{petition.description}</p> : null}

      <p className="petition-card__count">
        <strong>{numberFormat.format(count)}</strong> / {numberFormat.format(petition.goal)} chữ ký ({percent}%)
      </p>
      <progress
        className="petition-card__progress"
        max={petition.goal}
        value={Math.min(count, petition.goal)}
        aria-label={`Tiến độ: ${percent}% mục tiêu`}
      />

      <div className="form-actions">
        <button
          className="button"
          type="button"
          aria-disabled={signed || pending || authStatus !== 'signedIn'}
          onClick={() => void handleSign()}
        >
          {label}
        </button>
      </div>

      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}
import { useState } from 'react';
import { useAuth } from '../auth/authContext';
import { AuthPanel } from '../components/AuthPanel';
import { ReelPlayer } from '../features/reels/ReelPlayer';
import { ReelUploadForm } from '../features/reels/ReelUploadForm';
import { useApiResource } from '../hooks/useApiResource';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { reelUrl, REELS_URL } from '../lib/reelApi';
import { ReelSchema, ReelSummaryListSchema, type ReelSummary } from '../types/contracts';
import '../styles/reels.css';

const NO_REELS: ReelSummary[] = [];

export default function ReelsPage() {
  useDocumentTitle('Reels Handcam');
  const { status: authStatus } = useAuth();
  const list = useApiResource(REELS_URL, ReelSummaryListSchema);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const reels = list.data ?? NO_REELS;
  const activeId = selectedId ?? reels[0]?._id ?? null;
  // Chỉ reel đang xem mới tải telemetry chi tiết.
  const detail = useApiResource(activeId ? reelUrl(activeId) : null, ReelSchema);
  const activeReel = detail.data?._id === activeId ? detail.data : null;

  let player = null;
  if (activeReel) {
    player = <ReelPlayer key={activeReel._id} reel={activeReel} />;
  } else if (activeId && detail.status === 'error') {
    player = (
      <div className="alert" role="alert">
        <p>Không tải được reel: {detail.error.message}</p>
        <button className="button" type="button" onClick={detail.reload}>
          Thử lại
        </button>
      </div>
    );
  } else if (activeId) {
    player = <p role="status">Đang tải reel…</p>;
  }

  return (
    <>
      <h1>Reels Handcam</h1>
      <p className="lead">Video quay tay góc nhìn người chơi, kèm HUD telemetry FPS và độ giật đồng bộ theo từng khung hình.</p>

      {list.status === 'error' && !list.data ? (
        <div className="alert" role="alert">
          <p>Không tải được danh sách reel: {list.error.message}</p>
          <button className="button" type="button" onClick={list.reload}>
            Thử lại
          </button>
        </div>
      ) : null}
      {list.status === 'loading' && !list.data ? <p role="status">Đang tải reels…</p> : null}

      <div className="reels-layout">
        <section aria-label="Trình phát reel">
          {list.data && reels.length === 0 ? <p>Chưa có reel nào. Hãy đăng reel đầu tiên!</p> : player}
        </section>

        {reels.length > 0 ? (
          <nav aria-label="Danh sách reel">
            <ul className="reel-list">
              {reels.map((reel) => (
                <li key={reel._id}>
                  <button
                    type="button"
                    className="reel-thumb"
                    aria-current={reel._id === activeId ? 'true' : undefined}
                    onClick={() => setSelectedId(reel._id)}
                  >
                    <img src={reel.posterUrl} alt="" width={96} height={64} loading="lazy" />
                    <span>
                      {reel.title}
                      <small>{reel.durationSec.toFixed(1)} giây</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      <section className="stack" aria-labelledby="reel-upload-heading">
        <h2 id="reel-upload-heading">Đăng reel mới</h2>
        {authStatus === 'signedIn' ? (
          <ReelUploadForm
            onCreated={(reel) => {
              list.reload();
              setSelectedId(reel._id);
            }}
          />
        ) : (
          <AuthPanel />
        )}
      </section>
    </>
  );
}
import { useAuth } from '../auth/authContext';
import { AuthPanel } from '../components/AuthPanel';
import { PetitionCard } from '../features/petitions/PetitionCard';
import { useApiResource } from '../hooks/useApiResource';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useLivePetitionCounts } from '../hooks/useLivePetitionCounts';
import { PETITIONS_URL } from '../lib/petitionApi';
import { isRealtimeConfigured } from '../lib/realtime';
import { PetitionListSchema } from '../types/contracts';
import '../styles/petitions.css';

export default function PetitionPage() {
  useDocumentTitle('Petition');
  const { status: authStatus } = useAuth();
  const { data, error, status, reload } = useApiResource(PETITIONS_URL, PetitionListSchema);
  const liveCounts = useLivePetitionCounts();

  return (
    <>
      <h1>Petition</h1>
      <p className="lead">Mỗi tài khoản ký một lần. Số chữ ký tự cập nhật khi có người khác ký.</p>
      <p className={`live-badge${isRealtimeConfigured ? ' live-badge--on' : ''}`}>
        {isRealtimeConfigured ? 'Trực tiếp' : 'Chưa bật real-time (thiếu VITE_PUSHER_*): tải lại trang để xem số mới'}
      </p>

      {authStatus !== 'signedIn' ? <AuthPanel /> : null}

      {status === 'error' && !data ? (
        <div className="alert" role="alert">
          <p>Không tải được petition: {error.message}</p>
          <button className="button" type="button" onClick={reload}>
            Thử lại
          </button>
        </div>
      ) : null}

      {status === 'loading' && !data ? <p role="status">Đang tải petition…</p> : null}

      {data ? (
        data.length === 0 ? (
          <p>Chưa có petition nào.</p>
        ) : (
          <ul className="petition-list">
            {data.map((petition) => (
              <li key={petition._id}>
                <PetitionCard petition={petition} liveCount={liveCounts[petition._id]} />
              </li>
            ))}
          </ul>
        )
      ) : null}
    </>
  );
}
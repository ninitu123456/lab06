import { Link, useParams } from 'react-router';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function DossierPage() {
  const { id = '' } = useParams();
  useDocumentTitle(`Hồ sơ ${id}`);

  return (
    <>
      <p>
        <Link to="/dossiers">← Tất cả hồ sơ</Link>
      </p>
      <h1>Hồ sơ {id}</h1>
      <p>Chi tiết hồ sơ và form chỉnh sửa (state machine) sẽ hoàn thiện ở commit 7.</p>
    </>
  );
}
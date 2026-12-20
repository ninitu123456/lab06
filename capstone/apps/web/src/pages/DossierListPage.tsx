import { Link } from 'react-router';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function DossierListPage() {
  useDocumentTitle('Hồ sơ bằng chứng');

  return (
    <>
      <h1>Hồ sơ bằng chứng</h1>
      <p>Danh sách hồ sơ #JusticeForHimassTanVuu (dữ liệu mẫu) sẽ được nối API ở commit 7.</p>
      <p>
        <Link to="/dossier/demo">Mở hồ sơ mẫu</Link>
      </p>
    </>
  );
}
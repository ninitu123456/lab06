import { Link } from 'react-router';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Không tìm thấy trang');

  return (
    <>
      <h1>Không tìm thấy trang</h1>
      <p>Đường dẫn này không tồn tại trong S3T Pulse.</p>
      <Link className="button" to="/">
        Về trang chủ
      </Link>
    </>
  );
}
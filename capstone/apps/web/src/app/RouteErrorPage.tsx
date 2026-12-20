import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

/** errorElement của route gốc: thay cả layout nên tự có landmark <main> riêng. */
export default function RouteErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? 'Không tìm thấy trang' : 'Đã có lỗi xảy ra';
  useDocumentTitle(title);

  return (
    <main id="main" className="error-page">
      <h1>{title}</h1>
      <p>{notFound ? 'Đường dẫn này không tồn tại.' : 'Trang gặp lỗi khi tải. Bạn thử lại sau nhé.'}</p>
      <Link className="button" to="/">
        Về trang chủ
      </Link>
    </main>
  );
}
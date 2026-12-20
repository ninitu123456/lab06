import { Link } from 'react-router';
import { NAV_ITEMS } from '../app/navigation';
import { SITE_NAME, useDocumentTitle } from '../hooks/useDocumentTitle';

export default function HomePage() {
  useDocumentTitle(SITE_NAME);

  return (
    <>
      <h1>S3T Pulse — Verified Civic & Media Hub</h1>
      <p className="lead">
        Một nền tảng gộp 6 lab: hồ sơ bằng chứng, Reels Handcam, petition real-time, Man Dan FC Crisis Tracker và trợ lý
        AI luôn xin phép bạn trước khi hành động.
      </p>

      <h2>Khám phá</h2>
      <ul className="card-grid">
        {NAV_ITEMS.filter((item) => item.to !== '/').map((item) => (
          <li key={item.to} className="card">
            <h3 className="card__title">
              <Link to={item.to}>{item.label}</Link>
            </h3>
            <p className="card__text">{item.description}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
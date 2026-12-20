import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { NavLink, Outlet } from 'react-router';
import { LiveAnnouncer } from '../components/LiveAnnouncer';
import { RouteAnnouncer } from '../components/RouteAnnouncer';
import { ThemeToggle } from '../components/ThemeToggle';
import { WebMcpProvider } from '../webmcp/WebMcpProvider';
import { NAV_ITEMS } from './navigation';

/**
 * App shell (Lab 1): landmark header/nav/main/footer + skip link.
 * Drawer dùng container query: rộng >= 56rem (của KHUNG app, không phải viewport) -> sidebar cố định;
 * hẹp hơn -> ẩn sau nút Menu (aria-expanded), Esc đóng và trả focus về nút.
 * WebMcpProvider: đăng ký tool WebMCP + dialog xin phép dùng chung cho mọi trang.
 */
export default function RootLayout() {
  const [navOpen, setNavOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navId = useId();

  const closeNav = (returnFocus: boolean) => {
    setNavOpen(false);
    if (returnFocus) toggleRef.current?.focus();
  };

  const handleNavKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && navOpen) {
      event.preventDefault();
      closeNav(true);
    }
  };

  return (
    <WebMcpProvider>
      <div className="app-shell">
        <a className="skip-link" href="#main">
          Bỏ qua tới nội dung chính
        </a>

        <header className="site-header">
          <NavLink to="/" className="brand">
            <span aria-hidden="true" className="brand__mark">
              ⚡
            </span>
            S3T Pulse
          </NavLink>
          <div className="site-header__actions">
            <ThemeToggle />
            <button
              ref={toggleRef}
              type="button"
              className="button nav-toggle"
              aria-expanded={navOpen}
              aria-controls={navId}
              onClick={() => setNavOpen((open) => !open)}
            >
              Menu
            </button>
          </div>
        </header>

        <div className="site-body">
          <nav
            id={navId}
            className="site-nav"
            data-open={navOpen}
            aria-label="Điều hướng chính"
            onKeyDown={handleNavKeyDown}
          >
            <ul>
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.to === '/'} onClick={() => closeNav(false)}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          {/* tabIndex -1: RouteAnnouncer đưa focus về đây sau mỗi lần chuyển trang. */}
          <main id="main" tabIndex={-1}>
            <Outlet />
          </main>
        </div>

        <footer className="site-footer">
          <p>
            S3T Pulse · Lab 6 mini project · UIT S3T · Dữ liệu hồ sơ và trận đấu là dữ liệu mẫu ·{' '}
            <a href="/llms.txt">llms.txt</a>
          </p>
        </footer>

        <RouteAnnouncer />
        <LiveAnnouncer />
      </div>
    </WebMcpProvider>
  );
}
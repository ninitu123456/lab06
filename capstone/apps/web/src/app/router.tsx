import type { ComponentType } from 'react';
import { createBrowserRouter } from 'react-router';
import RootLayout from './RootLayout';
import RouteErrorPage from './RouteErrorPage';

/** Code splitting: mỗi trang là 1 chunk riêng, chỉ tải khi người dùng mở trang đó. */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default });

/** React Router v7 (data mode): 1 layout chung + route con lazy cho từng module. */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    // Hiện trong lúc tải chunk của trang đầu tiên.
    hydrateFallbackElement: (
      <p className="route-loading" role="status">
        Đang tải S3T Pulse…
      </p>
    ),
    children: [
      { index: true, lazy: page(() => import('../pages/HomePage')) },
      { path: 'dossiers', lazy: page(() => import('../pages/DossierListPage')) },
      { path: 'dossier/:id', lazy: page(() => import('../pages/DossierPage')) },
      { path: 'reels', lazy: page(() => import('../pages/ReelsPage')) },
      { path: 'petition', lazy: page(() => import('../pages/PetitionPage')) },
      { path: 'tracker', lazy: page(() => import('../pages/TrackerPage')) },
      { path: 'agent', lazy: page(() => import('../pages/AgentPage')) },
      { path: '*', lazy: page(() => import('../pages/NotFoundPage')) },
    ],
  },
]);
import { createBrowserRouter } from 'react-router';
import AgentPage from '../pages/AgentPage';
import DossierListPage from '../pages/DossierListPage';
import DossierPage from '../pages/DossierPage';
import HomePage from '../pages/HomePage';
import NotFoundPage from '../pages/NotFoundPage';
import PetitionPage from '../pages/PetitionPage';
import ReelsPage from '../pages/ReelsPage';
import TrackerPage from '../pages/TrackerPage';
import RootLayout from './RootLayout';
import RouteErrorPage from './RouteErrorPage';

/** React Router v7 (data mode): 1 layout chung + route con cho từng module. */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'dossiers', element: <DossierListPage /> },
      { path: 'dossier/:id', element: <DossierPage /> },
      { path: 'reels', element: <ReelsPage /> },
      { path: 'petition', element: <PetitionPage /> },
      { path: 'tracker', element: <TrackerPage /> },
      { path: 'agent', element: <AgentPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
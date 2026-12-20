import { createBrowserRouter } from 'react-router';
import HomePage from '../pages/HomePage';

/**
 * React Router v7 (data mode). Layout + các route /reels, /dossier/:id, /tracker,
 * /petition, /agent được thêm ở commit 3.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <HomePage />,
  },
]);
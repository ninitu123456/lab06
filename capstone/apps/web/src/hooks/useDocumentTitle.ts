import { useEffect } from 'react';

export const SITE_NAME = 'S3T Pulse';

/** Mỗi trang có <title> riêng (WCAG 2.4.2 Page Titled). RouteAnnouncer đọc lại tiêu đề này. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title === SITE_NAME ? SITE_NAME : `${title} · ${SITE_NAME}`;
  }, [title]);
}
export interface NavItem {
  to: string;
  label: string;
  /** Mô tả ngắn cho thẻ ở trang chủ. */
  description: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Trang chủ', description: 'Tổng quan S3T Pulse' },
  { to: '/dossiers', label: 'Hồ sơ bằng chứng', description: 'Track A — hồ sơ #JusticeForHimassTanVuu' },
  { to: '/reels', label: 'Reels Handcam', description: 'Video POV 60fps kèm Telemetry HUD' },
  { to: '/petition', label: 'Petition', description: 'Chữ ký cập nhật real-time' },
  { to: '/tracker', label: 'Man Dan FC Tracker', description: 'Track B — chuỗi thua và khoảng cách áp chót' },
  { to: '/agent', label: 'Trợ lý WebMCP', description: 'Công cụ cho AI agent, luôn hỏi ý bạn trước' },
];
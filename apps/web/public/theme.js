// Chạy trước khi trang được vẽ, để người đã chọn theme tối không bị chớp nền sáng lúc tải.
// File riêng thay vì script viết thẳng trong HTML: CSP `script-src 'self'` vẫn cho chạy.
// Khoá và giá trị phải khớp src/lib/theme.ts.
try {
  const theme = localStorage.getItem('lab06-theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // localStorage bị chặn: theo hệ điều hành
}

/**
 * Đưa chữ không tin cậy (model viết, hoặc lấy từ trang và diff) vào Markdown của GitHub.
 * Không để nó tạo link, ảnh, HTML, ô bảng mới, nhắc tên người hay nhắc tới issue.
 */
export function escapeMarkdown(text: string): string {
  return (
    text
      // Ký tự điều khiển và ký tự đảo chiều chữ có thể làm nội dung hiện khác với nội dung thật.
      .replaceAll(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
      .trim()
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll(/[\\`*_{}[\]()#|!~]/g, '\\$&')
      // Chèn ký tự rộng bằng 0: GitHub không còn nhận ra @ten, #123, http://… và www.… để tạo link.
      .replaceAll(/[@#]|:(?=\/\/)|\bwww(?=\.)/gi, '$&\u200B')
  );
}

/** Code span: chỉ cần chặn dấu ` và dấu | vì Markdown bên trong không được diễn giải. */
export function codeSpan(text: string): string {
  return `\`${text.replaceAll(/[\p{Cc}\p{Cf}\s]+/gu, ' ').replaceAll('`', "'").replaceAll('|', '\\|')}\``;
}

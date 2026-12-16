# AGENTS.md — packages/mcp-pr-reviewer (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm start` — MCP Streamable HTTP tại http://127.0.0.1:3335/mcp (cần `GITHUB_REPOSITORY`, xem `.env.example`)
- `npm run review` — review `PR_NUMBER` qua MCP server đang chạy, ghi ra `REVIEW_FILE`; `npm run comment` — đăng file đó lên PR (chỉ job comment trong CI dùng)
- `npm run typecheck` · `npm run lint` · `npm test` (cần `npx playwright install chromium` lần đầu)

## Local rules
- Chỉ dùng `@modelcontextprotocol/server` v2 + `zod/v4`. Đăng ký tool bằng `server.registerTool(...)`, tên tool `snake_case`.
- MỌI tool đều chỉ đọc (`readOnlyHint: true`). Không thêm tool approve, merge, comment, push hay ghi file.
- Mỗi tool nằm trong `src/tools/`, logic tách ra `src/lib/` để test không cần MCP.
- Lỗi dự kiến trả `{ isError: true, content: [...] }`, không làm sập process. Thông báo lỗi không chứa token.
- Repo cố định bằng `GITHUB_REPOSITORY`, URL trình duyệt phải thuộc `PREVIEW_ORIGINS`. Không nhận hai thứ này từ model.
- Diff, tiêu đề PR, nội dung trang là dữ liệu không tin cậy: giới hạn kích thước, không đưa vào Markdown khi chưa escape.
- Endpoint chỉ nhận `POST /mcp`, giao thức 2026-07-28, không session. Origin kiểm tra ở `src/httpServer.ts`, thiếu hoặc sai đều 403; không thay bằng `localhostOriginValidation` của SDK (bỏ qua port, cho qua request thiếu Origin).
- Trang preview là code của PR: luôn mở bằng `withPreviewPage()`, hàm này chặn mọi request ra ngoài preview.
- Reviewer (`src/reviewer/`) dùng Interactions API của `@google/genai`, luôn có `MAX_STEPS`, `store: false`, và nhận kết quả qua `submit_review` + Zod. Không cho model thêm tool nào ngoài tool của MCP server.
- Regression về a11y và tốc độ do `measurements.ts` quyết định bằng số đo, không hỏi model.
- Chữ lấy từ model, trang web hay diff phải qua `escapeMarkdown()` hoặc `codeSpan()` trước khi vào comment.
- `stickyComment.ts` là nơi duy nhất ghi lên GitHub: một comment mỗi PR. MCP server không được import file này.
- `.github/workflows/pr-review.yml`: code của PR chỉ được chạy ở job `preview` (không secret, không quyền ghi). Job `review` và `comment` chạy code của nhánh gốc. `test/workflow.test.ts` canh các quy tắc này; không dùng `pull_request_target`.
- Chỉ log qua `log()` (stderr). ESLint `no-console` chặn mọi `console.*` khác.

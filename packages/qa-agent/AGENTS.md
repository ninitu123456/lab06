# AGENTS.md — packages/qa-agent (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run qa` (cần `.env` có `GOOGLE_GENERATIVE_AI_API_KEY` và web đang chạy ở `TARGET_URL`)
- `npm run typecheck` · `npm run lint` · `npm test` (test tích hợp cần Google Chrome)

## Local rules
- `ToolLoopAgent` BẮT BUỘC giữ `stopWhen: isStepCount(15)` và `toolApproval: { applyPatch: 'user-approval' }`. Không nới.
- `applyPatch` chỉ ghi trong `PATCH_ROOT`, chỉ `.tsx/.jsx/.ts/.css`, và chỉ khi nội dung sau patch qua `ts.transpileModule` không lỗi cú pháp.
- Browser MCP chỉ cấp tool đọc (`PLAYWRIGHT_ALLOWED`, `DEVTOOLS_ALLOWED`). Không thêm click/type/evaluate/run_code.
- Lịch sử hội thoại giữa các vòng duyệt dùng `result.responseMessages` (KHÔNG dùng `result.response.messages`).
- Spawn MCP server bằng `process.execPath` + `resolveBin()` — không dùng `npx`, không import đường dẫn nội bộ của package.
- `--no-sandbox` chỉ khi `MCP_BROWSER_NO_SANDBOX=true` (container chạy bằng root).
- Test dùng `scriptedModel` (MockLanguageModelV4); không gọi Gemini thật trong `npm test`.
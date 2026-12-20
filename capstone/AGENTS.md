# AGENTS.md — capstone/ (S3T Pulse mini project; ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Structure (Slide 43)
- `apps/web` — React 19 + TS strict + React Router v7 + WebMCP (dev :5175, preview :4175)
- `apps/api` — Express 5 + Mongoose 8 + Firebase Bearer + Cloudinary signer + Pusher (127.0.0.1:5100)
- `packages/mcp-audit` — MCP Server v2 + ToolLoopAgent QA
- `tests/e2e` — Playwright accessibility & flow suite

## Commands (mỗi app)
- `npm run dev` · `npm run typecheck` · `npm run lint` · `npm test` · `npm run build`

## Rules
- React 19 `createRoot`; TypeScript strict, KHÔNG `any`; Zod parse mọi response API, payload real-time và form.
- WCAG 2.2 AA: landmark ngữ nghĩa, skip link, touch target ≥ 44px, focus-visible, không bẫy bàn phím; Lighthouse ≥ 95.
- Media chỉ đi qua Cloudinary signed direct upload — 0 byte media qua RAM backend; secret chỉ ở `.env` phía server.
- WebMCP: mọi tool có tác dụng phụ phải qua `requestUserInteraction` (dialog xin đồng ý).
- MCP agent: `stopWhen: isStepCount(15)`, tool ghi luôn `toolApproval: 'user-approval'`.
- Dữ liệu hồ sơ / trận đấu là dữ liệu mẫu hư cấu, trung lập. Video Reels tự sinh, không dùng footage có bản quyền.
- Forbidden: `gridfs-stream`, `ReactDOM.render`, Firebase v8, `*.herokuapp.com`, MCP v1 `server.tool()`, `maxSteps`.
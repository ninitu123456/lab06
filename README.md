# Lab 06 — Media Social Architecture, AI Agents for Web Dev & 2026 Career Readiness

UIT – VNUHCM · Smart Software System Team (S3T)

- Sinh viên: Nguyễn Ngọc Thiên Tú — MSSV 24521911

## Cấu trúc repo (monorepo)

```
lab06/
├── AGENTS.md               # Luật cho AI agent (Linux Foundation AAIF)
├── AI_FAILURE_AUDIT.md     # Nhật ký lỗi/hallucination của AI (15% điểm)
├── TASK_DECOMPOSITION.md   # Phân rã task theo từng exercise
├── docs/                   # Tài liệu kiến trúc (ADR, sơ đồ)
├── apps/
│   ├── web/                # React 19 + TypeScript strict + Vite
│   └── api/                # Express 5 + Mongoose 8 + Cloudinary signer
├── packages/
│   └── mcp-audit-server/   # Custom MCP Server v2
└── tests/
    └── e2e/                # Playwright
```

## Chạy `apps/web`

```powershell
cd apps\web
npm install
Copy-Item .env.example .env   # rồi điền cấu hình Firebase + Pusher
npm run dev                   # http://localhost:5173
```

Kiểm chứng: `npm run typecheck` · `npm run lint` · `npm test` · `npm run build`

## Tài liệu kiến trúc

- [Exercise 1.1 — GridFS → Cloudinary Signed Direct Upload](docs/exercise-1.1-storage-architecture.md)

## Tiến độ

| Exercise | Nội dung | Trạng thái |
|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | ✅ Hoàn thành |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | ✅ Hoàn thành |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | ✅ Hoàn thành |
| 1.2 | Express 5 Signing API & Multer Security | ⏳ Tiếp theo |
| 2.1 | Custom MCP Server (v2 SDK) | Chưa |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | Chưa |
| 3.1 | AGENTS.md Standard & Verification CI Gates | Chưa |
| 3.2 | Job-Winning Web Developer Skills in 2026 | Chưa |
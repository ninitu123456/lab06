# TASK_DECOMPOSITION.md — Lab 6

Phân rã từng exercise thành task nhỏ, mỗi task ứng với một atomic commit (tối đa 5 commit/exercise).

## Tổng quan

| # | Exercise | Thư mục chính |
|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | `apps/web` |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | `apps/web` |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | `docs/`, `apps/api` |
| 1.2 | Express 5 Signing API & Multer Security | `apps/api` |
| 2.1 | Custom MCP Server (v2 SDK) | `packages/mcp-audit-server` |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | `packages/mcp-audit-server` |
| 3.1 | AGENTS.md Standard & Verification CI Gates | `AGENTS.md`, `.github/workflows` |
| 3.2 | Job-Winning Web Developer Skills in 2026 | `docs/` |

---

## Exercise 0.1 — React 19 createRoot, TS Strict & Auth Hygiene

**Mục tiêu:** Sửa legacy p.5 & p.18 — bỏ `ReactDOM.render`, chặn network storm do auth re-subscribe theo phím gõ, sửa lỗi WCAG, nâng lên Firebase Modular SDK.

| Commit | Task | Yêu cầu của thầy được đáp ứng |
|---|---|---|
| 1 | Khung repo + AGENTS.md, AI_FAILURE_AUDIT.md, TASK_DECOMPOSITION.md, .gitignore | Governance contract, `.env` gitignored |
| 2 | Scaffold `apps/web` (Vite + React 19 + TS strict), `createRoot` có kiểm tra container, script `typecheck` | Purge ReactDOM.render, Strict Type Safety |
| 3 | Env `VITE_*` validate bằng Zod, Firebase Modular SDK, Zod schema SignIn/SignUp | Secret Isolation, Modernize Auth SDK, Zod runtime schema |
| 4 | `useAuth` (subscribe 1 lần, cleanup), `AuthDialog` (`<dialog>`, `useId`, `onSubmit`), `App` không `<center>` | Kill Keystroke Auth Storms, Semantic Accessible Modals, Standardized Form Handling, bỏ HTML4 |
| 5 | Kiểm chứng (typecheck, lint, build, quét bundle) + ghi AI_FAILURE_AUDIT | Verification discipline |

**Tiêu chí hoàn thành:**
- [ ] `npm run typecheck` 0 lỗi
- [ ] `npm run lint` 0 lỗi
- [ ] Không còn `ReactDOM.render`, `<center>`, `firebase/compat`
- [ ] `onAuthStateChanged` chỉ đăng ký 1 lần (deps `[]`) và có unsubscribe
- [ ] Mọi `<input>` có `<label htmlFor>` liên kết qua `useId()`
- [ ] `.env` không bị commit; có `.env.example`
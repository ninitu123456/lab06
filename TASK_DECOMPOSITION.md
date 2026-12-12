# TASK_DECOMPOSITION.md — Lab 6

Phân rã từng exercise thành task nhỏ, mỗi task ứng với một atomic commit (tối đa 5 commit/exercise).

## Tổng quan

| # | Exercise | Thư mục chính | Trạng thái |
|---|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | `apps/web` | ✅ Hoàn thành |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | `apps/web` | ⏳ Tiếp theo |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | `docs/`, `apps/api` | Chưa |
| 1.2 | Express 5 Signing API & Multer Security | `apps/api` | Chưa |
| 2.1 | Custom MCP Server (v2 SDK) | `packages/mcp-audit-server` | Chưa |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | `packages/mcp-audit-server` | Chưa |
| 3.1 | AGENTS.md Standard & Verification CI Gates | `AGENTS.md`, `.github/workflows` | Chưa |
| 3.2 | Job-Winning Web Developer Skills in 2026 | `docs/` | Chưa |

---

## Exercise 0.1 — React 19 createRoot, TS Strict & Auth Hygiene ✅

**Mục tiêu:** Sửa legacy p.5 & p.18 — bỏ `ReactDOM.render`, chặn network storm do auth re-subscribe theo phím gõ, sửa lỗi WCAG, nâng lên Firebase Modular SDK.

| Commit | Task | Yêu cầu của thầy được đáp ứng | File chính |
|---|---|---|---|
| 1 | Khung repo + governance docs | Governance contract, `.env` gitignored | `AGENTS.md`, `AI_FAILURE_AUDIT.md`, `TASK_DECOMPOSITION.md`, `.gitignore` |
| 2 | Scaffold Vite + React 19 + TS strict + ESLint; `createRoot` có guard; script `typecheck` | Purge ReactDOM.render, Strict Type Safety | `apps/web/src/main.tsx`, `tsconfig.app.json` |
| 3 | Env `VITE_*` validate bằng Zod; Firebase Modular SDK; Zod schema SignIn/SignUp | Secret Isolation, Modernize Auth SDK, Zod runtime schema | `src/lib/env.ts`, `src/lib/firebase.ts`, `src/types/auth.ts`, `.env.example` |
| 4 | `useAuth` subscribe 1 lần + cleanup; `AuthDialog` (`<dialog>`, `useId`, `onSubmit`); `App` không `<center>` | Kill Keystroke Auth Storms, Semantic Accessible Modals, Standardized Form Handling, bỏ HTML4 | `src/hooks/useAuth.ts`, `src/components/AuthDialog.tsx`, `src/App.tsx` |
| 5 | Kiểm chứng + AI_FAILURE_AUDIT entry #1, #2 | Verification discipline | `AI_FAILURE_AUDIT.md`, `TASK_DECOMPOSITION.md`, `README.md` |

**Legacy → Modern:**

| Legacy (Lab 6 cũ) | Modern (đã làm) |
|---|---|
| `ReactDOM.render(<App/>, root)` (p.18) | `createRoot(container).render(<StrictMode><App/></StrictMode>)` + guard `if (!container) throw` |
| `useEffect(() => { auth.onAuthStateChanged(...) }, [user, username])` (p.5) | `useEffect(() => onAuthStateChanged(auth, cb), [])` → subscribe 1 lần, trả về unsubscribe |
| `firebase.auth()` (v8 namespaced) | `getAuth(app)`, `signInWithEmailAndPassword(auth, ...)` (Modular, tree-shakeable) |
| `<center>`, `<Input>` không label, `<Button onClick>` | `<main>` + CSS flex, `<label htmlFor={useId()}>`, native `<form onSubmit>` trong `<dialog>` |
| Config hardcode trong code | `VITE_*` trong `.env` (gitignored) + validate bằng Zod |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck` 0 lỗi
- [x] `npm run lint` (ESLint) 0 lỗi
- [x] `npm run build` thành công
- [x] Không còn `ReactDOM.render`, `<center>`, `firebase/compat`, `form-data` trong `src/`
- [x] `onAuthStateChanged` chỉ đăng ký 1 lần (deps `[]`) và có unsubscribe
- [x] Gõ phím trong form không phát sinh request mạng
- [x] Mọi `<input>` có `<label htmlFor>` liên kết qua `useId()`
- [x] `.env` không bị commit; có `.env.example`
- [x] Bundle `dist/` không chứa secret
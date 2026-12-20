# Bằng chứng Lab 6 — mục lục ảnh

Mọi ảnh là output hoặc UI **thật** ở thời điểm chạy (2026-12-13), tái tạo bằng `npm run evidence` trong `apps/web`
(script: [apps/web/evidence/capture.evidence.ts](../../apps/web/evidence/capture.evidence.ts), cấu hình [apps/web/playwright.evidence.config.ts](../../apps/web/playwright.evidence.config.ts)).

- **Ảnh terminal:** lệnh chạy thật bằng `spawnSync`; stdout và stderr được đưa vào một trang HTML kiểu terminal rồi chụp. Dòng đầu mỗi khối ghi thư mục, thời điểm và lệnh; dòng cuối ghi exit code thật.
- **Ảnh UI:** app chạy với env giả; mạng được cô lập bằng fixture `auto` trong [apps/web/e2e/fixtures.ts](../../apps/web/e2e/fixtures.ts) (mock `/api/v2/posts`, chặn Cloudinary và Pusher), nên ảnh trong bài viết hiện khung trống.
- **Ảnh GitHub:** repo public, chụp không đăng nhập.
- Trước khi render, mọi đoạn text đi qua `assertNoSecrets()`; text khớp `AIza…`, `PRIVATE KEY`, `api_secret` hoặc `_SECRET=` thì không tạo ảnh. Không có ảnh nào chụp `.env` hay dashboard của dịch vụ bên ngoài.

Tài liệu bằng chứng dạng văn bản: [2.2-qa-agent/exercise-2.2-qa-run.md](2.2-qa-agent/exercise-2.2-qa-run.md) · [3.1-ci-gates/exercise-3.1-ci.md](3.1-ci-gates/exercise-3.1-ci.md)

## 0.1 — React 19 createRoot, TS Strict & Auth Hygiene

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-quality-gates-web.png](0.1-react19-auth/01-quality-gates-web.png) | `npm run typecheck`, `lint`, `test`, `build` của apps/web: tất cả exit 0, 10 test | TS strict 0 lỗi, ESLint 0 lỗi, build được |
| [02-auth-dialog-labels.png](0.1-react19-auth/02-auth-dialog-labels.png) | Dialog "Đăng ký" (`<dialog>` gốc) mở, đủ label Username / Email / Mật khẩu (`useId`) | Form có label gắn với input (WCAG 1.3.1) |
| [03-auth-dialog-zod-errors.png](0.1-react19-auth/03-auth-dialog-zod-errors.png) | Submit form rỗng → 3 lỗi Zod hiển thị dưới từng ô, viền đỏ (`aria-invalid="true"` được assert trong script) | Validate bằng Zod trước khi gọi Firebase |
| [04-no-legacy-patterns.png](0.1-react19-auth/04-no-legacy-patterns.png) | `git grep` `ReactDOM.render(` / `firebase/compat` → không khớp (exit 1); `<center` chỉ còn trong comment giải thích việc thay bằng `<main>` | Không dùng API legacy |

![01](0.1-react19-auth/01-quality-gates-web.png)
![02](0.1-react19-auth/02-auth-dialog-labels.png)
![03](0.1-react19-auth/03-auth-dialog-zod-errors.png)
![04](0.1-react19-auth/04-no-legacy-patterns.png)

## 0.2 — Native FormData, Stable Keys & Delta Feed Sync

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-feed-cards.png](0.2-feed-delta-sync/01-feed-cards.png) | Feed render 2 bài từ API mock | Feed đọc từ `/api/v2/posts` (render theo `key=_id`, xem `PostStream.tsx`) |
| [02-aria-pressed-toggle.png](0.2-feed-delta-sync/02-aria-pressed-toggle.png) | Sau khi focus nút "Thích" và bấm **Space**: nút thành "Đã thích" (`aria-pressed="true"` được assert), có vòng focus | Nút toggle là `<button>` thật, dùng được bằng bàn phím |
| [03-vitest-mergePost.png](0.2-feed-delta-sync/03-vitest-mergePost.png) | 4 test `mergePost` / `mergePosts`, gồm "ignores a duplicate _id (optimistic insert + Pusher echo)" | Delta sync dedupe theo `_id` |

![01](0.2-feed-delta-sync/01-feed-cards.png)
![02](0.2-feed-delta-sync/02-aria-pressed-toggle.png)
![03](0.2-feed-delta-sync/03-vitest-mergePost.png)

## 1.1 — Replacing Legacy GridFS with Presigned Storage

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-architecture-diagram.png](1.1-direct-upload/01-architecture-diagram.png) | Sơ đồ mermaid trong [docs/exercise-1.1-storage-architecture.md](../exercise-1.1-storage-architecture.md) §2, render bằng mermaid 11 | Kiến trúc direct upload 3 bước, binary không qua Express |
| [02-vitest-mediaUpload.png](1.1-direct-upload/02-vitest-mediaUpload.png) | 6 test `mediaUpload`: 200, chỉ gửi metadata + Bearer, 401, sai schema, MIME bị chặn trước khi gọi mạng, không có API secret | Hợp đồng Zod + kiểm tra `res.ok` + không lộ secret |

![01](1.1-direct-upload/01-architecture-diagram.png)
![02](1.1-direct-upload/02-vitest-mediaUpload.png)

## 1.2 — Express 5 Signing API & Multer v2.5 Security

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-vitest-supertest.png](1.2-express-signing-api/01-vitest-supertest.png) | 16 test apps/api: magic bytes (5), `/media/sign` (401/400/200), `/media/avatar` (401, exe giả jpeg, >5MB, MIME), `/posts` (401, caption rỗng) | Bearer 401, Zod 400, Multer `fileFilter` + `limits` + magic bytes |
| [02-versions.png](1.2-express-signing-api/02-versions.png) | `npm ls`: express@5.3.0, mongoose@8.24.13, multer@2.5.0 | Express 5, Mongoose 8, Multer ≥ 2.3 |
| 03-health-and-401.png | **không có**: API không chạy sẵn lúc chụp (`curl http://127.0.0.1:5000/api/health` → không kết nối). Script không tự bật API vì cần MongoDB và `.env` thật. Hành vi 401 đã được chứng minh bằng Supertest ở ảnh 01 | — |

![01](1.2-express-signing-api/01-vitest-supertest.png)
![02](1.2-express-signing-api/02-versions.png)

## 2.1 — Custom MCP Server (v2 SDK)

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-vitest-mcp.png](2.1-mcp-server/01-vitest-mcp.png) | 18 test: scanner, protocol (input + output schema, `structuredContent`, `isError`), stdio "writes nothing but JSON-RPC to stdout" | Hợp đồng MCP v2, kỷ luật stdout |
| [02-origin-403.png](2.1-mcp-server/02-origin-403.png) | Script tự bật `npm run start:http`; `curl` với `Origin: http://evil.example` → **403**, với `Origin: http://localhost:3333` → **200** + `structuredContent`; server log `rejected ... origin=http://evil.example`; sau đó tự dừng server | Origin guard chống DNS rebinding, bind 127.0.0.1 |
| [03-scan-pass.png](2.1-mcp-server/03-scan-pass.png) | `npm run scan` trên repo thật → `PASS: no findings`, exit 0 | Repo sạch secret và lỗi WCAG |

![01](2.1-mcp-server/01-vitest-mcp.png)
![02](2.1-mcp-server/02-origin-403.png)
![03](2.1-mcp-server/03-scan-pass.png)

## 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-vitest-qa-agent.png](2.2-qa-agent/01-vitest-qa-agent.png) | 15 test: `toolApproval` (dừng / ghi khi duyệt / không ghi khi từ chối), `isStepCount(15)`, sandbox, guard cú pháp, multi-round, chỉ tool Playwright đọc | Agent có giới hạn bước, cần duyệt tay, least privilege |
| [02-live-gemini-run.png](2.2-qa-agent/02-live-gemini-run.png) | **Trích nguyên văn** log chạy thật đã ghi trong [exercise-2.2-qa-run.md](2.2-qa-agent/exercise-2.2-qa-run.md) (Lần 1 từ chối `⊘`, Lần 2b duyệt `✓`); **không** chạy lại Gemini, nên không ghi exit code | Agent gọi audit tools, `browser_snapshot`, `applyPatch` qua cổng duyệt |

![01](2.2-qa-agent/01-vitest-qa-agent.png)
![02](2.2-qa-agent/02-live-gemini-run.png)

## 3.1 — AGENTS.md Standard & Verification CI Gates

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-ci-green-main.png](3.1-ci-gates/01-ci-green-main.png) | [Run 49070872178](https://github.com/ninitu123456/lab06/actions/runs/49070872178) trên `main` (commit `4ddb53a`): Success, e2e + governance + matrix quality 4 job đều xanh | 6 job xanh trên `main` |
| [02-ci-blocked-demo-pr.png](3.1-ci-gates/02-ci-blocked-demo-pr.png) | [Run 49069689530](https://github.com/ninitu123456/lab06/actions/runs/49069689530) của PR #1 "DO NOT MERGE": Failure, governance đỏ, matrix quality đỏ, e2e xanh | CI chặn lỗi cài sẵn |
| [02b-demo-pr-closed.png](3.1-ci-gates/02b-demo-pr-closed.png) | [PR #1](https://github.com/ninitu123456/lab06/pull/1): trạng thái **Closed** (không merge), 2 commit, comment "Closed: CI correctly blocked planted defects" (ảnh bổ sung ngoài danh sách gốc, vì trang run không hiện trạng thái PR) | PR lỗi không được merge |
| [03-playwright-e2e.png](3.1-ci-gates/03-playwright-e2e.png) | `npm run test:e2e` → 5 passed (feed, aria-pressed, dialog, 2 lần quét axe) | E2E + axe WCAG 2.2 AA |
| [04-agents-md-hierarchy.png](3.1-ci-gates/04-agents-md-hierarchy.png) | `git ls-files "*AGENTS.md"` → file gốc + 4 file con; tiêu đề mỗi file ghi "ưu tiên hơn AGENTS.md gốc" | Phân cấp AGENTS.md theo package |

![01](3.1-ci-gates/01-ci-green-main.png)
![02](3.1-ci-gates/02-ci-blocked-demo-pr.png)
![02b](3.1-ci-gates/02b-demo-pr-closed.png)
![03](3.1-ci-gates/03-playwright-e2e.png)
![04](3.1-ci-gates/04-agents-md-hierarchy.png)

## 3.2 — Job-Winning Web Developer Skills in 2026

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-all-gates-summary.png](3.2-career/01-all-gates-summary.png) | Tổng hợp từ cùng lần chạy: Vitest 10 / 16 / 18 / 15, E2E 5 passed, scan PASS, build OK, `AI_FAILURE_AUDIT.md` có 26 entry | Số liệu nền cho ma trận kỹ năng ([exercise-3.2-career-skills.md](../exercise-3.2-career-skills.md)) |

![01](3.2-career/01-all-gates-summary.png)

## Homework 1 — Media Social Platform

Chạy ngày 2026-12-16. Ảnh tạo bằng [apps/web/evidence/hw1.evidence.ts](../../apps/web/evidence/hw1.evidence.ts) với mạng được mock. Đối chiếu từng yêu cầu: [docs/homework/hw1-media-social.md](../homework/hw1-media-social.md).

| File | Mô tả |
|---|---|
| [01-feed-stories.png](hw1-media-social/01-feed-stories.png) | Feed và dải story |
| [02-story-viewer-keyboard.png](hw1-media-social/02-story-viewer-keyboard.png) | Story viewer mở bằng Enter, chuyển story bằng phím → |
| [03-optimistic-card.png](hw1-media-social/03-optimistic-card.png) | Card tạm "Đang đăng…" và thanh tiến độ |
| [05-mongodb-indexes.png](hw1-media-social/05-mongodb-indexes.png) | Index của `posts` và `stories` trên MongoDB thật ở máy, tạo từ model của app: unique `clientRequestId`, TTL `expiresAt` |
| [axe-results.txt](hw1-media-social/axe-results.txt) | axe: 0 vi phạm trên 3 màn hình |
| [vitest-api.txt](hw1-media-social/vitest-api.txt), [vitest-web.txt](hw1-media-social/vitest-web.txt) | 34 test API, 37 test web |
| [e2e-web.txt](hw1-media-social/e2e-web.txt) | 13 test Playwright |
| [static-checks.txt](hw1-media-social/static-checks.txt) | typecheck, lint, build |

## Homework 2 — Custom WebDev MCP Server & QA Agent

Chạy ngày 2026-12-16. Đối chiếu từng yêu cầu: [docs/homework/hw2-a11y-dev-agent.md](../homework/hw2-a11y-dev-agent.md).

| File | Mô tả |
|---|---|
| [mcp-tools-list-stdio.txt](hw2-a11y-dev-agent/mcp-tools-list-stdio.txt) | `tools/list` qua stdio: 3 tool, schema và annotations; log nằm ở stderr |
| [http-origin-403.txt](hw2-a11y-dev-agent/http-origin-403.txt) | Origin lạ nhận 403, localhost nhận 200, server chỉ nghe 127.0.0.1 |
| [vitest.txt](hw2-a11y-dev-agent/vitest.txt) | 77 test, gồm test chạy Chromium thật |
| [static-checks.txt](hw2-a11y-dev-agent/static-checks.txt) | typecheck, lint |

## Homework 3 — Man Dan FC Crisis & Table Tracker

Chạy ngày 2026-12-16 trên bản build production ở máy. Ảnh và log axe, Sentry tạo bằng `npm run evidence` trong `apps/mandan-tracker`. Đối chiếu từng yêu cầu: [docs/homework/hw3-mandan-tracker.md](../homework/hw3-mandan-tracker.md).

| File | Mô tả |
|---|---|
| [01-desktop.png](hw3-mandan-tracker/01-desktop.png) | Cả trang trên desktop |
| [02-fan-story-dialog.png](hw3-mandan-tracker/02-fan-story-dialog.png) | Story phản ứng của fan đang mở |
| [03-mobile-360.png](hw3-mandan-tracker/03-mobile-360.png) | Cả trang trên điện thoại 360px, không tràn ngang |
| [axe.txt](hw3-mandan-tracker/axe.txt) | axe: 0 vi phạm trên trang, trong dialog và ở 360px |
| [vitest.txt](hw3-mandan-tracker/vitest.txt), [e2e.txt](hw3-mandan-tracker/e2e.txt) | 58 test Vitest, 12 test Playwright |
| [lighthouse-summary.txt](hw3-mandan-tracker/lighthouse-summary.txt), [HTML](hw3-mandan-tracker/lighthouse-median.html), [JSON](hw3-mandan-tracker/lighthouse-median.json) | Lighthouse 3 lần chạy, 100 ở cả 4 hạng mục |
| [sentry-web-vitals.txt](hw3-mandan-tracker/sentry-web-vitals.txt) | LCP, INP, CLS trong gói tin Sentry (DSN giả, request bị chặn trong trình duyệt) |
| [static-checks.txt](hw3-mandan-tracker/static-checks.txt) | typecheck, lint, build, `npm audit` |
| [04-github-actions.png](hw3-mandan-tracker/04-github-actions.png) | [Run 49805283879](https://github.com/ninitu123456/lab06/actions/runs/49805283879) trên commit `d69aaad`: 4 job xanh, đã deploy |
| [05-lighthouse-ci.png](hw3-mandan-tracker/05-lighthouse-ci.png) | Báo cáo Lighthouse của run trên: 100 ở cả 4 hạng mục |
| [06-live-desktop.png](hw3-mandan-tracker/06-live-desktop.png), [07-live-mobile-360.png](hw3-mandan-tracker/07-live-mobile-360.png) | Trang production https://lab06-two.vercel.app/ sau khi deploy |
| [08-live-headers-csp.png](hw3-mandan-tracker/08-live-headers-csp.png), [.txt](hw3-mandan-tracker/08-live-headers-csp.txt) | Header của production, gồm CSP (output của `curl -I`) |
| [09-live-sentry-test.png](hw3-mandan-tracker/09-live-sentry-test.png) | Màn hình báo lỗi trên production sau khi bấm nút `/?sentry-test` |

## Bonus A1 — Optimistic UI, Idempotency & Offline Queue

Tài liệu: [docs/bonus/a1-offline-queue.md](../bonus/a1-offline-queue.md). Ảnh tạo bằng `npx playwright test -c playwright.evidence.config.ts a1`.

| File | Mô tả |
|---|---|
| [01-pending-sync-badge.png](bonus-a1-offline-queue/01-pending-sync-badge.png) | Đăng bài khi offline: card có badge "Đang chờ đồng bộ" và nút Huỷ |
| [02-synced-after-online.png](bonus-a1-offline-queue/02-synced-after-online.png) | Có mạng trở lại: bài tự gửi, badge biến mất |
| [03-timeout-failure-banner.png](bonus-a1-offline-queue/03-timeout-failure-banner.png) | Timeout: card bị gỡ khỏi feed, form hiện banner Thử lại / Huỷ |
| [04-failure-banner-360px.png](bonus-a1-offline-queue/04-failure-banner-360px.png) | Banner trên màn hình 360px, không tràn ngang |
| [indexeddb-outbox.txt](bonus-a1-offline-queue/indexeddb-outbox.txt) | Nội dung IndexedDB trước và sau khi đồng bộ |
| [mongodb-concurrent-posts.txt](bonus-a1-offline-queue/mongodb-concurrent-posts.txt) | 10 request song song trên MongoDB thật chỉ tạo 1 document |

## Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge

Tài liệu: [docs/bonus/a2-polyglot-db.md](../bonus/a2-polyglot-db.md). Chạy trên PostgreSQL 17, Redis 7 và MongoDB thật; Firebase và Pusher là giả. Ảnh 03, 04, 05 là nội dung file `.txt` tương ứng được dựng thành ảnh.

| File | Mô tả |
|---|---|
| [01-prisma-studio-audit-log.png](bonus-a2-polyglot-db/01-prisma-studio-audit-log.png) | Prisma Studio: một lần xác minh là 2 dòng `requested`, `completed` |
| [02-prisma-studio-schema.png](bonus-a2-polyglot-db/02-prisma-studio-schema.png) | Prisma Studio: sơ đồ các bảng và khoá ngoại |
| [03-psql-tables-indexes.png](bonus-a2-polyglot-db/03-psql-tables-indexes.png), [psql-schema.txt](bonus-a2-polyglot-db/psql-schema.txt) | Bảng, index, khoá ngoại, trigger đọc từ PostgreSQL |
| [04-psql-append-only.png](bonus-a2-polyglot-db/04-psql-append-only.png), [psql-append-only.txt](bonus-a2-polyglot-db/psql-append-only.txt) | UPDATE, DELETE, TRUNCATE bị trigger từ chối; `EXPLAIN` dùng index `(target_id, action_timestamp)` |
| [05-rate-limit-429.png](bonus-a2-polyglot-db/05-rate-limit-429.png), [rate-limit-429.txt](bonus-a2-polyglot-db/rate-limit-429.txt) | Lượt ký thứ 21 nhận 429 kèm `Retry-After` |
| [moderation-flow.txt](bonus-a2-polyglot-db/moderation-flow.txt) | Đăng bài, bị từ chối khi chưa có quyền, xác minh, nhật ký, sự kiện Pusher |
| [06-github-actions.png](bonus-a2-polyglot-db/06-github-actions.png) | [Run 49878439838](https://github.com/ninitu123456/lab06/actions/runs/49878439838) trên commit `3316c9c`: 8 job xanh, có job `integration` |
| [vitest-api.txt](bonus-a2-polyglot-db/vitest-api.txt), [vitest-integration.txt](bonus-a2-polyglot-db/vitest-integration.txt) | 70 unit test, 30 integration test |
| [static-checks.txt](bonus-a2-polyglot-db/static-checks.txt) | typecheck, lint, quét secret |

## Bonus A3 — Streamable HTTP MCP PR Reviewer

Tài liệu: [docs/bonus/a3-pr-reviewer.md](../bonus/a3-pr-reviewer.md). Lấy từ [PR #2](https://github.com/ninitu123456/lab06/pull/2) trên GitHub, khi chưa có `GEMINI_API_KEY`: bảng chỉ có phần đo.

| File | Mô tả |
|---|---|
| [01-bot-comment-updated.png](bonus-a3-pr-reviewer/01-bot-comment-updated.png) | Comment của bot sau lần chạy thứ hai, có nhãn "edited" |
| [02-run-1-summary.png](bonus-a3-pr-reviewer/02-run-1-summary.png) | Workflow PR Review: preview → review → comment |
| [review-run-1.md](bonus-a3-pr-reviewer/review-run-1.md), [review-run-2.md](bonus-a3-pr-reviewer/review-run-2.md) | Nội dung review của hai lần chạy: 2 regression, rồi 1 sau khi sửa tên nút |
| [http-guards.txt](bonus-a3-pr-reviewer/http-guards.txt) | Request thật tới `POST /mcp`: 200, 403, 400, 405, 413 |
| [vitest.txt](bonus-a3-pr-reviewer/vitest.txt) | 109 test, gồm test chạy Chromium thật |
| [static-checks.txt](bonus-a3-pr-reviewer/static-checks.txt) | typecheck, lint, quét secret |

## Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening

Tài liệu: [docs/bonus/a4-hardening.md](../bonus/a4-hardening.md). Tạo lại: `npm run evidence -- a4` trong `apps/api` và `apps/web`. Chữ của AI trong ảnh là dữ liệu mẫu, chưa gọi Gemini thật.

| File | Mô tả |
|---|---|
| [01-feed-light.png](bonus-a4-hardening/01-feed-light.png), [02-feed-dark.png](bonus-a4-hardening/02-feed-dark.png) | Cùng một trang ở hai theme, có khung gợi ý mô tả |
| [03-dialog-focus-ring-dark.png](bonus-a4-hardening/03-dialog-focus-ring-dark.png) | Hộp thoại Đăng ký với lỗi và vòng focus |
| [04-disguised-exe-blocked.png](bonus-a4-hardening/04-disguised-exe-blocked.png) | File `.exe` đổi tên thành `anh.jpg` bị chặn ngay khi chọn |
| [05-lighthouse-light.png](bonus-a4-hardening/05-lighthouse-light.png), [06-lighthouse-dark.png](bonus-a4-hardening/06-lighthouse-dark.png), [lighthouse-scores.txt](bonus-a4-hardening/lighthouse-scores.txt) | Lighthouse mobile trên bản build, cả hai theme |
| [headers.txt](bonus-a4-hardening/headers.txt), [cors.txt](bonus-a4-hardening/cors.txt), [magic-bytes.txt](bonus-a4-hardening/magic-bytes.txt) | Request thật tới API: header bảo mật, CORS, file giả ảnh |
| [caption-stream.txt](bonus-a4-hardening/caption-stream.txt) | Từng đoạn chữ tới lúc nào; 429 khi quá lượt, 401 khi chưa đăng nhập |
| [inp.txt](bonus-a4-hardening/inp.txt) | INP có và không gom cập nhật, 5 lần chạy mỗi kiểu |
| [axe-results.txt](bonus-a4-hardening/axe-results.txt) | 7 màn hình × 2 theme: 0 vi phạm |
| [vitest.txt](bonus-a4-hardening/vitest.txt), [playwright.txt](bonus-a4-hardening/playwright.txt), [static-checks.txt](bonus-a4-hardening/static-checks.txt) | Log test và kiểm tra tĩnh |


## Mini project — S3T Pulse

Kiểm chứng ngày 2026-12-20 trên bản production và CI. Chi tiết: [capstone-s3t-pulse/README.md](capstone-s3t-pulse/README.md) · Tổng quan dự án: [capstone/README.md](../../capstone/README.md).

| Bằng chứng | Nội dung |
|---|---|
| https://s3t-pulse.vercel.app/api/health | `200 {"ok":true,"service":"s3t-pulse-api"}` qua Vercel rewrite → Railway → Atlas |
| [S3T Pulse CI/CD](https://github.com/ninitu123456/lab06/actions/workflows/s3t-pulse.yml) | quality (web, api, mcp-audit) → Playwright + axe, Lighthouse ≥ 95 → deploy → smoke |
| Test | web 127 Vitest · e2e 31 Playwright · mcp-audit 17 Vitest |
| [Ảnh 01–20](capstone-s3t-pulse/README.md#ảnh) | 19 ảnh PNG (terminal, UI, live, GitHub; ảnh 18 bị bỏ vì máy không có ffmpeg), tái tạo bằng `cd capstone/tests/e2e && npm run evidence` |

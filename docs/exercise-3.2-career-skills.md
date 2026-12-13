# Exercise 3.2 — Job-Winning Web Developer Skills in 2026

> Tài liệu tự đánh giá dựa trên bằng chứng trong repo. Mọi đường dẫn đều trỏ tới file có thật. Số test lấy từ lần chạy ngày 2026-12-13.
> Link CI lấy từ `gh run list`. Số liệu thị trường chỉ trích từ Slide 16 và không được kiểm chứng độc lập.

## §1. Bối cảnh 2026: AI đã "commoditize" gì

**Những kỹ năng không còn tạo khác biệt:** AI sinh được ngay trong vài giây:
- CRUD boilerplate bằng JavaScript không kiểu (route Express, model, form submit);
- clone giao diện CSS từ ảnh chụp hoặc mô tả;
- boilerplate `useEffect` để fetch dữ liệu và đồng bộ state.

**Bẫy "vibe coding":** nhận code AI vì nó "chạy được", không hiểu kiến trúc bên dưới. Theo Slide 16:
- 69,3% developer đã dùng công cụ AI;
- tuyển dụng nhóm 22–25 tuổi giảm 19% (nghiên cứu Stanford);
- 48% tech lead chỉ tin PR do AI viết khi PR đó có test.

Cũng theo Slide 16, các công cụ được kỳ vọng làm chủ đều phổ biến: Vite 92%, Zod 78%, PostgreSQL 57,9%.

**Kết luận:** khi ai cũng sinh được code, giá trị nằm ở hai việc: **kiểm chứng** code đó (type, schema, test, CI) và **làm chủ kiến trúc** (vì sao chọn cách này, ranh giới bảo mật nằm ở đâu). Repo này có 26 lỗi thật do AI gây ra (§3). Phần lớn chỉ lộ ra khi chạy thật hoặc khi cài lỗi có chủ đích, chứ không lộ khi đọc code. §2 trình bày bằng chứng cho từng kỹ năng.

## §2. Ma trận bằng chứng 6 kỹ năng

Số liệu nền: Vitest **59 test** (apps/web 10, apps/api 16, mcp-audit-server 18, qa-agent 15) cộng Playwright E2E **5 test**, tất cả pass.
CI xanh mới nhất trên `main`: [run 49070872178](https://github.com/ninitu123456/lab06/actions/runs/49070872178) (commit `4ddb53a`).

| # | Kỹ năng | Bằng chứng trong repo | Tự đánh giá | Còn thiếu |
|---|---|---|---|---|
| 1 | **Strict typing & runtime schemas** | `"strict": true` ở [apps/web/tsconfig.app.json](../apps/web/tsconfig.app.json), [apps/web/tsconfig.e2e.json](../apps/web/tsconfig.e2e.json), [apps/api/tsconfig.json](../apps/api/tsconfig.json), [packages/mcp-audit-server/tsconfig.json](../packages/mcp-audit-server/tsconfig.json), [packages/qa-agent/tsconfig.json](../packages/qa-agent/tsconfig.json). Zod tại các biên dữ liệu: env ([apps/web/src/lib/env.ts](../apps/web/src/lib/env.ts), [apps/api/src/env.ts](../apps/api/src/env.ts), [packages/qa-agent/src/env.ts](../packages/qa-agent/src/env.ts)); payload mạng ([apps/web/src/types/post.ts](../apps/web/src/types/post.ts), [apps/web/src/types/media.ts](../apps/web/src/types/media.ts), [apps/web/src/types/auth.ts](../apps/web/src/types/auth.ts), [apps/api/src/lib/schemas.ts](../apps/api/src/lib/schemas.ts)); input/output của tool MCP và LLM ([auditWcagButtons.ts](../packages/mcp-audit-server/src/tools/auditWcagButtons.ts), [checkEnvLeaks.ts](../packages/mcp-audit-server/src/tools/checkEnvLeaks.ts), [applyPatch.ts](../packages/qa-agent/src/tools/applyPatch.ts)). Ảnh: [quality gates web](evidence/0.1-react19-auth/01-quality-gates-web.png), [lỗi Zod trong dialog](evidence/0.1-react19-auth/03-auth-dialog-zod-errors.png) | **Đạt** | Chưa có schema dùng chung giữa web và api (mỗi bên tự khai báo `CreatePostSchema`) |
| 2 | **Modern component architecture** | React 19 `createRoot` ([apps/web/src/main.tsx](../apps/web/src/main.tsx)); Vite 8; `<dialog>` gốc với `useId` để nối `<label htmlFor>` ([AuthDialog.tsx](../apps/web/src/components/AuthDialog.tsx)); hook thuần ([useSocialFeed.ts](../apps/web/src/hooks/useSocialFeed.ts), [useAuth.ts](../apps/web/src/hooks/useAuth.ts)); hàm merge thuần có test ([feed.ts](../apps/web/src/lib/feed.ts)). Ảnh: [dialog đủ label](evidence/0.1-react19-auth/02-auth-dialog-labels.png), [feed](evidence/0.2-feed-delta-sync/01-feed-cards.png) | **Một phần** | Chưa dùng Next.js 16 / React Server Components, chưa có router, chưa có Suspense/streaming |
| 3 | **Robust backend & security** | Express 5 async handler, lỗi đi về [errorHandler.ts](../apps/api/src/middleware/errorHandler.ts); Firebase Bearer guard trả 401 ([auth.ts](../apps/api/src/middleware/auth.ts)); Cloudinary signed direct upload ([routes/media.ts](../apps/api/src/routes/media.ts) `/sign`); Multer 2.5 + `fileFilter` + `limits` + magic bytes ([magicBytes.ts](../apps/api/src/lib/magicBytes.ts)); API bind `127.0.0.1` ([server.ts](../apps/api/src/server.ts)); MCP HTTP trả 403 với Host/Origin lạ ([http.ts](../packages/mcp-audit-server/src/http.ts)); quét secret trong CI. Test: [media.test.ts](../apps/api/test/media.test.ts), [magicBytes.test.ts](../apps/api/test/magicBytes.test.ts). Ảnh: [16 test supertest](evidence/1.2-express-signing-api/01-vitest-supertest.png), [phiên bản](evidence/1.2-express-signing-api/02-versions.png), [Origin 403](evidence/2.1-mcp-server/02-origin-403.png) | **Một phần** | Chưa có PostgreSQL, OAuth 2.1/Auth.js, header CSP/HSTS/nosniff, CSRF, rate limit. Mongoose 8 còn 2 lỗ hổng critical của driver (#7) |
| 4 | **CI/CD & observability** | [.github/workflows/ci.yml](../.github/workflows/ci.yml): 6 job (quality ×4, e2e, governance), `permissions: contents: read`; 59 + 5 test; Playwright + axe; [run xanh 49070872178](https://github.com/ninitu123456/lab06/actions/runs/49070872178); [PR #1](https://github.com/ninitu123456/lab06/pull/1) có lỗi cài sẵn bị chặn; ruleset bắt buộc 6 check. Chi tiết: [exercise-3.1-ci.md](evidence/3.1-ci-gates/exercise-3.1-ci.md). Ảnh: [CI xanh](evidence/3.1-ci-gates/01-ci-green-main.png), [PR bị chặn](evidence/3.1-ci-gates/02-ci-blocked-demo-pr.png), [tổng hợp](evidence/3.2-career/01-all-gates-summary.png) | **Một phần** | Chưa có Sentry / OpenTelemetry, chưa đo Core Web Vitals, chưa chạy Lighthouse, chưa có bước deploy (CD) |
| 5 | **AI verification discipline** | [AI_FAILURE_AUDIT.md](../AI_FAILURE_AUDIT.md): 26 entry, mỗi entry 4 phần và có hash commit; test bug-first (ví dụ stdout rỗng trong [stdio.test.ts](../packages/mcp-audit-server/test/stdio.test.ts), multi-round approvals trong [qaAgent.test.ts](../packages/qa-agent/test/qaAgent.test.ts)); lỗi cài có chủ đích ở 2.1 (#13), 2.2 (#17, #20), 3.1 (PR #1). Ảnh: [log chạy thật Gemini](evidence/2.2-qa-agent/02-live-gemini-run.png), [test dedupe](evidence/0.2-feed-delta-sync/03-vitest-mergePost.png) | **Đạt** | Chưa đo coverage; bug-first mới làm cho các bug đã gặp, chưa có mutation testing |
| 6 | **MCP tooling & accessibility** | [packages/mcp-audit-server](../packages/mcp-audit-server) (MCP v2, `registerTool` + `outputSchema`, stdio và Streamable HTTP); [packages/qa-agent](../packages/qa-agent) (`ToolLoopAgent` với `stopWhen: isStepCount(15)` và `toolApproval`, xem [qaAgent.ts](../packages/qa-agent/src/qaAgent.ts)); axe 0 vi phạm WCAG 2.2 A/AA ([a11y.e2e.ts](../apps/web/e2e/a11y.e2e.ts)); scanner WCAG chạy trong CI. Ảnh: [18 test MCP](evidence/2.1-mcp-server/01-vitest-mcp.png), [scan PASS](evidence/2.1-mcp-server/03-scan-pass.png), [5 E2E](evidence/3.1-ci-gates/03-playwright-e2e.png), [aria-pressed](evidence/0.2-feed-delta-sync/02-aria-pressed-toggle.png) | **Một phần** | Chưa đo Lighthouse ≥ 95; chưa thử với screen reader thật (NVDA/VoiceOver); scanner dùng regex nên còn rủi ro false positive/negative (#11, #13); axe không bắt được `<div onClick>` (PR #1) |

## §3. Bài học AI verification (rút từ AI_FAILURE_AUDIT.md, 26 entry)

### Phân nhóm (mỗi entry thuộc đúng 1 nhóm)

| Nhóm | Entry | Số lượng |
|---|---|---|
| (a) Kiến thức API/SDK/tooling lỗi thời | #2 (setState trong effect), #3 (tự set Content-Type multipart), #5 (GridFS), #7 (Mongoose 8 kéo driver có lỗ hổng), #14 (`require.resolve` bị `exports` chặn), #19 (`response.messages` của AI SDK v7) | 6 |
| (b) Chỉ nghĩ happy path / giả định môi trường | #4 (refetch + không teardown), #8 (`localhost` → `::1`), #9 (Mongo treo 30s), #15 (Chrome bằng root), #16 (stdin pipe), #22 (Pusher fallback sockjs), #25 (Vite command-lock), #26 (CI Node 22/npm 10) | 8 |
| (c) Test "xanh" nhưng không chứng minh bất biến | #6 (mock thiếu `ok`/`status`), #10 (stdout rác mà test vẫn xanh), #21 (fixture cô lập mạng không `auto`) | 3 |
| (d) False positive/negative của phân tích tĩnh | #11 (comment JSX), #12 (scanner báo file test), #13 (regex cắt tại `=>`), #24 (grep CI khớp chuỗi mô tả) | 4 |
| (e) Hành vi của LLM agent lúc chạy | #17 (patch làm hỏng JSX), #18 (mô tả patch thay vì gọi tool), #20 (đường dẫn bịa) | 3 |
| (f) Xung đột quy ước framework/tooling | #1 (create-vite mặc định Oxlint, lab yêu cầu ESLint), #23 (`use` của Playwright và React Hook) | 2 |
| **Tổng** | | **26** |

### Lớp kiểm chứng nào bắt được lỗi nào (lớp phát hiện đầu tiên)

| Lớp kiểm chứng | Entry | Số lượng |
|---|---|---|
| Đọc lại đối chiếu đặc tả / kiến trúc của lab | #1, #3, #4, #5 | 4 |
| `tsc` / ESLint | #2, #23 (ESLint; `tsc` không phát hiện trực tiếp entry nào) | 2 |
| Test bug-first (cài lại lỗi để xem test có fail không) | #6, #10 | 2 |
| `npm audit` | #7 | 1 |
| Chạy thật / lỗi cài có chủ đích | #8, #9, #11, #12, #13, #14, #15, #16, #17, #18, #19, #20, #21, #22, #24, #25 | 16 |
| CI trên GitHub (môi trường sạch, khác máy dev) | #26 | 1 |
| **Tổng** | | **26** |

Sau khi sửa, các lỗi #4, #6, #10, #11, #12, #13, #16, #17, #19, #20 đều được khoá bằng test hồi quy, nên lặp lại sẽ làm test fail.

### Nguyên tắc rút ra

1. **"Chạy được trong đầu" chưa phải bằng chứng; chỉ chạy thật mới đủ.** 16/26 lỗi chỉ lộ ra khi chạy thật hoặc cài lỗi có chủ đích, ví dụ #13 (regex bỏ sót nút icon) và #19 (crash ở vòng duyệt thứ 2).
2. **Test phải chứng minh bất biến, và phải thấy nó fail ít nhất một lần.** Test kiểm tra hệ quả gián tiếp thì xanh cả khi có bug (#6, #10, #21). Cách kiểm: gỡ bản sửa ra, test phải đỏ.
3. **Đối chiếu trạng thái hiện tại của công cụ, không tin trí nhớ của AI.** Phiên bản, default của CLI và ngữ nghĩa API đều thay đổi theo thời gian (#1, #7, #14, #19). Nguồn đáng tin là type `.d.ts`, `npm audit` và changelog.
4. **Môi trường là một phần của đặc tả.** Cùng một đoạn code có thể lỗi trên Windows (#8), trong container (#15), khi dev server đang mở (#25) hoặc trên CI khác phiên bản npm (#26).
5. **Không đặt toàn bộ an toàn lên người duyệt.** Agent cần guard bằng máy (#17: kiểm tra cú pháp trước khi ghi; #20: báo lỗi đường dẫn rõ ràng) và log từng bước để con người kiểm được (#18).

## §4. Chỗ còn thiếu → kế hoạch

| Chỗ thiếu | Vì sao quan trọng (theo Slide 16) | Lấp ở đâu |
|---|---|---|
| Sentry, Core Web Vitals, Lighthouse ≥ 95 | Kỹ năng "CI/CD & observability": phải đo được lỗi và hiệu năng thật ở production, không chỉ test xanh | Homework 3 |
| Scanner AST thay cho regex; `audit_wcag_route` (Playwright); `propose_a11y_patch` | Kỹ năng "MCP tooling": regex gây #11, #13, #24; kiểm WCAG trên DOM đã render chính xác hơn trên mã nguồn | Homework 2 |
| Feed hoàn chỉnh, Stories, optimistic UI | Kỹ năng "Modern component architecture": UX real-time không giật, xử lý race giữa optimistic insert và Pusher | Homework 1 / Bonus A1 |
| PostgreSQL + Prisma + RBAC | Kỹ năng "Robust backend": PostgreSQL 57,9% (theo Slide 16); phân quyền theo vai trò | Bonus A2 |
| MCP PR reviewer qua Streamable HTTP | Kỹ năng "AI verification": dùng agent để kiểm PR, vì 48% tech lead chỉ tin PR AI có test (theo Slide 16) | Bonus A3 |
| Header CSP/HSTS/nosniff; batching để cải thiện INP | Kỹ năng "Robust backend & security" và hiệu năng | Bonus A4 |
| Next.js 16 / React Server Components; OAuth 2.1 | Kỹ năng "Modern component architecture" và "security" theo chuẩn 2026 | Tự học ngoài Lab 6 |
| Nâng Mongoose 8 → 9 (lỗ hổng driver, AI_FAILURE_AUDIT #7) | Kỹ năng "Robust backend": không deploy code còn lỗ hổng critical | Khi deploy thật |

## §5. Chuẩn bị Live Defense

### Phase 1: 60 giây, không dùng AI (ranh giới upload và bảo mật)

> Ảnh bài viết không đi qua Express. Có 3 bước. Một, client đã đăng nhập gọi `POST /api/v2/media/sign` với `{ mimeType, size }`. Server kiểm Firebase Bearer token (thiếu hoặc sai thì 401, trong `middleware/auth.ts`), parse bằng Zod (sai MIME hoặc quá 5MB thì 400), rồi ký `folder`, `timestamp`, `allowed_formats` bằng API Secret; secret không rời server. Hai, trình duyệt upload thẳng lên Cloudinary; sửa bất kỳ tham số nào thì chữ ký sai, quá 1 giờ thì hết hạn. Ba, client gửi JSON `{ caption, mediaUrl }` (body giới hạn 10kb) để lưu vào MongoDB, rồi Pusher phát delta. Ngoại lệ duy nhất là avatar ≤ 5MB đi qua `POST /api/v2/media/avatar`: Multer 2.5 memory storage với `limits` (1 file, không field), `fileFilter` theo MIME, rồi kiểm magic bytes, vì MIME do client gửi có thể giả. API và MCP HTTP chỉ bind `127.0.0.1`; MCP từ chối Host/Origin lạ bằng 403.

Đối chiếu code: [routes/media.ts](../apps/api/src/routes/media.ts) (dòng 9–17 Multer, 23–26 `/sign`, 29–38 avatar), [app.ts](../apps/api/src/app.ts) (`express.json({ limit: '10kb' })`), [docs/exercise-1.1-storage-architecture.md](exercise-1.1-storage-architecture.md) §2–§4. Câu "server không bao giờ chạm vào binary" trong §6 của ADR chỉ đúng với ảnh bài viết; route avatar là ngoại lệ, thêm ở Exercise 1.2.

### Phase 2: 60 giây, debug có AI (quy trình 5 bước)

1. **Tái hiện bằng test fail:** viết test đỏ trước, ví dụ test "keeps approved tool results across rounds" trong [qaAgent.test.ts](../packages/qa-agent/test/qaAgent.test.ts).
2. **Prompt có ràng buộc:** trỏ AI tới [AGENTS.md](../AGENTS.md) (Boundaries, lệnh kiểm chứng) và file `AGENTS.md` của package đang sửa.
3. **Phản biện câu trả lời của AI bằng type/doc thật:** ví dụ #19. AI dùng `result.response.messages`; đọc type của AI SDK v7 thì thấy trường này chỉ chứa bước cuối, còn lịch sử đầy đủ nằm ở `result.responseMessages`.
4. **Áp bản sửa nhỏ nhất:** chỉ đổi một dòng `messages.push(...result.responseMessages)`, không refactor kèm.
5. **Chạy lại pipeline và kiểm bug-first:** typecheck, lint, test; đổi lại code cũ để thấy test đỏ (`AI_MissingToolResultsError`) rồi trả về bản sửa.

### Phase 3: 60 giây, bảo vệ lịch sử commit

- **Cấu trúc commit:** mỗi exercise gồm commit plan (`docs(plan)`), commit cài đặt (`feat`), và commit kiểm chứng (`docs`/`fix`, kèm AI_FAILURE_AUDIT).
- **Số commit mỗi exercise** (theo `git log`):

  | Exercise | Số commit |
  |---|---|
  | 0.1 | 5 (gồm commit khởi tạo repo `91418ff`) |
  | 0.2 | 5 |
  | 1.1 | 3 |
  | 1.2 | 3 |
  | 2.1 | 3 |
  | 2.2 | 3 |
  | 3.1 | 4 |
  | 3.2 | 2 |

  Exercise 0.1–0.2 theo luật cũ (5 commit). Exercise 3.1 có 4 commit, vượt giới hạn 3 của AGENTS.md §8: commit `dafd769` chỉ ghi lại link run CI xanh sau khi push. Đây là điểm cần giải thích thẳng khi bị hỏi.
- **Ba quyết định cần bảo vệ:**
  1. *Giữ Mongoose 8 dù `npm audit` báo critical (#7):* rubric yêu cầu Mongoose 8, và bản vá duy nhất là `audit fix --force` lên Mongoose 9 (breaking). Lỗ hổng được giảm thiểu bằng cách chỉ kết nối `mongodb://127.0.0.1` và API bind loopback. Quyết định có ghi lại và có kế hoạch nâng khi deploy (§4).
  2. *`toolApproval` + sandbox + guard cú pháp cho agent:* `toolApproval: { applyPatch: 'user-approval' }` ([qaAgent.ts](../packages/qa-agent/src/qaAgent.ts)); chỉ sửa file `.tsx/.jsx/.ts/.css` trong patch root; `ts.transpileModule` từ chối patch làm hỏng cú pháp ([applyPatch.ts](../packages/qa-agent/src/tools/applyPatch.ts)). Lý do: #17 cho thấy chỉ dựa vào người duyệt là không đủ.
  3. *Least privilege cho browser MCP:* chỉ cho các tool đọc (`PLAYWRIGHT_ALLOWED`: `browser_navigate`, `browser_snapshot`, `browser_console_messages`, `browser_network_requests`, `browser_close`) trong [mcpClients.ts](../packages/qa-agent/src/mcpClients.ts); không có click/type/evaluate. Test "exposes our audit tools and ONLY read-only Playwright tools" trong [mcp.integration.test.ts](../packages/qa-agent/test/mcp.integration.test.ts).

### Challenge A–D (Slide 28)

**A. Multer / GHSA**
- `multer@2.5.0` ([apps/api/package.json](../apps/api/package.json) khai báo `^2.5.0`), cao hơn bản vá ≥ 2.3.0 ghi trong comment dòng 8 của [routes/media.ts](../apps/api/src/routes/media.ts).
- `limits: { fileSize: MAX_MEDIA_BYTES, files: 1, fields: 0, parts: 2 }` ở dòng 11; `fileFilter` đồng bộ ở dòng 13–16 (lớp 1, có thể bị giả mạo).
- Lớp 2: `sniffImageType()` trong [magicBytes.ts](../apps/api/src/lib/magicBytes.ts) đọc magic bytes thật.
- Test trong [media.test.ts](../apps/api/test/media.test.ts): "400 when an executable masquerades as image/jpeg (magic bytes)", "400 when the file exceeds 5MB (LIMIT_FILE_SIZE)", "400 when the declared MIME is not allowed (fileFilter)".

**B. Race giữa optimistic insert và Pusher echo**
- `mergePost()` trong [feed.ts](../apps/web/src/lib/feed.ts) (dòng 8–10) bỏ qua post có `_id` đã tồn tại.
- [useSocialFeed.ts](../apps/web/src/hooks/useSocialFeed.ts) luôn dùng functional update `setPosts((prev) => mergePost(prev, ...))` (dòng 48 cho Pusher, dòng 64 cho optimistic insert), nên không đọc state cũ dù hai nguồn tới theo thứ tự nào.
- Test "ignores a duplicate _id (optimistic insert + Pusher echo)" trong [feed.test.ts](../apps/web/src/lib/feed.test.ts). Ở PR #1, bỏ dedupe là test này đỏ.

**C. Hợp đồng MCP JSON-RPC**
- Hai tool khai báo `outputSchema` (Zod) và trả cả `content` lẫn `structuredContent` ([auditWcagButtons.ts](../packages/mcp-audit-server/src/tools/auditWcagButtons.ts) dòng 25–42, [checkEnvLeaks.ts](../packages/mcp-audit-server/src/tools/checkEnvLeaks.ts) dòng 32–49).
- Mọi log đi qua `log()` ra stderr ([log.ts](../packages/mcp-audit-server/src/log.ts)), vì stdout dành riêng cho frame JSON-RPC.
- [stdio.test.ts](../packages/mcp-audit-server/test/stdio.test.ts) assert `expect(stdout).toBe('')` (#10). [protocol.test.ts](../packages/mcp-audit-server/test/protocol.test.ts) kiểm "lists both tools with input AND output schemas" và "returns isError (not a crash) for a missing directory".

**D. Audit một PR do AI viết trong 90 giây**
- *Thiếu kiểm tra `res.ok`:* `requestUploadSignature()` trong [mediaUpload.ts](../apps/web/src/lib/mediaUpload.ts) dòng 39 ném `UploadError` kèm status trước khi đọc body. Test "throws UploadError with status 401 when the token is rejected" trong [mediaUpload.test.ts](../apps/web/src/lib/mediaUpload.test.ts) dùng `Response` thật.
- *Stale closure trong `useEffect`:* [useSocialFeed.ts](../apps/web/src/hooks/useSocialFeed.ts) dùng functional `setPosts` với deps `[]` (dòng 37, 60), và cleanup đủ `unbind_all` / `unsubscribe` / `disconnect` (dòng 56–58).
- *Thiếu validate `req.body`:* `SignRequestSchema.parse(req.body)` ([routes/media.ts](../apps/api/src/routes/media.ts) dòng 24) và `CreatePostSchema.parse(req.body)` ([routes/posts.ts](../apps/api/src/routes/posts.ts) dòng 23). `ZodError` đi về [errorHandler.ts](../apps/api/src/middleware/errorHandler.ts) và trả 400.

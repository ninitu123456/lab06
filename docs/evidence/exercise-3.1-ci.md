# Evidence — Exercise 3.1: AGENTS.md Standard & Verification CI Gates

Ngày: 2026-12-13 · Repo: [ninitu123456/lab06](https://github.com/ninitu123456/lab06) (public) · Workflow: `CI Quality Gates` (`.github/workflows/ci.yml`)

## 1. CI trên `main` (T6)

### Run đầu tiên (commit `5fe7977`, Node 22): 5/6 job xanh, 1 job đỏ

Run: <https://github.com/ninitu123456/lab06/actions/runs/49068146268>

| Job | Kết quả | Thời gian |
|---|---|---|
| quality (apps/web) | ✅ success | 24s |
| quality (apps/api) | ❌ failure (step `Install dependencies`) | 6s |
| quality (packages/mcp-audit-server) | ✅ success | 13s |
| quality (packages/qa-agent) | ✅ success | 13s |
| e2e (Playwright + axe WCAG 2.2 AA) | ✅ success (`5 passed (4.7s)`) | 46s |
| governance (secrets, WCAG, legacy patterns) | ✅ success | 9s |

Log lỗi (`gh run view 49068146268 --log-failed`):

```
npm warn EBADENGINE   package: '@firebase/util@1.15.4',
npm warn EBADENGINE   required: { node: '>=24.12.0' },
npm warn EBADENGINE   current: { node: 'v22.23.5', npm: '10.9.9' }
npm error code EUSAGE
npm error `npm ci` can only install packages when your package.json and package-lock.json ... are in sync.
npm error Missing: gcp-metadata@5.3.0 from lock file
npm error Missing: gaxios@5.1.3 from lock file
...
```

**Root cause:** lockfile sinh bằng npm 11 (máy dev: Node 24.22 / npm 11.19). `mongodb@6.20` có optional peer
`gcp-metadata ^5.2.0`, trong khi `firebase-admin` đã hoist `gcp-metadata@9.3.0`. npm 10 coi optional peer lệch phiên bản
là gói thiếu, còn npm 11 thì không. Tái hiện cục bộ trên bản sao `package.json` + `package-lock.json` của apps/api:

```
$ npx -y npm@10.9 ci --dry-run --ignore-scripts
npm error code EUSAGE
npm error Missing: gcp-metadata@5.3.0 from lock file
$ npm ci --dry-run --ignore-scripts        # npm 11.19
added 388 packages in 592ms
```

**Fix:** `NODE_VERSION: 24` trong `ci.yml` (kèm comment), AGENTS.md gốc ghi Node ≥ 24.12. Ghi lại ở AI_FAILURE_AUDIT #26.
Không gặp lỗi Chrome sandbox ở `packages/qa-agent` (job xanh cả trên Node 22 và 24) nên **không** thêm `MCP_BROWSER_NO_SANDBOX`.

### Kiểm chứng bản sửa Node 24 trên GitHub

Run của PR #1 (mục 2) chạy `ci.yml` đã đổi sang Node 24: `quality (apps/api)` **qua** `npm ci` và chỉ đỏ ở bước typecheck
do lỗi cài sẵn; `mcp-audit-server`, `qa-agent`, `e2e` xanh trên Node 24.

### Run xanh 6/6 trên `main` (commit `31961da`, Node 24)

Run: <https://github.com/ninitu123456/lab06/actions/runs/49070270902> (`conclusion: success`)

| Job | Kết quả | Thời gian |
|---|---|---|
| quality (apps/web) | ✅ success | 17s |
| quality (apps/api) | ✅ success | 18s |
| quality (packages/mcp-audit-server) | ✅ success | 23s |
| quality (packages/qa-agent) | ✅ success | 19s |
| e2e (Playwright + axe WCAG 2.2 AA) | ✅ success | 41s |
| governance (secrets, WCAG, legacy patterns) | ✅ success | 10s |

## 2. Chứng minh cổng chặn (T7)

PR: <https://github.com/ninitu123456/lab06/pull/1> — **CLOSED, không merge** (`mergedAt: null`), comment
"Closed: CI correctly blocked planted defects". Nhánh `ci-gate-demo` đã xoá ở remote và local.

Nhánh demo gồm 2 commit:
1. `15a3525` `ci: run quality gates on Node 24 / npm 11 (prerequisite for gate demo)`: bản sửa ở mục 1. Nếu thiếu commit này,
   job apps/api sẽ đỏ ở `npm ci` và không chứng minh được lỗi (b) ở bước typecheck.
2. `3139b12` `test(ci): plant intentional defects to prove quality gates block (DO NOT MERGE)`: đúng 3 lỗi cài sẵn.

Run: <https://github.com/ninitu123456/lab06/actions/runs/49069689530> (event `pull_request`, head `3139b12`)

| Lỗi cài | Job đỏ | Step đỏ | Thông báo lỗi chính |
|---|---|---|---|
| (a) `DemoShare.tsx`: `<div className="share" onClick={() => undefined}>Chia sẻ</div>` render trong `App.tsx` | ❌ governance (secrets, WCAG, legacy patterns), 8s | Secret & WCAG scan (our own MCP scanners) | `✗ [clickable-non-button] components/DemoShare.tsx:3 <div className="share" onClick={() => undefined}>` · `FAIL: 1 finding(s)` |
| (b) `apps/api/src/routes/posts.ts`: `export const demo: number = 'not a number'` (thêm `export` để lỗi chỉ là lỗi type, không lẫn với lỗi biến không dùng) | ❌ quality (apps/api), 16s | TypeScript strict check (tsc --noEmit) | `src/routes/posts.ts(6,14): error TS2322: Type 'string' is not assignable to type 'number'.` |
| (c) `apps/web/src/lib/feed.ts`: `mergePost` bỏ dedupe | ❌ quality (apps/web), 28s | Vitest unit & integration tests | `FAIL src/lib/feed.test.ts > mergePost (delta sync) > ignores a duplicate _id (optimistic insert + Pusher echo)` · `AssertionError: expected [ { _id: 'a', …(5) }, …(1) ] to be [ { _id: 'a', …(5) } ]` |

Các job không bị nhắm: `quality (packages/mcp-audit-server)` ✅ 15s, `quality (packages/qa-agent)` ✅ 44s.

**Nhận xét:** `e2e (Playwright + axe WCAG 2.2 AA)` ✅ 34s, nghĩa là axe-core **không** bắt được `<div onClick>`, vì axe chỉ thấy DOM
(một `div` có text là hợp lệ) chứ không thấy event handler của React. Lỗi này chỉ bị chặn nhờ scanner tĩnh
`audit_wcag_buttons` trong job governance. Đây là lý do cần cả hai lớp kiểm tra.

## 3. Branch protection (T8)

Repo public, quyền `ADMIN`, nên bật được **repository ruleset** qua `gh api -X POST repos/ninitu123456/lab06/rulesets`.

Ruleset: <https://github.com/ninitu123456/lab06/rules/29397797> (`id 29397797`, `enforcement: active`)

```
$ gh api repos/ninitu123456/lab06/rulesets/29397797 --jq '{conditions, bypass:.bypass_actors, rules:[...]}'
{"bypass":[{"actor_id":5,"actor_type":"RepositoryRole","bypass_mode":"always"}],
 "conditions":{"ref_name":{"exclude":[],"include":["~DEFAULT_BRANCH"]}},
 "rules":["deletion","non_fast_forward","pull_request",
  {"checks":["quality (apps/web)","quality (apps/api)","quality (packages/mcp-audit-server)",
             "quality (packages/qa-agent)","e2e (Playwright + axe WCAG 2.2 AA)",
             "governance (secrets, WCAG, legacy patterns)"],"type":"required_status_checks"}]}

$ gh api repos/ninitu123456/lab06/rules/branches/main --jq '[.[].type]'
["deletion","non_fast_forward","pull_request","required_status_checks"]
```

- Bắt buộc qua PR (`pull_request`, 0 approval: repo một người).
- Bắt buộc 6 status check (integration GitHub Actions `15368`).
- Cấm xoá nhánh (`deletion`) và force-push (`non_fast_forward`).
- Bypass: role Admin (actor 5), để owner vẫn tự push commit tài liệu.

Giới hạn: PR #1 đã đóng trước khi bật ruleset nên chưa thử thao tác "merge PR đỏ" trực tiếp. Việc chặn được xác nhận qua
`rules/branches/main` ở trên. Admin vẫn có thể bypass theo đúng thiết kế.

## 4. Xác minh cục bộ (Windows, Node 24.22.1 / npm 11.19.1)

| Package | typecheck | lint | Vitest |
|---|---|---|---|
| apps/web | exit 0 | exit 0 | 10 passed (2 files) · `npm run build` ✓ |
| apps/api | exit 0 | exit 0 | 16 passed (2 files) |
| packages/mcp-audit-server | exit 0 | exit 0 | 18 passed (3 files) |
| packages/qa-agent | exit 0 | exit 0 | 15 passed (4 files) |

```
$ cd apps/web && npm run test:e2e
  ok 4 [chromium] › e2e\a11y.e2e.ts:7:3 › WCAG 2.2 AA (axe-core) › home feed has no WCAG A/AA violations (4.0s)
  ok 5 [chromium] › e2e\a11y.e2e.ts:14:3 › WCAG 2.2 AA (axe-core) › open sign-in dialog has no WCAG A/AA violations (4.0s)
  5 passed (6.8s)

$ npm --prefix packages/mcp-audit-server run scan -- --secrets ../.. --wcag ../../apps/web/src
[mcp-audit-server] check_env_leaks ../..: 0 finding(s)
[mcp-audit-server] audit_wcag_buttons ../../apps/web/src: 0 violation(s)
[mcp-audit-server] PASS: no findings
scan exit=0

$ git ls-files | grep -E '(^|/)\.env$' || echo "no .env tracked"
no .env tracked
```

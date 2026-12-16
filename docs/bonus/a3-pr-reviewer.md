# Bonus A3: Streamable HTTP MCP PR Reviewer

Đề: Slide 38. Code: [packages/mcp-pr-reviewer](../../packages/mcp-pr-reviewer), [pr-review.yml](../../.github/workflows/pr-review.yml).
Kiểm chứng ngày 2026-12-17: 109 test pass, typecheck và lint không lỗi, bot đã tự đăng review lên [PR #2](https://github.com/ninitu123456/lab06/pull/2).

> **Chưa chạy với Gemini thật.** Repo chưa có secret `GEMINI_API_KEY`, nên review trên PR #2 chỉ có số đo của axe và Chrome. Phần Gemini đã được test bằng SDK `@google/genai` thật nối tới một server giả. Cách bật nằm ở mục [Bật Gemini](#bật-gemini).

## Luồng chạy

```mermaid
flowchart TD
    pr[Pull request] --> preview
    subgraph preview [Job preview: chạy code của PR, không secret]
        head[build bản sau PR]
        base[build bản gốc]
    end
    preview -->|artifact| review
    subgraph review [Job review: chạy code của nhánh gốc, chỉ đọc]
        mcp[MCP server<br/>POST /mcp] --- agent[Reviewer]
        agent <-->|Interactions API| gemini[Gemini]
        mcp --> chrome[Chromium mở hai preview]
        mcp --> github[GitHub API, chỉ GET]
    end
    review -->|review.md| comment
    subgraph comment [Job comment: chỉ ghi được comment]
        sticky[tạo hoặc sửa một comment]
    end
    comment --> human[Maintainer quyết định merge]
```

- Bot đo cả bản trước và bản sau PR. Chỉ lỗi mới xuất hiện hoặc nặng lên mới được gọi là regression.
- Loại và mức độ của lỗi đo được do số đo quyết định. Gemini bổ sung file, dòng, cách sửa và các lỗi đọc được từ diff, không hạ mức được lỗi đã đo.
- Gemini lỗi hoặc không có key thì bảng vẫn được đăng và ghi rõ phần nào thiếu.

## Ba tool của MCP server

| Tool | Việc làm | Giới hạn |
|---|---|---|
| `get_pr_diff` | Đọc diff, đánh số dòng của bản mới | Một repo cố định; 300 file, 60 000 ký tự; không gửi nội dung `.env`, key, lockfile, file nhị phân |
| `audit_preview_a11y` | Accessibility snapshot của Playwright và axe WCAG 2.2 AA | Chỉ mở địa chỉ preview; trang không gọi được ra ngoài |
| `measure_web_vitals` | LCP, CLS, INP bằng click thật, CPU chậm 4 lần qua Chrome DevTools Protocol, trung vị 3 lần | Như trên |

## Yêu cầu → code → bằng chứng

File bằng chứng nằm trong [docs/evidence/bonus-a3-pr-reviewer/](../evidence/bonus-a3-pr-reviewer/).

| Yêu cầu (Slide 38) | Code | Bằng chứng |
|---|---|---|
| `POST /mcp` stateless, Origin sai → 403 | [httpServer.ts](../../packages/mcp-pr-reviewer/src/httpServer.ts) | [http-guards.txt](../evidence/bonus-a3-pr-reviewer/http-guards.txt): thiếu Origin, Origin lạ, sai port đều 403 |
| Kiểm tra `MCP-Protocol-Version`, `Mcp-Method` | [httpServer.ts](../../packages/mcp-pr-reviewer/src/httpServer.ts) | [http-guards.txt](../evidence/bonus-a3-pr-reviewer/http-guards.txt): header không khớp body thì 400 |
| Preview tự động, Playwright, LCP/INP | [pr-review.yml](../../.github/workflows/pr-review.yml), [previewAudit.ts](../../packages/mcp-pr-reviewer/src/lib/previewAudit.ts), [webVitals.ts](../../packages/mcp-pr-reviewer/src/lib/webVitals.ts) | [02-run-1-summary.png](../evidence/bonus-a3-pr-reviewer/02-run-1-summary.png) |
| Gemini qua Interactions API, tool `snake_case`, chỉ Streamable HTTP | [gemini.ts](../../packages/mcp-pr-reviewer/src/reviewer/gemini.ts), [toolbox.ts](../../packages/mcp-pr-reviewer/src/reviewer/toolbox.ts) | [gemini.test.ts](../../packages/mcp-pr-reviewer/test/gemini.test.ts), [toolbox.test.ts](../../packages/mcp-pr-reviewer/test/toolbox.test.ts). Chưa có lần chạy với Gemini thật |
| Bảng review Markdown trên PR, nêu regression | [reviewTable.ts](../../packages/mcp-pr-reviewer/src/reviewer/reviewTable.ts), [stickyComment.ts](../../packages/mcp-pr-reviewer/src/reviewer/stickyComment.ts) | [review-run-1.md](../evidence/bonus-a3-pr-reviewer/review-run-1.md), [01-bot-comment-updated.png](../evidence/bonus-a3-pr-reviewer/01-bot-comment-updated.png) |
| Guardrail 01: fork không nhận secret | `pull_request`, không dùng `pull_request_target` | [workflow.test.ts](../../packages/mcp-pr-reviewer/test/workflow.test.ts) |
| Guardrail 02: thiếu Origin cũng 403 | [httpServer.ts](../../packages/mcp-pr-reviewer/src/httpServer.ts) | [http-guards.txt](../evidence/bonus-a3-pr-reviewer/http-guards.txt) |
| Guardrail 03: bot chỉ đọc, không merge | Quyền của từng job; không tool nào ghi được | [server.test.ts](../../packages/mcp-pr-reviewer/test/server.test.ts), [workflow.test.ts](../../packages/mcp-pr-reviewer/test/workflow.test.ts) |

Log đầy đủ: [vitest.txt](../evidence/bonus-a3-pr-reviewer/vitest.txt), [static-checks.txt](../evidence/bonus-a3-pr-reviewer/static-checks.txt).

## Demo trên PR #2

PR thêm nút chia sẻ với hai lỗi cố ý. Typecheck, ESLint và unit test đều pass, nên chỉ lộ ra khi mở trang thật.

| Lần chạy | Commit | Kết quả |
|---|---|---|
| [1](https://github.com/ninitu123456/lab06/actions/runs/49890952376) | Nút không có tên, bấm vào chạy vòng lặp nặng | 2 regression: `button-name`, INP 24 → 520 ms |
| [2](https://github.com/ninitu123456/lab06/actions/runs/49891354918) | Đã đặt tên cho nút | 1 regression: INP 24 → 432 ms. Comment cũ được sửa, không có comment thứ hai |

PR đã đóng, không merge. Nhánh `demo/a3-review` được giữ lại.

## Bật Gemini

1. Tạo key ở <https://aistudio.google.com/apikey>.
2. GitHub → repo `lab06` → Settings → Secrets and variables → Actions → New repository secret. Tên: `GEMINI_API_KEY`.
3. Mở lại PR #2 (nút Reopen). Workflow tự chạy và sửa comment cũ, lần này có cột File và cách sửa của Gemini.

Đổi model bằng biến `GEMINI_MODEL` ở tab Variables. Mặc định là `gemini-3.8-flash`.

## Chạy ở máy

```powershell
cd packages\mcp-pr-reviewer; npm ci; npx playwright install chromium
npm run typecheck; npm run lint; npm test
Copy-Item .env.example .env      # điền GITHUB_REPOSITORY, PR_NUMBER
npm start                        # cửa sổ 1: MCP server
npm run review                   # cửa sổ 2, khi preview đã chạy ở cổng 4173: ghi ra review.md
```

## Giới hạn

- Bot góp ý, không chặn merge. Ruleset của repo đang để 0 lượt duyệt bắt buộc; muốn GitHub ép có người duyệt thì đặt "Required approvals" thành 1.
- Người có quyền push vào repo sửa được file workflow ngay trong PR của họ. Các lớp chặn ở trên nhắm tới fork và code chạy trong PR, không nhắm tới thành viên của repo.
- Bot chỉ mở trang chủ ở trạng thái chưa đăng nhập, không có API phía sau. Lỗi ở màn hình khác thuộc phần của bộ E2E.
- Số đo lấy trên máy CI dùng để so trước và sau, không thay cho số liệu từ người dùng thật.

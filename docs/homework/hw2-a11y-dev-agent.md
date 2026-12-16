# Homework 2: Custom WebDev MCP Server & QA Agent

Đề: Slide 20 (đặc tả) và Slide 31 (code contract). Code: [packages/a11y-dev-agent](../../packages/a11y-dev-agent).
Kiểm chứng ngày 2026-12-16 trên Node 24.22: 77 test pass; typecheck và lint không lỗi.

## Kiến trúc

```mermaid
flowchart LR
    U[Lập trình viên] -- "y / N" --> A
    subgraph Agent["Tiến trình agent (npm run agent)"]
        A["ToolLoopAgent<br/>isStepCount(15)"]
        L["search_source, read_source_file<br/>(tool cục bộ, chỉ đọc)"]
        A --- L
    end
    A <--> G[Gemini]
    A <-- "stdio JSON-RPC" --> S
    subgraph S["MCP server"]
        T1[scan_env_secrets]
        T2[audit_wcag_route]
        T3["propose_a11y_patch (ghi file)"]
    end
    T2 --> P["Playwright + axe-core"]
    T3 --> F[(File trong repo)]
```

Mỗi patch đi qua bốn bước: agent gọi `propose_a11y_patch`, vòng lặp dừng lại, CLI in diff (dry-run, chưa ghi file), và file chỉ bị ghi khi người dùng gõ `y`. Enter hoặc `N` là từ chối.

### Vì sao có thêm 2 tool đọc code

Đề yêu cầu 3 tool MCP và server có đúng 3 tool. `audit_wcag_route` trả về HTML đã render, còn `propose_a11y_patch` cần đoạn JSX nguyên văn trong file. Agent phải tìm được file và đọc JSX đó, nên có thêm `search_source` và `read_source_file`. Hai tool này chỉ đọc, chạy trong tiến trình agent, không công bố qua MCP và bị giới hạn trong `SOURCE_DIR`.

## Yêu cầu → code → bằng chứng

Các file bằng chứng nằm trong [docs/evidence/hw2-a11y-dev-agent/](../evidence/hw2-a11y-dev-agent/).

| Yêu cầu (Slide 20, 31) | Code | Bằng chứng |
|---|---|---|
| MCP SDK v2, 3 tool có kiểu | [server.ts](../../packages/a11y-dev-agent/src/server.ts) | [mcp-tools-list-stdio.txt](../evidence/hw2-a11y-dev-agent/mcp-tools-list-stdio.txt) |
| Tool 1 `scan_env_secrets`: AST + regex, chỉ đọc | [secretScanner.ts](../../packages/a11y-dev-agent/src/lib/secretScanner.ts) | [vitest.txt](../evidence/hw2-a11y-dev-agent/vitest.txt): `secretScanner.test.ts` |
| Tool 1: file `.env` chưa được gitignore | [envFiles.ts](../../packages/a11y-dev-agent/src/lib/envFiles.ts) | [vitest.txt](../evidence/hw2-a11y-dev-agent/vitest.txt): `envFiles.test.ts` |
| Tool 2 `audit_wcag_route`: accessibility tree bằng Playwright | [wcagAudit.ts](../../packages/a11y-dev-agent/src/lib/wcagAudit.ts) | [vitest.txt](../evidence/hw2-a11y-dev-agent/vitest.txt): `wcagAudit.test.ts` chạy Chromium thật |
| Tool 3 `propose_a11y_patch`: unified diff, `readOnlyHint: false` | [proposeA11yPatch.ts](../../packages/a11y-dev-agent/src/tools/proposeA11yPatch.ts), [patch.ts](../../packages/a11y-dev-agent/src/lib/patch.ts) | [mcp-tools-list-stdio.txt](../evidence/hw2-a11y-dev-agent/mcp-tools-list-stdio.txt): phần `annotations` |
| `stopWhen: isStepCount(15)` | [agent.ts](../../packages/a11y-dev-agent/src/agent/agent.ts) | [vitest.txt](../evidence/hw2-a11y-dev-agent/vitest.txt): test dừng ở 15 bước |
| `toolApproval: 'user-approval'` | [agent.ts](../../packages/a11y-dev-agent/src/agent/agent.ts), [approvals.ts](../../packages/a11y-dev-agent/src/agent/approvals.ts) | [vitest.txt](../evidence/hw2-a11y-dev-agent/vitest.txt): test cổng duyệt |
| stdio chỉ log ra stderr | [log.ts](../../packages/a11y-dev-agent/src/log.ts), luật ESLint `no-console` | [mcp-tools-list-stdio.txt](../evidence/hw2-a11y-dev-agent/mcp-tools-list-stdio.txt), `stdio.test.ts` |
| HTTP kiểm tra `Origin`, chỉ nghe 127.0.0.1 | [httpServer.ts](../../packages/a11y-dev-agent/src/httpServer.ts) | [http-origin-403.txt](../evidence/hw2-a11y-dev-agent/http-origin-403.txt): Origin lạ nhận 403 |
| `AGENTS.md` ở gốc repo | [AGENTS.md](../../AGENTS.md), [AGENTS.md của package](../../packages/a11y-dev-agent/AGENTS.md) | Job `governance` trong [ci.yml](../../.github/workflows/ci.yml) |

Khác với code mẫu Slide 31:

- Slide dùng `page.accessibility.snapshot()`, API này đã bị gỡ khỏi Playwright. Bài dùng ARIA snapshot kết hợp axe-core.
- Slide mô tả tool 1 quét cả nội dung `.env`. Bài không mở file `.env`, chỉ hỏi `git check-ignore` và báo tên file, vì kết quả của tool được gửi cho Gemini.

## Chạy lại

```powershell
cd packages\a11y-dev-agent; npm ci
npm run browsers                              # cài Chromium
npm run typecheck; npm run lint; npm test     # 77 test
Copy-Item .env.example .env                   # điền key Gemini của bạn
npm run agent                                 # cần apps/web đang chạy ở cửa sổ khác
```

## Giới hạn

- Chưa lưu bằng chứng một lần chạy trọn vẹn với Gemini thật cho package này. Giới hạn 15 bước, cổng duyệt và báo cáo được kiểm chứng bằng test với model giả, không phải bằng lần chạy thật.
- `audit_wcag_route` mặc định chỉ nhận URL localhost; host khác phải được khai báo trước. Không dùng để quét trang production.

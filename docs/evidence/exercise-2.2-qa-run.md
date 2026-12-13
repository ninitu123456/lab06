# Exercise 2.2 — Bằng chứng chạy thật QA Agent với Gemini (T8)

- **Ngày:** 2026-12-13
- **Model thực tế:** `gemini-3.5-flash-lite`
  - Lý do: `gemini-3.5-flash` (mặc định) đã hết quota ngày của free tier (`limit: 20` request/ngày). `gemini-2.5-flash` và `gemini-2.5-flash-lite` trả 404 `This model ... is no longer available to new users`.
- **Trang đích:** `http://localhost:5173` (Vite dev server của `apps/web`)
- **Lỗi cài có chủ đích:** `apps/web/src/__qa_demo__/ShareButton.tsx` (thư mục tạm, đã xoá sau khi chạy)
- **PATCH_ROOT:** `../../apps/web/src/__qa_demo__`, tức agent chỉ được sửa file trong thư mục demo

Nội dung file cài lỗi (trước khi chạy):

```tsx
export function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <div className="share" onClick={onShare}>
      Chia sẻ
    </div>
  );
}
```

## Lệnh đã chạy (trong `packages/qa-agent`)

```bash
# Lần 1 — TỪ CHỐI
printf 'n\nn\nn\nn\nn\n' | GEMINI_MODEL=gemini-3.5-flash-lite PATCH_ROOT=../../apps/web/src/__qa_demo__ npm run qa

# Lần 2 — DUYỆT (chạy 2 lần, cách nhau ≥ 65 giây; xem 2a và 2b)
printf 'y\ny\ny\ny\ny\n' | GEMINI_MODEL=gemini-3.5-flash-lite PATCH_ROOT=../../apps/web/src/__qa_demo__ npm run qa
```

Tool agent được cấp (dòng `[qa-agent] tools:` trong output): `check_env_leaks, audit_wcag_buttons, browser_close, browser_console_messages, browser_navigate, browser_network_requests, browser_snapshot, applyPatch`. Không có `browser_click`, `browser_type`, `browser_evaluate` hay `browser_run_code_unsafe`.

---

## Lần 1 — TỪ CHỐI

```text
[qa-agent] step 1: check_env_leaks, audit_wcag_buttons, browser_navigate
[qa-agent] step 2: browser_snapshot
[qa-agent] step 3: applyPatch
   ✓ check_env_leaks: [{"type":"text","text":"Clean: zero leaked credentials detected."}]
   ✓ audit_wcag_buttons: [{"type":"text","text":"Found 1 WCAG violation(s):\n- [clickable-non-button] ShareButton.tsx:3 <div className=\"share\" onClick={onShare}>"}]
   ✓ browser_navigate: ... Page URL: http://localhost:5173/ ... Page Title: S3T Evidence Feed — Lab 6 ...
   ✓ browser_snapshot: ... Page Title: S3T Evidence Feed — Lab 6 ... Console: 3 errors, 1 warnings ... Snapshot r2 ...
[qa-agent] round 1: 3 step(s), finish=tool-calls

--- applyPatch đề xuất (aitxt-vjxrpO3uhMj45luyKgHZA5ck) ---
File  : ShareButton.tsx
Lý do : Convert clickable <div> to <button> with proper keyboard accessibility and semantics to satisfy WCAG 2.2 AA.
- export function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <div className="share" onClick={onShare}>
      Chia sẻ
    </div>
  );
}
+ export function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <button type="button" className="share" onClick={onShare}>
      Chia sẻ
    </button>
  );
}
Duyệt patch này? (y/N) n
[qa-agent] step 4: browser_close
[qa-agent] step 5: (text)
   ⊘ applyPatch: bị từ chối
   ✓ browser_close: ... No open tabs ...
[qa-agent] round 2: 2 step(s), finish=stop
```

**ShareButton.tsx sau lần 1:** không đổi (md5 trước và sau đều là `a103dfeebef8b4f5a24267671acc6f59`), vẫn là `<div className="share" onClick={onShare}>`.

**QA REPORT (rút gọn):**
1. `check_env_leaks`: `Clean: zero leaked credentials detected.`
2. `audit_wcag_buttons`: 1 lỗi `[clickable-non-button]` ở `ShareButton.tsx` dòng 3 (`<div>` có `onClick` thay vì `<button>`).
3. `browser_navigate` + `browser_snapshot`: trang `S3T Evidence Feed — Lab 6` tải thành công; accessibility tree có banner, điều hướng (nút Đăng nhập, Đăng ký) và vùng Bảng tin.
4. Kèm patch đề xuất dạng văn bản và ghi chú rằng `applyPatch` cần người dùng duyệt.

---

## Lần 2a — DUYỆT, nhưng patch bị guard "khớp đúng 1 lần" chặn

```text
[qa-agent] step 1: check_env_leaks, audit_wcag_buttons, browser_navigate
[qa-agent] step 2: browser_snapshot
[qa-agent] step 3: applyPatch
   ✓ check_env_leaks / ✓ audit_wcag_buttons / ✓ browser_navigate / ✓ browser_snapshot (giống lần 1)
[qa-agent] round 1: 3 step(s), finish=tool-calls

--- applyPatch đề xuất (aitxt-U9Kz4lRLEpcfOiQoqN85ZJQo) ---
File  : ShareButton.tsx
Lý do : Thay thế thẻ div có sự kiện click bằng thẻ button chuẩn cú pháp HTML để đảm bảo tính năng trợ năng (accessibility) và tuân thủ WCAG 2.2 AA.
- <div className="share" onClick={onShare}>Chia sẻ</div>
+ <button type="button" className="share" onClick={onShare}>Chia sẻ</button>
Duyệt patch này? (y/N) y
[qa-agent] step 4: browser_close
[qa-agent] step 5: (text)
   ✗ applyPatch: Error: Refused: search snippet found 0 times in ShareButton.tsx (expected exactly 1)
   ✓ browser_close: ... No open tabs ...
[qa-agent] round 2: 2 step(s), finish=stop
```

Gemini dồn phần tử thành 1 dòng, trong khi file thật có xuống dòng, nên `search` không khớp và tool từ chối ghi. File **không đổi**. Agent không thử lại mà kết thúc bằng QA REPORT, có ghi chú rằng bản vá cần khớp chính xác toàn bộ phần tử JSX. Không crash.

## Lần 2b — DUYỆT, file được sửa đúng

```text
[qa-agent] step 1: check_env_leaks
[qa-agent] step 2: audit_wcag_buttons
[qa-agent] step 3: browser_navigate
[qa-agent] step 4: browser_snapshot
[qa-agent] step 5: applyPatch
   ✓ check_env_leaks: [{"type":"text","text":"Clean: zero leaked credentials detected."}]
   ✓ audit_wcag_buttons: [{"type":"text","text":"Found 1 WCAG violation(s):\n- [clickable-non-button] ShareButton.tsx:3 <div className=\"share\" onClick={onShare}>"}]
   ✓ browser_navigate: ... Page Title: S3T Evidence Feed — Lab 6 ...
   ✓ browser_snapshot: ... Console: 3 errors, 1 warnings ... Snapshot r2 ...
[qa-agent] round 1: 5 step(s), finish=tool-calls

--- applyPatch đề xuất (aitxt-Isvj50ZBCGmjL2LH9ZEzg7dZ) ---
File  : ShareButton.tsx
Lý do : Replace non-interactive <div onClick> with a semantic <button> to comply with WCAG 2.2 AA (clickable-non-button).
- export function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <div className="share" onClick={onShare}>
      Chia sẻ
    </div>
  );
}
+ export function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <button type="button" className="share" onClick={onShare}>
      Chia sẻ
    </button>
  );
}
Duyệt patch này? (y/N) y
[qa-agent] step 6: browser_close
[qa-agent] step 7: (text)
   ✓ applyPatch: Patched ShareButton.tsx: Replace non-interactive <div onClick> with a semantic <button> to comply with WCAG 2.2 AA (clickable-non-button).
   ✓ browser_close: ... No open tabs ...
[qa-agent] round 2: 2 step(s), finish=stop
```

**ShareButton.tsx sau lần 2b:**

```tsx
export function ShareButton({ onShare }: { onShare: () => void }) {
  return (
    <button type="button" className="share" onClick={onShare}>
      Chia sẻ
    </button>
  );
}
```

Kiểm tra cú pháp bằng `findSyntaxError` (TypeScript compiler) trên file sau patch: `null`, tức không có lỗi.

**QA REPORT (rút gọn):** secret sạch; 1 lỗi WCAG `clickable-non-button` ở `ShareButton.tsx:3`; mục "Đã thực hiện vá lỗi (`applyPatch`)": đã thay `<div>` bằng `<button type="button">` trong `ShareButton.tsx` (tính tương đối từ `apps/web/src/__qa_demo__`).

`git status --short apps packages` sau lần 2b: chỉ có `?? apps/web/src/__qa_demo__/` (thư mục demo chưa track) và các file của bản sửa trong `packages/qa-agent`. Không có file `M` nào khác trong `apps/` hay `packages/`.

---

## Kết luận

| Tiêu chí | Kết quả | Bằng chứng |
|---|---|---|
| (a) Gọi audit tools | ✅ Đạt | Cả 3 lần đều có `check_env_leaks` và `audit_wcag_buttons` với kết quả `✓` |
| (b) Gọi `browser_snapshot` | ✅ Đạt | Lần 1 và 2a: `step 2: browser_snapshot`; lần 2b: `step 4: browser_snapshot` |
| (c) Từ chối → file không đổi | ✅ Đạt | Lần 1: `⊘ applyPatch: bị từ chối`; md5 không đổi |
| (d) Duyệt → file đổi đúng | ✅ Đạt (ở lần 2b) | `✓ applyPatch: Patched ShareButton.tsx`; file thành `<button type="button">…</button>`; `findSyntaxError` = `null`. Lần 2a: patch sai nên bị chặn (`✗ … found 0 times`) và file giữ nguyên |
| (e) Không file nào ngoài PATCH_ROOT bị sửa | ✅ Đạt | `git status --short apps packages`: ngoài `__qa_demo__` chỉ có các file của bản sửa trong `packages/qa-agent` |

Sau khi chạy: đã xoá `apps/web/src/__qa_demo__`. Vite dev server có sẵn từ trước nên được giữ nguyên, không tắt.

---

## Lần chạy thất bại trước đó (cùng ngày, trước các bản sửa #16–#20)

| # | Model | Hiện tượng | Xử lý |
|---|---|---|---|
| 1 | `gemini-3.5-flash` | `round 1: 4 step(s), finish=stop`: gọi audit tools, tìm đúng lỗi, nhưng **chỉ mô tả patch bằng JSON** trong báo cáo, không gọi `applyPatch`. CLI không in tool đã gọi nên không chứng minh được `browser_snapshot` | AI_FAILURE_AUDIT #18 |
| 2 | `gemini-3.5-flash` | 429: `Generate content requests per minute limit exceeded on Free Tier` (`limit: 5`) | Chờ 65 giây |
| 3 | `gemini-3.5-flash` | Đã gọi `applyPatch`, nhưng CLI crash `ERR_USE_AFTER_CLOSE: readline was closed` do stdin là pipe | AI_FAILURE_AUDIT #16 |
| 4 | `gemini-3.5-flash` | 429: `Generate content requests per day limit exceeded on Free Tier` (`limit: 20`) | Đổi model |
| 5 | `gemini-2.5-flash` | 404: `This model models/gemini-2.5-flash is no longer available to new users` (log `c2.log`) | Đổi model |
| 6 | `gemini-2.5-flash-lite` | 404: `This model models/gemini-2.5-flash-lite is no longer available to new users` (log `c2b.log`) | Đổi model |
| 7 | `gemini-3.5-flash-lite` | Từ chối OK, nhưng agent gửi `file: components/ShareButton.tsx` (đường dẫn bịa) | AI_FAILURE_AUDIT #20 |
| 8 | `gemini-3.5-flash-lite` | Duyệt: `file: apps/web/src/__qa_demo__/ShareButton.tsx` (tính từ gốc repo, file không tồn tại trong PATCH_ROOT); vòng duyệt 2 crash `AI_MissingToolResultsError: Tool result is missing for tool call call_…` | AI_FAILURE_AUDIT #19, #20 |

Các log thô được lưu ngoài repo và đã kiểm tra không chứa API key.

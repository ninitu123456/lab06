# AI_FAILURE_AUDIT.md — Lab 6 (15% điểm)

Nhật ký các lỗi / hallucination thật do AI tạo ra trong Lab 6.
Chuẩn tham chiếu: Part 2, Slide 29 — Top 5 AI Hallucinations.

## Định dạng bắt buộc (post-mortem 4 phần)

| Trường | Nội dung |
|---|---|
| Ngày | YYYY-MM-DD |
| Exercise | Exercise áp dụng |
| Nhóm lỗi (Slide 29) | Storage / MCP Spec Drift / Unbounded Agent / Deprecated React Mounting / Loose API Mocking / Khác |
| (1) Prompt issued | Prompt hoặc ngữ cảnh đã đưa cho AI |
| (2) Faulty AI output | Đoạn code sai / API bịa |
| (3) Root cause | Vì sao LLM sai |
| (4) Verified manual fix | Code đã sửa + cách kiểm chứng |
| Commit fix | Hash commit |

---

## Nhật ký

_(Các entry được thêm theo từng exercise.)_
<!-- mcp-pr-reviewer -->

## Review tự động: 2 regression

| Loại | Mức độ | File | Vấn đề | Đề xuất |
| --- | --- | --- | --- | --- |
| **Regression** | Nghiêm trọng | — | Buttons must have discernible text \(axe: button-name\)<br>0 → 1 phần tử, ví dụ header &gt; button\[type="button"\] | Sửa theo tiêu chí WCAG 4.1.2. |
| **Regression** | Cao | — | INP vượt ngưỡng tốt \(200 ms\)<br>24 ms → 520 ms | Chia nhỏ hoặc hoãn việc nặng trong event handler. |

| Số đo | Trước PR | Sau PR | Ngưỡng tốt |
| --- | --- | --- | --- |
| Phần tử vi phạm WCAG A/AA | 0 | 1 | 0 |
| LCP | 296 ms | 328 ms | ≤ 2500 ms |
| INP | 24 ms | 520 ms | ≤ 200 ms |
| CLS | 0.037 | 0.001 | ≤ 0.1 |

> Chưa cấu hình GEMINI\_API\_KEY nên bước phân tích bằng Gemini được bỏ qua. Bảng chỉ có phần đo bằng axe và Chrome.

**Cần một maintainer xem và duyệt trước khi merge.** Bot chỉ đọc PR, không approve và không merge.

<sub>Commit `4ce31e4` · 3 lần đo, CPU chậm 4 lần · chỉ có số đo, không có phân tích diff</sub>
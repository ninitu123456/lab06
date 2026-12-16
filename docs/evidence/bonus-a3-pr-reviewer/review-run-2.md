<!-- mcp-pr-reviewer -->

## Review tự động: 1 regression

| Loại | Mức độ | File | Vấn đề | Đề xuất |
| --- | --- | --- | --- | --- |
| **Regression** | Cao | — | INP vượt ngưỡng tốt \(200 ms\)<br>24 ms → 432 ms | Chia nhỏ hoặc hoãn việc nặng trong event handler. |

| Số đo | Trước PR | Sau PR | Ngưỡng tốt |
| --- | --- | --- | --- |
| Phần tử vi phạm WCAG A/AA | 0 | 0 | 0 |
| LCP | 276 ms | 300 ms | ≤ 2500 ms |
| INP | 24 ms | 432 ms | ≤ 200 ms |
| CLS | 0.037 | 0.001 | ≤ 0.1 |

> Chưa cấu hình GEMINI\_API\_KEY nên bước phân tích bằng Gemini được bỏ qua. Bảng chỉ có phần đo bằng axe và Chrome.

**Cần một maintainer xem và duyệt trước khi merge.** Bot chỉ đọc PR, không approve và không merge.

<sub>Commit `78ef32d` · 3 lần đo, CPU chậm 4 lần · chỉ có số đo, không có phân tích diff</sub>
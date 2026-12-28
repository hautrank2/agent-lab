# Nạp ShoppingBench vào Neon và MongoDB

Script `agent-lab-server/scripts/import_shopping_bench.py` đọc catalog thẳng từ GitHub, không lưu file 1,47 GB trên máy.

| Dữ liệu | Nơi lưu | Ai đọc được |
| :--- | :--- | :--- |
| Sản phẩm | Neon, bảng `products` | Agent, qua role chỉ đọc `shop_reader` |
| 750 testcase kèm đáp án | MongoDB, collection `shopping_cases` | Chỉ bộ chấm điểm |

Không đưa testcase vào Neon: agent đọc được đáp án thì điểm số không còn ý nghĩa.

## Kiến trúc

[![ShoppingBench on Neon](assets/neon-architecture.png)](assets/neon-architecture.png)

<details>
<summary>Mã nguồn Mermaid (sửa ở đây rồi xuất lại ảnh)</summary>

```mermaid
flowchart TB
  GH["GitHub: ShoppingBench<br/>2.7M products, 750 cases"]
  IMP["import_shopping_bench.py<br/>run once by hand"]
  P[("Neon, PostgreSQL 18<br/>products: 500,000 rows, 802 MB")]
  M[("MongoDB, shopping_cases<br/>questions and answers")]
  R["Neon role shop_reader<br/>SELECT only, 15 s timeout"]
  QA["Server: Q&A agent<br/>PostgreSQL data source"]
  W["Server: scoring worker<br/>model or agent under test"]
  T["Server: shopping tools<br/>find, view, voucher, pick"]
  G["Server: shopping grader<br/>Success, Rule score"]
  EMB["Gemini Embedding<br/>compares product titles"]
  GH -->|catalog streamed, not saved| IMP
  IMP -->|"owner role, SHOP_PG_URI"| P
  IMP -->|answers stay out of Neon| M
  P --> R
  M --> W
  QA --> T
  R -->|"SHOP_PG_READER_URI"| T
  W -->|questions only| T
  R --->|read chosen products| G
  W --->|final picks and answers| G
  G --> EMB
```

</details>

## Chuẩn bị

1. Tạo project trên [Neon](https://console.neon.tech), chọn khu vực gần server của Studio.
2. **Connect** → tắt **Connection pooling** → copy chuỗi kết nối.
3. Thêm vào `agent-lab-server/.env`:

   ```
   SHOP_PG_URI=postgresql://...
   ```

`MONGODB_URI` dùng lại giá trị đang có.

## Chạy

```powershell
cd D:\web\agent-lab\agent-lab-server
```

```powershell
.venv\Scripts\python scripts/import_shopping_bench.py
```

| Tham số | Ý nghĩa |
| :--- | :--- |
| `--limit 300000` | Số sản phẩm tối đa, mặc định 500.000 |
| `--max-mb 950` | Dừng khi database tới mức này |
| `--reset` | Xoá bảng `products` rồi nạp lại. Cần khi đổi `--limit` nhỏ hơn |

Bị ngắt giữa chừng thì chạy lại đúng lệnh đó: sản phẩm đã ghi được bỏ qua.

## Chọn sản phẩm nào

Catalog gốc có 2.746.368 sản phẩm, quá lớn cho Neon miễn phí (1 GB). Script lấy theo thứ tự:

| Nhóm | Trong catalog | Được chọn (mặc định) |
| :--- | ---: | ---: |
| Có trong đáp án của 750 câu | 1.675 | 1.675 |
| Cùng shop với đáp án | 336.021 | 336.021 |
| Cùng danh mục với đáp án | 1.798.121 | 162.304 |
| Còn lại | 610.551 | 0 |

Đo ngày 2026-12-26 trên PostgreSQL 18: 548.096 sản phẩm chiếm 891 MB tính cả index, tức 500.000 sản phẩm khoảng 0,81 GB. Cần chừa chỗ cho dữ liệu khác thì giảm `--limit`; 400.000 sản phẩm khoảng 0,65 GB.

## Kết quả import ngày 2026-12-26

Neon (Singapore, gói Free, PostgreSQL 18): 500.000 sản phẩm của 47.755 shop, 802 MB, mất khoảng 22 phút với mạng 1–2 MB/giây.

- Đủ 1.675 sản phẩm đáp án và 750 testcase.
- 1.406 điều kiện giá và dịch vụ trong đáp án đều khớp dữ liệu trong bảng.
- Cả 250 câu "tìm shop" đều có một shop bán đủ các món.
- Tìm theo từ khoá qua connector của Studio mất khoảng 0,3 giây mỗi câu.
- `shop_reader` bị từ chối khi xoá dữ liệu hoặc tạo bảng.

## Kết nối vào Studio

1. Bật `AGENT_DATA_SOURCES=1` trong `.env`.
2. **Data Sources** → PostgreSQL → dán giá trị `SHOP_PG_READER_URI` (script đã ghi vào `.env`). Không dùng `SHOP_PG_URI`, vì đó là tài khoản chủ.
3. Chọn bảng `products`, không ẩn cột nào. Studio tự nhận ra catalog và cho agent bộ [tool mua sắm](tools.md) thay cho `query_sql`.
4. **Agents** → tạo agent, chọn data source vừa thêm.

## Giới hạn

- Đây là bản rút gọn nên dễ hơn bản đầy đủ. Không so điểm trực tiếp với bài báo gốc.
- Bỏ `description` và `specification`; bộ chấm của ShoppingBench không dùng hai cột này cho 750 câu trên.
- Thông tin và ảnh sản phẩm là của Lazada và người bán. Chỉ dùng để demo, có ghi nguồn, không đăng lại.
- Cách chấm 750 testcase này trên trang Scoring: [scoring.md](scoring.md).

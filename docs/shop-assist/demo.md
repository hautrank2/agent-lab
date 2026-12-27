# Kịch bản quay demo agent mua sắm

Video khoảng 80 giây, chữ trên màn hình bằng tiếng Anh, không cần lồng tiếng. Caption đăng kèm:
[linkedin-caption.md](linkedin-caption.md).

Ý chính của video: **agent trả lời sai, bộ chấm phát hiện, sửa rồi đo lại**. Phần chat chỉ để người xem
hiểu agent làm gì.

## Chuẩn bị

1. Kết nối catalog và tạo agent theo [import.md](import.md#kết-nối-vào-studio). Đặt tên agent là
   `Shop Assistant`, chọn Gemini, model `gemini-flash-lite-latest`.
2. Kiểm tra còn lượt gọi Gemini. Gói miễn phí có 500 lượt mỗi ngày, mở lại lúc 15:00 giờ Việt Nam. Mỗi câu
   demo tốn khoảng 4–12 lượt.
3. Hỏi thử câu 1 và câu 2 trước khi quay. Agent đã làm đúng cả hai trên trang Scoring, nhưng mỗi lần chạy
   có thể cho kết quả khác.
4. Mở sẵn hai tab:
   - Chat: <http://localhost:8183/qa>
   - Scoring: <http://localhost:8183/scoring/6b30c611d56ebfe57dd8ae94> (30 câu mới, bản đã sửa)
5. Phóng trình duyệt lên 125% để chữ đọc được trên điện thoại.

**Không để lộ:** `.env`, chuỗi kết nối, trang Data Sources, tên các agent khác, thanh bookmark và thông báo
của máy.

## Cảnh quay

| Thời gian | Quay gì | Chữ trên màn hình |
| --- | --- | --- |
| 0–6s | Cảnh 5, phần câu trả lời sai của bản gốc | `The right product was in the search results. The agent said it couldn't find it.` |
| 6–18s | Cảnh 1: hỏi câu 1 | `An AI shopping agent on 500,000 real products` |
| 18–42s | Cảnh 2: hỏi câu 2, dừng ở phần tính tiền | `3 items. 1 shop. 1 voucher. Within budget.` |
| 42–50s | Cảnh 3: mở danh sách tool đã gọi | `Every step is visible` |
| 50–62s | Cảnh 4: mở câu 469 trên trang Scoring | `Each requirement is checked by code` |
| 62–74s | Cảnh 5: câu 203, bản gốc rồi bản sửa | `Same question, before and after the fix` |
| 74–80s | Hình kết | `No recommendation: 7 → 1 of 56 questions`<br>`Fully correct: 32 → 35 (too close to call)` |

Đoạn chờ agent trả lời được tua nhanh, nhưng phải ghi chữ `2x` hoặc `4x` ở góc.

### Cảnh 1: câu dễ

```text
Show me bar soap for normal skin with antibacterial benefits, sold as a single piece, 113g size, and priced from 55 to 127 pesos.
```

Lần chạy trước: xà phòng Dial 113g, ₱69, mất khoảng 9 giây.

### Cảnh 2: câu khó, cảnh chính

```text
Find guyabano juice that is organic and comes in glass bottles. Also, look for a traditional style clay pot. Additionally, search for a glass bottle dispenser with a gold pump, comes with a lid, and is available for cash on delivery.

My budget is only 563, but I have a voucher with the following rules:
1. The voucher only applies to the products from the same shop.
2. It is valid only when the total price of the products exceeds 296.
3. It provides a percentage discount of 26% with a cap of 163.
```

Lần chạy trước, mất khoảng 12 giây, cả ba món cùng một shop:

| | Giá |
| --- | --- |
| Nước ép guyabano | ₱249 |
| Nồi đất | ₱288 |
| Bình thuỷ tinh vòi vàng | ₱139 |
| Tổng | ₱676 |
| Voucher (26% là ₱175,76, tối đa ₱163) | −₱163 |
| **Phải trả** | **₱513**, trong ngân sách ₱563 |

### Cảnh 3: agent đã làm gì

Dưới câu trả lời, mở danh sách truy vấn. Dừng ở lượt `find_products` có `shop_id`: agent quay lại tìm nồi
đất trong đúng shop đang bán hai món kia. Sau đó chỉ vào `check_voucher`: tiền do tool tính, không phải model.

Nếu lần quay không có lượt tìm theo `shop_id`, chỉ quay `check_voucher`.

### Cảnh 4: bộ chấm bắt lỗi

Trong tab Scoring, tìm `469` rồi mở câu đó. Có hai dấu đỏ dễ hiểu:

- Khách cần hộp đựng thức ăn giá **trên ₱117**, agent chọn món **₱35,10**.
- Khách cần **một shop**, agent chọn hàng của **ba shop**.

Đây là một trong bốn câu bản gốc làm đúng nhưng bản sửa làm hỏng. Cứ để nguyên trong video, vì caption cũng
nói thật điều này.

### Cảnh 5: trước và sau khi sửa

Mở lần chạy <http://localhost:8183/scoring/6b30c9e27522de5ae36e2489>, tìm câu `203`. Mục **Past runs** có cả
hai lần:

- **26/12, Failed:** "I was unable to find any gold system accessories…". Agent tìm ba lần, đáp án có trong
  kết quả, nhưng không mở sản phẩm nào ra xem.
- **27/12, Passed:** agent mở sản phẩm ra xem và chốt đúng, ₱349.

## Trước khi đăng

- [ ] Xem lại toàn bộ video, dừng ở từng cảnh để chắc không lộ thông tin riêng.
- [ ] Tắt tiếng vẫn hiểu được.
- [ ] Chữ đọc được trên điện thoại.
- [ ] Các con số khớp bảng trong [scoring.md](scoring.md#bản-sửa-thứ-nhất-so-nhiều-sản-phẩm-trước-khi-chốt).
- [ ] Bình luận đầu tiên có ghi nguồn dữ liệu.

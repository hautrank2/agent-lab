# Chấm điểm agent mua sắm

750 câu của ShoppingBench chạy và chấm được trên trang **Scoring**: 250 câu tìm một sản phẩm
(`product`), 250 câu tìm một shop bán đủ 2–4 món (`shop`), 250 câu mua trong ngân sách có voucher
(`voucher`). Code: [shopping.py](../../agent-lab-server/src/service/scoring/shopping.py).

## Cách chạy

1. Import dữ liệu theo [import.md](import.md). Server cần `SHOP_PG_READER_URI` và `GEMINI_API_KEY`.
2. **Scoring → New test → ShoppingBench**, chọn câu rồi bấm **Run selected**.
   - **Model with tools**: đo model với một prompt cố định. Dùng để so các model.
   - **Agent with tools**: dùng system prompt và temperature của agent bạn chọn. Agent
     luôn tìm trong catalog ShoppingBench, không dùng data source hay tài liệu riêng của nó.
3. Bấm vào một câu để xem từng yêu cầu đạt hay không, câu trả lời và các lần gọi tool.

LLM chỉ thấy câu hỏi. Đáp án nằm ở MongoDB, chỉ bộ chấm đọc.

## Luật chấm

Bộ chấm lấy lần gọi `recommend_products` cuối cùng. Món thứ nhất agent đưa ứng với món thứ nhất
khách hỏi; sản phẩm đưa thừa bị bỏ qua. Một món đạt khi đúng sản phẩm đáp án, **hoặc** thoả mọi yêu
cầu: đúng loại hàng, giá, dịch vụ, phân loại (trong cùng một sku) và thuộc tính.

| Loại câu | Đạt khi |
| --- | --- |
| `product` | Món đó đạt |
| `shop` | Mọi món đạt và cùng một shop |
| `voucher` | Mọi món đạt và giá cuối không vượt ngân sách |

- **Success**: phần trăm câu đạt. Đây là điểm chính.
- **Rule score**: trung bình phần yêu cầu đáp ứng được, cho biết câu trượt còn thiếu bao nhiêu.
- Lỗi mạng, hết hạn mức hay catalog tắt được ghi là `error`, không tính là trả lời sai.

## Khác bản gốc: cách so tên

Bản gốc coi hai tên là cùng loại hàng khi độ giống theo Qwen3-Embedding-0.6B ≥ 0,5. Studio dùng
embedding Gemini để server không phải tải model, nên phải chọn lại ngưỡng. Đo ngày 26/12/2026 trên
109 cặp (sản phẩm đáp án, sản phẩm tìm được bằng chính câu hỏi), do Claude đọc và gán nhãn "có đúng loại
hàng khách hỏi không" trước khi xem điểm (chưa có người kiểm lại nhãn):

| Ngưỡng | Đúng loại nhưng bị loại (57 cặp) | Sai loại nhưng được nhận (52 cặp) |
| --- | --- | --- |
| **0,75 (đang dùng)** | 3 | 13 |
| 0,78 | 5 | 7 |
| 0,80 | 10 | 5 |

Chọn 0,75 vì agent thường đưa đúng loại hàng, nên loại nhầm làm sai điểm nhiều hơn nhận nhầm. Cặp
nhận nhầm hầu hết là phụ kiện của đúng món đó, ví dụ nắp radiator thay cho bình nước radiator. Độ
giống của từng món hiện trong chi tiết câu để kiểm lại bằng mắt.

Vì khác cách so tên, và catalog chỉ có 500.000 trong 2,7 triệu sản phẩm, **không so điểm trực tiếp với
bài báo ShoppingBench**. Điểm dùng để so các model và các bản agent với nhau trong Studio.

## Đã kiểm tra

- Chấm chính sản phẩm đáp án nhưng giấu mã sản phẩm: 750/750 câu đạt mọi yêu cầu.
- Test với catalog giả: sai sku, sai thứ tự món, khác shop, vượt ngân sách, không đưa sản phẩm nào.

```powershell
.venv/Scripts/python.exe scripts/test_scoring_shopping.py
.venv/Scripts/python.exe scripts/test_scoring_shopping.py --live
```

## Lần chạy thử đầu tiên

Ngày 26/12/2026, `gemini-flash-lite-latest`, 9 câu chọn ngẫu nhiên (3 câu mỗi loại): **4/9 câu đạt**.
Mẫu quá nhỏ để coi là điểm của model; mục đích là thử bộ chấm. Tốn khoảng 338.000 token, trung bình 25 giây
mỗi câu, và chạm hạn mức miễn phí của Gemini một lần (run tự dừng rồi tự chạy tiếp).

Lần chạy dùng ngưỡng 0,80 và ra 3/9. Câu 61 bị chấm sai oan: khách hỏi fuel injector free ship, agent
đưa đúng loại, nhưng tên chỉ giống 0,76. Vì vậy ngưỡng được đo lại và hạ xuống 0,75; chấm lại cùng
các câu trả lời đó ra 4/9.

Các câu trượt cho thấy chỗ cần cải tiến:

- Câu 284 (4 món một shop): dùng hết 16 lượt gọi tool, 95.000 token mà chưa chốt được shop.
- Câu 345 (3 món một shop): chốt hàng của hai shop.
- Câu 140, 485, 622: đúng loại hàng nhưng thiếu một vài thuộc tính khách nêu.

## Điểm gốc: 30 câu

Ngày 26/12/2026, `gemini-flash-lite-latest`, chế độ **Model with tools**, run
`6b2fc78bf49bfe6891d09c76`. Mẫu ngẫu nhiên 10 câu mỗi loại, không gồm 9 câu chạy thử ở trên.

| Loại câu | Đạt |
| --- | --- |
| `product` | 4/10 |
| `shop` | 5/10 |
| `voucher` | 7/10 |
| **Tổng** | **16/30 (53,3%)**, rule score 79,0% |

Với 30 câu, khoảng tin cậy 95% là 36–70%: thay đổi vài câu chưa đủ để kết luận model tốt lên. Trung
bình 23 giây và 30.600 token đầu vào mỗi câu; cả lần chạy mất 19 phút, trong đó 4 lần chờ hạn mức.

Câu đã dùng: 29, 41, 78, 112, 170, 184, 203, 208, 210, 221 (`product`); 270, 276, 304, 349, 356, 386,
418, 473, 478, 479 (`shop`); 512, 606, 619, 656, 657, 704, 714, 737, 740, 750 (`voucher`).

### Vì sao trượt

30 câu có 64 món: 38 món đúng sản phẩm đáp án, 9 món là sản phẩm khác nhưng thoả mọi yêu cầu, 17 món
trượt. Trong 17 món trượt:

| Tình huống | Số món |
| --- | --- |
| Đáp án có trong kết quả tìm, nhưng agent không mở ra xem chi tiết | 12 |
| Đã xem chi tiết đáp án nhưng vẫn chọn sản phẩm khác | 2 |
| Tìm không ra đáp án | 3 |

- Lỗi chính là **chọn hàng**, không phải tìm hàng. Agent thường xem một sản phẩm đầu danh sách rồi chốt,
  dù chi tiết cho thấy sản phẩm đó thiếu thuộc tính khách nêu.
- Câu 41 và 203: agent trả lời "không có hàng" khi chưa mở sản phẩm nào ra xem, dù đáp án nằm trong
  kết quả tìm.
- Câu 276: chỉ chốt một trong ba món. Câu 418: chốt hàng của hai shop.
- Câu 184 là trường hợp khắt khe: catalog có hai sản phẩm trùng tên, sản phẩm agent chọn không ghi dòng
  xe và đời xe nên bị tính trượt, đúng theo luật gốc.

Đã kiểm tra việc lộ đáp án: chạy lại 116 lượt tìm của agent trực tiếp trên catalog, không kèm testcase,
kết quả giống hệt.

30 câu này đã được đọc để tìm lỗi, nên sau khi cải tiến cần đo thêm trên 30 câu mới.

## Bản sửa thứ nhất: so nhiều sản phẩm trước khi chốt

Ở hai lần chạy điểm gốc, mỗi lần gọi `view_products` agent chỉ mở trung bình 1,7 sản phẩm. Hướng dẫn và mô
tả tool trong [shopping_tools.py](../../agent-lab-server/src/service/rag/shopping_tools.py) được sửa: mở ít
nhất 5 sản phẩm mỗi món, chọn sản phẩm đạt nhiều yêu cầu nhất, kiểm tra cùng shop trước khi chốt, không
báo hết hàng khi chưa xem sản phẩm nào.

So từng cặp trên cùng câu hỏi, cùng `gemini-flash-lite-latest`:

| Bộ câu | Bản gốc | Bản sửa |
| --- | --- | --- |
| 30 câu mới | 19/30 | 22/30 |
| 26 trong 30 câu cũ (đã đọc để tìm lỗi) | 13/26 | 13/26 |
| **Tổng 56 câu** | **32/56 (57%)** | **35/56 (63%)** |
| Rule score trung bình | 76% | 86% |

Ngày 27/12/2026. Bốn câu cũ 208, 479, 606, 714 chưa chạy với bản sửa vì hết hạn mức Gemini trong ngày.

**Chưa đủ để kết luận bản sửa đạt nhiều câu hơn**: 7 câu từ trượt thành đạt, 4 câu từ đạt thành trượt
(McNemar chính xác, p = 0,55).

Điều thay đổi rõ là agent ít bỏ cuộc hơn:

| | Bản gốc | Bản sửa |
| --- | --- | --- |
| Câu không chốt sản phẩm nào | 7 | 1 |
| Sản phẩm mở ra mỗi lần gọi `view_products` | 1,7 | 5,7 |
| Món trượt vì không mở đáp án ra xem, dù đã tìm thấy | 21 | 9 |
| Món trượt dù đã mở đáp án ra xem | 8 | 11 |
| Món trượt vì tìm không ra đáp án | 7 | 11 |
| Token đầu vào mỗi câu | 34.700 | 39.500 |

- 7 câu bản gốc không chốt gì có hai nguyên nhân. Câu 32, 41, 190, 203: báo không có hàng khi chưa mở sản
  phẩm nào. Câu 312, 562, 581: dùng hết số lượt gọi tool.
- Trong 7 câu bản gốc không chốt gì, bản sửa đạt 6 câu. Câu đạt thêm còn lại là 418.
- Bốn câu hỏng thêm: 112 (sai thương hiệu), 386 và 469 (chốt hàng của nhiều shop), 429 (tìm 16 lần rồi
  không chốt).
- Lỗi còn lại là **chọn sai trong số sản phẩm đã xem** và **gom đủ món từ cùng một shop**. Nhắc trong
  hướng dẫn chưa đủ; hướng tiếp theo là để tool tự đối chiếu yêu cầu và tự tìm shop có đủ món.

Run bản sửa: `6b30c611d56ebfe57dd8ae94` (câu mới), `6b30c9e27522de5ae36e2489` (câu cũ, bấm **Resume** để
chạy nốt 4 câu khi có hạn mức).

Run bản gốc trên 30 câu mới: `6b2fd3d115628721262649ea`. Câu mới: 18, 32, 33, 99, 156, 190, 217, 222, 241,
246 (`product`); 277, 312, 319, 326, 363, 429, 460, 469, 477, 492 (`shop`); 560, 562, 581, 600, 604, 643,
666, 676, 719, 744 (`voucher`).

Gemini miễn phí cho 500 lượt gọi mỗi ngày với model này, đủ cho khoảng 60 câu. Khi hết, run tạm dừng
đến đúng giờ Gemini mở lại hạn mức; trước đây Studio cứ 60 giây lại thử một lần.

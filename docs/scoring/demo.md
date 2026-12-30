# Demo: so sánh các agent trên ShoppingBench

Mọi agent nhận cùng câu hỏi, cùng bộ tool và cùng luật chấm; chỉ khác system prompt, model, temperature và effort. Nguồn riêng của agent (knowledge base, data source, drive) không được dùng khi chấm.

## Chuẩn bị

1. `agent-lab-server/.env` có `SHOP_PG_READER_URI`, `GEMINI_API_KEY` và key của model sẽ dùng.
2. Tạo hai agent ở `/agents`, **cùng model**, để khác biệt chỉ đến từ prompt:

   **Quick shopper**

   ```text
   You are a shopping assistant. Recommend the first product that looks right.
   ```

   **Careful shopper**

   ```text
   You are a careful shopping assistant.
   1. List every requirement in the request: product type, price, services, options, shop, voucher.
   2. Search with short keywords. If nothing fits, try other words.
   3. Open the best candidates and check each requirement before choosing.
   4. When there is a voucher, check the final price against the budget.
   5. Always finish by calling recommend_products with one product per requested item, in the order asked.
   ```

3. Chạy thử 3 câu trước khi quay, để biết key còn hạn mức.

## Kịch bản

1. `/scoring/new`: chọn hai agent, bấm **15** ở Quick pick (5 câu mỗi loại: product, shop, voucher).
2. Bấm **Compare 2 agents on 15 questions**. Hai agent chạy cùng lúc, điểm tự cập nhật.
3. Khi xong, agent nhiều câu đạt nhất có nhãn **Best**.
4. Tick **Only different results**, bấm một ô **Failed** để xem yêu cầu nào không đạt và agent đã gọi tool gì.

Muốn quay nhanh thì chạy sẵn: ở `/scoring`, tick hai run rồi bấm **Compare**.

## Thống kê từ các run đã chạy

`/scoring` → **Statistics** gộp mọi run theo agent + model. Tick 2–4 agent để so thành công theo từng loại câu, thời gian, token, chi phí. Mặc định chỉ so trên các câu mọi agent đang chọn đều đã làm; câu chạy nhiều lần tính lần mới nhất.

## Lưu ý

- 15 câu chỉ đủ để minh hoạ. Lệch vài câu có thể do ngẫu nhiên, chưa đủ để kết luận agent nào tốt hơn.
- Mỗi câu gọi model khoảng 5–10 lần. Hết hạn mức thì run tạm dừng rồi tự chạy tiếp.
- **Est. cost** tính theo giá niêm yết, không phải số tiền bị trừ. Model chưa có giá thì để trống.

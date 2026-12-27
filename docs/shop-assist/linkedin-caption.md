# Caption LinkedIn: agent mua sắm

Đăng kèm video quay theo [demo.md](demo.md). Chọn một trong hai bản, đừng đăng cả hai trong một bài.

## English

My AI shopping agent had the right product in its search results. Then it told the customer it couldn't find it.

A few good chats would never have shown me that. Testing did.

The setup:
• 500,000 real products in PostgreSQL
• 4 custom tools: search, open products, check a voucher, recommend
• Test cases from ShoppingBench, with every customer requirement checked separately

On 56 questions, the agent ended without recommending anything 7 times. Two causes:
• 4 times it said "not found" without opening a single product
• 3 times it ran out of tool calls

So I changed the instructions: open at least 5 candidates per item, compare them, and never say "unavailable" before looking.

Same 56 questions, before → after:
• No recommendation: 7 → 1
• Requirements met: 76% → 86%
• Fully correct answers: 32 → 35

That last gap is too small to call a win. 7 answers got fixed, but 4 broke.

Next problem: the agent opens the right product, then picks another one. I don't think a longer prompt will fix that, so I plan to move the comparison into the tool itself.

How do you find out where your agent fails?

#AIAgents #LLMEvals #ToolCalling #AIEngineering

## Tiếng Việt

Agent mua sắm của mình tìm ra đúng sản phẩm. Rồi nó báo khách là không tìm thấy.

Chat thử vài câu thì mình không bao giờ biết lỗi này. Đo mới thấy.

Mình đã dựng:
• 500.000 sản phẩm thật trong PostgreSQL
• 4 tool tự viết: tìm hàng, mở sản phẩm, tính voucher, chốt đơn gợi ý
• Bộ câu hỏi từ ShoppingBench, chấm riêng từng yêu cầu của khách

Trong 56 câu, có 7 câu agent không gợi ý được món nào. Hai nguyên nhân:
• 4 câu: báo không có hàng khi chưa mở sản phẩm nào ra xem
• 3 câu: dùng hết số lượt gọi tool

Mình sửa hướng dẫn: mỗi món phải mở ít nhất 5 sản phẩm để so, và không được báo hết hàng khi chưa xem.

Cùng 56 câu đó, trước → sau:
• Không gợi ý được gì: 7 → 1 câu
• Yêu cầu đạt được: 76% → 86%
• Đúng hoàn toàn: 32 → 35 câu

Con số cuối chưa đủ để gọi là tốt hơn: sửa được 7 câu nhưng làm hỏng 4 câu.

Lỗi tiếp theo: agent mở đúng sản phẩm rồi lại chọn món khác. Mình không nghĩ viết prompt dài hơn sẽ giải quyết được, nên sẽ đưa việc so sánh vào trong tool.

Bạn tìm ra chỗ agent của mình làm sai bằng cách nào?

#AIAgents #LLMEvals #ToolCalling #AIEngineering

## Bình luận đầu tiên

> Data and test cases: ShoppingBench, https://github.com/yjwjy/ShoppingBench
> Product information belongs to Lazada and its sellers, used here for a demo only.
> I used a reduced catalog, so these numbers are not comparable with the paper.
> Model: gemini-flash-lite-latest.

## Số liệu lấy từ đâu

Mọi con số nằm trong [scoring.md](scoring.md#bản-sửa-thứ-nhất-so-nhiều-sản-phẩm-trước-khi-chốt), đo ngày
26–27/12/2026. Nếu chạy nốt 4 câu còn lại trước khi đăng, cập nhật lại cả hai bản caption và cảnh cuối
của video.

- Không viết "chính xác 63%" như một thành tích: 56 câu là quá ít.
- Không so với điểm trong bài báo gốc: catalog ở đây là bản rút gọn.

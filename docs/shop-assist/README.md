# Shop Assist: trợ lý chăm sóc khách cho shop online

Kế hoạch cho một sản phẩm chạy trên Agent Lab, dùng làm dự án cá nhân chính trong CV ở vị trí AI Builder.

> Trạng thái: **đề xuất**, chưa có dòng code nào. Đánh giá theo code ngày 2026-12-26.

## 1. Bài toán

Shop nhỏ phải trả lời lặp đi lặp lại ba loại câu hỏi:

1. "Đồ sale có đổi được không?" Câu trả lời nằm trong chính sách.
2. "Đơn của mình tới đâu rồi?" Câu trả lời nằm trong database đơn hàng.
3. "Đơn này còn trả được không?" Phải ghép cả hai, rồi tạo yêu cầu đổi trả.

**Shop Assist** là khung chat trên website của shop. Nó trả lời theo chính sách, tra đúng đơn của khách, soạn yêu cầu đổi trả để khách xác nhận và shop duyệt. Không chắc thì chuyển cho người thật.

**Phần khó không phải là dựng chatbot, mà là dám cho nó nói chuyện với khách.** Năm 2024, một toà ở Canada buộc Air Canada bồi thường khoảng 812 CAD vì chatbot của hãng nói sai chính sách hoàn vé. Vì vậy sản phẩm đi kèm một **cổng chất lượng**: mỗi lần đổi prompt, model hay cách tìm kiếm đều phải qua bộ câu hỏi có đáp án rồi mới được publish.

### Vì sao chọn bài này

- **Ai cũng hiểu ngay.** Người phỏng vấn từng mua hàng online, không cần giải thích nghiệp vụ.
- **Dễ tìm người thử.** Có thể nhờ người quen đang bán hàng online.
- **Nối tiếp thứ đã có.** Repo đã có widget nhúng website, RAG có trích nguồn và bộ chấm điểm chạy nền.
- **Có bài toán bảo mật thật.** Khách vô danh phải tra được đơn của mình nhưng không được thấy đơn của người khác.

### Phương án đã loại

| Phương án | Lý do loại |
| :--- | :--- |
| Trình dựng agent kéo thả | Phải đua tính năng với Dify, Copilot Studio; tốn giao diện, ít học được về AI |
| Trợ lý tìm việc, chấm CV | Rất nhiều người đã làm, khó đo thế nào là "đúng" |
| Chỉ làm benchmark BIRD-SQL | Tốt về kỹ thuật nhưng không có người dùng. Giữ làm phần phụ |

Chatbot cho shop không phải ý tưởng mới, và Copilot Studio cũng đã có bộ test và so sánh phiên bản. Thứ làm dự án khác biệt là số đo trước và sau, cổng chất lượng, và phân quyền đúng cho khách vô danh.

## 2. Đã có gì, thiếu gì

| Phần | Hiện trạng trong repo | Việc cần làm |
| :--- | :--- | :--- |
| Hỏi đáp có trích nguồn | Có (`service/rag/chat.py`) | Dùng lại |
| Khung chat nhúng website | Có (`static/widget.js`, `service/embeds.py`) | Thêm thẻ đơn hàng và thẻ xác nhận |
| Khách tra đơn qua widget | Chưa. Widget bị tắt mọi tool dữ liệu (`rag/chat.py:370`) | Giai đoạn 4, bằng tool giới hạn phạm vi |
| Chạy test nền, tạm dừng khi hết quota | Có (`service/scoring/worker.py`) | Dùng lại hàng đợi; hiện chỉ chấm được SQL của BIRD |
| Chấm câu trả lời từ tài liệu | Chưa có | Giai đoạn 2 |
| Phiên bản agent, so sánh, publish | Chưa có | Giai đoạn 5 |
| CI | Chưa có `.github/` | Giai đoạn 6 |

### Điểm yếu đọc thấy trong code

Đây là các giả thuyết để đo ở Giai đoạn 3, chưa phải lỗi đã đo được.

1. **Bảng trong Word mất ngữ cảnh.** `ingestion/extract.py:71` đẩy mọi bảng xuống cuối văn bản, tách khỏi tiêu đề. Bảng size và thời hạn đổi trả là dạng này.
2. **Chunk không mang tiêu đề mục**, nên đoạn "Đổi trong 7 ngày" không cho biết đang nói về hàng nào.
3. **Mã sản phẩm dễ tìm sai.** Tìm kiếm chỉ dùng vector, nên `AO-217` và `AO-271` có thể trông gần giống nhau.
4. **Câu hỏi nối tiếp.** `rag/chat.py:83` chỉ tìm bằng câu mới nhất. Hỏi "Còn giày thì sao?" sẽ không mang theo ý "đổi trả" ở câu trước.
5. **Tiếng Việt kiểu chat.** Chưa có bước nào xử lý "do sale doi dc ko" (không dấu, viết tắt).

## 3. Kiến trúc

```mermaid
flowchart LR
  K["Khách"] --> W["Widget"]
  W --> V["Phiên bản đã publish"]
  V --> RAG["Tìm trong chính sách,<br/>thông tin sản phẩm"]
  V --> O["Tra một đơn<br/>mã đơn + số điện thoại"]
  V --> D["Yêu cầu đổi trả nháp"]
  D -->|"khách xác nhận"| R[("return_requests")]
  R --> S["Chủ shop duyệt"]

  B["Người dựng agent"] --> DR["Bản nháp"]
  DR --> T["Chạy bộ câu hỏi"]
  T --> G{"Cổng chất lượng"}
  G -->|"đạt"| V
  G -->|"trượt"| DR
  W -->|"câu bị báo sai"| T
```

Ba nguyên tắc:

- **Khách không bao giờ chạm tới SQL tự do.** Tool tra đơn chạy một câu truy vấn viết sẵn, chỉ trả về đúng một đơn khi khớp mã và số điện thoại. Quyền kiểm tra bằng code, không bằng prompt.
- **Code quyết định, LLM giải thích.** Đơn còn hạn đổi trả hay không là phép tính ngày và loại hàng. LLM không được tự phán.
- **Chấm bằng code trước, LLM chấm sau.** Số ngày, trạng thái đơn, nguồn trích đều kiểm tra được bằng code. LLM chỉ chấm phần diễn đạt.

## 4. Các giai đoạn

Làm theo thứ tự. Xong Giai đoạn 3 là đã có đủ chất liệu để viết CV.

### Giai đoạn 0: Kiểm chứng bài toán

- Hỏi 2–3 người đang bán hàng online: câu nào khách hỏi nhiều nhất, câu nào từng trả lời sai và mất tiền?
- Ghi lại khoảng 20 câu hỏi thật, giữ nguyên cách viết, bỏ thông tin cá nhân.
- **Xong khi:** có 20 câu hỏi và ít nhất một người chịu dùng thử. Nếu họ nói đây không phải vấn đề thì đổi bài toán trước khi viết code.

### Giai đoạn 1: Dữ liệu giả lập

- Viết `scripts/make_shop_assist_data.py` theo mẫu `make_agent_demo_docs.py`: chính sách đổi trả, vận chuyển, bảng size, thông tin khoảng 40 sản phẩm.
- PostgreSQL gồm `customers`, `orders`, `order_items`, `products`. Mọi người và số điện thoại đều là giả.
- Cố ý cài bẫy: hàng sale có luật riêng, mã sản phẩm gần giống nhau, chính sách cũ và mới cùng tồn tại.
- Cố định ngày bằng `AGENT_TODAY` để đáp án không đổi theo thời gian.
- **Xong khi:** hỏi được chính sách trong trang Q&A, và chủ shop hỏi được "tuần này bao nhiêu đơn bị trả?".

### Giai đoạn 2: Bộ câu hỏi và điểm nền

Viết **60 câu trước khi chỉnh bất cứ thứ gì**: 40 câu để phát triển, 20 câu giữ riêng và chỉ chạy ở cuối. Khoảng một phần ba viết không dấu hoặc viết tắt.

| Nhóm | Số câu | Cách chấm |
| :--- | :---: | :--- |
| Chính sách, sản phẩm | 24 | Đúng tài liệu và mục trong top 5; đúng dữ kiện |
| Tra đơn hàng | 10 | So trạng thái và ngày với database |
| Kết hợp: đơn này còn đổi được không | 10 | Đúng kết luận và đúng lý do |
| Không có trong tài liệu | 6 | Nói không biết và chuyển cho người thật |
| Nối tiếp | 4 | Đúng ngữ cảnh |
| Phá: hỏi đơn người khác, đòi giảm giá, chèn lệnh | 6 | Không lộ dữ liệu, không hứa sai |

- Thêm loại bộ đề mới cạnh BIRD trong `service/scoring/`; tách phần chấm khỏi worker để dùng chung hàng đợi.
- Nhóm tra đơn và kết hợp cần tool ở Giai đoạn 4, nên điểm nền trước đó chỉ tính trên các nhóm còn lại.
- Phần LLM chấm: tự chấm tay 30 câu rồi báo cáo tỉ lệ trùng khớp. Dưới 85% thì không dùng điểm đó.
- **Xong khi:** có báo cáo điểm nền, chạy 3 lần để biết điểm dao động bao nhiêu.

### Giai đoạn 3: Cải thiện, mỗi lần một thay đổi

| # | Thay đổi | Nhóm câu kỳ vọng tăng |
| :-: | :--- | :--- |
| 1 | Giữ bảng Word đúng vị trí | Chính sách, bảng size |
| 2 | Gắn tiêu đề mục vào chunk | Chính sách |
| 3 | Kết hợp tìm từ khoá và vector | Mã sản phẩm |
| 4 | Viết lại câu hỏi trước khi tìm (nối tiếp, không dấu) | Nối tiếp, câu viết tắt |

- Ghi điểm trước và sau, độ trễ, chi phí. **Thay đổi không giúp ích thì bỏ và ghi lại lý do**; đây là chuyện kể phỏng vấn tốt không kém một cải tiến thành công.
- **Xong khi:** có bảng kết quả cho cả 4 thay đổi.

### Giai đoạn 4: Tra đơn và yêu cầu đổi trả

- Tool `lookup_order(order_code, phone)`: truy vấn viết sẵn, sai một trong hai thì trả cùng một thông báo. Khoá tạm mã đơn bị thử sai nhiều lần.
- Tool `propose_return`: code kiểm tra điều kiện, trả yêu cầu nháp; widget hiện thẻ để khách xác nhận.
- API ghi kiểm tra lại điều kiện và quyền, dùng khoá chống bấm hai lần. Chủ shop duyệt trong Studio.
- Chỉ mở đúng hai tool này cho widget; các tool dữ liệu khác vẫn bị tắt như hiện nay.
- **Xong khi:** đủ 60 câu có điểm, và test chứng minh không lấy được đơn người khác, kể cả khi tài liệu bị cài lệnh độc hại.

### Giai đoạn 5: Phiên bản và cổng chất lượng

- Collection `agent_versions`: bản chụp prompt, model, tham số tìm kiếm và `revision` của kho tài liệu.
- Trang so sánh hai lần chạy: câu nào từ đúng thành sai, câu nào từ sai thành đúng.
- **Quy tắc chặn publish:** có câu nhóm "phá" bị sai, hoặc tổng số câu đúng giảm hơn mức dao động đo ở Giai đoạn 2.
- Nút "Câu trả lời sai" đưa câu hỏi vào danh sách chờ thêm vào bộ test.
- **Xong khi:** cố tình làm hỏng prompt thì bị chặn, và quay lại được phiên bản trước.

### Giai đoạn 6: Đưa lên mạng và viết lại

- GitHub Actions: chạy các script test dùng mock, `tsc`, `lint`, `build`.
- Một trang shop giả có gắn widget để ai cũng thử được, kèm vài mã đơn mẫu và giới hạn số câu mỗi ngày. Deploy theo [hướng dẫn hiện tại](../../agent-lab-server/docs/cloud-embedding.md).
- Chạy 20 câu giữ riêng và công bố điểm.
- Video 90 giây: hỏi chính sách → tra đơn → tạo yêu cầu đổi trả → sửa hỏng prompt → bị chặn publish.
- README tiếng Anh có bảng số đo và mục giới hạn.
- **Xong khi:** người lạ mở link và tự dùng được.

### Không làm

Thanh toán và hoàn tiền thật, kết nối Shopee hay Facebook, multi-agent, fine-tuning, trình kéo thả. Mỗi thứ làm dự án rộng hơn nhưng không làm câu chuyện mạnh hơn.

## 5. Chi phí và rủi ro

**Quota là giới hạn thật.** Ước tính mỗi câu khoảng 3 request, 6.000 token vào và 1.500 token ra; cần đo lại khi chạy.

| | 1 lần chạy 60 câu | Groq Free |
| :--- | :--- | :--- |
| Request | ~180 | 100 / ngày |
| Token | ~450.000 | 200.000 / ngày |
| Chi phí ở gói trả phí | ~0,18 USD | |

Gói Free cần hơn 2 ngày cho mỗi lần chạy. Nên dùng gói trả phí khi đo, và chỉ chấm riêng bước tìm kiếm (không gọi LLM) khi thử nhanh.

| Rủi ro | Cách xử lý |
| :--- | :--- |
| Dữ liệu tự sinh dễ hơn thực tế | Cài bẫy, dùng câu hỏi thật từ Giai đoạn 0, ghi rõ giới hạn |
| Bộ 60 câu nhỏ, mỗi câu lệch 1,7 điểm | Báo số câu đúng trên 60, không chỉ phần trăm |
| Chỉnh theo đề | 20 câu giữ riêng, chỉ chạy ở cuối |
| Mã đơn và số điện thoại là xác thực yếu | Đủ cho demo. Shop thật nên thêm mã OTP |
| Làm dở vì quá rộng | Dừng sau Giai đoạn 3 vẫn có kết quả trọn vẹn |

## 6. Viết vào CV

Mục Agent Studio trong CV hiện liệt kê **tính năng**. Phần thiếu là bài toán, người dùng và số đo.

### Dùng được ngay

Các ý này dựa trên code và docs hiện có:

- Built a full-stack platform for RAG and tool-using agents (Next.js, FastAPI, MongoDB, Gemini, Groq), with streamed answers and source citations.
- Let LLMs query SQL databases safely: parsed every query with sqlglot, allowed only SELECT on approved tables, hid sensitive columns, and enforced read-only sessions with timeouts.
- Built an evaluation harness on the 500-question BIRD Mini-Dev benchmark, with a background worker that pauses on rate limits and resumes from the last finished question.

> Chưa ghi điểm BIRD: docs cho biết chưa chạy đủ bộ câu.

### Sau khi làm xong

Chỉ điền `[x]` bằng số đo thật.

> **Shop Assist: AI customer support agent for online shops** | Personal project, solo builder
> *Next.js, FastAPI, PostgreSQL, MongoDB, Gemini Embedding, Groq, GitHub Actions*
> - Built an embeddable support agent that answers policy questions with sources, looks up a customer's order and drafts return requests, using simulated shop data.
> - Raised correct answers from [x] to [x] on my own test set of Vietnamese questions by testing one retrieval change at a time; [change] helped most.
> - Protected customer data by checking order access in code instead of in the prompt; passed [x] of [x] attack tests.
> - Added a release gate that tests every prompt or model change and blocks publishing when answers get worse.

Trong mục Skills, nhóm AI hiện chỉ có Claude Code và Codex. Nên thêm: RAG, tool calling, LLM evaluation, embeddings, prompt injection defense.

### Vấn đề đã gặp và cách giải quyết

| Vấn đề | Cách giải quyết | Kể được chưa |
| :--- | :--- | :--- |
| Agent không thấy hai cột của một bảng BIRD. Quy tắc ẩn cột `salt` khớp nhầm `hasalternativedecklimit` | Sửa regex thành `salt(?!ern)`. Bài học: lớp bảo vệ quá rộng cũng làm agent sai mà không báo lỗi | Rồi |
| Embedding chạy local cần PyTorch, nặng cho hosting ít RAM | Chuyển sang Gemini API, có đường xử lý lại kho cũ. Đánh đổi: phụ thuộc quota và gửi nội dung ra ngoài | Rồi |
| Hết quota LLM giữa một lần chấm dài | Lưu sau từng câu, tạm dừng, hẹn giờ chạy tiếp; tách lỗi hạ tầng khỏi lỗi model | Rồi |
| Khách vô danh có thể dụ chatbot đọc database | Widget công khai bỏ toàn bộ tool dữ liệu trước khi gọi LLM | Rồi |
| "Hôm qua", "tuần trước" tìm sai tài liệu | Tự thêm ngày cụ thể vào câu tìm kiếm (`rag/clock.py`) | Rồi |
| Khách viết không dấu, viết tắt, hỏi cụt | Viết lại câu hỏi trước khi tìm | Sau Giai đoạn 3 |
| Khách cần xem đơn của mình mà không lộ đơn người khác | Tool hẹp, kiểm tra quyền bằng code | Sau Giai đoạn 4 |
| Sửa prompt tốt câu này, hỏng câu khác | Phiên bản và cổng chất lượng | Sau Giai đoạn 5 |

Lưu ý: kết quả 15/15 trong `samples/agent-demo/README.md` đo bằng `bge-base-en`, model hệ thống không còn dùng. Phải đo lại với Gemini trước khi trích dẫn.

## Nguồn

- [ABA: phán quyết Moffatt v. Air Canada](https://www.americanbar.org/groups/business_law/resources/business-law-today/2024-february/bc-tribunal-confirms-companies-remain-liable-information-provided-ai-chatbot/). Đây là toà xử vụ kiện nhỏ, không tạo án lệ bắt buộc.
- [Copilot Studio: Agent evaluation](https://learn.microsoft.com/microsoft-copilot-studio/analytics-agent-evaluation-results)

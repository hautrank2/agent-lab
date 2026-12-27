# So sánh với IT Support Agentic RAG Chatbot

Ghi chú ngày 26/12/2026: đối chiếu Agent Lab với một dự án RAG được chia sẻ trên LinkedIn, để chọn ra thứ đáng làm theo.

- Repo tham khảo: [shrinivask007/IT-Support-Agentic-RAG-ChatBot](https://github.com/shrinivask007/IT-Support-Agentic-RAG-ChatBot)
- Đã đọc bên họ: `backend/graph.py`, `backend/guardrails.py`, `backend/config.py`. Chưa đọc các file còn lại (API, Pinecone, Tavily, giao diện) và chưa chạy thử.

## Kết luận

| Việc | Quyết định | Lý do |
| :--- | :--- | :--- |
| LLM fallback | **Làm trước** | Hết quota là câu trả lời lỗi, khách dùng widget không tự đổi provider được |
| Che PII | **Làm, nhưng sửa cách làm** | Câu hỏi và prompt đang lưu nguyên văn; che quá tay sẽ hỏng tool tra đơn |
| Kiểm tra số trích nguồn `[n]` | **Nên làm, việc nhỏ** | Cả hai dự án đều chưa có |
| Web search, response cache, LangGraph | Chưa cần | Xem [Chưa cần](#chưa-cần) |

Các việc này nên làm xen vào, không thay cho Giai đoạn 2–3 (bộ câu hỏi và số đo trước/sau) trong [kế hoạch Shop Assist](../shop-assist/README.md).

## Đối chiếu tính năng

| Tính năng | Dự án của họ | Agent Lab |
| :--- | :--- | :--- |
| Tìm tài liệu | Pinecone, top 4 | Cosine trên MongoDB, có `top_k` và `min_score` theo từng agent |
| Web search | Tavily, bật/tắt bằng cờ trong request | Không có |
| Che PII | Regex, che trước khi tìm kiếm và gọi LLM | Không có |
| LLM fallback | Gemini → Groq → OpenRouter qua LiteLLM | Có đủ provider nhưng phải tự đổi |
| Response cache | Trong RAM, khớp chính xác, hết hạn sau 1 giờ | Không có (chỉ cache vector của kho) |
| Trích nguồn | `[n]` kèm điểm | `[n]` có link tới đoạn nguồn, kèm điểm cosine |
| Hội thoại nhiều lượt | Có lưu nhưng không đưa vào prompt | Đưa `history_turns` cặp gần nhất vào prompt |
| Tool dữ liệu | Không thấy trong phần đã đọc | SQL, MongoDB, dataset Hugging Face, Drive, catalog sản phẩm |
| Đánh giá chất lượng | Không thấy test hay eval | Scoring với BIRD và ShoppingBench |

## Đáng làm

### 1. LLM fallback

**Hiện trạng.** SDK chỉ thử lại một lần (`max_retries` trong `schemas/dto.py`). Vẫn lỗi thì `stream_turn` phát event `error`, với rate limit thì kèm lời khuyên đổi provider.

**Cách làm đề xuất.** Không cần LiteLLM. Đặt vòng thử provider dự phòng trong `stream_turn` (`service/rag/chat.py`), không đặt trong `llm.stream_chat`: Scoring gọi thẳng `stream_chat`, nên điểm của một lần chấm sẽ không bị lẫn nhiều model.

Quy tắc:

- Chỉ chuyển khi **chưa phát chữ nào và chưa gọi tool nào**. Nếu không, khách thấy câu trả lời bị ghép hoặc tool chạy hai lần.
- Chuyển khi gặp rate limit, lỗi kết nối, lỗi 5xx hoặc model không còn tồn tại. Không chuyển khi sai API key hay request sai: đó là lỗi cấu hình cần sửa.
- Danh sách dự phòng do người tạo agent chọn. Agent dùng Ollama **không được tự chuyển lên cloud**, vì dữ liệu sẽ rời khỏi máy.
- Người dùng chủ động chọn model cho một lượt để so sánh thì không chuyển.
- Lưu và hiển thị model **đã thật sự trả lời**. Event `context` và `meta` hiện ghi model ban đầu, nên cần cập nhật lại sau khi chuyển.

Trang khách (`service/guest.py`) cũng gọi thẳng `stream_chat`, muốn có fallback thì phải thêm riêng.

**Xong khi:** giả lập provider đầu trả 429 thì vẫn có câu trả lời, `meta` ghi đúng model dự phòng; lỗi xảy ra sau khi đã phát chữ thì không chuyển.

### 2. Che PII

**Hiện trạng.** Collection `messages` lưu nguyên văn câu hỏi, và `meta.prompt` lưu toàn bộ prompt. Dữ liệu chỉ mất khi xoá hội thoại hoặc agent, chưa có cơ chế tự hết hạn.

**Không chép nguyên cách của họ.** Shop Assist dự định có tool `lookup_order(order_code, phone)`. Che số điện thoại trước khi gọi LLM thì tool này không chạy được.

| Loại dữ liệu | Trước khi gọi LLM | Khi lưu |
| :--- | :--- | :--- |
| Số thẻ, số giấy tờ | Che | Che |
| Số điện thoại, email | Giữ, vì tool cần dùng | Che |

- Khi lưu phải che cả `content`, `meta.prompt` và tham số tool trong `meta.tool_calls`, không chỉ câu hỏi.
- Che số điện thoại khi lưu thì lượt sau không còn số đó trong lịch sử. Khách hỏi tiếp về đơn có thể phải nhập lại, cần quyết định khi làm Giai đoạn 4.
- Mẫu của họ có giấy tờ Ấn Độ và Mỹ (Aadhaar, PAN, SSN). Bên mình cần mẫu cho CCCD và số điện thoại Việt Nam.
- Regex dễ nhầm mã đơn hoặc mã sản phẩm với số điện thoại, nên cần test cả hai chiều: che đúng thứ cần che và không che nhầm.

### 3. Kiểm tra số trích nguồn

Bước "Citation Verification" của họ chỉ đếm số nguồn, không kiểm tra câu trả lời. Bên mình, `answer-text` biến mọi `[n]` thành link, kể cả khi nguồn số `n` không tồn tại.

Việc nhỏ có thể làm ngay: so `n` với số đoạn đã tìm được, số không hợp lệ thì không tạo link. Bước này chỉ bắt được trích nguồn không tồn tại, **không** chứng minh đoạn nguồn thật sự ủng hộ câu trả lời.

## Chưa cần

- **Web search.** Cờ đang bật thì câu nào họ cũng tìm web, dù tài liệu nội bộ đã đủ. Với chính sách của shop, nguồn web dễ gây trả lời sai. Nếu sau này cần thì nên làm thành tool để LLM gọi khi thiếu thông tin.
- **Response cache.** Kiểu khớp chính xác chỉ trúng khi prompt giống hệt. Prompt của mình có ngày, lịch sử và dữ liệu đơn hàng nên hiếm khi trúng, lại phải tránh trả nhầm dữ liệu giữa các khách.
- **LangGraph.** Luồng của họ gần như thẳng một đường: che PII → tìm tài liệu → tìm web nếu bật → trả lời. Vòng gọi tool hiện có đã linh hoạt hơn. Xem lại khi cần luồng dài phải dừng chờ người duyệt rồi chạy tiếp.

## Bài học về cách giới thiệu dự án

Bài đăng của họ gọn và dễ hiểu, nhưng chỉ liệt kê tính năng, và vài chỗ nói mạnh hơn code (ví dụ "Citation Verification"). Agent Lab nên nổi bật bằng **số đo trước và sau** cùng những gì đã kiểm chứng được.

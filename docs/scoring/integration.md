# Kế hoạch: tích hợp Scoring với Studio

> **Từ 2026-12-29, trang Scoring quay về bản đơn giản:** chỉ ShoppingBench, catalog trên Neon lấy từ `SHOP_PG_READER_URI` trong `.env`, và so sánh nhiều agent. Dataset mới thêm bằng code: viết module như `shopping.py` rồi khai báo ở `DATASETS` với `listed=True`. Phần dưới đây tạm gác; code cũ còn trong repo nhưng không hiện trên giao diện. Cách quay demo: [demo.md](demo.md).

> Trạng thái: bước 1, 2 và 3 **đã xong** (label, effort, chụp cấu hình, testcase trên nguồn của Studio). Bước 4 đã có tool truy vấn tự tạo, chưa bỏ được code riêng của ShoppingBench và BIRD. Bước 5 **tạm dừng**, bước 6 để sau. Phần đang chạy mô tả ở [design.md](design.md).

Mục tiêu: chấm được **agent của Studio** trên **dữ liệu của Studio**, và sửa được testcase, cách chấm, tool ngay trên giao diện thay vì viết file Python trong repo.

## 1. Những điều đã chốt

- **Nguồn dữ liệu:** khi tạo run, chọn một **knowledge base, data source hoặc drive** đang có. Không có khái niệm "dataset" riêng.
- **Agent:** chọn agent có sẵn, lọc theo label. Không tạo agent từ trang chấm.
- **Mọi thứ lưu trong MongoDB**, kể cả code của tool. Về sau không còn `shopping.py`, `bird.py`, `shopping_tools.py`; repo chỉ giữ phần chạy chung.
- **Giao diện kéo thả kiểu Langflow:** để sau.

## 2. Dữ liệu lưu ở đâu

| Collection | Trạng thái | Giữ gì |
| :--- | :--- | :--- |
| `agent_labels` | Đã có | Label của từng người |
| `testcases` | Đã có | Câu hỏi, đáp án, thuộc nguồn nào |
| `evaluations` | Đã có | Cách chấm một nguồn: so bảng, LLM giám khảo, hoặc luật mua sắm. Code tự viết: chưa có |
| `data_sources.tools` | Đã có | Tool tự tạo, nằm ngay trong data source. Không giữ lịch sử phiên bản; mỗi run chụp lại bản nó dùng |
| `scoring_runs`, `scoring_results` | Đã có | Lần chạy và kết quả từng câu |

- **ShoppingBench** gắn vào data source trỏ tới catalog. Luật chấm và tool vẫn nằm trong `shopping.py`, `shopping_tools.py` cho tới bước 4 và 5.
- **BIRD** là 11 data source, nên cần cách gộp nhiều nguồn vào một run. Chưa chốt cách làm, nên BIRD vẫn là bộ dựng sẵn.
- **Sửa testcase đã chấm:** tạo bản mới và ẩn bản cũ, để điểm cũ vẫn đúng với câu hỏi cũ.
- **Quyền:** testcase thuộc người tạo, vì chứa đáp án và trỏ tới dữ liệu riêng.

## 3. Label và effort (đã xong)

- **Id đọc được:** "Used to score" thành `used_to_score`, bỏ dấu tiếng Việt. Id sinh lúc tạo rồi giữ nguyên, nên đổi tên không phải sửa agent.
- Id là duy nhất **trong từng người dùng**. Nhân bản agent của người khác thì không mang theo label.
- Lọc nhiều label thì lấy agent có **đủ** các label đó, ở `/agents` và `/scoring/new`.
- Xoá label thì gỡ khỏi mọi agent; agent giữ nguyên.
- **Effort** của agent: `default`, `low`, `medium`, `high`. `default` giữ đúng cách gọi cũ (Claude `medium`, provider khác không gửi gì).
- Đổi sang model khác, ở Q&A hoặc khi chấm, thì effort của agent **không được dùng**, vì model đó có thể không hỗ trợ.

## 4. Chụp cấu hình cho mỗi run (đã xong)

- Run lưu `agent_config` lúc tạo: system prompt, temperature, effort. Worker chạy theo bản này, nên sửa hoặc xoá agent không ảnh hưởng run cũ, kể cả khi chạy tiếp.
- Trang run và báo cáo Excel / Markdown đều hiện cấu hình đã lưu.
- Run có trước tính năng này không có bản chụp; trang run ghi rõ là không biết prompt.
- Run trên nguồn của Studio còn lưu `top_k`, `min_score`, nguồn, cách chấm và giám khảo. Cách chạy: [design.md, mục 5](design.md#5-chấm-trên-nguồn-của-studio).

## 5. Tool viết trên giao diện

Hai loại. Tool truy vấn **đã xong**, khối Python tạm dừng:

| Loại | Gồm | Chạy ở đâu |
| :--- | :--- | :--- |
| Tool truy vấn | Tên, mô tả, tham số, câu truy vấn mẫu; cho cả bốn loại data source | Database, chỉ đọc |
| Khối Python | Code Python | Trong server, qua [Monty](https://github.com/pydantic/monty): không `.env`, không mạng, chỉ gọi được hàm `query()` |

Tool truy vấn làm trước vì đủ cho phần lớn nhu cầu và an toàn hơn. Tab **Tools** và **Test cases** trên trang data source đang ẩn (component và API vẫn còn); cách viết câu mẫu: [api.md](../../agent-lab-server/docs/api.md#tool-tự-tạo). Code Python lưu trong database không được chạy thẳng trong tiến trình server, vì khi đó nó đọc được API key và MongoDB.

Không dùng Docker cho khối Python: server phải tự mở container, nhiều nơi host không cho (vd Cloud Run). Monty chỉ cần cài bằng `pip` nhưng chưa thử, và không có numpy, pandas. Trong lúc tạm dừng, tool cần Python thì viết trong repo.

## 6. Thứ tự làm

| Bước | Nội dung | Xong khi |
| :--- | :--- | :--- |
| 1 | Label và effort | **Đã xong** |
| 2 | Chụp cấu hình cho run | **Đã xong** |
| 3 | `testcases`, `evaluations`; tạo run từ knowledge base, data source, drive | **Đã xong**, mới thử với LLM và database giả |
| 4 | Tool truy vấn tự tạo | **Đã có tool**. Còn lại: ShoppingBench và BIRD cho cùng kết quả trước và sau khi bỏ code riêng |
| 5 | Khối Python chạy bằng Monty | **Tạm dừng**, làm khi cần sửa code Python ngay trên web. Xong khi code không đọc được `.env`, không ra được mạng, bị dừng khi quá giờ |
| 6 | Kéo thả | Để sau |

Bước 4 có thể cần khối Python của bước 5 cho phần tìm kiếm bằng vector và luật chấm của ShoppingBench. Nếu vậy, file riêng chỉ bỏ được sau bước 5.

## 7. Rủi ro

- **Giám khảo LLM chấm sai.** Đo độ khớp với khoảng 30 câu chấm tay trước khi tin điểm; luôn hiện lý do.
- **Tốn hạn mức hơn.** Mỗi câu dùng giám khảo thêm ít nhất một lần gọi LLM.
- **Dữ liệu thay đổi.** Câu trả lời nhập tay có thể cũ, phải tự cập nhật.
- **Giới hạn dòng.** Data source trả tối đa 500 dòng mỗi truy vấn. Bộ chấm chạy SQL riêng, đọc tới 1.000.000 dòng rồi báo lỗi, không so hai bảng đã bị cắt.

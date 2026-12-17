# Gemini Embedding + Groq LLM

Server tạo vector qua Gemini REST, không tải trọng số model hay import PyTorch.
Groq tiếp tục sinh câu trả lời qua Chat Completions streaming, bao gồm tool calls.

## Cấu hình

Copy `.env.example` sang `.env` nếu chưa có; nếu đã có `.env`, bổ sung các biến còn thiếu:

```dotenv
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=ai4us_agent
GEMINI_API_KEY=<your-gemini-api-key>
GROQ_API_KEY=<your-groq-api-key>
GROQ_MODEL=openai/gpt-oss-120b
AGENT_VECTOR_SEARCH=local
AGENT_STORAGE_BACKEND=local
AGENT_STORAGE_DIR=/data/storage/agent
```

Tạo key ở [Google AI Studio](https://aistudio.google.com/apikey) và
[GroqCloud](https://console.groq.com/keys). Key chỉ nằm trên server. Thiếu Gemini key,
endpoint embedding trả 503; lỗi gọi Gemini trả 502, thông báo không chứa key/văn bản.
Ingestion thất bại sẽ lưu trạng thái error để người dùng có thể reindex sau.

Model embedding được cố định thành `gemini-embedding-001`, **768 chiều**, để không
vô tình thay đổi không gian vector của dữ liệu đã lưu. Tài liệu dùng
`RETRIEVAL_DOCUMENT`, câu hỏi dùng `RETRIEVAL_QUERY`; mọi vector được L2-normalize.
Mỗi request tối đa 8 đoạn; có timeout và retry hữu hạn cho 429, lỗi mạng, 5xx.

Free tier vẫn có quota. Khi hết quota, chờ rồi reindex tài liệu bị lỗi; không tự
fallback sang model khác vì vector sẽ không tương thích. Nội dung tài liệu/câu hỏi
được gửi tới Google; điều kiện sử dụng dữ liệu tùy gói API.
Nguồn: [Gemini embedding](https://ai.google.dev/gemini-api/docs/embeddings),
[Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing).

## Dữ liệu cũ

Không tự động sửa database hay gọi embedding trên tài liệu cũ khi khởi động.
Các enum BGE/MiniLM được giữ để đọc lịch sử và xem dữ liệu, nhưng không còn tạo
vector mới bằng các model đó. Tìm kiếm trên kho cũ trả lỗi yêu cầu chuyển model.

Trong UI: Edit knowledge base → chọn `gemini-embedding-001` → Save. Hoặc:

```http
PATCH /api/knowledge-bases/<kb-id>
Content-Type: application/json

{"embedding_model":"gemini-embedding-001"}
```

Server xóa chunk/vector cũ và xếp hàng xử lý lại toàn bộ file gốc của kho.
Backup trước khi chuyển và xác nhận file gốc còn trên volume/R2. Với agent đã lưu
provider Ollama/custom, sửa provider thành Groq và bỏ trống model để dùng `GROQ_MODEL`;
agent mới mặc định Groq. Các provider LLM khác vẫn được giữ để đọc và dùng cấu hình cũ.

## RAM và hosting

Rebuild Docker bằng `docker compose up -d --build`. Image mới không cài
`torch` hoặc `sentence-transformers`; không còn volume cache model. Volume data
vẫn cần nếu dùng storage local. Giữ một replica, một worker cho ingestion hiện tại.

Trong venv cũ, các package model đã cài vẫn còn trên đĩa, nhưng server không import
chúng nữa. Tạo venv mới từ `requirements.txt` nếu muốn môi trường sạch; không cần
gỡ package để chạy code mới.

Chế độ `local` vẫn giữ vector tìm kiếm trong RAM; chuyển `AGENT_VECTOR_SEARCH=atlas`
và chạy `scripts/create_atlas_vector_indexes.py` để đưa tìm kiếm sang Atlas khi cần.
Script tạo index `chunks_gemini_embedding_001`, field `vectors.gemini_embedding_001`,
768 chiều, cosine. Chờ Atlas build xong index trước khi truy vấn.

Không thể kết luận vừa gói 512 MB chỉ từ việc bỏ PyTorch: cần đo thêm upload PDF/XLSX,
số chunk và các request đồng thời. Hosting có chế độ ngủ vẫn có thể ngắt ingestion;
file phải nằm trên storage bền vững. API chưa có đăng nhập, cần bảo vệ trước khi public.

## Lab và kiểm tra

`POST /api/embed` mặc định Gemini. `tokens=[]`, `n_tokens=null` vì không tải tokenizer
local và API này không trả token pieces/count. `GET /api/config` chỉ quảng bá Gemini;
`loaded=false` vì không có model trong RAM.

```powershell
.venv/Scripts/python.exe scripts/test_cloud_embedding.py
.venv/Scripts/python.exe scripts/test_ingestion_progress.py
.venv/Scripts/python.exe scripts/test_ag_ui.py
```

Các test dùng mock HTTP/MongoDB và không tiêu quota. Cần smoke test bằng key thật sau
khi cấu hình: upload TXT → ready → hỏi đáp có nguồn → kiểm tra stream và restart.

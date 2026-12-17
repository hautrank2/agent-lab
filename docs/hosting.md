# Phương án hosting Agent Lab

> Cập nhật sau đánh giá: code đã chuyển sang Gemini Embedding + Groq LLM và bỏ
> PyTorch/model cache. Các ước lượng RAM cho embedding local bên dưới thuộc phiên
> bản cũ. Xem [hướng dẫn hiện tại](../agent-lab-server/docs/cloud-embedding.md).

Đánh giá ngày 17/12/2026. Workspace hiện chứa một Git repository với hai ứng dụng: `agent-lab-client` và `agent-lab-server`.

## Kết luận

Đề xuất: **Vercel cho client + VPS Linux cho API + MongoDB Atlas**. File gốc có thể giữ trên Docker volume có backup hoặc chuyển sang Cloudflare R2, backend đã hỗ trợ cả hai. Dùng LLM API bên ngoài để VPS chỉ chạy embedding CPU.

Nếu ưu tiên ít quản trị máy chủ, thay VPS bằng Railway Docker service trả phí, chạy liên tục. Không nên chọn cấu hình free 512 MB cho backend này khi chưa đo bộ nhớ thực tế.

## Những gì đã kiểm tra

| Thành phần | Hiện trạng | Hệ quả khi deploy |
| --- | --- | --- |
| Client | Next.js 16.3.1, React 19, pnpm | Dùng Next.js hosting; có route động, chưa cấu hình static export |
| URL API | `src/data/api.ts` dùng `NEXT_PUBLIC_API_URL` | Phải đặt URL HTTPS thật trước khi build; đổi URL phải build lại |
| API | FastAPI, Python 3.13; có Dockerfile CPU | Deploy container với cổng 8100; không dùng `run.py` có reload cho production |
| Embedding | PyTorch + sentence-transformers; model tải lười, giữ trong RAM | Cần CPU, RAM và cache model; lần dùng đầu có thể chậm |
| Ingestion | ThreadPoolExecutor trong API; phục hồi job ở lần kết nối DB đầu | Bắt đầu bằng một replica, một Uvicorn worker; cần thiết kế lại điều phối trước khi scale ngang |
| Retrieval | Mặc định tải vector vào RAM | RAM tăng theo dữ liệu; có thể chuyển Atlas Vector Search sau khi tạo index |
| Upload | Mặc định local; có backend R2 | Phải dùng volume bền vững hoặc R2; không để dữ liệu trên filesystem tạm |
| API streaming | SSE/AG-UI bằng POST, có header chống buffering | Reverse proxy phải chuyển tiếp stream, không buffer và có timeout phù hợp |
| Truy cập | Chưa có đăng nhập; CORS `*` | Cần bảo vệ cả API và UI; chỉ bảo vệ UI không chặn gọi API trực tiếp |

Đã chạy thành công: `pnpm build`, backend `scripts/test_ag_ui.py`, client `pnpm test:ag-ui`, và `pip check` trong virtualenv hiện có. Các test AG-UI dùng mock, không xác nhận LLM, MongoDB Atlas hoặc model embedding thật hoạt động trên cloud. Docker daemon máy hiện tại không chạy, nên chưa build/kiểm tra image Linux hoặc đo RAM thực tế. Chưa triển khai lên cloud.

## Lựa chọn và chi phí

Giá tham khảo tại ngày đánh giá, USD/tháng; chưa bao gồm thuế, tên miền, backup, LLM và phần vượt hạn mức.

| Phương án | Chi phí tham khảo | Đánh đổi |
| --- | --- | --- |
| Vercel + VPS + Atlas | VPS DigitalOcean Basic Regular 2 vCPU / 4 GiB / 80 GiB: $24; phí frontend/DB tùy gói | Chi phí compute dễ dự trù; tự quản trị TLS, cập nhật và backup |
| Vercel + Railway + Atlas | Railway Hobby tối thiểu $5, đã gồm $5 usage; tài nguyên vượt mức tính thêm | Deploy thuận tiện; $5 không phải giá trọn gói cho backend này |

Vercel có Hobby $0 và Pro từ $20/tháng; chọn gói theo điều kiện sử dụng của nhà cung cấp. 4 GB RAM là cấu hình khởi đầu đề xuất để thử tải, chưa phải kết quả benchmark. Bắt đầu bằng MiniLM và một worker; đo bộ nhớ cả lúc upload, embedding và truy vấn trước khi giảm cấu hình. Không tính Ollama/Gemma chạy cùng vào cấu hình này.

Nguồn: [Vercel pricing](https://vercel.com/pricing), [DigitalOcean Droplets](https://www.digitalocean.com/pricing/droplets), [Railway pricing](https://railway.com/pricing), [Atlas Free limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/).

## Triển khai client trên Vercel

1. Import Git repository, chọn Root Directory `agent-lab-client`, framework Next.js.
2. Install: `pnpm install --frozen-lockfile`; Build: `pnpm build`; giữ output Next.js mặc định.
3. Đặt `NEXT_PUBLIC_API_URL=https://api.example.com` cho môi trường cần deploy, không thêm `/api` cuối URL vì code tự nối.
4. Deploy sau khi API HTTPS sẵn sàng. Không đưa API key LLM vào biến `NEXT_PUBLIC_*`.

Vercel hỗ trợ chọn thư mục ứng dụng trong monorepo: [hướng dẫn](https://vercel.com/docs/monorepos).

## Triển khai backend trên VPS

1. Tạo VPS Linux, cài Docker Engine và Compose plugin. Dùng cùng khu vực với Atlas nếu có thể.
2. Checkout repository. Tại `agent-lab-server`, tạo `.env` từ `.env.example`, lưu credentials trực tiếp trên host.
3. Đặt `MONGODB_URI` thật và ít nhất một API key LLM. Không dùng `mongomock://` để giữ dữ liệu lâu dài. Cấu hình tài khoản DB riêng và IP access list cho máy chủ.
4. Compose hiện có đã mount volume `models` và `data`. Giữ chúng qua các lần redeploy; không chạy `docker compose down -v` nếu cần giữ dữ liệu.
5. Đổi port binding của API thành `127.0.0.1:8100:8100` khi reverse proxy nằm trên host, rồi chạy `docker compose up -d --build`. Nếu proxy chạy container, dùng mạng Docker và không publish API ra Internet.
6. Đặt reverse proxy HTTPS trước API, tắt response buffering cho SSE và đặt read timeout đủ cho lượt chat. Có thể dùng Nginx với `proxy_buffering off` và `proxy_read_timeout 600s`.
7. Bổ sung authentication cho API/UI và giới hạn CORS theo domain frontend. CORS không thay thế authentication. Giữ Drive/Data Sources tắt cho tới khi có kiểm soát truy cập phù hợp.
8. Backup dữ liệu MongoDB và file gốc; cache model có thể tải lại. Nếu chuyển file sẵn có sang R2, dùng `scripts/migrate_storage.py` theo hướng dẫn của script.

## Nếu chọn Railway

- Root Directory: `agent-lab-server`; build bằng Dockerfile hiện có.
- Cấu hình public service target port **8100** khớp CMD Docker; healthcheck `/health`.
- Một replica, một Uvicorn worker; tắt chế độ ngủ khi cần xử lý nền liên tục.
- Mount một volume tại `/data`; đặt `HF_HOME=/data/models/huggingface` và `AGENT_STORAGE_DIR=/data/storage/agent`. Nếu dùng R2, file gốc nằm trong bucket nhưng vẫn nên giữ cache model trên volume.
- Nhập các biến MongoDB/LLM/storage trong dashboard. Thiết lập domain HTTPS, authentication và CORS tương tự VPS.
- Theo dõi usage thực tế và đặt cảnh báo ngân sách.

## Xác nhận sau deploy

`/health` hiện chỉ xác nhận tiến trình sống, không kiểm tra MongoDB hoặc model. Cần kiểm tra riêng: trạng thái DB trên UI, upload một file nhỏ, chờ trạng thái ready, hỏi đáp có trích nguồn và nhận token streaming. Restart API rồi xác nhận file gốc/hội thoại còn nguyên, model cache được giữ, và tài liệu đang xử lý có thể phục hồi. Kiểm tra truy cập không đăng nhập bị chặn ở cả API và UI.

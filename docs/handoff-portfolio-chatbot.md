# Handoff — Chatbot cho portfolio (agent-lab làm "nhà cung cấp")

Cập nhật: 18/12/2026. Tài liệu để agent khác làm tiếp.

## Mục tiêu

Portfolio (`D:\me\my-web\portfolio`, Next.js 16) cần một chatbot để khách hỏi đáp về chủ
portfolio. agent-lab (`D:\me\agent-lab`: FastAPI server + Next.js console) đóng vai trò
**nhà cung cấp**: lưu dữ liệu, chạy RAG, phục vụ widget. Portfolio chỉ nhúng một thẻ script.

Quyết định đã chốt với người dùng:

1. **Tích hợp bằng widget script.** agent-lab phục vụ `widget.js`; portfolio chèn
   `<script src=".../embed/widget.js" data-key="pk_…">`. Không làm UI chat riêng ở portfolio.
2. **Có lưu hội thoại của khách** vào MongoDB của agent-lab, để chủ xem lại trong console.
3. **Thông tin gốc nằm ở portfolio** (`src/data/cv.json`, `projects.ts`, `site.ts`, blog).
   agent-lab kéo về qua URL, không ai upload bản sao bằng tay.

## Luồng dữ liệu

```
Sửa cv.json / projects.ts (portfolio) → git push → Vercel build
  → /ai/profile.md (route tĩnh, sinh lại mỗi lần build)
  → agent-lab: tài liệu URL trong knowledge base → bấm Sync (sau này: webhook tự gọi)
      → nội dung đổi: ghi đè file gốc, xử lý lại (chunk + embedding Gemini) | không đổi: bỏ qua
  → agent (system prompt + kho đó) → embed widget trên portfolio trả lời khách
```

## Đã làm (chưa commit ở cả hai repo)

### 1. agent-lab — Tài liệu từ URL trong knowledge base

Tài liệu có thêm nguồn `url` bên cạnh `upload`. Pipeline xử lý (tách chữ → chunk → embedding) giữ nguyên.

**Server (`agent-lab-server/`)**

| File | Thay đổi |
|---|---|
| `src/service/url_documents.py` (mới) | `fetch()` tải URL, chặn SSRF (chỉ `https` tới IP công khai, kiểm tra lại sau mỗi redirect, tối đa 20MB, timeout 20 giây; đoán đuôi file theo Content-Type, từ chối HTML). `add_url_document()`, `sync_document()` |
| `src/service/kb.py` | Tách `insert_document()` (dùng chung cho upload và URL). Đổi `_get_kb` / `_get_document` / `_document_model` thành public: `get_kb_record`, `get_document_record`, `document_model`. Model trả thêm field nguồn |
| `src/schemas/document.py`, `src/schemas/__init__.py` | `AgentDocumentSourceType`, field `source`, `source_url`, `last_synced_at`, `last_sync_error` trên `AgentDocumentModel`; `AgentUrlDocumentCreateModel`, `AgentUrlSyncResultModel` |
| `src/api/agent.py` | `POST /api/knowledge-bases/{kb_id}/documents/url` `{url, filename?}` → 202 `Document`; `POST /api/documents/{id}/sync` → `{document, changed}` |
| `docs/api.md` | Mục "Tài liệu từ URL", bảng endpoint, biến môi trường |
| `.env.example` | `AGENT_URL_DOCS_ALLOW_PRIVATE=1` (chỉ máy dev: cho phép `http` và localhost/LAN) |

Hành vi khi Sync:
- Giữ nguyên document id.
- **Nội dung đổi** (so bằng sha256): ghi đè file gốc ở cùng storage key, xoá chunk cũ, gọi `reindex_document`.
- **Không đổi:** chỉ cập nhật `last_synced_at`.
- **Tải lỗi:** ghi `last_sync_error` và trả 400. Chunk cũ được giữ nguyên.
- **Bị chặn (400):** sync tài liệu upload, tài liệu đang `queued` / `processing`, hoặc nội dung mới trùng một tài liệu khác trong kho.

**Client (`agent-lab-client/`)**

| File | Thay đổi |
|---|---|
| `src/types/agent.ts` | Field nguồn trên `AgentDocumentModel`, các type URL / sync |
| `src/lib/agent-api.ts` | `documentAddUrlApi`, `documentSyncApi` |
| `src/app/knowledge/[kbId]/_components/kb-detail/{hook.ts,index.tsx,type.ts}` | Form "Add from URL" dưới dropzone (chỉ chủ kho thấy). Dòng tài liệu URL có icon link, link nguồn, thời điểm sync, lỗi sync và nút Sync (`CloudDownload`) |

### 2. portfolio — Route `/ai/profile.md`

| File | Thay đổi |
|---|---|
| `src/utils/agent-profile.ts` (mới) | `buildAgentProfile()` ghép markdown từ `cvData`, `projectData`, `profileData` và blog (`getTracks`, `getPosts`). Mỗi chủ đề một mục `##` để chunk giữ được tiêu đề. **Cố ý bỏ số điện thoại và ngày sinh** |
| `src/app/ai/profile.md/route.ts` (mới) | `force-static`, `text/markdown`, `X-Robots-Tag: noindex` (cùng kiểu với `/cv/pdf`) |

Kích thước khoảng 8.900 ký tự, tương đương khoảng 11–12 chunk với cấu hình mặc định (800 ký tự).

### Đã kiểm tra

- **Server:**
  - `compileall` và `import main` OK.
  - Chạy thử bằng TestClient + mongomock (tắt `pipeline.enqueue`) với một HTTP server local; tất cả đúng:
    - thêm URL trả 202;
    - sync khi không đổi trả `changed=false`;
    - sync khi đổi trả `changed=true` và tài liệu về `queued`;
    - URL 404 trả 400 và ghi `last_sync_error`;
    - `https://localhost` bị chặn;
    - `text/html` bị từ chối.
- **Client:** `tsc --noEmit` và `pnpm lint` sạch.
- **Portfolio:**
  - `tsc` sạch và `pnpm build` pass; `/ai/profile.md` được build thành trang tĩnh.
  - `pnpm lint` báo 6 lỗi, đều ở `scripts/prepare-room-assets.cjs`, có từ trước.
  - `url_documents.fetch()` tải `http://localhost:8080/ai/profile.md` và tách chữ được.

### Chưa kiểm tra

- Giao diện console mới **chưa mở trên trình duyệt**. Dev server của người dùng (port 8183) trỏ vào server thật dùng Atlas + R2, và Next.js không cho chạy dev server thứ hai trong cùng thư mục.
- Chưa chạy embedding thật cho tài liệu URL. Ngoài phần tải file, pipeline giống hệt upload.
- Python trên máy Windows này báo `CERTIFICATE_VERIFY_FAILED` khi tải `https://example.com`. Có thể máy thiếu chứng chỉ gốc. Trong Docker Linux không gặp lỗi này.

## Việc còn lại

### A. Embed widget (kiến trúc đã được người dùng duyệt, chưa viết code)

**Collection mới `embeds`:**
```
embeds { agent_id, owner_id, name, key: "pk_…", allowed_origins[], enabled,
         rate_limit_per_min (đề xuất 10/phút/IP), greeting, title, created_at, updated_at }
conversations (+) { embed_id, visitor_id, source: "embed" }
```

**Endpoint:**

| Loại | Path | Việc |
|---|---|---|
| Cần token | `GET/POST /api/agents/{id}/embeds` | Liệt kê / tạo key (chỉ chủ agent) |
| Cần token | `PATCH/DELETE /api/embeds/{embed_id}` | Sửa domain, bật/tắt, giới hạn; xoá |
| Public | `GET /api/public/embeds/{key}/config` | Tên, màu, lời chào, `suggestions` của agent |
| Public | `POST /api/public/embeds/{key}/messages` | `{visitor_id, conversation_id?, content}` → SSE |
| Public | `GET /api/public/embeds/{key}/conversations/{id}?visitor_id=` | Tải lại lịch sử |
| Tĩnh | `GET /embed/widget.js` | Script widget |

**Ghi chú triển khai:**
- **Router public:** `api/__init__.py` hiện gắn `require_session` cho cả `agent.router`, nên router public phải là router riêng, include **không** kèm dependency này. Nên đặt router ở `api/embed.py` và nghiệp vụ ở `service/embeds.py`, đúng rule một domain một router.
- **Kiểm tra mỗi request public:**
  - key tồn tại và `enabled`;
  - header `Origin` nằm trong `allowed_origins`;
  - giới hạn request theo IP và theo key, lưu trong RAM (chỉ đúng khi chạy 1 worker — cấu hình deploy hiện tại);
  - câu hỏi tối đa khoảng 1000 ký tự;
  - hội thoại phải khớp cả `embed_id` lẫn `visitor_id`.
- **Dùng lại lõi chat:**
  - `service/rag/chat.py::message_events` tìm hội thoại theo `agent_auth.current_user_id()`. Ở route public, gọi `agent_auth.bind_user(<owner_id của agent>)` rồi gọi `message_events`. Hội thoại của khách tạo với `owner_id` là chủ agent, nên hiện luôn trong trang Q&A của chủ.
  - Hàm `create_conversation` hiện có đòi người gọi chính là chủ agent, nên phần public tự insert hội thoại.
- **An toàn với khách vô danh:**
  - với hội thoại `source: "embed"`, bỏ `data_source_ids` và `drive_ids` của agent trước khi `prepare_turn`, để khách không prompt-inject được vào database hay Drive;
  - không nhận `provider` / `model` từ client.
- **Stream:** dùng `common.managed_stream` để lưu câu trả lời dở dang khi khách ngắt kết nối (như endpoint AG-UI).
- **`widget.js`:**
  - JS thuần, không phụ thuộc thư viện: nút chat nổi, khung chat trong **Shadow DOM**;
  - đọc SSE bằng `fetch` + `ReadableStream` (vì là POST) và hiển thị markdown cơ bản;
  - lưu `visitor_id` và `conversation_id` trong `localStorage`;
  - tuỳ chỉnh qua `data-key`, `data-position`, `data-theme`.
- **Console:** tab "Embed" trong agent editor (`agent-lab-client/src/app/agents/_components/agent-editor/`) để tạo/xoá key, khai báo domain, đặt giới hạn, bật/tắt, và nút copy snippet.
- **Portfolio:**
  - thêm `<Script>` vào root layout, chỉ render khi có `NEXT_PUBLIC_AGENT_WIDGET_URL` và `NEXT_PUBLIC_AGENT_WIDGET_KEY`;
  - trang vẫn build tĩnh, và vẫn build được khi không có biến nào;
  - ghi hai biến vào bảng Environment trong `CLAUDE.md` của portfolio.

### B. Sync tự động sau deploy (webhook)

- Mục tiêu: sau mỗi lần Vercel deploy, agent-lab tự sync thay vì phải bấm Sync bằng tay.
- **Endpoint gợi ý:** `POST /api/public/kb-sync/{sync_secret}`, dùng một secret riêng của tài liệu hoặc của kho. Lưu hash của secret, không lưu bản rõ. Endpoint gọi `url_documents.sync_document`. Vì đây là route public nên phải bind chủ kho (`bind_user`) trước khi gọi, giống phần embed.
- **Bên portfolio:** gọi webhook sau khi deploy, ví dụ bằng Vercel Deploy Hook / GitHub Action, hoặc tối thiểu ghi hướng dẫn bấm Sync.

### C. Việc nhỏ

- Tạo agent riêng cho portfolio (system prompt: trợ lý của chủ portfolio, trả lời ngắn, không bịa, chỉ dựa vào context) và gắn kho chứa tài liệu `profile.md`.
- Sau khi portfolio deploy: dùng link `https://portfolio-hautrank2.vercel.app/ai/profile.md`; bỏ `AGENT_URL_DOCS_ALLOW_PRIVATE` trên server public.

## Quy ước cần theo

- **agent-lab-server:**
  - đọc `agent-lab-server/CLAUDE.md` và `.claude/rules/{global,structure}.md`;
  - type có prefix `Agent` và hậu tố `Model` / `Dto` / `Enum` / `Type`; import module kèm alias `agent_`; endpoint viết `def`;
  - hàm private chỉ gọi một chỗ thì không tách riêng;
  - cập nhật `docs/api.md` mỗi khi đổi API.
- **agent-lab-client:**
  - đọc `agent-lab-client/CLAUDE.md`;
  - component chia `index.tsx` / `hook.ts` / `type.ts`, có class định vị ngữ nghĩa (`studio-…`), giao diện tiếng Anh;
  - kiểm tra bằng `tsc`, `lint`, `build`.
- **portfolio:**
  - đọc `CLAUDE.md` của portfolio: trang public phải tĩnh, không gọi `fetch` trực tiếp (trừ trường hợp có ghi chú);
  - kiểm tra bằng `npx tsc --noEmit`, `pnpm lint`, `pnpm build`.
- **Cả hai repo** có thay đổi chưa commit của người dùng, không liên quan tới việc này:
  - agent-lab: `performance-dashboard/index.tsx`, `message-item.tsx`;
  - portfolio: nhiều file, gồm `cv.json`.

  Giữ nguyên, không commit lẫn vào.
- **Server thật** dùng MongoDB Atlas + R2. Muốn chạy thử thì dùng `MONGODB_URI=mongomock://` và `AGENT_STORAGE_BACKEND=local` để không ghi vào dữ liệu thật.

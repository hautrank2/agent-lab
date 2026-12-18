# Handoff — Chatbot cho portfolio (agent-lab làm "nhà cung cấp")

Cập nhật: 18/12/2026 (đợt 2: embed widget + webhook sync). Tài liệu để agent khác làm tiếp.

## Mục tiêu

Portfolio (`D:\web\my-web\portfolio`, Next.js 16) cần một chatbot để khách hỏi đáp về chủ
portfolio. agent-lab (`D:\web\agent-lab`: FastAPI server + Next.js console) đóng vai trò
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
  → GitHub Action (deployment_status) gọi webhook sync của kho (hoặc bấm Sync tay)
      → nội dung đổi: ghi đè file gốc, xử lý lại (chunk + embedding Gemini) | không đổi: bỏ qua
  → agent (system prompt + kho đó) → embed widget trên portfolio trả lời khách
```

## Đợt 1 — tài liệu URL + `/ai/profile.md` (đã commit)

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

## Đợt 2 (18/12/2026) — embed widget + webhook sync (chưa commit)

Mục A và B của kế hoạch cũ đã xong. Chi tiết API ở `agent-lab-server/docs/api.md`
(mục "Embed widget" và "Public").

### agent-lab-server

| File | Thay đổi |
|---|---|
| `src/schemas/embed.py` (mới) | `AgentEmbed{Create,Update}Model`, `AgentEmbedModel`, `AgentEmbedConfigModel`, `AgentEmbedMessage{Create,}Model`, `AgentEmbedConversationModel`, `AgentSyncHook{,Item,Result}Model` |
| `src/service/embeds.py` (mới) | CRUD khoá `pk_…` (chỉ chủ agent) + 3 hàm public `public_config` / `public_conversation` / `public_message`. Mỗi request public: khoá bật → `Origin` trong `allowed_origins` → rate limit → hội thoại khớp `embed_id` + `visitor_id`. Gọi `bind_user(owner)` rồi dùng lại `chat.message_events`; stream chỉ phát `conversation` / `delta` / `error` (thông báo chung) / `done` |
| `src/service/rate_limit.py` (mới) | Cửa sổ trượt 60 giây trong RAM (1 worker). `AGENT_TRUST_PROXY=1` lấy IP từ phần tử cuối `X-Forwarded-For` |
| `src/api/public.py` (mới) | Router `/api/public/...` include **không** kèm `require_session`: `widget.js`, `embeds/{key}/config`, `embeds/{key}/messages` (SSE), `embeds/{key}/conversations/{id}`, `kb-sync/{secret}` |
| `src/static/widget.js` (mới) | JS thuần, Shadow DOM, SSE qua `fetch` + `ReadableStream`, markdown cơ bản (escape HTML trước), `localStorage` cho `visitor_id` / `conversation_id`, `data-key` / `data-position` / `data-theme` (`auto`/`light`/`dark`/`class`) / `data-api`. Điện thoại: khung chat toàn màn hình |
| `src/service/rag/chat.py` | Hội thoại `source: "embed"` bỏ `data_source_ids` / `drive_ids` trước `prepare_turn`. `_sse` → `sse` (dùng chung). `AgentConversationModel.source` |
| `src/service/url_documents.py` | `create_sync_hook` / `delete_sync_hook` (lưu SHA-256 của secret `kbs_…`) và `run_sync_hook` (sync mọi tài liệu URL của kho, lỗi từng tài liệu nằm trong kết quả; 10 lần/phút/IP) |
| `src/api/agent.py` | `GET/POST /agents/{id}/embeds`, `PATCH/DELETE /embeds/{id}`, `POST/DELETE /knowledge-bases/{id}/sync-hook` |
| `src/api/common.py` | `RateLimitError` → `429` kèm `Retry-After` |
| `src/service/db.py`, `profiles.py`, `kb.py`, `schemas/*` | Index `embeds.key` (unique), `embeds.agent_id`, `conversations.(embed_id, visitor_id)`, `knowledge_bases.sync_hook_hash`; xoá agent thì xoá embeds; `KnowledgeBase.sync_hook_enabled` |
| `docs/api.md`, `.env.example`, `.claude/rules/structure.md` | Tài liệu endpoint, biến `AGENT_TRUST_PROXY`, `AGENT_EMBED_KEY_RATE_PER_MIN`, cấu trúc mới |

Lệch so với kế hoạch: script phục vụ ở `/api/public/widget.js` thay vì `/embed/widget.js`,
để giữ luật "mọi endpoint dưới `/api`".

### agent-lab-client

| File | Thay đổi |
|---|---|
| `src/app/agents/_components/agent-embeds/` (mới) | Tạo / sửa / bật-tắt / xoá khoá, khai báo website, giới hạn, tiêu đề, lời chào, copy thẻ script |
| `agent-editor/index.tsx` | Cột phải thành tab `API` / `Website embed` (tab embed chỉ chủ agent thấy) |
| `src/app/knowledge/[kbId]/_components/kb-sync-hook/` (mới) | Thẻ "Auto-sync webhook" trong trang kho (chỉ chủ kho, khi kho có tài liệu URL): tạo / đổi secret (hiện URL một lần), tắt |
| `qa-app/conversation-sidebar.tsx` | Nhãn "Website" cho hội thoại của khách |
| `src/types/agent.ts`, `src/lib/agent-api.ts` | Type và hàm API embed / sync hook |

### portfolio (`D:\web\my-web\portfolio`)

| File | Thay đổi |
|---|---|
| `src/components/layouts/agent-widget.tsx` (mới) | `<Script strategy="lazyOnload" data-theme="class">`, chỉ render khi có `NEXT_PUBLIC_AGENT_WIDGET_URL` và `NEXT_PUBLIC_AGENT_WIDGET_KEY` |
| `src/app/layout.tsx` | Gắn `<AgentWidget />` sau `ThemeProvider` |
| `.github/workflows/agent-sync.yml` (mới) | Sau `deployment_status` thành công ở môi trường `Production` → `POST` secret `AGENT_LAB_SYNC_HOOK`; thiếu secret thì bỏ qua |
| `CLAUDE.md` | Hai biến môi trường, ngoại lệ "trang public không fetch" cho widget, workflow sync |

### Đã kiểm tra (đợt 2)

- **Server:** `compileall`, `import main`. Script TestClient + mongomock, LLM giả (39 kiểm tra, đều pass): tạo khoá, chuẩn hoá origin, 401 khi thiếu token, config / Origin sai 403 / thiếu Origin 403 / khoá sai 404, thứ tự SSE, không lộ prompt, data source bị bỏ, provider không nhận từ client, lịch sử không có `meta`, visitor khác 404, lỗi LLM thành thông báo chung, 429 kèm `Retry-After`, 422 khi quá 1000 ký tự, chủ thấy hội thoại `source: "embed"`, tắt khoá → 404, webhook (tạo, chỉ lưu hash, chạy với 1 đổi + 1 lỗi, secret sai 404, tắt → 404), xoá agent xoá embeds.
- **Widget trên trình duyệt** (API thật chạy mongomock + LLM giả, trang host khác origin): hiện nút theo màu agent, lời chào + câu gợi ý, stream, markdown, HTML trong câu hỏi bị escape, lịch sử gửi kèm, tải lại trang vẫn còn hội thoại, `data-theme="class"` đổi theo `html.dark`, điện thoại toàn màn hình. Không có lỗi console.
- **Client:** `tsc --noEmit`, `pnpm lint`, `pnpm build` sạch.
- **Portfolio:** `tsc` sạch; `pnpm build` pass (mọi trang vẫn tĩnh); `pnpm lint` vẫn chỉ 6 lỗi cũ ở `scripts/prepare-room-assets.cjs`.

### Chưa kiểm tra

- Giao diện console mới (tab Website embed, thẻ webhook, nhãn Website) **chưa mở trên trình duyệt** — cùng lý do dev server ở trên.
- Chưa chạy với LLM / embedding thật; chưa chạy workflow GitHub thật (cần secret và một lần deploy).
- `.next` của portfolio vừa build với biến widget giả (`http://localhost:8199`, `pk_test`); lần build / deploy sau tự ghi đè.

## Việc còn lại

1. **Deploy agent-lab-server** có code mới. Sau reverse proxy đặt `AGENT_TRUST_PROXY=1`; bỏ `AGENT_URL_DOCS_ALLOW_PRIVATE`.
2. **Console:** tạo agent riêng cho portfolio (system prompt: trợ lý của chủ portfolio, trả lời ngắn, không bịa, chỉ dựa vào context; vài câu gợi ý), gắn kho chứa tài liệu URL `https://portfolio-hautrank2.vercel.app/ai/profile.md`.
3. Tab **Website embed** của agent: tạo khoá, website `https://portfolio-hautrank2.vercel.app` (thêm `http://localhost:<port>` nếu muốn thử khi dev), lời chào.
4. **Vercel (portfolio):** đặt `NEXT_PUBLIC_AGENT_WIDGET_URL=https://<agent-lab-api>/api/public/widget.js` và `NEXT_PUBLIC_AGENT_WIDGET_KEY=pk_…`, deploy lại.
5. Trang kho → **Auto-sync webhook** → Create webhook; lưu URL vào secret GitHub `AGENT_LAB_SYNC_HOOK` của repo portfolio.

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
- **Portfolio** có thay đổi chưa commit của người dùng, không liên quan tới việc này
  (lúc viết: `page.tsx`, `home-glass.module.css`, `experiences.ts`, `experience-showcase/`, `public/vntt/`).

  Giữ nguyên, không commit lẫn vào.
- **Server thật** dùng MongoDB Atlas + R2. Muốn chạy thử thì dùng `MONGODB_URI=mongomock://` và `AGENT_STORAGE_BACKEND=local` để không ghi vào dữ liệu thật.

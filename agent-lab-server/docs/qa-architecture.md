# Kiến trúc tính năng Hỏi đáp (Q&A)

Tổng quan cách một câu hỏi đi từ trang `/qa` tới LLM và quay lại. Phần upload / chunk / embedding
tài liệu (ingestion) không nằm ở đây — xem [`chunking-va-embedding.md`](chunking-va-embedding.md);
chi tiết endpoint xem [`api.md`](api.md).

Client QA hiện dùng `@ag-ui/client` (`HttpAgent`) gọi
`POST /api/conversations/{id}/ag-ui`. Adapter `service/rag/ag_ui.py` đổi event nội bộ
thành AG-UI; adapter client `src/lib/ag-ui.ts` đổi các event chuẩn thành update của UI.
Giao diện và lõi retrieval/tool/LLM giữ nguyên. `chat.message_events` dùng chung persistence
cho AG-UI và SSE cũ (`chat.send_message`); `/ask` tiếp tục dùng `stream_turn`.
Xem [hợp đồng AG-UI](api.md#ag-ui) để biết custom event nguồn và metadata.

---

## 1. Toàn cảnh

```mermaid
flowchart LR
    subgraph Client["Client (Next.js)"]
        QA["Chat UI<br/>trang /qa"]
        EXT["Integrations<br/>app khác gọi Ask API"]
    end

    subgraph Server["agent-lab-server (FastAPI)"]
        API["<b>API layer</b><br/>api/agent.py<br/>POST /conversations/{id}/ag-ui (AG-UI/SSE)<br/>POST /conversations/{id}/messages (legacy)<br/>POST /agents/{id}/ask (JSON)"]
        CHAT["<b>Orchestrator</b><br/>service/rag/chat.py<br/>build context → generate → save"]
        RET["<b>Retriever</b><br/>service/rag/retrieval.py<br/>top-k chunk theo cosine"]
        EMB["<b>Embedder</b><br/>service/ingestion/embedding.py<br/>embedding câu hỏi"]
        TOOLS["<b>Tool executor</b><br/>service/rag/tools.py + connectors/<br/>query_sql / query_mongo / query_dataset<br/>shopping_tools.py (catalog sản phẩm)"]
        LLM["<b>LLM router</b><br/>service/llm/<br/>chọn provider"]
    end

    subgraph Mongo["App database (MongoDB)"]
        AG[("Config store<br/>agents")]
        KB[("Knowledge store<br/>knowledge_bases · chunks · documents")]
        CV[("Chat history<br/>conversations · messages")]
    end

    subgraph Providers["LLM providers"]
        LOCAL["Ollama (local)"]
        CLOUD["Groq · Gemini · OpenRouter<br/>Claude (cloud)"]
    end

    DS[("Data source ngoài<br/>PostgreSQL · MySQL · MongoDB<br/>(chỉ đọc)")]
    HF[("Hugging Face<br/>dataset công khai<br/>(chỉ đọc, không tải về)")]

    QA -- "câu hỏi" --> API
    EXT -- "câu hỏi" --> API
    API --> CHAT
    CHAT --> AG
    CHAT --> RET
    RET --> EMB
    RET --> KB
    CHAT --> LLM
    LLM --> LOCAL
    LLM --> CLOUD
    LLM -. "gọi tool" .-> TOOLS
    TOOLS --> DS
    TOOLS -- "/filter · /rows" --> HF
    CHAT -- "lưu hỏi / đáp + meta" --> CV
    API -- "SSE: context, delta, done" --> QA
```

Ba ý chính:

- **Agent** là cấu hình: LLM + system prompt + danh sách kho + data source + tham số
  (`top_k`, `min_score`, `temperature`, `history_turns`). Nó không chứa dữ liệu.
- **RAG** = Retrieval (embedding + cosine, chạy trên server) rồi Generation (LLM, local hoặc cloud).
- **Data source** là tuỳ chọn: LLM được phép tự viết truy vấn chỉ đọc vào database ngoài, hoặc lọc
  một dataset công khai trên Hugging Face, qua tool.

---

## 2. Một lượt hỏi đáp

```mermaid
sequenceDiagram
    autonumber
    participant C as Chat UI (/qa)
    participant A as API layer (SSE)
    participant H as Orchestrator (chat.py)
    participant R as Retriever (retrieval.py)
    participant DB as MongoDB
    participant L as LLM provider
    participant T as Tool executor → Data source / HF

    C->>A: POST /conversations/{id}/messages {content}
    A->>H: send_message()
    H->>DB: đọc conversation, agent, lịch sử
    Note over H: ① Build context (prepare_turn)
    H->>R: search(câu hỏi, các kho, top_k, min_score)
    R->>R: embedding câu hỏi
    R->>DB: vector của kho (cache theo revision) hoặc $vectorSearch
    R-->>H: top-k chunk + thời gian
    H->>H: ghép prompt: system + history + <context> + câu hỏi
    H->>DB: lưu câu hỏi (role user)
    H-->>C: event: message
    H-->>C: event: context (chunk, prompt, model)
    Note over H: ② Generate (stream_turn)
    H->>L: stream chat (kèm tools nếu có data source)
    loop tối đa MAX_TOOL_ROUNDS = 6
        L-->>H: gọi tool query_sql / query_mongo / query_dataset
        H-->>C: event: tool_start
        H->>T: execute() — chỉ SELECT / aggregate / WHERE trên dataset
        T-->>H: rows (dataset: kèm total)
        H-->>C: event: tool_result
        H->>L: trả kết quả tool
    end
    L-->>H: từng mảnh chữ
    H-->>C: event: delta (lặp lại)
    Note over H: ③ Save history
    H->>DB: lưu câu trả lời + meta (nguồn, prompt, tool, llm_ms)
    H-->>C: event: done
```

- Lỗi LLM (sai key, rate limit…): phát `error` rồi vẫn lưu câu trả lời với `status: error`.
- Client ngắt giữa chừng: phần đã viết được lưu với `status: stopped`.
- `POST /agents/{id}/ask` dùng cùng `prepare_turn` + `stream_turn` nhưng **không lưu gì**,
  gom hết rồi trả một JSON.

---

## 3. Prompt gửi cho LLM

```mermaid
flowchart TB
    S["<b>system</b><br/>system_prompt của agent<br/>+ mô tả schema data source (nếu có)"]
    H["<b>history</b><br/>history_turns cặp hỏi / đáp gần nhất đã hoàn tất<br/>(mỗi tin cắt 4000 ký tự)"]
    U["<b>user</b><br/>dòng ngày hôm nay<br/>&lt;context&gt; [1] (file, trang) đoạn… [k] &lt;/context&gt;<br/>Question: câu hỏi"]
    S --> H --> U
```

Agent không gắn kho nào thì phần `user` chỉ có ngày + câu hỏi (chat thuần). Toàn bộ prompt
được lưu trong `messages.meta.prompt`, xem bằng nút "Prompt" trên trang QA.

---

## 4. Chọn LLM

```mermaid
flowchart LR
    R["llm.resolve(provider, model)"] --> Q{provider}
    Q -- anthropic --> CL["llm/claude.py<br/>SDK anthropic"]
    Q -- "groq · gemini · openrouter<br/>ollama · LLM ngoài" --> OC["llm/openai_compat.py<br/>SDK openai + base_url"]
    OL["llm/ollama.py<br/>URL + model mặc định"] -.-> OC
```

API key chỉ nằm trong `.env` của server. Mỗi lượt có thể đổi `provider` / `model` để so sánh,
còn kho, prompt và tham số Retrieval vẫn của agent.

---

## 5. Dữ liệu dùng trong Q&A

| Collection | Vai trò trong Q&A |
|---|---|
| `agents` | Cấu hình: provider, model, system_prompt, knowledge_base_ids, data_source_ids, top_k, min_score… |
| `knowledge_bases` | Model embedding + `revision` (đổi khi chunk thay đổi → làm mới cache vector) |
| `chunks` / `documents` | Text + vector để tìm; tên file, trang để trích nguồn |
| `data_sources` | Kết nối + schema bảng của database ngoài, hoặc link + config + split + cột của dataset Hugging Face |
| `conversations` | Tiêu đề, agent, số tin |
| `messages` | Hỏi / đáp, `status` (done · error · stopped), `meta` (chunk đã dùng, prompt, tool calls, thời gian) |

---

## 6. Bản đồ code

| Khối (tên trong sơ đồ) | Việc | File |
|---|---|---|
| API layer | Endpoint SSE / ask | `src/api/agent.py` |
| Orchestrator | Điều phối lượt hỏi: build context → generate → save history | `src/service/rag/chat.py` |
| Retriever | Tìm chunk (local / atlas) | `src/service/rag/retrieval.py` |
| (trong Build context) | Ngày hôm nay, "hôm qua / tuần trước" | `src/service/rag/clock.py` |
| Tool executor | Tool truy vấn data source | `src/service/rag/tools.py`, `src/service/connectors/` (`huggingface.py` cho dataset) |
| LLM router | Gọi LLM, vòng gọi tool | `src/service/llm/` |
| Chat UI | Giao diện | `../agent-lab-client/src/app/qa/` |

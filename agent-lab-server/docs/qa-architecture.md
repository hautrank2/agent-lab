# Kiến trúc tính năng Hỏi đáp (Q&A)

Tổng quan cách một câu hỏi đi từ trang `/qa` tới LLM và quay lại. Phần upload / chunk / embedding
tài liệu (ingestion) không nằm ở đây — xem [`chunking-va-embedding.md`](chunking-va-embedding.md);
chi tiết endpoint xem [`api.md`](api.md).

---

## 1. Toàn cảnh

```mermaid
flowchart LR
    subgraph Client["Client (Next.js)"]
        QA["Trang /qa"]
        EXT["App khác<br/>(tích hợp)"]
    end

    subgraph Server["agent-lab-server (FastAPI)"]
        API["api/agent.py<br/>POST /conversations/{id}/messages (SSE)<br/>POST /agents/{id}/ask (JSON)"]
        CHAT["service/rag/chat.py<br/>prepare_turn → stream_turn"]
        RET["service/rag/retrieval.py<br/>top-k chunk theo cosine"]
        EMB["service/ingestion/embedding.py<br/>embedding câu hỏi"]
        TOOLS["service/rag/tools.py<br/>query_sql / query_mongo"]
        LLM["service/llm/<br/>chọn provider"]
    end

    subgraph Mongo["MongoDB"]
        AG[(agents)]
        KB[(knowledge_bases<br/>chunks · documents)]
        CV[(conversations<br/>messages)]
    end

    subgraph Providers["LLM"]
        LOCAL["Ollama (local)"]
        CLOUD["Groq · Gemini · OpenRouter<br/>Claude (cloud)"]
    end

    DS[("Data source ngoài<br/>PostgreSQL · MySQL · MongoDB<br/>(chỉ đọc)")]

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
    CHAT -- "lưu hỏi / đáp + meta" --> CV
    API -- "SSE: context, delta, done" --> QA
```

Ba ý chính:

- **Agent** là cấu hình: LLM + system prompt + danh sách kho + data source + tham số
  (`top_k`, `min_score`, `temperature`, `history_turns`). Nó không chứa dữ liệu.
- **RAG** = Retrieval (embedding + cosine, chạy trên server) rồi Generation (LLM, local hoặc cloud).
- **Data source** là tuỳ chọn: LLM được phép tự viết truy vấn chỉ đọc vào database ngoài qua tool.

---

## 2. Một lượt hỏi đáp

```mermaid
sequenceDiagram
    autonumber
    participant C as Client /qa
    participant A as API (SSE)
    participant H as chat.py
    participant R as retrieval.py
    participant DB as MongoDB
    participant L as LLM provider
    participant T as tools.py → Data source

    C->>A: POST /conversations/{id}/messages {content}
    A->>H: send_message()
    H->>DB: đọc conversation, agent, lịch sử
    Note over H: prepare_turn
    H->>R: search(câu hỏi, các kho, top_k, min_score)
    R->>R: embedding câu hỏi
    R->>DB: vector của kho (cache theo revision) hoặc $vectorSearch
    R-->>H: top-k chunk + thời gian
    H->>H: ghép prompt: system + history + <context> + câu hỏi
    H->>DB: lưu câu hỏi (role user)
    H-->>C: event: message
    H-->>C: event: context (chunk, prompt, model)
    Note over H: stream_turn
    H->>L: stream chat (kèm tools nếu có data source)
    loop tối đa MAX_TOOL_ROUNDS = 6
        L-->>H: gọi tool query_sql / query_mongo
        H-->>C: event: tool_start
        H->>T: execute() — chỉ SELECT / aggregate
        T-->>H: rows
        H-->>C: event: tool_result
        H->>L: trả kết quả tool
    end
    L-->>H: từng mảnh chữ
    H-->>C: event: delta (lặp lại)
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
| `data_sources` | Kết nối + schema bảng của database ngoài |
| `conversations` | Tiêu đề, agent, số tin |
| `messages` | Hỏi / đáp, `status` (done · error · stopped), `meta` (chunk đã dùng, prompt, tool calls, thời gian) |

---

## 6. Bản đồ code

| Bước | File |
|---|---|
| Endpoint SSE / ask | `src/api/agent.py` |
| Điều phối lượt hỏi, lưu hội thoại | `src/service/rag/chat.py` |
| Tìm chunk (local / atlas) | `src/service/rag/retrieval.py` |
| Ngày hôm nay, "hôm qua / tuần trước" | `src/service/rag/clock.py` |
| Tool truy vấn data source | `src/service/rag/tools.py`, `src/service/connectors/` |
| Gọi LLM | `src/service/llm/` |
| Giao diện | `../agent-lab-client/src/app/qa/` |

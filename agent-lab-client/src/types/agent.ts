/**
 * Kiểu dữ liệu của RAG Studio — khớp `agent-lab-server/src/schemas/`.
 * Tên field giữ snake_case như JSON server trả về; ngày giờ là chuỗi ISO.
 */

export type AgentEmbeddingModelType = "bge-base-en" | "minilm";

/**
 * `anthropic` = Claude (SDK riêng phía server); `custom` = server LLM bên ngoài
 * tương thích OpenAI, URL lưu theo từng agent.
 */
export type AgentProviderType =
  | "anthropic"
  | "groq"
  | "gemini"
  | "openrouter"
  | "ollama"
  | "custom";

export type AgentDocumentStatusType = "queued" | "processing" | "ready" | "error";

export type AgentVectorSearchType = "local" | "atlas";

// ======================= Cấu hình & tổng quan =======================

export type AgentEmbeddingInfoModel = {
  name: AgentEmbeddingModelType;
  repo: string;
  dim: number;
  note: string;
  loaded: boolean;
};

/** Giới thiệu một model embedding — chỉ để hiển thị, không gửi lên server. */
export type AgentEmbeddingGuideModel = {
  name: string;
  repo: string;
  /** Câu giới thiệu ngắn, hiện ở thẻ chọn model. */
  tagline: string;
  dim: string;
  maxTokens: string;
  size: string;
  strengths: string[];
  weaknesses: string[];
  useWhen: string;
};

/** Một model embedding khác ngoài demo, để tham khảo. */
export type AgentEmbeddingAltModel = {
  name: string;
  kind: "local" | "api";
  dim: string;
  note: string;
};

export type AgentEmbeddingAltGroupModel = {
  title: string;
  items: AgentEmbeddingAltModel[];
};

export type AgentProviderInfoModel = {
  name: AgentProviderType;
  base_url: string;
  default_model: string;
  suggested_models: string[];
  env_key: string | null;
  configured: boolean;
  note: string;
};

/** Mẫu system prompt theo phòng ban, hiện thành chip trong form agent. */
export type AgentPromptPresetModel = {
  id: string;
  label: string;
  prompt: string;
};

/** Một lựa chọn "provider · model" trong các Select chọn LLM. */
export type AgentLlmOptionModel = {
  /** "provider|model" */
  value: string;
  provider: AgentProviderType;
  model: string;
  label: string;
  hint?: string;
};

/** Đổi LLM cho riêng một câu hỏi (trang Q&A), không sửa agent. */
export type AgentLlmOverrideModel = {
  provider: AgentProviderType;
  model: string;
};

/** Model chat đang có trên một server LLM (`GET /llm-models`). */
export type AgentLlmModelsModel = {
  provider: AgentProviderType;
  base_url: string;
  models: string[];
  error: string | null;
};

export type AgentDatabaseStatusModel = {
  configured: boolean;
  connected: boolean;
  database: string;
  mode: "mongodb" | "mongomock" | "none";
  vector_search: AgentVectorSearchType;
  error: string | null;
};

export type AgentConfigModel = {
  embeddings: AgentEmbeddingInfoModel[];
  providers: AgentProviderInfoModel[];
  database: AgentDatabaseStatusModel;
  default_system_prompt: string;
  prompt_presets: AgentPromptPresetModel[];
  max_files: number;
  max_file_mb: number;
  supported_exts: string[];
  /** Server bật AGENT_DATA_SOURCES — tắt thì ẩn mọi thứ về data source. */
  data_sources_enabled: boolean;
};

export type AgentOverviewCountsModel = {
  knowledge_bases: number;
  documents: number;
  documents_ready: number;
  chunks: number;
  agents: number;
  conversations: number;
  messages: number;
};

export type AgentOverviewModel = {
  database: AgentDatabaseStatusModel;
  counts: AgentOverviewCountsModel | null;
};

export type AgentPerformanceStatsModel = {
  requests: number;
  completed: number;
  errors: number;
  stopped: number;
  samples: number;
  avg_total_ms: number | null;
  avg_llm_ms: number | null;
  retrieval_samples: number;
  avg_retrieval_ms: number | null;
  source_samples: number;
  source_errors: number;
  avg_source_ms: number | null;
};

export type AgentPerformanceRowModel = {
  provider: string;
  model: string;
  category: string;
  stats: AgentPerformanceStatsModel;
};

export type AgentDashboardModel = {
  generated_at: string;
  days: number;
  knowledge_bases: number;
  data_sources: number;
  agents: number;
  models: string[];
  summary: AgentPerformanceStatsModel;
  by_model: AgentPerformanceRowModel[];
  by_knowledge_type: AgentPerformanceRowModel[];
  by_source_type: AgentPerformanceRowModel[];
};

// ======================= Knowledge base =======================

export type AgentKnowledgeBaseInputModel = {
  name: string;
  description: string;
  embedding_model: AgentEmbeddingModelType;
  chunk_size: number;
  chunk_overlap: number;
};

export type AgentKnowledgeBaseModel = AgentKnowledgeBaseInputModel & {
  id: string;
  revision: number;
  n_documents: number;
  n_ready: number;
  n_chunks: number;
  created_at: string;
  updated_at: string;
};

export type AgentKnowledgeBaseUpdateResultModel = {
  knowledge_base: AgentKnowledgeBaseModel;
  reindexed: number;
};

export type AgentDocumentModel = {
  id: string;
  kb_id: string;
  filename: string;
  ext: string;
  size: number;
  content_hash: string;
  status: AgentDocumentStatusType;
  error: string | null;
  n_pages: number | null;
  n_chars: number;
  n_chunks: number;
  embedding_model: AgentEmbeddingModelType | null;
  chunk_size: number | null;
  chunk_overlap: number | null;
  processing_ms: number | null;
  created_at: string;
  updated_at: string;
};

export type AgentUploadSkipModel = { filename: string; reason: string };

export type AgentUploadResultModel = {
  documents: AgentDocumentModel[];
  skipped: AgentUploadSkipModel[];
};

export type AgentChunkInfoModel = {
  id?: string | null;
  index: number;
  page: number | null;
  n_chars: number;
  text: string;
};

export type AgentDocumentChunksModel = {
  document: AgentDocumentModel;
  chunks: AgentChunkInfoModel[];
};

// ======================= Retrieval =======================

export type AgentSearchRequestModel = {
  query: string;
  top_k: number;
  min_score: number;
};

export type AgentChunkHitModel = {
  rank: number;
  kb_id: string;
  kb_name: string;
  document_id: string;
  filename: string;
  chunk_id: string;
  chunk_index: number;
  page: number | null;
  text: string;
  /** Cosine similarity giữa câu hỏi và chunk. */
  score: number;
};

export type AgentRetrievalModel = {
  mode: AgentVectorSearchType;
  models: AgentEmbeddingModelType[];
  n_chunks: number;
  embed_ms: number;
  search_ms: number;
  elapsed_ms: number;
  hits: AgentChunkHitModel[];
};

// ======================= Agent =======================

export type AgentProfileInputModel = {
  name: string;
  description: string;
  color: string;
  icon: string;
  provider: AgentProviderType;
  /** Rỗng = model mặc định của provider. */
  model: string;
  /** Chỉ dùng khi provider = custom. */
  base_url: string;
  system_prompt: string;
  temperature: number;
  knowledge_base_ids: string[];
  /** Database ngoài agent được truy vấn (chỉ đọc). */
  data_source_ids: string[];
  top_k: number;
  min_score: number;
  history_turns: number;
  suggestions: string[];
};

export type AgentProfileModel = AgentProfileInputModel & {
  id: string;
  n_conversations: number;
  created_at: string;
  updated_at: string;
};

// ======================= Data source =======================

export type AgentDataSourceType = "mongodb" | "postgres" | "mysql";

export type AgentDataSourceTableModel = {
  name: string;
  /** Giải thích cho LLM bảng chứa gì. */
  description: string;
  /** Cột / field không bao giờ được đọc hay trả về. */
  hidden_fields: string[];
};

export type AgentDataSourceTableSchemaModel = {
  name: string;
  fields: { name: string; type: string }[];
  n_rows: number | null;
};

export type AgentDataSourceInputModel = {
  name: string;
  description: string;
  type: AgentDataSourceType;
  /** Rỗng = database trong URI. */
  database: string;
  /** Đọc mọi bảng của database; `tables` khi đó chỉ giữ mô tả / field ẩn của vài bảng. */
  all_tables: boolean;
  tables: AgentDataSourceTableModel[];
  row_limit: number;
  timeout_s: number;
  /** Chỉ gửi lên; khi sửa, bỏ trống = giữ URI đã lưu. */
  uri?: string;
};

export type AgentDataSourceModel = Omit<AgentDataSourceInputModel, "uri"> & {
  id: string;
  /** URI đã che mật khẩu — server không bao giờ trả URI thật. */
  uri_masked: string;
  table_schemas: AgentDataSourceTableSchemaModel[];
  n_agents: number;
  inspected_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AgentDataSourceProbeRequestModel = {
  type: AgentDataSourceType;
  uri: string;
  source_id?: string;
  database: string;
};

export type AgentDataSourceProbeModel = {
  database: string;
  databases: string[];
  tables: string[];
  elapsed_ms: number;
};

/** Một lần agent truy vấn data source trong lúc trả lời. */
export type AgentToolCallModel = {
  id: string;
  tool: string;
  source_id: string;
  source_name: string;
  source_type: AgentDataSourceType | null;
  /** Câu SQL đã chạy, hoặc pipeline MongoDB. */
  query: string;
  ok: boolean;
  error: string | null;
  columns: string[];
  rows: Record<string, unknown>[];
  truncated: boolean;
  elapsed_ms: number;
};

// ======================= Hội thoại =======================

export type AgentConversationModel = {
  id: string;
  agent_id: string;
  agent_name: string;
  title: string;
  n_messages: number;
  created_at: string;
  updated_at: string;
};

/** Một message trong prompt thật sự gửi cho LLM. */
export type AgentPromptMessageModel = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type AgentMessageMetaModel = {
  provider: AgentProviderType | null;
  model: string | null;
  retrieval: AgentRetrievalModel | null;
  /** Các lần truy vấn data source trong lúc trả lời (bản ghi cũ có thể thiếu). */
  tool_calls?: AgentToolCallModel[];
  prompt: AgentPromptMessageModel[];
  llm_ms: number | null;
  temperature: number | null;
};

export type AgentMessageStatusType = "done" | "error" | "stopped";

export type AgentMessageModel = {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  status: AgentMessageStatusType;
  error: string | null;
  meta: AgentMessageMetaModel | null;
  created_at: string;
};

export type AgentConversationDetailModel = {
  conversation: AgentConversationModel;
  messages: AgentMessageModel[];
};

export type AgentTurnContextModel = {
  provider: AgentProviderType;
  model: string;
  retrieval: AgentRetrievalModel | null;
  prompt: AgentPromptMessageModel[];
};

/**
 * SSE của POST /conversations/{id}/messages:
 * message → context → (delta | tool_start | tool_result)… → (error) → done.
 */
export type AgentChatEventType =
  | { event: "message"; data: AgentMessageModel }
  | { event: "context"; data: AgentTurnContextModel }
  | { event: "delta"; data: { text: string } }
  | { event: "tool_start"; data: { tool: string; input: Record<string, unknown> } }
  | { event: "tool_result"; data: AgentToolCallModel }
  | { event: "error"; data: { detail: string } }
  | { event: "done"; data: { message: AgentMessageModel } };

// ======================= Lab =======================

export type AgentChunkPreviewModel = {
  filename: string;
  n_pages: number | null;
  n_chars: number;
  chunk_size: number;
  chunk_overlap: number;
  chunks: AgentChunkInfoModel[];
};

export type AgentEmbedKindType = "query" | "passage";

export type AgentEmbedRequestModel = {
  texts: string[];
  model: AgentEmbeddingModelType;
  kind: AgentEmbedKindType;
};

export type AgentEmbedVectorModel = {
  text: string;
  input: string;
  tokens: string[];
  n_tokens: number;
  norm: number;
  vector: number[];
};

export type AgentEmbedResultModel = {
  model: AgentEmbeddingModelType;
  dim: number;
  elapsed_ms: number;
  vectors: AgentEmbedVectorModel[];
  similarity: number[][];
};

/**
 * Kiểu dữ liệu của RAG Studio — khớp `agent-lab-server/src/schemas/`.
 * Tên field giữ snake_case như JSON server trả về; ngày giờ là chuỗi ISO.
 */

export type AgentEmbeddingModelType = "gemini-embedding-001" | "bge-base-en" | "minilm";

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
  /** Server bật AGENT_ONEDRIVE — tắt thì ẩn mọi thứ về Drive. */
  drives_enabled: boolean;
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
  /** Id tài khoản sở hữu; null với dữ liệu chưa gán chủ. */
  owner_id: string | null;
  /** Thuộc tài khoản đang đăng nhập (được sửa / xoá). */
  is_mine: boolean;
  revision: number;
  n_documents: number;
  n_ready: number;
  n_chunks: number;
  /** Đã tạo webhook sync tài liệu URL (secret chỉ hiện một lần lúc tạo). */
  sync_hook_enabled: boolean;
  created_at: string;
  updated_at: string;
};

/** Trả một lần khi tạo / đổi webhook: `POST {API}{path}` để sync mọi tài liệu URL của kho. */
export type AgentSyncHookModel = {
  kb_id: string;
  path: string;
  secret: string;
};

export type AgentKnowledgeBaseUpdateResultModel = {
  knowledge_base: AgentKnowledgeBaseModel;
  reindexed: number;
};

export type AgentIngestionStepModel = {
  id: "read" | "extract" | "chunk" | "embed" | "store";
  title: string;
  status: "pending" | "running" | "complete" | "error";
  detail: string;
  output: string | null;
  preview: string | null;
  started_at: string | null;
  completed_at: string | null;
  elapsed_ms: number | null;
  completed_units: number | null;
  total_units: number | null;
};

export type AgentProcessingArtifactKindType = "sections" | "chunks" | "vectors";

export type AgentProcessingArtifactModel = {
  index: number;
  page: number | null;
  n_chars: number;
  text: string;
  overlap_chars: number;
  vector: number[] | null;
};

export type AgentProcessingDataModel = {
  document_id: string;
  run_id: string | null;
  kind: AgentProcessingArtifactKindType;
  offset: number;
  limit: number;
  total: number;
  items: AgentProcessingArtifactModel[];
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
  processing_steps: AgentIngestionStepModel[];
  processing_run_id: string | null;
  /** "upload" = file gửi lên; "url" = server tải từ `source_url`, bấm Sync để tải lại. */
  source: AgentDocumentSourceType;
  source_url: string | null;
  last_synced_at: string | null;
  last_sync_error: string | null;
  created_at: string;
  updated_at: string;
};

export type AgentDocumentSourceType = "upload" | "url";

export type AgentUrlDocumentCreateModel = { url: string; filename?: string };

export type AgentUrlDiscoverRequestModel = {
  url: string;
  max_pages?: number;
  max_depth?: number;
};

export type AgentUrlDiscoverItemModel = {
  url: string;
  title: string | null;
  already_in_kb: boolean;
};

export type AgentUrlDiscoverResultModel = {
  base_url: string;
  items: AgentUrlDiscoverItemModel[];
  truncated: boolean;
};

export type AgentUrlBatchCreateModel = {
  urls: string[];
};

export type AgentUrlSyncResultModel = {
  document: AgentDocumentModel;
  /** false = nội dung không đổi, server không xử lý lại. */
  changed: boolean;
};

export type AgentUploadSkipModel = { filename: string; reason: string };

export type AgentUploadResultModel = {
  documents: AgentDocumentModel[];
  skipped: AgentUploadSkipModel[];
};

export type AgentChunkVectorModel = {
  dim: number;
  /** Độ dài L2 — ≈ 1 vì vector đã được normalize. */
  norm: number;
  /** Vài chiều đầu tiên của vector, làm tròn. */
  preview: number[];
};

export type AgentChunkInfoModel = {
  id?: string | null;
  index: number;
  page: number | null;
  n_chars: number;
  text: string;
  /** Số ký tự đầu chunk lặp lại từ đuôi chunk trước. */
  overlap_chars?: number;
  vector?: AgentChunkVectorModel | null;
};

export type AgentSectionInfoModel = {
  page: number | null;
  n_chars: number;
  preview: string;
};

/** Tài liệu đã đi qua pipeline thế nào: file gốc → section → chunk → vector. */
export type AgentDocumentPipelineModel = {
  storage_backend: "local" | "r2";
  /** "knowledge_base/<kb_id>/<doc_id><ext>" */
  storage_key: string | null;
  /** Đường dẫn trên đĩa hoặc r2://bucket/key. */
  storage_location: string | null;
  storage_exists: boolean;
  sections: AgentSectionInfoModel[];
  extract_error: string | null;
  embedding_repo: string | null;
  embedding_dim: number | null;
  max_seq_length: number | null;
  passage_prefix: string;
  collection: string;
  vector_field: string | null;
};

export type AgentDocumentChunksModel = {
  document: AgentDocumentModel;
  chunks: AgentChunkInfoModel[];
  pipeline?: AgentDocumentPipelineModel | null;
};

export type AgentChunkVectorFullModel = {
  index: number;
  page: number | null;
  vector: number[];
};

/** Toàn bộ vector đã lưu của một tài liệu — ma trận (số chunk × dim). */
export type AgentDocumentVectorsModel = {
  document_id: string;
  embedding_model: AgentEmbeddingModelType | null;
  dim: number;
  vector_field: string | null;
  chunks: AgentChunkVectorFullModel[];
};

/** Một khối của DOCX theo thứ tự trong file. */
export type AgentPreviewBlockModel = {
  type: "heading" | "paragraph" | "list_item" | "table";
  level?: number | null;
  text: string;
  rows: string[][];
};

export type AgentPreviewSheetModel = {
  name: string;
  rows: string[][];
  /** Tổng số hàng có dữ liệu (rows có thể bị cắt bớt). */
  n_rows: number;
  truncated: boolean;
};

/** Bản xem trước file gốc; PDF xem thẳng bằng file gốc. */
export type AgentDocumentPreviewModel = {
  kind: "pdf" | "docx" | "xlsx" | "text";
  blocks: AgentPreviewBlockModel[];
  sheets: AgentPreviewSheetModel[];
  text: string | null;
  truncated: boolean;
};

/** Vị trí một chunk trong text của section: `text.slice(start, end)`. */
export type AgentReaderSpanModel = {
  index: number;
  start: number;
  end: number;
};

export type AgentReaderSectionModel = {
  page: number | null;
  text: string;
  spans: AgentReaderSpanModel[];
};

/** Toàn bộ chữ đã tách của tài liệu, đánh dấu vùng của từng chunk. */
export type AgentDocumentReaderModel = {
  document_id: string;
  sections: AgentReaderSectionModel[];
  /** Chunk không định vị được trong text. */
  unmatched: number[];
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

/** default = để provider tự quyết. */
export type AgentLlmEffortType = "default" | "low" | "medium" | "high";

export type AgentLabelRefModel = {
  /** Đọc được, sinh từ title lúc tạo rồi giữ nguyên. */
  id: string;
  title: string;
};

export type AgentLabelModel = AgentLabelRefModel & {
  n_agents: number;
  created_at: string;
};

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
  effort: AgentLlmEffortType;
  /** Id label của chủ agent, vd "used_to_score". */
  label_ids: string[];
  knowledge_base_ids: string[];
  /** Database ngoài agent được truy vấn (chỉ đọc). */
  data_source_ids: string[];
  /** Tài khoản OneDrive / Google Drive agent được đọc tài liệu trực tiếp. */
  drive_ids: string[];
  top_k: number;
  min_score: number;
  history_turns: number;
  suggestions: string[];
};

export type AgentProfileModel = AgentProfileInputModel & {
  id: string;
  /** Id tài khoản sở hữu; null với dữ liệu chưa gán chủ. */
  owner_id: string | null;
  /** Thuộc tài khoản đang đăng nhập (được sửa / xoá). */
  is_mine: boolean;
  labels: AgentLabelRefModel[];
  n_conversations: number;
  created_at: string;
  updated_at: string;
};

// ======================= Data source =======================

export type AgentDataSourceType = "mongodb" | "postgres" | "mysql" | "huggingface";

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

export type AgentDataSourceToolParamType = "string" | "integer" | "number" | "boolean" | "date";

export type AgentDataSourceToolParamModel = {
  name: string;
  type: AgentDataSourceToolParamType;
  description: string;
  required: boolean;
};

/** Tool tự tạo: câu truy vấn mẫu có tham số `:ten` do agent điền. */
export type AgentDataSourceToolInputModel = {
  name: string;
  description: string;
  parameters: AgentDataSourceToolParamModel[];
  /** Collection (MongoDB) hoặc split (Hugging Face); rỗng với SQL. */
  table: string;
  /** Câu SELECT, pipeline JSON, hoặc điều kiện WHERE (Hugging Face). */
  query: string;
  /** Chỉ dùng cho Hugging Face. */
  order_by: string;
};

export type AgentDataSourceToolModel = AgentDataSourceToolInputModel & { id: string };

export type AgentDataSourceToolTestModel = {
  tool: AgentDataSourceToolInputModel;
  arguments: Record<string, unknown>;
};

export type AgentDataSourceModel = Omit<AgentDataSourceInputModel, "uri"> & {
  id: string;
  /** Id tài khoản sở hữu; null với dữ liệu chưa gán chủ. */
  owner_id: string | null;
  /** Thuộc tài khoản đang đăng nhập (được sửa / xoá). */
  is_mine: boolean;
  /** URI đã che mật khẩu — server không bao giờ trả URI thật. */
  uri_masked: string;
  table_schemas: AgentDataSourceTableSchemaModel[];
  tools: AgentDataSourceToolModel[];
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

// ======================= Drive =======================

export type AgentDriveProviderType = "onedrive" | "google";
export type AgentDriveAccountType = "personal" | "work";

export type AgentDriveLinkModel = { url: string; note: string };

export type AgentDriveInputModel = {
  name: string;
  description: string;
  /** Chỉ đặt lúc tạo; account / client_id / tenant_id chỉ dùng cho OneDrive. */
  provider: AgentDriveProviderType;
  account: AgentDriveAccountType;
  client_id: string;
  tenant_id: string;
  links: AgentDriveLinkModel[];
};

export type AgentDriveModel = AgentDriveInputModel & {
  id: string;
  /** Id tài khoản sở hữu; null với dữ liệu chưa gán chủ. */
  owner_id: string | null;
  /** Thuộc tài khoản đang đăng nhập (được sửa / xoá). */
  is_mine: boolean;
  connected: boolean;
  owner: string;
  n_agents: number;
  created_at: string;
  updated_at: string;
};

export type AgentDriveSignInModel = {
  /** Rỗng với Google: chỉ cần mở verification_uri. */
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
};

export type AgentDriveSignInStatusModel = {
  pending: boolean;
  drive: AgentDriveModel;
};

export type AgentDriveCheckModel = {
  name: string;
  is_folder: boolean;
  n_items: number | null;
  n_characters: number | null;
};

/** Một lần agent đọc Drive trong lúc trả lời. */
export type AgentDriveReadModel = {
  id: string;
  drive_id: string;
  drive_name: string;
  url: string;
  path: string;
  name: string;
  ok: boolean;
  error: string | null;
  detail: string;
  items: string[];
  truncated: boolean;
  elapsed_ms: number;
};

// ======================= Hội thoại =======================

export type AgentConversationModel = {
  id: string;
  agent_id: string;
  agent_name: string;
  title: string;
  /** embed = khách hỏi qua widget nhúng trên website khác. */
  source: "studio" | "embed";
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
  drive_reads?: AgentDriveReadModel[];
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
  | { event: "drive_result"; data: AgentDriveReadModel }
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
  n_tokens: number | null;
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

// ======================= Xác thực =======================

/** Phạm vi danh sách: của tôi (mặc định) hoặc của mọi người. */
export type AgentOwnerScopeType = "mine" | "all";

export type AgentUserModel = {
  id: string;
  username: string;
  created_at: string;
  password_changed_at: string | null;
};

export type AgentLoginRequestModel = {
  username: string;
  password: string;
};

export type AgentLoginResultModel = {
  token: string;
  expires_at: string;
  user: AgentUserModel;
};

export type AgentPasswordChangeModel = {
  current_password: string;
  new_password: string;
};

/** Field chủ agent đặt cho một khoá embed widget. */
export type AgentEmbedInputModel = {
  name: string;
  /** Website được nhúng, vd https://example.com; rỗng = chặn mọi nơi. */
  allowed_origins: string[];
  enabled: boolean;
  /** Số câu hỏi tối đa mỗi phút cho một IP (1–120). */
  rate_limit_per_min: number;
  /** Rỗng = tên agent. */
  title: string;
  greeting: string;
};

/** Khoá công khai để nhúng agent vào website khác bằng thẻ script. */
export type AgentEmbedModel = AgentEmbedInputModel & {
  id: string;
  agent_id: string;
  /** `pk_…` — đặt trong data-key của thẻ script. */
  key: string;
  n_conversations: number;
  created_at: string;
  updated_at: string;
};

/** Tài liệu mẫu (hư cấu) của trang khách `/explore`. */
export type AgentGuestSampleModel = {
  id: string;
  title: string;
  description: string;
  /** Icon / màu avatar, cùng bộ tên với agent. */
  icon: string;
  color: string;
  text: string;
  questions: string[];
};

export type AgentGuestPlaygroundModel = {
  samples: AgentGuestSampleModel[];
  max_text_chars: number;
  max_question_chars: number;
  /** Số chunk điểm cao nhất được đưa cho LLM. */
  n_context: number;
};

export type AgentGuestChunkRequestModel = {
  text: string;
  chunk_size: number;
  chunk_overlap: number;
};

export type AgentGuestAskRequestModel = AgentGuestChunkRequestModel & {
  question: string;
};

export type AgentGuestHitModel = {
  rank: number;
  chunk_index: number;
  score: number;
  /** Chunk được đưa vào prompt cho LLM. */
  used: boolean;
};

export type AgentGuestRetrievalModel = {
  elapsed_ms: number;
  hits: AgentGuestHitModel[];
};

export type AgentGuestEventType =
  | { event: "retrieval"; data: AgentGuestRetrievalModel }
  | { event: "delta"; data: { text: string } }
  | { event: "error"; data: { detail: string } }
  | { event: "done"; data: { llm_ms: number } };

export type AgentTrialTurnModel = {
  role: "user" | "assistant";
  content: string;
};

/** Câu hỏi ở trang chat thử `/trial`; lịch sử do trình duyệt giữ và gửi kèm. */
export type AgentTrialMessageModel = {
  assistant_id: string;
  question: string;
  history: AgentTrialTurnModel[];
};

/** Đoạn tài liệu đã đưa cho LLM; `rank` khớp với trích nguồn [n]. */
export type AgentTrialSourceModel = {
  rank: number;
  chunk_index: number;
  score: number;
  text: string;
};

export type AgentTrialSourcesModel = {
  title: string;
  sources: AgentTrialSourceModel[];
};

export type AgentTrialEventType =
  | { event: "sources"; data: AgentTrialSourcesModel }
  | { event: "delta"; data: { text: string } }
  | { event: "error"; data: { detail: string } }
  | { event: "done"; data: { llm_ms: number } };

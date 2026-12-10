import { apiUrlData as API_URL } from "~/data/api";
import type {
  AgentChatEventType,
  AgentChunkPreviewModel,
  AgentConfigModel,
  AgentConversationDetailModel,
  AgentConversationModel,
  AgentDashboardModel,
  AgentDataSourceInputModel,
  AgentDataSourceModel,
  AgentDataSourceProbeModel,
  AgentDataSourceProbeRequestModel,
  AgentDocumentChunksModel,
  AgentDocumentPreviewModel,
  AgentDocumentReaderModel,
  AgentDocumentVectorsModel,
  AgentDocumentModel,
  AgentDriveCheckModel,
  AgentDriveInputModel,
  AgentDriveModel,
  AgentDriveSignInModel,
  AgentDriveSignInStatusModel,
  AgentEmbedRequestModel,
  AgentEmbedResultModel,
  AgentKnowledgeBaseInputModel,
  AgentKnowledgeBaseModel,
  AgentKnowledgeBaseUpdateResultModel,
  AgentLlmModelsModel,
  AgentLlmOverrideModel,
  AgentOverviewModel,
  AgentProfileInputModel,
  AgentProfileModel,
  AgentProcessingArtifactKindType,
  AgentProcessingDataModel,
  AgentProviderType,
  AgentRetrievalModel,
  AgentSearchRequestModel,
  AgentUploadResultModel,
} from "~/types";

/**
 * Client cho RAG Studio — mọi endpoint dưới `${API_URL}/api` của server.
 * Lỗi luôn được ném thành `Error` có message đọc được (lấy từ `detail` của server).
 */

const BASE = `${API_URL}/api`;

/** `detail` là chuỗi với lỗi 4xx/5xx, hoặc mảng lỗi validation (422) của FastAPI. */
const responseError = async (res: Response): Promise<Error> => {
  const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  const detail = body?.detail;
  if (typeof detail === "string") return new Error(detail);
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (item as { msg?: unknown }).msg)
      .filter((msg): msg is string => typeof msg === "string");
    if (messages.length > 0) return new Error(messages.join("; "));
  }
  return new Error(res.statusText || `HTTP ${res.status}`);
};

/** fetch tới server; giữ nguyên AbortError để caller phân biệt huỷ với lỗi mạng. */
const request = async (path: string, init?: RequestInit): Promise<Response> => {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { cache: "no-store", ...init });
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    throw new Error(`Cannot reach the server at ${API_URL}`);
  }
  if (!res.ok) throw await responseError(res);
  return res;
};

const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> =>
  (await (await request(path, { signal })).json()) as T;

const sendJson = async <T>(
  method: "POST" | "PATCH",
  path: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> => {
  const res = await request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  return (await res.json()) as T;
};

const remove = async (path: string): Promise<void> => {
  await request(path, { method: "DELETE" });
};

// ======================= Tổng quan =======================

export const agentConfigApi = (signal?: AbortSignal) =>
  getJson<AgentConfigModel>("/config", signal);

export const agentLlmModelsApi = (
  provider: AgentProviderType,
  baseUrl = "",
  signal?: AbortSignal
) => {
  const query = new URLSearchParams({ provider, base_url: baseUrl });
  return getJson<AgentLlmModelsModel>(`/llm-models?${query}`, signal);
};

export const agentOverviewApi = (signal?: AbortSignal) =>
  getJson<AgentOverviewModel>("/overview", signal);

export const agentDashboardApi = (
  days: string,
  model: string,
  signal?: AbortSignal,
) => {
  const query = new URLSearchParams({ days, model });
  return getJson<AgentDashboardModel>(`/dashboard?${query}`, signal);
};

// ======================= Knowledge base =======================

export const kbListApi = (signal?: AbortSignal) =>
  getJson<AgentKnowledgeBaseModel[]>("/knowledge-bases", signal);

export const kbGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentKnowledgeBaseModel>(`/knowledge-bases/${id}`, signal);

export const kbCreateApi = (body: AgentKnowledgeBaseInputModel) =>
  sendJson<AgentKnowledgeBaseModel>("POST", "/knowledge-bases", body);

export const kbUpdateApi = (id: string, body: Partial<AgentKnowledgeBaseInputModel>) =>
  sendJson<AgentKnowledgeBaseUpdateResultModel>("PATCH", `/knowledge-bases/${id}`, body);

export const kbDeleteApi = (id: string) => remove(`/knowledge-bases/${id}`);

export const kbSearchApi = (
  id: string,
  body: AgentSearchRequestModel,
  signal?: AbortSignal
) => sendJson<AgentRetrievalModel>("POST", `/knowledge-bases/${id}/search`, body, signal);

// ======================= Tài liệu =======================

export const documentListApi = (kbId: string, signal?: AbortSignal) =>
  getJson<AgentDocumentModel[]>(`/knowledge-bases/${kbId}/documents`, signal);

export const documentUploadApi = async (
  kbId: string,
  files: File[]
): Promise<AgentUploadResultModel> => {
  const fd = new FormData();
  files.forEach((file) => fd.append("files", file));
  const res = await request(`/knowledge-bases/${kbId}/documents`, { method: "POST", body: fd });
  return (await res.json()) as AgentUploadResultModel;
};

export const documentGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentModel>(`/documents/${id}`, signal);

export const documentProcessingDataApi = (
  id: string,
  kind: AgentProcessingArtifactKindType,
  offset: number,
  signal?: AbortSignal,
) =>
  getJson<AgentProcessingDataModel>(
    `/documents/${id}/processing-data?kind=${kind}&offset=${offset}&limit=5`,
    signal,
  );

export const documentChunksApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentChunksModel>(`/documents/${id}/chunks`, signal);

export const documentVectorsApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentVectorsModel>(`/documents/${id}/vectors`, signal);

/** URL file gốc — mở trong trình duyệt, hoặc tải về khi `download`. */
export const documentFileUrl = (id: string, download = false) =>
  `${BASE}/documents/${id}/file${download ? "?download=true" : ""}`;

export const documentPreviewApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentPreviewModel>(`/documents/${id}/preview`, signal);

export const documentReaderApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentReaderModel>(`/documents/${id}/reader`, signal);

export const documentReindexApi = (id: string) =>
  sendJson<AgentDocumentModel>("POST", `/documents/${id}/reindex`, {});

export const documentDeleteApi = (id: string) => remove(`/documents/${id}`);

// ======================= Agent =======================

export const agentListApi = (signal?: AbortSignal) =>
  getJson<AgentProfileModel[]>("/agents", signal);

export const agentGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentProfileModel>(`/agents/${id}`, signal);

export const agentCreateApi = (body: AgentProfileInputModel) =>
  sendJson<AgentProfileModel>("POST", "/agents", body);

export const agentUpdateApi = (id: string, body: Partial<AgentProfileInputModel>) =>
  sendJson<AgentProfileModel>("PATCH", `/agents/${id}`, body);

export const agentDeleteApi = (id: string) => remove(`/agents/${id}`);

/** URL đầy đủ của endpoint ask — hiện trong phần "Tích hợp" của agent. */
export const agentAskUrl = (id: string) => `${BASE}/agents/${id}/ask`;

// ======================= Data source =======================

export const dataSourceListApi = (signal?: AbortSignal) =>
  getJson<AgentDataSourceModel[]>("/data-sources", signal);

export const dataSourceGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDataSourceModel>(`/data-sources/${id}`, signal);

export const dataSourceProbeApi = (body: AgentDataSourceProbeRequestModel, signal?: AbortSignal) =>
  sendJson<AgentDataSourceProbeModel>("POST", "/data-sources/probe", body, signal);

export const dataSourceCreateApi = (body: AgentDataSourceInputModel) =>
  sendJson<AgentDataSourceModel>("POST", "/data-sources", body);

export const dataSourceUpdateApi = (id: string, body: Partial<AgentDataSourceInputModel>) =>
  sendJson<AgentDataSourceModel>("PATCH", `/data-sources/${id}`, body);

export const dataSourceRefreshSchemaApi = (id: string) =>
  sendJson<AgentDataSourceModel>("POST", `/data-sources/${id}/refresh-schema`, {});

export const dataSourceDeleteApi = (id: string) => remove(`/data-sources/${id}`);

// ======================= Drive =======================

export const driveListApi = (signal?: AbortSignal) =>
  getJson<AgentDriveModel[]>("/drives", signal);

export const driveGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDriveModel>(`/drives/${id}`, signal);

export const driveCreateApi = (body: AgentDriveInputModel) =>
  sendJson<AgentDriveModel>("POST", "/drives", body);

export const driveUpdateApi = (id: string, body: Partial<AgentDriveInputModel>) =>
  sendJson<AgentDriveModel>("PATCH", `/drives/${id}`, body);

export const driveDeleteApi = (id: string) => remove(`/drives/${id}`);

export const driveSignInApi = (id: string) =>
  sendJson<AgentDriveSignInModel>("POST", `/drives/${id}/sign-in`, {});

export const driveSignInPollApi = (id: string) =>
  sendJson<AgentDriveSignInStatusModel>("POST", `/drives/${id}/sign-in/poll`, {});

export const driveCheckApi = (id: string, url: string) =>
  sendJson<AgentDriveCheckModel>("POST", `/drives/${id}/check`, { url });

// ======================= Hội thoại =======================

export const conversationListApi = (agentId?: string, signal?: AbortSignal) =>
  getJson<AgentConversationModel[]>(
    agentId ? `/conversations?agent_id=${agentId}` : "/conversations",
    signal
  );

export const conversationCreateApi = (agentId: string) =>
  sendJson<AgentConversationModel>("POST", "/conversations", { agent_id: agentId });

export const conversationGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentConversationDetailModel>(`/conversations/${id}`, signal);

export const conversationRenameApi = (id: string, title: string) =>
  sendJson<AgentConversationModel>("PATCH", `/conversations/${id}`, { title });

export const conversationDeleteApi = (id: string) => remove(`/conversations/${id}`);

/** Một khối SSE: các dòng `event: x` và `data: {...}`, kết thúc bằng dòng trống. */
const parseSseBlock = (block: string): AgentChatEventType | null => {
  let event = "message";
  const data: string[] = [];
  block.split("\n").forEach((line) => {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  });
  if (data.length === 0) return null;
  // Server chỉ phát các event đã khai báo trong AgentChatEventType.
  return { event, data: JSON.parse(data.join("\n")) } as AgentChatEventType;
};

/**
 * Gửi câu hỏi và đọc Server-Sent Events từ body của POST
 * (EventSource của trình duyệt chỉ hỗ trợ GET nên tự parse stream).
 */
export const conversationSendApi = async (
  id: string,
  content: string,
  onEvent: (event: AgentChatEventType) => void,
  signal?: AbortSignal,
  /** Đổi LLM cho riêng câu hỏi này; bỏ trống = LLM của agent. */
  llm?: AgentLlmOverrideModel | null
): Promise<void> => {
  const res = await request(`/conversations/${id}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, ...(llm ?? {}) }),
    signal,
  });
  if (!res.body) throw new Error("This browser cannot read streams");

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const event = parseSseBlock(buffer.slice(0, boundary));
      if (event) onEvent(event);
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");
    }
  }
};

// ======================= Lab =======================

export const labChunkPreviewApi = async (
  file: File,
  chunkSize: number,
  chunkOverlap: number,
  signal?: AbortSignal
): Promise<AgentChunkPreviewModel> => {
  const fd = new FormData();
  fd.append("file", file);
  const query = new URLSearchParams({
    chunk_size: String(chunkSize),
    chunk_overlap: String(chunkOverlap),
  });
  const res = await request(`/chunk-preview?${query}`, { method: "POST", body: fd, signal });
  return (await res.json()) as AgentChunkPreviewModel;
};

export const labEmbedApi = (body: AgentEmbedRequestModel, signal?: AbortSignal) =>
  sendJson<AgentEmbedResultModel>("POST", "/embed", body, signal);

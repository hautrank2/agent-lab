import { apiUrlData as API_URL } from "~/data/api";
import { streamAgUi } from "~/lib/ag-ui";
import { getAuthToken, setAuthToken } from "~/lib/auth-token";
import type {
  AgentChatEventType,
  AgentChunkInfoModel,
  AgentChunkPreviewModel,
  AgentConfigModel,
  AgentConversationDetailModel,
  AgentConversationModel,
  AgentDashboardModel,
  AgentDataSourceInputModel,
  AgentDataSourceModel,
  AgentDataSourceProbeModel,
  AgentDataSourceProbeRequestModel,
  AgentDataSourceToolInputModel,
  AgentDataSourceToolTestModel,
  AgentToolCallModel,
  AgentDocumentChunksModel,
  AgentDocumentPreviewModel,
  AgentDocumentReaderModel,
  AgentDocumentVectorsModel,
  AgentDocumentModel,
  AgentUrlBatchCreateModel,
  AgentUrlDiscoverRequestModel,
  AgentUrlDiscoverResultModel,
  AgentUrlDocumentCreateModel,
  AgentUrlSyncResultModel,
  AgentDriveCheckModel,
  AgentDriveInputModel,
  AgentDriveModel,
  AgentDriveSignInModel,
  AgentDriveSignInStatusModel,
  AgentEmbedInputModel,
  AgentEmbedModel,
  AgentEmbedRequestModel,
  AgentEmbedResultModel,
  AgentGuestAskRequestModel,
  AgentGuestChunkRequestModel,
  AgentGuestEventType,
  AgentGuestPlaygroundModel,
  AgentKnowledgeBaseInputModel,
  AgentKnowledgeBaseModel,
  AgentLabelModel,
  AgentKnowledgeBaseUpdateResultModel,
  AgentLlmModelsModel,
  AgentLlmOverrideModel,
  AgentLoginRequestModel,
  AgentLoginResultModel,
  AgentOverviewModel,
  AgentOwnerScopeType,
  AgentPasswordChangeModel,
  AgentProfileInputModel,
  AgentProfileModel,
  AgentProcessingArtifactKindType,
  AgentProcessingDataModel,
  AgentProviderType,
  AgentRetrievalModel,
  AgentScoringCaseDetailModel,
  AgentScoringCaseListModel,
  AgentScoringCaseModel,
  AgentScoringDatasetModel,
  AgentScoringEvaluationCreateModel,
  AgentScoringJudgeModel,
  AgentScoringReportFormatType,
  AgentScoringResultModel,
  AgentScoringRunCreateModel,
  AgentScoringRunDetailModel,
  AgentScoringRunModel,
  AgentScoringStatsModel,
  AgentScoringTestcaseInputModel,
  AgentSearchRequestModel,
  AgentSyncHookModel,
  AgentTrialEventType,
  AgentTrialMessageModel,
  AgentUploadResultModel,
  AgentUserModel,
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

/**
 * fetch tới server kèm token Bearer; giữ nguyên AbortError để caller phân biệt huỷ
 * với lỗi mạng. Server trả 401 (token hết hạn / bị thu hồi) thì xoá token để giao
 * diện quay về màn đăng nhập.
 */
const request = async (path: string, init?: RequestInit): Promise<Response> => {
  const headers = new Headers(init?.headers);
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { cache: "no-store", ...init, headers });
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    throw new Error(`Cannot reach the server at ${API_URL}`);
  }
  if (res.status === 401 && token) setAuthToken(null);
  if (!res.ok) throw await responseError(res);
  return res;
};

const getJson = async <T>(path: string, signal?: AbortSignal): Promise<T> =>
  (await (await request(path, { signal })).json()) as T;

const sendJson = async <T>(
  method: "POST" | "PATCH" | "PUT",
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

// ======================= Xác thực =======================

export const authLoginApi = (body: AgentLoginRequestModel) =>
  sendJson<AgentLoginResultModel>("POST", "/auth/login", body);

export const authMeApi = (signal?: AbortSignal) =>
  getJson<AgentUserModel>("/auth/me", signal);

export const authLogoutApi = () =>
  request("/auth/logout", { method: "POST" }).then(() => undefined);

export const authChangePasswordApi = (body: AgentPasswordChangeModel) =>
  sendJson<AgentUserModel>("POST", "/auth/change-password", body);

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

// ======================= Scoring =======================

export const scoringDatasetListApi = (signal?: AbortSignal) =>
  getJson<AgentScoringDatasetModel[]>("/scoring/datasets", signal);

export const scoringEvaluationCreateApi = (body: AgentScoringEvaluationCreateModel) =>
  sendJson<AgentScoringDatasetModel>("POST", "/scoring/evaluations", body);

export const scoringEvaluationUpdateApi = (id: string, body: AgentScoringJudgeModel) =>
  sendJson<AgentScoringDatasetModel>("PATCH", `/scoring/evaluations/${id}`, body);

export const scoringEvaluationDeleteApi = (id: string) => remove(`/scoring/evaluations/${id}`);

export const scoringTestcaseCreateApi = (
  evaluationId: string,
  body: AgentScoringTestcaseInputModel,
) =>
  sendJson<AgentScoringCaseModel>(
    "POST",
    `/scoring/evaluations/${evaluationId}/testcases`,
    body,
  );

/** CSV có cột `question`, `expected` và (không bắt buộc) `group`. */
export const scoringTestcaseImportApi = async (
  evaluationId: string,
  file: File,
): Promise<{ added: number }> => {
  const fd = new FormData();
  fd.append("file", file);
  const res = await request(`/scoring/evaluations/${evaluationId}/testcases/import`, {
    method: "POST",
    body: fd,
  });
  return (await res.json()) as { added: number };
};

/** Câu đã có trong một run thì thành bản mới, id trả về khác id cũ. */
export const scoringTestcaseUpdateApi = (id: string, body: AgentScoringTestcaseInputModel) =>
  sendJson<AgentScoringCaseModel>("PUT", `/scoring/testcases/${id}`, body);

export const scoringTestcaseDeleteApi = (id: string) => remove(`/scoring/testcases/${id}`);

export const scoringCaseListApi = (datasetId: string, signal?: AbortSignal) =>
  getJson<AgentScoringCaseListModel>(`/scoring/datasets/${datasetId}/cases`, signal);

export const scoringCaseGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentScoringCaseDetailModel>(`/scoring/cases/${id}`, signal);

/** Kết quả mới nhất của mỗi testcase đã chạy hoặc đang chờ trong một bộ đề. */
export const scoringResultsApi = (datasetId: string, signal?: AbortSignal) =>
  getJson<AgentScoringResultModel[]>(`/scoring/datasets/${datasetId}/results`, signal);

/** Các run đã chạy của một bộ đề, gộp theo agent + model. */
export const scoringStatsApi = (datasetId: string, signal?: AbortSignal) =>
  getJson<AgentScoringStatsModel[]>(`/scoring/datasets/${datasetId}/stats`, signal);

export const scoringRunListApi = (signal?: AbortSignal) =>
  getJson<AgentScoringRunModel[]>("/scoring/runs", signal);

export const scoringRunGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentScoringRunDetailModel>(`/scoring/runs/${id}`, signal);

export const scoringRunCreateApi = (body: AgentScoringRunCreateModel) =>
  sendJson<AgentScoringRunModel>("POST", "/scoring/runs", body);

/** Tải báo cáo của một run về máy. */
export const scoringRunReportApi = async (
  id: string,
  format: AgentScoringReportFormatType,
  filename: string,
): Promise<void> => {
  const res = await request(`/scoring/runs/${id}/report?format=${format}`);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const scoringRunStopApi = (id: string) =>
  sendJson<AgentScoringRunModel>("POST", `/scoring/runs/${id}/stop`, {});

export const scoringRunResumeApi = (id: string) =>
  sendJson<AgentScoringRunModel>("POST", `/scoring/runs/${id}/resume`, {});

// ======================= Knowledge base =======================

/** `scope`: "mine" = của tôi (mặc định), "all" = của mọi người. */
export const kbListApi = (
  signal?: AbortSignal,
  scope: AgentOwnerScopeType = "mine",
) => getJson<AgentKnowledgeBaseModel[]>(`/knowledge-bases?scope=${scope}`, signal);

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

export const documentAddUrlApi = (kbId: string, body: AgentUrlDocumentCreateModel) =>
  sendJson<AgentDocumentModel>("POST", `/knowledge-bases/${kbId}/documents/url`, body);

export const documentDiscoverUrlsApi = (
  kbId: string,
  body: AgentUrlDiscoverRequestModel,
) =>
  sendJson<AgentUrlDiscoverResultModel>(
    "POST",
    `/knowledge-bases/${kbId}/documents/url/discover`,
    body,
  );

export const documentAddUrlBatchApi = (
  kbId: string,
  body: AgentUrlBatchCreateModel,
) =>
  sendJson<AgentUploadResultModel>(
    "POST",
    `/knowledge-bases/${kbId}/documents/url/batch`,
    body,
  );

export const documentSyncApi = (id: string) =>
  sendJson<AgentUrlSyncResultModel>("POST", `/documents/${id}/sync`, {});

export const kbSyncHookCreateApi = (kbId: string) =>
  sendJson<AgentSyncHookModel>("POST", `/knowledge-bases/${kbId}/sync-hook`, {});

export const kbSyncHookDeleteApi = (kbId: string) => remove(`/knowledge-bases/${kbId}/sync-hook`);

/** URL đầy đủ của webhook sync (path trả về từ server đã gồm `/api`). */
export const kbSyncHookUrl = (path: string) => `${API_URL}${path}`;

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

/**
 * File gốc dưới dạng object URL (blob). Link thường không gửi được header
 * Authorization nên tải bằng fetch; caller gọi `URL.revokeObjectURL` khi xong.
 */
export const documentFileBlobUrlApi = async (
  id: string,
  signal?: AbortSignal,
): Promise<string> => {
  const res = await request(`/documents/${id}/file`, { signal });
  return URL.createObjectURL(await res.blob());
};

/** Mở file gốc ở tab mới, hoặc tải về với tên `filename`. */
export const documentFileOpenApi = async (
  id: string,
  filename: string,
  download = false,
): Promise<void> => {
  // Mở tab ngay trong lúc click để trình duyệt không chặn popup, rồi mới gán URL.
  const tab = download ? null : window.open("", "_blank");
  try {
    const url = await documentFileBlobUrlApi(id);
    if (tab) {
      tab.location.href = url;
    } else {
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
    }
    // Tab mới cần thời gian tải blob trước khi thu hồi URL.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
};

export const documentPreviewApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentPreviewModel>(`/documents/${id}/preview`, signal);

export const documentReaderApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentDocumentReaderModel>(`/documents/${id}/reader`, signal);

export const documentReindexApi = (id: string) =>
  sendJson<AgentDocumentModel>("POST", `/documents/${id}/reindex`, {});

export const documentDeleteApi = (id: string) => remove(`/documents/${id}`);

// ======================= Agent =======================

/** `scope`: "mine" = của tôi (mặc định), "all" = của mọi người. */
export const agentListApi = (
  signal?: AbortSignal,
  scope: AgentOwnerScopeType = "mine",
) => getJson<AgentProfileModel[]>(`/agents?scope=${scope}`, signal);

export const agentGetApi = (id: string, signal?: AbortSignal) =>
  getJson<AgentProfileModel>(`/agents/${id}`, signal);

export const agentCreateApi = (body: AgentProfileInputModel) =>
  sendJson<AgentProfileModel>("POST", "/agents", body);

export const agentUpdateApi = (id: string, body: Partial<AgentProfileInputModel>) =>
  sendJson<AgentProfileModel>("PATCH", `/agents/${id}`, body);

export const agentDeleteApi = (id: string) => remove(`/agents/${id}`);

export const labelListApi = (signal?: AbortSignal) =>
  getJson<AgentLabelModel[]>("/agent-labels", signal);

export const labelCreateApi = (title: string) =>
  sendJson<AgentLabelModel>("POST", "/agent-labels", { title });

export const labelRenameApi = (id: string, title: string) =>
  sendJson<AgentLabelModel>("PATCH", `/agent-labels/${id}`, { title });

export const labelDeleteApi = (id: string) => remove(`/agent-labels/${id}`);

/** URL đầy đủ của endpoint ask — hiện trong phần "Tích hợp" của agent. */
export const agentAskUrl = (id: string) => `${BASE}/agents/${id}/ask`;

export const embedListApi = (agentId: string, signal?: AbortSignal) =>
  getJson<AgentEmbedModel[]>(`/agents/${agentId}/embeds`, signal);

export const embedCreateApi = (agentId: string, body: AgentEmbedInputModel) =>
  sendJson<AgentEmbedModel>("POST", `/agents/${agentId}/embeds`, body);

export const embedUpdateApi = (id: string, body: Partial<AgentEmbedInputModel>) =>
  sendJson<AgentEmbedModel>("PATCH", `/embeds/${id}`, body);

export const embedDeleteApi = (id: string) => remove(`/embeds/${id}`);

/** Script widget public — website khác nhúng bằng `<script src=… data-key="pk_…">`. */
export const embedWidgetUrl = `${BASE}/public/widget.js`;

// ======================= Data source =======================

/** `scope`: "mine" = của tôi (mặc định), "all" = của mọi người. */
export const dataSourceListApi = (
  signal?: AbortSignal,
  scope: AgentOwnerScopeType = "mine",
) => getJson<AgentDataSourceModel[]>(`/data-sources?scope=${scope}`, signal);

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

export const dataSourceToolCreateApi = (id: string, body: AgentDataSourceToolInputModel) =>
  sendJson<AgentDataSourceModel>("POST", `/data-sources/${id}/tools`, body);

export const dataSourceToolUpdateApi = (
  id: string,
  toolId: string,
  body: AgentDataSourceToolInputModel
) => sendJson<AgentDataSourceModel>("PUT", `/data-sources/${id}/tools/${toolId}`, body);

export const dataSourceToolDeleteApi = async (id: string, toolId: string) => {
  const res = await request(`/data-sources/${id}/tools/${toolId}`, { method: "DELETE" });
  return (await res.json()) as AgentDataSourceModel;
};

/** Chạy thử tool chưa lưu; lỗi truy vấn nằm ở `error` của kết quả. */
export const dataSourceToolTestApi = (id: string, body: AgentDataSourceToolTestModel) =>
  sendJson<AgentToolCallModel>("POST", `/data-sources/${id}/tools/test`, body);

// ======================= Drive =======================

/** `scope`: "mine" = của tôi (mặc định), "all" = của mọi người. */
export const driveListApi = (
  signal?: AbortSignal,
  scope: AgentOwnerScopeType = "mine",
) => getJson<AgentDriveModel[]>(`/drives?scope=${scope}`, signal);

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

/** Gửi câu hỏi qua AG-UI, giữ các update và giao diện QA hiện có. */
export const conversationSendApi = async (
  id: string,
  content: string,
  onEvent: (event: AgentChatEventType) => void,
  signal?: AbortSignal,
  /** Đổi LLM cho riêng câu hỏi này; bỏ trống = LLM của agent. */
  llm?: AgentLlmOverrideModel | null,
): Promise<void> => {
  const path = `/conversations/${id}/ag-ui`;
  await streamAgUi(
    `${BASE}${path}`,
    id,
    content,
    onEvent,
    (_url, init) => request(path, init),
    signal,
    llm,
  );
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

// ======================= Guest playground (không cần đăng nhập) =======================

export const guestPlaygroundApi = (signal?: AbortSignal) =>
  getJson<AgentGuestPlaygroundModel>("/public/playground", signal);

export const guestChunksApi = async (
  body: AgentGuestChunkRequestModel,
  signal?: AbortSignal,
): Promise<AgentChunkInfoModel[]> => {
  const result = await sendJson<{ chunks: AgentChunkInfoModel[] }>(
    "POST",
    "/public/playground/chunks",
    body,
    signal,
  );
  return result.chunks;
};

/** POST rồi đọc SSE; stream đứt trước event `done` / `error` thì ném lỗi. */
const streamGuest = async <T extends { event: string }>(
  path: string,
  body: unknown,
  onEvent: (event: T) => void,
  signal?: AbortSignal,
): Promise<void> => {
  const res = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.body) throw new Error("The server sent an empty answer");

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let ended = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      const match = /^event: (\w+)\ndata: (.*)$/.exec(block);
      if (!match) continue;
      ended = ended || match[1] === "done" || match[1] === "error";
      onEvent({ event: match[1], data: JSON.parse(match[2]) } as unknown as T);
    }
  }
  if (!ended) throw new Error("The answer was interrupted. Please try again.");
};

/** Hỏi trên văn bản của khách: xếp hạng chunk rồi stream câu trả lời. */
export const guestAskApi = (
  body: AgentGuestAskRequestModel,
  onEvent: (event: AgentGuestEventType) => void,
  signal?: AbortSignal,
) => streamGuest("/public/playground/ask", body, onEvent, signal);

/** Chat thử ở `/trial`; server không lưu hội thoại. */
export const trialSendApi = (
  body: AgentTrialMessageModel,
  onEvent: (event: AgentTrialEventType) => void,
  signal?: AbortSignal,
) => streamGuest("/public/trial/messages", body, onEvent, signal);

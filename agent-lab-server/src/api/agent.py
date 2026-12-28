"""Endpoint RAG Studio — knowledge base, agent, hội thoại, Lab.

Prefix /api được thêm ở api/__init__.py -> /api/...

Mọi endpoint dùng `def` (không phải `async def`): embedding chạy CPU nặng và
pymongo là driver đồng bộ — FastAPI chạy hàm `def` trong threadpool nên không
chặn event loop.

Lỗi được chuẩn hoá thành JSON `{ "detail": ... }`:
400 dữ liệu sai · 403 tính năng tắt trên server · 404 không tồn tại · 502 LLM báo lỗi ·
503 chưa cấu hình / mất kết nối MongoDB.
"""

import html
from urllib.parse import quote

from ag_ui import core as ag_ui_core
from fastapi import APIRouter, File, Query, Response, UploadFile
from fastapi.responses import HTMLResponse, StreamingResponse

from api import common
from schemas import (
    AgentAskRequestModel,
    AgentAskResultModel,
    AgentChunkPreviewModel,
    AgentConfigModel,
    AgentDashboardModel,
    AgentConversationCreateModel,
    AgentConversationDetailModel,
    AgentConversationModel,
    AgentConversationUpdateModel,
    AgentDriveCheckModel,
    AgentDriveCheckRequestModel,
    AgentDriveCreateModel,
    AgentDriveModel,
    AgentDriveSignInModel,
    AgentDriveSignInStatusModel,
    AgentDriveUpdateModel,
    AgentDataSourceCreateModel,
    AgentDataSourceModel,
    AgentDataSourceToolInputModel,
    AgentDataSourceToolTestModel,
    AgentToolCallModel,
    AgentDataSourceProbeModel,
    AgentDataSourceProbeRequestModel,
    AgentDataSourceUpdateModel,
    AgentDocumentChunksModel,
    AgentDocumentVectorsModel,
    AgentDocumentPreviewModel,
    AgentDocumentReaderModel,
    AgentDocumentModel,
    AgentEmbedCreateModel,
    AgentEmbedModel,
    AgentEmbedRequestModel,
    AgentEmbedUpdateModel,
    AgentEmbedResultModel,
    AgentKnowledgeBaseCreateModel,
    AgentKnowledgeBaseModel,
    AgentLabelInputModel,
    AgentLabelModel,
    AgentKnowledgeBaseUpdateModel,
    AgentKnowledgeBaseUpdateResultModel,
    AgentLlmModelsModel,
    AgentLlmProviderEnum,
    AgentMessageCreateModel,
    AgentOverviewModel,
    AgentOwnerScopeEnum,
    AgentProfileCreateModel,
    AgentProfileModel,
    AgentProfileUpdateModel,
    AgentProcessingArtifactKindType,
    AgentProcessingDataModel,
    AgentRetrievalModel,
    AgentSearchRequestModel,
    AgentSyncHookModel,
    AgentUploadResultModel,
    AgentUrlBatchCreateModel,
    AgentUrlDiscoverRequestModel,
    AgentUrlDiscoverResultModel,
    AgentUrlDocumentCreateModel,
    AgentUrlSyncResultModel,
)
from service.rag import chat as agent_chat
from service.rag import ag_ui as agent_ag_ui
from service import config as agent_config
from service import dashboard as agent_dashboard
from service import embeds as agent_embeds
from service import data_sources as agent_data_sources
from service import drives as agent_drives
from service import kb as agent_kb
from service import reader as agent_reader
from service import lab as agent_lab
from service import labels as agent_labels
from service import llm as agent_llm
from service import profiles as agent_profiles
from service import processing as agent_processing
from service import url_crawler as agent_url_crawler
from service import url_documents as agent_url_documents

router = APIRouter(tags=["agent"], responses=common.ERROR_RESPONSES)


# ======================= Tổng quan =======================


@router.get("/config", response_model=AgentConfigModel)
def config_endpoint() -> AgentConfigModel:
    """Model embedding, provider LLM (đã có key chưa), trạng thái MongoDB, giới hạn upload."""
    return common.run(agent_config.config)


@router.get("/llm-models", response_model=AgentLlmModelsModel)
def llm_models_endpoint(
    provider: AgentLlmProviderEnum = Query(AgentLlmProviderEnum.ollama),
    base_url: str = Query(
        "", max_length=500, description="Bắt buộc khi provider = custom"
    ),
) -> AgentLlmModelsModel:
    """
    Model chat đang có trên server LLM: Ollama / LLM ngoài hỏi thẳng GET <url>/models,
    provider cloud trả danh sách gợi ý. Lỗi kết nối nằm trong `error`, không trả 5xx.
    """
    return common.run(agent_llm.list_models, provider, base_url)


@router.get("/overview", response_model=AgentOverviewModel)
def overview_endpoint() -> AgentOverviewModel:
    """Trạng thái DB + số lượng kho / tài liệu / chunk / agent / hội thoại."""
    return common.run(agent_config.overview)


@router.get("/dashboard", response_model=AgentDashboardModel)
def dashboard_endpoint(
    days: int = Query(30, ge=0, le=3650),
    model: str = Query("", max_length=500),
) -> AgentDashboardModel:
    """Hiệu suất Q&A; days=0 lấy toàn bộ, model có dạng provider/model."""
    return common.run(agent_dashboard.dashboard, days, model)


# ======================= Knowledge base =======================


@router.get("/knowledge-bases", response_model=list[AgentKnowledgeBaseModel])
def list_kbs_endpoint(
    scope: AgentOwnerScopeEnum = Query(
        AgentOwnerScopeEnum.mine, description="mine = của tôi (mặc định), all = của mọi người"
    ),
) -> list[AgentKnowledgeBaseModel]:
    """Liệt kê các kho tài liệu."""
    return common.run(agent_kb.list_kbs, scope)


@router.post(
    "/knowledge-bases", response_model=AgentKnowledgeBaseModel, status_code=201
)
def create_kb_endpoint(body: AgentKnowledgeBaseCreateModel) -> AgentKnowledgeBaseModel:
    """Tạo kho. Model embedding + cách chia chunk áp dụng cho mọi tài liệu trong kho."""
    return common.run(agent_kb.create_kb, body)


@router.get("/knowledge-bases/{kb_id}", response_model=AgentKnowledgeBaseModel)
def get_kb_endpoint(kb_id: str) -> AgentKnowledgeBaseModel:
    """Đọc thông tin một kho tài liệu."""
    return common.run(agent_kb.get_kb, kb_id)


@router.patch(
    "/knowledge-bases/{kb_id}", response_model=AgentKnowledgeBaseUpdateResultModel
)
def update_kb_endpoint(
    kb_id: str, body: AgentKnowledgeBaseUpdateModel
) -> AgentKnowledgeBaseUpdateResultModel:
    """Đổi `embedding_model` / `chunk_size` / `chunk_overlap` → mọi tài liệu được xử lý lại."""
    return common.run(agent_kb.update_kb, kb_id, body)


@router.delete("/knowledge-bases/{kb_id}", status_code=204)
def delete_kb_endpoint(kb_id: str) -> Response:
    """Xoá kho cùng tài liệu, chunk, file gốc; gỡ kho khỏi các agent đang dùng."""
    common.run(agent_kb.delete_kb, kb_id)
    return Response(status_code=204)


@router.post("/knowledge-bases/{kb_id}/search", response_model=AgentRetrievalModel)
def search_kb_endpoint(
    kb_id: str, body: AgentSearchRequestModel
) -> AgentRetrievalModel:
    """Thử Retrieval trong một kho — không gọi LLM."""
    return common.run(agent_kb.search_kb, kb_id, body)


# ======================= Tài liệu =======================


@router.get(
    "/knowledge-bases/{kb_id}/documents", response_model=list[AgentDocumentModel]
)
def list_documents_endpoint(kb_id: str) -> list[AgentDocumentModel]:
    """Liệt kê tài liệu và trạng thái xử lý trong kho."""
    return common.run(agent_kb.list_documents, kb_id)


@router.post(
    "/knowledge-bases/{kb_id}/documents",
    response_model=AgentUploadResultModel,
    status_code=202,
)
def upload_documents_endpoint(
    kb_id: str,
    files: list[UploadFile] = File(
        ..., description="One or more pdf / docx / xlsx / txt / md files"
    ),
) -> AgentUploadResultModel:
    """
    Nhận file và trả về ngay (202). Tách chữ / chia chunk / embedding chạy nền —
    hỏi lại danh sách tài liệu để theo dõi `status`.
    """
    return common.run(agent_kb.upload_documents, kb_id, common.read_uploads(files))


@router.post(
    "/knowledge-bases/{kb_id}/documents/url",
    response_model=AgentDocumentModel,
    status_code=202,
)
def add_url_document_endpoint(
    kb_id: str, body: AgentUrlDocumentCreateModel
) -> AgentDocumentModel:
    """
    Tải một URL (https) — file tài liệu hoặc trang web HTML — và thêm thành tài liệu
    của kho; xử lý nền như upload. Sau này bấm Sync (`POST /documents/{id}/sync`) để tải lại.
    """
    return common.run(agent_url_documents.add_url_document, kb_id, body)


@router.post(
    "/knowledge-bases/{kb_id}/documents/url/discover",
    response_model=AgentUrlDiscoverResultModel,
)
def discover_url_documents_endpoint(
    kb_id: str, body: AgentUrlDiscoverRequestModel
) -> AgentUrlDiscoverResultModel:
    """
    Quét danh sách subpath thuộc một URL website (sitemap.xml + link HTML cùng prefix)
    để người dùng xem trước và chọn trước khi nạp hàng loạt.
    """
    return common.run(agent_url_crawler.discover_urls, kb_id, body)


@router.post(
    "/knowledge-bases/{kb_id}/documents/url/batch",
    response_model=AgentUploadResultModel,
    status_code=202,
)
def add_url_batch_endpoint(
    kb_id: str, body: AgentUrlBatchCreateModel
) -> AgentUploadResultModel:
    """
    Nạp hàng loạt nhiều URL đã chọn vào kho; mỗi URL tạo một tài liệu độc lập chạy nền.
    URL lỗi hoặc trùng nội dung được liệt kê trong `skipped`.
    """
    return common.run(agent_url_crawler.add_url_batch, kb_id, body)


@router.post(
    "/knowledge-bases/{kb_id}/sync-hook", response_model=AgentSyncHookModel, status_code=201
)
def create_sync_hook_endpoint(kb_id: str) -> AgentSyncHookModel:
    """
    Tạo (hoặc đổi) secret webhook sync của kho; secret chỉ hiện một lần.
    Gọi `POST /api/public/kb-sync/<secret>` để sync mọi tài liệu URL của kho.
    """
    return common.run(agent_url_documents.create_sync_hook, kb_id)


@router.delete("/knowledge-bases/{kb_id}/sync-hook", status_code=204)
def delete_sync_hook_endpoint(kb_id: str) -> Response:
    """Tắt webhook sync của kho."""
    common.run(agent_url_documents.delete_sync_hook, kb_id)
    return Response(status_code=204)


@router.post("/documents/{document_id}/sync", response_model=AgentUrlSyncResultModel)
def sync_document_endpoint(document_id: str) -> AgentUrlSyncResultModel:
    """Tải lại URL của tài liệu; nội dung đổi thì xử lý lại, không đổi thì bỏ qua."""
    return common.run(agent_url_documents.sync_document, document_id)


@router.get("/documents/{document_id}", response_model=AgentDocumentModel)
def get_document_endpoint(document_id: str) -> AgentDocumentModel:
    """Trạng thái và từng bước xử lý nền, không đọc lại file gốc."""
    return common.run(agent_kb.get_document, document_id)


@router.get("/documents/{document_id}/chunks", response_model=AgentDocumentChunksModel)
def document_chunks_endpoint(document_id: str) -> AgentDocumentChunksModel:
    """Mọi chunk của tài liệu — đúng các đoạn được embedding và đưa vào prompt."""
    return common.run(agent_kb.document_chunks, document_id)


@router.get("/documents/{document_id}/processing-data", response_model=AgentProcessingDataModel)
def document_processing_data_endpoint(
    document_id: str,
    kind: AgentProcessingArtifactKindType = "sections",
    offset: int = Query(0, ge=0),
    limit: int = Query(5, ge=1, le=20),
) -> AgentProcessingDataModel:
    """Sections, chunks and full vectors, including outputs created during processing."""
    return common.run(agent_processing.processing_data, document_id, kind, offset, limit)


@router.get(
    "/documents/{document_id}/file",
    response_class=Response,
    responses={200: {"content": {"application/octet-stream": {}}}},
)
def document_file_endpoint(
    document_id: str,
    download: bool = Query(False, description="true = tải về thay vì mở trong trình duyệt"),
) -> Response:
    """File gốc đúng như đã upload (đọc từ storage: ổ đĩa hoặc Cloudflare R2)."""
    file = common.run(agent_kb.document_file, document_id)
    disposition = "attachment" if download else "inline"
    return Response(
        content=file.raw,
        media_type=file.content_type,
        headers={
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(file.filename)}",
            "Cache-Control": "private, max-age=300",
        },
    )


@router.get(
    "/documents/{document_id}/preview", response_model=AgentDocumentPreviewModel
)
def document_preview_endpoint(document_id: str) -> AgentDocumentPreviewModel:
    """Bản xem trước file gốc cho giao diện: cấu trúc DOCX, sheet XLSX, chữ TXT / MD."""
    return common.run(agent_kb.document_preview, document_id)


@router.get(
    "/documents/{document_id}/reader", response_model=AgentDocumentReaderModel
)
def document_reader_endpoint(document_id: str) -> AgentDocumentReaderModel:
    """Chữ đã tách của từng trang / sheet, kèm vùng `[start, end)` của từng chunk."""
    return common.run(agent_reader.document_reader, document_id)


@router.get(
    "/documents/{document_id}/vectors", response_model=AgentDocumentVectorsModel
)
def document_vectors_endpoint(document_id: str) -> AgentDocumentVectorsModel:
    """Toàn bộ vector của tài liệu (số chunk × dim), làm tròn 5 chữ số thập phân."""
    return common.run(agent_kb.document_vectors, document_id)


@router.post(
    "/documents/{document_id}/reindex",
    response_model=AgentDocumentModel,
    status_code=202,
)
def reindex_document_endpoint(document_id: str) -> AgentDocumentModel:
    """Xử lý lại tài liệu từ file gốc với cấu hình hiện tại của kho."""
    return common.run(agent_kb.reindex_document, document_id)


@router.delete("/documents/{document_id}", status_code=204)
def delete_document_endpoint(document_id: str) -> Response:
    """Xoá tài liệu, chunk và file gốc."""
    common.run(agent_kb.delete_document, document_id)
    return Response(status_code=204)


# ======================= Agent =======================


@router.get("/agent-labels", response_model=list[AgentLabelModel])
def list_labels_endpoint() -> list[AgentLabelModel]:
    """Label của tôi kèm số agent đang gắn."""
    return common.run(agent_labels.list_labels)


@router.post("/agent-labels", response_model=AgentLabelModel, status_code=201)
def create_label_endpoint(body: AgentLabelInputModel) -> AgentLabelModel:
    """Tạo label; id sinh từ title, vd "Used to score" → `used_to_score`."""
    return common.run(agent_labels.create_label, body)


@router.patch("/agent-labels/{label_id}", response_model=AgentLabelModel)
def rename_label_endpoint(label_id: str, body: AgentLabelInputModel) -> AgentLabelModel:
    """Đổi title, giữ nguyên id."""
    return common.run(agent_labels.rename_label, label_id, body)


@router.delete("/agent-labels/{label_id}", status_code=204)
def delete_label_endpoint(label_id: str) -> Response:
    """Xoá label và gỡ khỏi các agent đang gắn."""
    common.run(agent_labels.delete_label, label_id)
    return Response(status_code=204)


@router.get("/agents", response_model=list[AgentProfileModel])
def list_agents_endpoint(
    scope: AgentOwnerScopeEnum = Query(
        AgentOwnerScopeEnum.mine, description="mine = của tôi (mặc định), all = của mọi người"
    ),
    label: list[str] = Query([], description="Id label; nhiều label = agent phải có đủ"),
) -> list[AgentProfileModel]:
    """Liệt kê các agent đã cấu hình."""
    return common.run(agent_profiles.list_agents, scope, label)


@router.post("/agents", response_model=AgentProfileModel, status_code=201)
def create_agent_endpoint(body: AgentProfileCreateModel) -> AgentProfileModel:
    """Tạo agent với LLM và nguồn dữ liệu được phép đọc."""
    return common.run(agent_profiles.create_agent, body)


@router.get("/agents/{agent_id}", response_model=AgentProfileModel)
def get_agent_endpoint(agent_id: str) -> AgentProfileModel:
    """Đọc cấu hình một agent."""
    return common.run(agent_profiles.get_agent, agent_id)


@router.patch("/agents/{agent_id}", response_model=AgentProfileModel)
def update_agent_endpoint(
    agent_id: str, body: AgentProfileUpdateModel
) -> AgentProfileModel:
    """Cập nhật cấu hình một agent."""
    return common.run(agent_profiles.update_agent, agent_id, body)


@router.delete("/agents/{agent_id}", status_code=204)
def delete_agent_endpoint(agent_id: str) -> Response:
    """Xoá agent cùng mọi hội thoại của nó (kho tài liệu giữ nguyên)."""
    common.run(agent_profiles.delete_agent, agent_id)
    return Response(status_code=204)


@router.post("/agents/{agent_id}/ask", response_model=AgentAskResultModel)
def ask_agent_endpoint(
    agent_id: str, body: AgentAskRequestModel
) -> AgentAskResultModel:
    """
    Hỏi một câu và nhận câu trả lời JSON đầy đủ, **không lưu hội thoại**.

    Endpoint để tích hợp agent vào ứng dụng khác (backend gọi backend).
    """
    return common.run(agent_chat.ask, agent_id, body)


# ======================= Embed widget =======================


@router.get("/agents/{agent_id}/embeds", response_model=list[AgentEmbedModel])
def list_embeds_endpoint(agent_id: str) -> list[AgentEmbedModel]:
    """Các khoá embed widget của agent (chỉ chủ agent)."""
    return common.run(agent_embeds.list_embeds, agent_id)


@router.post("/agents/{agent_id}/embeds", response_model=AgentEmbedModel, status_code=201)
def create_embed_endpoint(agent_id: str, body: AgentEmbedCreateModel) -> AgentEmbedModel:
    """Tạo khoá công khai `pk_…` để nhúng agent vào website khác."""
    return common.run(agent_embeds.create_embed, agent_id, body)


@router.patch("/embeds/{embed_id}", response_model=AgentEmbedModel)
def update_embed_endpoint(embed_id: str, body: AgentEmbedUpdateModel) -> AgentEmbedModel:
    """Đổi website được nhúng, bật / tắt, giới hạn, tiêu đề hoặc lời chào."""
    return common.run(agent_embeds.update_embed, embed_id, body)


@router.delete("/embeds/{embed_id}", status_code=204)
def delete_embed_endpoint(embed_id: str) -> Response:
    """Xoá khoá embed (hội thoại cũ của khách vẫn giữ)."""
    common.run(agent_embeds.delete_embed, embed_id)
    return Response(status_code=204)


# ======================= Data source =======================


@router.get("/data-sources", response_model=list[AgentDataSourceModel])
def list_data_sources_endpoint(
    scope: AgentOwnerScopeEnum = Query(
        AgentOwnerScopeEnum.mine, description="mine = của tôi (mặc định), all = của mọi người"
    ),
) -> list[AgentDataSourceModel]:
    """Database ngoài agent được truy vấn. URI chỉ trả bản đã che mật khẩu (`uri_masked`)."""
    return common.run(agent_data_sources.list_data_sources, scope)


@router.post("/data-sources/probe", response_model=AgentDataSourceProbeModel)
def probe_data_source_endpoint(
    body: AgentDataSourceProbeRequestModel,
) -> AgentDataSourceProbeModel:
    """Kết nối thử và liệt kê database + bảng / collection để chọn trên form."""
    return common.run(agent_data_sources.probe, body)


@router.post("/data-sources", response_model=AgentDataSourceModel, status_code=201)
def create_data_source_endpoint(
    body: AgentDataSourceCreateModel,
) -> AgentDataSourceModel:
    """Lưu data source: kết nối thử và đọc schema các bảng được phép trước khi lưu."""
    return common.run(agent_data_sources.create_data_source, body)


@router.get("/data-sources/{source_id}", response_model=AgentDataSourceModel)
def get_data_source_endpoint(source_id: str) -> AgentDataSourceModel:
    """Đọc cấu hình data source với URI đã che mật khẩu."""
    return common.run(agent_data_sources.get_data_source, source_id)


@router.patch("/data-sources/{source_id}", response_model=AgentDataSourceModel)
def update_data_source_endpoint(
    source_id: str, body: AgentDataSourceUpdateModel
) -> AgentDataSourceModel:
    """Bỏ trống `uri` để giữ URI đã lưu. Đổi URI / database / bảng thì đọc lại schema."""
    return common.run(agent_data_sources.update_data_source, source_id, body)


@router.post(
    "/data-sources/{source_id}/refresh-schema", response_model=AgentDataSourceModel
)
def refresh_data_source_schema_endpoint(source_id: str) -> AgentDataSourceModel:
    """Đọc lại schema các bảng (sau khi database đổi cấu trúc)."""
    return common.run(agent_data_sources.refresh_schema, source_id)


@router.delete("/data-sources/{source_id}", status_code=204)
def delete_data_source_endpoint(source_id: str) -> Response:
    """Xoá data source và gỡ khỏi các agent đang dùng (database ngoài không bị đụng tới)."""
    common.run(agent_data_sources.delete_data_source, source_id)
    return Response(status_code=204)


@router.post(
    "/data-sources/{source_id}/tools", response_model=AgentDataSourceModel, status_code=201
)
def create_data_source_tool_endpoint(
    source_id: str, body: AgentDataSourceToolInputModel
) -> AgentDataSourceModel:
    """Thêm tool tự tạo (câu truy vấn mẫu chỉ đọc) cho mọi agent dùng data source này."""
    return common.run(agent_data_sources.save_tool, source_id, body)


@router.post("/data-sources/{source_id}/tools/test", response_model=AgentToolCallModel)
def test_data_source_tool_endpoint(
    source_id: str, body: AgentDataSourceToolTestModel
) -> AgentToolCallModel:
    """Chạy thử tool chưa lưu trên database thật; lỗi truy vấn nằm ở `error`."""
    return common.run(agent_data_sources.test_tool, source_id, body)


@router.put("/data-sources/{source_id}/tools/{tool_id}", response_model=AgentDataSourceModel)
def update_data_source_tool_endpoint(
    source_id: str, tool_id: str, body: AgentDataSourceToolInputModel
) -> AgentDataSourceModel:
    """Sửa tool tự tạo."""
    return common.run(agent_data_sources.save_tool, source_id, body, tool_id)


@router.delete("/data-sources/{source_id}/tools/{tool_id}", response_model=AgentDataSourceModel)
def delete_data_source_tool_endpoint(source_id: str, tool_id: str) -> AgentDataSourceModel:
    """Xoá tool tự tạo."""
    return common.run(agent_data_sources.delete_tool, source_id, tool_id)


# ======================= Drive =======================


@router.get("/drives", response_model=list[AgentDriveModel])
def list_drives_endpoint(
    scope: AgentOwnerScopeEnum = Query(
        AgentOwnerScopeEnum.mine, description="mine = của tôi (mặc định), all = của mọi người"
    ),
) -> list[AgentDriveModel]:
    """Tài khoản OneDrive / Google Drive agent được đọc. Không bao giờ trả token."""
    return common.run(agent_drives.list_drives, scope)


@router.post("/drives", response_model=AgentDriveModel, status_code=201)
def create_drive_endpoint(body: AgentDriveCreateModel) -> AgentDriveModel:
    """Tạo drive (chưa đăng nhập)."""
    return common.run(agent_drives.create_drive, body)


@router.get("/drives/oauth/google/callback", response_class=HTMLResponse)
def google_drive_callback_endpoint(
    state: str = "", code: str = "", error: str = ""
) -> HTMLResponse:
    """Google chuyển trình duyệt về đây sau khi đăng nhập; trả trang báo kết quả."""
    try:
        name = agent_drives.finish_google_sign_in(state, code, error)
        status, message = 200, f"Signed in to drive “{name}”. You can close this tab."
    except (ValueError, PermissionError) as e:
        status, message = 400, str(e)
    return HTMLResponse(
        f"<!doctype html><meta charset=utf-8><title>Google Drive</title><p>{html.escape(message)}</p>",
        status_code=status,
    )


@router.get("/drives/{drive_id}", response_model=AgentDriveModel)
def get_drive_endpoint(drive_id: str) -> AgentDriveModel:
    """Đọc cấu hình một drive."""
    return common.run(agent_drives.get_drive, drive_id)


@router.patch("/drives/{drive_id}", response_model=AgentDriveModel)
def update_drive_endpoint(
    drive_id: str, body: AgentDriveUpdateModel
) -> AgentDriveModel:
    """Đổi loại tài khoản / client_id / tenant_id thì phải đăng nhập lại."""
    return common.run(agent_drives.update_drive, drive_id, body)


@router.delete("/drives/{drive_id}", status_code=204)
def delete_drive_endpoint(drive_id: str) -> Response:
    """Xoá drive và gỡ khỏi các agent đang dùng (file trên drive không bị đụng tới)."""
    common.run(agent_drives.delete_drive, drive_id)
    return Response(status_code=204)


@router.post("/drives/{drive_id}/sign-in", response_model=AgentDriveSignInModel)
def start_drive_sign_in_endpoint(drive_id: str) -> AgentDriveSignInModel:
    """Xin mã đăng nhập Microsoft (device code)."""
    return common.run(agent_drives.start_sign_in, drive_id)


@router.post(
    "/drives/{drive_id}/sign-in/poll", response_model=AgentDriveSignInStatusModel
)
def poll_drive_sign_in_endpoint(drive_id: str) -> AgentDriveSignInStatusModel:
    """Hỏi xem người dùng đã nhập mã chưa."""
    return common.run(agent_drives.poll_sign_in, drive_id)


@router.post("/drives/{drive_id}/check", response_model=AgentDriveCheckModel)
def check_drive_link_endpoint(
    drive_id: str, body: AgentDriveCheckRequestModel
) -> AgentDriveCheckModel:
    """Mở thử một link bằng tài khoản của drive."""
    return common.run(agent_drives.check_link, drive_id, body)


# ======================= Hội thoại =======================


@router.get("/conversations", response_model=list[AgentConversationModel])
def list_conversations_endpoint(
    agent_id: str | None = Query(None, description="Only conversations of this agent"),
    limit: int = Query(50, ge=1, le=200),
) -> list[AgentConversationModel]:
    """Hội thoại mới cập nhật nhất trước."""
    return common.run(agent_chat.list_conversations, agent_id, limit)


@router.post("/conversations", response_model=AgentConversationModel, status_code=201)
def create_conversation_endpoint(
    body: AgentConversationCreateModel,
) -> AgentConversationModel:
    """Tạo hội thoại mới cho agent."""
    return common.run(agent_chat.create_conversation, body)


@router.get(
    "/conversations/{conversation_id}", response_model=AgentConversationDetailModel
)
def get_conversation_endpoint(conversation_id: str) -> AgentConversationDetailModel:
    """Hội thoại kèm mọi tin nhắn (câu trả lời có nguồn, prompt và thời gian trong `meta`)."""
    return common.run(agent_chat.get_conversation, conversation_id)


@router.patch("/conversations/{conversation_id}", response_model=AgentConversationModel)
def rename_conversation_endpoint(
    conversation_id: str, body: AgentConversationUpdateModel
) -> AgentConversationModel:
    """Đổi tiêu đề hội thoại."""
    return common.run(agent_chat.rename_conversation, conversation_id, body.title)


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation_endpoint(conversation_id: str) -> Response:
    """Xoá hội thoại cùng mọi tin nhắn."""
    common.run(agent_chat.delete_conversation, conversation_id)
    return Response(status_code=204)


@router.post(
    "/conversations/{conversation_id}/messages",
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "SSE: message → context → (delta | tool_start | tool_result)… → done "
            "(on LLM failure: error, then done)",
        }
    },
)
def send_message_endpoint(
    conversation_id: str, body: AgentMessageCreateModel
) -> StreamingResponse:
    """
    Gửi câu hỏi và stream câu trả lời bằng Server-Sent Events. Câu hỏi và câu
    trả lời (kèm nguồn, prompt, thời gian) được lưu vào MongoDB.
    """
    return StreamingResponse(
        common.run(
            agent_chat.send_message,
            conversation_id,
            body.content,
            body.provider,
            body.model,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post(
    "/conversations/{conversation_id}/ag-ui",
    response_class=StreamingResponse,
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "AG-UI typed event stream",
        }
    },
)
def run_ag_ui_endpoint(
    conversation_id: str, body: ag_ui_core.RunAgentInput
) -> StreamingResponse:
    """AG-UI run trên hội thoại đã tạo; dùng cùng RAG, tool và lịch sử hiện có."""
    return StreamingResponse(
        common.managed_stream(common.run(agent_ag_ui.run, conversation_id, body)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ======================= Lab =======================


@router.post("/chunk-preview", response_model=AgentChunkPreviewModel)
def chunk_preview_endpoint(
    file: UploadFile = File(
        ..., description="A single pdf / docx / xlsx / txt / md file"
    ),
    chunk_size: int = Query(800, ge=200, le=4000),
    chunk_overlap: int = Query(150, ge=0, le=2000),
) -> AgentChunkPreviewModel:
    """Chunking Lab — chia chunk thử một file, không embedding, không lưu."""
    filename, raw = common.read_uploads([file])[0]
    return common.run(
        agent_lab.preview_chunks, filename, raw, chunk_size, chunk_overlap
    )


@router.post("/embed", response_model=AgentEmbedResultModel)
def embed_endpoint(body: AgentEmbedRequestModel) -> AgentEmbedResultModel:
    """Embedding Lab — token, vector đầy đủ và ma trận cosine của 1–8 câu."""
    return common.run(agent_lab.embed_texts, body)

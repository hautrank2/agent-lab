"""Kiểu dữ liệu cho domain agent: RAG Studio lưu trong MongoDB.

Các thực thể (mỗi cái một collection):
- KnowledgeBase: kho tài liệu, cố định model embedding + cách chia chunk
- Document: một file đã upload vào kho; được xử lý nền (queued → processing → ready | error)
- Chunk: một đoạn của tài liệu kèm vector — đơn vị được truy xuất
- Agent: cấu hình một trợ lý: LLM, system prompt, các kho được phép đọc, tham số Retrieval
- Conversation / Message: lịch sử hỏi đáp với một agent (trang QA)
- DataSource: database ngoài (MongoDB / PostgreSQL / MySQL) agent được truy vấn chỉ đọc
- Embed: khoá công khai để nhúng agent vào website khác (widget chat cho khách)

Quy ước đặt tên: mọi type có prefix `Agent` và suffix theo loại — Enum / Dto / Model / Type.
Mỗi nhóm một file trong package này; `__init__` re-export để import gọn:
`from schemas import AgentKnowledgeBaseModel`.
"""

from schemas.dashboard import (
    AgentDashboardModel,
    AgentPerformanceRowModel,
    AgentPerformanceStatsModel,
)
from schemas.enums import (
    AgentEmbeddingModelEnum,
    AgentLlmProviderEnum,
    AgentLlmEffortEnum,
    AgentDocumentStatusEnum,
    AgentVectorSearchModeEnum,
    AgentDataSourceToolParamTypeEnum,
    AgentDataSourceTypeEnum,
    AgentDriveAccountEnum,
    AgentDriveProviderEnum,
    AgentOwnerScopeEnum,
)
from schemas.dto import (
    AgentSqlRowsDto,
    AgentDataSourceProbeDto,
    AgentDataSourceQueryDto,
    AgentEmbeddingSpecDto,
    AgentLlmProviderSpecDto,
    AgentLlmTargetDto,
    AgentSectionDto,
    AgentChunkDto,
    AgentKbIndexDto,
    AgentPreparedTurnDto,
    AgentDriveItemDto,
    AgentLlmToolDto,
    AgentToolOutcomeDto,
    AgentDocumentFileDto,
    AgentHtmlExtractDto,
)
from schemas.config import (
    AgentEmbeddingInfoModel,
    AgentLlmModelsModel,
    AgentLlmPromptPresetModel,
    AgentLlmProviderInfoModel,
    AgentDatabaseStatusModel,
    AgentConfigModel,
    AgentOverviewCountsModel,
    AgentOverviewModel,
)
from schemas.knowledge_base import (
    AgentKnowledgeBaseCreateModel,
    AgentKnowledgeBaseUpdateModel,
    AgentKnowledgeBaseModel,
    AgentKnowledgeBaseUpdateResultModel,
)
from schemas.document import (
    AgentProcessingArtifactKindType,
    AgentProcessingArtifactModel,
    AgentProcessingDataModel,
    AgentIngestionStepModel,
    AgentDocumentModel,
    AgentDocumentSourceType,
    AgentUrlDocumentCreateModel,
    AgentUrlDiscoverRequestModel,
    AgentUrlDiscoverItemModel,
    AgentUrlDiscoverResultModel,
    AgentUrlBatchCreateModel,
    AgentUrlSyncResultModel,
    AgentUploadSkipModel,
    AgentUploadResultModel,
    AgentChunkInfoModel,
    AgentChunkVectorModel,
    AgentSectionInfoModel,
    AgentDocumentPipelineModel,
    AgentDocumentChunksModel,
    AgentChunkVectorFullModel,
    AgentDocumentVectorsModel,
    AgentPreviewBlockModel,
    AgentPreviewSheetModel,
    AgentDocumentPreviewModel,
    AgentReaderSpanModel,
    AgentReaderSectionModel,
    AgentDocumentReaderModel,
)
from schemas.retrieval import (
    AgentSearchRequestModel,
    AgentChunkHitModel,
    AgentRetrievalModel,
)
from schemas.label import AgentLabelInputModel, AgentLabelModel, AgentLabelRefModel
from schemas.profile import (
    AgentProfileBaseModel,
    AgentProfileCreateModel,
    AgentProfileUpdateModel,
    AgentProfileModel,
    AgentAskRequestModel,
    AgentAskResultModel,
)
from schemas.conversation import (
    AgentChatMessageInModel,
    AgentConversationCreateModel,
    AgentConversationUpdateModel,
    AgentConversationModel,
    AgentMessageMetaModel,
    AgentMessageModel,
    AgentConversationDetailModel,
    AgentMessageCreateModel,
)
from schemas.data_source import (
    AgentDataSourceTableModel,
    AgentDataSourceFieldModel,
    AgentDataSourceTableSchemaModel,
    AgentDataSourceBaseModel,
    AgentDataSourceCreateModel,
    AgentDataSourceUpdateModel,
    AgentDataSourceModel,
    AgentDataSourceToolParamModel,
    AgentDataSourceToolInputModel,
    AgentDataSourceToolModel,
    AgentDataSourceToolTestModel,
    AgentDataSourceProbeRequestModel,
    AgentDataSourceProbeModel,
    AgentToolCallModel,
)
from schemas.drive import (
    AgentDriveLinkModel,
    AgentDriveBaseModel,
    AgentDriveCreateModel,
    AgentDriveUpdateModel,
    AgentDriveModel,
    AgentDriveSignInModel,
    AgentDriveSignInStatusModel,
    AgentDriveCheckRequestModel,
    AgentDriveCheckModel,
    AgentDriveReadModel,
)
from schemas.lab import (
    AgentChunkPreviewModel,
    AgentEmbedRequestModel,
    AgentEmbedVectorModel,
    AgentEmbedResultModel,
)
from schemas.embed import (
    AgentEmbedCreateModel,
    AgentEmbedUpdateModel,
    AgentEmbedModel,
    AgentEmbedConfigModel,
    AgentEmbedMessageCreateModel,
    AgentEmbedMessageModel,
    AgentEmbedConversationModel,
    AgentSyncHookModel,
    AgentSyncHookItemModel,
    AgentSyncHookResultModel,
)
from schemas.auth import (
    AgentUserModel,
    AgentLoginRequestModel,
    AgentLoginResultModel,
    AgentPasswordChangeModel,
    AgentSessionDto,
)
from schemas.scoring import (
    AgentScoringAgentConfigModel,
    AgentScoringEvaluationCreateModel,
    AgentScoringEvaluationSnapshotModel,
    AgentScoringEvaluationUpdateModel,
    AgentScoringPassageModel,
    AgentScoringSourceTypeEnum,
    AgentScoringTestcaseImportModel,
    AgentScoringTestcaseInputModel,
    AgentScoringVerdictDto,
    AgentScoringDatasetKindEnum,
    AgentScoringFailReasonEnum,
    AgentScoringCaseDto,
    AgentScoringExecutionDto,
    AgentScoringGradeDto,
    AgentScoringModeEnum,
    AgentScoringRunStatusEnum,
    AgentScoringStatsModel,
    AgentScoringStatsResultModel,
    AgentScoringResultStatusEnum,
    AgentScoringUsageModel,
    AgentScoringTableModel,
    AgentScoringCheckModel,
    AgentShoppingGradeDto,
    AgentScoringCaseModel,
    AgentScoringDatasetModel,
    AgentScoringCaseListModel,
    AgentScoringResultModel,
    AgentScoringResultDetailModel,
    AgentScoringCaseDetailModel,
    AgentScoringRunCreateModel,
    AgentScoringTotalsModel,
    AgentScoringMetricsModel,
    AgentScoringRunModel,
    AgentScoringRunResultModel,
    AgentScoringRunDetailModel,
    AgentScoringReportFormatEnum,
)
from schemas.guest import (
    AgentGuestSampleModel,
    AgentGuestPlaygroundModel,
    AgentGuestChunkRequestModel,
    AgentGuestChunksModel,
    AgentGuestAskRequestModel,
    AgentGuestHitModel,
    AgentGuestRetrievalModel,
    AgentTrialTurnModel,
    AgentTrialMessageModel,
    AgentTrialSourceModel,
    AgentTrialSourcesModel,
)

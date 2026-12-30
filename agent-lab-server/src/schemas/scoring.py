"""Chấm điểm LLM / agent: bộ đề dựng sẵn, testcase trên nguồn của Studio, run và kết quả."""

from datetime import datetime
from enum import Enum
from typing import NamedTuple

from pydantic import BaseModel, Field

from schemas.data_source import AgentDataSourceToolModel, AgentToolCallModel
from schemas.drive import AgentDriveReadModel
from schemas.enums import AgentLlmEffortEnum, AgentLlmProviderEnum


class AgentScoringDatasetKindEnum(str, Enum):
    """Cách chấm của một bộ đề."""

    sql = "sql"  # so kết quả câu SQL với gold SQL
    shopping = "shopping"  # so sản phẩm agent chốt với yêu cầu của khách
    answer = "answer"  # LLM giám khảo so câu trả lời với đáp án


class AgentScoringSourceTypeEnum(str, Enum):
    """Nguồn của Studio mà agent phải đọc để trả lời."""

    knowledge_base = "knowledge_base"
    data_source = "data_source"
    drive = "drive"


class AgentScoringFailReasonEnum(str, Enum):
    """Vì sao một câu bị chấm trượt."""

    wrong_result = "wrong_result"  # chạy được nhưng kết quả khác gold
    sql_error = "sql_error"
    timeout = "timeout"
    no_sql = "no_sql"  # câu trả lời không có SQL
    # Bộ đề mua sắm
    no_products = "no_products"  # không chốt sản phẩm nào
    wrong_product = "wrong_product"  # thiếu món, hoặc có món không đủ yêu cầu
    different_shops = "different_shops"
    over_budget = "over_budget"
    # LLM giám khảo
    wrong_answer = "wrong_answer"


class AgentScoringCaseDto(NamedTuple):
    """Một testcase: câu hỏi và đáp án (gold SQL, hoặc sản phẩm phải tìm)."""

    question_id: int
    db_id: str  # nhóm: database BIRD, hoặc loại câu hỏi mua sắm
    difficulty: str
    question: str
    evidence: str
    gold_sql: str
    prompt: str  # prompt baseline cố định của BIRD
    answers: list[dict] | None = None  # chỉ bộ mua sắm: yêu cầu của từng món
    voucher: dict | None = None


class AgentScoringExecutionDto(NamedTuple):
    """Kết quả chạy một câu SQL: có `rows`, hoặc `fail_reason` + `error`."""

    columns: list[str]
    rows: list[tuple]
    elapsed_ms: float
    fail_reason: AgentScoringFailReasonEnum | None = None
    error: str = ""


class AgentScoringGradeDto(NamedTuple):
    """Điểm một câu, kèm hai kết quả để hiện cạnh nhau."""

    ex: int  # 1 = passed
    soft_f1: float
    fail_reason: AgentScoringFailReasonEnum | None
    pred: AgentScoringExecutionDto
    gold: AgentScoringExecutionDto


class AgentScoringVerdictDto(NamedTuple):
    """Kết luận của LLM giám khảo."""

    passed: bool
    reason: str


# ======================= API =======================


class AgentScoringModeEnum(str, Enum):
    """Đo riêng model, hay đo agent của Studio với tool của bộ đề."""

    baseline = "baseline"
    agent = "agent"


class AgentScoringRunStatusEnum(str, Enum):
    queued = "queued"
    running = "running"
    paused = "paused"  # hết hạn mức LLM, tự chạy tiếp ở `resume_at`
    done = "done"
    stopped = "stopped"  # người dùng bấm dừng
    error = "error"  # không chạy tiếp được (sai key, database tắt…)


class AgentScoringResultStatusEnum(str, Enum):
    pending = "pending"
    running = "running"
    passed = "passed"
    failed = "failed"  # model trả lời sai
    error = "error"  # lỗi hạ tầng: không tính vào điểm, chạy lại được


class AgentScoringUsageModel(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0


class AgentScoringTableModel(BaseModel):
    """Vài dòng đầu của một kết quả truy vấn."""

    columns: list[str]
    rows: list[list]
    n_rows: int


class AgentScoringCheckModel(BaseModel):
    """Một điều kiện khi chấm câu mua sắm."""

    item: int | None = Field(None, description="Món thứ mấy; null = điều kiện của cả câu")
    requirement: str
    actual: str
    ok: bool


class AgentShoppingGradeDto(NamedTuple):
    """Điểm một câu mua sắm."""

    passed: bool
    rule_score: float  # 0–1: trung bình phần yêu cầu đạt được của mỗi món
    fail_reason: AgentScoringFailReasonEnum | None
    checks: list[AgentScoringCheckModel]
    pred: AgentScoringTableModel
    gold: AgentScoringTableModel


class AgentScoringCaseModel(BaseModel):
    """Một testcase trong danh sách."""

    id: str
    question_id: int
    db_id: str
    difficulty: str
    question: str


class AgentScoringDatasetModel(BaseModel):
    """Bộ đề dựng sẵn (vd BIRD Mini-Dev), hoặc testcase tự nhập cho một nguồn của Studio."""

    id: str
    key: str
    kind: AgentScoringDatasetKindEnum
    name: str
    description: str
    engine: str
    source_url: str
    n_cases: int
    source_type: AgentScoringSourceTypeEnum | None = Field(None, description="null = dựng sẵn")
    source_id: str | None = None
    judge_provider: AgentLlmProviderEnum | None = Field(None, description="Chỉ khi kind = answer")
    judge_model: str = ""


class AgentScoringEvaluationUpdateModel(BaseModel):
    """LLM giám khảo, chỉ dùng khi kind = answer."""

    judge_provider: AgentLlmProviderEnum | None = None
    judge_model: str = Field("", max_length=200, description="Rỗng = model mặc định")


class AgentScoringEvaluationCreateModel(AgentScoringEvaluationUpdateModel):
    source_type: AgentScoringSourceTypeEnum
    source_id: str
    kind: AgentScoringDatasetKindEnum


class AgentScoringTestcaseInputModel(BaseModel):
    question: str = Field(..., max_length=8000)
    expected: str = Field(
        ..., max_length=20_000, description="Đáp án; là câu SQL đúng khi kind = sql"
    )
    group: str = Field("", max_length=100, description="Rỗng = General")


class AgentScoringTestcaseImportModel(BaseModel):
    added: int


class AgentScoringCaseListModel(BaseModel):
    dataset: AgentScoringDatasetModel
    database_error: str | None = Field(None, description="Khác null = chưa chạy được")
    cases: list[AgentScoringCaseModel]


class AgentScoringResultModel(BaseModel):
    """Kết quả một câu trong một lần chạy."""

    id: str
    run_id: str
    case_id: str
    status: AgentScoringResultStatusEnum
    fail_reason: AgentScoringFailReasonEnum | None = None
    soft_f1: float | None = None
    rves_reward: float | None = Field(None, description="Chỉ có khi passed")
    rule_score: float | None = Field(None, description="Chỉ bộ mua sắm, 0–1")
    llm_ms: float | None = None
    finished_at: datetime | None = None


class AgentScoringPassageModel(BaseModel):
    """Một đoạn tài liệu Retrieval đã đưa cho agent."""

    filename: str
    page: int | None = None
    score: float
    text: str


class AgentScoringResultDetailModel(AgentScoringResultModel):
    """Kết quả kèm SQL, hai bảng kết quả và thông tin lần chạy."""

    mode: AgentScoringModeEnum
    provider: AgentLlmProviderEnum
    model: str
    agent_name: str | None = None
    llm_sql: str = ""
    answer: str = ""
    error: str | None = None
    pred: AgentScoringTableModel | None = None
    gold: AgentScoringTableModel | None = None
    pred_ms: float | None = None
    gold_ms: float | None = None
    checks: list[AgentScoringCheckModel] = Field(default_factory=list)
    judge_reason: str = Field("", description="Lý do của LLM giám khảo")
    usage: AgentScoringUsageModel = Field(default_factory=AgentScoringUsageModel)
    cost_usd: float | None = Field(None, description="null = chưa có giá của model")
    tool_calls: list[AgentToolCallModel] = Field(default_factory=list)
    drive_reads: list[AgentDriveReadModel] = Field(default_factory=list)
    passages: list[AgentScoringPassageModel] = Field(default_factory=list)


class AgentScoringCaseDetailModel(AgentScoringCaseModel):
    kind: AgentScoringDatasetKindEnum
    evidence: str
    gold_sql: str
    expected: str = Field("", description="Đáp án mẫu, chỉ khi kind = answer")
    editable: bool = Field(False, description="Câu tự nhập và chưa bị thay bằng bản mới")
    requirements: AgentScoringTableModel | None = Field(None, description="Chỉ bộ mua sắm")
    results: list[AgentScoringResultDetailModel] = Field(
        description="Các lần chạy của user hiện tại, mới nhất trước"
    )


class AgentScoringRunCreateModel(BaseModel):
    dataset_id: str
    case_ids: list[str] = Field(..., min_length=1, max_length=2000)
    mode: AgentScoringModeEnum = AgentScoringModeEnum.baseline
    provider: AgentLlmProviderEnum = AgentLlmProviderEnum.groq
    model: str = Field("", max_length=200, description="Rỗng = model mặc định của provider")
    agent_id: str | None = Field(None, description="Bắt buộc khi mode = agent")


class AgentScoringTotalsModel(BaseModel):
    total: int
    passed: int = 0
    failed: int = 0
    error: int = 0


class AgentScoringMetricsModel(BaseModel):
    """Tính trên các câu đã chấm (passed + failed); null khi chưa chấm câu nào."""

    ex: float | None = Field(None, description="Phần trăm câu đúng")
    soft_f1: float | None = Field(None, description="Phần trăm")
    r_ves: float | None = None
    rule_score: float | None = Field(None, description="Chỉ bộ mua sắm, phần trăm")
    input_tokens: int = 0
    output_tokens: int = 0
    cost_usd: float | None = None


class AgentScoringAgentConfigModel(BaseModel):
    """Phần cấu hình agent dùng để chấm, chụp lúc tạo run. Model nằm ở chính run."""

    system_prompt: str
    temperature: float
    effort: AgentLlmEffortEnum = Field(
        description="`default` khi run dùng model khác LLM của agent"
    )
    top_k: int | None = Field(None, description="null với run có trước khi lưu số này")
    min_score: float | None = None


class AgentScoringEvaluationSnapshotModel(BaseModel):
    """Nguồn và cách chấm, chụp lúc tạo run."""

    source_type: AgentScoringSourceTypeEnum
    source_id: str
    source_name: str
    kind: AgentScoringDatasetKindEnum
    judge_provider: AgentLlmProviderEnum | None = None
    judge_model: str = ""
    tools: list[AgentDataSourceToolModel] | None = Field(
        None, description="Tool tự tạo của data source; null với run có trước tính năng này"
    )


class AgentScoringRunModel(BaseModel):
    id: str
    dataset_id: str
    dataset_name: str
    dataset_kind: AgentScoringDatasetKindEnum
    mode: AgentScoringModeEnum
    provider: AgentLlmProviderEnum
    model: str
    agent_id: str | None = None
    agent_name: str | None = None
    status: AgentScoringRunStatusEnum
    error: str | None = None
    totals: AgentScoringTotalsModel
    metrics: AgentScoringMetricsModel
    resume_at: datetime | None = None
    created_at: datetime
    finished_at: datetime | None = None


class AgentScoringRunResultModel(AgentScoringResultModel):
    """Kết quả một câu kèm nội dung câu hỏi, cho trang xem một run."""

    case: AgentScoringCaseModel


class AgentScoringRunDetailModel(BaseModel):
    run: AgentScoringRunModel
    agent_config: AgentScoringAgentConfigModel | None = Field(
        None, description="null khi mode = baseline, hoặc run có trước khi lưu cấu hình"
    )
    evaluation: AgentScoringEvaluationSnapshotModel | None = Field(
        None, description="null khi chấm bộ đề dựng sẵn"
    )
    results: list[AgentScoringRunResultModel]


class AgentScoringStatsResultModel(BaseModel):
    """Kết quả mới nhất của một agent trên một câu."""

    case_id: str
    group: str
    passed: bool
    rule_score: float | None = Field(None, description="0–1")
    llm_ms: float | None = None
    tokens: int = 0
    cost_usd: float | None = None


class AgentScoringStatsModel(BaseModel):
    """Mọi run của một agent với một model trên một bộ đề."""

    key: str
    agent_id: str | None = Field(None, description="null = đo riêng model")
    agent_name: str | None = None
    provider: AgentLlmProviderEnum
    model: str
    n_runs: int
    last_run_at: datetime
    results: list[AgentScoringStatsResultModel]


class AgentScoringReportFormatEnum(str, Enum):
    xlsx = "xlsx"
    md = "md"

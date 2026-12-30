"""Endpoint trang Scoring: testcase, lần chạy và báo cáo. Cần token như api/agent.py."""

from fastapi import APIRouter, File, Response, UploadFile

from api import common
from schemas import (
    AgentScoringCaseDetailModel,
    AgentScoringCaseListModel,
    AgentScoringCaseModel,
    AgentScoringDatasetModel,
    AgentScoringEvaluationCreateModel,
    AgentScoringEvaluationUpdateModel,
    AgentScoringReportFormatEnum,
    AgentScoringResultModel,
    AgentScoringRunCreateModel,
    AgentScoringRunDetailModel,
    AgentScoringRunModel,
    AgentScoringStatsModel,
    AgentScoringTestcaseImportModel,
    AgentScoringTestcaseInputModel,
)
from service.scoring import datasets as scoring_datasets
from service.scoring import evaluations as scoring_evaluations
from service.scoring import report as scoring_report
from service.scoring import runs as scoring_runs

router = APIRouter(prefix="/scoring", tags=["scoring"], responses=common.ERROR_RESPONSES)

REPORT_MEDIA_TYPES = {
    AgentScoringReportFormatEnum.xlsx: (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ),
    AgentScoringReportFormatEnum.md: "text/markdown; charset=utf-8",
}


@router.get("/datasets", response_model=list[AgentScoringDatasetModel])
def list_datasets_endpoint() -> list[AgentScoringDatasetModel]:
    """Các bộ đề hiện trên trang Scoring."""
    return common.run(scoring_datasets.list_datasets)


@router.post("/evaluations", response_model=AgentScoringDatasetModel, status_code=201)
def create_evaluation_endpoint(
    body: AgentScoringEvaluationCreateModel,
) -> AgentScoringDatasetModel:
    """Chọn cách chấm cho một knowledge base, data source hoặc drive để thêm testcase vào đó."""
    return common.run(scoring_datasets.create_evaluation, body)


@router.patch("/evaluations/{evaluation_id}", response_model=AgentScoringDatasetModel)
def update_evaluation_endpoint(
    evaluation_id: str, body: AgentScoringEvaluationUpdateModel
) -> AgentScoringDatasetModel:
    """Đổi LLM giám khảo cho các run sau."""
    return common.run(scoring_datasets.update_evaluation, evaluation_id, body)


@router.delete("/evaluations/{evaluation_id}", status_code=204)
def delete_evaluation_endpoint(evaluation_id: str) -> None:
    """Bỏ testcase của một nguồn; nguồn và lịch sử chạy giữ nguyên."""
    common.run(scoring_evaluations.delete_evaluation, evaluation_id)


@router.post(
    "/evaluations/{evaluation_id}/testcases",
    response_model=AgentScoringCaseModel,
    status_code=201,
)
def create_testcase_endpoint(
    evaluation_id: str, body: AgentScoringTestcaseInputModel
) -> AgentScoringCaseModel:
    """Thêm một testcase."""
    return common.run(scoring_datasets.create_testcase, evaluation_id, body)


@router.post(
    "/evaluations/{evaluation_id}/testcases/import",
    response_model=AgentScoringTestcaseImportModel,
    status_code=201,
)
def import_testcases_endpoint(
    evaluation_id: str, file: UploadFile = File(...)
) -> AgentScoringTestcaseImportModel:
    """Thêm testcase từ CSV có cột `question`, `expected`, `group`."""
    data = file.file.read(scoring_evaluations.MAX_CSV_BYTES + 1)
    return common.run(scoring_evaluations.import_testcases, evaluation_id, data)


@router.put("/testcases/{testcase_id}", response_model=AgentScoringCaseModel)
def update_testcase_endpoint(
    testcase_id: str, body: AgentScoringTestcaseInputModel
) -> AgentScoringCaseModel:
    """Sửa testcase. Câu đã có trong một run thì thành bản mới với id mới."""
    return common.run(scoring_datasets.update_testcase, testcase_id, body)


@router.delete("/testcases/{testcase_id}", status_code=204)
def delete_testcase_endpoint(testcase_id: str) -> None:
    """Bỏ một testcase; kết quả cũ vẫn xem được."""
    common.run(scoring_evaluations.delete_testcase, testcase_id)


@router.get("/datasets/{dataset_id}/cases", response_model=AgentScoringCaseListModel)
def list_cases_endpoint(dataset_id: str) -> AgentScoringCaseListModel:
    """Testcase của một bộ; `database_error` khác null khi database của bộ chưa chạy."""
    return common.run(scoring_datasets.list_cases, dataset_id)


@router.get("/cases/{case_id}", response_model=AgentScoringCaseDetailModel)
def get_case_endpoint(case_id: str) -> AgentScoringCaseDetailModel:
    """Câu hỏi, gold SQL và các lần chạy trước của câu này."""
    return common.run(scoring_runs.get_case, case_id)


@router.get("/datasets/{dataset_id}/results", response_model=list[AgentScoringResultModel])
def latest_results_endpoint(dataset_id: str) -> list[AgentScoringResultModel]:
    """Kết quả mới nhất của mỗi câu đã chạy hoặc đang chờ chạy trong một bộ."""
    return common.run(scoring_runs.latest_results, dataset_id)


@router.get("/datasets/{dataset_id}/stats", response_model=list[AgentScoringStatsModel])
def agent_stats_endpoint(dataset_id: str) -> list[AgentScoringStatsModel]:
    """Kết quả các run đã chạy trên một bộ, gộp theo agent + model."""
    return common.run(scoring_runs.agent_stats, dataset_id)


@router.post("/runs", response_model=AgentScoringRunModel, status_code=201)
def create_run_endpoint(body: AgentScoringRunCreateModel) -> AgentScoringRunModel:
    """Chạy một hoặc nhiều câu ở nền; trả về ngay với trạng thái `queued`."""
    return common.run(scoring_runs.create_run, body)


@router.get("/runs", response_model=list[AgentScoringRunModel])
def list_runs_endpoint() -> list[AgentScoringRunModel]:
    """Lịch sử chạy, mới nhất trước."""
    return common.run(scoring_runs.list_runs)


@router.get("/runs/{run_id}", response_model=AgentScoringRunDetailModel)
def get_run_endpoint(run_id: str) -> AgentScoringRunDetailModel:
    """Tiến độ, điểm và trạng thái từng câu của một run."""
    return common.run(scoring_runs.get_run, run_id)


@router.get("/runs/{run_id}/report", response_class=Response)
def run_report_endpoint(
    run_id: str, format: AgentScoringReportFormatEnum = AgentScoringReportFormatEnum.xlsx
) -> Response:
    """Tải báo cáo của run (Excel hoặc Markdown): tổng quan, theo database, câu sai kèm SQL."""
    return Response(
        common.run(scoring_report.build, run_id, format),
        media_type=REPORT_MEDIA_TYPES[format],
        headers={
            "Content-Disposition": f'attachment; filename="scoring-{run_id}.{format.value}"'
        },
    )


@router.post("/runs/{run_id}/stop", response_model=AgentScoringRunModel)
def stop_run_endpoint(run_id: str) -> AgentScoringRunModel:
    """Dừng sau câu đang chạy."""
    return common.run(scoring_runs.stop_run, run_id)


@router.post("/runs/{run_id}/resume", response_model=AgentScoringRunModel)
def resume_run_endpoint(run_id: str) -> AgentScoringRunModel:
    """Chạy tiếp các câu chưa chấm và câu lỗi hạ tầng."""
    return common.run(scoring_runs.resume_run, run_id)

"""Endpoint xác thực: đăng nhập, đăng xuất, tài khoản hiện tại, đổi mật khẩu.

`require_session` là dependency gắn cho mọi router cần đăng nhập (xem api/__init__.py):
request phải có header `Authorization: Bearer <token>` lấy từ `POST /api/auth/login`.
"""

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from starlette.concurrency import run_in_threadpool

from api import common
from schemas import (
    AgentLoginRequestModel,
    AgentLoginResultModel,
    AgentPasswordChangeModel,
    AgentSessionDto,
    AgentUserModel,
)
from service import auth as agent_auth

# Route không cần token: Google chuyển trình duyệt về callback (không mang header được);
# callback tự kiểm tra `state` do server cấp lúc bắt đầu đăng nhập drive.
PUBLIC_ROUTES = {"google_drive_callback_endpoint"}

bearer_scheme = HTTPBearer(auto_error=False, description="Token từ POST /api/auth/login")


async def require_session(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AgentSessionDto | None:
    """
    Dependency: chặn request không có token hợp lệ (401) và gắn user cho service.

    Viết `async` có chủ đích: contextvar gắn ở đây nằm trong context của request,
    nên endpoint `def` (chạy trong threadpool, copy context) đọc lại được user.
    """
    route = request.scope.get("route")
    if getattr(route, "name", "") in PUBLIC_ROUTES:
        return None
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=401,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    session = await run_in_threadpool(
        common.run, agent_auth.authenticate, credentials.credentials
    )
    agent_auth.bind_user(session.user.id)
    return session


def current_session(
    session: AgentSessionDto | None = Depends(require_session),
) -> AgentSessionDto:
    """Phiên của request (cho endpoint luôn cần đăng nhập)."""
    if session is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return session


router = APIRouter(prefix="/auth", tags=["auth"], responses=common.ERROR_RESPONSES)


@router.post("/login", response_model=AgentLoginResultModel)
def login_endpoint(body: AgentLoginRequestModel) -> AgentLoginResultModel:
    """Đăng nhập bằng username / mật khẩu, nhận token Bearer."""
    return common.run(agent_auth.login, body.username, body.password)


@router.post("/logout", status_code=204)
def logout_endpoint(session: AgentSessionDto = Depends(current_session)) -> Response:
    """Đăng xuất: huỷ token đang dùng."""
    common.run(agent_auth.logout, session)
    return Response(status_code=204)


@router.get("/me", response_model=AgentUserModel)
def me_endpoint(session: AgentSessionDto = Depends(current_session)) -> AgentUserModel:
    """Tài khoản của token hiện tại."""
    return session.user


@router.post("/change-password", response_model=AgentUserModel)
def change_password_endpoint(
    body: AgentPasswordChangeModel,
    session: AgentSessionDto = Depends(current_session),
) -> AgentUserModel:
    """Đổi mật khẩu; các phiên khác của tài khoản bị đăng xuất."""
    return common.run(agent_auth.change_password, session, body)

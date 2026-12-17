from fastapi import APIRouter, Depends

from api import agent
from api import auth

# Router tổng của tầng API, mọi endpoint đều dưới prefix /api.
# Mọi endpoint của studio cần token Bearer (trừ /api/auth/login và callback OAuth Google).
api_router = APIRouter(prefix="/api")
api_router.include_router(auth.router)
api_router.include_router(agent.router, dependencies=[Depends(auth.require_session)])

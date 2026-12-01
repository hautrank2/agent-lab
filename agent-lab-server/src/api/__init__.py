from fastapi import APIRouter

from api import agent

# Router tổng của tầng API, mọi endpoint đều dưới prefix /api
api_router = APIRouter(prefix="/api")
api_router.include_router(agent.router)

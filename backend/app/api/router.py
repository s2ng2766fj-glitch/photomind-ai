from fastapi import APIRouter

from app.api.routes.ai_analysis import router as ai_analysis_router
from app.api.routes.analysis import router as analysis_router
from app.api.routes.health import router as health_router
from app.api.routes.recommendations import router as recommendations_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(analysis_router)
api_router.include_router(ai_analysis_router)
api_router.include_router(recommendations_router)


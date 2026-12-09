from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.api.routes.analysis import SUPPORTED_MEDIA_TYPES, read_upload_with_limit
from app.core.config import get_settings
from app.core.concurrency import require_ai_slot
from app.core.rate_limit import limit_ai_analysis, reserve_ai_daily_quota
from app.schemas.ai_analysis import AIImageAnalysisResponse
from app.services.zhipu_analysis import (
    ZhipuAnalysisService,
    get_zhipu_analysis_service,
)
from app.services.image_analysis import (
    ImageAnalysisError,
    analyze_image_bytes,
    prepare_vision_image,
)

router = APIRouter(tags=["analysis", "zhipu"])


@router.post(
    "/analysis/ai",
    response_model=AIImageAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyze a photograph with OpenCV and Zhipu vision",
)
async def analyze_photo_with_ai(
    request: Request,
    file: UploadFile = File(description="JPG, JPEG, PNG, or WEBP photograph"),
    _slot: None = Depends(require_ai_slot),
    _rate_limit: None = Depends(limit_ai_analysis),
    zhipu_service: ZhipuAnalysisService = Depends(get_zhipu_analysis_service),
) -> AIImageAnalysisResponse:
    if file.content_type not in SUPPORTED_MEDIA_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported media type. Upload a JPG, JPEG, PNG, or WEBP image.",
        )

    settings = get_settings()
    max_size_bytes = settings.max_upload_size_mb * 1024 * 1024

    try:
        data = await read_upload_with_limit(file, max_size_bytes)
        if not data:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The uploaded file is empty.",
            )

        objective_analysis = await run_in_threadpool(
            analyze_image_bytes,
            data,
            filename=file.filename,
            declared_content_type=file.content_type,
        )
        inline_image = await run_in_threadpool(prepare_vision_image, data)
        if settings.zhipu_live_api_enabled:
            # Reserve the per-IP and global daily budgets atomically immediately
            # before the one-and-only upstream attempt. Never refund failed calls.
            await reserve_ai_daily_quota(request)
        ai_result = await zhipu_service.analyze(
            image_bytes=inline_image,
            metrics=objective_analysis,
        )

        return AIImageAnalysisResponse(
            **objective_analysis.model_dump(),
            ai_analysis=ai_result.analysis,
            model=ai_result.model,
            elapsed_ms=ai_result.elapsed_ms,
        )
    except ImageAnalysisError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    finally:
        await file.close()

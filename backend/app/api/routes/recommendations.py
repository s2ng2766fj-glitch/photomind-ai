from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.api.routes.analysis import SUPPORTED_MEDIA_TYPES, read_upload_with_limit
from app.core.config import get_settings
from app.core.concurrency import require_analysis_slot
from app.core.rate_limit import limit_recommendations
from app.schemas.recommendations import PostProcessingRecommendation
from app.services.image_analysis import ImageAnalysisError, analyze_image_bytes
from app.services.post_processing_recommendation import (
    create_post_processing_recommendation,
)

router = APIRouter(tags=["recommendations"])


@router.post(
    "/analysis/recommendations",
    response_model=PostProcessingRecommendation,
    status_code=status.HTTP_200_OK,
    summary="Generate offline Lightroom parameter recommendations",
)
async def recommend_post_processing(
    file: UploadFile = File(description="JPG, JPEG, PNG, or WEBP photograph"),
    _slot: None = Depends(require_analysis_slot),
    _rate_limit: None = Depends(limit_recommendations),
) -> PostProcessingRecommendation:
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
        return await run_in_threadpool(
            create_post_processing_recommendation,
            objective_analysis,
        )
    except ImageAnalysisError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    finally:
        await file.close()

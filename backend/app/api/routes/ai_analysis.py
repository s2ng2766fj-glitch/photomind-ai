from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.api.routes.analysis import SUPPORTED_MEDIA_TYPES, read_upload_with_limit
from app.core.config import get_settings
from app.schemas.ai_analysis import AIImageAnalysisResponse
from app.services.gemini_analysis import (
    GeminiAnalysisService,
    get_gemini_analysis_service,
)
from app.services.image_analysis import (
    ImageAnalysisError,
    analyze_image_bytes,
    prepare_gemini_image,
)

router = APIRouter(tags=["analysis", "gemini"])


@router.post(
    "/analysis/ai",
    response_model=AIImageAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyze a photograph with OpenCV and Gemini vision",
)
async def analyze_photo_with_ai(
    file: UploadFile = File(description="JPG, JPEG, PNG, or WEBP photograph"),
    gemini_service: GeminiAnalysisService = Depends(get_gemini_analysis_service),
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
        inline_image = await run_in_threadpool(prepare_gemini_image, data)
        ai_result = await gemini_service.analyze(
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

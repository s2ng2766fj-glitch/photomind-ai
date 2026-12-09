from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.concurrency import require_analysis_slot
from app.core.rate_limit import limit_image_analysis
from app.schemas.analysis import ImageAnalysisResponse
from app.services.image_analysis import ImageAnalysisError, analyze_image_bytes

router = APIRouter(tags=["analysis"])

SUPPORTED_MEDIA_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
READ_CHUNK_SIZE = 1024 * 1024


async def read_upload_with_limit(file: UploadFile, max_size_bytes: int) -> bytes:
    chunks: list[bytes] = []
    total_size = 0

    while chunk := await file.read(READ_CHUNK_SIZE):
        total_size += len(chunk)
        if total_size > max_size_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"The uploaded image exceeds the {max_size_bytes // (1024 * 1024)} MB limit.",
            )
        chunks.append(chunk)

    return b"".join(chunks)


@router.post(
    "/analysis",
    response_model=ImageAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyze an uploaded photograph",
)
async def analyze_photo(
    file: UploadFile = File(description="JPG, JPEG, PNG, or WEBP photograph"),
    _slot: None = Depends(require_analysis_slot),
    _rate_limit: None = Depends(limit_image_analysis),
) -> ImageAnalysisResponse:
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

        return await run_in_threadpool(
            analyze_image_bytes,
            data,
            filename=file.filename,
            declared_content_type=file.content_type,
        )
    except ImageAnalysisError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail=exc.message,
        ) from exc
    finally:
        await file.close()

from app.schemas.analysis import ImageAnalysisResponse


def _histogram_percentile(histogram: list[int], percentile: float) -> int:
    total = sum(histogram)
    if total <= 0:
        return 0
    target = total * percentile
    cumulative = 0
    for index, count in enumerate(histogram):
        cumulative += count
        if cumulative >= target:
            return index
    return 255


def build_analysis_context(metrics: ImageAnalysisResponse) -> dict[str, object]:
    histogram = metrics.exposure.histogram
    histogram_summary = {
        "p10": _histogram_percentile(histogram, 0.10),
        "median": _histogram_percentile(histogram, 0.50),
        "p90": _histogram_percentile(histogram, 0.90),
        "peak_bin": max(range(len(histogram)), key=histogram.__getitem__),
    }
    return {
        "image_info": metrics.image_info.model_dump(),
        "exposure": {
            **metrics.exposure.model_dump(exclude={"histogram"}),
            "histogram_summary": histogram_summary,
        },
        "contrast": metrics.contrast.model_dump(),
        "sharpness": metrics.sharpness.model_dump(),
        "color": metrics.color.model_dump(),
        "exif": metrics.exif.model_dump(),
        "processing_warnings": metrics.warnings,
    }

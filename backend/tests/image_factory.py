from io import BytesIO

from PIL import Image, TiffImagePlugin


def make_image_bytes(
    image_format: str,
    *,
    size: tuple[int, int] = (48, 32),
    color: tuple[int, int, int] = (96, 128, 160),
    exif: Image.Exif | None = None,
) -> bytes:
    output = BytesIO()
    save_options: dict[str, object] = {}
    if exif is not None:
        save_options["exif"] = exif
    Image.new("RGB", size, color).save(output, format=image_format, **save_options)
    return output.getvalue()


def make_camera_exif(*, orientation: int = 1, iso: int = 200) -> Image.Exif:
    exif = Image.Exif()
    exif[274] = orientation
    exif[271] = "PhotoMind Camera Co."
    exif[272] = "Test Camera"
    exif[42036] = "Prime 50mm"
    exif[37386] = TiffImagePlugin.IFDRational(50, 1)
    exif[33437] = TiffImagePlugin.IFDRational(28, 10)
    exif[33434] = TiffImagePlugin.IFDRational(1, 125)
    exif[34855] = iso
    exif[36867] = "2026:12:08 15:00:00"
    return exif

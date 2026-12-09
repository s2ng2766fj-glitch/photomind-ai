"""Generate synthetic preview fixtures with the project's Pillow dependency."""

import sys
from pathlib import Path

from PIL import Image


def main() -> None:
    path = Path(sys.argv[1])
    path.mkdir(parents=True, exist_ok=True)

    sample = Image.new("RGB", (384, 256))
    clamp = lambda value: max(0, min(255, value))
    sample.putdata([
        (clamp(int(x * 255 / 383) + (14 if (x + y) % 2 else -14)),
         clamp(int(x * 255 / 383) + (y % 7) * 3 - 9 - (7 if (x + y) % 2 else -7)),
         clamp(int((x + y) * 255 / 638) + (14 if (x + y) % 2 else -14)))
        for y in range(256)
        for x in range(384)
    ])
    sample.save(path / "sample.png")
    sample.save(path / "sample.jpg", quality=90)
    sample.save(path / "sample.webp", quality=90)
    (path / "broken.png").write_bytes(b"not an image")
    sample.transpose(Image.Transpose.ROTATE_90).save(path / "second.png")
    sample.resize((8000, 6000)).save(path / "large.jpg", quality=89)


if __name__ == "__main__":
    main()

"""Packs the pictures of the game: story pages, portraits, level cards, chapters, album, icons.

    python tools/art/pack.py <folder with story-*.png, face-*.png, level-*.png, chapter-*.png,
                              album-*.png, keyart.png>

Only what lies in the folder is written. The originals are not kept in the repository; prompts are in
tools/art/*.json.
"""

import io
import sys
from pathlib import Path

from PIL import Image

source = Path(sys.argv[1])
root = Path(__file__).resolve().parents[2]
out = root / "public" / "img"
out.mkdir(parents=True, exist_ok=True)


def save(image: Image.Image, name: str, quality: int = 84) -> None:
    image.convert("RGB").save(out / name, "WEBP", quality=quality, method=6)
    print(f"{name:28} {image.size[0]}x{image.size[1]} {(out / name).stat().st_size // 1024} KB")


def fit(image: Image.Image, name: str, most: int, best: int = 90) -> None:
    """Saves with the highest quality that keeps the file below `most` KB."""
    for quality in range(best, 48, -1):
        buffer = io.BytesIO()
        image.convert("RGB").save(buffer, "WEBP", quality=quality, method=6)
        if buffer.tell() <= most * 1024:
            break
    (out / name).write_bytes(buffer.getvalue())
    print(f"{name:28} {image.size[0]}x{image.size[1]} {buffer.tell() // 1024} KB, quality {quality}")


def cover(image: Image.Image, width: int, height: int, x: float = 0.5, y: float = 0.5) -> Image.Image:
    """Scales and crops to fill the size; x and y choose the part that stays."""
    k = max(width / image.width, height / image.height)
    image = image.resize((round(image.width * k), round(image.height * k)), Image.LANCZOS)
    left = round((image.width - width) * x)
    top = round((image.height - height) * y)
    return image.crop((left, top, left + width, top + height))


for path in sorted(source.glob("story-*.png")):
    fit(cover(Image.open(path), 1600, 923), f"{path.stem}.webp", 256, 82)
for path in sorted(source.glob("face-*.png")):
    save(cover(Image.open(path), 320, 320), f"{path.stem}.webp", 86)
for path in sorted(source.glob("level-*.png")):
    fit(cover(Image.open(path), 640, 720), f"{path.stem}.webp", 108)
for path in sorted(source.glob("chapter-*.png")):
    fit(cover(Image.open(path), 1600, 560), f"{path.stem}.webp", 125)
for path in sorted(source.glob("album-*.png")):
    fit(cover(Image.open(path), 512, 512), f"{path.stem}.webp", 54)
key = source / "keyart.png"
if key.exists():
    save(cover(Image.open(key), 1280, 720), "keyart.webp", 86)
    save(cover(Image.open(key), 1200, 630), "share.webp", 84)
    # The icon is the face of the hero.
    face = Image.open(key).convert("RGB").crop((555, 140, 1115, 700))
    for size in (512, 192, 180):
        face.resize((size, size), Image.LANCZOS).save(out / f"icon-{size}.png", optimize=True)

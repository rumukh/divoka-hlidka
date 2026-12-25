"""Packs the pictures of the game: story pages, portraits, level cards, icons.

    python tools/art/pack.py <folder with story-*.png, face-*.png, keyart.png, card-<level>.png>

The originals are not kept in the repository; prompts are in tools/art/*.json, level cards are
screenshots taken with `tools/tour.mjs --size 960x1080 --hud 0`.
"""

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


def cover(image: Image.Image, width: int, height: int, x: float = 0.5, y: float = 0.5) -> Image.Image:
    """Scales and crops to fill the size; x and y choose the part that stays."""
    k = max(width / image.width, height / image.height)
    image = image.resize((round(image.width * k), round(image.height * k)), Image.LANCZOS)
    left = round((image.width - width) * x)
    top = round((image.height - height) * y)
    return image.crop((left, top, left + width, top + height))


for path in sorted(source.glob("story-*.png")):
    save(cover(Image.open(path), 1600, 923), f"{path.stem}.webp", 82)
for path in sorted(source.glob("face-*.png")):
    save(cover(Image.open(path), 320, 320), f"{path.stem}.webp", 86)
for path in sorted(source.glob("card-*.png")):
    save(cover(Image.open(path), 640, 720, 0.5, 0.35), f"{path.stem.replace('card', 'level')}.webp", 84)
key = source / "keyart.png"
if key.exists():
    save(cover(Image.open(key), 1280, 720), "keyart.webp", 86)
    save(cover(Image.open(key), 1200, 630), "share.webp", 84)
    # The icon is the face of the hero.
    face = Image.open(key).convert("RGB").crop((555, 140, 1115, 700))
    for size in (512, 192, 180):
        face.resize((size, size), Image.LANCZOS).save(out / f"icon-{size}.png", optimize=True)

"""Packs the pictures of the game: story pages, portraits, level cards, chapters, album, icons.

    python tools/art/pack.py <folder with story-*.png, face-*.png, level-*.png, chapter-*.png,
                              album-*.png, keyart.png>

Only what lies in the folder is written. The originals are not kept in the repository; prompts are in
tools/art/*.json. The pictures of world 2 are those that post.json lists; they lie in the folder under the
names they get in the game (story-post-intro-1.png, face-razitko.png, stamp-oak-1.png, post-level-oak.png...).
"""

import io
import json
import sys
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat

source = Path(sys.argv[1])
root = Path(__file__).resolve().parents[2]
out = root / "public" / "img"
out.mkdir(parents=True, exist_ok=True)

# World 2: how the names begin, size, and how many KB a picture may have.
post = {Path(entry["file"]).stem for entry in json.loads((Path(__file__).parent / "post.json").read_text(encoding="utf-8"))}
POST_KINDS = {
    "keyart-post": (1280, 720, 200),
    "story-post-": (1600, 923, 230),
    "post-part-": (1536, 1024, 260),
    "post-desk": (1600, 900, 150),
    "post-level-": (640, 720, 100),
    "crew-": (512, 512, 45),
    "face-": (320, 320, 22),
    "stamp-": (384, 480, 38),
}
PAPER = (246, 230, 195)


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


def on_paper(image: Image.Image) -> Image.Image:
    """Gives a sheet of the map the paper that the menu has around it (#f6e6c3), so that no seam is seen."""
    w, h = image.size
    rims = [ImageStat.Stat(image.crop(box)).median for box in ((0, 0, w, 24), (0, h - 24, w, h), (0, 0, 24, h), (w - 24, 0, w, h))]
    seen = [sum(rim[i] for rim in rims) / len(rims) for i in range(3)]
    image = image.point([min(255, round(v * PAPER[i] / seen[i])) for i in range(3) for v in range(256)])
    inside = Image.new("L", (w, h), 0)
    inside.paste(255, (40, 40, w - 40, h - 40))
    return Image.composite(image, Image.new("RGB", (w, h), PAPER), inside.filter(ImageFilter.GaussianBlur(16)))


def night(pattern: str) -> list[Path]:
    """The pictures of world 1 with such a name."""
    return sorted(path for path in source.glob(pattern) if path.stem not in post)


for path in night("story-*.png"):
    fit(cover(Image.open(path), 1600, 923), f"{path.stem}.webp", 256, 82)
for path in night("face-*.png"):
    save(cover(Image.open(path), 320, 320), f"{path.stem}.webp", 86)
for path in night("level-*.png"):
    fit(cover(Image.open(path), 640, 720), f"{path.stem}.webp", 108)
for path in night("chapter-*.png"):
    fit(cover(Image.open(path), 1600, 560), f"{path.stem}.webp", 125)
for path in night("album-*.png"):
    fit(cover(Image.open(path), 512, 512), f"{path.stem}.webp", 54)
key = source / "keyart.png"
if key.exists():
    save(cover(Image.open(key), 1280, 720), "keyart.webp", 86)
    save(cover(Image.open(key), 1200, 630), "share.webp", 84)
    # The icon is the face of the hero.
    face = Image.open(key).convert("RGB").crop((555, 140, 1115, 700))
    for size in (512, 192, 180):
        face.resize((size, size), Image.LANCZOS).save(out / f"icon-{size}.png", optimize=True)

for path in sorted(source.glob("*.png")):
    if path.stem not in post:
        continue
    width, height, most = next(size for kind, size in POST_KINDS.items() if path.stem.startswith(kind))
    picture = cover(Image.open(path).convert("RGB"), width, height)
    fit(on_paper(picture) if path.stem.startswith("post-part-") else picture, f"{path.stem}.webp", most)

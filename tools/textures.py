"""Rebuilds public/textures: tiling materials, noise, small waves and the moon.

    python tools/textures.py               everything
    python tools/textures.py rock moon     only these
    python tools/textures.py --sheet       only the contact sheet .captures/models/sheet-textures.png

Needs numpy, scipy and Pillow (numba, if present, speeds up the blue noise). Downloads are cached
in .captures/textures-src.

Sources: materials by Poly Haven (https://polyhaven.com, CC0). Moon map: NASA's Scientific
Visualization Studio, CGI Moon Kit (public domain).

Every material becomes three 1024 x 1024 images:
    <name>_c.webp  colour, 60 % desaturated, neutral on average, mean linear luminance 0.5
    <name>_n.webp  OpenGL normal map (green points up in the image)
    <name>_m.webp  R ambient occlusion, G roughness, B 0 (the glTF layout, metalness 0)
Image up is +V. Wood grain and bark furrows run along V; roof tiles point down the image.
"""

import io
import json
import math
import os
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "textures")
# The game computes its noise itself; this one is for authoring only.
SOURCE = os.path.join(ROOT, "tools", "source")
CACHE = os.path.join(ROOT, ".captures", "textures-src")
SHEET = os.path.join(ROOT, ".captures", "models", "sheet-textures.png")
AGENT = "DivokaHlidka-TextureBuilder/1.0 (hobby browser game for a child; rebuilds CC0 textures)"
N = 1024
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)

# size: how many units (bat metres) one repeat covers in the game's cartoon scale.
# flatten: how much of the large light/dark patches is removed (they give the repeat away).
# contrast: standard deviation of the logarithm of the luminance.
# relief: strength of the normal map; soften: share of the finest relief that is smoothed away.
SETS = {
    "rock": dict(asset="cliff_side", size=9.0, flatten=0.75, contrast=0.24, relief=0.95, soften=0.45,
                 note="Layered rock, layers run along U."),
    "bark": dict(asset="tree_bark_03", size=3.2, flatten=0.8, contrast=0.27, relief=1.15, soften=0.25,
                 crop=(480, 300, 1300, 1300), overlap=190,
                 note="Deep furrows along V. The lichen-free part of the scan, made tileable again."),
    "wood": dict(asset="rough_wood", size=2.2, flatten=0.85, contrast=0.26, relief=1.0, soften=0.2,
                 scan="4k", crop=(2000, 340, 1660, 1200), overlap=260, feather=100,
                 note="One old weathered beam without joints, grain along V. Planks come from the geometry."),
    "roof": dict(asset="red_plaster_weathered", size=5.0, build="roof",
                 note="Beaver-tail tiles (bobrovka), 10 columns x 12 rows, pointing down the image (-V). "
                      "Tile relief synthesised, clay surface from the scan."),
    "plaster": dict(asset="blue_plaster_weathered", size=7.0, flatten=0.35, contrast=0.13, relief=1.0, soften=0.1,
                    crop=(0, 190, 1650, 1650), overlap=190,
                    note="Old painted wall, stains run down (-V)."),
    "stone": dict(asset="rustic_stone_wall", size=7.0, flatten=0.55, contrast=0.24, relief=0.9, soften=0.4,
                  note="Masonry of irregular rounded blocks, courses along U."),
    "cobble": dict(asset="cobblestone_floor_08", size=5.0, flatten=0.6, contrast=0.27, relief=1.15, soften=0.3,
                   note="Rounded cobblestones."),
    "ground": dict(asset="forest_leaves_02", size=7.0, flatten=0.75, contrast=0.3, relief=0.9, soften=0.75,
                   note="Forest floor with moss cushions, leaves and twigs."),
    "moss": dict(asset="aerial_grass_rock", size=6.0, flatten=1.0, contrast=0.2, relief=1.2, soften=0.35, neutral=0.6, saturation=0.3,
                 note="Soft moss, also good as short grass. A hint of green is left in the colour."),
    "sand": dict(asset="aerial_beach_01", size=12.0, flatten=0.8, contrast=0.12, relief=1.25, soften=0.25,
                 note="Rippled pond bottom, ripples along U."),
    # World 2. These are loaded only by the rounds that need them.
    "litter": dict(asset="leaves_forest_ground", size=5.5, flatten=0.8, contrast=0.36, relief=1.1, soften=0.35, neutral=0.85, saturation=1.0, world=2,
                   note="Fallen leaves. The colours of the leaves are kept."),
    "snow": dict(asset="snow_02", size=8.0, flatten=0.9, contrast=0.07, relief=1.3, soften=0.5, saturation=0.2, world=2,
                 note="Soft fresh snow."),
    "parquet": dict(asset="herringbone_parquet", size=4.5, flatten=0.6, contrast=0.2, relief=1.0, soften=0.2, world=2,
                    note="Polished parquet in a herringbone pattern."),
    "gravel": dict(asset="clean_pebbles", size=4.0, flatten=0.7, contrast=0.32, relief=1.2, soften=0.25, world=2,
                   note="Ballast between the rails."),
    "paving": dict(asset="precast_stone_paving", size=6.0, flatten=0.6, contrast=0.2, relief=1.1, soften=0.2, world=2,
                   note="Large stone slabs."),
    "brick": dict(asset="red_brick", size=4.5, flatten=0.5, contrast=0.2, relief=1.1, soften=0.2, world=2,
                  note="Brick wall, courses along U."),
}

MOON_URL = ("https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720/"
            "lroc_color_poles_4k.tif")


# --------------------------------------------------------------------------------- helpers


def fetch(url, name):
    """Downloads once into the cache and returns the path."""
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        request = urllib.request.Request(url, headers={"User-Agent": AGENT})
        with urllib.request.urlopen(request, timeout=300) as response:
            data = response.read()
        with open(path, "wb") as file:
            file.write(data)
        print(f"  downloaded {name} ({len(data) / 1e6:.1f} MB)")
    return path


def source(asset, size="2k"):
    """The maps of a Poly Haven texture: colour (linear), normal, AO, roughness; plus its credits."""
    with open(fetch(f"https://api.polyhaven.com/files/{asset}", f"{asset}.files.json"), encoding="utf8") as file:
        files = json.load(file)
    with open(fetch(f"https://api.polyhaven.com/info/{asset}", f"{asset}.info.json"), encoding="utf8") as file:
        info = json.load(file)

    def load(key, tag, linear):
        path = fetch(files[key][size]["jpg"]["url"], f"{asset}_{tag}_{size}.jpg")
        data = np.asarray(Image.open(path).convert("RGB"), np.float32) / 255
        return to_linear(data) if linear else data

    color = load("Diffuse", "diff", True)
    normal = load("nor_gl", "nor_gl", False) * 2 - 1
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    if "arm" in files:
        arm = load("arm", "arm", False)
        ao, rough = arm[..., 0], arm[..., 1]
    else:
        ao = load("AO", "ao", False)[..., 0]
        rough = load("Rough", "rough", False)[..., 0]
    credit = {
        "provider": "Poly Haven",
        "asset": asset,
        "name": info["name"],
        "url": f"https://polyhaven.com/a/{asset}",
        "author": ", ".join(info["authors"]),
        "license": "CC0-1.0",
    }
    return color, normal, ao, rough, credit


def to_linear(x):
    return np.where(x <= 0.04045, x / 12.92, ((np.maximum(x, 0) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055).astype(np.float32)


def hexcolor(value):
    value = value.lstrip("#")
    return to_linear(np.array([int(value[i : i + 2], 16) / 255 for i in (0, 2, 4)], np.float32))


def blur(a, sigma):
    """Gaussian blur on the torus."""
    if a.ndim == 3:
        sigma = (sigma, sigma, 0)
    return ndimage.gaussian_filter(a, sigma, mode="wrap")


def resize(a, size):
    """Resamples a float image to size x size; keeps the tiling."""
    h, w = a.shape[:2]
    if h == size and w == size:
        return a
    if h == w and h % size == 0:
        k = h // size
        return a.reshape(size, k, size, k, *a.shape[2:]).mean(axis=(1, 3))
    pad = 16
    wrapped = np.pad(a, ((pad, pad), (pad, pad)) + ((0, 0),) * (a.ndim - 2), mode="wrap")
    layers = [wrapped] if a.ndim == 2 else [wrapped[..., i] for i in range(a.shape[2])]
    box = (pad, pad, pad + w, pad + h)
    out = [np.asarray(Image.fromarray(layer).resize((size, size), Image.Resampling.LANCZOS, box=box)) for layer in layers]
    return out[0] if a.ndim == 2 else np.stack(out, axis=2)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def place(name):
    return os.path.join(SOURCE if name == "noise.png" else OUT, name)


def save(name, data, **options):
    path = place(name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    draft = path + ".tmp"
    kind = "PNG" if name.endswith(".png") else "WEBP"
    Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype(np.uint8)).save(draft, kind, **options)
    os.replace(draft, path)
    return os.path.getsize(path)


# ------------------------------------------------------------------------- maps to final look


def finish_color(color, flatten=0.6, contrast=0.22, saturation=0.4, neutral=0.9):
    """Neutral, desaturated colour detail with a mean linear luminance of 0.5."""
    luma = np.maximum(color @ LUMA, 1e-3)
    low = blur(luma, N / 7)
    flat = luma * (luma.mean() / low) ** flatten
    log = np.log(flat)
    log = (log - log.mean()) / log.std()
    # Gentle shoulders instead of clipped highlights and black holes.
    log = np.where(log > 0, 1.9 * np.tanh(log / 1.9), 2.6 * np.tanh(log / 2.6))
    new = np.exp(log * contrast)
    tint = color / luma[..., None]
    mean = (tint * luma[..., None]).mean(axis=(0, 1)) / luma.mean()
    tint = tint / mean**neutral
    tint = tint / (blur(tint * luma[..., None], N / 9) / blur(luma, N / 9)[..., None]) ** (flatten * 0.7)
    tint = 1 + (tint - 1) * saturation
    tint /= (tint @ LUMA)[..., None]
    out = new[..., None] * tint
    for _ in range(4):
        out *= 0.5 / (out @ LUMA).mean()
        out = np.where(out > 0.8, 0.8 + 0.2 * np.tanh((out - 0.8) / 0.2), out)
    return out


def finish_normal(normal, relief=1.0, soften=0.3):
    """Scales the slopes and calms the finest scratches (they only shimmer at a distance)."""
    slope = normal[..., :2] / np.maximum(normal[..., 2:], 0.12)
    slope = slope * (1 - soften) + blur(slope, 1.6) * soften
    slope -= slope.mean(axis=(0, 1))
    slope *= relief
    out = np.dstack([slope, np.ones(slope.shape[:2], np.float32)])
    return out / np.linalg.norm(out, axis=2, keepdims=True)


def normal_from_height(height):
    """OpenGL normals of a tiling height field (height in pixels, rows run down)."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    out = np.dstack([-dx, dy, np.ones_like(dx)])
    return out / np.linalg.norm(out, axis=2, keepdims=True)


def add_detail(base, detail, amount=1.0):
    """Lays a detail normal map over a base normal map (whiteout blending)."""
    out = np.dstack([
        base[..., 0] + detail[..., 0] * amount,
        base[..., 1] + detail[..., 1] * amount,
        base[..., 2] * detail[..., 2],
    ])
    return out / np.linalg.norm(out, axis=2, keepdims=True)


def height_ao(height, reach=40, directions=14, steps=14, strength=1.0):
    """Ambient occlusion of a tiling height field by horizon search."""
    total = np.zeros_like(height)
    for i in range(directions):
        angle = 2 * math.pi * (i + 0.37) / directions
        horizon = np.zeros_like(height)
        for k in range(1, steps + 1):
            r = reach * (k / steps) ** 1.7
            sx, sy = round(math.cos(angle) * r), round(math.sin(angle) * r)
            if not sx and not sy:
                continue
            rise = np.roll(height, (-sy, -sx), (0, 1)) - height
            fade = 1 - (k - 1) / steps
            horizon = np.maximum(horizon, rise / math.hypot(sx, sy) * fade)
        total += horizon / np.sqrt(1 + horizon * horizon)
    return np.clip(1 - strength * total / directions, 0, 1)


def write_set(name, color, normal, ao, rough):
    """Encodes the three images of a set and returns their sizes in bytes."""
    luma = (color @ LUMA).mean()
    sizes = {}
    # The highest normal quality that keeps the whole set light.
    for quality in (97, 96, 95, 94, 93, 92):
        sizes["n"] = save(f"{name}_n.webp", normal * 0.5 + 0.5, quality=quality, method=6, use_sharp_yuv=True)
        if sizes["n"] < 520_000:
            break
    mask = np.dstack([ao, rough, np.zeros_like(ao)])
    for color_quality, mask_quality in ((88, 84), (84, 76), (79, 66), (74, 55), (68, 45)):
        sizes["c"] = save(f"{name}_c.webp", to_srgb(color), quality=color_quality, method=6, use_sharp_yuv=True)
        sizes["m"] = save(f"{name}_m.webp", mask, quality=mask_quality, method=6)
        if sum(sizes.values()) < 890_000:
            break
    decoded = np.asarray(Image.open(os.path.join(OUT, f"{name}_n.webp")).convert("RGB"), np.float32) / 255 * 2 - 1
    decoded /= np.linalg.norm(decoded, axis=2, keepdims=True)
    error = np.degrees(np.arccos(np.clip((decoded * normal).sum(axis=2), -1, 1)))
    print(
        f"  {name}: luminance {luma:.3f}, AO {ao.mean():.2f}, roughness {rough.mean():.2f}, "
        f"c {sizes['c'] // 1024} + n {sizes['n'] // 1024} (q{quality}, error {error.mean():.1f} deg) + m {sizes['m'] // 1024} "
        f"= {sum(sizes.values()) // 1024} KB"
    )
    return sizes


# --------------------------------------------------------------------------- making it tile


def cheapest_seam(cost, closed):
    """Row index per column of the cheapest left-to-right path; closed: starts and ends in one row."""

    def run(start):
        rows, columns = cost.shape
        total = np.full(rows, np.inf) if start is not None else cost[:, 0].copy()
        if start is not None:
            total[start] = cost[start, 0]
        came = np.zeros((rows, columns), np.int32)
        index = np.arange(rows)
        for x in range(1, columns):
            up = np.concatenate([[np.inf], total[:-1]])
            down = np.concatenate([total[1:], [np.inf]])
            options = np.stack([up, total, down])
            pick = options.argmin(axis=0)
            came[:, x] = index + pick - 1
            total = options[pick, index] + cost[:, x]
        end = int(total.argmin()) if start is None else start
        path = np.zeros(columns, np.int32)
        path[-1] = end
        for x in range(columns - 1, 0, -1):
            path[x - 1] = came[path[x], x]
        return total[end], path

    if not closed:
        return run(None)[1]
    return min((run(s) for s in range(8, cost.shape[0] - 8, 6)), key=lambda r: r[0])[1]


def wrap_rows(maps, overlap, closed, feather=5):
    """Makes a stack of channels tile vertically: the last `overlap` rows are cut into the first.

    `feather` is half the width of the transition. A wide one suits grain that runs across the seam.
    """
    height = maps.shape[0] - overlap
    top, bottom = maps[:overlap], maps[height:]
    cost = ((top - bottom) ** 2).sum(axis=2)
    cost = ndimage.gaussian_filter(cost, 1.5)
    edge = feather + 3
    path = cheapest_seam(cost[edge : overlap - edge], closed) + edge
    rows = np.arange(overlap)[:, None]
    weight = smooth(-feather, feather, rows - path[None, :])[..., None]
    # Large patches mix linearly; the detail is rescaled, so that it does not turn grey in between.
    sigma = max(feather / 3, 2)
    modes = ("nearest", "wrap" if closed else "nearest", "nearest")
    low_a, low_b = (ndimage.gaussian_filter(m, (sigma, sigma, 0), mode=modes) for m in (bottom, top))
    detail = (bottom - low_a) * (1 - weight) + (top - low_b) * weight
    out = maps[:height].copy()
    out[:overlap] = low_a * (1 - weight) + low_b * weight + detail / np.sqrt((1 - weight) ** 2 + weight**2)
    return out


def crop_to_tile(maps, box, overlap, feather=5):
    """Cuts (x, y, width, height) out of a stack of channels and makes it tile again."""
    x, y, w, h = box
    maps = maps[y : y + h + overlap, x : x + w + overlap]
    maps = wrap_rows(maps.transpose(1, 0, 2), overlap, False).transpose(1, 0, 2)
    return wrap_rows(maps, overlap, True, feather)


# ------------------------------------------------------------------------------- materials


def material(name, spec):
    color, normal, ao, rough, credit = source(spec["asset"], spec.get("scan", "2k"))
    if "crop" in spec:
        slope = normal[..., :2] / np.maximum(normal[..., 2:], 0.1)
        stack = np.dstack([color, slope, ao, rough]).astype(np.float32)
        # Seams follow the furrows: relief counts, colour less.
        weights = np.array([1.2, 1.2, 1.2, 1, 1, 0.5, 0.1], np.float32)
        stack = crop_to_tile(stack * weights, spec["crop"], spec["overlap"], spec.get("feather", 5)) / weights
        stack[..., 4] *= stack.shape[0] / stack.shape[1]  # a wide crop is stretched along V
        color, ao, rough = stack[..., :3], stack[..., 5], stack[..., 6]
        normal = np.dstack([stack[..., 3:5], np.ones(ao.shape, np.float32)])
        normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    color, normal, ao, rough = (resize(a, N) for a in (color, normal, ao, rough))
    color = finish_color(np.maximum(color, 0), spec["flatten"], spec["contrast"], spec.get("saturation", 0.4), spec.get("neutral", 0.9))
    normal = finish_normal(normal, spec["relief"], spec["soften"])
    ao = np.clip(ao, 0, 1)
    ao = np.clip(ao / np.percentile(ao, 97), 0, 1)
    return color, normal, ao, np.clip(rough, 0, 1), credit


def build_roof(spec):
    """Beaver-tail tiles: flat clay tiles with a round tail, every row shifted by half a tile."""
    color, detail, _, rough, credit = source(spec["asset"])
    color, detail, rough = (resize(a, N) for a in (color, detail, rough))
    rng = np.random.default_rng(11)
    columns, rows, k = 10, 12, 2  # k: supersampling
    size = N * k
    width, length = size / columns, size / rows
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) + 0.5
    jitter = rng.normal(0, 1, (rows, columns, 8)).astype(np.float32)
    best = np.full((size, size), -1, np.int32)
    drop = np.zeros((size, size), np.float32)  # distance to the tail edge, up the slope
    side = np.zeros((size, size), np.float32)  # -1..1 across the tile
    # The topmost tile wins, so paint from the bottom row up, each row over the one below it.
    for step in range(rows + 2, -3, -1):
        row = step % rows
        shift = 0.5 * (step % 2) * width
        wave = 2.2 * k * np.sin(2 * math.pi * (x / size * 2 + row * 0.37))
        local = (x - shift) % size
        column = np.minimum((local // width).astype(np.int32), columns - 1)
        j = jitter[row, column]
        u = (local / width - column) * 2 - 1
        u = u + j[..., 0] * 0.012
        turn = j[..., 1] * 0.022
        edge = (step + 1) * length + wave + j[..., 2] * 0.022 * length + u * turn * width
        # Tail: an arc a little flatter than a half circle.
        arc = 0.42 * width * (1 - np.sqrt(np.clip(1 - (np.abs(u) * 0.93) ** 2.2, 0, 1)))
        gap = edge - arc - y
        inside = (gap > 0) & (gap < length * 2.4) & (np.abs(u) < 0.985)
        best = np.where(inside, row * columns + column, best)
        drop = np.where(inside, gap, drop)
        side = np.where(inside, u, side)
    best = np.where(best < 0, 0, best)
    values = jitter.reshape(-1, 8)[best]
    along = drop / length  # 0 at the tail
    thick = 0.13 * width
    height = thick * (1.35 - 0.62 * along)
    height += 0.05 * width * (1 - side**2)  # slightly arched across
    height += values[..., 3] * 0.016 * width + values[..., 4] * side * 0.018 * width
    # Rounded rims at the tail and at the sides.
    rim = np.minimum(drop, (0.985 - np.abs(side)) * width * 0.5)
    height -= thick * 0.42 * (1 - smooth(0, 0.085 * width, rim)) ** 2
    height = blur(height.astype(np.float32), 0.9 * k)
    height = resize(height, N) / k
    rim, along, side = (resize(a.astype(np.float32), N) for a in (rim / k, along, side))
    tile = best[k // 2 :: k, k // 2 :: k]
    values = jitter.reshape(-1, 8)[tile]

    # Every tile gets its own piece of clay.
    offset = rng.integers(0, N, (rows * columns, 2))
    yy, xx = np.mgrid[0:N, 0:N]
    pick = ((yy + offset[tile, 0]) % N, (xx + offset[tile, 1]) % N)
    clay, grain, clay_rough = color[pick], detail[pick], rough[pick]
    normal = add_detail(normal_from_height(height * 1.05), grain, 1.1)
    ao = height_ao(height, 34, strength=1.35)
    ao = np.clip(ao / np.percentile(ao, 90), 0, 1)

    base = finish_color(clay, 0.15, 0.13)
    fired = np.exp(values[..., 5] * 0.13)  # some tiles were fired longer than others
    warm = values[..., 6][..., None] * np.array([0.04, -0.003, -0.04], np.float32)
    base = base * fired[..., None] * (1 + warm)
    worn = np.exp(-((rim - 3.4) ** 2) / 5.0) * smooth(0.75, 0.1, along)
    base *= (1 + 0.22 * worn)[..., None]
    noise = fbm(6, 5, 21)
    soot = smooth(0.35, 0.95, along) * (0.55 + 0.45 * noise)  # dirt collects under the tail above
    base *= (1 - 0.34 * soot)[..., None]
    lichen = smooth(0.66, 0.8, fbm(9, 5, 5)) * smooth(0.45, 0.62, fbm(40, 3, 6))
    base = base * (1 - 0.5 * lichen[..., None]) + 0.5 * lichen[..., None] * np.array([0.62, 0.66, 0.54])
    base *= (0.62 + 0.38 * ao)[..., None]
    base *= 0.5 / (base @ LUMA).mean()
    base = np.where(base > 0.85, 0.85 + 0.15 * np.tanh((base - 0.85) / 0.15), base)
    base *= 0.5 / (base @ LUMA).mean()
    roughness = np.clip(0.74 + (clay_rough - clay_rough.mean()) * 0.6 + 0.12 * soot + 0.12 * lichen - 0.08 * worn, 0, 1)
    return base, finish_normal(normal, 1.0, 0.15), ao, roughness, credit


# -------------------------------------------------------------------------- noise and water


def gradient_noise(cells, seed, size=N):
    """Perlin noise that repeats after `cells` cells, about -1..1."""
    rng = np.random.default_rng(seed)
    angle = rng.random((cells, cells)) * 2 * math.pi
    grad = np.stack([np.cos(angle), np.sin(angle)], axis=-1)
    p = np.arange(size) * cells / size
    i = p.astype(int)
    f = p - i
    fade = f * f * f * (f * (f * 6 - 15) + 10)

    def corner(dy, dx):
        g = grad[np.ix_((i + dy) % cells, (i + dx) % cells)]
        return g[..., 0] * (f[None, :] - dx) + g[..., 1] * (f[:, None] - dy)

    u, v = fade[None, :], fade[:, None]
    top = corner(0, 0) * (1 - u) + corner(0, 1) * u
    bottom = corner(1, 0) * (1 - u) + corner(1, 1) * u
    return ((top * (1 - v) + bottom * v) * 1.41).astype(np.float32)


def fbm(cells, octaves, seed, size=N, gain=0.5):
    """Tiling fractal noise, stretched to 0..1."""
    total = sum(gradient_noise(cells * 2**o, seed * 101 + o, size) * gain**o for o in range(octaves))
    lo, hi = np.percentile(total, (0.4, 99.6))
    return np.clip((total - lo) / (hi - lo), 0, 1).astype(np.float32)


def blue_noise(size, seed=1):
    """Void-and-cluster dither mask (Ulichney 1993), values 0..1."""
    reach = 7
    grid = np.arange(-reach, reach + 1)
    kernel = np.exp(-(grid[:, None] ** 2 + grid[None, :] ** 2) / (2 * 1.9**2)).astype(np.float32)
    try:
        from numba import njit
    except ImportError:
        njit = None
    rng = np.random.default_rng(seed)
    total = size * size
    start = np.zeros((size, size), bool)
    start.ravel()[rng.choice(total, total // 10, replace=False)] = True

    def solve(pattern, kernel, reach):
        size = pattern.shape[0]
        energy = np.zeros((size, size), np.float32)

        def splat(y, x, sign):
            for a in range(-reach, reach + 1):
                for b in range(-reach, reach + 1):
                    energy[(y + a) % size, (x + b) % size] += sign * kernel[a + reach, b + reach]

        def extreme(value, largest):
            best, at = -1e30, 0
            flat_e, flat_p = energy.ravel(), pattern.ravel()
            for i in range(flat_e.size):
                if flat_p[i] == value:
                    e = flat_e[i] if largest else -flat_e[i]
                    if e > best:
                        best, at = e, i
            return at // size, at % size

        ones = 0
        for y in range(size):
            for x in range(size):
                if pattern[y, x]:
                    splat(y, x, 1.0)
                    ones += 1
        # Spread the first points evenly.
        for _ in range(size * size):
            y, x = extreme(True, True)
            pattern[y, x] = False
            splat(y, x, -1.0)
            v, w = extreme(False, False)
            pattern[v, w] = True
            splat(v, w, 1.0)
            if v == y and w == x:
                break
        first, saved = pattern.copy(), energy.copy()
        rank = np.zeros((size, size), np.int64)
        for r in range(ones - 1, -1, -1):
            y, x = extreme(True, True)
            pattern[y, x] = False
            splat(y, x, -1.0)
            rank[y, x] = r
        pattern[:] = first
        energy[:] = saved
        for r in range(ones, size * size):
            y, x = extreme(False, False)
            pattern[y, x] = True
            splat(y, x, 1.0)
            rank[y, x] = r
        return rank

    if njit:
        return ((njit(solve)(start, kernel, reach) + 0.5) / total).astype(np.float32)
    # Without numba: repeated high-pass filtering and histogram equalising, nearly as good.
    value = rng.random((size, size)).astype(np.float32)
    for _ in range(40):
        value = value - blur(value, 1.5)
        value.ravel()[value.ravel().argsort()] = (np.arange(total) + 0.5) / total
    return value


def build_noise():
    size = 512
    low = fbm(4, 5, 1, size)
    high = fbm(32, 4, 2, size, 0.6)
    rng = np.random.default_rng(8)
    cells = 14
    jitter = rng.uniform(0.08, 0.92, (cells, cells, 2))
    centres = ((np.stack(np.mgrid[0:cells, 0:cells], axis=-1) + jitter) / cells * size).reshape(-1, 2) % size
    points = np.stack(np.mgrid[0:size, 0:size], axis=-1).reshape(-1, 2).astype(float)
    distance = cKDTree(centres, boxsize=size).query(points)[0].reshape(size, size)
    worley = np.clip(distance / np.percentile(distance, 99.7), 0, 1)
    blue = blue_noise(size)
    bytes_ = save("noise.png", np.dstack([low, high, worley, blue]), optimize=True)
    print(f"  noise.png {bytes_ // 1024} KB")
    return {
        "file": "../../tools/source/noise.png",
        "size": size,
        "channels": {
            "r": "low-frequency fbm, 4 cells per repeat, 5 octaves",
            "g": "high-frequency fbm, 32 cells per repeat, 4 octaves",
            "b": f"Worley distance to the nearest point, {cells} x {cells} cells, 0 at the points",
            "a": "blue noise (void and cluster), uniform",
        },
        "colorSpace": "linear",
        "note": "Alpha is data: load it without premultiplied alpha.",
        "source": {"provider": "tools/textures.py", "license": "CC0-1.0"},
    }


def build_water():
    """Calm small waves: a random sea from a short-wave spectrum, blowing mostly one way."""
    rng = np.random.default_rng(17)
    f = np.fft.fftfreq(N, 1 / N)
    kx, ky = np.meshgrid(f, f)
    k = np.hypot(kx, ky)
    k[0, 0] = 1
    towards = (kx * math.cos(0.5) + ky * math.sin(0.5)) / k
    swell = np.exp(-((np.log(k / 7.5)) ** 2) / (2 * 0.38**2)) * (0.25 + 0.75 * towards**2)
    chop = 0.13 * np.exp(-((np.log(k / 21)) ** 2) / (2 * 0.42**2)) * (0.6 + 0.4 * towards**2)
    ripple = 0.008 * np.exp(-((np.log(k / 60)) ** 2) / (2 * 0.4**2))
    amplitude = (swell + chop + ripple) / k**0.6
    amplitude[0, 0] = 0
    phase = np.fft.fft2(rng.normal(0, 1, (N, N)))
    height = np.fft.ifft2(phase * amplitude).real
    height /= height.std()
    # Real waves have narrow crests and wide troughs.
    height = height + 0.16 * (height**2 - 1)
    height *= 0.16 / np.hypot(np.gradient(height)[0], np.gradient(height)[1]).std() * 0.55
    normal = normal_from_height(height.astype(np.float32))
    bytes_ = save("waternormal.webp", normal * 0.5 + 0.5, quality=96, method=6, use_sharp_yuv=True)
    tilt = np.degrees(np.arccos(normal[..., 2]))
    print(f"  waternormal.webp {bytes_ // 1024} KB, tilt mean {tilt.mean():.1f} max {tilt.max():.1f} deg")
    return {
        "file": "waternormal.webp",
        "size": 14.0,
        "colorSpace": "linear",
        "note": "OpenGL normal map of small calm waves. Scroll two copies with different scales and directions.",
        "source": {"provider": "tools/textures.py", "license": "CC0-1.0"},
    }


# ------------------------------------------------------------------------------------ moon


def build_moon():
    """The near side of the Moon as a soft storybook disc."""
    path = fetch(MOON_URL, "moon_lroc_color_poles_4k.tif")
    source_map = to_linear(np.asarray(Image.open(path).convert("RGB"), np.float32) / 255)
    grey = source_map @ LUMA
    # Merge crater speckle into calm areas but keep the edges of the seas and the big rays.
    soft = ndimage.gaussian_filter(grey, (2.2, 2.2), mode=("nearest", "wrap"))
    wide = ndimage.gaussian_filter(grey, (9, 9), mode=("nearest", "wrap"))
    grey = wide + (soft - wide) * 0.75 + (grey - soft) * 0.5

    k = 3
    size = N * k
    radius = (N / 2 - 4) * k
    axis = (np.arange(size) + 0.5 - size / 2) / radius
    x, y = np.meshgrid(axis, -axis)
    rr = x * x + y * y
    # Just outside the disc the edge colour continues, so that filtering finds no dark fringe.
    r = np.sqrt(rr)
    clamp = np.minimum(1, 0.9995 / np.maximum(r, 1e-6))
    x, y = x * clamp, y * clamp
    z = np.sqrt(np.maximum(1 - x * x - y * y, 0))
    latitude, longitude = np.arcsin(np.clip(y, -1, 1)), np.arctan2(x, z)
    h, w = grey.shape
    rows = (0.5 - latitude / math.pi) * h - 0.5
    cols = (longitude / (2 * math.pi) + 0.5) * w - 0.5
    disc = ndimage.map_coordinates(grey, [rows, cols], order=1, mode="nearest").astype(np.float32)
    cover = np.clip((1 - r) * radius + 0.5, 0, 1).astype(np.float32)

    inside = disc[rr < 0.97]
    lo, hi = np.percentile(inside, (1.5, 99.2))
    t = np.clip((disc - lo) / (hi - lo), 0, 1.15)
    t = t**0.72
    t = 0.04 + 0.93 * (t * 0.85 + smooth(0.08, 0.92, t) * 0.15)
    # Maria blue-grey, highlands ivory, rays almost white.
    stops = np.array([0.0, 0.28, 0.55, 0.8, 1.05])
    colors = np.stack([to_srgb(hexcolor(c)) for c in ("#8c97ac", "#aab0b8", "#d9d2bd", "#fbecc6", "#fffaea")])
    rgb = np.dstack([np.interp(t, stops, colors[:, c]) for c in range(3)]).astype(np.float32)
    rgb, cover = resize(to_linear(rgb), N), resize(cover, N)
    bytes_ = save("moon.webp", np.dstack([to_srgb(rgb), cover]), quality=93, method=6, exact=True)
    print(f"  moon.webp {bytes_ // 1024} KB")
    return {
        "file": "moon.webp",
        "colorSpace": "srgb",
        "radius": round((N / 2 - 4) / N, 4),
        "note": "Full moon without shading on a transparent background, north up. radius: share of the image width.",
        "source": {
            "provider": "NASA's Scientific Visualization Studio",
            "asset": "CGI Moon Kit, LROC colour map with poles, 4k",
            "url": "https://svs.gsfc.nasa.gov/4720",
            "author": "NASA's Scientific Visualization Studio (Ernie Wright, Noah Petro), LRO/LROC data",
            "license": "public domain",
        },
    }


# ---------------------------------------------------------------------------- contact sheet


def read(name):
    return np.asarray(Image.open(place(name)), np.float32) / 255


def lit(name, light=(-0.62, 0.42, 0.66), tint=(1.0, 0.93, 0.84)):
    """A flat wall of the finished material in raking light."""
    c = to_linear(read(f"{name}_c.webp")[..., :3])
    n = read(f"{name}_n.webp")[..., :3] * 2 - 1
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    m = read(f"{name}_m.webp")
    sun = np.array(light) / np.linalg.norm(light)
    half = sun + np.array([0, 0, 1])
    half /= np.linalg.norm(half)
    diffuse = np.clip(n @ sun, 0, 1)
    gloss = 2 / np.maximum(m[..., 1], 0.2) ** 4
    shine = np.clip(n @ half, 0, 1) ** gloss * 0.10
    ambient = np.array([0.17, 0.21, 0.36]) * m[..., :1]
    return c * np.array(tint) * (diffuse[..., None] * 1.5 + ambient) + shine[..., None] * 0.3


def contact_sheet():
    names = [n for n in SETS if os.path.exists(os.path.join(OUT, f"{n}_c.webp"))]
    big, small, gap, title = 440, 142, 7, 34
    cell_w, cell_h = big + 14, title + big + small + 2 * gap + 8
    columns = 5
    rows = math.ceil(len(names) / columns)
    sheet = Image.new("RGB", (columns * cell_w + 14, rows * cell_h + 14 + title + big + 10), (24, 26, 36))
    draw = ImageDraw.Draw(sheet)
    font, tiny = (ImageFont.truetype("arial.ttf", s) for s in (20, 14))

    def put(data, x, y, size):
        image = Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype(np.uint8))
        sheet.paste(image.resize((size, size), Image.Resampling.LANCZOS), (x, y))

    for i, name in enumerate(names):
        x, y = 14 + i % columns * cell_w, 10 + i // columns * cell_h
        spec = SETS[name]
        draw.text((x, y), name, (255, 236, 200), font)
        draw.text((x + 110, y + 5), f"{spec['size']:g} units, {spec['asset']}, 2 x 2", (165, 172, 200), tiny)
        put(to_srgb(np.tile(lit(name), (2, 2, 1))), x, y + title - 6, big)
        for j, tag in enumerate("cnm"):
            put(read(f"{name}_{tag}.webp")[..., :3], x + j * (small + gap), y + title - 6 + big + gap, small)
    y = 10 + rows * cell_h
    noise = read("noise.png")
    draw.text((14, y), "noise.png: R, G, B, A", (255, 236, 200), font)
    for j in range(4):
        half = big // 2 - 3
        put(np.repeat(noise[..., j : j + 1], 3, 2), 14 + j % 2 * (half + 6), y + title - 6 + j // 2 * (half + 6), half)
    x = 14 + cell_w
    draw.text((x, y), "waternormal.webp", (255, 236, 200), font)
    put(read("waternormal.webp")[..., :3], x, y + title - 6, big)
    x += cell_w
    water = np.tile(read("waternormal.webp")[..., :3] * 2 - 1, (2, 2, 1))
    ray = np.array([0.15, 0.75, 0.42]) / np.linalg.norm([0.15, 0.75, 0.42])
    view = np.array([0.0, -0.72, 0.69])
    half_ = (ray + view) / np.linalg.norm(ray + view)
    shine = np.clip(water @ half_, 0, 1) ** 260 * 3.0
    sky = np.clip(1 - water[..., 1] * 1.8, 0, 2)[..., None] * np.array([0.012, 0.035, 0.09])
    draw.text((x, y), "waves in moonlight, 2 x 2", (255, 236, 200), font)
    put(to_srgb(sky + shine[..., None] * np.array([1.0, 0.95, 0.82])), x, y + title - 6, big)
    x += cell_w
    moon = read("moon.webp")
    night = to_linear(np.array([0x10, 0x16, 0x40], np.float32) / 255)
    draw.text((x, y), "moon.webp", (255, 236, 200), font)
    put(to_srgb(to_linear(moon[..., :3]) * moon[..., 3:] + night * (1 - moon[..., 3:])), x, y + title - 6, big)
    os.makedirs(os.path.dirname(SHEET), exist_ok=True)
    sheet.save(SHEET)
    print("SHEET", os.path.relpath(SHEET, ROOT), sheet.size)


# ------------------------------------------------------------------------------------ main


def main():
    wanted = [a for a in sys.argv[1:] if not a.startswith("-")]
    index_path = os.path.join(OUT, "textures.json")
    index = {"sets": {}, "extra": {}}
    if os.path.exists(index_path):
        with open(index_path, encoding="utf8") as file:
            index = json.load(file)
    index["about"] = (
        "Built by tools/textures.py. c: sRGB colour detail, mean linear luminance 0.5, so multiply it by 2 x the vertex "
        "colour. n: OpenGL normal map. m: R ambient occlusion, G roughness, B 0. size: units covered by one repeat; "
        "uv = metres / size. Image up is +V."
    )
    if "--sheet" not in sys.argv:
        for name, spec in SETS.items():
            if wanted and name not in wanted:
                continue
            build = build_roof if spec.get("build") == "roof" else None
            color, normal, ao, rough, credit = build(spec) if build else material(name, spec)
            sizes = write_set(name, color.astype(np.float32), normal.astype(np.float32), ao, rough)
            index["sets"][name] = {
                "files": {k: f"{name}_{k}.webp" for k in "cnm"},
                "size": spec["size"],
                "pixels": N,
                "bytes": sum(sizes.values()),
                "note": spec["note"],
                "source": credit,
            }
            if "world" in spec:
                index["sets"][name]["world"] = spec["world"]
        for name, build in (("noise", build_noise), ("waternormal", build_water), ("moon", build_moon)):
            if not wanted or name in wanted:
                index["extra"][name] = build()
        index["sets"] = {n: index["sets"][n] for n in SETS if n in index["sets"]}
        with open(index_path, "w", encoding="utf8", newline="\n") as file:
            json.dump(index, file, indent=2, ensure_ascii=False)
            file.write("\n")
    contact_sheet()


if __name__ == "__main__":
    main()

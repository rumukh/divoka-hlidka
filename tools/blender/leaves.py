"""Leaf atlas: models leaf sprays, renders them and packs public/textures/leaves.{png,webp,json}.

    blender.exe --background --factory-startup --python tools/blender/leaves.py [-- --cells 0,4 --keep]

Every cell is a real little sculpture (curved blades with midrib, veins and quilted surface, twigs,
needles), rendered orthographically with a transparent film at twice the final size. The result has
straight alpha and the leaf colour is bled over the whole cell, so mipmaps show no fringe.
`--cells` renders only these cells and takes the others from the cache, `--keep` keeps the cache.
"""

import json
import math
import os
import shutil
import struct
import subprocess
import sys
import time
import zlib

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403
import numpy as np  # noqa: E402

CELL, GRID, OVERSAMPLE, SAMPLES = 512, 4, 2, 128
BORDER = 9  # clear pixels at the cell borders
TEXTURES = os.path.join(ROOT, "public", "textures")
# Only for authoring: the lossless atlas and its map are not part of the game.
SOURCE = os.path.join(ROOT, "tools", "source")
WORK = os.path.join(CAPTURES, "_leaves")
NAMES = [
    "oak", "oak2", "birch", "linden",
    "willow", "willow2", "spruce", "spruce2",
    "fern", "grass", "reed", "ivy",
    "bush", "waterweed", "clover", "deadleaves",
]
PI = math.pi


# ----------------------------------------------------------------------------------- helpers


def col(value):
    return np.array(srgb(value))


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def curve(x, xs, ys):
    """Smooth (monotone cubic) interpolation of a small table."""
    xs, ys, x = np.asarray(xs, float), np.asarray(ys, float), np.asarray(x, float)
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.empty(len(xs))
    m[0], m[-1] = d[0], d[-1]
    same = d[:-1] * d[1:] > 0
    m[1:-1] = np.where(same, 2 * d[:-1] * d[1:] / np.where(same, d[:-1] + d[1:], 1), 0)
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(h) - 1)
    t = np.clip((x - xs[i]) / h[i], 0, 1)
    return (
        ys[i] * (1 + 2 * t) * (1 - t) ** 2
        + m[i] * h[i] * t * (1 - t) ** 2
        + ys[i + 1] * t * t * (3 - 2 * t)
        + m[i + 1] * h[i] * t * t * (t - 1)
    )


def turn(heading, pitch=0.0, roll=0.0):
    """Rotation of a leaf (+Y along the blade, +Z its upper side). Heading in degrees, 90 is up."""
    a, p, r = math.radians(heading - 90), math.radians(pitch), math.radians(roll)
    ca, sa, cp, sp, cr, sr = math.cos(a), math.sin(a), math.cos(p), math.sin(p), math.cos(r), math.sin(r)
    rz = np.array([[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    ry = np.array([[cr, 0, sr], [0, 1, 0], [-sr, 0, cr]])
    return rz @ rx @ ry


class Geo:
    """Collects quad grids with vertex colours and turns them into one mesh."""

    def __init__(self):
        self.verts, self.colors, self.faces, self.count = [], [], [], 0

    def grid(self, points, colors, closed=False):
        rows, cols = points.shape[:2]
        index = np.arange(rows * cols).reshape(rows, cols) + self.count
        if closed:
            index = np.concatenate([index, index[:, :1]], 1)
        quads = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1)
        self.verts.append(points.reshape(-1, 3))
        self.colors.append(np.broadcast_to(colors, points.shape).reshape(-1, 3))
        self.faces.append(quads.reshape(-1, 4))
        self.count += rows * cols

    def tube(self, path, radii, color, sides=8):
        """Round twig; `color` is one colour or one per point."""
        path = np.asarray(path, float)
        n = len(path)
        radii = np.broadcast_to(np.asarray(radii, float), (n,))
        tangent = np.gradient(path, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1, keepdims=True) + 1e-9
        ref = np.array([0.0, 0.0, 1.0])
        side = np.cross(tangent, ref)
        bad = np.linalg.norm(side, axis=1) < 1e-3
        side[bad] = np.cross(tangent[bad], [1.0, 0, 0])
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        up = np.cross(side, tangent)
        a = np.arange(sides) / sides * 2 * PI
        ring = side[:, None] * np.cos(a)[None, :, None] + up[:, None] * np.sin(a)[None, :, None]
        points = path[:, None] + ring * radii[:, None, None]
        color = np.broadcast_to(np.asarray(color, float), (n, 3))
        self.grid(points, np.repeat(color[:, None], sides, 1), closed=True)

    def extent(self):
        v = np.concatenate(self.verts)
        return v.min(0), v.max(0)

    def fit(self, box=(-1, -1, 1, 1), stretch=1.12, anchor=(0.5, 0.5)):
        """Scales and moves everything into the clear part of the cell (box in cell space)."""
        lo, hi = self.extent()
        m = 1 - BORDER / (CELL / 2)
        x0, y0, x1, y1 = (c * m for c in box)
        sx, sy = (x1 - x0) / (hi[0] - lo[0]), (y1 - y0) / (hi[1] - lo[1])
        s = min(sx, sy)
        sx, sy = min(sx, s * stretch), min(sy, s * stretch)
        ox = x0 + ((x1 - x0) - (hi[0] - lo[0]) * sx) * anchor[0] - lo[0] * sx
        oy = y0 + ((y1 - y0) - (hi[1] - lo[1]) * sy) * anchor[1] - lo[1] * sy
        for v in self.verts:
            v[:] = v * (sx, sy, s) + (ox, oy, 0)
        return lambda p: (p[0] * sx + ox, p[1] * sy + oy)

    def build(self, name):
        v, c, f = np.concatenate(self.verts), np.concatenate(self.colors), np.concatenate(self.faces)
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(v))
        mesh.vertices.foreach_set("co", v.astype(np.float32).ravel())
        mesh.loops.add(f.size)
        mesh.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
        mesh.polygons.add(len(f))
        mesh.polygons.foreach_set("loop_start", np.arange(0, f.size, 4, dtype=np.int32))
        mesh.polygons.foreach_set("use_smooth", np.ones(len(f), dtype=bool))
        layer = mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "POINT")
        rgba = np.concatenate([np.clip(c, 0, 1), np.ones((len(c), 1))], 1)
        layer.data.foreach_set("color", rgba.astype(np.float32).ravel())
        mesh.update(calc_edges=True)
        mesh.materials.append(leaf_material())
        return link(bpy.data.objects.new(name, mesh))


def leaf_material():
    mat = bpy.data.materials.get("LeafSource")
    if mat is None:
        mat = material("LeafSource")
        bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Roughness"].default_value = 0.55
        bsdf.inputs["Specular IOR Level"].default_value = 0.32
    return mat


def path(start, heading, length, bend=0.0, points=16, rng=None, jitter=0.0, lift=0.0):
    """A bending line: heading in degrees, `bend` is the total change of heading."""
    p = np.array([start[0], start[1], start[2] if len(start) > 2 else 0.0], float)
    out, a = [p.copy()], heading
    for i in range(points - 1):
        a += bend / (points - 1) + (rng.normal() * jitter if rng is not None and jitter else 0)
        r = math.radians(a)
        p = p + np.array([math.cos(r), math.sin(r), lift]) * length / (points - 1)
        out.append(p.copy())
    return np.array(out)


def along(line, t):
    """Point and heading (degrees) at the fraction t of a line."""
    x = np.clip(t, 0, 1) * (len(line) - 1)
    i = min(int(x), len(line) - 2)
    p = lerp(line[i], line[i + 1], x - i)
    d = line[i + 1] - line[i]
    return p, math.degrees(math.atan2(d[1], d[0]))


# ------------------------------------------------------------------------------------ blades

# Outlines of one half of the leaf along the midrib (v = 0 stalk, 1 tip): either the half width `env`
# with the forward `slant` of the side veins in degrees, or `points` (x, y) from the stalk to the tip,
# reached by side veins that start at v = s ** `fan`. Slanted cross lines give lobes that point
# forward and hearts whose lobes hang behind the stalk.
SPECIES = {
    "oak": dict(
        width=1.0, veins=0, vein=0.0085, quilt=0.03, rows=121,
        slant=([0, 0.2, 0.66, 0.84, 0.95, 1], [24, 40, 38, 26, 6, 0]),
        # Centre on the midrib, reach and radius of the round lobes.
        lobes=(np.array([0.15, 0.31, 0.485, 0.655, 0.8]), np.array([0.095, 0.185, 0.27, 0.285, 0.2]), np.array([0.04, 0.052, 0.062, 0.064, 0.05])),
    ),
    "birch": dict(
        width=0.37, veins=7.0, vein=0.012, quilt=0.05,
        env=([0, 0.06, 0.16, 0.27, 0.42, 0.6, 0.77, 0.9, 1], [0, 0.36, 0.84, 1.0, 0.86, 0.55, 0.26, 0.09, 0]),
        slant=([0, 0.25, 0.6, 1], [-12, 14, 34, 45]), teeth=(9, 0.13),
    ),
    "linden": dict(
        width=1.0, veins=6.5, vein=0.011, quilt=0.035, fan=1.75, rows=81,
        points=([0, 0.05, 0.15, 0.29, 0.41, 0.475, 0.465, 0.395, 0.28, 0.155, 0.07, 0.03, 0],
                [0, -0.045, -0.1, -0.085, 0.02, 0.18, 0.36, 0.54, 0.7, 0.82, 0.89, 0.945, 1.0]), teeth=(17, 0.055),
    ),
    "willow": dict(
        width=0.1, veins=9.0, vein=0.006, quilt=0.02,
        env=([0, 0.05, 0.18, 0.38, 0.6, 0.8, 0.93, 1], [0.06, 0.45, 0.88, 1.0, 0.84, 0.5, 0.2, 0]),
        slant=([0, 1], [50, 60]),
    ),
    "bush": dict(
        width=1.0, veins=5.0, vein=0.011, quilt=0.035, fan=1.3,
        points=([0, 0.05, 0.15, 0.24, 0.275, 0.25, 0.17, 0.08, 0.03, 0], [0, 0.03, 0.13, 0.29, 0.48, 0.66, 0.81, 0.91, 0.96, 1.0]),
    ),
    "clover": dict(
        width=0.45, veins=7.0, vein=0.008, quilt=0.03, chevron=True,
        env=([0, 0.15, 0.4, 0.65, 0.83, 0.94, 1], [0.05, 0.32, 0.72, 0.98, 1.0, 0.84, 0.56]),
        slant=([0, 0.6, 1], [22, 26, 36]),
    ),
    "pinna": dict(
        width=0.13, veins=9.0, vein=0.02, quilt=0.05,
        env=([0, 0.05, 0.16, 0.45, 0.75, 0.93, 1], [0.6, 0.95, 1.0, 0.86, 0.5, 0.2, 0]),
        slant=([0, 1], [32, 36]), waves=(9.0, 0.55, 0.7),
    ),
}


def oak_half(v, slant, centers, reach, radius):
    """Half width of an English oak leaf: circles at the ends of the side veins and a round end."""
    out = curve(v, [0, 0.03, 0.09, 0.22, 0.4, 0.58, 0.74, 0.86, 0.95, 1.0], [0.012, 0.03, 0.026, 0.05, 0.078, 0.1, 0.1, 0.085, 0.05, 0])
    total = np.exp(out * 90)
    for c, r, size in zip(centers, reach, radius):
        tan = math.tan(math.radians(float(curve(c, *slant))))
        cos2 = 1 / (1 + tan * tan)
        a = v - c
        inside = size**2 / cos2 - a * a
        lobe = r - size + cos2 * (-a * tan + np.sqrt(np.maximum(inside, 0)))
        total += np.where(inside > 0, np.exp(np.maximum(lobe, 0) * 90) - 1, 0)
    tip = np.sqrt(np.maximum(0.092**2 - (v - 0.908) ** 2, 0))
    total += np.exp(tip * 90) - 1
    return np.log(total) / 90 * smooth(0, 0.012, 1.0005 - v)


def blade(kind, length, rng, base, light, vein, bend=0.35, fold=0.22, wave=0.02, sway=0.0, rows=57, cols=25, glow=0.22):
    """One leaf: base at the origin, growing along +Y, upper side +Z. Returns points and colours."""
    s = SPECIES[kind]
    if rows == 57:
        rows = s.get("rows", rows)
    v = np.linspace(0, 1, rows)[:, None]
    u = np.linspace(-1, 1, cols)[None, :]
    right = u > 0
    au = np.abs(u)
    # The two halves are never mirror images of each other.
    shift = np.where(right, 0.0, rng.uniform(0.25, 0.5))
    size = np.where(right, rng.uniform(0.94, 1.06), rng.uniform(0.94, 1.06)) * s["width"] * length
    marks = None  # side veins at given places instead of regular ones
    if "points" in s:
        px, py = (np.array(p, float) for p in s["points"])
        way = np.concatenate([[0], np.cumsum(np.hypot(np.diff(px), np.diff(py)))])
        t = v ** (1 / s["fan"]) * way[-1]
        half, back = curve(t, way, px) * size, (curve(t, way, py) - v) * length
    else:
        slant = np.tan(np.radians(curve(v, *s["slant"])))
        if kind == "oak":
            halves, marks = [], []
            for _ in range(2):
                c = s["lobes"][0] + rng.uniform(-0.035, 0.035) + rng.normal(0, 0.012, 5)
                halves.append(oak_half(v, s["slant"], c, s["lobes"][1] * rng.uniform(0.86, 1.12, 5), s["lobes"][2]))
                marks.append(c)
            half = np.where(right, halves[0], halves[1]) * size
        else:
            half = curve(v, *s["env"]) * size
        if "waves" in s:
            n, depth, power = s["waves"]
            wave_ = np.abs(np.sin(PI * (v * n + shift))) ** power
            # The lobes melt into the round end.
            half = half * (1 - depth * (1 - wave_) * smooth(0.05, 0.25, v) * (1 - smooth(0.86, 1.0, v)))
        back = half * slant
    if "teeth" in s:
        n, tooth = s["teeth"]
        f1, f2 = np.mod(v * n + shift, 1), np.mod(v * n * 3 + shift, 1)
        half = half * (1 + tooth * (f1 - 0.6 + 0.35 * (f2 - 0.5)) * smooth(0.02, 0.12, v) * (1 - smooth(0.93, 1, v)))
    x = u * half
    y = v * length + back * au**1.2
    if kind == "clover":  # the notch at the end
        y = y - length * 0.05 * smooth(0.9, 1.0, v) * (1 - au)
    width = float(half.max())

    # Veins, midrib and the quilted surface between them.
    cos = np.abs(half) / np.sqrt(half**2 + back**2 + 1e-12)
    if marks is None:
        q = np.mod(v * s["veins"] + shift, 1)
        d = np.abs(q - 0.5) / s["veins"] * length * cos
        pillow = np.cos(PI * q) ** 2
    else:
        near = [np.min(np.abs(v - np.array(m)[None, :]), axis=1, keepdims=True) for m in marks]
        near = np.where(right, near[0], near[1])
        d = near * length * cos
        pillow = np.clip(near / 0.08, 0, 1) ** 2
    vw = s["vein"] * length * (1.05 - 0.6 * au)
    veins = np.exp(-((d / vw) ** 2)) * smooth(0.02, 0.12, v) * (1 - smooth(0.8, 1.0, au) * 0.7)
    mw = length * (0.022 * (1 - 0.75 * v) + 0.004)
    midrib = np.exp(-((x / mw) ** 2))
    z = fold * np.abs(x)
    z = z + s["quilt"] * length * 0.3 * pillow * np.sqrt(au) * (1 - au**4)
    z = z - 0.012 * length * midrib - 0.006 * length * veins
    ph = rng.uniform(0, 6.28, 2)
    z = z + wave * length * au**2 * np.sin(v * 9 + np.where(right, ph[0], ph[1]))

    # Bend along the midrib, sway sideways.
    t = y / length
    b = bend if abs(bend) > 1e-3 else 1e-3
    yy = length * np.sin(b * t) / b + z * np.sin(b * t)
    zz = -length * (1 - np.cos(b * t)) / b + z * np.cos(b * t)
    xx = x + sway * length * np.clip(t, 0, 1.2) ** 2
    points = np.stack(np.broadcast_arrays(xx, yy, zz), -1).copy()

    # Colour: deeper next to the midrib and at the stalk, lighter towards the rim, pale veins.
    base, light, vein = np.asarray(base), np.asarray(light), np.asarray(vein)
    tone = np.clip(0.12 + 0.55 * au**2 + 0.35 * v + 0.1 * np.sin(v * 7 + ph[0]) * au, 0, 1)
    c = base[None, None] + (light - base)[None, None] * tone[..., None]
    patch = rng.normal(0, 1, (6, 5))
    pv, pu = v * 4.999, (u * 0.5 + 0.5) * 3.999
    iv, iu = pv.astype(int), pu.astype(int)
    fv, fu = pv - iv, pu - iu
    noise_ = lerp(lerp(patch[iv, iu], patch[iv, iu + 1], fu), lerp(patch[iv + 1, iu], patch[iv + 1, iu + 1], fu), fv)
    c = c * (1 + 0.045 * noise_[..., None])
    c = c * (1 - 0.13 * np.exp(-((np.abs(x) / (mw * 4)) ** 2)) - 0.07 * np.exp(-((d / (vw * 3.2)) ** 2)))[..., None]
    c = lerp(c, vein[None, None], np.clip(veins * 0.55 + midrib * 0.9, 0, 0.92)[..., None])
    if s.get("chevron"):
        r = v + 0.22 * au
        mark = np.exp(-(((r - 0.62) / 0.05) ** 2)) * (1 - smooth(0.75, 1.0, au))
        c = lerp(c, col("#eaf2cf")[None, None], (mark * 0.75)[..., None])
    return points, c


def palmate(length, rng, base, light, vein, bend=0.3, fold=0.16):
    """Ivy leaf: five lobes around the end of the stalk, built on polar rings."""
    rings, cols = 15, 97
    a = np.linspace(-PI, PI, cols)[None, :]
    r = np.linspace(0, 1, rings)[:, None]
    deg = np.abs(np.degrees(a)) * np.where(a > 0, rng.uniform(0.95, 1.05), rng.uniform(0.95, 1.05))
    out = curve(np.minimum(deg, 180), [0, 12, 26, 40, 53, 66, 82, 97, 110, 126, 150, 168, 180],
                [1.0, 0.86, 0.68, 0.69, 0.79, 0.69, 0.55, 0.55, 0.6, 0.52, 0.42, 0.26, 0.07])
    x, y = np.sin(a) * out * r * length * 0.78, np.cos(a) * out * r * length * 0.86
    ribs = np.zeros_like(x)
    for k, reach in ((0, 1.0), (53, 0.8), (-53, 0.8), (108, 0.55), (-108, 0.55)):
        k = math.radians(k)
        dx, dy = math.sin(k) * 0.78, math.cos(k) * 0.86
        n = math.hypot(dx, dy)
        dx, dy = dx / n, dy / n
        s, off = x * dx + y * dy, np.abs(x * dy - y * dx)
        w = length * (0.016 * (1 - 0.7 * np.clip(s / (reach * length), 0, 1)) + 0.003)
        ribs = np.maximum(ribs, np.exp(-((off / w) ** 2)) * (s > -0.01 * length))
    z = fold * np.abs(x) + 0.05 * length * (r**2) * np.cos(a * 5) * -0.5 - 0.012 * length * ribs
    t = y / length
    yy, zz = length * np.sin(bend * t) / bend + z * np.sin(bend * t), -length * (1 - np.cos(bend * t)) / bend + z * np.cos(bend * t)
    points = np.stack(np.broadcast_arrays(x, yy, zz), -1).copy()
    tone = np.clip(0.1 + 0.8 * r**2 + 0.12 * np.sin(a * 4 + rng.uniform(0, 6)), 0, 1)
    c = np.asarray(base)[None, None] + (np.asarray(light) - np.asarray(base))[None, None] * tone[..., None]
    c = lerp(c, np.asarray(vein)[None, None], np.clip(ribs * 0.85, 0, 0.9)[..., None])
    return points, c


def ribbon(line, width, base, light, rib, fold=0.25, cols=9, face=0.0, roll=0.0):
    """A grass or reed blade along a line; `width` is one value per point."""
    line = np.asarray(line, float)
    n = len(line)
    t = np.gradient(line, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    side = np.cross(t, [0.0, 0.0, 1.0])
    side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    up = np.cross(side, t)
    k = np.radians(face + roll * np.linspace(0, 1, n))[:, None]
    side, up = side * np.cos(k) + up * np.sin(k), up * np.cos(k) - side * np.sin(k)
    u = np.linspace(-1, 1, cols)[None, :]
    w = np.broadcast_to(np.asarray(width, float), (n,))[:, None]
    x, z = u * w, np.abs(u) * w * fold
    points = line[:, None] + side[:, None] * x[..., None] + up[:, None] * z[..., None]
    v = np.linspace(0, 1, n)[:, None]
    tone = np.clip(0.15 + 0.75 * v + 0.25 * np.abs(u) * (1 - v), 0, 1)
    c = np.asarray(base)[None, None] + (np.asarray(light) - np.asarray(base))[None, None] * tone[..., None]
    lines = 0.5 + 0.5 * np.cos(u * PI * 5)
    c = c * (1 + 0.1 * (lines[..., None] - 0.5))
    c = lerp(c, np.asarray(rib)[None, None], np.broadcast_to(np.exp(-((u / 0.16) ** 2)) * 0.6, tone.shape)[..., None])
    return points, c


# ------------------------------------------------------------------------------------ sprays

LEAF, LEAF_LIGHT, LEAF_VEIN = "#7f9d63", "#b2ca8c", "#d3e2ab"
TWIG, TWIG_YOUNG = "#83705a", "#93995f"


def tint(rng, base=LEAF, light=LEAF_LIGHT, vein=LEAF_VEIN, hue=1.0, value=1.0):
    """Colours of one leaf: neighbours differ a little in hue and brightness."""
    h, k = rng.normal() * 0.055 * hue, math.exp(rng.normal() * 0.13) * value
    warm = np.array([1 + 1.4 * h, 1 + 0.2 * h, 1 - 1.6 * h]) * k
    return [np.clip(col(c) * warm, 0, 1) for c in (base, light, vein)]


def put(geo, leaf, at, heading, pitch=0.0, roll=0.0, z=0.0):
    points, colors = leaf
    geo.grid(points @ turn(heading, pitch, roll).T + np.array([at[0], at[1], z]), colors)


def many(geo, points, colors):
    """Adds N closed tubes at once: points (N, rows, sides, 3)."""
    n, rows, sides = points.shape[:3]
    index = np.arange(n * rows * sides).reshape(n, rows, sides) + geo.count
    index = np.concatenate([index, index[:, :, :1]], 2)
    quads = np.stack([index[:, :-1, :-1], index[:, :-1, 1:], index[:, 1:, 1:], index[:, 1:, :-1]], -1)
    geo.verts.append(points.reshape(-1, 3))
    geo.colors.append(np.broadcast_to(colors, points.shape).reshape(-1, 3))
    geo.faces.append(quads.reshape(-1, 4))
    geo.count += n * rows * sides


class Spray:
    """A twig with leaves of one species."""

    def __init__(self, geo, rng, kind, size, **leaf):
        self.geo, self.rng, self.kind, self.size, self.opts = geo, rng, kind, size, leaf
        self.stalk = leaf.pop("stalk", 0.14)
        self.colors = leaf.pop("colors", {})

    def leaf(self, at, heading, size=1.0, z=0.0, pitch=None, roll=None, stalk=None, **opts):
        rng = self.rng
        length = self.size * size * rng.uniform(0.92, 1.08)
        stalk = (self.stalk if stalk is None else stalk) * length
        a = math.radians(heading)
        tip = np.array([at[0] + math.cos(a) * stalk, at[1] + math.sin(a) * stalk, z])
        start = np.array([at[0], at[1], at[2] if len(at) > 2 else z - 0.02])
        base, light, vein = tint(rng, **self.colors)
        if stalk > 0.012:
            mid = (start + tip) / 2 + np.array([0, 0, 0.01])
            end = tip + np.array([math.cos(a), math.sin(a), 0]) * length * 0.05 - np.array([0, 0, 0.012])
            self.geo.tube([start, mid, tip, end], [length * 0.017, length * 0.013, length * 0.012, 0], lerp(vein, col(TWIG_YOUNG), 0.45), 6)
        settings = {"sway": rng.normal() * 0.05, "bend": rng.uniform(0.15, 0.6), "fold": rng.uniform(0.12, 0.34), **self.opts, **opts}
        put(self.geo, blade(self.kind, length, rng, base, light, vein, **settings), tip, heading,
            rng.uniform(-12, 22) if pitch is None else pitch, rng.normal() * 16 if roll is None else roll, z)

    def twig(self, start, heading, length, bend=0.0, radius=(0.02, 0.009), z=0.0, points=16):
        line = path((start[0], start[1], z), heading, length, bend, points, self.rng, 1.6)
        r = np.linspace(radius[0], radius[1], points) * (1 + 0.16 * np.sin(np.arange(points) * 2.4))
        t = np.linspace(0, 1, points)[:, None]
        self.geo.tube(line, r, lerp(col(TWIG), col(TWIG_YOUNG), t * 0.8))
        return line

    def rosette(self, line, count, spread=100, size=1.0, z=0.0, step=0.08):
        """A fan of leaves at the end of a twig, the middle one on top."""
        tip, heading = along(line, 1)
        order = sorted(range(count), key=lambda i: -abs(i - (count - 1) / 2))
        for rank, i in enumerate(order):
            f = (i / (count - 1) - 0.5) * 2 if count > 1 else 0
            back = along(line, 1 - 0.1 * abs(f))[0]
            self.leaf(back, heading + f * spread + self.rng.normal() * 6, size * (1 - 0.2 * abs(f)), z + rank * step)

    def alternate(self, line, count, t0, t1, angle=55, size=1.0, z=0.0, first=1, step=0.03, taper=0.0):
        """Leaves left and right along a twig."""
        for i in range(count):
            t = lerp(t0, t1, i / max(count - 1, 1))
            p, heading = along(line, t)
            side = first if i % 2 == 0 else -first
            self.leaf(p, heading + side * (angle + self.rng.normal() * 8), size * (1 - taper * i / max(count - 1, 1)), z + i * step)


def acorn(geo, rng, at, heading, size, z):
    a = math.radians(heading)
    d = np.array([math.cos(a), math.sin(a), 0.0])
    start = np.array([at[0], at[1], z])
    s = np.linspace(0, 1, 15)
    nut = np.sqrt(np.clip(1 - ((s - 0.42) / 0.58) ** 2, 0, 1)) * (1 - 0.1 * s)
    nut[-1] = 0.0
    color = lerp(col("#b9b079"), col("#d5cf96"), s[:, None])
    geo.tube(start + d * (0.22 + s[:, None]) * size, nut * size * 0.36, color, 18)
    c = np.linspace(0, 1, 11)
    cup = np.sqrt(np.clip(1 - (1 - c) ** 2, 0, 1)) * 0.44 * (1 + 0.07 * (np.arange(11) % 2))
    geo.tube(start + d * c[:, None] * size * 0.52, cup * size, lerp(col("#7d6b4c"), col("#a5946a"), c[:, None]), 18)
    geo.tube(start + d * np.array([[-0.75], [-0.3], [0.03]]) * size, [size * 0.05] * 3, col(TWIG_YOUNG), 6)


# ----------------------------------------------------------------------- cells 0 to 5: broadleaf


def oak_branches(s, main, count, first, rng):
    """Side twigs with sub-twigs, each ending in the typical rosette of an oak."""
    lines, side = [], first
    for i, t in enumerate(np.linspace(0.03, 0.86, count)):
        p, h = along(main, t)
        length = (0.92 * (1 - t) ** 0.7 + 0.24) * rng.uniform(0.9, 1.1)
        line = s.twig(p, h + side * rng.uniform(54, 68), length, -side * rng.uniform(22, 38), (0.016, 0.008))
        if length > 0.4:
            for u, turn_, share in ((0.36, side, 0.4), (0.6, -side, 0.36)):
                q, k = along(line, u)
                s.rosette(s.twig(q, k + turn_ * 52, length * share, -turn_ * 22, (0.01, 0.006)), 4, 96, 0.92, 0.5 * i + 0.3 * u, 0.06)
        s.rosette(line, 5, 100, 1.0, 0.5 * i + 0.3, 0.07)
        lines.append(line)
        side = -side
    return lines


def cell_oak(g, rng):
    s = Spray(g, rng, "oak", 0.47)
    main = s.twig((0, -1), 95, 1.42, -14, (0.027, 0.011), points=20)
    oak_branches(s, main, 8, 1, rng)
    s.alternate(main, 7, 0.2, 0.92, 54, 0.88, 3.6, -1, 0.08)
    s.rosette(main, 6, 104, 1.05, 4.4)


def cell_oak2(g, rng):
    s = Spray(g, rng, "oak", 0.5)
    main = s.twig((0, -1), 82, 1.3, 22, (0.027, 0.011), points=20)
    lines = oak_branches(s, main, 7, -1, rng)
    for line, u in ((lines[1], 0.72), (lines[2], 0.8), (lines[4], 0.6)):
        q, k = along(line, u)
        for j in (-1, 1):
            acorn(g, rng, q + np.array([0.036 * j, 0, 0]), -90 + 24 * j + rng.normal() * 8, 0.115, 5.6 + 0.05 * j)
    s.alternate(main, 6, 0.2, 0.92, 56, 0.88, 3.4, 1, 0.08)
    s.rosette(main, 6, 106, 1.0, 4.2)


def cell_birch(g, rng):
    """Thin twigs of uneven length with small leaves on long stalks, sky between them."""
    s = Spray(g, rng, "birch", 0.215, stalk=0.42)
    main = s.twig((0, -1), 89, 1.92, 5, (0.014, 0.004), points=30)
    side = 1
    for i, t in enumerate(np.linspace(0.03, 0.84, 12)):
        p, h = along(main, t)
        length = (0.98 * (1 - t) ** 0.55 + 0.16) * (1.0, 0.62, 0.84)[i % 3] * rng.uniform(0.9, 1.1)
        line = s.twig(p, h + side * rng.uniform(36, 54), length, -side * rng.uniform(26, 46), (0.007, 0.003), 0.02 * i)
        s.alternate(line, 2 + int(round(length * 10.5)), 0.14, 0.95, 54, 1.0, 0.24 * i, side, 0.03)
        s.leaf(along(line, 1)[0], along(line, 1)[1], 0.92, 0.24 * i + 0.42)
        side = -side
    s.alternate(main, 13, 0.08, 0.97, 48, 1.0, 3.0, -1, 0.06)
    s.leaf(along(main, 1)[0], along(main, 1)[1], 0.95, 4.0)


def linden_flower(g, rng, at, heading, size, z):
    """The long pale bract of the linden with its hanging tuft of blossoms."""
    leaf = blade("willow", size, rng, col("#c9d3a0"), col("#e2e8bf"), col("#f0f3d6"), bend=0.5, fold=0.2, sway=0.12)
    leaf[0][..., 0] *= 1.9
    put(g, leaf, at, heading, 8, 0, z)
    a = math.radians(heading)
    mid = np.array([at[0] + math.cos(a) * size * 0.45, at[1] + math.sin(a) * size * 0.45, z + 0.03])
    for k in range(6):
        h = heading + (k - 2.5) * 21 + rng.normal() * 5
        line = path(mid, h, size * rng.uniform(0.5, 0.72), (k - 2.5) * -5, 8, lift=0.1)
        g.tube(line, 0.0055, col("#b9c48a"), 5)
        for j in range(5):
            b = 2 * PI * j / 5 + k
            petal = blade("bush", size * 0.13, rng, col("#e9e6bd"), col("#fbf7da"), col("#fbf7da"), rows=9, cols=7)
            put(g, petal, line[-1], math.degrees(b), 24, 0, line[-1][2])
        g.tube([line[-1], line[-1] + (0, 0, 0.02), line[-1] + (0, 0, 0.034)], [0.014, 0.013, 0.0], col("#d9c56a"), 7)


def cell_linden(g, rng):
    s = Spray(g, rng, "linden", 0.33, stalk=0.32)
    main = s.twig((0, -1), 90, 1.5, 6, (0.024, 0.009), points=22)
    side = -1
    for i, t in enumerate(np.linspace(0.02, 0.84, 9)):
        p, h = along(main, t)
        length = (0.86 * (1 - t) ** 0.7 + 0.22) * rng.uniform(0.9, 1.1)
        line = s.twig(p, h + side * rng.uniform(54, 66), length, -side * 28, (0.014, 0.007))
        n = 2 + int(round(length * 6.5))
        s.alternate(line, n, 0.16, 0.9, 64, 0.95, 0.4 * i, side, 0.07)
        s.leaf(along(line, 1)[0], along(line, 1)[1], 1.05, 0.4 * i + 0.5)
        side = -side
    s.alternate(main, 8, 0.12, 0.94, 60, 0.95, 3.8, 1, 0.08)
    s.leaf(along(main, 1)[0], along(main, 1)[1], 1.05, 4.7)
    for x, y, h in ((-0.3, 0.02, 238), (0.42, 0.3, 300), (-0.02, 0.62, 262)):
        linden_flower(g, rng, (x, y), h, 0.27, 5.2)


def willow_twigs(g, rng, ends, size, step):
    """Hanging twigs side by side. A twig ends where it began, so that cards can be chained."""
    twigs = len(ends)
    for k, end in enumerate(ends):
        x0 = lerp(-0.82, 0.82, (k + 0.5) / twigs) + rng.uniform(-0.05, 0.05)
        y = np.linspace(1, end, 48)
        ph, speed = rng.uniform(0, 6.28), rng.uniform(2.0, 3.6)
        fade = np.sin(PI * np.linspace(0, 1, 48))
        depth = 0.34 * ((k * 2) % 3)
        line = np.stack([x0 + 0.1 * np.sin(y * speed + ph) * fade, y, np.full(48, depth)], -1)
        g.tube(line, np.linspace(0.012, 0.006, 48), lerp(col("#8f8a5c"), col("#a9ad6c"), np.linspace(0, 1, 48)[:, None]), 7)
        length = 1 - end
        n = int(length / step)
        shade = rng.uniform(0.84, 1.12)
        for i in range(n):
            t = min((i + rng.uniform(0.2, 1.0)) / n, 1)
            p, h = along(line, t)
            side = 1 if (i + k) % 2 else -1
            f = size * rng.uniform(0.66, 1.2) * (1 if end < -0.99 else 1 - 0.4 * t**3)
            base, light, vein = tint(rng, "#7c9a5e", "#b9cd8d", "#cfdca4", 1.0, shade)
            leaf = blade("willow", f, rng, base, light, vein, bend=rng.uniform(0.0, 0.7), fold=0.3, sway=side * rng.uniform(-0.24, 0.05), rows=29, cols=9)
            put(g, leaf, p, h + side * rng.uniform(6, 46), rng.uniform(-24, 20), rng.normal() * 34, p[2] + rng.uniform(-0.14, 0.22))
        if end > -0.99:
            base, light, vein = tint(rng, "#8fab6a", "#c6d99a", "#d6e2ab")
            for a in (-18, 13, 0):
                put(g, blade("willow", size * rng.uniform(0.7, 0.95), rng, base, light, vein, rows=29, cols=9), line[-1], -90 + a, 0, 0, line[-1][2] + 0.1)


def cell_willow(g, rng):
    willow_twigs(g, rng, [-1.0] * 6, 0.4, 0.052)
    # Cut exactly at the lower border: the next card of the chain goes on from here.
    return {"grow": "down"}


def cell_willow2(g, rng):
    willow_twigs(g, rng, [-0.1, -0.82, -0.36, -0.9, -0.62, -0.24], 0.4, 0.052)
    return {"grow": "down"}


# -------------------------------------------------------------------------- cells 6, 7: spruce

NEEDLE, NEEDLE_LIGHT = "#6d8d64", "#b0cb96"


def needles(geo, rng, line, density, length, width, young=0.3, bare=0.0):
    """Brush of needles around a twig, lighter towards the young tip."""
    seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
    n = max(int(seg.sum() * density), 8)
    t = np.sort(np.clip(bare + (1 - bare) * (np.arange(n) + rng.uniform(0, 1, n)) / n, 0, 1))
    x = t * (len(line) - 1.001)
    i = x.astype(int)
    p = lerp(line[i], line[i + 1], (x - i)[:, None])
    d = line[i + 1] - line[i]
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.cross(d, [0, 0, 1.0])
    side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
    up = np.cross(side, d)
    phi = rng.uniform(0, 2 * PI, n)
    a = np.radians(lerp(56.0, 30.0, smooth(0.8, 1.0, t)) + rng.normal(0, 8, n))[:, None]
    out = side * np.cos(phi)[:, None] + up * (np.sin(phi) * 0.75)[:, None]
    q = d * np.cos(a) + out * np.sin(a)
    q /= np.linalg.norm(q, axis=1, keepdims=True)
    size = length * rng.uniform(0.8, 1.15, n) * lerp(1.0, 0.78, smooth(0.7, 1.0, t))
    e1 = np.cross(q, [0, 0, 1.0])
    e1 /= np.linalg.norm(e1, axis=1, keepdims=True) + 1e-9
    e2 = np.cross(e1, q)
    along_ = np.array([0, 0.18, 0.7, 1.0])
    thick = np.array([0.55, 1.0, 0.85, 0.12]) * width
    ang = np.arange(4) * PI / 2
    ring = e1[:, None, None] * np.cos(ang)[None, None, :, None] + e2[:, None, None] * np.sin(ang)[None, None, :, None]
    points = p[:, None, None] + q[:, None, None] * (along_[None, :, None, None] * size[:, None, None, None])
    points = points + ring * thick[None, :, None, None]
    # Upward droop of the points keeps the brush soft.
    points[..., 1] += 0.0
    k = np.clip(0.18 + 0.32 * rng.uniform(0, 1, n) + young * smooth(0.55, 1.0, t) + 0.18 * np.sin(phi), 0, 1)
    hue = 1 + rng.normal(0, 0.05, n)[:, None] * np.array([1.2, 0.2, -1.2])
    c = (lerp(col(NEEDLE)[None], col(NEEDLE_LIGHT)[None], k[:, None]) * hue)[:, None, None]
    c = np.broadcast_to(c, points.shape) * np.array([0.86, 0.95, 1.05, 1.12])[None, :, None, None]
    many(geo, points, c)


def spruce_twig(g, rng, start, heading, length, bend, radius=0.011, z=0.0, density=120, size=0.105, young=0.35):
    line = path((start[0], start[1], z), heading, length, bend, max(int(length * 18), 6), rng, 1.2)
    n = len(line)
    g.tube(line, np.linspace(radius, radius * 0.45, n), lerp(col("#8a6d4d"), col("#a39a63"), np.linspace(0, 1, n)[:, None]), 6)
    needles(g, rng, line, density, size, 0.0085, young)
    return line


def cell_spruce(g, rng):
    """A bough seen from above: a slender fan whose side twigs end like fingers, darker twigs below."""
    for layer, shade in ((0, 0.55), (1, 1.0)):
        first, z0 = len(g.colors), (layer - 1) * 0.6
        main = spruce_twig(g, rng, (0, -1), 91, 1.9, -5, 0.026, z0 + 0.05, 170, 0.1)
        count = 12
        for i in range(count):
            for side in (-1, 1):
                t = lerp(0.03, 0.9, (i + (0.5 if side > 0 else 0.0) + 0.5 * (1 - layer)) / count)
                p, h = along(main, t)
                length = (0.8 * (1 - t) ** 0.95 + 0.13) * lerp(0.7, 1.0, float(smooth(0.0, 0.2, t))) * rng.uniform(0.82, 1.14) * (0.8, 1.0)[layer]
                z = z0 + rng.uniform(-0.16, 0.1)
                line = spruce_twig(g, rng, p, h + side * lerp(60, 36, t), length, -side * rng.uniform(4, 26), 0.012, z, 165, 0.094)
                k = int(length * 6.5)
                for j in range(k):  # the outer third of a twig stays free: a finger
                    u = lerp(0.14, 0.64, (j + 0.5) / k)
                    q, a = along(line, u)
                    s2 = 1 if j % 2 else -1
                    spruce_twig(g, rng, q, a + s2 * 44, length * 0.34 * (1.0 - u) + 0.06, -s2 * 10, 0.007, z + rng.uniform(-0.05, 0.05), 150, 0.082, 0.5)
        g.colors[first:] = [c * shade for c in g.colors[first:]]


def cell_spruce2(g, rng):
    """A bough seen from the side: the twigs hang down like a comb (Norway spruce)."""
    for layer, shade in ((0, 0.55), (1, 1.0)):
        first, z0 = len(g.colors), (layer - 1) * 0.6
        main = spruce_twig(g, rng, (-1, 0.62), 15, 2.05, -40, 0.026, z0 + 0.06, 170, 0.1)
        count = 19
        for i in range(count):
            t = lerp(0.01, 0.97, (i + 0.5 * (1 - layer)) / (count - 0.5))
            p, h = along(main, t)
            length = (1.5 * (1 - t) ** 0.6 + 0.22) * (rng.uniform(0.5, 1.06) if layer else rng.uniform(0.5, 0.8))
            z = z0 + rng.uniform(-0.18, 0.16)
            line = spruce_twig(g, rng, p, lerp(-90, -44, t**1.6) + rng.normal() * 6, length, rng.uniform(-8, 22), 0.011, z, 165, 0.09)
            k = int(length * 6)
            for j in range(k):
                u = lerp(0.1, 0.68, (j + 0.5) / k)
                q, a = along(line, u)
                s2 = 1 if j % 2 else -1
                spruce_twig(g, rng, q, a + s2 * 36, length * 0.2 * (1.0 - u) + 0.08, -s2 * 14, 0.007, z + rng.uniform(-0.06, 0.06), 140, 0.08, 0.5)
        g.colors[first:] = [c * shade for c in g.colors[first:]]
    return {"grow": "right", "root": (-1, 0.62)}


# -------------------------------------------------------------------------- cells 8 to 15


def cell_fern(g, rng):
    main = path((0, -1, 0), 86, 1.96, 11, 40, rng, 0.4)
    g.tube(main, np.linspace(0.021, 0.004, 40), lerp(col("#8d7f52"), col("#a8b86f"), np.linspace(0, 1, 40)[:, None] ** 0.6), 8)
    t, i = 0.075, 0
    while t < 0.992:
        for side in (-1, 1):
            u = min(t + (0.012 if side > 0 else 0), 1)
            p, h = along(main, u)
            length = 0.66 * float(curve(u, [0.05, 0.15, 0.32, 0.6, 0.82, 0.95, 1.0], [0.5, 0.82, 1.0, 0.78, 0.44, 0.19, 0.1]))
            base, light, vein = tint(rng, "#7ea05d", "#b6d08a", "#cfdf9f")
            leaf = blade("pinna", length, rng, base, light, vein, bend=rng.uniform(0.2, 0.55), fold=0.25, sway=side * -0.1, rows=73, cols=13)
            leaf[0][..., 0] *= lerp(1.12, 1.35, u)
            put(g, leaf, p, h + side * lerp(80, 40, u), rng.uniform(-6, 14), rng.normal() * 10, 0.03 + 0.03 * i + (0.015 if side > 0 else 0))
        t += lerp(0.056, 0.016, t)
        i += 1
    base, light, vein = tint(rng, "#8fb068", "#c0d793", "#d6e4a8")
    put(g, blade("pinna", 0.075, rng, base, light, vein, rows=41, cols=9), main[-1], along(main, 1)[1], 0, 0, 1.0)


def cell_grass(g, rng):
    count = 84
    for i in range(count):
        f = (i * 0.618 % 1) * 2 - 1
        back = i < count * 0.4  # the first ones stand behind: darker, more upright, longer
        n = 26
        length = 2.0 * (1 - 0.32 * abs(f)) * rng.uniform(0.66, 1.05) * (1.0 if back else 0.88)
        lean = 26 if back else 40
        z = -0.9 + 1.6 * i / count
        line = path((f * 0.3 + rng.normal() * 0.03, -1, z), 90 - f * lean, length, -f * 44 + rng.normal() * 15, n, rng, 0.5)
        t = np.linspace(0, 1, n)
        width = rng.uniform(0.036, 0.056) * (0.62 + 0.38 * np.sin(PI * np.clip(t * 1.4, 0, 1))) * np.clip((1 - t) * 1.5, 0, 1) ** 0.75
        base, light, rib = tint(rng, "#718c52", "#bdd18a", "#cbd89c", 1.3, 0.72 if back else 1.0)
        g.grid(*ribbon(line, width, base, light, rib, 0.4, 7, rng.uniform(-30, 30), rng.uniform(-50, 50)))
    for x, h, length in ((-0.12, 101, 1.9), (0.1, 80, 1.82), (0.02, 91, 2.0)):  # a few fine panicles
        line = path((x, -1, 0.8), h, length, (90 - h) * 1.6, 30, rng, 0.4)
        g.tube(line, np.linspace(0.009, 0.004, 30), col("#b3b97a"), 6)
        for k in range(22):
            q, a = along(line, lerp(0.72, 1.0, k / 21))
            twig = path(q, a + (34 if k % 2 else -34), 0.17 * (1.1 - k / 22), (20 if k % 2 else -20), 6, rng, 2)
            g.tube(twig, 0.0032, col("#b9b884"), 5)
            base, light, vein = tint(rng, "#a9a878", "#d3cf9c", "#dedaae")
            leaf = blade("willow", 0.06, rng, base, light, vein, rows=9, cols=7)
            leaf[0][..., 0] *= 2.0
            put(g, leaf, twig[-1], along(twig, 1)[1], 0, 0, 0.82)


def cell_reed(g, rng):
    count = 26
    for i in range(count):
        f = (i * 0.618 % 1) * 2 - 1
        back = i < 12
        n = 44
        length = rng.uniform(1.62, 2.02) * (1 - 0.14 * abs(f)) * (1.0 if back else rng.uniform(0.72, 0.98))
        line = path((f * 0.5 + rng.normal() * 0.03, -1, -0.9 + 0.07 * i), 90 - f * 12 + rng.normal() * 3, length, -f * 24 + rng.normal() * 9, n, rng, 0.3)
        if i % 6 == 1:  # a broken blade: the end hangs down
            k = int(n * rng.uniform(0.6, 0.72))
            side = 1 if f > 0 else -1
            rest = path(line[k], 90 - side * 62, length * (1 - k / n), -side * 62, n - k, rng, 0.3)
            line = np.concatenate([line[:k], rest])
        t = np.linspace(0, 1, n)
        width = rng.uniform(0.06, 0.082) * (0.7 + 0.3 * smooth(0, 0.3, t)) * np.clip((1 - t) * 1.5, 0, 1) ** 0.7
        base, light, rib = tint(rng, "#7b9257", "#bfce8c", "#d2dba4", 1.2, 0.7 if back else 1.0)
        g.grid(*ribbon(line, width, base, light, rib, 0.32, 11, rng.uniform(-24, 24), rng.uniform(-50, 50)))


def cell_ivy(g, rng):
    lines = [path((0, -1, 0), 97, 2.0, -16, 30, rng, 3.0)]
    for t, side, length in ((0.06, 1, 1.15), (0.12, -1, 1.2), (0.4, 1, 0.85), (0.48, -1, 0.85)):
        p, h = along(lines[0], t)
        lines.append(path(p, h + side * 50, length, -side * 34, 20, rng, 3.0))
    z = 0.0
    for line in lines[1:] + lines[:1]:
        n = len(line)
        g.tube(line, np.linspace(0.016, 0.007, n), lerp(col(TWIG), col("#a48a68"), np.linspace(0, 1, n)[:, None]), 7)
        length = np.linalg.norm(np.diff(line, axis=0), axis=1).sum()
        count = int(length / 0.115)
        for i in range(count):
            t = (i + 0.7) / count
            p, h = along(line, t)
            side = 1 if i % 2 else -1
            size = lerp(0.4, 0.25, t) * rng.uniform(0.88, 1.1)
            a = math.radians(h + side * rng.uniform(44, 84))
            q = p + np.array([math.cos(a), math.sin(a), 0]) * size * 0.4
            z += 0.05
            base, light, vein = tint(rng, "#678a58", "#a4c083", "#dbe6bd")
            g.tube([p, (p + q) / 2 + (0, 0, z * 0.7), q + (0, 0, z - 0.01)], [0.007, 0.006, 0.0], col("#a8a878"), 6)
            put(g, palmate(size, rng, base, light, vein), q, math.degrees(a) + rng.normal() * 14, rng.uniform(-8, 20), rng.normal() * 12, z)
        p, h = along(line, 1)
        base, light, vein = tint(rng, "#86a870", "#bcd498", "#e0eac4")
        put(g, palmate(0.2, rng, base, light, vein), p, h, 6, 0, z + 0.05)


def blossom(g, rng, at, size, z, petals=5):
    """A small white flower, a little tilted."""
    start, pitch, side = rng.uniform(0, 72), rng.uniform(8, 26), rng.uniform(-0.2, 0.2)
    for k in range(petals):
        leaf = blade("bush", size * rng.uniform(0.9, 1.1), rng, col("#dfe2cb"), col("#fbf9ea"), col("#fffdf2"), bend=0.6, fold=0.2, rows=17, cols=11)
        leaf[0][..., 0] *= 1.45
        put(g, leaf, at, start + k * 360 / petals, pitch + 14 * math.sin(k + side * 9), 0, z)
    dot = np.array([at[0], at[1], z])
    g.tube([dot, dot + (0, 0, size * 0.12), dot + (0, 0, size * 0.18)], [size * 0.2, size * 0.16, 0.0], col("#cdbd62"), 9)


def cell_bush(g, rng):
    s = Spray(g, rng, "bush", 0.29, stalk=0.12, colors=dict(base="#779a5b", light="#b2cc89"))
    main = s.twig((0, -1), 91, 1.5, -6, (0.022, 0.009))
    side, ends = 1, []
    for i, t in enumerate(np.linspace(0.02, 0.86, 11)):
        p, h = along(main, t)
        length = 0.9 * (1 - t) ** 0.8 + 0.18
        line = s.twig(p, h + side * 58, length, -side * 34, (0.013, 0.007))
        n = 2 * (1 + int(length * 5.6))
        for j in range(n):  # opposite pairs
            q, a = along(line, lerp(0.2, 0.86, (j // 2) / max(n // 2 - 1, 1)))
            s.leaf(q, a + (54 if j % 2 else -54) + rng.normal() * 9, 0.95, 0.34 * i + 0.05 * j)
        s.rosette(line, 3, 46, 0.95, 0.34 * i + 0.4, 0.06)
        ends.append(along(line, 0.94)[0])
        side = -side
    for j in range(8):
        q, a = along(main, lerp(0.2, 0.9, (j // 2) / 3))
        s.leaf(q, a + (56 if j % 2 else -56), 0.95, 3.6 + 0.06 * j)
    s.rosette(main, 5, 84, 1.0, 4.2, 0.07)
    for k in (2, 5, 8):  # blossoms in little groups
        for j in range(4):
            a = j * 2.1 + k
            blossom(g, rng, ends[k] + np.array([math.cos(a), math.sin(a), 0]) * 0.085, rng.uniform(0.044, 0.06), 4.8 + 0.03 * j)


def cell_waterweed(g, rng):
    for k, (x, top) in enumerate(((-0.5, 0.75), (-0.2, 1.0), (0.12, 0.62), (0.34, 0.92), (0.62, 0.5))):
        y = np.linspace(-1, top, 46)
        ph = rng.uniform(0, 6.28)
        grow = np.linspace(0, 1, 46)
        line = np.stack([x * (0.35 + 0.65 * grow) + 0.12 * np.sin(y * 4.2 + ph) * grow, y, np.full(46, 0.1 * (k % 3))], -1)
        g.tube(line, np.linspace(0.013, 0.005, 46), lerp(col("#7f8f58"), col("#b2c57e"), grow[:, None]), 7)
        count = int((top + 1) / 0.072)
        for i in range(count):
            t = (i + 0.8) / count
            p, h = along(line, t)
            size = 0.27 * float(curve(t, [0, 0.15, 0.5, 0.85, 1], [0.5, 0.9, 1.0, 0.75, 0.4]))
            for a in (-74, -44, -14, 18, 46, 76):
                base, light, vein = tint(rng, "#73965f", "#aacb87", "#c4daa0")
                leaf = blade("willow", size * rng.uniform(0.85, 1.1), rng, base, light, vein, bend=0.3, fold=0.3, sway=-0.25 * a / 76, rows=17, cols=7)
                leaf[0][..., 0] *= 0.85
                put(g, leaf, p, h + a + rng.normal() * 7, rng.uniform(-20, 20), 0, p[2] + rng.uniform(-0.05, 0.1))


def cell_clover(g, rng):
    spots = [(-0.74, 0.0), (-0.46, 0.38), (-0.12, 0.72), (0.3, 0.56), (0.7, 0.28), (0.76, -0.2), (0.4, 0.08), (-0.04, 0.26), (-0.36, -0.06), (-0.76, -0.42),
             (0.12, -0.2), (0.5, -0.5), (-0.28, -0.46), (-0.72, 0.62), (0.7, 0.72), (0.1, -0.66), (-0.52, -0.74), (0.62, -0.78)]
    for i, (x, y) in enumerate(spots):
        x, y, z = x + rng.normal() * 0.03, y + rng.normal() * 0.03, 0.05 + 0.13 * (i * 7 % len(spots))
        t = np.linspace(0, 1, 16)[:, None]
        a, b, c = np.array([x * 0.22, -1, 0]), np.array([x * 0.35, y * 0.4 - 0.5, 0]), np.array([x, y, z])
        g.tube((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c, 0.0105, lerp(col("#8fa565"), col("#b4c98a"), t), 7)
        petals = 4 if i == 7 else 3  # the lucky one
        start = rng.uniform(-30, 30) + 90
        size = 0.29 * rng.uniform(0.86, 1.12)
        for k in range(petals):
            base, light, vein = tint(rng, "#668d50", "#a3c67c", "#b9d594", 0.6)
            leaf = blade("clover", size, rng, base, light, vein, bend=0.25, fold=0.3, rows=33, cols=21)
            put(g, leaf, (x, y), start + k * 360 / petals, rng.uniform(2, 18), 0, z + 0.012 * k)
    for x, y, r in ((-0.36, 0.86, 0.13), (0.42, 0.88, 0.115)):
        t = np.linspace(0, 1, 14)[:, None]
        a, b, c = np.array([x * 0.2, -1, -0.02]), np.array([x * 0.5, -0.2, 0]), np.array([x, y, 2.4])
        g.tube((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c, 0.01, col("#a5b77c"), 7)
        count = 120
        for k in range(count):  # a ball of tiny florets, the lower ones rosier
            up = 1 - 1.55 * (k + 0.5) / count
            lift = math.degrees(math.asin(up))
            base = lerp(col("#f0b9d2"), col("#fff3ee"), float(smooth(-0.4, 0.5, up)) * rng.uniform(0.75, 1))
            leaf = blade("bush", r * rng.uniform(0.92, 1.05), rng, base, base, base, bend=-0.4, rows=9, cols=5)
            put(g, leaf, (x, y), k * 137.5, lift, 0, 2.5)


def cell_deadleaves(g, rng):
    browns = [("#7a5233", "#ab7a48"), ("#8f6234", "#c39150"), ("#6b4630", "#94664a"), ("#935033", "#bd7d4c"), ("#7d6a3c", "#b09c5c")]
    spots = [(0.1, -0.05)]
    for count, radius in ((6, 0.38), (13, 0.76)):
        for k in range(count):
            a = 2 * PI * (k + rng.uniform(-0.2, 0.2)) / count + radius
            spots.append((radius * math.cos(a), radius * math.sin(a)))
    for i, (x, y) in enumerate(spots[::-1]):
        kind, size = [("oak", 0.6), ("birch", 0.38), ("linden", 0.42), ("oak", 0.54), ("bush", 0.4), ("oak", 0.58), ("birch", 0.4)][i % 7]
        a, b = browns[int(rng.integers(len(browns)))]
        base, light, vein = tint(rng, a, b, "#cfa56c", 0.8)
        h = rng.uniform(0, 360)
        leaf = blade(kind, size, rng, base, light, vein, bend=rng.uniform(-0.9, 0.9), fold=rng.uniform(-0.1, 0.55), wave=0.05)
        d = math.radians(h)
        put(g, leaf, (x - math.cos(d) * size * 0.5, y - math.sin(d) * size * 0.5), h, rng.uniform(-14, 14), rng.normal() * 14, 0.14 * i)
    for x, y, h in ((-0.5, 0.2, 24), (0.25, -0.5, 160)):
        line = path((x, y, 3.2), h, 0.6, 24, 12, rng, 5)
        g.tube(line, np.linspace(0.015, 0.006, 12), col("#8b6f55"), 7)
    return {"grow": "flat", "root": (0, 0)}


CELLS = [
    cell_oak, cell_oak2, cell_birch, cell_linden,
    cell_willow, cell_willow2, cell_spruce, cell_spruce2,
    cell_fern, cell_grass, cell_reed, cell_ivy,
    cell_bush, cell_waterweed, cell_clover, cell_deadleaves,
]
SEEDS = [3, 8, 5, 11, 21, 22, 31, 32, 41, 51, 61, 71, 81, 91, 101, 111]
BRIGHTNESS = {"deadleaves": 0.2}  # mean linear luminance of the opaque texels, otherwise 0.36
LUMA = np.array([0.2126, 0.7152, 0.0722])


# --------------------------------------------------------------------------------- rendering


def studio():
    """Orthographic camera from above, soft light from the front with a little top light."""
    scene = reset()
    cam = bpy.data.cameras.new("Camera")
    cam.type, cam.ortho_scale, cam.clip_end = "ORTHO", 2.0, 50
    scene.camera = link(bpy.data.objects.new("Camera", cam))
    scene.camera.location = (0, 0, 20)

    def sun(direction, strength, angle):
        light = bpy.data.lights.new("Sun", "SUN")
        light.energy, light.angle = strength, math.radians(angle)
        link(bpy.data.objects.new("Sun", light)).rotation_euler = Vector(direction).to_track_quat("Z", "Y").to_euler()

    sun((-0.3, 0.45, 1.0), 1.5, 34)
    sun((0.2, 1.0, 0.5), 1.7, 22)
    world = bpy.data.worlds.new("Studio")
    world.use_nodes = True
    background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    background.inputs["Color"].default_value = (1, 1, 1, 1)
    background.inputs["Strength"].default_value = 0.42
    scene.world = world

    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU"
    except Exception as error:  # noqa: BLE001 - the CPU works too
        print("Cycles on CPU:", error)
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = CELL * OVERSAMPLE
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "32"
    return scene


def render_cell(scene, index):
    geo = Geo()
    info = CELLS[index](geo, np.random.default_rng(SEEDS[index])) or {}
    grow = info.get("grow", "up")
    move = geo.fit()
    root = move(info.get("root", (0, 1) if grow == "down" else (0, -1)))
    obj = geo.build(NAMES[index])
    file = os.path.join(WORK, f"{index:02d}.exr")
    scene.render.filepath = file
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(obj, do_unlink=True)
    with open(os.path.join(WORK, f"{index:02d}.json"), "w") as f:
        json.dump({"grow": grow, "root": [min(max(c * 0.5 + 0.5, 0), 1) for c in root], "faces": sum(len(x) for x in geo.faces)}, f)
    print(f"CELL {index} {NAMES[index]}: {sum(len(x) for x in geo.faces)} quads")


# ----------------------------------------------------------------------------------- packing


def load_cell(index):
    """Premultiplied linear RGBA of one cell at the final size, first row on top."""
    import OpenImageIO as oiio

    image = oiio.ImageInput.open(os.path.join(WORK, f"{index:02d}.exr"))
    data = np.asarray(image.read_image("float"), dtype=np.float64)[..., :4]
    image.close()
    n = OVERSAMPLE
    return data.reshape(CELL, n, CELL, n, 4).mean((1, 3))


def enlarge(image):
    """Bilinear enlargement by two."""
    for axis in (0, 1):
        image = np.moveaxis(image, axis, 0)
        p = np.concatenate([image[:1], image, image[-1:]])
        rows = np.repeat(np.arange(1, len(p) - 1), 2)
        step = np.tile([-1, 1], len(image))
        image = np.moveaxis(p[rows] * 0.75 + p[rows + step] * 0.25, 0, axis)
    return image


def bleed(premultiplied, alpha):
    """Straight colour with the leaf colour continued into all transparent texels (push-pull)."""
    colors, weights = [premultiplied], [alpha[..., None]]
    while len(colors[-1]) > 1:
        n = len(colors[-1]) // 2
        colors.append(colors[-1].reshape(n, 2, n, 2, 3).sum((1, 3)))
        weights.append(weights[-1].reshape(n, 2, n, 2, 1).sum((1, 3)))
    out = colors[-1] / np.maximum(weights[-1], 1e-6)
    for level in range(len(colors) - 2, -1, -1):
        own = colors[level] / np.maximum(weights[level], 1e-6)
        out = lerp(enlarge(out), own, smooth(0.04, 0.3, weights[level]))
    return out


def to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)


def replace_file(source, target):
    """Moves a finished file into place; the game may be reading the old one at the moment."""
    for attempt in range(40):
        try:
            os.replace(source, target)
            return
        except PermissionError:
            time.sleep(0.25)
    os.replace(source, target)


def write_png(file, image):
    """8-bit PNG with exactly these values (straight alpha, colour kept where alpha is 0)."""
    h, w, n = image.shape
    left = np.zeros_like(image)
    left[:, 1:] = image[:, :-1]
    rows = np.concatenate([np.full((h, 1), 1, np.uint8), (image - left).reshape(h, -1)], 1)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    with open(file, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, {3: 2, 4: 6}[n], 0, 0, 0)))
        f.write(chunk(b"sRGB", b"\0") + chunk(b"IDAT", zlib.compress(rows.tobytes(), 9)) + chunk(b"IEND", b""))


def write_webp(png, webp):
    """Pillow of the system Python: `exact` keeps the colour below transparent texels."""
    code = (
        "import sys; from PIL import Image; Image.MAX_IMAGE_PIXELS = None; im = Image.open(sys.argv[1]);"
        "im.save(sys.argv[2], quality=93, alpha_quality=100, method=6, exact=True)"
    )
    env = {k: v for k, v in os.environ.items() if not k.startswith("PYTHON")}
    subprocess.run(["python", "-c", code, png, webp], check=True, env=env)


def pack():
    size = CELL * GRID
    atlas = np.zeros((size, size, 4), np.uint8)
    info = []
    for i, name in enumerate(NAMES):
        with open(os.path.join(WORK, f"{i:02d}.json")) as f:
            meta = json.load(f)
        data = load_cell(i)
        alpha = np.clip(data[..., 3], 0, 1)
        alpha = np.where(alpha < 2 / 255, 0, alpha)
        solid = alpha > 0.5
        color = bleed(data[..., :3] * (alpha > 0)[..., None], alpha)
        mean = color[solid].mean(0)
        color = color * (BRIGHTNESS.get(name, 0.36) / float(mean @ LUMA))
        # A soft shoulder instead of clipped highlights.
        color = np.where(color > 0.8, 0.8 + 0.2 * np.tanh((color - 0.8) / 0.2), color)
        x, y = i % GRID, i // GRID
        block = np.concatenate([to_srgb(color), alpha[..., None]], -1)
        atlas[y * CELL : (y + 1) * CELL, x * CELL : (x + 1) * CELL] = np.round(block * 255).astype(np.uint8)
        rows, cols = np.nonzero(solid.any(1))[0], np.nonzero(solid.any(0))[0]
        l, r = (x * CELL + cols[0] - 1) / size, (x * CELL + cols[-1] + 2) / size
        t, b = (y * CELL + rows[0] - 1) / size, (y * CELL + rows[-1] + 2) / size
        u0, u1, v0, v1 = x / GRID, (x + 1) / GRID, 1 - (y + 1) / GRID, 1 - y / GRID
        ru, rv = lerp(u0, u1, meta["root"][0]), lerp(v0, v1, meta["root"][1])

        def r5(*values):
            return [round(float(a), 5) for a in values]

        info.append({
            "index": i, "name": name, "grow": meta["grow"],
            "uv": r5(u0, v0, u1, v1), "tight": r5(l, 1 - b, r, 1 - t), "root": r5(ru, rv),
            "gltf": {"uv": r5(u0, 1 - v1, u1, 1 - v0), "tight": r5(l, t, r, b), "root": r5(ru, 1 - rv)},
            "coverage": round(float(solid[rows[0] : rows[-1] + 1, cols[0] : cols[-1] + 1].mean()), 3),
            "average": r5(*color[solid].mean(0)),
        })
        clear = min(rows[0], CELL - 1 - rows[-1], cols[0], CELL - 1 - cols[-1])
        print(f"PACK {i:2d} {name:11s} coverage {info[-1]['coverage']:.2f} (cell {solid.mean():.2f}), clear border {clear} px, average {info[-1]['average']}")
    os.makedirs(TEXTURES, exist_ok=True)
    os.makedirs(SOURCE, exist_ok=True)
    ready = {name: os.path.join(WORK, name) for name in ("leaves.png", "leaves.webp", "leaves.json")}
    write_png(ready["leaves.png"], atlas)
    write_webp(ready["leaves.png"], ready["leaves.webp"])
    with open(ready["leaves.json"], "w", encoding="utf-8", newline="\n") as f:
        head = {
            "about": "Leaf atlas made by tools/blender/leaves.py. Rectangles are [u0, v0, u1, v1]. 'uv', 'tight' and 'root' have V pointing up "
            "(Blender, three.js textures with flipY = true). 'gltf' holds the same values with V pointing down, as stored in trees.glb: "
            "load the texture with flipY = false for these.",
            "fields": "uv: whole cell; tight: bounding box of the opaque texels; root: where the twig starts; grow: direction of growth in the picture "
            "(up, down, right, flat); coverage: opaque part of the tight box; average: mean linear RGB of the opaque texels (vertex colours multiply it).",
            "size": size, "cell": CELL, "columns": GRID, "rows": GRID, "alpha": "straight", "alphaTest": 0.5,
        }
        text = json.dumps(head, indent=2)[:-2] + ',\n  "cells": [\n'
        f.write(text + ",\n".join("    " + json.dumps(c) for c in info) + "\n  ]\n}\n")
    contact(atlas)
    for name, file in ready.items():
        goal = os.path.join(TEXTURES if name.endswith(".webp") else SOURCE, name)
        replace_file(file, goal)
        print(f"WROTE {name}: {os.path.getsize(goal) / 1024:.0f} KB")


def contact(atlas):
    """The atlas and its mipmaps over magenta, to judge the fringe."""
    data = atlas.astype(np.float64) / 255
    linear = np.where(data[..., :3] <= 0.04045, data[..., :3] / 12.92, ((data[..., :3] + 0.055) / 1.055) ** 2.4)
    levels = [np.concatenate([linear, data[..., 3:]], -1)]
    for _ in range(4):
        n = len(levels[-1]) // 2
        levels.append(levels[-1].reshape(n, 2, n, 2, 4).mean((1, 3)))
    size = len(atlas)
    canvas = np.zeros((size, size + size // 2, 3))
    canvas[:] = (1.0, 0.0, 1.0)
    x, y = 0, 0
    for i, level in enumerate(levels):
        n = len(level)
        over = level[..., :3] * level[..., 3:] + (1 - level[..., 3:]) * np.array([1.0, 0, 1.0])
        canvas[y : y + n, x : x + n] = over
        x, y = (size, 0) if i == 0 else (x, y + n)
    write_png(os.path.join(CAPTURES, "leaves-sheet.png"), np.round(to_srgb(canvas) * 255).astype(np.uint8))


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    wanted = range(16)
    if "--cells" in args:
        wanted = [int(c) for c in args[args.index("--cells") + 1].split(",") if c]
    os.makedirs(WORK, exist_ok=True)
    scene = studio()
    for i in range(16):
        if i in wanted or not os.path.exists(os.path.join(WORK, f"{i:02d}.exr")):
            render_cell(scene, i)
    pack()
    if "--keep" not in args:
        shutil.rmtree(WORK)


if __name__ == "__main__":
    main()

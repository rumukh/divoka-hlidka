"""The flying isles: meadows torn out of the ground, a cottage, a windmill, a very calm cow -> public/models/isles.glb

    blender.exe --background --factory-startup --python tools/blender/isles.py
    ... --python tools/blender/isles.py -- --only cow,isle_farm     previews of some assets only

The sculpting kit (soft shapes, reduction to the triangle budget, parts) lives in cave.py. Trees, grass and
falling water are added by the game (src/view/scenes/isles.ts): empties named `<isle>_tree_0`, `<isle>_fall_0`
and so on tell it where. Things to fly around (`islet_m*`) fit into a ball of radius 1.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import _mound, _pots, lib, np  # noqa: E402
from pond import _eye, _little, _window, card, tuft  # noqa: E402

# The meadows use the ground shader of the game, which brings its own textures.
if "ground" not in cave.MATS:
    cave.MATS = (*cave.MATS, "ground")

ASSETS = {}


def asset(budget, **preview):
    return cave.asset(budget, ASSETS, **preview)


STRAW = ("#c99a55", "#e3bd76", "#f4d794", "#b98746")
LOG = ("#6d4934", "#7d5640", "#5f3f30", "#8a6248")
WHITE = "#f6ecd9"


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


# ==================================================================================== the ground


class Isle:
    """A piece of land in the sky: `radius` of the meadow, `deep` from the meadow to the lowest tip.

    `hills` are (x, y, radius, height), `flats` level places for buildings (x, y, radius, height) and
    `streams` lines of points that are dug into the meadow and end at its edge.
    """

    def __init__(self, seed, radius, deep, squash=(1.0, 0.86), hills=(), flats=(), streams=(), spikes=(), bays=0.15, lean=(0.05, 0.03)):
        self.seed, self.radius, self.deep, self.squash = seed, radius, deep, squash
        self.hills, self.flats, self.streams, self.spikes = hills, flats, streams, spikes
        self.lean = np.array(lean) * radius
        turns = np.linspace(0, TAU, 181)
        wave = around(turns, 3.2, seed) * bays + around(turns, 8, seed + 3) * bays * 0.4
        self.turns, self.wave = turns, 1 + wave
        self.scale = radius / 12.0

    def rim(self, angle):
        """Distance of the edge of the meadow in a direction."""
        return self.radius * np.interp(np.mod(angle, TAU), self.turns, self.wave)

    def at(self, angle, share=1.0):
        """A place on the meadow: direction in degrees, and the share of the way to the edge."""
        a = math.radians(angle)
        r = float(self.rim(a)) * share
        x, y = r * math.cos(a) * self.squash[0], r * math.sin(a) * self.squash[1]
        return x, y, float(self.ground(x, y))

    def ground(self, x, y):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        shape, flat = x.shape, np.stack([x.ravel(), y.ravel(), np.zeros(x.size)], -1)
        u, v = flat[:, 0] / self.squash[0], flat[:, 1] / self.squash[1]
        r = np.hypot(u, v) / self.rim(np.arctan2(v, u))
        h = 0.055 * self.radius * fnoise(flat, 2.6 / self.radius, 3, self.seed + 1) + 0.03 * self.radius
        for hx, hy, hr, hh in self.hills:
            d = np.hypot(flat[:, 0] - hx, flat[:, 1] - hy) / hr
            h = h + hh * np.exp(-(d**2) * 1.6)
        h = h * step(1.06, 0.55, r) - 0.02 * self.radius * step(0.8, 1.05, r)
        for fx, fy, fr, fh in self.flats:
            d = np.hypot(flat[:, 0] - fx, flat[:, 1] - fy) / fr
            h = h + (fh - h) * step(1.35, 0.85, d)
        for points, wide, dig in self.streams:
            h = h - dig * step(1.0, 0.35, self.along(points, flat) / wide)
        return h.reshape(shape)

    @staticmethod
    def along(points, p):
        """Distance of places from a line."""
        best = np.full(len(p), 1e9)
        for a, b in zip(points, points[1:]):
            a, b = np.array(a[:2], float), np.array(b[:2], float)
            d = b - a
            t = np.clip(((p[:, :2] - a) @ d) / max(d @ d, 1e-9), 0, 1)
            best = np.minimum(best, np.linalg.norm(p[:, :2] - (a + t[:, None] * d), axis=1))
        return best

    def land(self, tris, cell, path=(), dry=0.0):
        """Rock below, a layer of earth, and the meadow with trodden `path`s on top."""
        k, seed = self.scale, self.seed
        reach = self.radius * 1.3
        high = max([0.12 * self.radius, *[h[3] + 0.1 * self.radius for h in self.hills], *[f[3] for f in self.flats]]) + 0.4 * k
        clay = Clay((-reach * self.squash[0], -reach * self.squash[1], -self.deep * 1.08), (reach * self.squash[0], reach * self.squash[1], high), cell)
        x, y, z = (a.astype(float) for a in clay.axes)
        depth = np.clip(-z / self.deep, 0, 1)
        shrink = np.interp(depth, (0, 0.03, 0.09, 0.17, 0.30, 0.44, 0.60, 0.78, 0.92, 1.0), (0.985, 1.03, 0.99, 0.86, 0.72, 0.55, 0.36, 0.20, 0.09, 0.02))
        gx, gy, gd = np.meshgrid(x, y, depth, indexing="ij")
        u, v = (gx - self.lean[0] * gd * 3) / self.squash[0], (gy - self.lean[1] * gd * 3) / self.squash[1]
        angle, r = np.arctan2(v, u), np.hypot(u, v)
        cleft = np.abs(np.sin(2.5 * angle + seed + 1.3 * gd)) ** 0.7
        cleft2 = np.abs(np.sin(4.5 * angle - seed * 2 - 2.0 * gd)) ** 0.8
        wide = self.rim(angle) * shrink[None, None, :] * (1 + (0.42 * cleft + 0.20 * cleft2 - 0.44) * step(0.05, 0.28, gd))
        # Hard layers stick out, soft ones are washed away.
        layer = np.sin(gd * 21 + 2.2 * np.sin(angle * 2 + seed)) * 0.055 * step(0.06, 0.2, gd) * step(1.0, 0.8, gd)
        side = (r - wide * (1 + layer)) * 0.72
        del cleft, cleft2, layer, wide, u, v
        top = z[None, None, :] - self.ground(*np.meshgrid(x, y, indexing="ij"))[..., None]
        clay.d = smax(side, top, 0.30 * k).astype(np.float32)
        del side, top, r, angle, gd, gx, gy
        for sx, sy, from_, long, size in self.spikes:
            clay.add(cone((sx, sy, from_), (sx * 1.03, sy * 1.03, from_ - long), size, size * 0.10), 0.9 * k)
        body = clay.body(2)
        under = body.v[:, 2] - self.ground(body.v[:, 0], body.v[:, 1])
        body.push(0.055 * self.radius * step(-0.10 * k, -1.6 * k, under) * (fnoise(body.v, 4.2 / self.radius, 3, seed + 5) - 0.1))
        body.push(0.10 * k * step(-0.05, -0.3, under) * fnoise(body.v, 2.0 / k, 2, seed + 6))
        ridge = body.ridges(36)

        def color(p, n):
            rel = p[:, 2] - self.ground(p[:, 0], p[:, 1])
            low = np.clip(-p[:, 2] / self.deep, 0, 1)
            band = 0.5 + 0.5 * np.sin(p[:, 2] * 2.4 / k + 2.4 * fnoise(p, 0.28 / k, 2, seed + 2))
            c = blend(lin("#7a6798"), lin("#b59fc4"), 0.7 * band + 0.3 * n[:, 2])
            c = blend(c, lin("#d0a8b0"), 0.55 * step(0.0, 0.6, fnoise(p, 0.35 / k, 3, seed + 9)))
            c = blend(c, lin("#5b4a86"), 0.75 * step(0.15, 0.95, low))
            c = blend(c, lin("#f0d2c8"), 0.65 * step(0.12, 0.9, ridge))
            c = blend(c, lin("#43356e"), 0.85 * step(0.05, 0.9, -ridge))
            soil = blend(lin("#6d4a3c"), lin("#a87a58"), 0.5 + 0.8 * fnoise(p, 1.3 / k, 3, seed + 4))
            soil = blend(soil, lin("#4a3034"), 0.7 * step(0.1, 0.9, -ridge))
            c = blend(c, soil, step(-2.3, -1.2, rel / k + 0.7 * fnoise(p, 0.6 / k, 2, seed + 7)))
            green = blend(lin("#5b9a55"), lin("#9cc060"), 0.5 + 0.7 * fnoise(p, 0.45 / k, 3, seed + 8))
            green = blend(green, lin("#d5d880"), 0.55 * step(0.1, 0.7, fnoise(p, 0.9 / k, 3, seed + 12)) + dry)
            for points, wide_ in path:
                green = blend(green, lin("#b7a183"), 0.85 * step(1.0, 0.5, self.along(points, p) / wide_ + 0.35 * fnoise(p, 1.6, 2, seed)))
            for points, wide_, _ in self.streams:
                green = blend(green, lin("#8f8a98"), 0.9 * step(1.05, 0.7, self.along(points, p) / wide_ + 0.2 * fnoise(p, 1.2, 2, seed)))
            return blend(c, green, step(-0.42, -0.16, rel / k + 0.22 * fnoise(p, 1.5 / k, 2, seed + 10)))

        body.paint(color)
        part = body.reduce(tris, "rock", focus=0.35 * step(-1.4 * k, -0.2 * k, under))
        rel = part.p[..., 2] - self.ground(part.p[..., 0], part.p[..., 1])
        flat = np.cross(part.p[:, 1] - part.p[:, 0], part.p[:, 2] - part.p[:, 0])
        flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-12)
        part.m[(rel.mean(1) > -0.30 * k) & (flat[:, 2] > 0.42)] = cave.MATS.index("ground")
        part.box_mapped()
        return part

    def fringe(self, seed, count, high=1.1, share=0.985, skip=()):
        """Grass that hangs over the edge."""
        rng = np.random.default_rng(seed)
        out = []
        for i in range(count):
            a = (i + rng.uniform(-0.4, 0.4)) / count * 360
            if any(abs((a - s + 180) % 360 - 180) < w for s, w in skip):
                continue
            x, y, z = self.at(a, share)
            tall = high * rng.uniform(0.7, 1.25)
            blade = card("grass", tall, ("#a9c26a", "#c3cd78", "#8fb464")[i % 3], 0.45, 0.1)
            out.append(blade.moved((x, y, z - 0.05), (rng.uniform(0.5, 1.0), 0, math.radians(a) + np.pi / 2 + rng.uniform(-0.3, 0.3))))
        return merge(out)

    def roots(self, seed, count, long=(0.25, 0.5)):
        """Torn roots below the turf."""
        rng = np.random.default_rng(seed)
        out = []
        for i in range(count):
            a = (i + rng.uniform(-0.35, 0.35)) / count * 360
            x, y, z = self.at(a, 0.96)
            low = rng.uniform(*long) * self.deep
            d = np.array((math.cos(math.radians(a)), math.sin(math.radians(a)), 0))
            line = [(x, y, z - 0.9 * self.scale)]
            for t in np.linspace(0.2, 1, 5):
                sway = np.array((math.sin(t * 5 + i), math.cos(t * 4 + i * 2), 0)) * 0.05 * self.radius * t
                line.append(np.array((x, y, z - 0.9 * self.scale - low * t)) + d * (0.05 * math.sin(t * 2.6) * self.radius - 0.10 * self.radius * t) + sway)
            r = rng.uniform(0.05, 0.13) * self.scale
            out.append(sweep(curve(line, 7), np.linspace(r, r * 0.12, 7), 4, "bark", caps=(False, False)).paint(lambda p, n: blend(lin("#5a4038"), lin("#a07a5c"), 0.5 + 0.5 * n[:, 2])))
        return merge(out)


def lawn(obj, isle, seed, count, keep_off=()):
    """Places for grass and flowers, away from (x, y, radius) and from the streams."""
    rng = np.random.default_rng(seed)
    places = []
    while len(places) < count:
        x, y, z = isle.at(rng.uniform(0, 360), math.sqrt(rng.uniform(0.02, 0.88)))
        if any(math.hypot(x - a, y - b) < r for a, b, r in keep_off):
            continue
        if any(Isle.along(points, np.array([(x, y, 0.0)]))[0] < wide * 1.1 for points, wide, _ in isle.streams):
            continue
        places.append((x, y, z - 0.04, rng.uniform(0, TAU), rng.uniform(0.75, 1.3)))
    anchor(obj, "tuft", places)


def anchor(obj, kind, places):
    """Empties that tell the game where trees grow and water falls: (x, y, z, turn, size)."""
    for i, (x, y, z, turn, size) in enumerate(places):
        empty = bpy.data.objects.new(f"{obj.name}_{kind}_{i}", None)
        lib.link(empty)
        empty.location, empty.rotation_euler, empty.scale = (x, y, z), (0, 0, turn), (size,) * 3
        empty.parent = obj


# ====================================================================================== flowers


def blossom(at, size, color, lean=(0, 0), heart="#ffe08a", petals=5):
    """A flower on a short stem."""
    x, y, z = at
    tall = size * 2.6
    top = np.array((x + lean[0], y + lean[1], z + tall))
    out = [sweep([(x, y, z - 0.05), (x + lean[0] * 0.4, y + lean[1] * 0.4, z + tall * 0.6), top], size * 0.10, 3, "skin", caps=(False, False)).paint("#6f9f57")]
    up = unit((lean[0] * 0.8, lean[1] * 0.8 - 0.35, 1.0))
    side = unit(np.cross(up, (0, 1, 0.2)))
    fore = np.cross(side, up)
    for k in range(petals):
        a = k / petals * TAU
        d, e = side * math.cos(a) + fore * math.sin(a), -side * math.sin(a) + fore * math.cos(a)
        ring = [top, top + (d * 0.55 + e * 0.32 + up * 0.10) * size, top + (d + up * 0.22) * size, top + (d * 0.55 - e * 0.32 + up * 0.10) * size]
        out.append(Part(np.array(ring), [(0, 1, 2), (0, 2, 3)], "petal").facing(up).paint(color))
    out.append(orb(top + up * size * 0.08, size * 0.24, "glow", lin(heart) * 0.32, 5, 3, 0.7))
    return merge(out)


FLOWERS = ("#ff7aa8", "#ffd1e2", "#ffd35e", "#ffffff", "#b79bff", "#ff8a5c")


def posy(isle, seed, spots, size=0.34, spread=1.3, count=5):
    """Bunches of flowers at (angle, share) of an isle."""
    rng = np.random.default_rng(seed)
    out = []
    for k, (a, share) in enumerate(spots):
        cx, cy, _ = isle.at(a, share)
        tone = FLOWERS[(k * 2 + seed) % len(FLOWERS)]
        for _ in range(count):
            x, y = cx + rng.normal() * spread * 0.5, cy + rng.normal() * spread * 0.5
            out.append(blossom((x, y, float(isle.ground(x, y))), size * rng.uniform(0.8, 1.2), tone, tuple(rng.uniform(-0.15, 0.15, 2))))
    return merge(out)


# ==================================================================================== buildings


def thatch(long, half, eaves, ridge, seed, thick=0.55, rows=9, over=0.8):
    """A thick straw roof with its ridge along X; the walls are `half` deep on each side."""
    rng = np.random.default_rng(seed)
    out_, low = half + 1.0, eaves - 0.55
    outer = [(-out_, low), (-out_ - 0.06, low + 0.38), (-half * 0.62, eaves + (ridge - eaves) * 0.50), (-half * 0.22, ridge - 0.34), (0.0, ridge)]
    outer = outer + [(-y, z) for y, z in outer[-2::-1]]
    inner = [(out_ - 0.42, low - 0.02), (half * 0.5, eaves + (ridge - eaves) * 0.42 - thick * 0.6), (0.0, ridge - thick * 1.5), (-half * 0.5, eaves + (ridge - eaves) * 0.42 - thick * 0.6), (-out_ + 0.42, low - 0.02)]
    ring = np.array(outer + inner)
    xs = np.linspace(-long / 2 - over, long / 2 + over, rows)
    p = np.empty((rows, len(ring), 3))
    for i, x in enumerate(xs):
        end = abs(x) / (long / 2 + over)
        sag = 0.16 * (end**2) + rng.uniform(-0.04, 0.04)
        p[i, :, 0] = x + rng.uniform(-0.05, 0.05, len(ring))
        p[i, :, 1] = ring[:, 0]
        p[i, :, 2] = ring[:, 1] + sag * np.linspace(0.4, 1, 5)[np.minimum(4, np.minimum(np.arange(len(ring)), 8 - np.minimum(np.arange(len(ring)), 8)))] * (np.arange(len(ring)) < 9)
    part = lattice(p, "wood", True, 55)
    part.uv = part.uv[..., ::-1] * np.array((1.0, 1.4))
    ends = [fan(p[0], "wood", (xs[0], 0, eaves + (ridge - eaves) * 0.5)).facing((-1, 0, 0)), fan(p[-1], "wood", (xs[-1], 0, eaves + (ridge - eaves) * 0.5)).facing((1, 0, 0))]
    straw = merge(part.outward((0, 0, eaves - 2)), *ends)

    def color(q, n):
        c = blend(lin(STRAW[0]), lin(STRAW[2]), step(low, ridge, q[:, 2]) * 0.75 + 0.35 * fnoise(q * np.array((3, 0.6, 0.6)), 1.0, 2, seed))
        c = blend(c, lin("#7a9a58"), 0.75 * step(0.18, 0.5, fnoise(q, 0.45, 3, seed + 3)) * step(0.1, 0.6, n[:, 2]))
        return blend(c, lin("#5a4034"), 0.8 * step(0.1, -0.5, n[:, 2]))

    straw.paint(color)
    ridge_line = np.stack([xs, 0 * xs, p[:, 4, 2] + 0.03], -1)
    cap = sweep(ridge_line, 0.30, 6, "wood", angle=60).paint(lambda q, n: lin(STRAW[1]) * (0.75 + 0.45 * np.clip(n[:, 2:3], 0, 1)))
    parts = [straw, cap]
    for i in range(1, rows - 1):  # crossed hazel rods hold the ridge
        x, z = xs[i], p[i, 4, 2]
        for s in (-1, 1):
            parts.append(sweep([(x - 0.35 * s, -0.75, z - 0.42), (x, 0, z + 0.34), (x + 0.35 * s, 0.75, z - 0.42)], 0.045, 3, "wood", caps=(False, False)).paint("#7a5236"))
    return merge(parts)


def cottage(seed=3):
    """A log cottage with white joints and a straw roof. Its front looks along -Y, its floor is z = 0."""
    rng = np.random.default_rng(seed)
    w, d, h = 7.8, 5.2, 3.15
    parts = [box((w + 0.5, d + 0.5, 0.9), "stone", 0.14, (0, 0, 0.12)).paint(lambda p, n: blend(lin("#8d8398"), lin("#c9bccb"), step(-0.3, 0.55, p[:, 2]) + 0.4 * fnoise(p, 0.9, 2, 4)))]
    parts.append(box((w - 0.05, d - 0.05, h), "plaster", 0.0, (0, 0, 0.5 + h / 2), bottom=False).paint(WHITE))
    for i in range(7):
        z = 0.78 + i * 0.45
        for s in (-1, 1):
            tone = lin(LOG[int(rng.integers(4))]) * rng.uniform(0.9, 1.2)
            parts.append(box((w + 0.7, 0.30, 0.34), "wood", 0.07, (rng.uniform(-0.05, 0.05), s * d / 2, z)).paint(tone))
            tone = lin(LOG[int(rng.integers(4))]) * rng.uniform(0.9, 1.2)
            parts.append(box((0.30, d + 0.7, 0.34), "wood", 0.07, (s * w / 2, rng.uniform(-0.05, 0.05), z + 0.2)).paint(tone))
    ridge = h + 3.9
    for s in (-1, 1):  # gables of boards with a sun
        gable = slab(np.array([(-d / 2, 0), (d / 2, 0), (0, ridge - h - 0.75)]), 0.12, "wood", 0.0)
        gable.paint(lambda p, n: lin("#9a6a48") * (0.78 + 0.30 * (np.sin(p[:, 0] * 11) > 0))[:, None])
        rays = [batten((math.cos(a) * 0.55, 0.12 + math.sin(a) * 0.55), (math.cos(a) * 1.35, 0.12 + math.sin(a) * 1.35), 0.12, 0.05, "wood", "#f0dcb4", -0.12) for a in np.linspace(0.25, np.pi - 0.25, 7)]
        half = [(math.cos(a) * 0.45, 0.1 + math.sin(a) * 0.45) for a in np.linspace(0, np.pi, 8)]
        sun = fan(np.array([(x, -0.17, z) for x, z in half]), "window", color=np.tile(lin("#ffcf70"), (8, 1))).facing((0, -1, 0))
        parts.append(merge(gable, *rays, sun).moved((s * (w / 2 + 0.05), 0, h + 0.55), (0, 0, s * np.pi / 2)))
    parts.append(thatch(w, d / 2, h + 0.55, ridge, seed))
    front = -d / 2 - 0.16
    parts.append(_window(1.15, 1.2, 1.0, "#4f8a7a", ("#ff5a6e", "#ff8a9c"), 2, "#f0e4cc").moved((-2.35, front, 2.15)))
    parts.append(_window(1.15, 1.2, 1.0, "#4f8a7a", ("#ff5a6e", "#ffb0bc"), 5, "#f0e4cc").moved((2.45, front, 2.15)))
    for s in (-1, 1):
        parts.append(_window(1.0, 1.05, 0.95, None, None, 7, "#f0e4cc").moved((s * (w / 2 + 0.16), 0.3, 2.15), (0, 0, s * np.pi / 2)))
    parts.append(_window(1.0, 1.05, 0.9, None, None, 9, "#f0e4cc").moved((0.9, d / 2 + 0.16, 2.15), (0, 0, np.pi)))
    # The door: planks, a lit pane, a lamp above it.
    x0 = 0.15
    for i, x in enumerate(np.linspace(-0.45, 0.45, 4)):
        parts.append(batten((x0 + x, 0.55), (x0 + x, 2.62), 0.28, 0.12, "wood", lin(("#a8623c", "#b87048")[i % 2]) * rng.uniform(0.9, 1.1), front + 0.02, True))
    for a, b, wide in (((-0.70, 0.5), (-0.70, 2.85), 0.22), ((0.70, 0.5), (0.70, 2.85), 0.22), ((-0.86, 2.82), (0.86, 2.82), 0.24)):
        parts.append(batten((x0 + a[0], a[1]), (x0 + b[0], b[1]), wide, 0.22, "wood", "#f0e4cc", front + 0.02, True))
    pane = np.array([(x0 + 0.2 * math.cos(a), front - 0.12, 2.05 + 0.2 * math.sin(a)) for a in np.arange(8) / 8 * TAU])
    parts.append(fan(pane, "window", color=np.tile(lin("#ffd98a"), (8, 1))).facing((0, -1, 0)))
    parts.append(orb((x0 + 0.38, front - 0.15, 1.5), 0.07, "gold", "#ffd36b", 6, 4))
    parts.append(box((1.7, 0.8, 0.35), "stone", 0.08, (x0, front - 0.35, 0.28)).paint("#b7abba"))
    parts.append(lamp(0.75).moved((x0 + 1.12, front - 0.35, 3.05)))
    parts.append(sweep([(x0 + 1.12, front + 0.1, 3.1), (x0 + 1.12, front - 0.36, 3.12)], 0.05, 4, "metal").paint("#5a5062"))
    # A bench, pots, and the chimney with its hat.
    parts.append(box((1.5, 0.42, 0.10), "wood", 0.03, (-2.3, front - 0.5, 0.95)).paint("#c08a5a"))
    for s in (-0.6, 0.6):
        parts.append(box((0.12, 0.36, 0.55), "wood", 0.02, (-2.3 + s, front - 0.5, 0.68)).paint("#8a5f42"))
    parts.append(_pots([(-2.75, front - 0.5, 1.0), (-1.9, front - 0.5, 1.0)], 4).moved())
    parts.append(box((1.05, 0.95, 3.0), "plaster", 0.1, (1.9, 0.75, ridge - 0.7)).paint(lambda p, n: blend(lin("#b87a62"), lin("#e6b494"), step(ridge - 2, ridge + 0.8, p[:, 2]) + 0.3 * fnoise(p, 1.2, 2, 8))))
    parts.append(box((1.35, 1.25, 0.26), "stone", 0.06, (1.9, 0.75, ridge + 0.85)).paint("#cfc2c8"))
    parts.append(turned_shape([(0.30, 0), (0.34, 0.5), (0.26, 0.62), (0.20, 0.55)], 8, "stone", ("#a8583c", "#d9744f", "#e88a62", "#4a2a28"), 40).moved((1.9, 0.75, ridge + 0.97)))
    return occlude(merge(parts), 0.7, 1.4, 20, ground=0.0)


def well():
    parts = [turned_shape([(0.95, -0.3), (0.98, 0.9), (0.78, 0.95), (0.74, 0.2), (0.0, 0.18)], 10, "stone", ("#8d8398", "#c9bccb", "#d8ccd8", "#4a4466", "#20264a"), 40)]
    for s in (-1, 1):
        parts.append(box((0.16, 0.16, 2.6), "wood", 0.03, (s * 0.9, 0, 1.3)).paint("#8a5f42"))
        roof = box((1.25, 1.5, 0.09), "wood", 0.02, (s * 0.52, 0, 2.72), (0, s * 0.62, 0)).paint(lambda p, n: lin("#b5633f") * (0.85 + 0.25 * (np.sin(p[:, 1] * 9) > 0))[:, None])
        parts.append(roof)
    parts.append(sweep([(-0.95, 0, 1.9), (0.95, 0, 1.9)], 0.10, 6, "wood").paint("#a87a52"))
    parts.append(sweep([(0.1, 0, 1.9), (0.1, 0, 1.25)], 0.03, 3, "cloth", caps=(False, False)).paint("#d9b98c"))
    parts.append(turned_shape([(0.16, 0), (0.22, 0.36), (0.18, 0.34)], 8, "wood", ("#8a5f42", "#c08a5a", "#5a3a2c"), 40).moved((0.1, 0, 0.9)))
    return occlude(merge(parts), 0.65, 0.8, 18, ground=0.0)


def haycock(at, size, seed):
    """A heap of hay around a pole."""
    x, y, z = at
    part = turned_shape([(1.0, -0.1), (1.12, 0.35), (0.98, 0.95), (0.66, 1.55), (0.28, 2.0), (0.06, 2.2)], 9, "wood", (STRAW[3], STRAW[0], STRAW[1], STRAW[2], STRAW[2], STRAW[2]), 60)
    part = part.warped(lambda p: p * np.array((1, 1, 1)) + 0.12 * np.stack([fnoise(p, 1.5, 2, seed), fnoise(p, 1.5, 2, seed + 1), 0 * p[:, 0]], -1))
    part.uv = part.p[..., [0, 2]] * 0.8
    pole = sweep([(0, 0, 1.8), (0.06, 0, 2.7)], 0.05, 4, "wood").paint("#7a5236")
    return merge(part, pole).moved((x, y, z), (0, 0, seed), size)


# ========================================================================================= isles


@asset(9400, zoom=1.1, views=(dict(night=True, yaw=25, pitch=8, ground=False), dict(night=False, yaw=-30, pitch=18, ground=False), dict(night=False, yaw=150, pitch=30, ground=False), dict(night=False, yaw=20, pitch=-28, ground=False)))
def isle_farm():
    """The farm: cottage, well, hay, a kitchen garden, and room for two crooked trees."""
    isle = Isle(4, 16.5, 21.0, (1.0, 0.84), hills=[(9.5, 6.0, 7.0, 2.4)], flats=[(-3.0, 2.2, 6.2, 0.9)], spikes=[(-6.5, 2.0, -7.0, 9.0, 3.2), (7.0, -2.5, -6.0, 7.5, 2.8)])
    home = (-3.0, 2.2, 0.62)
    door = [(-2.9, -1.2), (-1.0, -5.0), (3.5, -8.0), (6.5, -11.5)]
    parts = [isle.land(3300, 0.27, [(door, 1.0)]), cottage().moved(home, (0, 0, 0.10)), isle.fringe(5, 58, 1.35), isle.roots(6, 13)]
    x, y = 4.6, -2.6
    parts.append(well().moved((x, y, float(isle.ground(x, y)) - 0.05), (0, 0, 0.5)))
    for x, y, s in ((8.6, -3.6, 1.0), (10.6, -0.9, 1.15)):
        parts.append(haycock((x, y, float(isle.ground(x, y))), s, int(x)))
    # Rows of cabbages beside the house.
    rng = np.random.default_rng(12)
    for i in range(2):
        for k in range(4):
            x, y = -10.4 - i * 1.3, -2.6 + k * 1.3
            z = float(isle.ground(x, y))
            head = [orb((x, y, z + 0.18), 0.36, "skin", "#b4d98a", 6, 4, 0.75)]
            for q in range(5):
                a = q / 5 * TAU + rng.uniform(0, 1)
                d = np.array((math.cos(a), math.sin(a), 0))
                e = np.array((-d[1], d[0], 0))
                c = np.array((x, y, z + 0.05))
                head.append(Part(np.array([c, c + d * 0.42 + e * 0.30 + (0, 0, 0.16), c + d * 0.62 + (0, 0, 0.26), c + d * 0.42 - e * 0.30 + (0, 0, 0.16)]), [(0, 1, 2), (0, 2, 3)], "petal").facing((0, 0, 1)).paint("#7fb86c"))
            parts.append(merge(head))
    # A fence along the edge, with a gate that leads nowhere.
    posts = [isle.at(a, 0.90) for a in np.linspace(205, 262, 8)]
    for a, b in zip(posts, posts[1:]):
        for z in (0.55, 1.05):
            parts.append(sweep([(a[0], a[1], a[2] + z), (b[0], b[1], b[2] + z + 0.05)], 0.065, 4, "wood", caps=(False, False)).paint("#b98f68"))
    for k, (x, y, z) in enumerate(posts):
        parts.append(post((x, y, z - 0.3), (x + 0.05, y, z + 1.35), 0.11, 0.09, "#c49a72", 5, seed=k, rows=3))
    parts.append(posy(isle, 2, [(300, 0.8), (330, 0.72), (20, 0.8), (120, 0.86), (170, 0.82), (250, 0.7)]))
    obj = merge(parts).object("isle_farm")
    trees = [isle.at(150, 0.62), isle.at(62, 0.70), isle.at(20, 0.42)]
    anchor(obj, "tree", [(*trees[0], 0.4, 0.62), (*trees[1], 2.0, 0.55), (*trees[2], 1.0, 0.34)])
    anchor(obj, "flower", [(*isle.at(a, 0.5), a, 1.0) for a in (222, 232, 243)])
    lawn(obj, isle, 9, 26, [(-3.0, 2.2, 5.6), (4.6, -2.6, 1.6), (8.6, -3.6, 1.8), (10.6, -0.9, 1.9), (-11.0, -0.7, 3.0)])
    return obj


@asset(6200, zoom=1.1, views=(dict(night=True, yaw=25, pitch=8, ground=False), dict(night=False, yaw=-30, pitch=18, ground=False), dict(night=False, yaw=150, pitch=30, ground=False), dict(night=False, yaw=20, pitch=-28, ground=False)))
def isle_mill():
    """The windmill on its hill. The sails are a part of their own (`isle_mill_sails`), so that they can turn."""
    isle = Isle(9, 12.5, 16.0, (1.0, 0.88), hills=[(0.5, 1.2, 6.5, 1.6)], flats=[(0.5, 1.2, 3.0, 1.9)], spikes=[(4.5, 1.5, -5.0, 7.0, 2.6)])
    parts = [isle.land(2300, 0.22, [([(0.5, -1.4), (-1.5, -5.0), (-5.5, -8.5)], 0.9)]), isle.fringe(3, 46, 1.2), isle.roots(4, 9)]
    rng = np.random.default_rng(6)
    mill = [turned_shape([(2.35, -0.4), (2.15, 0.5), (1.95, 1.5), (1.65, 1.62)], 10, "stone", ("#7f7690", "#a99db4", "#d2c6d2", "#b8acb8"), 40)]
    mill.append(box((3.7, 4.3, 6.0), "wood", 0.0, (0, 0, 4.7)).paint("#6b4a38"))
    for side, (w, d) in enumerate(((3.7, 4.3), (4.3, 3.7), (3.7, 4.3), (4.3, 3.7))):
        n = 8
        for i in range(n):
            x = (i - (n - 1) / 2) * w / n
            tone = lin(("#b98a62", "#a87a56", "#c79a70", "#9a6e50")[int(rng.integers(4))]) * rng.uniform(0.88, 1.1)
            plank_ = batten((x, 1.75 + rng.uniform(-0.12, 0.05)), (x, 7.75), w / n * 0.95, 0.08, "wood", tone, -d / 2, True)
            mill.append(plank_.moved(rotation=(0, 0, side * np.pi / 2)))
    mill = merge(mill).warped(lambda p: p * np.stack([1 - 0.022 * np.clip(p[:, 2] - 1.6, 0, 9), 1 - 0.022 * np.clip(p[:, 2] - 1.6, 0, 9), np.ones(len(p))], -1))
    tones = ("#b5533c", "#c9623f", "#a84a3a", "#d9744f")
    roof = []
    for s in (-1, 1):

        def slope(u, v, s=s):
            return np.stack([s * (2.35 - 2.35 * v / 5), (u - 0.5) * 5.6, 7.55 + 2.5 * (v / 5) ** 1.12], -1)

        roof.append(shingles(slope, [9] * 5, tones, 7 + s, tip=None, closed=False, long=1.45, moss=0.12))
    roof.append(lattice([[(-2.2, y, 7.6), (0, y, 9.95), (2.2, y, 7.6)] for y in (-2.5, 2.5)], "wood", False, 20).paint("#4a3226"))
    for y in (-2.0, 2.0):
        roof.append(Part(np.array([(-1.75, y, 7.6), (1.75, y, 7.6), (0, y, 9.7)]), [(0, 1, 2)], "wood").facing((0, y, 0)).paint("#a87a56"))
    roof.append(orb((0, -2.75, 10.15), 0.22, "gold", "#ffd36b", 6, 4))
    mill = merge(mill, *roof)
    lights = [round_window(0.42, 9).moved((0, -1.98, 4.3)), round_window(0.36, 9).moved((1.74, 0.2, 5.3), (0, 0, np.pi / 2)), round_window(0.36, 9).moved((-1.74, 0.2, 3.9), (0, 0, -np.pi / 2))]
    axle = sweep([(0, -1.6, 6.6), (0, -2.75, 6.7)], 0.30, 8, "wood").paint("#8a5f42")
    stairs = []
    for k in range(9):
        stairs.append(box((1.2, 0.42, 0.09), "wood", 0.02, (0, 2.45 + (8 - k) * 0.42, 0.15 + k * 0.29)).paint(lin("#c49a72") * rng.uniform(0.85, 1.1)))
    for s in (-1, 1):
        stairs.append(sweep([(s * 0.62, 2.2, 2.7), (s * 0.62, 6.0, 0.0)], 0.08, 4, "wood").paint("#8a5f42"))
        stairs.append(sweep([(s * 0.62, 2.2, 3.7), (s * 0.62, 6.0, 1.0)], 0.05, 4, "wood").paint("#c49a72"))
    mill = occlude(merge(mill, *lights, axle, *stairs), 0.65, 1.2, 18, ground=0.0)
    parts.append(mill.moved((0.5, 1.2, 1.75), (0, 0, -0.35)))
    x, y = 6.2, -3.2
    for k, (dx, dy) in enumerate(((0, 0), (0.9, 0.2), (0.4, 0.8))):  # sacks of flour by the way
        z = float(isle.ground(x + dx, y + dy))
        parts.append(orb((x + dx, y + dy, z + 0.42), 0.52, "cloth", ("#f4ead6", "#e6d8bc", "#fff6e6")[k], 7, 5, 1.05))
        parts.append(orb((x + dx, y + dy, z + 1.0), 0.17, "cloth", "#d9c8a4", 5, 3))
    parts.append(posy(isle, 5, [(250, 0.75), (305, 0.8), (20, 0.8), (160, 0.8), (95, 0.85)]))
    obj = merge(parts).object("isle_mill")
    spot = isle.at(165, 0.66)
    anchor(obj, "tree", [(*spot, 0.5, 0.42)])
    lawn(obj, isle, 4, 18, [(0.5, 1.2, 3.2), (6.6, -2.8, 1.6), (0.0, 5.5, 2.0)])

    # Four sails with canvas, turned a little against the wind.
    sails = [dial([(0.62, 0.1), (0.62, -0.25), (0.42, -0.42), (0.0, -0.5)], 8, "wood", ("#8a5f42", "#c49a72", "#d8b07c", "#e8c78f"), 40)]
    for k in range(4):
        arm = [sweep([(0, -0.1, 0.2), (0, -0.16, 6.4)], [0.17, 0.09], 5, "wood").paint("#a87a56")]
        rows = np.linspace(1.3, 6.2, 7)
        cloth = np.stack([np.stack([np.linspace(0.10, 1.55, 3), -0.12 - np.linspace(0, 0.40, 3) + 0.06 * math.sin(i * 1.9), np.full(3, z)], -1) for i, z in enumerate(rows)])
        paint = np.stack([np.tile(lin("#fff2dc" if i % 2 else "#ef6a5a"), (3, 1)) for i in range(7)])
        for i in range(6):
            strip = lattice(cloth[i : i + 2], "cloth", False, 60).facing((0, -1, 0)).paint(paint[i][0])
            arm.append(strip)
        for z in rows:
            arm.append(sweep([(-0.25, -0.1, z), (1.62, -0.54, z)], 0.05, 3, "wood", caps=(False, False)).paint("#c49a72"))
        arm.append(sweep([(1.60, -0.53, 1.2), (1.60, -0.53, 6.3)], 0.055, 3, "wood", caps=(False, False)).paint("#c49a72"))
        sails.append(merge(arm).moved(rotation=(0, k * np.pi / 2 + 0.3, 0)))
    child = occlude(merge(sails), 0.45, 0.8, 14).object("isle_mill_sails")
    turn = Matrix.Rotation(-0.35, 3, "Z")
    child.location = Vector((0.5, 1.2, 1.75)) + turn @ Vector((0, -2.85, 6.7))
    child.rotation_euler = (0, 0, -0.35)
    child.parent = obj
    return obj


@asset(4800, zoom=1.1, views=(dict(night=True, yaw=25, pitch=8, ground=False), dict(night=False, yaw=-30, pitch=24, ground=False), dict(night=False, yaw=150, pitch=30, ground=False), dict(night=False, yaw=20, pitch=-28, ground=False)))
def isle_falls():
    """A brook springs between boulders and leaves over the edge, in two arms."""
    first = [(2.0, 4.5), (0.6, 1.5), (-1.6, -2.0), (-3.2, -6.5), (-4.4, -13.5)]
    second = [(0.6, 1.5), (4.0, -1.5), (9.0, -3.2), (16.0, -4.6)]
    isle = Isle(17, 14.5, 19.0, (1.0, 0.86), hills=[(2.0, 7.0, 6.0, 3.4), (-8.0, 3.0, 5.0, 1.4)], streams=[(first, 1.9, 0.75), (second, 1.5, 0.65)], spikes=[(-5.5, 1.5, -6.0, 8.0, 3.0), (6.0, 2.0, -6.5, 6.5, 2.4)])
    parts = [isle.land(2700, 0.25), isle.fringe(8, 50, 1.3, skip=[(250, 9), (344, 8)]), isle.roots(3, 11)]
    # The water on the meadow: a strip in each bed. `eye` keeps its plain colour and shines like glass.
    for line, wide in ((first, 1.25), (second, 0.95)):
        c = curve(np.array(line, float), 13)
        t = np.gradient(c, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        side = np.stack([-t[:, 1], t[:, 0]], -1)
        level = isle.ground(c[:, 0], c[:, 1]) + 0.36
        inside = np.hypot(c[:, 0] / isle.squash[0], c[:, 1] / isle.squash[1]) < isle.rim(np.arctan2(c[:, 1] / isle.squash[1], c[:, 0] / isle.squash[0])) * 1.01
        rows = [[(*(q + s * wide * k), z) for k in (-1, 0, 1)] for q, s, z in zip(c[inside], side[inside], np.minimum.accumulate(level[inside]))]
        tone = np.array([lin("#4fd0c8"), lin("#c8fff0"), lin("#4fd0c8")]) * 0.8
        parts.append(lattice(rows, "eye", False, 180, np.tile(tone[None], (len(rows), 1, 1))).facing((0, 0, 1)))
    rng = np.random.default_rng(4)
    stones = Clay((-14, -12, -1), (14, 12, 8), 0.16)
    for x, y, r in ((3.6, 5.4, 1.25), (0.6, 6.2, 1.0), (2.4, 7.4, 1.5), (-1.2, 2.6, 0.7), (3.2, 1.0, 0.65), (-3.6, -4.5, 0.75), (-0.2, -3.8, 0.6), (7.4, -1.4, 0.7), (6.2, -4.4, 0.6)):
        cave._boulder(stones, (x, y, float(isle.ground(x, y)) + 0.25 * r), (r, r * 0.86, r * 0.8), rng, 8, 0.16)
    lumps = stones.body(2)
    ridge = lumps.ridges(20)
    lumps.paint(lambda p, n: blend(blend(lin("#8a7aa6"), lin("#c3b3cc"), 0.5 + 0.5 * n[:, 2]), lin("#54467e"), 0.7 * step(0.1, 0.9, -ridge)))
    boulders = lumps.reduce(420, "rock").box_mapped()
    for line, wide in ((first, 1.25), (second, 0.95)):
        pass
    parts.append(boulders)
    parts.append(posy(isle, 3, [(200, 0.7), (285, 0.75), (310, 0.62), (30, 0.8), (150, 0.8)], spread=1.6))
    for a, share, kind, high in ((262, 0.72, "grass", 2.0), (238, 0.6, "fern", 1.5), (330, 0.66, "grass", 1.8), (352, 0.6, "fern", 1.4), (285, 0.35, "fern", 1.6)):
        parts.append(tuft(kind, high, isle.at(a, share), int(a), 3))
    obj = occlude(merge(parts), 0.45, 1.6, 12).object("isle_falls")
    trees = [isle.at(128, 0.58), isle.at(172, 0.62), isle.at(48, 0.66)]
    anchor(obj, "tree", [(*trees[0], 0.4, 0.60), (*trees[1], 2.0, 0.46), (*trees[2], 1.0, 0.5)])
    falls = []
    for line, wide in ((first, 1.3), (second, 1.0)):
        a = math.degrees(math.atan2(line[-1][1] / isle.squash[1], line[-1][0] / isle.squash[0]))
        c = curve(np.array(line, float), 60)
        r = np.hypot(c[:, 0] / isle.squash[0], c[:, 1] / isle.squash[1]) / isle.rim(np.arctan2(c[:, 1] / isle.squash[1], c[:, 0] / isle.squash[0]))
        i = int(np.argmin(np.abs(r - 0.99)))
        falls.append((c[i, 0], c[i, 1], float(isle.ground(c[i, 0], c[i, 1])) + 0.36, math.radians(a) + np.pi / 2, wide))
    anchor(obj, "fall", falls)
    lawn(obj, isle, 6, 24, [(2.0, 6.4, 3.0)])
    return obj


def _plain(name, seed, radius, deep, tris, cell, hills=(), trees=(), posies=(), spikes=(), blades=26, squash=(1.0, 0.86)):
    isle = Isle(seed, radius, deep, squash, hills=hills, spikes=spikes)
    parts = [isle.land(tris, cell), isle.fringe(seed, blades, 0.095 * radius + 0.35), isle.roots(seed + 1, max(4, int(radius * 0.8)))]
    if posies:
        parts.append(posy(isle, seed, posies, 0.30, 0.10 * radius, 4))
    obj = merge(parts).object(name)
    if trees:
        anchor(obj, "tree", [(*isle.at(a, share), turn, size) for a, share, turn, size in trees])
    lawn(obj, isle, seed + 2, max(4, int(radius * 1.6)))
    return obj


AIR = dict(zoom=1.1, views=(dict(night=True, yaw=25, pitch=8, ground=False), dict(night=False, yaw=-30, pitch=24, ground=False), dict(night=False, yaw=150, pitch=30, ground=False), dict(night=False, yaw=20, pitch=-28, ground=False)))


@asset(2900, **AIR)
def isle_base():
    """The long isle below the barn; its level part is 27 wide and 64 long."""
    flats = [(0.0, y, 14.5, 0.8) for y in (-24.0, -12.0, 0.0, 12.0, 24.0)]
    isle = Isle(77, 21.0, 24.0, (1.0, 1.95), flats=flats, spikes=[(-6.0, 14.0, -8.0, 11.0, 3.8), (7.0, -12.0, -8.0, 9.0, 3.4), (-4.0, -26.0, -6.0, 8.0, 3.0)], bays=0.10)
    parts = [isle.land(1900, 0.42), isle.fringe(7, 62, 1.6), isle.roots(5, 14)]
    obj = merge(parts).object("isle_base")
    lawn(obj, isle, 8, 24, [(0, y, 15.0) for y in (-24.0, -12.0, 0.0, 12.0, 24.0)])
    return obj


@asset(2600, **AIR)
def isle_grove():
    """Room for three trees."""
    return _plain("isle_grove", 23, 11.0, 15.0, 1500, 0.2, [(-2.0, 1.0, 6.0, 1.8)], [(200, 0.45, 0.3, 0.66), (330, 0.5, 1.4, 0.5), (85, 0.55, 2.2, 0.56)], [(260, 0.75), (300, 0.7), (30, 0.8), (140, 0.8)], [(3.5, 1.5, -4.5, 6.0, 2.2)], 40)


@asset(1450, **AIR)
def isle_lone():
    """A small meadow with a single tree."""
    return _plain("isle_lone", 31, 6.6, 9.5, 800, 0.13, [(0.3, 0.2, 3.4, 0.8)], [(120, 0.12, 0.6, 0.5)], [(230, 0.7), (320, 0.7)], [(1.8, 0.8, -3.0, 4.0, 1.3)], 26)


@asset(880, **AIR)
def isle_bit():
    """A crumb of land."""
    return _plain("isle_bit", 42, 3.4, 5.2, 480, 0.08, [(0.2, 0.1, 1.8, 0.35)], (), [(250, 0.4)], (), 15)


# =========================================================================== isles to fly around


def _hazard_isle(seed, extra, tris=430, blades=16):
    """An isle in a ball of radius 1, its meadow a little above the middle."""
    isle = Isle(seed, 0.93, 1.18, (1.0, 1.0), hills=[(0.05, 0.05, 0.5, 0.10)], bays=0.06, lean=(0.03, 0.02))
    parts = [isle.land(tris, 0.032), isle.fringe(seed, blades, 0.20, 0.97)]
    parts += extra(isle)
    part = merge(parts)
    part.m[part.m == cave.MATS.index("ground")] = cave.MATS.index("cloth")  # they move, and the ground texture would stay behind
    return occlude(part, 0.4, 0.3, 12).moved((0, 0, 0.26))


@asset(1300, zoom=1.2, ground=False)
def islet_m1():
    """With a lantern on a crooked stick, and a letter box."""

    def extra(isle):
        z = float(isle.ground(-0.35, -0.1))
        stick = curve([(-0.35, -0.1, z - 0.05), (-0.40, -0.1, z + 0.35), (-0.22, -0.12, z + 0.56), (-0.05, -0.16, z + 0.52)], 7)
        zb = float(isle.ground(0.38, -0.25))
        house = [box((0.05, 0.05, 0.28), "wood", 0.0, (0.38, -0.25, zb + 0.12)).paint("#a87a56"), box((0.20, 0.16, 0.15), "wood", 0.02, (0.38, -0.25, zb + 0.32)).paint("#f06a5a"), box((0.13, 0.01, 0.025), "wood", 0.0, (0.38, -0.335, zb + 0.34)).paint("#fff2dc")]
        house += [box((0.16, 0.22, 0.025), "wood", 0.0, (0.38 + s * 0.06, -0.25, zb + 0.42), (0, s * 0.6, 0)).paint("#fff2dc") for s in (-1, 1)]
        return [sweep(stick, np.linspace(0.035, 0.02, 7), 5, "bark").paint("#8a6248"), lamp(0.30, 5).moved((-0.05, -0.16, z + 0.51)), *house, posy(isle, 1, [(250, 0.55), (20, 0.6)], 0.075, 0.16, 5)]

    return _hazard_isle(51, extra).object("islet_m1")


@asset(1500, zoom=1.2, ground=False)
def islet_m2():
    """With toadstools and a snail that has all the time in the world."""

    def extra(isle):
        g = lambda x, y: float(isle.ground(x, y))  # noqa: E731
        tones = ("#a02a4a", "#e8533f", "#ff7a4a", "#ffd0a0", "#fff0d8", "#e07a4c", "#fff6d8")
        out = [_little(-0.28, -0.10, g(-0.28, -0.10), 0.52, 0.27, 2, tones), _little(0.05, 0.10, g(0.05, 0.10), 0.36, 0.19, 4, tones), _little(-0.52, 0.18, g(-0.52, 0.18), 0.26, 0.14, 7, tones)]
        x, y = 0.42, -0.36
        z = g(x, y)
        shell = turned_shape([(0.02, -0.07), (0.115, -0.05), (0.13, 0.0), (0.115, 0.05), (0.02, 0.07)], 10, "skin", ("#8a4a3a", "#e8a05a", "#ffd08a", "#e8a05a", "#8a4a3a"), 60).moved((x + 0.03, y, z + 0.16), (0, np.pi / 2, 0)).moved()
        foot = sweep([(x + 0.2, y, z + 0.02), (x, y, z + 0.045), (x - 0.2, y, z + 0.05), (x - 0.25, y, z + 0.14)], [0.02, 0.055, 0.05, 0.045], 6, "skin").paint("#d8b48a")
        horns = [sweep([(x - 0.25, y + s * 0.02, z + 0.15), (x - 0.30, y + s * 0.05, z + 0.25)], [0.012, 0.008], 3, "skin").paint("#d8b48a") for s in (-1, 1)]
        return [*out, shell, foot, *horns, posy(isle, 4, [(320, 0.6), (120, 0.6)], 0.07, 0.15, 5)]

    return _hazard_isle(57, extra).object("islet_m2")


@asset(1300, zoom=1.2, ground=False)
def islet_m3():
    """With a hive, painted as the people of the valley like them."""

    def extra(isle):
        x, y = -0.02, -0.02
        z = float(isle.ground(x, y)) - 0.02
        hive = [box((0.46, 0.38, 0.36), "wood", 0.02, (x, y, z + 0.24)).paint("#ffcf5e"), box((0.56, 0.48, 0.05), "wood", 0.015, (x, y, z + 0.45), (0.12, 0, 0)).paint("#ef6a5a")]
        hive += [box((0.40, 0.012, 0.03), "wood", 0.0, (x, y - 0.196, z + 0.24 + k * 0.10)).paint("#fff2dc") for k in (-1, 1)]
        hole_ = np.array([(x + 0.05 * math.cos(a), y - 0.205, z + 0.2 + 0.035 * math.sin(a)) for a in np.arange(7) / 7 * TAU])
        hive.append(fan(hole_, "window", color=np.tile(lin("#ffb04a"), (7, 1))).facing((0, -1, 0)))
        hive += [box((0.05, 0.05, 0.14), "wood", 0.0, (x + a, y + b, z + 0.02)).paint("#8a5f42") for a in (-0.18, 0.18) for b in (-0.14, 0.14)]
        return [*hive, posy(isle, 3, [(215, 0.62), (285, 0.66), (330, 0.6), (100, 0.6)], 0.08, 0.16, 5)]

    return _hazard_isle(63, extra).object("islet_m3")


# ==================================================================================== the animals


@asset(5200, zoom=1.15)
def cow():
    """Stračena. Nothing in the world can upset her. Her head, jaw and tail are parts of their own."""
    clay = Clay((-1.7, -2.6, -0.1), (1.7, 2.8, 4.1), 0.04)
    clay.add(ball((0, 0.35, 2.28), (1.02, 1.72, 0.98)), 0.1)
    clay.add(ball((0, 1.45, 2.40), (0.92, 0.80, 0.90)), 0.3)
    clay.add(ball((0, -0.85, 2.25), (0.90, 0.80, 0.98)), 0.3)
    clay.add(path([(0, -1.0, 2.55), (0, -1.65, 2.95), (0, -2.0, 3.1)], (0.72, 0.56, 0.46)), 0.3)
    for s in (-1, 1):
        for y, bend in ((-0.95, 0.04), (1.5, -0.10)):
            clay.add(path([(s * 0.56, y, 1.75), (s * 0.58, y + bend, 0.95), (s * 0.58, y, 0.30)], (0.40, 0.25, 0.24)), 0.18)
            clay.add(ball((s * 0.58, y - 0.03, 0.13), (0.29, 0.33, 0.20)), 0.05)
        clay.add(ball((s * 0.50, 1.62, 2.86), (0.34, 0.40, 0.28)), 0.25)
    clay.add(ball((0, 0.95, 1.42), (0.50, 0.55, 0.36)), 0.10)
    for x, y in ((-0.2, 0.75), (0.2, 0.75), (-0.2, 1.12), (0.2, 1.12)):
        clay.add(cone((x, y, 1.18), (x, y, 1.0), 0.085, 0.06), 0.04)
    body = clay.keep(low=0.0, k=0.03).body(2)
    udder = ball((0, 0.95, 1.36), (0.56, 0.60, 0.42))

    def hide(p, n):
        c = np.tile(lin("#fff4e2"), (len(p), 1))
        blot = fnoise(p * np.array((1, 0.8, 1)), 0.62, 2, 14)
        for x, y, z, r in ((1.0, 0.2, 2.7, 0.75), (-0.95, 1.2, 2.5, 0.85), (-0.6, -0.6, 3.0, 0.62), (0.8, 1.8, 2.0, 0.6), (0.2, 0.9, 3.25, 0.5), (0.75, -1.1, 1.9, 0.5), (-1.0, -0.2, 1.7, 0.42)):
            blot = np.maximum(blot, 1.1 - np.linalg.norm(p - (x, y, z), axis=1) / r + 0.35 * fnoise(p, 1.6, 2, 3))
        c = blend(c, lin("#b4602f"), step(0.24, 0.34, blot))
        c = blend(c, lin("#ff9c9c"), step(0.05, -0.05, udder.at(p)) * step(1.62, 1.45, p[:, 2]))
        c = blend(c, lin("#4a3448"), step(0.30, 0.24, p[:, 2]))
        return c * (0.72 + 0.36 * step(0.3, 2.9, p[:, 2]))[:, None]

    parts = [body.paint(hide).reduce(2300, "skin", symmetric=False)]
    a = np.linspace(0, TAU, 17)
    d = unit((0, -0.62, 0.42))
    e = np.cross((1.0, 0, 0), d)
    ring = np.array((0, -1.50, 2.86)) + np.cos(a)[:, None] * np.array((1.0, 0, 0)) * 0.66 + np.sin(a)[:, None] * e * 0.64
    parts.append(sweep(ring, 0.085, 5, "cloth", caps=(False, False), squash=1.6).paint("#e8455a"))
    bell = turned_shape([(0.24, -0.42), (0.21, -0.36), (0.15, -0.10), (0.08, 0.0), (0.0, 0.02)], 10, "gold", ("#ffe08a", "#ffc94a", "#ffd36b", "#e8a83a", "#e8a83a"), 50)
    parts.append(merge(bell, orb((0, 0, -0.42), 0.07, "metal", "#7a6a5a", 6, 4)).moved((0, -1.98, 2.36)))
    obj = occlude(merge(parts), 0.6, 0.9, 24, ground=0.0).object("cow")

    # The head: its origin is the neck.
    neck = np.array((0, -1.85, 3.05))
    clay = Clay((-1.25, -3.35, 2.3), (1.25, -1.4, 4.5), 0.03)
    clay.add(ball((0, -2.15, 3.30), (0.60, 0.58, 0.56)), 0.05)
    clay.add(ball((0, -2.52, 3.12), (0.46, 0.50, 0.42)), 0.18)
    clay.add(ball((0, -2.92, 2.98), (0.50, 0.36, 0.30)), 0.14)
    for s in (-1, 1):
        clay.add(ball((s * 0.82, -2.02, 3.48), (0.42, 0.10, 0.20), (0.2, s * 0.35, s * -0.25)), 0.05)
        clay.add(ball((s * 0.37, -2.46, 3.44), 0.245), 0.06)
        clay.cut(ball((s * 0.385, -2.50, 3.45), 0.215), 0.02)
        clay.cut(ball((s * 0.20, -3.26, 3.05), (0.075, 0.07, 0.10)), 0.03)
    clay.add(ball((0, -2.10, 3.86), (0.30, 0.26, 0.16)), 0.12)
    skull = clay.body(2)

    def face(p, n):
        c = np.tile(lin("#fff4e2"), (len(p), 1))
        spot_ = 1.05 - np.linalg.norm((p - (0.46, -2.35, 3.45)) / (0.42, 0.5, 0.5), axis=1) + 0.2 * fnoise(p, 2.4, 2, 5)
        c = blend(c, lin("#b4602f"), step(0.0, 0.10, spot_))
        c = blend(c, lin("#b4602f"), step(0.10, 0.18, np.abs(p[:, 0]) - 0.52) * step(3.2, 3.35, p[:, 2]) * step(-2.35, -2.15, p[:, 1]))
        c = blend(c, lin("#ffb3ad"), step(-2.66, -2.80, p[:, 1] - 0.10 * (p[:, 2] - 3.0)))
        hole_ = np.minimum.reduce([np.linalg.norm((p - (s * 0.20, -3.24, 3.05)) / (0.09, 0.12, 0.12), axis=1) for s in (-1, 1)])
        c = blend(c, lin("#7a3448"), step(1.05, 0.7, hole_))
        c = blend(c, lin("#c97a4a"), 0.8 * step(3.80, 3.90, p[:, 2]) * step(0.5, 0.3, np.abs(p[:, 0])))
        return c * (0.80 + 0.26 * step(2.7, 3.7, p[:, 2]))[:, None]

    head = [skull.paint(face).reduce(1050, "skin", focus=0.4 * step(-2.3, -2.7, skull.v[:, 1]), symmetric=False)]
    for s in (-1, 1):
        horn = curve([(s * 0.34, -2.02, 3.78), (s * 0.55, -2.02, 3.98), (s * 0.56, -2.08, 4.24)], 5)
        head.append(sweep(horn, [0.12, 0.11, 0.09, 0.06, 0.02], 6, "tooth" if "tooth" in cave.MATS else "skin").paint(lambda p, n: ramp(p[:, 2], (3.75, "#c9a878"), (4.2, "#fff2d8"))))
        eye_ = _eye(0.205, "#6a4028", "#3a2018", 14, 8, 40, 58)
        head.append(eye_.moved((s * 0.385, -2.50, 3.45), (0, 0, s * 0.32)))
        # Heavy lids: she is not really interested.
        b = np.linspace(-np.pi / 2, np.pi / 2, 9)[None]
        t = np.linspace(0.12, np.pi / 2, 4)[:, None]
        lid_ = np.stack(np.broadcast_arrays(np.sin(b) * np.cos(t), -np.cos(b) * np.cos(t), np.sin(t) * np.ones_like(b)), -1) * 0.226
        skin = "#c9743f" if s > 0 else "#ffe2cc"
        lid_ = lattice(np.concatenate([lid_[:1] * 0.96, lid_]), "skin", False, 70).outward((0, 0, 0)).paint(skin)
        head.append(lid_.moved((s * 0.385, -2.50, 3.45), (-0.12, 0, s * 0.32)))
        lash = [sweep([(q * 0.2, -0.20, 0.03), (q * 0.27, -0.30, 0.02)], [0.014, 0.004], 3, "skin").paint("#4a2a28") for q in (0.3, 0.65, 0.95)]
        head.append(merge(lash).moved((s * 0.385, -2.50, 3.45), (0, 0, s * 0.32), (s, 1, 1)))
    child = occlude(merge(head), 0.5, 0.5, 20).object("cow_head", neck)
    child.parent = obj

    hinge = np.array((0, -2.55, 2.86))
    clay = Clay((-0.6, -3.3, 2.4), (0.6, -2.2, 3.0), 0.025)
    clay.add(ball((0, -2.80, 2.74), (0.40, 0.36, 0.15)), 0.04).add(ball((0, -2.52, 2.80), (0.34, 0.30, 0.13)), 0.08)
    chin = clay.body(2).paint(lambda p, n: blend(lin("#ffb3ad"), lin("#fff0dc"), step(-2.72, -2.56, p[:, 1])) * (0.62 + 0.4 * step(2.58, 2.86, p[:, 2]))[:, None])
    jaw = [chin.reduce(220, "skin")]
    stem = curve([(0.20, -3.02, 2.86), (0.42, -3.22, 2.92), (0.62, -3.30, 3.10)], 5)  # a daisy in the corner of her mouth
    jaw.append(sweep(stem, 0.018, 3, "skin", caps=(False, False)).paint("#7fae5a"))
    jaw.append(blossom((0.62, -3.30, 2.86), 0.13, "#ffffff", (0.04, -0.05), "#ffc83a", 7))
    child2 = merge(jaw).object("cow_jaw", hinge)
    child2.parent = child
    child2.location = Vector(hinge) - Vector(neck)

    root = np.array((0, 2.12, 2.85))
    line = curve([(0, 2.12, 2.85), (0, 2.42, 2.62), (0.03, 2.50, 2.0), (0.10, 2.52, 1.45)], 7)
    tail = [sweep(line, [0.11, 0.09, 0.075, 0.065, 0.06, 0.06, 0.06], 6, "skin", caps=(False, False)).paint("#fff0dc")]
    tail.append(orb((0.11, 2.52, 1.22), 0.17, "skin", "#b4602f", 7, 5, 1.7))
    child3 = merge(tail).object("cow_tail", root)
    child3.parent = obj
    return obj


@asset(900, zoom=1.2)
def hen():
    """She did not want to fly. Her wings are parts of their own."""
    clay = Clay((-0.6, -0.8, 0.0), (0.6, 0.9, 1.4), 0.022)
    clay.add(ball((0, 0.05, 0.50), (0.34, 0.46, 0.33)), 0.04)
    clay.add(path([(0, -0.24, 0.66), (0, -0.36, 0.90), (0, -0.40, 1.06)], (0.20, 0.14, 0.13)), 0.10)
    clay.add(ball((0, -0.41, 1.08), (0.145, 0.16, 0.145)), 0.03)
    clay.add(cone((0, 0.38, 0.62), (0, 0.66, 0.98), 0.20, 0.07), 0.14)
    body = clay.body(2)
    body.paint(lambda p, n: blend(lin("#fff6e6"), lin("#e8b07a"), 0.75 * step(0.0, 0.5, fnoise(p * np.array((1, 0.6, 1)), 3.2, 2, 4)) * step(0.95, 0.7, p[:, 2])) * (0.75 + 0.3 * step(0.2, 0.9, p[:, 2]))[:, None])
    parts = [body.reduce(420, "skin")]
    comb = [orb((0, -0.46 + 0.09 * k, 1.25 - 0.02 * abs(k - 1)), 0.055, "skin", "#ff4a56", 6, 4, 1.4) for k in range(3)]
    parts += [*comb, orb((0, -0.55, 0.93), 0.05, "skin", "#ff4a56", 6, 4, 1.4)]
    parts.append(sweep([(0, -0.52, 1.08), (0, -0.70, 1.04)], [0.06, 0.008], 5, "skin").paint("#ffb03c"))
    for s in (-1, 1):
        parts.append(_eye(0.055, "#ffb03c", "#ff8420", 9, 7, 44, 70, False).moved((s * 0.085, -0.50, 1.13), (0, 0, s * 0.7)))
        parts.append(sweep([(s * 0.12, 0.0, 0.26), (s * 0.14, 0.02, 0.10), (s * 0.14, -0.12, 0.05)], 0.022, 4, "skin").paint("#ffb03c"))
    obj = occlude(merge(parts), 0.5, 0.3, 18).object("hen")
    for s, tag in ((-1, "l"), (1, "r")):
        spread = [(0.0, 0.0), (0.16, -0.16), (0.42, -0.20), (0.62, -0.08), (0.58, 0.10), (0.44, 0.16), (0.30, 0.24), (0.10, 0.22)]
        p = np.array([(s * x, y, 0.05 * math.sin(x * 5)) for x, y in spread])
        wing = merge(fan(p, "cloth", (s * 0.25, 0.0, 0.07)).facing((0, 0, 1)))
        wing.paint(lambda q, n: blend(lin("#fff6e6"), lin("#d89a5e"), step(0.25, 0.62, np.abs(q[:, 0]))))
        child = wing.object(f"hen_wing_{tag}")
        child.location = (s * 0.28, 0.0, 0.62)
        child.parent = obj
    return obj


@asset(700, zoom=1.2, ground=False, pitch=30)
def stork():
    """Gliding on warm air with straight wings; about 4.4 from tip to tip. It looks along -Y."""
    parts = [sweep(curve([(0, -0.62, 0.02), (0, -0.30, 0.0), (0, 0.18, 0.02), (0, 0.62, 0.05)], 6), [0.13, 0.23, 0.26, 0.21, 0.12, 0.03], 7, "skin").paint("#fff8ee")]
    parts.append(sweep(curve([(0, -0.58, 0.04), (0, -0.92, 0.06), (0, -1.28, 0.10)], 5), [0.12, 0.085, 0.07, 0.075, 0.09], 6, "skin").paint("#fff8ee"))
    parts.append(orb((0, -1.32, 0.11), 0.115, "skin", "#fff8ee", 7, 5))
    parts.append(sweep([(0, -1.38, 0.10), (0, -1.60, 0.07), (0, -1.88, 0.03)], [0.055, 0.04, 0.008], 5, "skin").paint("#ff5a3a"))
    parts += [orb((s * 0.085, -1.37, 0.15), 0.025, "skin", "#1c1424", 5, 3) for s in (-1, 1)]
    parts += [sweep([(s * 0.05, 0.40, -0.02), (s * 0.05, 1.45, 0.0)], [0.028, 0.02], 4, "skin").paint("#ff5a3a") for s in (-1, 1)]
    for s in (-1, 1):
        front = [(0.12, -0.34), (0.75, -0.44), (1.35, -0.38), (1.85, -0.20)]
        rear = [(1.30, 0.34), (0.70, 0.40), (0.12, 0.34)]
        lift = lambda x: 0.04 + 0.05 * x * x * 0.6  # noqa: E731
        inner = np.array([(s * x, y, lift(x)) for x, y in front[:3] + rear])
        parts.append(fan(inner, "cloth", (s * 0.7, -0.05, lift(0.7) + 0.03)).facing((0, 0, 1)).paint(lambda p, n: blend(lin("#fff8ee"), lin("#241a30"), step(0.06, 0.30, p[:, 1]))))
        for k in range(7):  # the black fingers
            a = -0.30 + k * 0.20
            root = np.array((s * (1.28 + 0.05 * (3 - abs(k - 3))), -0.30 + k * 0.095, lift(1.3)))
            tip = root + np.array((s * math.cos(a) * (0.92 - 0.05 * k), math.sin(a) * 0.80, 0.16))
            e = np.array((0.0, 0.055, 0.0))
            parts.append(Part(np.array([root - e, root + e, tip]), [(0, 1, 2)], "cloth").facing((0, 0, 1)).paint("#241a30"))
    tail = np.array([(-0.10, 0.58, 0.05), (0.10, 0.58, 0.05), (0.20, 0.92, 0.05), (0.0, 1.0, 0.05), (-0.20, 0.92, 0.05)])
    parts.append(fan(tail, "cloth").facing((0, 0, 1)).paint("#f4ecf4"))
    return merge(parts).object("stork")


# ================================================================================== small things


@asset(200)
def apple():
    """Radius 0.5, its middle at the origin."""
    part = turned_shape([(0.06, -0.40), (0.24, -0.45), (0.42, -0.30), (0.50, 0.02), (0.44, 0.30), (0.26, 0.42), (0.10, 0.36), (0.02, 0.28)], 10, "skin", ("#a8242a", "#c22f30", "#e8413a", "#ff5a42", "#ff8a4a", "#ffc05a", "#d8a04a", "#7a5a2a"), 180)
    part.shade(lambda p, n: 0.86 + 0.22 * np.sin(np.arctan2(p[:, 1], p[:, 0]) * 2 + 0.6))
    stem = sweep([(0.0, 0, 0.26), (0.03, 0, 0.45), (0.09, 0, 0.58)], [0.035, 0.025, 0.03], 4, "wood").paint("#7a5236")
    leaf_ = Part(np.array([(0.05, 0, 0.48), (0.20, -0.12, 0.58), (0.42, -0.02, 0.56), (0.20, 0.12, 0.58)]), [(0, 1, 2), (0, 2, 3)], "petal").facing((0, 0, 1)).paint("#8fd05a")
    return merge(part, stem, leaf_).object("apple")


@asset(460)
def haybale():
    """A roll of hay, lying with its face towards the player; radius 1."""
    a = np.arange(16) / 16 * TAU
    rows = np.stack([np.stack([np.cos(a) * r, np.full(16, y), np.sin(a) * r], -1) for r, y in ((0.0, -0.62), (0.34, -0.70), (0.36, -0.62), (0.66, -0.70), (0.68, -0.62), (0.96, -0.68), (1.0, -0.60), (1.0, 0.60), (0.96, 0.68), (0.0, 0.66))])
    tone = np.stack([np.tile(lin(c), (16, 1)) for c in (STRAW[0], STRAW[2], STRAW[3], STRAW[2], STRAW[3], STRAW[2], STRAW[1], STRAW[1], STRAW[0], STRAW[0])])
    part = lattice(rows, "wood", True, 40, tone).outward()
    part.shade(lambda p, n: 1 + 0.25 * fnoise(p * np.array((2.5, 0.5, 2.5)), 2.0, 2, 3))
    bands = [sweep(np.stack([np.cos(np.linspace(0, TAU, 17)) * 1.01, np.full(17, y), np.sin(np.linspace(0, TAU, 17)) * 1.01], -1), 0.025, 3, "cloth", caps=(False, False)).paint("#ef6a5a") for y in (-0.3, 0.3)]
    return merge(part, *bands).object("haybale")


@asset(440)
def churn():
    """A milk churn, 1.7 high."""
    part = turned_shape([(0.42, 0), (0.46, 0.06), (0.46, 0.95), (0.40, 1.12), (0.24, 1.28), (0.24, 1.42), (0.31, 1.46), (0.31, 1.52), (0.10, 1.60), (0.0, 1.62)], 12, "metal", ("#8a86a0", "#b8b4cc", "#e4e2f2", "#f4f4ff", "#c4c0d8", "#c4c0d8", "#ffffff", "#e4e2f2", "#c4c0d8", "#c4c0d8"), 45)
    hoops_ = [sweep(np.stack([np.cos(np.linspace(0, TAU, 13)) * 0.475, np.sin(np.linspace(0, TAU, 13)) * 0.475, np.full(13, z)], -1), 0.025, 3, "metal", caps=(False, False)).paint("#ffffff") for z in (0.25, 0.9)]
    ears = [sweep(curve([(s * 0.30, 0, 1.30), (s * 0.56, 0, 1.28), (s * 0.52, 0, 1.05), (s * 0.43, 0, 1.0)], 6), 0.035, 4, "metal").paint("#c4c0d8") for s in (-1, 1)]
    return occlude(merge(part, *hoops_, *ears), 0.5, 0.4, 16, ground=0.0).object("churn")


@asset(700, zoom=1.2)
def sunflower():
    """Three times as tall as a mosquito dares to fly."""
    parts = []
    line = curve([(0, 0, -0.2), (0.12, 0, 1.4), (-0.05, 0, 2.7), (0.05, -0.15, 3.6)], 9)
    parts.append(sweep(line, np.linspace(0.10, 0.06, 9), 5, "skin", caps=(False, False)).paint(lambda p, n: ramp(p[:, 2], (0, "#4f8a4a"), (3.5, "#a8cf6a"))))
    for z, a, size in ((0.9, 0.4, 0.85), (1.5, 2.7, 0.8), (2.1, 4.4, 0.7), (2.6, 1.4, 0.6)):
        d, e = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
        c = np.array((np.interp(z, line[:, 2], line[:, 0]), 0, z))
        ring = [c, c + (d * 0.45 + e * 0.32 + (0, 0, 0.12)) * size, c + (d - np.array((0, 0, 0.18))) * size, c + (d * 0.45 - e * 0.32 + (0, 0, 0.12)) * size]
        parts.append(Part(np.array(ring), [(0, 1, 2), (0, 2, 3)], "petal").facing((0, 0, 1)).paint("#7fb85c"))
    head = [dial([(0.40, 0.05), (0.40, -0.10), (0.22, -0.15), (0.0, -0.13)], 10, "skin", ("#5a3a24", "#8a5a30", "#6a4228", "#c08a3a"), 60)]
    for ring_, (count, long, y) in enumerate(((13, 0.52, -0.02), (13, 0.44, -0.07))):
        for k in range(count):
            a = (k + ring_ * 0.5) / count * TAU
            d, e = np.array((math.cos(a), 0, math.sin(a))), np.array((-math.sin(a), 0, math.cos(a)))
            c = d * 0.36 + (0, y, 0)
            q = [c - e * 0.07, c + d * long * 0.55 - e * 0.10 + (0, -0.05, 0), c + d * long + (0, 0.02, 0), c + d * long * 0.55 + e * 0.10 + (0, -0.05, 0), c + e * 0.07]
            head.append(Part(np.array(q), [(0, 1, 2), (0, 2, 3), (0, 3, 4)], "petal").facing((0, -1, 0)).paint("#ffc93a" if ring_ else "#ffb02a"))
    parts.append(merge(head).moved((0.05, -0.25, 3.62), (-0.18, 0, 0.1)))
    return merge(parts).object("sunflower")


@asset(700, zoom=1.2, ground=False)
def bunting():
    """A rope with little flags, 24 long, for the ropes between the isles (radius about 0.8 below the rope)."""
    xs = np.linspace(-12, 12, 25)
    line = np.stack([xs, 0 * xs, 0.35 + 0.05 * np.sin(xs * 1.3)], -1)
    parts = [rope(line, 0.13, 5, "#e8cb9c", 0.5)]
    tones = ("#ff6a6a", "#fff2dc", "#ffc84a", "#5ad0c0", "#b98cff")
    for i, x in enumerate(np.linspace(-11.4, 11.4, 20)):
        z = 0.30
        sway = 0.10 * math.sin(i * 1.7)
        flag_ = np.array([(x - 0.42, 0, z), (x + 0.42, 0, z), (x + 0.26, sway, z - 0.62), (x + 0.02, sway * 1.4, z - 1.10), (x - 0.24, sway, z - 0.60)])
        part = Part(flag_, [(0, 1, 2), (0, 2, 4), (4, 2, 3)], "cloth").facing((0, -1, 0))
        parts.append(part.paint(lambda p, n, c=lin(tones[i % 5]): c * (1.05 - 0.25 * step(0.3, -0.8, p[:, 2]))[:, None]))
    return merge(parts).object("bunting")


# ========================================================================= what the storm is made of


@asset(620, zoom=1.2, ground=False)
def hailstone():
    """A lump of ice in a ball of radius 1, grown in layers, with a trace of a smile where it froze."""
    clay = Clay((-1.15, -1.15, -1.15), (1.15, 1.15, 1.15), 0.045)
    clay.add(ball((0, 0, 0), (0.86, 0.80, 0.84)), 0.05)
    rng = np.random.default_rng(12)
    for i in range(22):
        h = 1 - 2 * (i + 0.5) / 22
        a = i * 2.39996
        d = np.array((math.sqrt(1 - h * h) * math.cos(a), math.sqrt(1 - h * h) * math.sin(a), h))
        r = rng.uniform(0.20, 0.34)
        clay.add(ball(d * (0.96 - r * 0.9), r), 0.10)
    body = clay.body(2)
    ridge = body.ridges(20)

    def ice(p, n):
        far = np.linalg.norm(p, axis=1)
        ring = 0.5 + 0.5 * np.sin(p[:, 0] * 9 + 3 * fnoise(p, 1.6, 2, 5))
        c = blend(lin("#4f86c8"), lin("#a8dcff"), step(-0.5, 0.7, ridge) * 0.8 + 0.25 * ring)
        return blend(c, lin("#f4fcff"), step(0.86, 1.0, far) * 0.8)

    return body.paint(ice).reduce(600, "crystal").object("hailstone")


@asset(780, ground=False)
def icicle():
    """A bunch of icicles that has broken off: its top is z = 0 (radius 1), its tip is 12 below."""
    rng = np.random.default_rng(4)
    parts = []
    for x, y, r, long in ((0, 0, 0.62, 12.0), (0.52, -0.18, 0.40, 8.2), (-0.50, -0.10, 0.44, 9.4), (0.10, 0.50, 0.42, 7.0), (-0.24, -0.52, 0.34, 6.2), (0.36, 0.42, 0.30, 5.0)):
        rows = 9
        zs = -long * np.linspace(0, 1, rows) ** 1.15
        radii = r * (1 - np.linspace(0, 1, rows)) ** 0.75 * (1 + 0.10 * np.sin(np.arange(rows) * 2.6 + x * 9))
        line = np.stack([x + 0.05 * np.sin(zs * 0.6 + x * 7), y + 0.05 * np.cos(zs * 0.5 + y * 5), zs], -1)
        parts.append(sweep(line, np.maximum(radii, 0.02), 7, "crystal", caps=(True, False)).paint(lambda p, n: ramp(-p[:, 2], (0, "#f4fcff"), (1.0, "#8fd0ff"), (5.0, "#4f8ae0"), (12.0, "#d8f4ff"))))
    top = _dome_ice(rng)
    return merge(*parts, top).object("icicle")


def _dome_ice(rng):
    """The frozen lump from which icicles hang."""
    a = np.arange(9) / 9 * TAU
    rows = [np.stack([np.cos(a) * r * (1 + 0.10 * np.sin(a * 3 + k)), np.sin(a) * r * (1 + 0.10 * np.cos(a * 2 + k)), np.full(9, z)], -1) for k, (r, z) in enumerate(((0.55, -0.75), (0.92, -0.35), (0.98, 0.10), (0.66, 0.48), (0.0, 0.60)))]
    return lattice(np.stack(rows), "crystal", True, 50).outward((0, 0, -0.1)).paint(lambda p, n: ramp(p[:, 2], (-0.7, "#6fb0f0"), (0.2, "#cfeeff"), (0.6, "#ffffff")))


@asset(1800)
def kettledrum():
    """The drummers of the storm play on these: radius 1.5, the skin is 2.3 above the ground."""
    copper = ("#7a3a24", "#a8522e", "#d8783a", "#f09a4c", "#ffb866", "#e88a44")
    bowl = turned_shape([(0.10, 0.62), (0.52, 0.70), (0.98, 0.98), (1.30, 1.42), (1.44, 1.90), (1.44, 2.16)], 22, "gold", copper, 60)
    bowl.shade(lambda p, n: 1 + 0.10 * fnoise(p, 5.0, 2, 3))
    skin_ = turned_shape([(1.50, 2.17), (1.45, 2.27), (0.95, 2.29), (0.0, 2.30)], 22, "cloth", ("#cbb9a0", "#fff4e0", "#fffaf0", "#ffe9c8"), 40)
    parts = [bowl, skin_]
    for z, r, tone in ((2.17, 1.50, "#ffd36b"), (1.92, 1.47, "#e0a040")):
        ring = np.linspace(0, TAU, 23)
        parts.append(sweep(np.stack([np.cos(ring) * r, np.sin(ring) * r, np.full(23, z)], -1), 0.075, 6, "gold", caps=(False, False)).paint(tone))
    for i in range(8):
        a = i / 8 * TAU + 0.2
        c, s = math.cos(a), math.sin(a)
        parts.append(sweep([(c * 1.55, s * 1.55, 2.25), (c * 1.55, s * 1.55, 1.55), (c * 1.44, s * 1.44, 1.42)], 0.05, 5, "metal").paint("#e8e2f4"))
        parts.append(sweep([(c * 1.55 - s * 0.16, s * 1.55 + c * 0.16, 2.30), (c * 1.55 + s * 0.16, s * 1.55 - c * 0.16, 2.30)], 0.045, 5, "gold").paint("#ffe08a"))
    for i in range(3):
        a = i / 3 * TAU + 0.5
        d = np.array((math.cos(a), math.sin(a), 0))
        leg = curve([d * 1.28 + (0, 0, 1.35), d * 1.55 + (0, 0, 0.75), d * 1.20 + (0, 0, 0.30), d * 1.42 + (0, 0, 0.06)], 8)
        parts.append(sweep(leg, np.linspace(0.09, 0.075, 8), 6, "gold").paint("#c98a38"))
        parts.append(orb(d * 1.44 + (0, 0, 0.09), 0.13, "gold", "#ffd36b", 7, 5))
    ring = np.linspace(0, TAU, 17)
    parts.append(sweep(np.stack([np.cos(ring) * 1.24, np.sin(ring) * 1.24, np.full(17, 0.42)], -1), 0.05, 5, "gold", caps=(False, False)).paint("#c98a38"))
    return occlude(merge(parts), 0.65, 0.9, 20, ground=0.0).object("kettledrum")


@asset(90)
def drumstick():
    """1.3 long along -Z from the hand; at its end a ball of felt."""
    stick = sweep([(0, 0, 0.12), (0, 0, -1.15)], [0.055, 0.035], 5, "wood").paint("#e8c08a")
    return merge(stick, orb((0, 0, -1.22), 0.17, "cloth", "#ff6a5a", 7, 5)).object("drumstick")


_count = lib.triangles
lib.triangles = lambda obj: _count(obj) if obj.type == "MESH" else 0  # the empties have none

if __name__ == "__main__":
    run("isles", ASSETS, 5, dict(zoom=1.2))

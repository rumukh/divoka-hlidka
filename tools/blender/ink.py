"""Writing things at the scale of a bat, for the river of ink -> public/models/ink.glb

    blender.exe --background --factory-startup --python tools/blender/ink.py
    ... --python tools/blender/ink.py -- --only quill_goose,wax_a --draft     small previews of some assets

The kit lives in cave.py. 1 unit is about 4 mm of a real desk: a pencil is a tree, an inkwell a house. Things that
stand in the river have z = 0 at the surface of the ink and go on a little below it. The letters are not cut out of
a typeface: every one is drawn with a few strokes of a thick brush.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import np  # noqa: E402

ASSETS = {}


def asset(budget, **preview):
    return cave.asset(budget, ASSETS, **preview)


INK, INK_DEEP, INK_LIGHT = "#1c2a86", "#10143c", "#3f5cff"
BRASS = ("#8a5a26", "#c98f3a", "#f0c264", "#ffe6a8")
STEEL = ("#5f6884", "#9aa4c0", "#d2d9ec")
CREAM, WHITE = "#f0dfb8", "#fff8e8"
PANE = ("#ff9e3c", "#fff0b4")


def ring(radius, count, z=0.0, axis="z", at=(0, 0, 0)):
    a = np.linspace(0, TAU, count + 1)
    c, s, o = np.cos(a) * radius, np.sin(a) * radius, np.full(count + 1, float(z))
    p = {"z": (c, s, o), "y": (c, o, s), "x": (o, c, s)}[axis]
    return np.stack(p, -1) + np.asarray(at, float)


def hoop(radius, thick, count, z=0.0, axis="z", at=(0, 0, 0), sides=6, mat="gold", tone=BRASS[1]):
    return sweep(ring(radius, count, z, axis, at), thick, sides, mat, caps=(False, False)).paint(tone)


def golden(profile, sides=16, at=(0, 0), angle=45, mat="gold", tones=BRASS):
    """Turned brass: lighter where it is wide."""
    wide = max(r for r, _ in profile)
    return turned_shape(profile, sides, mat, [tones[1] if r < wide * 0.8 else tones[2] for r, _ in profile], angle, at)


def wetted(part, high=2.4, only=None):
    """What stands in the ink is stained by it, with a ragged upper edge."""
    dark, light = lin(INK_DEEP), lin(INK)

    def stain(p, n):
        edge = high + 0.7 * fnoise(p * (1, 1, 0.2), 0.9, 2, 4)
        k = step(edge + 0.5, edge - 0.5, p[:, 2])
        return np.stack([k, p[:, 2]], -1)

    pick = slice(None) if only is None else part.m == MATS.index(only)
    p, n = part.p[pick].reshape(-1, 3), part.n[pick].reshape(-1, 3)
    k = stain(p, n)
    old = part.c[pick].reshape(-1, 3)
    part.c[pick] = blend(old, blend(dark, light, step(0.0, high, k[:, 1])), k[:, 0] * 0.92).reshape(-1, 3, 3)
    return part


# ========================================================================================== quills


def quill(tall, wide, colors, bars=None, bend=1.0, seed=1, rows=30, start=0.24, narrow=0.62, tufts=5):
    """A feather with its cut tip in the ink. `colors`: shaft, dark, light; `bars`: colour and number of cross bars."""
    rng = np.random.default_rng(seed)
    line = curve([(0, 0, -1.8), (0, 0, tall * 0.2), (-0.12 * bend, 0.1, tall * 0.5), (0.5 * bend, 0.5, tall * 0.8), (1.9 * bend, 1.3, tall)], 26)
    t = np.linspace(0, 1, 26)
    radius = np.interp(t, (0, 0.045, 0.10, 0.28, 0.6, 1.0), (0.05, 0.20, 0.36, 0.33, 0.20, 0.03))
    shaft, dark, light = (lin(c) for c in colors)
    body = sweep(line, radius, 7, "skin", caps=(False, False))
    body.paint(lambda p, n: blend(shaft * 0.82, shaft * 1.12, 0.5 + 0.5 * n[:, 0]))
    parts = [wetted(body, 2.3)]
    v = np.linspace(start, 0.995, rows)
    root = np.stack([np.interp(v, t, line[:, k]) for k in range(3)], -1)
    along = np.gradient(root, axis=0)
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    q = (v - start) / (1 - start)
    for side in (-1, 1):
        full = wide * (narrow if side < 0 else 1.0) * np.sin(np.pi * np.clip(0.07 + 0.86 * q, 0, 1)) ** 0.62
        # Here and there the barbs have come apart.
        torn = np.ones(rows)
        for at in rng.choice(np.arange(4, rows - 3), 3, replace=False):
            torn[at] = 0.62
            torn[at + 1] = 0.9
        columns = np.array((0.0, 0.16, 0.42, 0.72, 1.0))
        reach = (full * torn)[:, None] * columns[None]
        # Barbs grow upwards and outwards, and the vane is a little hollow.
        p = root[:, None] + np.stack([side * reach, 0.16 * reach**1.5 + 0.02, 0.55 * reach], -1)
        k = columns[None] * 0.55 + 0.35 * (0.5 + 0.5 * np.sin(np.arange(rows) * 2.1))[:, None] * columns[None]
        tone = blend(dark, light, np.clip(k + 0.12, 0, 1))
        if bars:
            stripe = 0.5 + 0.5 * np.cos(q * TAU * bars[1])[:, None] * np.ones((1, 5))
            tone = blend(tone, lin(bars[0]), step(0.55, 0.8, stripe) * (0.95 - 0.25 * columns[None]))
        sheet = lattice(p, "petal", False, 180, tone)
        parts.append(sheet)
    # Down at the lower end of the vane.
    for i in range(tufts):
        z = start + 0.004 + 0.02 * i
        at = np.array([np.interp(z, t, line[:, k]) for k in range(3)])
        side = -1 if i % 2 else 1
        tip = at + (side * rng.uniform(1.0, 1.7), rng.uniform(-0.6, 0.4), rng.uniform(-0.9, 0.2))
        middle = (at + tip) / 2 + (0, 0, 0.55)
        parts.append(sweep(curve([at, middle, tip], 5), (0.12, 0.34, 0.44, 0.30, 0.03), 4, "petal", squash=0.3).paint(blend(light, lin(WHITE), 0.4)))
    return merge(parts)


@asset(1000, zoom=0.95)
def quill_goose():
    """White, broad, a little proud. 26 high."""
    return quill(26, 2.35, ("#f0e2bc", "#c9cbe0", "#fffaf0"), seed=3).object("quill_goose")


@asset(1000, zoom=0.95)
def quill_raven():
    """Black with a blue shine."""
    return quill(24, 2.1, ("#8d8aa4", "#2a2742", "#5b5f96"), bend=-0.9, seed=8, narrow=0.7).object("quill_raven")


@asset(1250, zoom=0.95)
def quill_owl():
    """Brown bars on cream, and a soft edge."""
    return quill(23, 2.6, ("#d8b98a", "#c89c66", "#f4dcae"), ("#6a4226", 7), 0.7, 5, 40, narrow=0.8, tufts=7).object("quill_owl")


@asset(1400, zoom=0.95)
def quill_pheasant():
    """Long and narrow, copper with black chevrons."""
    return quill(34, 1.75, ("#c89a5a", "#a8582c", "#e8a45c"), ("#2c1c1c", 13), 1.5, 9, 54, start=0.2, narrow=0.85).object("quill_pheasant")


# ===================================================================================== steel pens


@asset(1320, zoom=1.0, ground=False)
def nib():
    """A steel pen in its holder. The tip is the origin, it lies along X and shows its face to the front (-Y)."""
    x = np.array((0.0, -0.35, -1.2, -2.6, -4.2, -6.0, -7.8, -9.4, -10.8, -12.4, -14.4, -16.4))
    half = np.array((0.05, 0.16, 0.36, 0.66, 1.02, 1.45, 1.9, 2.2, 2.28, 1.9, 1.72, 1.7))
    a = np.linspace(-1, 1, 11)
    steel = blend(lin(STEEL[1]), lin(STEEL[2]), step(-9, -3, x))
    # Tempered: gold and blue towards the tip, where it has been in the fire and in the ink.
    steel = blend(steel, lin("#d8a24a"), step(-7.0, -4.4, x) * step(-2.2, -4.0, x) * 0.75)
    steel = blend(steel, lin("#4a5cc8"), step(-3.4, -1.8, x) * 0.85)
    rows, back = [], []
    for u, h in zip(x, half):
        turn = a * 1.18
        rows.append(np.stack([np.full(11, u), -np.cos(turn) * h * 0.52, np.sin(turn) / math.sin(1.18) * h], -1))
        back.append(rows[-1] + (0, 0.16, 0))
    face = lattice(np.stack(rows), "metal", False, 180, np.repeat(steel[:, None], 11, 1)).facing((0, -1, 0))
    face.shade(lambda p, n: 0.82 + 0.3 * np.clip(n[:, 2], -1, 1))
    parts = [face, lattice(np.stack(back), "metal", False, 180, np.repeat(steel[:, None] * 0.6, 11, 1)).facing((0, 1, 0))]
    # The slit and the breather hole.
    parts.append(sweep([(-0.3, -0.13, 0), (-2.6, -0.40, 0), (-6.6, -0.83, 0)], (0.02, 0.05, 0.07), 4, "metal", caps=(False, False)).paint("#141838"))
    hole = dial([(0.62, -1.13), (0.5, -1.2), (0.0, -1.16)], 14, "metal", ("#f0f4ff", "#0c1030", "#0c1030"), 40)
    parts.append(hole.moved((-7.6, 0.02, 0)))
    for s in (-1, 1):
        parts.append(sweep([(-8.6, -0.72, s * 1.25), (-10.6, -0.78, s * 1.32)], (0.05, 0.09), 4, "metal", caps=(False, False)).paint("#141838"))
    # The holder: a brass collar and painted wood.
    for u0, u1, r0, r1, mat, tones in ((-15.2, -18.6, 1.78, 1.95, "gold", (BRASS[1], BRASS[2])), (-18.4, -46.0, 1.75, 2.35, "wood", ("#a83440", "#7c2030"))):
        tube_ = sweep([(u0, 0, 0), (u0 - 0.3, 0, 0), ((u0 + u1) / 2, 0, 0), (u1, 0, 0)], (r0 * 0.9, r0, (r0 + r1) / 2, r1), 14, mat, caps=(True, True))
        c0, c1 = lin(tones[0]), lin(tones[1])
        tube_.paint(lambda p, n, c0=c0, c1=c1: blend(c1, c0, 0.55 + 0.5 * n[:, 2]))
        parts.append(tube_)
    for u in (-15.4, -18.3, -20.2):
        parts.append(hoop(1.98 if u > -20 else 1.86, 0.16, 16, u, "x", tone=BRASS[3]))
    return merge(parts).object("nib")


# ======================================================================================= compasses


def upper_arm(tones=STEEL):
    """From the hinge (z = 0) down to the knee (z = -16): a flat bar with a groove."""
    z = np.array((0.4, -0.6, -2.5, -8.0, -14.2, -15.8))
    w = np.array((0.55, 0.78, 0.74, 0.62, 0.66, 0.5))
    section = np.array([(1, -0.45), (1, 0.45), (0.8, 0.6), (0.28, 0.6), (0.2, 0.42), (-0.2, 0.42), (-0.28, 0.6), (-0.8, 0.6), (-1, 0.45), (-1, -0.45), (-0.8, -0.6), (0.8, -0.6)])
    rows = np.stack([np.stack([section[:, 0] * r, -section[:, 1] * r * 1.1, np.full(12, h)], -1) for h, r in zip(z, w)])
    bar = lattice(rows, "metal", True, 40, np.repeat(blend(lin(tones[1]), lin(tones[2]), step(-16, 0, z))[:, None], 12, 1)).outward()
    parts = [bar, fan(rows[-1], "metal").facing((0, 0, -1)).paint(tones[0])]
    # The knee: a screw that one can turn.
    parts.append(dial([(1.05, 0.55), (1.12, -0.6), (0.95, -0.85), (0.5, -0.9), (0.42, -1.05), (0.0, -1.05)], 18, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[2], BRASS[3], BRASS[3]), 40).moved((0, 0, -16.0)))
    for i in range(18):
        a = i / 18 * TAU
        parts.append(sweep([(math.cos(a) * 1.1, 0.45, -16 + math.sin(a) * 1.1), (math.cos(a) * 1.1, -0.55, -16 + math.sin(a) * 1.1)], 0.09, 3, "gold", caps=(False, False)).paint(BRASS[2]))
    return parts


@asset(1100, zoom=1.2, ground=False)
def compass_point():
    """The leg with the steel point. Origin at the hinge, the tip at z = -36."""
    parts = upper_arm()
    parts.append(sweep([(0, 0, -16.6), (0, 0, -17.4), (0, 0, -24), (0, 0, -29.6), (0, 0, -30)], (0.5, 0.62, 0.56, 0.5, 0.3), 10, "metal", angle=50).paint(lambda p, n: blend(lin(STEEL[0]), lin(STEEL[2]), 0.55 + 0.5 * n[:, 0])))
    for z in (-18.2, -29.3):
        parts.append(hoop(0.66, 0.16, 12, z, tone=BRASS[2]))
    parts.append(sweep([(0, 0, -29.8), (0, 0, -32), (0, 0, -36)], (0.34, 0.3, 0.02), 8, "metal", caps=(False, False)).paint(STEEL[2]))
    return merge(parts).object("compass_point")


@asset(1200, zoom=1.2, ground=False)
def compass_pencil():
    """The leg with the pencil. Origin at the hinge, the lead at z = -36."""
    parts = upper_arm()
    parts.append(sweep([(0, 0, -16.6), (0, 0, -17.4), (0, 0, -20.4)], (0.5, 0.6, 0.55), 10, "metal", angle=50).paint(STEEL[1]))
    parts.append(box((1.9, 1.7, 2.6), "gold", 0.25, (0, 0, -21.2)).paint(lambda p, n: blend(lin(BRASS[0]), lin(BRASS[2]), 0.5 + 0.4 * n[:, 2] - 0.4 * n[:, 1])))
    parts.append(golden([(0.0, 1.5), (0.4, 1.4), (0.42, 0.9), (0.25, 0.8), (0.25, 0.0)], 10).moved((1.0, 0, -21.2), (0, np.pi / 2, 0)))
    n = 24
    a = np.arange(n) / n * TAU
    flat = np.cos(np.pi / 6) / np.cos((a + np.pi / 6) % (np.pi / 3) - np.pi / 6)
    r = 0.98
    cone_ = lambda z: (z + 35.4) / 5.0 * r  # noqa: E731
    cut = -35.4 + flat * 5.0
    red = lin("#d8483c")
    rows, tone = [], []
    for z in (-17.4, -20, -29):
        rows.append(np.stack([np.cos(a) * r * flat, np.sin(a) * r * flat, np.full(n, float(z))], -1))
        tone.append(np.tile(red * (1.1 if z > -21 else 0.9), (n, 1)))
    rows.append(np.stack([np.cos(a) * r * flat, np.sin(a) * r * flat, cut], -1))
    tone.append(np.tile(red * 0.85, (n, 1)))
    rows.append(rows[-1] * 1.0)
    tone.append(np.tile(lin("#f0c88e"), (n, 1)))
    for z, c in ((-34.0, "#dcae74"), (-34.0, "#4c4a66"), (-36.0, "#2c2a48")):
        w = max(0.03, cone_(max(z, -35.35)))
        rows.append(np.stack([np.cos(a) * w, np.sin(a) * w, np.full(n, float(z))], -1))
        tone.append(np.tile(lin(c), (n, 1)))
    parts.append(lattice(np.stack(rows), "skin", True, 35, np.stack(tone)).outward((0, 0, -26)))
    return merge(parts).object("compass_pencil")


@asset(1500, zoom=1.1, ground=False)
def compass_head():
    """The hinge with its handle, and a skirt of paper lace: they are dancers after all. Origin at the hinge."""
    parts = [dial([(1.7, 0.9), (1.85, 0.7), (1.85, -0.8), (1.6, -1.05), (0.9, -1.05), (0.8, -1.3), (0.0, -1.35)], 24, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[3], BRASS[1], BRASS[2], BRASS[3]), 40)]
    parts.append(dial([(1.6, 0.95), (0.0, 1.05)], 24, "gold", (BRASS[1], BRASS[1])).moved(rotation=(0, 0, np.pi)).moved((0, 1.9, 0)))
    parts.append(golden([(0.9, 1.5), (1.05, 1.8), (0.7, 2.2), (0.55, 2.8), (0.72, 3.0), (0.72, 5.6), (0.5, 6.0), (0.0, 6.1)], 14))
    for i in range(14):
        a = i / 14 * TAU
        parts.append(sweep([(math.cos(a) * 0.74, math.sin(a) * 0.74, 3.1), (math.cos(a) * 0.74, math.sin(a) * 0.74, 5.5)], 0.07, 3, "gold", caps=(False, False)).paint(BRASS[3]))
    n = 72
    a = np.arange(n) / n * TAU
    pleat = np.where(np.arange(n) % 2, 1.0, -1.0)
    rows, tone = [], []
    for k, (r, z) in enumerate(((1.5, -2.2), (3.0, -2.35), (4.6, -2.9), (5.6, -3.7))):
        lace = 1 + (0.05 * np.cos(a * 18) if k == 3 else 0)
        rows.append(np.stack([np.cos(a) * r * lace, np.sin(a) * r * lace, z + pleat * 0.13 * (k + 0.4)], -1))
        # A row of holes in the lace, and a rosy edge.
        c = blend(lin("#ffe9f0"), lin("#ff9cc0"), np.full(n, (0.1, 0.0, 0.25, 0.75)[k]))
        tone.append(c * np.where(np.arange(n) % 2, 1.0, 0.84)[:, None])
    parts.append(lattice(np.stack(rows), "petal", True, 180, np.stack(tone)))
    parts.append(hoop(1.5, 0.2, 20, -2.1, mat="cloth", tone="#ff7aa8"))
    return merge(parts).object("compass_head")


# ===================================================================================== sealing wax


def berg(seed, lumps, tall, tris, cell, seal=None, wick=False):
    """An iceberg of sealing wax: melted, with drops that have run down and frozen."""
    rng = np.random.default_rng(seed)
    wide = max(r + math.hypot(x, y) for x, y, _, r in lumps) + 1.6
    clay = Clay((-wide - 1, -wide - 1, -2.6), (wide + 1, wide + 1, tall + 1.5), cell)
    for x, y, z, r in lumps:
        clay.add(cone((x, y, -2.2), (x * 0.8, y * 0.8, z), r * 1.12, r * 0.74), 0.9)
    for i in range(int(9 + wide)):
        a = i / int(9 + wide) * TAU + rng.uniform(-0.2, 0.2)
        x, y, z, r = lumps[i % len(lumps)]
        d = r * 0.86
        top, low = z * rng.uniform(0.7, 0.96), z * rng.uniform(0.12, 0.5)
        at = lambda q, w: (x * 0.9 + math.cos(a) * d * w, y * 0.9 + math.sin(a) * d * w, q)  # noqa: E731
        clay.add(path([at(top, 0.75), at((top + low) / 2, 1.0), at(low, 1.12)], (0.24, 0.30, 0.46)), 0.35)
    clay.add(ball((0, 0, -0.7), (wide * 0.94, wide * 0.94, 1.05)), 0.8)
    if seal:
        x, y, z, r = seal
        clay.cut(cone((x, y - 0.65, z), (x, y - 3, z), r, r), 0.12)
        clay.add(cone((x - r * 0.45, y - 0.42, z), (x + r * 0.45, y - 0.42, z), r * 0.16, r * 0.16), 0.1)
        for s in (-1, 1):
            clay.add(path([(x, y - 0.5, z), (x + s * r * 0.4, y - 0.5, z + r * 0.4), (x + s * r * 0.72, y - 0.5, z + r * 0.05)], (r * 0.14, r * 0.12, r * 0.05)), 0.1)
    body = clay.keep(low=-2.2, k=0.1).body(2)
    body.push(0.06 * fnoise(body.v, 0.9, 2, seed))
    edge = body.ridges(18)
    deep, mid, high = lin("#7c1024"), lin("#d42a3c"), lin("#ff7a68")
    body.paint(lambda p, n: blend(blend(deep, mid, step(-0.4, tall * 0.45, p[:, 2])), high, np.clip(0.34 * edge + 0.36 * n[:, 2] + 0.3 * step(tall * 0.5, tall, p[:, 2]), 0, 1)))
    parts = [wetted(body.reduce(tris, "cap"), 0.75)]
    if wick:
        x, y, z, _ = lumps[0]
        parts.append(sweep([(x * 0.8, y * 0.8, z + 0.5), (x * 0.8 + 0.1, y * 0.8, z + 1.6)], (0.10, 0.07), 5, "skin").paint("#4a3a30"))
        parts.append(turned_shape([(0.05, z + 1.5), (0.42, z + 2.1), (0.30, z + 2.8), (0.0, z + 3.9)], 9, "glow", ("#ff8a30", "#ffc050", "#ffe08a", "#fff6d0"), 180, (x * 0.8 + 0.1, y * 0.8)))
    return occlude(merge(parts), 0.35, 1.4, 14)


@asset(900)
def wax_a():
    """Stands in the sea, 11 high; radius of the body 2.3."""
    return berg(4, [(0.2, 0, 10.0, 2.0), (-1.3, 0.4, 6.4, 1.5), (1.4, -0.3, 4.4, 1.4)], 11, 860, 0.16, (0.2, -1.35, 5.4, 1.15)).object("wax_a")


@asset(900)
def wax_b():
    """The same with another face, and a burning wick on top."""
    return berg(11, [(0, 0.1, 9.4, 2.05), (1.3, 0.3, 7.0, 1.35), (-1.2, -0.5, 5.2, 1.5)], 10.4, 780, 0.16, None, True).object("wax_b")


@asset(1600)
def wax_c():
    """A large one for the distance: 30 wide, 26 high."""
    return berg(21, [(0, 0, 24, 5.5), (-8, 2, 15, 5.0), (8, 1, 18, 4.6), (3, -5, 9, 4.0), (-3, -4, 12, 3.6), (13, 2, 8, 3.2)], 25, 1500, 0.42, (0.4, -4.2, 14, 3.2)).object("wax_c")


# ========================================================================================= bottles


def label(w, h, z, y, turn=0.0, lines=3):
    """A paper label with some writing on it, facing -Y. `skin` keeps its colour when the glass is tinted."""
    sheet = np.array([[(-w, y, z - h), (w, y, z - h)], [(-w, y, z + h), (w, y, z + h)]])
    parts = [lattice(sheet, "skin", False).facing((0, -1, 0)).paint(CREAM)]
    frame = [(-w * 0.86, z - h * 0.8), (w * 0.86, z - h * 0.8), (w * 0.86, z + h * 0.8), (-w * 0.86, z + h * 0.8), (-w * 0.86, z - h * 0.8)]
    parts.append(sweep([(x, y - 0.02, q) for x, q in frame], 0.035, 3, "skin", caps=(False, False)).paint("#8a4a3a"))
    for i in range(lines):
        q = z + h * (0.42 - 0.42 * i)
        long = w * (0.62, 0.7, 0.4)[i % 3]
        wave = [(-long + 2 * long * k / 9, y - 0.02, q + (0.11 if k % 2 else -0.07) * h) for k in range(10)]
        parts.append(sweep(wave, 0.045 * h + 0.01, 3, "skin", caps=(False, False)).paint(INK))
    return merge(parts).moved(rotation=(0, 0, turn))


def glass(profile, sides, level, angle=180.0, turn=0.0, square=0.0):
    """Coloured glass in greys: the game tints it. Below `level` it is full of ink."""
    a = np.arange(sides) / sides * TAU + turn
    k = 1.0 if not square else (np.abs(np.cos(a)) ** square + np.abs(np.sin(a)) ** square) ** (-1 / square)
    rows, tone = [], []
    for r, z in profile:
        rows.append(np.stack([np.cos(a) * r * k, np.sin(a) * r * k, np.full(sides, float(z))], -1))
        full = 0.50 if z < level - 0.05 else 0.95
        tone.append(np.full((sides, 3), full * (0.8 + 0.2 * step(profile[0][1], level, z)) if z < level else full))
    return lattice(np.stack(rows), "crystal", True, angle, np.stack(tone))


def cork(r, z, h=0.9):
    return turned_shape([(r * 0.92, z - 0.3), (r, z), (r * 1.04, z + h * 0.8), (r * 0.94, z + h), (0.0, z + h + 0.03)], 12, "skin", ("#9a6a42", "#b8844f", "#d2a068", "#e0b47c", "#d8a870"), 50)


@asset(620)
def bottle_a():
    """Round and heavy, with a cork. 5.4 high, 4 wide."""
    parts = [glass([(1.5, 0), (1.85, 0.2), (2.0, 0.9), (1.95, 2.0), (1.55, 2.9), (0.95, 3.45), (0.85, 3.9), (1.15, 4.0), (1.18, 4.3), (0.9, 4.4)], 18, 2.3, 70)]
    parts += [cork(0.82, 4.3), label(1.05, 0.72, 1.55, -1.99), fan(ring(1.5, 18)[:-1], "crystal", flip=True).paint("#707070")]
    return merge(parts).object("bottle_a")


@asset(700)
def bottle_b():
    """Square with slanting shoulders, a brass cap. 5 high."""
    parts = [glass([(1.75, 0), (2.0, 0.25), (2.0, 2.5), (1.75, 2.85), (0.95, 3.4), (0.92, 3.7)], 24, 2.1, 40, np.pi / 24, 7)]
    parts.append(golden([(1.1, 3.55), (1.16, 3.7), (1.16, 4.6), (1.0, 4.85), (0.0, 4.95)], 20))
    for i in range(20):
        a = i / 20 * TAU
        parts.append(sweep([(math.cos(a) * 1.18, math.sin(a) * 1.18, 3.75), (math.cos(a) * 1.18, math.sin(a) * 1.18, 4.55)], 0.05, 3, "gold", caps=(False, False)).paint(BRASS[3]))
    parts.append(label(1.3, 0.85, 1.35, -2.03))
    return merge(parts).object("bottle_b")


@asset(560)
def bottle_c():
    """Eight sides and a domed top, like a little chapel. 5.6 high."""
    parts = [glass([(1.9, 0), (2.05, 0.2), (2.05, 1.9), (1.95, 2.3), (1.5, 3.1), (0.9, 3.7), (0.8, 4.2), (1.05, 4.3), (1.05, 4.55)], 8, 1.7, 30, np.pi / 8)]
    parts += [cork(0.78, 4.45), hoop(1.0, 0.12, 12, 4.15, tone="#c84a3c", mat="skin"), label(0.72, 0.6, 1.1, -1.95, lines=2)]
    return merge(parts).object("bottle_c")


@asset(620)
def bottle_d():
    """Tall, with a stopper of cut glass. 7.4 high."""
    parts = [glass([(1.3, 0), (1.55, 0.2), (1.6, 1.0), (1.5, 3.2), (1.15, 4.0), (0.62, 4.5), (0.55, 5.2), (0.85, 5.3), (0.85, 5.55)], 16, 3.0, 70)]
    parts.append(turned_shape([(0.5, 5.3), (0.55, 5.6), (0.95, 6.1), (0.95, 6.7), (0.5, 7.3), (0.0, 7.4)], 6, "crystal", ("#c0c0c0",) * 6, 20))
    parts.append(label(0.85, 0.95, 2.0, -1.6))
    return merge(parts).object("bottle_d")


# =================================================================================== rocker blotter


@asset(900)
def rocker():
    """A blotter on its rockers, seen from the end: half a drum of radius 4.4, 9 deep, with a fat knob. The middle of
    the drum is the origin: about it the thing turns when it rolls."""
    n = 19
    a = np.linspace(-np.pi, 0, n)
    arc = np.stack([np.cos(a) * 4.4, np.sin(a) * 4.4], -1)
    y = (-4.6, 4.6)
    paper = lattice(np.stack([np.stack([arc[:, 0], np.full(n, q), arc[:, 1]], -1) for q in y]), "cloth", False, 180).outward((0, 0, 0))
    spots = lambda p, n_: blend(lin("#f6b8b4"), lin("#fff0e4"), 0.5 + 0.5 * fnoise(p, 0.35, 2, 3))  # noqa: E731
    paper.paint(lambda p, n_: blend(spots(p, n_), lin("#3c58c8"), 0.85 * step(0.1, 0.45, fnoise(p * (0.6, 0.8, 0.6), 0.8, 2, 9)) * step(-1.0, -3.4, p[:, 2])))
    parts = [paper]
    for q, s in ((-4.62, -1), (4.62, 1)):
        side = np.concatenate([np.stack([arc[:, 0] * 0.965, np.full(n, q), arc[:, 1] * 0.965], -1)])
        parts.append(fan(side, "wood", (0, q, -1.4)).facing((0, s, 0)).paint(lambda p, n_: blend(lin("#7a4626"), lin("#b8743e"), 0.5 + 0.5 * np.sin(p[:, 0] * 1.4 + 2.2 * p[:, 2]))))
        parts.append(sweep(np.stack([arc[:, 0] * 0.97, np.full(n, q), arc[:, 1] * 0.97], -1), 0.17, 5, "gold", caps=(True, True)).paint(BRASS[1]))
    parts.append(box((9.5, 10.0, 0.95), "wood", 0.28, (0, 0, 0.4)).paint(lambda p, n_: blend(lin("#8a5230"), lin("#cc8a4c"), 0.45 + 0.5 * n_[:, 2] + 0.18 * np.sin(p[:, 1] * 2 + p[:, 0] * 0.6))))
    parts.append(golden([(2.0, 0.85), (2.05, 1.05), (1.5, 1.25)], 20))
    parts.append(turned_shape([(1.42, 1.0), (1.36, 1.5), (1.75, 2.0), (2.05, 2.7), (1.9, 3.4), (1.2, 3.95), (0.0, 4.1)], 18, "wood", ("#7a4626", "#8a5230", "#b8743e", "#d89a5c", "#e8b478", "#f0c48c", "#f0c48c"), 180))
    return occlude(merge(parts), 0.4, 1.5, 14).object("rocker")


# ============================================================================================ lamps


@asset(1300)
def desk_lamp():
    """A reading lamp of brass with a green shade, 14 high; it stands on quays like a street lamp. Light at (0, -1.2, 11)."""
    parts = [golden([(2.6, 0), (2.7, 0.25), (2.3, 0.6), (1.0, 0.9), (0.55, 1.3), (0.38, 1.8), (0.55, 2.4), (0.34, 3.0), (0.30, 9.4), (0.5, 9.7), (0.3, 10.1)], 20)]
    parts.append(sweep(curve([(0, 0, 9.8), (0, 0.25, 11.6), (0, -0.4, 12.9), (0, -1.2, 13.0)], 9), 0.24, 7, "gold").paint(BRASS[1]))
    n = 13
    a = np.linspace(0.12, np.pi - 0.12, n)
    for scale, tone, side in ((1.0, ("#0d6a48", "#2fae78", "#8fe8b8"), 1), (0.94, ("#ffe9a8", "#ffe9a8", "#ffe9a8"), -1)):
        rows = []
        for x in np.linspace(-4.0, 4.0, 7):
            w = scale * (1.0 if abs(x) < 3.9 else 0.94)
            rows.append(np.stack([np.full(n, x), -1.2 + np.cos(a) * 2.5 * w, 10.4 + np.sin(a) * 2.2 * w], -1))
        shade_ = lattice(np.stack(rows), "crystal" if side > 0 else "window", False, 180)
        shade_ = shade_.outward((0, -1.2, 10)) if side > 0 else shade_.outward((0, -1.2, 10)).flipped()
        c = [lin(q) for q in tone]
        shade_.paint(lambda p, n_, c=c: blend(blend(c[0], c[1], step(10.4, 12.0, p[:, 2])), c[2], 0.6 * step(0.7, 1.0, n_[:, 2])))
        parts.append(shade_)
    for x in (-4.0, 4.0):
        end = np.stack([np.full(n, x), -1.2 + np.cos(a) * 2.36, 10.4 + np.sin(a) * 2.08], -1)
        parts.append(fan(end, "gold", (x, -1.2, 10.9)).facing((x, 0, 0)).paint(BRASS[1]))
    parts.append(sweep([(-4.05, -3.68, 10.5), (4.05, -3.68, 10.5)], 0.14, 5, "gold").paint(BRASS[3]))
    parts.append(sweep([(-3.3, -1.2, 11.0), (3.3, -1.2, 11.0)], 0.42, 8, "glow").paint("#ffd890"))
    return merge(parts).object("desk_lamp")


@asset(2300, zoom=1.1)
def lighthouse():
    """A candle in a bottle, 40 high. The bottle is green, the wax of many nights has run down over it. Flame at z = 38."""
    parts = [glass([(5.6, -2), (6.4, -1), (6.6, 4), (6.5, 10), (5.6, 13), (3.4, 15.6), (2.5, 18), (2.4, 22), (3.0, 22.3), (3.0, 23.2), (2.4, 23.4)], 26, 6, 80)]
    parts.append(label(3.1, 2.7, 5.4, -6.5))
    clay = Clay((-6, -6, 9), (6, 6, 38), 0.22)
    clay.add(cone((0, 0, 21.5), (0, 0, 33.8), 2.15, 1.9), 0.3)
    clay.add(ball((0, 0, 23.4), (3.5, 3.5, 1.2)), 0.6)
    rng = np.random.default_rng(6)
    for i in range(15):
        t = i / 15 * TAU + rng.uniform(-0.15, 0.15)
        low = rng.uniform(11.4, 20.5)
        wide = float(np.interp(low, (9, 13, 15.6, 18, 22), (6.3, 5.6, 3.5, 2.6, 2.6)))
        points = [(math.cos(t) * 2.0, math.sin(t) * 2.0, 33.4 - rng.uniform(0, 6)), (math.cos(t) * 2.7, math.sin(t) * 2.7, 24.0), (math.cos(t) * 2.75, math.sin(t) * 2.75, 19.4)]
        if low < 18.5:
            points.append((math.cos(t) * (wide + 0.15), math.sin(t) * (wide + 0.15), low))
        clay.add(path(points, [0.42, 0.62, 0.5, 0.75][: len(points)]), 0.4)
    clay.cut(ball((0, 0, 34.6), (1.3, 1.3, 1.0)), 0.3)
    body = clay.body(2)
    body.paint(lambda p, n: blend(blend(lin("#c8a878"), lin("#ffeec8"), step(14, 30, p[:, 2])), lin("#ffc070"), 0.7 * step(29, 35, p[:, 2])))
    parts.append(body.reduce(1250, "cap"))
    parts.append(sweep([(0, 0, 33.4), (0.1, 0, 35.2)], (0.16, 0.12), 5, "skin").paint("#4a3426"))
    parts.append(turned_shape([(0.12, 34.9), (0.95, 36.1), (0.85, 37.3), (0.4, 38.9), (0.0, 40.4)], 12, "glow", ("#ff7a28", "#ffb03c", "#ffd070", "#ffeaa8", "#fffbe0"), 180))
    return merge(parts).object("lighthouse")


# ========================================================================================== letters

#: Strokes in a box from (-1, 0) to (1, 2.6): points and the width of the brush.
STROKES = {
    "A": [[(-0.95, 0.0), (-0.5, 1.1), (0.0, 2.05)], [(0.0, 2.05), (0.5, 1.1), (0.95, 0.0)], [(-0.55, 0.72), (0.58, 0.72)]],
    "B": [[(-0.7, 0.0), (-0.72, 1.0), (-0.7, 2.05)], [(-0.7, 2.05), (0.2, 2.0), (0.52, 1.6), (0.2, 1.14), (-0.6, 1.08)], [(-0.6, 1.08), (0.4, 1.02), (0.8, 0.55), (0.4, 0.06), (-0.7, 0.0)]],
    "C": [[(0.75, 1.68), (0.3, 2.04), (-0.35, 1.95), (-0.8, 1.35), (-0.78, 0.65), (-0.3, 0.08), (0.35, 0.02), (0.8, 0.4)]],
    "E": [[(-0.62, 0.0), (-0.66, 1.0), (-0.62, 2.05)], [(-0.62, 2.03), (0.7, 2.0)], [(-0.62, 1.05), (0.46, 1.05)], [(-0.62, 0.02), (0.76, 0.04)]],
    "K": [[(-0.65, 0.0), (-0.68, 1.0), (-0.65, 2.05)], [(0.68, 2.0), (0.1, 1.4), (-0.55, 0.9)], [(-0.2, 1.15), (0.3, 0.6), (0.82, 0.0)]],
    "O": [[(0.0, 2.05), (-0.65, 1.8), (-0.88, 1.03), (-0.6, 0.25), (0.0, 0.0), (0.62, 0.25), (0.88, 1.03), (0.62, 1.8), (0.0, 2.05)]],
    "R": [[(-0.65, 0.0), (-0.68, 1.0), (-0.65, 2.05)], [(-0.65, 2.05), (0.3, 2.02), (0.72, 1.52), (0.3, 1.0), (-0.55, 0.95)], [(0.0, 0.95), (0.4, 0.5), (0.85, 0.0)]],
    "S": [[(0.68, 1.75), (0.15, 2.06), (-0.45, 1.92), (-0.62, 1.48), (-0.2, 1.12), (0.35, 0.92), (0.66, 0.5), (0.38, 0.08), (-0.2, 0.0), (-0.72, 0.3)]],
    "U": [[(-0.72, 2.05), (-0.74, 1.0), (-0.55, 0.25), (0.0, 0.0), (0.56, 0.25), (0.74, 1.0), (0.72, 2.05)]],
    "Z": [[(-0.72, 2.0), (0.0, 2.03), (0.74, 2.0)], [(0.74, 2.0), (0.02, 1.0), (-0.78, 0.04)], [(-0.78, 0.04), (0.0, 0.0), (0.82, 0.05)]],
}
CARON = [[(-0.42, 2.92), (0.0, 2.5), (0.42, 2.92)]]


def drawn(strokes, size, thick, deep, tris, cell, colors, eye=False):
    """A letter as a living thing: brush strokes that have melted together, light above and dark below."""
    lo = np.min([np.min(s, 0) for s in strokes], 0)
    hi = np.max([np.max(s, 0) for s in strokes], 0)
    middle = (lo + hi) / 2
    clay = Clay((-(hi[0] - lo[0]) / 2 * size - thick * 1.6, -deep * 1.7, -(hi[1] - lo[1]) / 2 * size - thick * 1.6), ((hi[0] - lo[0]) / 2 * size + thick * 1.6, deep * 1.7, (hi[1] - lo[1]) / 2 * size + thick * 1.6), cell)
    for s in strokes:
        q = np.array([((x - middle[0]) * size, 0, (z - middle[1]) * size) for x, z in s])
        if len(q) > 2:
            q = curve(q, len(q) * 3)
        n = len(q)
        # Thick in the middle of a stroke, thinner where the brush was lifted.
        w = thick * (0.80 + 0.26 * np.sin(np.linspace(0.25, np.pi - 0.1, n)))
        clay.add(path([tuple(p) for p in q], w), thick * 0.35)
    body = clay.body(2)
    body.v = body.v * (1, deep / thick, 1)
    edge = body.ridges(16)
    dark, light, glow_ = (lin(c) for c in colors)
    tall = (hi[1] - lo[1]) * size / 2
    body.paint(lambda p, n: blend(blend(dark, light, step(-tall, tall * 0.7, p[:, 2]) * 0.8 + 0.2 * n[:, 2]), glow_, np.clip(0.55 * edge + 0.25, 0, 1)))
    parts = [body.reduce(tris, "cap")]
    if eye:
        # Small and kind, near the front end of the uppermost stroke.
        for side in (-1, 1):
            at = np.array(((lo[0] - middle[0]) * size + thick * 0.75, side * deep * 0.93, (2.0 - middle[1]) * size + thick * 0.12))
            parts.append(orb(at, thick * 0.30, "eye", "#10143c", 14, 9))
            parts.append(orb(at + (thick * -0.10, side * thick * 0.21, thick * 0.12), thick * 0.09, "glow", "#fff8e8", 8, 5))
            nose = np.array(((lo[0] - middle[0]) * size, 0, (2.0 - middle[1]) * size))
            smile = np.array([(-0.86, 0.40, -0.12), (-0.66, 0.62, -0.38), (-0.34, 0.82, -0.44), (0.02, 0.95, -0.26)])
            smile = smile / np.linalg.norm(smile, axis=1, keepdims=True) * (thick * 0.87, side * deep * 0.87, thick * 0.87)
            parts.append(sweep(curve(nose + smile, 9), thick * 0.035, 4, "skin", caps=(False, False)).paint("#2a3cb0"))
    return merge(parts)


FISH = ("#3b52c8", "#bcd0ff", "#fff6dc")


def _letter(name, strokes):
    def make():
        return drawn(strokes, 1.72, 0.52, 0.46, 420, 0.085, FISH).object(name)

    make.__name__ = name
    make.__doc__ = "A letter, about 4 high, its middle at the origin, facing -Y."
    asset(440, zoom=1.0, ground=False)(make)


for _name, _base, _hook in (("a", "A", False), ("b", "B", False), ("cz", "C", True), ("e", "E", False), ("k", "K", False), ("o", "O", False), ("rz", "R", True), ("s", "S", False), ("u", "U", False), ("zz", "Z", True)):
    _letter(f"letter_{_name}", STROKES[_base] + (CARON if _hook else []))


@asset(2500, zoom=0.9, ground=False)
def letter_whale():
    """The largest letter in the sea, 30 high: a Ž with its hook as a fin on the back."""
    return drawn(STROKES["Z"] + [[(-0.46, 3.02), (-0.16, 2.6), (0.0, 2.46), (0.16, 2.6), (0.46, 3.02)]], 9.4, 2.7, 2.6, 1800, 0.42, ("#2a3cb0", "#9fbcff", "#fff4d8"), True).object("letter_whale")


# ==================================================================================== the library


def window(x, z, w, h, y, lit=True, arch=True):
    """A tall window with an arch, facing -Y: sill at z."""
    line = [(-w, 0.0), (w, 0.0)] + ([(math.cos(a) * w, h - w + math.sin(a) * w) for a in np.linspace(0, np.pi, 7)] if arch else [(w, h), (-w, h)])
    pane = np.array([(x + p, y + 0.25, z + q) for p, q in line])
    c0, c1 = (lin(PANE[0]), lin(PANE[1])) if lit else (lin("#1c2a5c"), lin("#3a4c8c"))
    parts = [fan(pane, "window", (x, y + 0.25, z + h * 0.5)).facing((0, -1, 0)).paint(lambda p, n_: blend(c0, c1, step(z + h, z, p[:, 2]) * (0.65 if lit else 0.4)))]
    closed = np.concatenate([pane, pane[:1]]) + (0, -0.35, 0)
    parts.append(sweep(closed, 0.46, 4, "stone", caps=(False, False)).paint("#d8ccd8"))
    parts.append(sweep([(x, y, z), (x, y, z + h - 0.3)], 0.17, 3, "wood", caps=(False, False)).paint("#6a4a34"))
    for q in np.linspace(0.25, 0.75, 3):
        parts.append(sweep([(x - w, y, z + h * q), (x + w, y, z + h * q)], 0.14, 3, "wood", caps=(False, False)).paint("#6a4a34"))
    parts.append(box((w * 2 + 1.8, 1.2, 0.6), "stone", 0, (x, y - 0.35, z - 0.3)).paint("#e4d8dc"))
    return merge(parts)


def bookish(x, z0, z1, w, y, tone, seed):
    """A pilaster that is the back of a book: round, with raised bands and gold on it."""
    n = 6
    a = np.linspace(-1, 1, n)
    c, gold = lin(tone), lin(BRASS[2])
    levels = [(z0, 1.0, c * 0.8), (z0 + 0.5, 1.0, c)]
    for q in (0.14, 0.40, 0.84):
        z = z0 + (z1 - z0) * q
        levels += [(z - 0.95, 1.0, c), (z - 0.94, 1.02, gold), (z - 0.6, 1.02, gold), (z - 0.4, 1.16, c * 1.2), (z + 0.4, 1.16, c * 1.2), (z + 0.6, 1.02, gold), (z + 0.94, 1.02, gold), (z + 0.95, 1.0, c)]
    levels += [(z1 - 0.5, 1.0, c * 1.05), (z1, 1.0, c * 0.85)]
    round_ = np.sqrt(np.clip(1 - a**2 * 0.92, 0, 1)) * w * 0.55
    rows = [np.stack([x + a * w * k, y - round_ * k, np.full(n, float(z))], -1) for z, k, _ in levels]
    parts = [lattice(np.stack(rows), "cloth", False, 180, np.stack([np.tile(tone_, (n, 1)) for _, _, tone_ in levels])).facing((0, -1, 0))]
    # A golden sign: a star, a moon, a circle.
    z = z0 + (z1 - z0) * 0.62
    kind = np.random.default_rng(seed).integers(3)
    if kind == 0:
        star = np.array([(x + math.cos(t) * r * w * 0.5, y - w * 0.68, z + math.sin(t) * r * w * 0.5) for t, r in ((np.pi / 2 + i * np.pi / 5, 1.0 if i % 2 == 0 else 0.42) for i in range(10))])
        parts.append(fan(star, "gold", (x, y - w * 0.70, z)).facing((0, -1, 0)).paint(BRASS[2]))
    else:
        parts.append(hoop(w * 0.42, w * (0.10 if kind == 1 else 0.17), 9, y - w * 0.60, "y", (x, 0, z), sides=4, tone=BRASS[2]))
    return merge(parts)


@asset(13800, zoom=1.0)
def library_back():
    """The back of the Night Library: 210 wide, 118 high. In the middle a gate, 24 wide and 32 high, with stairs in front."""
    stone_, light_, dark_ = "#a89cb4", "#cfc3cf", "#7c7296"
    parts = []

    def wall(x0, x1, z0, z1, y, deep=14.0, tone=stone_):
        parts.append(box((x1 - x0, deep, z1 - z0), "stone", 0, ((x0 + x1) / 2, y + deep / 2, (z0 + z1) / 2)).box_mapped().paint(lambda p, n: blend(lin(dark_), lin(tone), step(z0 - 6, z0 + 26, p[:, 2]))))

    def ledge(x0, x1, z, y, deep=2.2, tall=1.6):
        parts.append(box((x1 - x0, deep, tall), "stone", 0.3, ((x0 + x1) / 2, y - deep / 2 + 0.6, z)).paint(light_))

    # The wings.
    for s in (-1, 1):
        x0, x1 = sorted((s * 34, s * 105))
        wall(x0, x1, -4, 46, 4)
        ledge(x0 - 1, x1 + 1, 46.6, 4, 3.4, 2.2)
        ledge(x0, x1, 20.5, 4, 1.8, 1.2)
        for i in range(6):
            x = s * (41 + i * 11.4)
            parts.append(window(x, 4, 2.6, 13, 4, i not in (2, 5)))
            parts.append(window(x, 24, 2.6, 18, 4, i not in (0, 3)))
        for i in range(7):
            x = s * (35.3 + i * 11.4)
            parts.append(bookish(x, 0, 45, 1.9, 4, ("#8c2f3a", "#2f5a4c", "#30487c", "#8a5a30")[(i + (1 if s > 0 else 0)) % 4], i + 3 * s + 20))
        roof = np.array([[(x0 - 2, 2, 47.6), (x1 + 2, 2, 47.6)], [(x0 + 3, 12, 60), (x1 - 3, 12, 60)], [(x0 - 2, 22, 47.6), (x1 + 2, 22, 47.6)]])
        parts.append(lattice(roof, "roof", False, 20).outward((0, 12, 40)).paint(lambda p, n: blend(lin("#5a3a5c"), lin("#9a5a62"), step(47, 60, p[:, 2]))))
        for i in range(3):
            x = s * (50 + i * 20)
            parts.append(box((3.0, 3.0, 9), "stone", 0.2, (x, 12, 61)).paint(stone_))
            parts.append(box((3.8, 3.8, 0.9), "stone", 0.2, (x, 12, 65.6)).paint(light_))
    # The middle, with the gate.
    for s in (-1, 1):
        x0, x1 = sorted((s * 12.6, s * 35))
        wall(x0, x1, -4, 62, 0, 18, "#b4a8bc")
        parts.append(window(s * 24, 40, 4.2, 18, 0))
        parts.append(window(s * 24, 6, 3.4, 24, 0, s > 0))
        for i, x in enumerate((15.2, 32.6)):
            parts.append(bookish(s * x, 0, 61, 2.5, 0, ("#8c2f3a", "#30487c", "#2f5a4c", "#6a3a6c")[i + (2 if s > 0 else 0)], 40 + i + s))
    wall(-12.6, 12.6, 34, 62, 0, 18, "#b4a8bc")
    parts.append(window(0, 43, 4.2, 16, 0))
    arch = np.array([(math.cos(a) * 12.4, -0.6, 21 + math.sin(a) * 12.4) for a in np.linspace(0, np.pi, 17)])
    arch = np.concatenate([[(12.4, -0.6, -1)], arch, [(-12.4, -0.6, -1)]])
    parts.append(sweep(arch, 1.15, 7, "stone", caps=(False, False)).paint("#e4d8dc"))
    parts.append(sweep(arch * (0.93, 1, 0.965) + (0, -0.5, 0.2), 0.30, 5, "gold", caps=(False, False)).paint(BRASS[2]))
    for s in (-1, 1):
        corner = np.array([(s * 12.7, 0.2, 21), (s * 12.7, 0.2, 34.2), (0, 0.2, 34.2)] + [(s * math.cos(a) * 12.4, 0.2, 21 + math.sin(a) * 12.4) for a in np.linspace(np.pi / 2, 0, 9)])
        parts.append(fan(corner, "stone", (s * 11.2, 0.2, 32.0)).facing((0, -1, 0)).paint("#b4a8bc"))
    # Warm light from within.
    hall = np.array([[(-12.4, 17, -1), (12.4, 17, -1)], [(-12.4, 17, 34), (12.4, 17, 34)]])
    parts.append(lattice(hall, "window", False).facing((0, -1, 0)).paint(lambda p, n: blend(lin("#c8702c"), lin("#ffd68a"), step(26, 0, p[:, 2]))))
    for s in (-1, 1):
        door = np.array([[(s * 12.3, 1, -1), (s * 18.6, -9.6, -1)], [(s * 12.3, 1, 26), (s * 18.6, -9.6, 26)]])
        parts.append(lattice(door, "wood", False).paint("#8a5a3a"))
        for z in (3, 12, 21):
            parts.append(sweep([(s * 12.3, 0.8, z), (s * 18.4, -9.5, z)], 0.4, 5, "gold").paint(BRASS[1]))
    ledge(-37, 37, 63, 0, 4.4, 2.6)
    ledge(-35.5, 35.5, 36.6, 0, 2.0, 1.4)
    gable = np.array([(-36, 0, 64.2), (36, 0, 64.2), (0, 0, 80)])
    parts.append(fan(gable, "stone").facing((0, -1, 0)).paint("#b4a8bc"))
    for s in (-1, 1):
        parts.append(sweep([(s * 37.5, -1.2, 64.4), (0, -1.2, 81.2)], 1.3, 6, "stone").paint(light_))
        slope = np.array([[(s * 37.5, -1, 65), (0, -1, 82)], [(s * 37.5, 18, 65), (0, 18, 82)]])
        parts.append(lattice(slope, "roof", False).outward((0, 8, 50)).paint("#7c4a5c"))
    # An open book in the gable.
    for s in (-1, 1):
        page = np.array([[(0, -1.0, 67.2), (s * 4, -1.7, 68.0), (s * 9, -1.1, 67.4)], [(0, -1.0, 73.4), (s * 4, -1.7, 74.2), (s * 9, -1.1, 73.6)]])
        parts.append(lattice(page, "gold", False, 180).facing((0, -1, 0)).paint(BRASS[2]))
    # The dome.
    z = 64
    dome = [(21, z), (21, z + 9), (22.4, z + 9.6), (22.4, z + 11), (20.6, z + 11.6), (20.2, z + 17), (17.6, z + 25), (12.8, z + 32), (6.0, z + 36.4), (4.2, z + 37)]
    copper = ["#a89cb4", "#cfc3cf", "#e4d8dc", "#e4d8dc", "#3c7a72", "#4c9484", "#5cae98", "#74c8ac", "#8cdcbc", "#8cdcbc"]
    parts.append(turned_shape(dome[:4], 28, "stone", copper[:4], 40, (0, 26)))
    parts.append(turned_shape(dome[3:], 28, "metal", copper[3:], 60, (0, 26)))
    for i in range(14):
        t = i / 14 * TAU
        line = [(math.cos(t) * r * 1.01, 26 + math.sin(t) * r * 1.01, q) for r, q in dome[4:]]
        parts.append(sweep(line, 0.42, 3, "metal", caps=(False, False)).paint("#9ce8cc"))
        if math.sin(t) < 0.3:
            parts.append(window(0, z + 1.6, 1.7, 6, 0).moved(rotation=(0, 0, t + np.pi / 2)).moved((math.cos(t) * 20.9, 26 + math.sin(t) * 20.9, 0)))
    parts.append(golden([(4.4, z + 36.8), (4.6, z + 37.6), (3.4, z + 38.2)], 14, (0, 26)))
    parts.append(turned_shape([(3.0, z + 38), (3.0, z + 44)], 12, "window", (PANE[1], PANE[0]), 180, (0, 26)))
    parts.append(golden([(3.7, z + 43.8), (3.5, z + 45), (1.6, z + 48), (0.5, z + 50), (0.6, z + 52), (0.0, z + 54)], 14, (0, 26)))
    # Stairs down to the river.
    for i in range(6):
        w = 17 + i * 2.6
        parts.append(box((w * 2, 3.4, 1.4), "stone", 0.18, (0, -2.2 - i * 3.0, -0.7 - i * 1.35)).paint(blend(lin(light_), lin(dark_), i * 0.12)))
    for s in (-1, 1):
        parts.append(box((4.2, 6, 8), "stone", 0.35, (s * 21.5, -4, 1)).paint(stone_))
        parts.append(golden([(0.8, 5), (0.5, 5.6), (0.5, 9.5), (1.0, 9.9)], 10, (s * 21.5, -4)))
        parts.append(orb((s * 21.5, -4, 11.6), 1.9, "glow", "#ffc070", 14, 9))
    return occlude(merge(parts), 0.45, 4.0, 10).object("library_back")


if __name__ == "__main__":
    run("ink", ASSETS, 7, dict(zoom=1.25))

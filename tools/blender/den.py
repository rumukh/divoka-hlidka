"""The den of Captain Kaňka -> public/models/den.glb

    blender.exe --background --factory-startup --python tools/blender/den.py
    ... --python tools/blender/den.py -- --only den_bottle,den_kettle --draft     small previews of some assets

The kit lives in cave.py. The bat is 1.5 long: a candle is a tower, a pillow a hill. Things stand on z = 0 and look
to -Y. Whatever has a picture on it, and whatever is turned on a lathe, is made in the game itself
(`src/view/scenes/blot-*.ts`); here are the soft, the molten and the crooked things.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import np  # noqa: E402

for name in ("glass", "tooth"):
    if name not in cave.MATS:
        cave.MATS.append(name)

ASSETS = {}


def asset(budget, **preview):
    return cave.asset(budget, ASSETS, **preview)


BRASS = ("#7a4a20", "#c0822f", "#eab552", "#ffe2a0")
INK, INK_DEEP, INK_LIGHT = "#1a2478", "#0c1038", "#3f5cff"
CREAM, WHITE = "#f0dfb8", "#fff6e0"
WOOD = ("#6a3f2a", "#9a6440", "#c48c58")
WAX = {"red": ("#7c1024", "#d42a3c", "#ff7a68"), "violet": ("#3c1a5c", "#8444a8", "#d49ae8"), "ochre": ("#7a4410", "#e09a2c", "#ffdc80"), "green": ("#144838", "#3c9a70", "#a4e8bc"), "cream": ("#a07850", "#f0dcae", "#fff8e0"), "blue": ("#142460", "#3a5cc8", "#a0c0ff")}


def ring(radius, count, z=0.0, axis="z", at=(0, 0, 0), start=0.0, turn=TAU):
    a = np.linspace(start, start + turn, count + 1)
    c, s, o = np.cos(a) * radius, np.sin(a) * radius, np.full(count + 1, float(z))
    p = {"z": (c, s, o), "y": (c, o, s), "x": (o, c, s)}[axis]
    return np.stack(p, -1) + np.asarray(at, float)


def hoop(radius, thick, count, z=0.0, axis="z", at=(0, 0, 0), sides=6, mat="gold", tone=BRASS[1]):
    return sweep(ring(radius, count, z, axis, at), thick, sides, mat, caps=(False, False)).paint(tone)


def golden(profile, sides=14, at=(0, 0), angle=45, mat="gold", tones=BRASS):
    """Turned brass: lighter where it is wide."""
    wide = max(r for r, _ in profile)
    return turned_shape(profile, sides, mat, [tones[1] if r < wide * 0.8 else tones[2] for r, _ in profile], angle, at)


def flame(at, size=1.0):
    """A flame, and the wick that it sits on."""
    x, y, z = at
    parts = [sweep([(x, y, z - 0.3 * size), (x + 0.05 * size, y, z + 0.35 * size)], (0.09 * size, 0.06 * size), 5, "skin", caps=(False, False)).paint("#3a2a24")]
    parts.append(turned_shape([(0.05 * size, z + 0.2 * size), (0.34 * size, z + 0.7 * size), (0.30 * size, z + 1.15 * size), (0.13 * size, z + 1.7 * size), (0.0, z + 2.3 * size)], 9, "glow", ("#ff7a20", "#ffb040", "#ffd878", "#fff0b8", "#fff8dc"), 180, (x + 0.05 * size, y)))
    return parts


def molten(tones, low, high, seed=0.0):
    """Paint for wax: deep below, bright on whatever sticks out."""
    deep, mid, light = (lin(c) for c in tones)

    def color(edge):
        def paint(p, n):
            up = step(low, low + 0.6 * (high - low), p[:, 2])
            c = blend(blend(deep, mid, 0.35 + 0.65 * up), light, np.clip(0.3 * edge + 0.34 * n[:, 2] + 0.12 * fnoise(p, 0.5, 2, seed), 0, 1))
            return c

        return paint

    return color


def drips(clay, places, k=0.3):
    """Runs of wax with a drop at their lower end: (points from the top down, radius)."""
    for points, r in places:
        n = len(points)
        clay.add(path(points, [r * (0.75 + 0.55 * (i / (n - 1)) ** 2) for i in range(n)]), k)


# ======================================================================================= candles


@asset(1050)
def den_bottle():
    """A candle in a bottle that has seen many of them. 11 high without the flame."""
    glass = [(0.0, 0.0), (1.55, 0.0), (1.78, 0.3), (1.8, 1.2), (1.76, 3.6), (1.5, 4.6), (0.86, 5.6), (0.66, 6.2), (0.62, 7.3)]
    parts = [turned_shape(glass, 18, "glass", ("#0c2c1c", "#0c2c1c", "#1c5a38", "#2a7a4c", "#2f8a54", "#3a9a5c", "#4aac68", "#4aac68", "#4aac68"), 60)]
    clay = Clay((-2.6, -2.6, 2.0), (2.6, 2.6, 11.6), 0.075)
    clay.add(cone((0, 0, 6.6), (0.06, 0, 10.6), 0.62, 0.52), 0.1)
    clay.add(ball((0, 0, 7.2), (1.0, 1.0, 0.55)), 0.25)
    rng = np.random.default_rng(4)
    for i in range(11):
        a = i / 11 * TAU + rng.uniform(-0.15, 0.15)
        z1 = rng.uniform(2.7, 5.6) if i % 3 else rng.uniform(2.3, 3.2)
        points = []
        for z in np.linspace(7.3, z1, 6):
            r = np.interp(z, [p[1] for p in glass[2:]], [p[0] for p in glass[2:]]) + 0.06
            points.append((math.cos(a) * r, math.sin(a) * r, z))
        drips(clay, [(points, rng.uniform(0.16, 0.26))], 0.22)
    for i in range(5):
        a = i / 5 * TAU + 0.4
        drips(clay, [([(math.cos(a) * 0.5, math.sin(a) * 0.5, 10.5), (math.cos(a) * 0.62, math.sin(a) * 0.62, 9.2 - i * 0.2), (math.cos(a) * 0.66, math.sin(a) * 0.66, 8.3 - i * 0.25)], 0.15)], 0.15)
    clay.cut(ball((0.06, 0, 11.0), (0.4, 0.4, 0.42)), 0.1)
    body = clay.keep(high=10.75, k=0.1).body()
    edge = body.ridges(16)
    red, cream = molten(WAX["red"], 2, 9)(edge), molten(WAX["cream"], 5, 11)(edge)
    body.paint(lambda p, n: blend(red(p, n), cream(p, n), step(6.6, 7.6, p[:, 2] + 0.7 * fnoise(p, 0.7, 2, 3))))
    parts.append(body.reduce(640, "cap"))
    parts += flame((0.06, 0, 10.7), 0.95)
    return occlude(merge(parts), 0.4, 1.2, 16, skip=("glow", "glass")).object("den_bottle")


@asset(660)
def den_stub():
    """What is left of a candle, on a lid. 3 high without the flame."""
    clay = Clay((-2.4, -2.4, -0.1), (2.4, 2.4, 3.6), 0.07)
    clay.add(cone((0, 0, 0.4), (0.05, 0, 2.7), 0.95, 0.82), 0.1)
    clay.add(ball((0.1, 0.05, 0.3), (1.5, 1.35, 0.36)), 0.3)
    rng = np.random.default_rng(8)
    for i in range(7):
        a = i / 7 * TAU + rng.uniform(-0.2, 0.2)
        c, s, low = math.cos(a), math.sin(a), rng.uniform(0.5, 1.6)
        drips(clay, [([(c * 0.8, s * 0.8, 2.7), (c * 0.95, s * 0.95, (2.7 + low) / 2), (c * 1.02, s * 1.02, low)], 0.17)], 0.16)
    clay.cut(ball((0.05, 0, 3.05), (0.62, 0.62, 0.5)), 0.12)
    body = clay.keep(low=0.12, high=2.86, k=0.08).body()
    body.paint(molten(WAX["cream"], 0, 3)(body.ridges(14)))
    parts = [body.reduce(420, "cap")]
    parts.append(golden([(0.0, 0.0), (1.7, 0.0), (2.0, 0.24), (1.95, 0.34), (1.6, 0.16), (0.0, 0.16)], 16))
    parts += flame((0.05, 0, 2.6), 0.85)
    return occlude(merge(parts), 0.4, 1.0, 16).object("den_stub")


# ============================================================================================ wax


def layered(names, low, high, seed, wild=1.4):
    """Wax of many candles, one colour over the other."""
    tones = [[lin(c) for c in WAX[n]] for n in names]

    def color(edge):
        def paint(p, n):
            h = (p[:, 2] - low) / (high - low) * len(names) + wild * 0.5 * fnoise(p * (1, 1, 0.55), 0.35, 3, seed)
            out = np.zeros((len(p), 3))
            up = np.clip(0.3 * edge + 0.36 * n[:, 2] + 0.12, 0, 1)
            for i, (deep, mid, light) in enumerate(tones):
                w = step(i - 0.06, i + 0.06, h) * (1 - step(i + 0.94, i + 1.06, h)) if 0 < i < len(tones) - 1 else (1 - step(0.94, 1.06, h) if i == 0 else step(i - 0.06, i + 0.06, h))
                own = np.clip(h - i, 0, 1)
                out += blend(blend(deep, mid, 0.3 + 0.7 * own), light, up) * w[:, None]
            return out

        return paint

    return color


@asset(1300, zoom=1.05)
def den_wax_a():
    """A hill of old wax, 13 high and 9 wide, with a candle that still burns on it."""
    rng = np.random.default_rng(5)
    clay = Clay((-6.6, -6.6, -0.4), (6.6, 6.6, 15), 0.16)
    for x, y, r0, r1, h in ((0, 0, 3.6, 1.5, 9.4), (-2.6, 0.6, 2.4, 1.1, 5.4), (2.5, -0.7, 2.3, 1.0, 6.8), (0.6, 2.4, 2.2, 1.2, 4.6), (1.2, -2.8, 1.7, 0.9, 3.2)):
        clay.add(cone((x, y, 0), (x * 0.8, y * 0.8, h), r0, r1), 0.9)
        for i in range(8):
            a = i / 8 * TAU + rng.uniform(-0.25, 0.25)
            z0, z1 = h * rng.uniform(0.8, 1.0), h * rng.uniform(0.12, 0.55)
            points = []
            for z in np.linspace(z0, z1, 5):
                r = r0 + (r1 - r0) * z / h + 0.18
                points.append((x * (1 - 0.2 * z / h) + math.cos(a) * r, y * (1 - 0.2 * z / h) + math.sin(a) * r, z))
            drips(clay, [(points, rng.uniform(0.28, 0.46))], 0.4)
    clay.add(ball((0, 0, 0), (5.6, 5.2, 0.9)), 0.9)
    clay.add(cone((0, 0, 9), (0.1, 0, 12.6), 1.0, 0.86), 0.25)
    for i in range(5):
        a = i / 5 * TAU
        c, s = math.cos(a), math.sin(a)
        drips(clay, [([(c * 0.85, s * 0.85, 12.6), (c, s, 11.4 - 0.3 * i), (c * 1.1, s * 1.1, 10.2 - 0.2 * i)], 0.24)], 0.2)
    body = clay.keep(low=0.0, high=12.9, k=0.15).body()
    body.push(0.05 * fnoise(body.v, 0.8, 2, 3))
    body.paint(layered(("violet", "red", "ochre", "green", "red", "cream"), 0, 12.9, 4)(body.ridges(20)))
    parts = [body.reduce(1160, "cap")]
    parts += flame((0.1, 0, 12.7), 1.25)
    return occlude(merge(parts), 0.45, 2.0, 16).object("den_wax_a")


@asset(900, zoom=1.0, ground=False)
def den_wax_b():
    """Hangs from the ceiling, 12 long: what has dripped through from the floor above."""
    rng = np.random.default_rng(9)
    clay = Clay((-5, -4.4, -13.4), (5, 4.4, 1.0), 0.15)
    for x, y, r, long in ((0, 0, 1.9, 12.4), (-2.1, 0.5, 1.4, 7.6), (2.0, -0.4, 1.5, 9.2), (0.9, 1.7, 1.2, 5.2), (-1.0, -1.7, 1.1, 6.0), (3.4, 0.6, 0.9, 4.0)):
        p = [(x, y, 0.6), (x * 1.05, y * 1.05, -long * 0.3), (x * 1.1 + 0.1, y * 1.1, -long * 0.72), (x * 1.12, y * 1.12, -long)]
        clay.add(path(p, (r * 1.2, r * 0.62, r * 0.3, r * 0.34)), 0.6)
        for i in range(4):
            a, z = i / 4 * TAU + rng.uniform(0, 1), -long * rng.uniform(0.2, 0.5)
            clay.add(path([(x + math.cos(a) * r * 0.9, y + math.sin(a) * r * 0.9, 0), (x * 1.05 + math.cos(a) * r * 0.62, y * 1.05 + math.sin(a) * r * 0.62, z)], (0.26, 0.36)), 0.35)
    clay.add(ball((0.4, 0, 0.6), (4.4, 3.2, 1.0)), 0.7)
    body = clay.keep(high=0.7, k=0.1).body()
    body.paint(layered(("red", "ochre", "violet", "red"), -12.6, 0.7, 7, 1.0)(body.ridges(18)))
    return occlude(body.reduce(880, "cap"), 0.45, 1.8, 16).object("den_wax_b")


@asset(1500, zoom=0.9)
def den_wax_c():
    """A column from the floor to the ceiling, 46 high: here somebody has burnt candles for a hundred years."""
    rng = np.random.default_rng(12)
    clay = Clay((-7.6, -7.6, -0.4), (7.6, 7.6, 46.4), 0.3)
    line = [(0, 0, 0), (0.5, 0.2, 8), (-0.4, 0.4, 19), (0.3, -0.3, 30), (0, 0, 46)]
    radii = (4.6, 3.3, 2.0, 2.5, 5.2)
    clay.add(path(line, radii), 1.0)
    for i in range(26):
        a = rng.uniform(0, TAU)
        if i % 2:
            z0, z1 = rng.uniform(33, 46), rng.uniform(17, 31)
        else:
            z0, z1 = rng.uniform(9, 24), rng.uniform(1, 7)
        points = []
        for z in np.linspace(z0, z1, 6):
            cx = np.interp(z, [q[2] for q in line], [q[0] for q in line])
            cy = np.interp(z, [q[2] for q in line], [q[1] for q in line])
            r = np.interp(z, [q[2] for q in line], radii) + 0.2
            points.append((cx + math.cos(a) * r, cy + math.sin(a) * r, z))
        drips(clay, [(points, rng.uniform(0.45, 0.85))], 0.6)
    for x, y, r, h in ((3.6, -1.4, 1.5, 6.5), (-3.8, -1.0, 1.7, 9.0), (-1.4, -4.0, 1.3, 4.4), (2.0, 3.8, 1.6, 7.4)):
        clay.add(cone((x, y, 0), (x * 0.86, y * 0.86, h), r * 1.5, r * 0.7), 0.9)
    clay.add(ball((0, 0, 0), (6.8, 6.6, 1.2)), 1.2)
    body = clay.keep(low=0.0, high=46, k=0.2).body()
    body.push(0.12 * fnoise(body.v, 0.4, 2, 6))
    body.paint(layered(("green", "violet", "red", "ochre", "cream", "red", "violet", "blue", "red"), 0, 46, 9, 1.7)(body.ridges(20)))
    return occlude(body.reduce(1480, "cap"), 0.45, 3.0, 14).object("den_wax_c")


def seal_face(at, r, turn, tones=WAX["red"], mark="crown"):
    """Pressed into the wax."""
    parts = [dial([(r, 0.0), (r * 0.94, -0.18 * r), (r * 0.76, -0.2 * r), (r * 0.7, -0.08 * r), (0.0, -0.08 * r)], 18, "cap", (tones[0], tones[1], tones[2], tones[0], tones[1]), 40)]
    if mark == "crown":
        q = [(-0.44, -0.3), (0.44, -0.3), (0.52, 0.26), (0.24, 0.0), (0.0, 0.42), (-0.24, 0.0), (-0.52, 0.26)]
        parts.append(slab(np.array(q) * r, 0.1 * r, "cap", 0.03 * r).moved((0, -0.06 * r, 0)).paint(tones[2]))
    return merge(parts).moved(at, (0, 0, turn))


@asset(1100, zoom=0.95)
def den_stick():
    """A stick of sealing wax, 30 high, that melts at its foot. A tower, if one is a bat."""
    a = np.arange(16) / 16 * TAU + TAU / 32
    flat = (np.abs(np.cos(a)) ** 6 + np.abs(np.sin(a)) ** 6) ** (-1 / 6)
    section = np.stack([np.cos(a) * flat, np.sin(a) * flat], -1)
    z = np.array((4.0, 9, 14, 20, 26, 29.0, 29.8, 30.0))
    r = np.array((2.5, 2.5, 2.52, 2.5, 2.5, 2.46, 2.2, 1.5))
    at = lambda h, w: np.concatenate([section * w, np.full((16, 1), h)], 1) + (math.sin(h * 0.05) * 0.3, 0, 0)  # noqa: E731
    body = merge(lattice(np.stack([at(h, w) for h, w in zip(z, r)]), "cap", True, 50).outward(), fan(at(30.0, 1.5), "cap").facing((0, 0, 1)))
    body.paint(lambda p, n: blend(lin("#8c1428"), lin("#d8303f"), 0.35 + 0.4 * n[:, 2] + 0.35 * np.abs(n[:, 0]) + 0.2 * step(4, 14, p[:, 2])))
    rng = np.random.default_rng(3)
    clay = Clay((-6, -6, -0.3), (6, 6, 9), 0.13)
    clay.add(block((0, 0, 5.4), (4.7, 4.7, 7), 0.9), 0.4)
    for i in range(16):
        t = i / 16 * TAU + rng.uniform(-0.1, 0.1)
        c, s = math.cos(t), math.sin(t)
        w = 2.5 * (abs(c) ** 6 + abs(s) ** 6) ** (-1 / 6)
        low = rng.uniform(0.4, 4.4)
        drips(clay, [([(c * w, s * w, 7.8), (c * (w + 0.1), s * (w + 0.1), (7.8 + low) / 2), (c * (w + 0.25), s * (w + 0.25), low)], rng.uniform(0.3, 0.5))], 0.35)
    clay.add(ball((0, 0, 0), (5.2, 4.8, 0.9)), 1.0)
    foot = clay.keep(low=0.0, high=8.0, k=0.3).body()
    foot.paint(molten(WAX["red"], 0, 8)(foot.ridges(18)))
    parts = [body, foot.reduce(560, "cap")]
    # A band of gold paper, with the crown of the factory.
    parts.append(lattice(np.stack([at(h, w) for h, w in ((15.0, 2.45), (15.0, 2.62), (21.0, 2.62), (21.0, 2.45))]), "gold", True, 40).outward().paint(lambda p, n: blend(lin(BRASS[1]), lin(BRASS[3]), 0.4 + 0.5 * np.abs(n[:, 0]))))
    parts.append(seal_face((0.24, -2.66, 18), 1.6, 0))
    return occlude(merge(parts), 0.45, 2.0, 16).object("den_stick")


@asset(1500, zoom=0.8, ground=False)
def den_bar():
    """Two sticks of sealing wax that lie over the way, end to end; 64 long, 1.3 thick. Drops hang below them."""
    a = np.arange(12) / 12 * TAU + TAU / 24
    flat = (np.abs(np.cos(a)) ** 5 + np.abs(np.sin(a)) ** 5) ** (-1 / 5)
    section = np.stack([np.cos(a) * flat, np.sin(a) * flat], -1)
    parts = []
    for x0, x1, name in ((-32, -1.0, "red"), (1.0, 32, "violet")):
        x = np.array((x0, x0 + 0.3, (3 * x0 + x1) / 4, (x0 + x1) / 2, (x0 + 3 * x1) / 4, x1 - 0.3, x1))
        r = np.array((0.7, 1.12, 1.14, 1.14, 1.14, 1.12, 0.7))
        deep, mid, light = (lin(c) for c in WAX[name])
        body = sweep(np.stack([x, x * 0, x * 0], -1), r, 12, "cap", section=section, angle=50, up=(0, 0, 1))
        body.paint(lambda p, n, d=deep, m=mid, l=light: blend(blend(d, m, 0.5 + 0.5 * n[:, 2]), l, 0.35 * np.clip(n[:, 2], 0, 1)))
        parts.append(body)
        band = np.array(((x0 + x1) / 2 - 3, (x0 + x1) / 2 + 3))
        parts.append(sweep(np.stack([band, band * 0, band * 0], -1), 1.2, 12, "gold", section=section, angle=50, caps=(False, False), up=(0, 0, 1)).paint(BRASS[2]))
        parts.append(seal_face(((x0 + x1) / 2, -1.22, 0), 0.92, 0, WAX[name]))
    # Where they meet, somebody has glued them together with a third one.
    clay = Clay((-2.6, -1.9, -2.6), (2.6, 1.9, 1.9), 0.1)
    clay.add(cone((-1.4, 0, 0), (1.4, 0, 0), 1.22, 1.22), 0.3)
    for x, y, low in ((-1.2, -0.7, -2.0), (0.2, 0.4, -2.35), (1.1, -0.5, -1.75)):
        drips(clay, [([(x, y, 0), (x, y, low * 0.6), (x, y, low)], 0.26)], 0.3)
    lump = clay.body()
    lump.paint(molten(WAX["ochre"], -2, 1)(lump.ridges(12)))
    parts.append(lump.reduce(300, "cap"))
    rng = np.random.default_rng(6)
    for x in rng.uniform(-30, 30, 13):
        name = "red" if x < 0 else "violet"
        long = rng.uniform(0.5, 1.4)
        parts.append(sweep([(x, 0, -0.9), (x, 0, -1.1 - long * 0.6), (x, 0, -1.1 - long), (x, 0, -1.35 - long)], (0.34, 0.16, 0.27, 0.05), 6, "cap", caps=(False, False)).paint(WAX[name][1]))
    return occlude(merge(parts), 0.4, 1.0, 14).object("den_bar")


@asset(2200)
def den_kettle():
    """A copper pan full of hot wax, 8 wide; it boils over. The wax is `glow`."""
    copper = ("#6a2c1a", "#b4562c", "#e8925a", "#ffc890")
    parts = [turned_shape([(0.0, 0.5), (2.6, 0.5), (3.5, 1.1), (3.9, 2.4), (3.86, 4.4), (4.1, 4.7), (4.24, 4.72), (4.2, 5.0), (3.9, 5.0), (3.7, 4.6), (3.7, 3.9)], 26, "gold", (copper[0], copper[0], copper[1], copper[2], copper[1], copper[2], copper[3], copper[3], copper[2], copper[1], copper[0]), 40)]
    for i in range(3):
        a = i / 3 * TAU + 0.5
        parts.append(sweep([(math.cos(a) * 2.6, math.sin(a) * 2.6, 1.0), (math.cos(a) * 3.3, math.sin(a) * 3.3, 0.0)], (0.42, 0.26), 6, "metal").paint("#4a4658"))
    # What it cooks.
    n = 26
    q = np.arange(n) / n * TAU
    rows, tone = [], []
    for r, h, c in ((3.72, 4.3, "#e0341a"), (2.9, 4.42, "#ff5a20"), (1.8, 4.62, "#ff8c34"), (0.8, 4.86, "#ffb858"), (0.0, 4.95, "#ffd890")):
        wave = 0.07 * np.sin(q * 5 + r * 3)
        rows.append(np.stack([np.cos(q) * r, np.sin(q) * r, h + wave * (r > 0.1)], -1))
        tone.append(np.tile(lin(c) * 0.55, (n, 1)))
    parts.append(lattice(np.stack(rows), "glow", True, 180, np.stack(tone)).facing((0, 0, 1)))
    for x, y, r in ((1.5, -1.4, 0.62), (-1.9, -0.6, 0.45), (0.2, 1.9, 0.5), (-0.6, -2.3, 0.34)):
        parts.append(orb((x, y, 4.45), r, "glow", lin("#ff9c44") * 0.55, 9, 6))
    # It has run over the rim.
    clay = Clay((-5.4, -5.4, 0), (5.4, 5.4, 5.6), 0.11)
    for a0, wide, low in ((-1.9, 0.75, 1.2), (-0.9, 0.4, 2.6), (-2.8, 0.35, 2.2), (0.8, 0.5, 2.0), (2.1, 0.45, 2.9)):
        for t in np.linspace(-1, 1, max(2, int(wide / 0.16))):
            a = a0 + t * wide
            end = low + 1.5 * abs(t) + 0.5 * math.sin(a * 9)
            line = [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((3.7, 4.7), (4.05, 5.06), (4.34, 4.7), (4.08, 4.1), (4.05, (4.1 + end) / 2), (3.95 if end < 2 else 4.05, end))]
            drips(clay, [(line, 0.2)], 0.26)
    run_ = clay.body()
    run_.paint(lambda p, n: blend(lin("#c01c18"), lin("#ff8a3c"), step(1.0, 5.2, p[:, 2]) * 0.8 + 0.2 * np.clip(n[:, 2], 0, 1)))
    parts.append(run_.reduce(520, "cap"))
    parts.append(hoop(4.02, 0.12, 26, 3.5, tone=copper[3]))
    # The handle.
    parts.append(sweep(curve([(3.8, 0.5, 4.2), (5.6, 0.9, 5.0), (8.6, 1.4, 5.7), (10.6, 1.7, 5.4)], 9), (0.34, 0.36, 0.34, 0.34, 0.36, 0.42, 0.5, 0.56, 0.4), 8, "metal").paint("#3c384c"))
    parts.append(hoop(0.62, 0.17, 12, 0, "y", (11.2, 1.8, 5.3), mat="metal", tone="#4a4658"))
    return occlude(merge(parts), 0.5, 1.8, 16).object("den_kettle")


# ========================================================================================== the bed


def cushion_shape(wide, deep, tall, power=2.6, corner=0.16):
    """A pillow: thick in the middle, with ears at the corners. Returns fn(u, v, top) for u, v from -1 to 1."""

    def place(u, v, top):
        body = (np.clip(1 - np.abs(u) ** power, 0, 1) * np.clip(1 - np.abs(v) ** power, 0, 1)) ** 0.5
        ear = np.abs(u) ** 6 * np.abs(v) ** 6
        x = u * wide * (1 - corner * (1 - np.abs(v) ** 2) * np.abs(u) ** 3 + 0.05 * ear)
        y = v * deep * (1 - corner * (1 - np.abs(u) ** 2) * np.abs(v) ** 3 + 0.05 * ear)
        return x, y, tall * body * (1 if top else -0.62) + 0.4 * ear

    return place


def tassel(at, way, size, tone, fine=True):
    at, way = np.asarray(at, float), np.asarray(way, float)
    way = way / np.linalg.norm(way)
    down = np.array((0, 0, -1.0))
    knot = at + way * 0.35 * size
    parts = [orb(knot, 0.34 * size, "gold", BRASS[2], *((8, 6) if fine else (6, 4)))]
    line = [knot, knot + way * 0.4 * size + down * 0.5 * size, knot + way * 0.5 * size + down * 1.5 * size]
    parts.append(sweep(line, (0.2 * size, 0.4 * size, 0.46 * size), 8 if fine else 5, "skin", caps=(False, True)).paint(lambda p, n: lin(tone) * (0.75 + 0.35 * np.sin(np.arctan2(p[:, 1] - knot[1], p[:, 0] - knot[0]) * 9))[:, None]))
    return parts


@asset(3450, zoom=1.1)
def den_pillow():
    """A pillow like a hill, 34 wide; in its middle the hollow that a round head has left. The page sticks out in front."""
    place = cushion_shape(17, 11.5, 7.4)
    nu, nv = 32, 22
    u = np.sin(np.linspace(-1, 1, nu) * np.pi / 2)
    v = np.sin(np.linspace(-1, 1, nv) * np.pi / 2)
    U, V = np.meshgrid(u, v)
    parts = []
    for top in (True, False):
        x, y, z = place(U, V, top)
        p = np.stack([x, y, z], -1)
        flat = p.reshape(-1, 3)
        if top:
            hollow = np.exp(-(((flat[:, 0] - 1) / 6.2) ** 2 + ((flat[:, 1] - 1.2) / 5.2) ** 2) * 1.2)
            flat[:, 2] -= 3.6 * hollow * np.clip(flat[:, 2] / 5, 0, 1)
            # Creases run towards the hollow and into the corners.
            a = np.arctan2(flat[:, 1] - 1.2, flat[:, 0] - 1)
            far = np.hypot(flat[:, 0] - 1, flat[:, 1] - 1.2)
            flat[:, 2] += 0.34 * np.sin(a * 13 + 1.5 * fnoise(flat, 0.14, 2, 2)) * np.exp(-((far - 8.5) / 4.0) ** 2) * np.clip(flat[:, 2] / 3, 0, 1)
        flat[:, 2] += 0.22 * fnoise(flat, 0.3, 2, 5) * np.clip(np.abs(flat[:, 2]), 0, 1)
        p = flat.reshape(nv, nu, 3) + (0, 0, 5.2)
        # The game prints the stripes on it.
        uv = np.stack([x, y], -1) / 10
        parts.append(lattice(p, "cloth", False, 180, uv=uv).facing((0, 0, 1 if top else -1)).paint(WHITE))
    rim = np.concatenate([[place(np.array(a), np.array(-1.0), True) for a in u], [place(np.array(1.0), np.array(b), True) for b in v[1:]], [place(np.array(a), np.array(1.0), True) for a in u[::-1][1:]], [place(np.array(-1.0), np.array(b), True) for b in v[::-1][1:]]])
    parts.append(sweep(np.asarray(rim, float)[::2] + (0, 0, 5.2), 0.24, 4, "skin", caps=(False, False)).paint("#c8465a"))
    for sx in (-1, 1):
        for sy in (-1, 1):
            corner = np.array(place(np.array(float(sx)), np.array(float(sy)), True), float) + (0, 0, 5.2)
            parts += tassel(corner, (sx, sy, 0.1), 1.5, "#d8485c")
    return occlude(merge(parts), 0.5, 4.0, 18, ground=0.0).object("den_pillow")


@asset(1250)
def den_nightcap():
    """A night cap that somebody has thrown over a bedpost. The knob of the post is under it; 9 high."""
    line = curve([(0, 0, 0), (0, 0, 2.4), (0.5, -0.1, 5.0), (2.4, -0.4, 6.9), (4.9, -0.7, 6.2), (5.9, -0.8, 3.4)], 22)
    t = np.linspace(0, 1, 22)
    r = np.interp(t, (0, 0.2, 0.45, 0.7, 0.9, 1), (2.9, 2.7, 2.0, 1.2, 0.62, 0.3))
    n = 15
    a = np.arange(n) / n * TAU
    fold = 1 + 0.05 * np.sin(a[None] * 5 + t[:, None] * 9) * np.clip(t[:, None] * 3, 0, 1)
    f0, f1, f2 = frames(line)
    p = line[:, None] + (f1[:, None] * np.cos(a)[None, :, None] + f2[:, None] * np.sin(a)[None, :, None]) * (r[:, None] * fold)[..., None]
    band = np.floor(t * 11)
    tone = np.where((band % 2 == 0)[:, None], lin("#f6ead0")[None], lin("#4a6cc0")[None])
    parts = [lattice(p, "cloth", True, 180, np.repeat(tone[:, None], n, 1)).outward()]
    # The fur, or what it once was.
    brim = np.stack([np.stack([np.cos(q) * (3.1 + 0.6 * math.cos(b)) * (1 + 0.04 * np.sin(q * 7)), np.sin(q) * (3.1 + 0.6 * math.cos(b)) * (1 + 0.04 * np.sin(q * 7)), 0.1 + 0.75 * math.sin(b) + 0.08 * np.sin(q * 11)], -1) for b in np.linspace(0, TAU, 9)[:-1] for q in [a]])
    ringed = np.concatenate([brim, brim[:1]])
    parts.append(lattice(ringed, "cloth", True, 180).outward().paint(lambda p, n_: blend(lin("#d8c8a8"), lin(WHITE), 0.5 + 0.5 * n_[:, 2])))
    ball_ = orb(line[-1] + (0.15, -0.05, -1.0), 1.15, "cloth", WHITE, 12, 9)
    ball_ = ball_.warped(lambda q: q + 0.13 * np.stack([fnoise(q, 1.6, 2, k) for k in range(3)], -1))
    ball_.paint(lambda p, n_: blend(lin("#c8b8a0"), lin(WHITE), 0.45 + 0.5 * n_[:, 2]))
    parts.append(ball_)
    parts.append(golden([(0.0, -4.0), (0.9, -4.0), (0.9, -1.0), (1.7, -0.6), (2.2, 0.4), (0.0, 0.5)], 14))
    return occlude(merge(parts), 0.45, 1.6, 16).object("den_nightcap")


@asset(700)
def den_slipper():
    """One slipper, 7 long, and it is trodden down at the heel."""
    clay = Clay((-2.4, -5.0, -0.2), (2.4, 4.4, 3.6), 0.09)
    clay.add(path([(0, 3.0, 0.7), (0.05, 0.6, 0.8), (-0.05, -2.0, 1.0), (0, -3.4, 0.95)], (1.2, 1.15, 1.45, 1.2)), 0.5)
    clay.add(ball((0, -2.3, 1.2), (1.55, 1.9, 1.25)), 0.5)
    clay.cut(ball((0, 1.9, 1.95), (0.95, 2.3, 1.25)), 0.25)
    clay.cut(ball((0, -0.6, 1.5), (0.95, 1.9, 0.72)), 0.2)
    body = clay.keep(low=0.35, k=0.1).body()
    body.paint(lambda p, n: blend(lin("#7a2440"), lin("#d0506c"), 0.5 + 0.5 * n[:, 2]))
    parts = [body.reduce(430, "cloth")]
    sole = [(1.35 * math.cos(a) * (1.0 if math.sin(a) < 0 else 0.86), -0.4 + 4.15 * math.sin(a), 0) for a in np.arange(20) / 20 * TAU]
    parts.append(lattice(np.stack([np.array(sole) + (0, 0, z) for z in (0.0, 0.42)]), "skin", True, 40).outward().paint("#6a4430"))
    parts.append(fan(np.array(sole) + (0, 0, 0.42), "skin").facing((0, 0, 1)).paint("#e8c8a0"))
    pom = orb((0, -3.0, 2.5), 0.95, "cloth", WHITE, 10, 8).warped(lambda q: q + 0.12 * np.stack([fnoise(q, 1.7, 2, k) for k in range(3)], -1))
    parts.append(pom.paint(lambda p, n: blend(lin("#c0b0a0"), lin(WHITE), 0.45 + 0.5 * n[:, 2])))
    return occlude(merge(parts), 0.45, 1.2, 16, ground=0.0).object("den_slipper")


@asset(640)
def den_cushion():
    """A cushion, 7 wide; white, so that it can have any colour."""
    place = cushion_shape(3.7, 3.4, 1.35, 2.4, 0.12)
    n = 10
    u = np.sin(np.linspace(-1, 1, n) * np.pi / 2)
    U, V = np.meshgrid(u, u)
    parts = []
    for top in (True, False):
        x, y, z = place(U, V, top)
        z = z * (1 - 0.42 * np.exp(-(x**2 + y**2) / 0.7) * (1 if top else 0))
        p = np.stack([x, y, z + 0.95], -1)
        tone = blend(lin("#c8c0b8"), lin("#ffffff"), np.clip(0.55 + 0.4 * z, 0, 1))
        parts.append(lattice(p, "cloth", False, 180, tone).facing((0, 0, 1 if top else -1)))
    parts.append(orb((0, 0, 1.82), 0.3, "gold", BRASS[2], 8, 5, 0.7))
    for sx in (-1, 1):
        for sy in (-1, 1):
            corner = np.array(place(np.array(float(sx)), np.array(float(sy)), True), float) + (0, 0, 0.95)
            parts += tassel(corner, (sx, sy, 0.1), 0.62, "#e8b04c", False)
    return occlude(merge(parts), 0.45, 1.4, 14, ground=0.0).object("den_cushion")


@asset(3300, zoom=1.05)
def den_chair():
    """The armchair in which he sits, or lies: 20 wide, 26 high, buttoned leather that has drunk a lot of ink."""
    rng = np.random.default_rng(2)
    clay = Clay((-12, -9, -0.2), (12, 8, 26.5), 0.2)
    clay.add(block((0, -0.6, 5.0), (16, 13, 6.4), 1.6), 0.8)
    clay.add(ball((0, -1.6, 8.3), (7.4, 6.6, 2.1)), 0.9)
    back = [(0, 5.2, 8), (0, 5.6, 14), (0, 6.2, 19.5)]
    for x in np.linspace(-6.2, 6.2, 7):
        clay.add(path([(x, y, z - 0.028 * x * x) for _, y, z in back], (2.3, 2.2, 2.0)), 1.0)
    clay.add(path([(-9.0, 5.6, 17.0), (-6.5, 6.4, 20.6), (0, 6.9, 22.4), (6.5, 6.4, 20.6), (9.0, 5.6, 17.0)], (1.5, 1.8, 2.1, 1.8, 1.5)), 0.7)
    for s in (-1, 1):
        clay.add(block((s * 8.8, -0.4, 6.6), (3.6, 12.6, 8.6), 1.4), 0.6)
        clay.add(cone((s * 9.2, -6.0, 11.2), (s * 9.2, 5.0, 11.2), 2.1, 2.0), 0.6)
        clay.add(path([(s * 9.0, 4.6, 11), (s * 9.3, 5.4, 15), (s * 8.6, 5.6, 18)], (1.9, 1.7, 1.6)), 0.7)
    for j, z in enumerate((11.4, 14.6, 17.8)):
        for x in np.linspace(-5.4, 5.4, 5) if j % 2 == 0 else np.linspace(-4, 4, 4):
            clay.cut(ball((x, 3.0 + (z - 11) * 0.09, z), (0.55, 0.9, 0.55)), 0.7)
    body = clay.keep(low=1.6, k=0.2).body()
    body.push(0.10 * fnoise(body.v, 0.5, 2, 4))
    edge = body.ridges(22)

    def leather(p, n):
        c = blend(lin("#5c1626"), lin("#b83848"), np.clip(0.5 + 0.3 * n[:, 2] + 0.25 * edge, 0, 1))
        c = blend(c, lin("#e88a80"), 0.5 * step(0.4, 1.0, edge))
        spill = step(0.18, 0.3, fnoise(p * (1, 1, 0.5), 0.17, 3, 6) + 0.12 * step(12, 8, p[:, 2]) * step(0.2, 0.8, n[:, 2]))
        return blend(c, lin(INK_DEEP), spill * 0.95)

    parts = [body.paint(leather).reduce(1500, "skin")]
    for j, z in enumerate((11.4, 14.6, 17.8)):
        for x in np.linspace(-5.4, 5.4, 5) if j % 2 == 0 else np.linspace(-4, 4, 4):
            parts.append(orb((x, 3.3 + (z - 11) * 0.09 + 0.2, z), 0.36, "gold", BRASS[2], 5, 4, 0.8))
    for s in (-1, 1):
        parts.append(dial([(1.9, 0.0), (1.9, -0.3), (1.5, -0.45), (1.2, -0.2), (0.7, -0.2), (0.5, -0.5), (0.0, -0.6)], 16, "gold", (BRASS[0], BRASS[2], BRASS[3], BRASS[1], BRASS[1], BRASS[2], BRASS[3]), 45).moved((s * 9.2, -8.0, 11.2)))
        for y in (-5.8, 4.6):
            parts.append(golden([(0.0, 0.0), (0.7, 0.0), (1.0, 0.4), (0.8, 1.0), (1.2, 1.6), (1.2, 2.2)], 10, (s * 8.2, y)))
    # A crown of pen nibs on the back: a captain has to have one.
    for i in range(7):
        x = (i - 3) * 1.9
        z = 23.6 - 0.06 * x * x
        tall = 4.4 - 0.32 * abs(i - 3)
        nib = [(0.0, tall), (0.36, tall * 0.62), (0.62, tall * 0.26), (0.5, 0.0), (-0.5, 0.0), (-0.62, tall * 0.26), (-0.36, tall * 0.62)]
        parts.append(slab(np.array(nib)[::-1], 0.3, "gold", 0.1).moved((x, 7.0, z), (0, 0, 0)).paint(lambda p, n, z=z: blend(lin(BRASS[1]), lin(BRASS[3]), step(z, z + 4, p[:, 2]))))
        parts.append(orb((x, 6.55, z + tall * 0.3), 0.16, "metal", INK_DEEP, 6, 4))
    parts.append(sweep([(x, 6.8, 23.7 - 0.06 * x * x) for x in np.linspace(-6.6, 6.6, 9)], 0.5, 7, "gold").paint(BRASS[1]))
    # One spring has had enough.
    a = np.linspace(0, 5 * TAU, 36)
    parts.append(sweep(np.stack([4.6 + np.cos(a) * 0.55 + a * 0.02, -5.2 + np.sin(a) * 0.55 - a * 0.02, 9.6 + a * 0.13], -1), 0.11, 3, "metal", caps=(False, False)).paint("#aab0c8"))
    return occlude(merge(parts), 0.55, 3.0, 16, ground=0.0).object("den_chair")


# ================================================================================= writing things


@asset(960, zoom=0.95)
def den_quill():
    """A quill that comes down like an arrow and stays in the floor. The tip is at z = 0; 27 high, its feather 3.4 wide."""
    rng = np.random.default_rng(7)
    tall = 27.0
    line = curve([(0, 0, 0), (0, 0, 7), (0.05, 0.05, 15), (0.35, 0.2, 22), (1.3, 0.7, tall)], 24)
    t = np.linspace(0, 1, 24)
    r = np.interp(t, (0, 0.035, 0.12, 0.3, 0.65, 1), (0.05, 0.3, 0.52, 0.48, 0.26, 0.05))
    shaft = sweep(line, r, 7, "skin", caps=(False, False))
    shaft.paint(lambda p, n: blend(blend(lin("#c8a468"), lin("#fff0cc"), 0.5 + 0.5 * n[:, 0]), lin(INK_DEEP), step(3.4, 2.4, p[:, 2] + 0.6 * fnoise(p, 0.8, 2, 2))))
    parts = [shaft]
    rows = 30
    v = np.linspace(0.27, 0.995, rows)
    root = np.stack([np.interp(v, t, line[:, k]) for k in range(3)], -1)
    q = (v - v[0]) / (v[-1] - v[0])
    for side in (-1, 1):
        full = (1.62 if side > 0 else 1.5) * np.sin(np.pi * np.clip(0.10 + 0.84 * q, 0, 1)) ** 0.5
        torn = np.ones(rows)
        for at in rng.choice(np.arange(5, rows - 3), 3, replace=False):
            torn[at], torn[at + 1] = 0.6, 0.88
        columns = np.array((0.0, 0.2, 0.55, 1.0))
        reach = (full * torn)[:, None] * columns[None]
        p = root[:, None] + np.stack([side * reach, 0.12 * reach**1.4 + 0.02, 0.6 * reach], -1)
        # White, blue at the ends: it has been in his glass.
        tone = blend(lin("#c8d0f0"), lin("#fffaf0"), 0.3 + 0.5 * columns[None] + 0.2 * np.sin(np.arange(rows) * 2.2)[:, None])
        tone = blend(tone, lin("#3f5cff"), step(0.62, 1.0, q[:, None] + 0.35 * (columns[None] - 0.5)) * 0.85)
        parts.append(lattice(p, "petal", False, 180, tone))
    for i in range(6):
        z = 0.262 + 0.012 * i
        at = np.array([np.interp(z, t, line[:, k]) for k in range(3)])
        side = -1 if i % 2 else 1
        tip = at + (side * rng.uniform(0.9, 1.4), rng.uniform(-0.6, 0.5), rng.uniform(-0.9, 0.1))
        parts.append(sweep(curve([at, (at + tip) / 2 + (0, 0, 0.5), tip], 5), (0.1, 0.3, 0.4, 0.26, 0.03), 4, "petal", squash=0.3).paint("#eef0ff"))
    # A steel nib in front.
    face = []
    for z, w in ((0.0, 0.05), (0.6, 0.34), (1.7, 0.72), (3.0, 0.82), (4.0, 0.62)):
        a = np.linspace(-1.25, 1.25, 7)
        face.append(np.stack([np.sin(a) * w, -0.2 - np.cos(a) * w * 0.5, np.full(7, z)], -1))
    parts.append(lattice(np.stack(face), "metal", False, 180).facing((0, -1, 0)).paint(lambda p, n: blend(lin("#8a90a8"), lin("#eef2ff"), 0.5 + 0.5 * n[:, 0])))
    return merge(parts).object("den_quill")


@asset(1250)
def den_parcel():
    """A parcel, a good 3 in every direction, tied by somebody with too much string. Its middle is the origin."""
    n = 7
    u = np.linspace(-1, 1, n)
    parts = []
    size = np.array((1.62, 1.3, 1.36))
    for axis in range(3):
        for s in (-1, 1):
            i, j = (axis + 1) % 3, (axis + 2) % 3
            p = np.zeros((n, n, 3))
            p[..., i], p[..., j] = np.meshgrid(u, u)
            p[..., axis] = s
            # Not one edge is straight any more.
            flat = p.reshape(-1, 3)
            r = np.linalg.norm(flat, ord=6, axis=1, keepdims=True)
            flat = flat / r * size
            flat *= 1 + 0.05 * fnoise(flat, 0.9, 2, 3)[:, None]
            crease = np.abs(np.sin(flat[:, 0] * 2.1 + flat[:, 2] * 3.1 + 2 * fnoise(flat, 0.8, 2, 7)))
            tone = blend(lin("#a87440"), lin("#dcac6c"), 0.25 + 0.75 * crease)
            parts.append(lattice(flat.reshape(n, n, 3), "cloth", False, 180, tone.reshape(n, n, 3)).outward((0, 0, 0)))
    box_ = merge(parts).smooth(50)
    parts = [box_]
    for axis, other in ((0, 2), (1, 2), (0, 1)):
        a = np.arange(23) / 22 * TAU
        q = np.zeros((23, 3))
        q[:, axis], q[:, other] = np.cos(a), np.sin(a)
        q = q / np.linalg.norm(q, ord=6, axis=1, keepdims=True) * size * 1.045
        parts.append(rope(q, 0.1, 4, "#f0dcb0", 0.4))
    top = size[2] * 1.08
    for s in (-1, 1):
        loop = curve([(0, 0, top), (s * 0.7, -0.3, top + 0.55), (s * 1.15, -0.2, top + 0.2), (s * 0.6, 0.1, top + 0.05), (0, 0, top)], 9)
        parts.append(sweep(loop, 0.09, 3, "cloth", caps=(False, False)).paint("#f0dcb0"))
    parts.append(seal_face((0.62, -size[1] * 1.09, -0.5), 0.52, 0))
    stamp = np.array([[(-1.15, -1.375, 0.35), (-0.35, -1.38, 0.35)], [(-1.15, -1.36, 1.05), (-0.35, -1.365, 1.05)]])
    parts.append(lattice(stamp, "skin", False).facing((0, -1, 0)).paint("#3a62a8"))
    return occlude(merge(parts), 0.4, 0.9, 16).object("den_parcel")


@asset(1300)
def den_blotlet():
    """One of his little blots: a drop of ink with eyes, a grin and two feet. Its middle is the origin, its radius 1.75."""
    clay = Clay((-2.4, -2.4, -2.2), (2.4, 2.4, 3.4), 0.085)
    clay.add(ball((0, 0, -0.1), (1.72, 1.62, 1.6)), 0.3)
    clay.add(path([(0, 0.05, 1.0), (0.1, 0.05, 1.8), (0.42, 0.0, 2.35), (0.8, -0.05, 2.3)], (0.75, 0.4, 0.2, 0.17)), 0.5)
    for a in (0.6, 2.5, 3.9, 5.4):
        clay.add(ball((math.cos(a) * 1.5, math.sin(a) * 1.4, -0.5 - 0.2 * math.sin(a * 3)), 0.42), 0.4)
    for s in (-1, 1):
        clay.add(ball((s * 0.78, -0.45, -1.62), (0.52, 0.78, 0.3)), 0.12)
        clay.add(path([(s * 1.5, -0.2, 0.0), (s * 2.0, -0.55, 0.35), (s * 2.05, -0.75, 0.75)], (0.3, 0.2, 0.24)), 0.2)
    # The mouth is wide open.
    clay.cut(ball((0, -1.62, -0.55), (0.72, 0.5, 0.36)), 0.12)
    body = clay.keep(low=-1.85, k=0.08).body()
    edge = body.ridges(16)

    def ink(p, n):
        c = blend(lin(INK_DEEP), lin("#2c3cc0"), np.clip(0.3 + 0.5 * n[:, 2] + 0.25 * edge, 0, 1))
        mouth = step(0.92, 0.72, np.sqrt((p[:, 0] / 0.78) ** 2 + ((p[:, 2] + 0.55) / 0.42) ** 2)) * step(-1.0, -1.25, p[:, 1])
        return blend(c, lin("#e0486c"), mouth)

    parts = [body.paint(ink).reduce(640, "glass", symmetric=False)]
    for s in (-1, 1):
        at = np.array((s * 0.58, -1.28, 0.62))
        look = np.array((s * 0.06, -1.0, 0.12))
        look /= np.linalg.norm(look)
        size = 0.56 if s > 0 else 0.5
        parts.append(orb(at, size, "tooth", "#fffaf0", 12, 8))
        parts.append(orb(at + look * size * 0.55, size * 0.6, "tooth", "#120c1c", 10, 7))
        parts.append(orb(at + look * size + np.array((0.32, 0, 0.42)) * size, size * 0.2, "glow", lin("#ffffff") * 0.6, 6, 4))
        # Brows: he wants to look dangerous.
        parts.append(sweep([(s * 0.18, -1.62, 1.12), (s * 0.55, -1.66, 1.3), (s * 1.0, -1.42, 1.42)], (0.1, 0.13, 0.07), 5, "skin").paint(INK_DEEP))
    for x in (-0.3, 0.28):
        parts.append(slab(np.array([(-0.13, 0.0), (0.02, -0.26), (0.13, 0.0)]), 0.08, "tooth").moved((x, -1.52, -0.3)).paint(WHITE))
    return occlude(merge(parts), 0.35, 0.8, 16).object("den_blotlet")


@asset(1050)
def den_cheese():
    """A wheel of cheese, 11 wide. Somebody has cut a piece out of it, and inside there is ink."""
    r, h, cut = 5.4, 4.2, 0.62
    n = 40
    a = np.linspace(-np.pi / 2 + cut, TAU - np.pi / 2 - cut, n)
    profile = [(r - 0.7, 0.0), (r - 0.12, 0.35), (r, 1.0), (r, h - 1.0), (r - 0.12, h - 0.35), (r - 0.7, h)]
    rows = np.stack([np.stack([np.cos(a) * q, np.sin(a) * q, np.full(n, z)], -1) for q, z in profile])
    rind = lattice(rows, "skin", False, 60).outward((0, 0, h / 2))
    rind.paint(lambda p, m: blend(lin("#a8441c"), lin("#f0a03c"), 0.45 + 0.35 * m[:, 2] + 0.25 * fnoise(p, 0.7, 2, 1)))
    parts = [rind]
    parts.append(fan(rows[-1], "skin", (0, 0, h)).facing((0, 0, 1)).paint(lambda p, m: blend(lin("#c8641c"), lin("#ffc05c"), 0.6 + 0.3 * fnoise(p, 0.6, 2, 3))))
    for end, s in ((0, 1), (n - 1, -1)):
        q = a[end]
        d, side = np.array((math.cos(q), math.sin(q), 0)), np.array((-math.sin(q), math.cos(q), 0)) * -s
        face = [d * w + (0, 0, z) for w, z in [(0, 0), *profile, (0, h)]]
        parts.append(fan(np.array(face), "skin").facing(side).paint(lambda p, m: blend(lin("#f0b848"), lin("#fff0b0"), 0.55 + 0.45 * fnoise(p, 0.8, 2, 5))))
        # Holes, full to the brim.
        for w, z, size in ((1.5, 2.9, 0.5), (2.8, 1.4, 0.72), (4.1, 2.8, 0.55), (4.3, 1.0, 0.34), (2.5, 3.3, 0.3)):
            at = d * w + (0, 0, z) + side * 0.03
            up = np.array((0, 0, 1.0))
            t = np.arange(12) / 12 * TAU
            hole = at + (np.cos(t)[:, None] * d + np.sin(t)[:, None] * up) * size
            parts.append(fan(hole, "skin").facing(side).paint("#8a4a18"))
            pool = at + side * 0.03 + (np.cos(t)[:, None] * d * 0.86 + np.minimum(np.sin(t) * 0.86, 0.12)[:, None] * up) * size
            parts.append(fan(pool, "glass").facing(side).paint(INK))
            if size > 0.5:
                parts.append(sweep([at + side * 0.06 - up * size * 0.6, at + side * 0.12 - up * size * 1.4, at + side * 0.1 - up * (size * 1.4 + 0.5)], (0.13, 0.09, 0.16), 5, "glass").paint(INK))
    # The lid of an inkwell on top of it.
    parts.append(golden([(1.5, h), (1.6, h + 0.3), (1.35, h + 0.5), (1.3, h + 0.9), (0.9, h + 1.3), (0.35, h + 1.5), (0.3, h + 1.8), (0.55, h + 2.2), (0.3, h + 2.6), (0.0, h + 2.65)], 16))
    return occlude(merge(parts), 0.45, 1.6, 16, ground=0.0).object("den_cheese")


SPINES = ("#a8323c", "#2f5a8c", "#3c7a5a", "#8a5a2c", "#5c3c7c", "#c07a2a", "#2c4a4a", "#7a2c4c")


def book(wide, deep, thick, tone, turn=0.0, at=(0, 0, 0), stain=0.0, cover="skin"):
    """A closed book that lies on its back; its spine looks to -Y."""
    c = lin(tone)
    parts = []
    for z in (0.0, thick - 0.16):
        parts.append(box((wide, deep, 0.16), cover, 0.05, (0, 0, z + 0.08)).paint(c))
    a = np.linspace(-np.pi / 2, np.pi / 2, 6)
    spine = np.stack([np.stack([np.full(6, x), -deep / 2 - np.cos(a) * 0.22, thick / 2 + np.sin(a) * thick / 2], -1) for x in (-wide / 2, wide / 2)])
    parts.append(lattice(spine, cover, False, 60).facing((0, -1, 0)).paint(c * 0.92))
    for x in (-0.34, 0.34):
        band = np.stack([np.stack([np.full(6, wide * x + e), -deep / 2 - np.cos(a) * 0.29, thick / 2 + np.sin(a) * thick * 0.53], -1) for e in (-0.09, 0.09)])
        parts.append(lattice(band, "gold", False, 60).facing((0, -1, 0)).paint(BRASS[2]))
    pages = box((wide - 0.3, deep - 0.24, thick - 0.32), "skin" if cover == "cloth" else "cloth", 0.0, (0, -0.06, thick / 2))
    pages.paint(lambda p, n: blend(lin("#c8a870"), lin("#fff0cc"), 0.5 + 0.5 * np.sin(p[:, 2] * 40)))
    parts.append(pages)
    out = merge(parts).moved(at, (0, 0, turn))
    if stain:
        out.shade(lambda p, n: blend(np.ones((len(p), 3)), lin(INK) * 0.5, step(0.2, 0.34, fnoise(p, 0.3, 2, stain)) * 0.9))
    return out


@asset(1800, zoom=1.0)
def den_pile():
    """A tower of books, 18.4 high and 4 to 5 wide, that nobody ought to touch. A cup on top."""
    rng = np.random.default_rng(14)
    parts, z = [], 0.0
    i = 0
    while z < 17.0:
        thick = min(rng.uniform(1.0, 1.9), 17.6 - z)
        wide, deep = rng.uniform(4.2, 5.2), rng.uniform(3.5, 4.1)
        parts.append(book(wide, deep, thick, SPINES[(i * 3) % 8], rng.uniform(-0.35, 0.35) + (np.pi if rng.random() < 0.2 else 0), (rng.uniform(-0.3, 0.3), rng.uniform(-0.25, 0.25), z), stain=i + 1 if i % 3 == 0 else 0.0))
        z += thick
        i += 1
    parts.append(golden([(0.0, z), (1.0, z), (1.2, z + 0.2), (0.7, z + 0.35), (0.9, z + 1.1), (1.15, z + 1.3), (1.05, z + 1.34), (0.0, z + 1.05)], 14))
    return occlude(merge(parts), 0.55, 1.4, 14, ground=0.0).object("den_pile")


@asset(300)
def den_book():
    """One book that lies about; white, so that it can have any colour."""
    return occlude(book(7.0, 5.2, 1.7, "#f0f0f0", cover="cloth"), 0.4, 1.0, 14, ground=0.0).object("den_book")


@asset(560)
def den_open():
    """An open book, face up; 9 wide."""
    parts = []
    for s in (-1, 1):
        u = np.linspace(0, 1, 8)
        rows = []
        for y in (-3.0, 3.0):
            rows.append(np.stack([s * (0.05 + 4.3 * u), np.full(8, y), 0.35 + 0.95 * np.sin(np.pi * np.clip(u * 0.72 + 0.1, 0, 1)) ** 0.8 * (1 - 0.5 * u)], -1))
        tone = np.repeat(blend(lin("#c0a478"), lin("#fff2d4"), step(0, 0.25, u))[None], 2, 0)
        parts.append(lattice(np.stack(rows), "cloth", False, 180, tone).facing((0, 0, 1)))
        for y, way in ((-3.0, -1), (3.0, 1)):
            q = np.concatenate([rows[0 if y < 0 else 1], [(s * 4.35, y, 0.12), (s * 0.05, y, 0.12)]])
            parts.append(fan(q, "cloth").facing((0, way, 0)).paint("#d8bc88"))
        side = np.array([[(s * 4.35, -3, 0.12), (s * 4.35, 3, 0.12)], [rows[0][-1], rows[1][-1]]])
        parts.append(lattice(side, "cloth", False).facing((s, 0, 0)).paint("#e0c898"))
        parts.append(box((4.7, 6.5, 0.14), "skin", 0.04, (s * 2.4, 0, 0.07)).paint("#7a2c3c"))
        for i in range(6):
            y = 2.2 - i * 0.82
            line = [(s * (0.7 + 3.2 * k / 5), y + (0.09 if k % 2 else -0.06), 0.0) for k in range(6)]
            line = [(x, q, float(np.interp(abs(x) - 0.05, 4.3 * u, rows[0][:, 2])) + 0.03) for x, q, _ in line]
            parts.append(sweep(line, 0.08, 3, "skin", caps=(False, False)).paint(INK))
    return merge(parts).object("den_open")


@asset(240)
def den_letter():
    """A fat envelope with a seal, 5 wide, a little open."""
    w, h, d = 2.5, 1.65, 0.34
    parts = [box((2 * w, d, 2 * h), "cloth", 0.1).paint(lambda p, n: blend(lin("#d8bc84"), lin("#fff0cc"), 0.5 + 0.4 * n[:, 2] - 0.3 * n[:, 1]))]
    flap = np.array([(-w, -d / 2 - 0.02, h), (w, -d / 2 - 0.02, h), (0.0, -d / 2 - 0.22, -0.35)])
    parts.append(fan(flap, "cloth").facing((0, -1, 0)).paint("#e8d0a0"))
    for s in (-1, 1):
        parts.append(sweep([(s * w, -d / 2 - 0.02, -h), (s * 0.35, -d / 2 - 0.03, -0.1)], 0.035, 3, "cloth", caps=(False, False)).paint("#a88450"))
    parts.append(seal_face((0, -d / 2 - 0.16, -0.25), 0.5, 0))
    return merge(parts).object("den_letter")


@asset(2200, ground=False)
def den_tap():
    """A tap of brass as large as a horse. The water, or whatever, comes out at the origin and falls."""
    line = curve([(0, 5.6, 4.6), (0, 3.0, 4.7), (0, 1.0, 4.4), (0, 0.1, 3.0), (0, 0, 1.4), (0, 0, 0.5)], 14)
    r = np.interp(np.linspace(0, 1, 14), (0, 0.3, 0.6, 0.85, 1), (1.1, 1.15, 1.05, 0.95, 1.1))
    parts = [sweep(line, r, 14, "gold", caps=(False, False)).paint(lambda p, n: blend(lin(BRASS[0]), lin(BRASS[2]), 0.5 + 0.45 * n[:, 2] - 0.2 * n[:, 1]))]
    for z in (1.5, 0.55, 0.1):
        parts.append(hoop(1.16, 0.17, 18, z, tone=BRASS[2]))
    parts.append(lattice(np.stack([ring(1.16, 18, 0.05)[:-1], ring(0.86, 18, 0.0)[:-1], ring(0.8, 18, 0.7)[:-1]]), "gold", True, 60).paint(lambda p, n: lin(BRASS[1]) * (0.3 + 0.7 * step(0.7, 0.0, p[:, 2]))[:, None]))
    parts.append(golden([(1.2, 4.6), (1.45, 5.2), (1.4, 6.0), (0.85, 6.4), (0.62, 6.6), (0.62, 8.0), (0.0, 8.05)], 14, (0, 2.0)))
    # A handle with five arms.
    for i in range(5):
        a = i / 5 * TAU + 0.3
        c, s = math.cos(a), math.sin(a)
        parts.append(sweep([(c * 0.3, 2 + s * 0.3, 8.0), (c * 1.7, 2 + s * 1.7, 8.1), (c * 2.4, 2 + s * 2.4, 8.0)], (0.34, 0.28, 0.24), 7, "gold").paint(BRASS[1]))
        parts.append(orb((c * 2.6, 2 + s * 2.6, 8.0), 0.52, "skin", "#c83a4a", 9, 6))
    parts.append(golden([(0.75, 7.7), (0.8, 8.3), (0.4, 8.6), (0.0, 8.65)], 12, (0, 2.0)))
    parts.append(dial([(2.4, 0.0), (2.5, -0.3), (2.2, -0.6), (1.3, -0.7), (1.2, -1.0)], 22, "gold", (BRASS[0], BRASS[2], BRASS[3], BRASS[1], BRASS[1]), 45).moved((0, 5.9, 4.6)))
    for i in range(6):
        a = i / 6 * TAU
        parts.append(orb((math.cos(a) * 1.85, 5.3, 4.6 + math.sin(a) * 1.85), 0.24, "metal", "#5a5670", 6, 4))
    return occlude(merge(parts), 0.45, 1.6, 16).object("den_tap")


# ============================================================================== a school for one


@asset(500)
def den_stool():
    """A stool for somebody small and round; 3.6 high. One leg is a pencil."""
    parts = [turned_shape([(0.0, 3.0), (1.9, 3.0), (2.15, 3.2), (2.15, 3.42), (1.95, 3.6), (0.0, 3.62)], 18, "wood", (WOOD[0], WOOD[0], WOOD[1], WOOD[2], WOOD[2], WOOD[1]), 40)]
    for i in range(3):
        a = i / 3 * TAU + 0.5
        c, s = math.cos(a), math.sin(a)
        if i == 0:
            parts.append(sweep([(c * 1.2, s * 1.2, 3.1), (c * 1.85, s * 1.85, 0.7)], 0.3, 6, "skin", caps=(False, False), angle=40).paint("#e8a830"))
            parts.append(sweep([(c * 1.85, s * 1.85, 0.7), (c * 2.0, s * 2.0, 0.12)], (0.3, 0.08), 6, "wood", caps=(False, False)).paint("#f0c890"))
            parts.append(sweep([(c * 1.97, s * 1.97, 0.22), (c * 2.03, s * 2.03, 0.0)], (0.1, 0.02), 6, "skin", caps=(False, False)).paint(INK_DEEP))
        else:
            parts.append(sweep([(c * 1.2, s * 1.2, 3.1), (c * 1.7, s * 1.7, 1.5), (c * 2.0, s * 2.0, 0.0)], (0.3, 0.24, 0.3), 8, "wood").paint(WOOD[1]))
    parts.append(hoop(1.45, 0.12, 18, 1.5, mat="wood", tone=WOOD[1]))
    return occlude(merge(parts), 0.45, 1.2, 14, ground=0.0).object("den_stool")


@asset(520)
def den_pencil():
    """A stub of a pencil, 4.6 long. It has been chewed, and it lies along X with its tip to the left."""
    n = 24
    a = np.arange(n) / n * TAU
    flat = np.cos(np.pi / 6) / np.cos((a + np.pi / 6) % (np.pi / 3) - np.pi / 6)
    r = 0.62
    blue = lin("#2f55c8")
    rows, tone = [], []
    cut = -1.0 + 0.26 * flat * 4 - 0.9
    for x in (2.3, 1.4, 0.2, -0.6):
        chew = 1 - (0.13 * np.clip(around(a, 5, x), 0, 1) if x > 1 else 0)
        rows.append(np.stack([np.full(n, x), np.cos(a) * r * flat * chew, np.sin(a) * r * flat * chew], -1))
        tone.append(np.tile(blue * (0.7 if x > 1 else 1.0), (n, 1)))
    rows.append(np.stack([cut, np.cos(a) * r * flat, np.sin(a) * r * flat], -1))
    tone.append(np.tile(blue, (n, 1)))
    rows.append(rows[-1].copy())
    tone.append(np.tile(lin("#f4d09a"), (n, 1)))
    for x, w, c in ((-1.7, 0.22, "#e8bc80"), (-1.7, 0.22, INK), (-2.3, 0.05, INK)):
        rows.append(np.stack([np.full(n, x), np.cos(a) * w, np.sin(a) * w], -1))
        tone.append(np.tile(lin(c), (n, 1)))
    parts = [lattice(np.stack(rows), "skin", True, 35, np.stack(tone)).outward()]
    parts.append(fan(rows[0], "wood").facing((1, 0, 0)).paint("#e0b478"))
    parts.append(fan(np.stack([np.full(10, 2.32), np.cos(np.arange(10) / 10 * TAU) * 0.2, np.sin(np.arange(10) / 10 * TAU) * 0.2], -1), "skin").facing((1, 0, 0)).paint(INK_DEEP))
    return merge(parts).moved((0, 0, 0.56)).object("den_pencil")


@asset(950)
def den_lamp():
    """A desk lamp with a broken neck, mended with a ribbon. It still gives light; 7 high."""
    green, light = lin("#2f6a5c"), lin("#6ac8a8")
    parts = [golden([(0.0, 0.0), (2.0, 0.0), (2.1, 0.3), (1.5, 0.6), (0.5, 0.8), (0.4, 1.1)], 18)]
    parts.append(sweep(curve([(0, 0, 0.9), (0.2, 0, 2.6), (0.9, 0, 4.4)], 7), 0.26, 8, "gold", caps=(False, True)).paint(BRASS[1]))
    parts.append(sweep(curve([(0.9, 0, 4.3), (0.2, 0, 5.6), (-1.5, 0, 6.3)], 7), 0.26, 8, "gold", caps=(True, True)).paint(BRASS[1]))
    # The ribbon.
    parts.append(sweep([(0.5, 0, 3.7), (0.95, 0, 4.3), (0.7, 0, 5.0)], (0.38, 0.5, 0.36), 8, "cloth").paint("#e0485c"))
    for s in (-1, 1):
        parts.append(sweep(curve([(0.95, -0.3, 4.35), (1.3 + 0.2 * s, -0.9, 4.75 + 0.4 * s), (1.9, -1.2, 4.35 + 0.7 * s), (1.0, -0.4, 4.35)], 9), (0.06, 0.2, 0.26, 0.28, 0.28, 0.26, 0.2, 0.12, 0.06), 4, "cloth", squash=0.4).paint("#f06878"))
    shade = turned_shape([(0.35, 0.0), (0.6, -0.15), (1.1, -0.9), (2.1, -2.0), (2.25, -2.1), (2.05, -2.0), (1.0, -0.9), (0.5, -0.3)], 20, "skin", ("#ffffff",) * 8, 60)
    shade.paint(lambda p, n: blend(green * 0.6, light, np.clip(0.5 + 0.5 * n[:, 2], 0, 1)))
    parts.append(shade.moved((-1.5, 0, 6.5), (0, 0.35, 0)))
    parts.append(orb((-1.05, 0, 5.3), 0.62, "glow", lin("#ffd070") * 0.8, 10, 7))
    return occlude(merge(parts), 0.4, 1.2, 14, ground=0.0).object("den_lamp")


@asset(640)
def den_primer():
    """A primer, open at its first page and never any further: the bookmark lies there. 6 wide; one large A."""
    parts = []
    for s in (-1, 1):
        u = np.linspace(0, 1, 7)
        thick = 0.18 if s < 0 else 0.62
        z = thick * (0.35 + 0.65 * np.sin(np.pi * np.clip(u * 0.62 + 0.18, 0, 1)))
        rows = np.stack([np.stack([s * (0.04 + 2.9 * u), np.full(7, y), z + 0.1], -1) for y in (-2.0, 2.0)])
        parts.append(lattice(rows, "cloth", False, 180, np.repeat(blend(lin("#c8ac80"), lin("#fff6de"), step(0, 0.2, u))[None], 2, 0)).facing((0, 0, 1)))
        for k, way in ((0, -1), (1, 1)):
            parts.append(fan(np.concatenate([rows[k], [(s * 2.94, rows[k][0][1], 0.08), (s * 0.04, rows[k][0][1], 0.08)]]), "cloth").facing((0, way, 0)).paint("#d8c090"))
        parts.append(lattice(np.array([[(s * 2.94, -2, 0.08), (s * 2.94, 2, 0.08)], [rows[0][-1], rows[1][-1]]]), "cloth", False).facing((s, 0, 0)).paint("#e4cc9c"))
        parts.append(box((3.2, 4.4, 0.12), "skin", 0.04, (s * 1.62, 0, 0.06)).paint("#c8384a"))
    top = 0.78
    for stroke, w in (([(-2.35, -1.15), (-1.55, 1.25)], 0.17), ([(-1.55, 1.25), (-0.75, -1.15)], 0.17), ([(-2.0, -0.3), (-1.1, -0.3)], 0.13)):
        parts.append(sweep([(x, y, 0.37) for x, y in stroke], w, 5, "skin", squash=0.35).paint("#c8283c"))
    # An apple to go with it.
    apple = orb((1.6, 0.35, top - 0.05), 0.72, "skin", "#d8382c", 12, 7, 0.22)
    parts.append(apple)
    parts.append(sweep([(1.6, 1.0, top + 0.02), (1.72, 1.4, top + 0.02)], 0.06, 4, "skin").paint("#5a3420"))
    parts.append(orb((1.95, 1.3, top), 0.24, "skin", "#4a9a4c", 7, 4, 0.3))
    for y in (-0.85, -1.25):
        parts.append(sweep([(0.7 + 2.0 * k / 8, y + (0.07 if k % 2 else -0.05), top - 0.08) for k in range(9)], 0.05, 3, "skin", caps=(False, False)).paint(INK))
    ribbon = curve([(0.05, 2.0, 0.62), (0.1, 0.0, 0.5), (0.05, -2.1, 0.5), (0.3, -2.9, 0.16), (0.1, -3.8, 0.1)], 14)
    parts.append(sweep(ribbon, 0.2, 4, "cloth", squash=0.12, up=(0, 0, 1)).paint("#3a5cc8"))
    return occlude(merge(parts), 0.4, 0.8, 14, ground=0.0).object("den_primer")


if __name__ == "__main__":
    run("den", ASSETS, 6)

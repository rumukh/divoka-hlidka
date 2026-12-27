"""The rooms and gardens of the flying palace: hedges, curlers, wigs, mirrors, towers -> public/models/court.glb

    blender.exe --background --factory-startup --python tools/blender/court.py
    ... --python tools/blender/court.py -- --only wig,tower_a     previews of some assets only

The kit lives in cave.py; the palace itself is in storm.py, whose colours are used here, too. Things that stand at
a wall look along -Y. What hurts (`topiary`, `column`, `turret`) is a post of radius 1 with its middle at z = 0;
`curler` lies along X in a ball of radius 1; `garland` hangs along X, 0.9 high and low.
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


WINE, WINE_LIGHT, WINE_DARK = "#8a1a40", "#c22f5c", "#4d0f28"
PINK, ROSE, CREAM, WHITE = "#e3b3ae", "#f5d9c8", "#f4e3c4", "#fff6ea"
PLUM, PLUM_LIGHT = "#7d3350", "#a54a66"
BRASS = ("#a8702c", "#e0a040", "#ffd36b", "#fff0b8")
PANE = ("#ff9e36", "#fff0ae")


def ring(radius, count, z=0.0, axis="z", at=(0, 0, 0)):
    a = np.linspace(0, TAU, count + 1)
    c, s, o = np.cos(a) * radius, np.sin(a) * radius, np.full(count + 1, float(z))
    p = {"z": (c, s, o), "y": (c, o, s), "x": (o, c, s)}[axis]
    return np.stack(p, -1) + np.asarray(at, float)


def hoop(radius, thick, count, z=0.0, axis="z", at=(0, 0, 0), sides=5, mat="gold", tone=BRASS[1]):
    return sweep(ring(radius, count, z, axis, at), thick, sides, mat, caps=(False, False)).paint(tone)


def golden(profile, sides=16, at=(0, 0), angle=45):
    """Turned brass: lighter where it is wide."""
    wide = max(r for r, _ in profile)
    return turned_shape(profile, sides, "gold", [BRASS[1] if r < wide * 0.8 else BRASS[2] for r, _ in profile], angle, at)


def bow(at, size=0.5, tone=WINE_LIGHT, turn=0.0):
    """A ribbon with two loops, seen from -Y."""
    parts = []
    for s in (-1, 1):
        loop = [(0, 0), (s * 0.55, 0.34), (s * 0.95, 0.30), (s * 0.98, -0.18), (s * 0.55, -0.26)]
        q = np.array([(x, -0.05 - 0.12 * abs(x), z) for x, z in loop]) * size
        parts.append(fan(q, "cloth", (s * 0.6 * size, -0.22 * size, 0.04 * size)).facing((0, -1, 0)).paint(tone))
        tail = np.array([(0, 0, 0), (s * 0.16, -0.04, -0.1), (s * 0.55, -0.08, -1.0), (s * 0.22, -0.08, -0.92)]) * size
        parts.append(fan(tail, "cloth").facing((0, -1, 0)).paint(WINE))
    parts.append(orb((0, -0.12 * size, 0), 0.2 * size, "cloth", ROSE, 7, 5))
    return merge(parts).moved(at, (0, 0, turn))


def profile_head(mat, tone, size=1.0):
    """The Countess: head, high hair, tiara and the long nose. About 4.4 high, looks along -Y."""
    clay = Clay((-1.6, -3.4, -0.2), (1.6, 1.8, 5.2), 0.09)
    clay.add(ball((0, 0, 0.6), (1.35, 1.0, 0.75)), 0.2)
    clay.add(path([(0, 0, 0.8), (0, 0, 1.6)], (0.5, 0.42)), 0.2)
    clay.add(ball((0, -0.05, 2.1), (0.88, 0.92, 0.84)), 0.15)
    clay.add(cone((0, -0.7, 2.05), (0, -3.2, 1.75), 0.20, 0.05), 0.12)
    for s in (-1, 1):
        clay.add(ball((s * 0.46, -0.62, 2.35), 0.34), 0.05)
        clay.add(ball((s * 0.72, 0.3, 2.9), (0.52, 0.6, 0.6)), 0.12)
    for z, r in ((3.0, 0.92), (3.7, 0.78), (4.25, 0.55)):
        clay.add(ball((0, 0.25, z), (r, r, r * 0.72)), 0.10)
    body = clay.keep(low=0.0, k=0.05).body(1)
    edge = body.ridges(16)
    base = lin(tone)
    body.paint(lambda p, n: base[None, :] * (0.55 + 0.55 * step(-0.6, 0.6, edge) + 0.25 * np.clip(n[:, 2], 0, 1))[:, None])
    parts = [body.reduce(900, mat)]
    for i in range(5):
        a = math.radians(-90 + (i - 2) * 24)
        h = 0.95 - 0.22 * abs(i - 2)
        p = np.array((math.cos(a) * 0.95, math.sin(a) * 0.95 + 0.2, 2.86))
        parts.append(sweep([p, p + (0, 0, h)], [0.16, 0.03], 4, "gold").paint(BRASS[2]))
        parts.append(orb(p + (0, 0, h + 0.08), 0.13, "crystal", "#ff5a7a", 6, 4))
    return merge(parts).moved(scale=size)


# ======================================================================================== garden


@asset(3000, zoom=1.2)
def topiary():
    """A hedge cut like a screw, 26 high; on top of it (z = 8.6) the head of the owner, at its foot a golden pot."""
    rows, sides = 46, 12
    a = np.arange(sides) / sides * TAU
    z = np.linspace(-9.6, 8.8, rows)
    grooves = 1 - 0.30 * np.abs(np.sin((a[None, :] - z[:, None] * 0.9) * 0.5)) ** 7
    rough = np.array([[fnoise(np.array([[math.cos(t) * 1.6, math.sin(t) * 1.6, q]]), 1.9, 2, 3)[0] for t in a] for q in z])
    r = 0.93 * grooves * (1 + 0.10 * rough)
    p = np.stack([np.cos(a)[None, :] * r, np.sin(a)[None, :] * r, np.repeat(z[:, None], sides, 1)], -1)
    dark, light = lin("#2c6a4c"), lin("#8fc872")
    k = np.clip((grooves - 0.7) / 0.3 * 0.75 + 0.35 * rough, 0, 1)[..., None]
    parts = [lattice(p, "cloth", True, 70, dark * (1 - k) + light * k)]
    rng = np.random.default_rng(3)
    for i in range(34):
        q, t = rng.uniform(-9, 8.4), rng.uniform(0, TAU)
        if abs(math.sin((t - q * 0.9) * 0.5)) > 0.9:
            continue
        at = np.array((math.cos(t) * 0.93, math.sin(t) * 0.93, q))
        parts.append(orb(at, 0.17, "petal", ("#ff7aa8", "#ffd1e2", "#ff4a7a")[i % 3], 6, 4, 0.8))
    parts.append(golden([(0.7, -13), (1.0, -12.9), (0.75, -12.4), (0.9, -11.6), (1.3, -10.2), (1.42, -9.5), (1.2, -9.5), (0.9, -9.7)], 16))
    parts.append(profile_head("cloth", "#6fb064", 1.0).moved((0, 0, 8.7)))
    return merge(parts).object("topiary")


@asset(1000)
def hedge():
    """A piece of clipped hedge, 8 long, 3.4 high, with balls on it and roses in front."""
    clay = Clay((-4.4, -1.4, -0.1), (4.4, 1.4, 5.2), 0.14)
    clay.add(block((0, 0, 1.6), (8.0, 1.9, 3.3), 0.3), 0.1)
    for x in (-3.2, 0, 3.2):
        clay.add(ball((x, 0, 4.0), 0.92), 0.12)
    body = clay.keep(low=0.0, k=0.05).body(1)
    body.push(0.16 * fnoise(body.v, 1.4, 3, 5))
    edge = body.ridges(14)
    body.paint(lambda p, n: blend(blend(lin("#245a48"), lin("#7ab868"), 0.5 + 0.6 * fnoise(p, 1.1, 3, 2) + 0.2 * n[:, 2]), lin("#16382e"), 0.7 * step(0.0, 0.8, -edge)))
    parts = [body.reduce(520, "cloth")]
    rng = np.random.default_rng(6)
    for i in range(16):
        x, z = rng.uniform(-3.8, 3.8), rng.uniform(0.5, 3.1)
        parts.append(orb((x, -1.08, z), rng.uniform(0.18, 0.27), "petal", ("#ff7aa8", "#ffd1e2", "#ff4a7a", "#fff0f4")[i % 4], 7, 4, 0.8))
    return occlude(merge(parts), 0.4, 1.0, 12, ground=0.0).object("hedge")


# ================================================================================== dressing room


@asset(2250, zoom=1.2, ground=False)
def curler():
    """A curler as large as a barrel: a net of pink rings with bristles, a pin through it."""
    parts = []
    for i in range(9):
        x = -0.92 + i * 0.23
        parts.append(hoop(0.80, 0.055, 18, x, "x", sides=4, mat="skin", tone=("#ff9ac4", "#ffc4dc")[i % 2]))
    for i in range(12):
        a = i / 12 * TAU
        c, s = math.cos(a) * 0.80, math.sin(a) * 0.80
        parts.append(sweep([(-0.95, c, s), (0.95, c, s)], 0.045, 4, "skin", caps=(False, False)).paint("#ff7ab0"))
        for k in range(5):
            x = -0.8 + k * 0.4 + (0.2 if i % 2 else 0)
            if x < 0.95:
                parts.append(sweep([(x, c, s), (x, c * 1.24, s * 1.24)], [0.04, 0.015], 3, "skin", caps=(False, False)).paint(WHITE))
    parts.append(turned_shape([(0.62, -0.96), (0.62, 0.96)], 14, "skin", (PLUM, PLUM_LIGHT), 180).moved(rotation=(0, np.pi / 2, 0)))
    for x in (-0.96, 0.96):
        parts.append(hoop(0.84, 0.10, 18, x, "x", sides=5, mat="gold", tone=BRASS[2]))
    parts.append(sweep([(-1.25, 0.2, 0.1), (1.3, -0.1, -0.1)], 0.07, 5, "metal").paint("#e8e2f4"))
    parts += [orb((s * 1.3, 0.05 - s * 0.15, -s * 0.1), 0.16, "crystal", "#ff5a7a", 7, 5) for s in (-1, 1)]
    return merge(parts).object("curler")


@asset(1200)
def dryer():
    """A hair dryer on a stand; its mouth (radius 1.35) is at (0, -2.6, 0), it blows along -Y."""
    bell = turned_shape([(1.35, -2.6), (1.45, -2.45), (1.15, -1.7), (1.05, -0.9), (1.5, -0.2), (1.85, 0.7), (1.7, 1.6), (1.05, 2.2), (0.0, 2.4)], 18, "skin", ("#ffd1e2", "#ffd1e2", "#ff9ac4", "#ff7ab0", "#ff7ab0", "#ff9ac4", "#ff9ac4", "#f06a9c", "#f06a9c"), 60)
    parts = [bell.moved(rotation=(-np.pi / 2, 0, 0))]
    parts.append(dial([(1.30, -2.5), (0.0, -2.2)], 18, "glow", (lin("#ff7a3a") * 0.5, lin("#ffd08a") * 0.9), 180))
    parts += [hoop(1.40, 0.10, 20, -2.58, "y", tone=BRASS[2]), hoop(1.62, 0.09, 20, -0.05, "y", tone=BRASS[2])]
    parts += [sweep([(-1.2, -2.62, z), (1.2, -2.62, z)], 0.05, 4, "metal", caps=(False, False)).paint("#e8e2f4") for z in (-0.5, 0, 0.5)]
    parts.append(golden([(0.0, -1.2), (0.26, -1.3), (0.20, -1.9), (0.34, -2.2), (0.18, -2.6), (0.18, -6.2), (0.34, -6.5), (1.3, -7.2), (1.45, -7.5)], 12))
    parts.append(orb((0.95, 0.6, 1.55), 0.24, "glow", lin("#7fffc8") * 0.6, 7, 5))
    return merge(parts).object("dryer")


@asset(950, zoom=1.1)
def mirror():
    """A golden frame, 6 wide and 9.6 high, with a crown and two little mosquitoes made of brass. The game fills it."""
    parts = []
    w, h = 2.5, 3.6
    line = [(w, 0.6), (w, h + 1)] + [(math.cos(a) * w, h + 1 + math.sin(a) * w) for a in np.linspace(0, np.pi, 13)] + [(-w, h + 1), (-w, 0.6), (w, 0.6)]
    line = np.array([(x, 0, z + 0.6) for x, z in line])
    parts.append(sweep(line, 0.36, 6, "gold", caps=(False, False)).paint(lambda p, n: blend(lin(BRASS[0]), lin(BRASS[3]), 0.5 - 0.6 * n[:, 1])))
    parts.append(sweep(line * (0.90, 1, 0.965) + (0, -0.2, 0.2), 0.10, 5, "gold", caps=(False, False)).paint(BRASS[2]))
    parts.append(box((6.2, 1.1, 0.9), "gold", 0.12, (0, 0, 0.45)).paint(BRASS[1]))
    top = h + 1 + w + 0.7
    for i in range(5):
        x = (i - 2) * 0.62
        tall = 1.7 - 0.36 * abs(i - 2)
        parts.append(sweep([(x, 0, top - 0.3 - abs(i - 2) * 0.24), (x * 1.18, 0, top + tall)], [0.24, 0.05], 5, "gold").paint(BRASS[2]))
        parts.append(orb((x * 1.18, 0, top + tall + 0.12), 0.18, "crystal", "#ff5a7a", 7, 5))
    for s in (-1, 1):
        at = np.array((s * 2.95, -0.2, 4.6))
        parts.append(orb(at, 0.36, "gold", BRASS[2], 8, 6))
        parts.append(sweep([at + (0, -0.2, 0), at + (-s * 0.9, -0.5, 0.35)], [0.09, 0.03], 4, "gold").paint(BRASS[3]))
        parts.append(sweep([at + (0, 0, -0.2), at + (s * 0.25, 0, -1.3)], [0.26, 0.10], 6, "gold").paint(BRASS[1]))
        parts.append(Part(np.array([at, at + (s * 1.0, 0.1, 0.9), at + (s * 1.25, 0.1, 0.3)]), [(0, 1, 2)], "gold").facing((0, -1, 0)).paint(BRASS[3]))
    return merge(parts).object("mirror")


@asset(1600)
def gown():
    """One of a hundred ball gowns, on a stand; 6.4 high."""
    n = 28
    a = np.arange(n) / n * TAU
    rows, colors = [], []
    for k, (r, z) in enumerate(((2.35, 0.25), (2.15, 1.1), (1.75, 2.1), (1.2, 3.0), (0.62, 3.7), (0.55, 3.95), (0.78, 4.6), (0.86, 5.0), (0.66, 5.2), (0.0, 5.25))):
        fold = 1 + (0.085 * np.cos(a * 9) * max(0.0, 1 - k / 4.5))
        rows.append(np.stack([np.cos(a) * r * fold, np.sin(a) * r * fold * 0.9, np.full(n, z) + (0.12 * np.cos(a * 9) if k == 0 else 0)], -1))
        stripe = np.cos(a * 9)[:, None] > 0
        colors.append(np.where(stripe, lin(WINE_LIGHT if k < 5 else WINE), lin(ROSE if k < 5 else WINE_LIGHT)))
    parts = [lattice(np.stack(rows), "cloth", True, 70, np.stack(colors))]
    for z, r in ((0.9, 2.24), (1.75, 1.95), (2.65, 1.48)):
        wave = ring(r, 36, z)
        wave[:, 2] += 0.16 * np.cos(np.linspace(0, TAU * 9, 37))
        parts.append(sweep(wave * (1, 0.92, 1), 0.11, 4, "cloth", caps=(False, False)).paint(WHITE))
    parts.append(bow((0, -0.72, 3.85), 1.05, "#ffd36b"))
    parts.append(golden([(0.16, 5.2), (0.12, 5.9), (0.26, 6.05), (0.26, 6.25), (0.0, 6.4)], 9))
    parts += [sweep([(s * 0.75, 0, 4.95), (s * 1.15, -0.1, 4.5), (s * 1.1, -0.3, 3.9)], [0.34, 0.40, 0.18], 8, "cloth").paint(WINE_LIGHT) for s in (-1, 1)]
    return occlude(merge(parts), 0.5, 1.0, 14, ground=0.0).object("gown")


@asset(1500)
def wig():
    """A wig as high as a church, on its stand; with a ship in it, for no reason. 6.6 high."""
    clay = Clay((-1.7, -1.7, 1.9), (1.7, 1.7, 6.2), 0.10)
    for z, r in ((2.9, 1.0), (3.7, 1.05), (4.5, 0.85), (5.2, 0.55)):
        clay.add(ball((0, 0.1, z), (r, r, 0.62)), 0.12)
    for i in range(12):
        t = i / 12 * TAU
        clay.add(ball((math.cos(t) * 1.05, math.sin(t) * 1.05, 2.6 + 0.35 * (i % 3)), 0.34), 0.05)
    body = clay.body(1)
    body.push(0.07 * np.sin(body.v[:, 2] * 7 + 3 * np.arctan2(body.v[:, 1], body.v[:, 0])))
    edge = body.ridges(12)
    body.paint(lambda p, n: blend(lin("#c89ac8"), lin("#fff4f8"), 0.6 + 0.7 * edge + 0.2 * n[:, 2]))
    parts = [body.reduce(700, "cloth")]
    parts.append(golden([(1.1, 0.0), (1.1, 0.16), (0.5, 0.4), (0.22, 0.7), (0.30, 1.1), (0.16, 1.4), (0.16, 1.9), (0.55, 2.2)], 14))
    parts.append(orb((0, 0, 2.45), 0.72, "skin", "#ffe4d0", 14, 9, 1.1))
    hull = sweep([(-0.8, -0.5, 5.75), (-0.4, -0.5, 5.5), (0.4, -0.5, 5.5), (0.85, -0.5, 5.8)], [0.08, 0.24, 0.24, 0.05], 6, "wood").paint("#b87848")
    sail = Part(np.array([(0, -0.52, 5.75), (0.62, -0.62, 5.95), (0, -0.52, 6.75)]), [(0, 1, 2)], "cloth").facing((0, -1, 0)).paint(WHITE)
    parts += [hull, sail, sail.moved(scale=(-0.7, 1, 0.85)).moved((0, 0, 0.9)).facing((0, -1, 0)), sweep([(0, -0.5, 5.5), (0, -0.5, 6.85)], 0.04, 4, "wood").paint("#b87848")]
    parts += [bow((0, -1.1, 3.35), 0.7), orb((0.75, -0.75, 4.2), 0.16, "crystal", "#7fd8ff", 7, 5), orb((-0.8, -0.6, 4.4), 0.16, "crystal", "#ff5a7a", 7, 5)]
    return occlude(merge(parts), 0.4, 0.8, 12, ground=0.0).object("wig")


@asset(2400)
def vanity():
    """Her dressing table, 6 wide: lamps around the mirror, bottles, a powder puff, a comb with some hair in it."""
    parts = [box((6.0, 2.0, 0.3), "wood", 0.08, (0, 0, 2.6)).paint(ROSE), box((5.6, 1.8, 0.9), "wood", 0.08, (0, 0.05, 2.0)).paint(PINK)]
    for x in (-1.85, 0, 1.85):
        parts += [box((1.6, 0.12, 0.62), "wood", 0.05, (x, -0.9, 2.02)).paint(ROSE), orb((x, -1.02, 2.02), 0.11, "gold", BRASS[2], 7, 4)]
    for x in (-2.55, 2.55):
        for y in (-0.65, 0.65):
            parts.append(golden([(0.10, 0.0), (0.20, 0.12), (0.11, 0.4), (0.24, 1.2), (0.16, 1.6)], 8, (x, y)))
    w = 1.9
    line = np.array([(math.cos(a) * w, 0.7, 5.0 + math.sin(a) * w * 1.08) for a in np.linspace(-np.pi / 2, 1.5 * np.pi, 25)])
    parts.append(sweep(line, 0.24, 6, "gold", caps=(False, False)).paint(BRASS[2]))
    glass = np.array([(math.cos(a) * w, 0.68, 5.0 + math.sin(a) * w * 1.08) for a in np.arange(24) / 24 * TAU])
    parts.append(fan(glass, "crystal", (0, 0.68, 5.0)).facing((0, -1, 0)).paint("#8f9ad8"))
    for i in range(11):
        a = np.pi * (-0.12 + 1.24 * i / 10)
        parts.append(orb((math.cos(a) * 2.3, 0.62, 5.0 + math.sin(a) * 2.42), 0.19, "glow", lin("#ffdf9a") * 1.1, 7, 5))
    for x, r, h, tone in ((-2.4, 0.30, 0.9, "#ff5a8a"), (-1.75, 0.22, 1.3, "#7fd8ff"), (2.45, 0.34, 0.8, "#b98cff"), (1.85, 0.2, 1.1, "#7fffc8")):
        parts.append(turned_shape([(r, 2.75), (r * 1.1, 2.75 + h * 0.3), (r * 0.9, 2.75 + h * 0.6), (r * 0.3, 2.75 + h * 0.7), (r * 0.3, 2.75 + h * 0.8)], 9, "crystal", (tone,) * 5, 50, (x, -0.35)))
        parts.append(orb((x, -0.35, 2.75 + h * 0.95), r * 0.42, "gold", BRASS[2], 7, 5))
    parts += [turned_shape([(0.55, 2.75), (0.6, 2.95), (0.6, 3.15), (0.5, 3.15)], 14, "gold", (BRASS[1], BRASS[2], BRASS[2], BRASS[1]), 40, (0.55, -0.5)), orb((0.55, -0.5, 3.3), 0.46, "cloth", "#ffd1e2", 12, 7, 0.75)]
    parts.append(box((1.3, 0.3, 0.1), "gold", 0.02, (-0.7, -0.6, 2.8), (0, 0, 0.3)).paint(BRASS[2]))
    parts += [box((0.05, 0.42, 0.06), "gold", 0.0, (-1.2 + k * 0.11, -0.78 + k * 0.034, 2.8), (0, 0, 0.3)).paint(BRASS[3]) for k in range(10)]
    return occlude(merge(parts), 0.5, 0.9, 14, ground=0.0).object("vanity")


# ======================================================================================== ballroom


@asset(2050, zoom=1.2)
def column():
    """A twisted marble column of radius 1, 26 high, its middle at z = 0."""
    rows, sides = 44, 16
    a = np.arange(sides) / sides * TAU
    z = np.linspace(-11.4, 11.4, rows)
    wave = np.cos((a[None, :] * 4 - z[:, None] * 0.62))
    r = 0.88 + 0.075 * wave
    p = np.stack([np.cos(a)[None, :] * r, np.sin(a)[None, :] * r, np.repeat(z[:, None], sides, 1)], -1)
    k = np.clip(0.5 + 0.5 * wave, 0, 1)[..., None]
    parts = [lattice(p, "plaster", True, 70, lin(PINK) * 0.8 * (1 - k) + lin(WHITE) * k)]
    for s in (-1, 1):
        foot = golden([(0.9, 11.2), (1.05, 11.3), (1.05, 11.6), (0.95, 11.7), (1.25, 12.1), (1.45, 12.7), (1.45, 13.0)], 16)
        parts.append(foot if s > 0 else foot.moved(rotation=(np.pi, 0, 0)))
    for q in (-5.2, 5.2):
        parts.append(golden([(0.94, q - 0.3), (1.0, q - 0.2), (1.02, q), (1.0, q + 0.2), (0.94, q + 0.3)], 16))
    return merge(parts).object("column")


@asset(1200)
def balcony():
    """A box for the audience, 9 wide; the rail is 1.9 above the floor (z = 0), it hangs at a wall behind y = 1.6."""
    n = 13
    a = np.linspace(0, np.pi, n)
    outer = np.stack([np.cos(a) * 4.5, 1.6 - np.sin(a) * 3.0, 0 * a], -1)
    parts = []
    for (k0, z0, c0), (k1, z1, c1) in zip(((0.35, -1.9, PLUM), (0.75, -1.1, PINK), (1.0, -0.2, ROSE), (1.0, 0.0, BRASS[1]), (0.97, 0.05, ROSE), (1.06, 0.8, WHITE)), ((0.75, -1.1, PINK), (1.0, -0.2, ROSE), (1.0, 0.0, BRASS[1]), (0.97, 0.05, ROSE), (1.06, 0.8, WHITE), (0.98, 1.7, ROSE))):
        low, high = [np.stack([outer[:, 0] * k, 1.6 + (outer[:, 1] - 1.6) * k, np.full(n, z)], -1) for k, z in ((k0, z0), (k1, z1))]
        tone = np.stack([np.tile(lin(c), (n, 1)) for c in (c0, c1)])
        parts.append(lattice(np.stack([low, high]), "plaster", False, 40, tone).outward((0, 1.6, 0)))
    parts.append(fan(np.concatenate([outer, [(-4.5, 1.6, 0)]]), "wood", (0, 1.0, 0.0)).facing((0, 0, 1)).paint(PLUM))
    for k, z, r in ((1.0, 1.8, 0.17), (1.03, 0.0, 0.12)):
        parts.append(sweep(np.stack([outer[:, 0] * k, 1.6 + (outer[:, 1] - 1.6) * k, np.full(n, z)], -1), r, 5, "gold").paint(BRASS[2]))
    for i in range(1, n - 1, 2):
        parts.append(bow(outer[i] * (1.05, 1.0, 1) + (0, -0.15, 0.95), 0.55, WINE_LIGHT, np.pi / 2 - a[i]))
    return occlude(merge(parts), 0.5, 1.0, 12).object("balcony")


@asset(3000, zoom=1.1, ground=False)
def garland():
    """A swag of roses, 24 long, hangs around z = 0."""
    xs = np.linspace(-12, 12, 41)
    zs = 0.45 - 0.62 * np.abs(np.sin(xs / 12 * np.pi * 1.5)) ** 0.8
    parts = [rope(np.stack([xs, 0 * xs, zs], -1), 0.17, 5, "#6f9f57", 0.4)]
    rng = np.random.default_rng(8)
    for i in range(58):
        x = -11.7 + i * 23.4 / 57
        z = 0.45 - 0.62 * abs(math.sin(x / 12 * np.pi * 1.5)) ** 0.8
        at = (x, rng.uniform(-0.26, 0.10), z + rng.uniform(-0.24, 0.2))
        if i % 3:
            parts.append(orb(at, rng.uniform(0.22, 0.32), "petal", ("#ff7aa8", "#ffd1e2", "#ff4a7a", "#fff0f4")[int(rng.integers(0, 4))], 7, 5, 0.8))
        else:
            parts.append(orb(at, 0.26, "cloth", "#5a9a58", 6, 4, 0.5))
    for x in (-8, 0, 8):
        parts.append(bow((x, -0.3, 0.45), 0.85, "#ffd36b"))
    for x in (-12, -4, 4, 12):
        parts.append(orb((x, -0.15, 0.42), 0.34, "glow", lin("#ffb060") * 0.9, 9, 6))
    return merge(parts).object("garland")


# ========================================================================================= towers


def spire(radius, z, high, sides=14):
    """A pointed roof of glazed tiles, with a golden ball and a pennant."""
    shape = [(radius * 1.28, z - 0.25), (radius * 1.30, z), (radius * 0.98, z + high * 0.16), (radius * 0.62, z + high * 0.42), (radius * 0.32, z + high * 0.70), (0.05, z + high)]
    part = turned_shape(shape, sides, "roof", (WINE_DARK, WINE_LIGHT, WINE_LIGHT, WINE, WINE_LIGHT, WINE_LIGHT), 50)
    parts = [part, hoop(radius * 1.29, 0.09 * max(1, radius * 0.6), sides, z - 0.1, tone=BRASS[2])]
    parts += [orb((0, 0, z + high + 0.25), 0.28 * max(1, radius * 0.4), "gold", BRASS[2], 8, 6), sweep([(0, 0, z + high), (0, 0, z + high + 2.4)], 0.06, 4, "gold").paint(BRASS[1])]
    parts.append(Part(np.array([(0, 0, z + high + 2.3), (1.7, 0, z + high + 1.9), (0, 0, z + high + 1.4)]), [(0, 1, 2), (0, 2, 1)], "cloth").paint(WINE_LIGHT))
    return merge(parts)


def lit(at, size, turn, arch=True):
    """A window with a warm light and a frame of brass."""
    w, h = size
    top = [(math.cos(a) * w, h + math.sin(a) * w) for a in np.linspace(0, np.pi, 7)] if arch else [(w, h), (-w, h)]
    line = np.array([(x, 0, z) for x, z in [(w, -h), *top, (-w, -h)]])
    pane = fan(line, "window", (0, 0, 0), color=np.stack([lin(PANE[0]) if z < 0 else lin(PANE[1]) for _, _, z in line])).facing((0, -1, 0))
    frame = sweep(np.concatenate([line, line[:1]]), 0.09 * (1 + w * 0.4), 4, "gold", caps=(False, False)).paint(BRASS[1])
    bars_ = [sweep([(0, -0.04, -h), (0, -0.04, h + w * 0.9)], 0.05, 3, "gold", caps=(False, False)).paint(BRASS[1]), sweep([(-w, -0.04, 0), (w, -0.04, 0)], 0.05, 3, "gold", caps=(False, False)).paint(BRASS[1])]
    return merge(pane, frame, *bars_).moved(at, (0, 0, turn))


def shaft(profile, sides, tones):
    part = turned_shape(profile, sides, "plaster", tones, 40)
    part.shade(lambda p, n: 0.93 + 0.12 * fnoise(p, 0.5, 3, 2))
    return part


@asset(1750, zoom=1.2)
def turret():
    """A slim tower of radius 1: from z = -13 to 9, then its roof."""
    parts = [shaft([(0.92, -13), (0.92, -6), (0.98, -5.8), (0.98, -5.4), (0.90, -5.2), (0.90, 4.6), (1.02, 5.0), (1.02, 8.2), (0.9, 8.4)], 14, (PINK, ROSE, WHITE, WHITE, PINK, ROSE, WHITE, ROSE, PINK))]
    for q in (-5.6, 4.9, 8.2):
        parts.append(hoop(1.0, 0.09, 16, q, tone=BRASS[2]))
    for q, t in ((-9.5, 0.3), (-3.2, 0.0), (0.2, 0.6), (3.0, -0.5), (6.4, 0.0), (6.4, 1.3), (6.4, -1.3)):
        r = 0.93 if q < 5 else 1.03
        parts.append(lit((math.sin(t) * r, -math.cos(t) * r, q), (0.24, 0.42), t))
    parts.append(spire(1.0, 8.4, 6.0))
    return merge(parts).object("turret")


@asset(5500, zoom=1.1)
def tower_a():
    """A thick tower of the palace, 60 high and radius 6.5, with a gallery and three little towers around its roof."""
    parts = [shaft([(7.4, 0), (6.6, 6), (6.3, 26), (6.3, 30), (7.6, 32.5), (7.6, 33.4), (6.1, 33.6), (6.0, 42), (6.6, 43)], 22, (PLUM, PINK, ROSE, ROSE, WHITE, WHITE, PINK, ROSE, WHITE))]
    for q, r in ((6, 6.7), (30, 6.45), (33.0, 7.75), (42.8, 6.7)):
        parts.append(hoop(r, 0.22, 24, q, tone=BRASS[2]))
    for i in range(22):  # the gallery
        t = i / 22 * TAU
        parts.append(sweep([(math.cos(t) * 7.4, math.sin(t) * 7.4, 33.4), (math.cos(t) * 7.4, math.sin(t) * 7.4, 35.2)], 0.13, 4, "gold", caps=(False, False)).paint(BRASS[1]))
    parts.append(hoop(7.4, 0.17, 24, 35.3, tone=BRASS[2]))
    for q, r, count, size in ((12, 6.55, 5, (0.8, 1.5)), (21, 6.42, 6, (0.8, 1.5)), (38, 6.1, 8, (0.95, 1.8))):
        for i in range(count):
            t = i / count * TAU + q
            parts.append(lit((math.sin(t) * r, -math.cos(t) * r, q), size, t))
    parts.append(spire(6.2, 43, 16, 20))
    for i in range(3):
        t = i / 3 * TAU + 0.5
        c, s = math.cos(t) * 6.6, math.sin(t) * 6.6
        small = merge(shaft([(0.2, 21), (1.5, 24), (1.5, 31), (1.75, 31.4)], 12, (PLUM, ROSE, ROSE, WHITE)), lit((0, -1.52, 28), (0.42, 0.8), 0), spire(1.55, 31.4, 8, 12))
        parts.append(small.moved(rotation=(0, 0, t + np.pi / 2)).moved((c, s, 0)))
    return merge(parts).object("tower_a")


@asset(3200, zoom=1.1)
def tower_b():
    """A crooked tower, 46 high: a room with a large round window on top of a neck."""
    parts = [shaft([(4.4, 0), (3.4, 8), (3.0, 20), (3.3, 23), (5.4, 26.5), (5.6, 27.2), (5.4, 27.6), (5.2, 34.5), (5.8, 35.4)], 18, (PLUM, PINK, ROSE, PINK, ROSE, WHITE, PINK, ROSE, WHITE))]
    for q, r in ((8, 3.5), (27.0, 5.7), (35.2, 5.9)):
        parts.append(hoop(r, 0.20, 20, q, tone=BRASS[2]))
    for i in range(5):
        t = i / 5 * TAU
        at = (math.sin(t) * 5.32, -math.cos(t) * 5.32, 31)
        frame = dial([(1.9, 0.1), (2.0, -0.12), (1.7, -0.26), (1.5, -0.1)], 18, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[1]), 40)
        pane = dial([(1.55, -0.08), (0.0, -0.12)], 18, "window", PANE, 180)
        parts.append(merge(frame, pane, *[sweep([(math.cos(u) * -1.5, -0.14, math.sin(u) * -1.5), (math.cos(u) * 1.5, -0.14, math.sin(u) * 1.5)], 0.06, 3, "gold", caps=(False, False)).paint(BRASS[1]) for u in (0, 1.05, 2.1)]).moved(at, (0, 0, t)))
    for q, t in ((11, 0.4), (15, -0.5), (19, 0.9), (13, 2.6), (18, 3.6)):
        r = float(np.interp(q, (8, 20), (3.42, 3.02)))
        parts.append(lit((math.sin(t) * r, -math.cos(t) * r, q), (0.55, 1.1), t))
    parts.append(spire(5.4, 35.4, 13, 18))
    part = merge(parts)
    return part.warped(lambda p: p + np.stack([1.6 * np.sin(p[:, 2] / 46 * np.pi * 1.4), 0 * p[:, 0], 0 * p[:, 0]], -1)).object("tower_b")


@asset(1500)
def chimney():
    """A chimney of the palace; smoke comes out at z = 0, it goes down to -9."""
    parts = [box((3.4, 3.4, 8.0), "plaster", 0.12, (0, 0, -5.4)).paint(PINK), box((4.0, 4.0, 0.7), "plaster", 0.12, (0, 0, -1.3)).paint(WHITE)]
    parts.append(turned_shape([(1.35, -1.0), (1.2, -0.6), (1.5, -0.1), (1.6, 0.05), (1.3, 0.05), (1.1, -0.7)], 16, "roof", (WINE, WINE_LIGHT, WINE_LIGHT, WINE_LIGHT, WINE_DARK, "#2a1020"), 50))
    parts.append(hoop(1.52, 0.10, 16, -0.05, tone=BRASS[2]))
    for i in range(4):
        parts.append(lit((math.sin(i * np.pi / 2) * 1.72, -math.cos(i * np.pi / 2) * 1.72, -5.2), (0.5, 1.0), i * np.pi / 2))
    return merge(parts).object("chimney")


if __name__ == "__main__":
    run("court", ASSETS, 5, dict(zoom=1.2))

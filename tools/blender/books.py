"""The Night Library: books that fly and nest, owl, cat, moth, lamps, the things on the great desk, the house itself
-> public/models/books.glb

    blender.exe --background --factory-startup --python tools/blender/books.py
    ... --python tools/blender/books.py -- --only flyer,owl     previews of some assets only

The kit lives in cave.py. Shelves and the books on them are built in the game (src/view/scenes/books-kit.ts). One unit
is a little more than an inch: a book is 8 high, the bat 1.5 long. Everything looks along -Y. What hurts (`flyer`) is
a ball of radius 1 around the origin. Covers have the material `skin` and are painted pale: the game dyes them.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import np  # noqa: E402

# `glass`: the green shade of a lamp, an inkwell, glossy and opaque in the game. `tooth`: eyes, which keep their colours
# when the game dyes the covers.
for name in ("glass", "tooth"):
    if name not in cave.MATS:
        cave.MATS.append(name)

ASSETS = {}


def asset(budget, **preview):
    return cave.asset(budget, ASSETS, **preview)


BRASS = ("#a8702c", "#dfa040", "#ffd36b", "#fff0b8")
WALNUT = ("#66412f", "#80543a", "#946648", "#b0805a")
PAPER, PAPER_DARK, PAPER_LIGHT = "#ead7ac", "#b89a68", "#fff4d8"
INK = "#2a2038"
COVER = "#e9e1d8"
STONE, STONE_LIGHT, STONE_DARK = "#cdbfae", "#f0e4d2", "#8d7f7c"


def ring(radius, count, z=0.0, axis="z", at=(0, 0, 0), start=0.0, turn=TAU):
    a = np.linspace(start, start + turn, count + 1)
    c, s, o = np.cos(a) * radius, np.sin(a) * radius, np.full(count + 1, float(z))
    p = {"z": (c, s, o), "y": (c, o, s), "x": (o, c, s)}[axis]
    return np.stack(p, -1) + np.asarray(at, float)


def hoop(radius, thick, count, z=0.0, axis="z", at=(0, 0, 0), sides=6, mat="gold", tone=BRASS[1]):
    return sweep(ring(radius, count, z, axis, at), thick, sides, mat, caps=(False, False)).paint(tone)


def golden(profile, sides=14, at=(0, 0), angle=45, mat="gold"):
    """Turned brass: lighter where it is wide."""
    wide = max(r for r, _ in profile)
    return turned_shape(profile, sides, mat, [BRASS[1] if r < wide * 0.8 else BRASS[2] for r, _ in profile], angle, at)


def eyes(places, size, look=(0.0, -1.0, 0.15), white="#fff8ea", ring_tone=None):
    """Round eyes with a dark pupil and a glint; `places` are their middles."""
    parts = []
    d = np.array(look, float)
    d /= np.linalg.norm(d)
    for p in places:
        p = np.array(p, float)
        parts.append(orb(p, size, "tooth", white, 12, 8))
        parts.append(orb(p + d * size * 0.52, size * 0.62, "tooth", "#1c1420", 10, 7))
        side = np.array((0.34, 0.0, 0.42))
        parts.append(orb(p + d * size * 0.98 + side * size, size * 0.2, "glow", lin("#ffffff") * 0.6, 6, 4))
        if ring_tone:
            parts.append(hoop(size * 1.12, size * 0.13, 14, 0, "y", p + d * size * 0.35, 5, "gold", ring_tone))
    return parts


def leaves(width, length, bulge, count=9, rows=2, lines=0, seed=1, gutter=0.03, thick=0.10, edge=0.05):
    """One half of an open book: its pages from the gutter (x = gutter) to x = width, y from -length/2 to length/2.
    They lie on z = 0, arch up beside the gutter and show lines of text."""
    x = np.linspace(0, 1, count) ** 1.15
    high = edge + bulge * np.sin(np.clip(x * 1.25, 0, 1) * np.pi) ** 0.8 * (1 - 0.55 * x) + thick * (1 - x) * np.minimum(x * 8, 1)
    top = np.stack([gutter + x * (width - gutter), 0 * x, high], -1)
    y = np.linspace(-length / 2, length / 2, rows)
    sheet = np.stack([top + (0, q, 0) for q in y])
    light = np.clip(0.62 + 0.5 * np.minimum(x * 3.2, 1), 0, 1)[None, :, None] * np.ones((rows, 1, 1))
    parts = [lattice(sheet, "cloth", False, 180, lin(PAPER) * light).facing((0, 0, 1))]
    low = np.stack([top[:, 0], top[:, 1], 0 * x], -1)
    for q, s in ((-length / 2, -1), (length / 2, 1)):
        # The cut edge: many thin leaves.
        rim = np.stack([low + (0, q, 0), (low + top) / 2 + (0, q, 0), top + (0, q, 0)])
        tone = np.stack([np.tile(lin(c), (count, 1)) for c in (PAPER_DARK, PAPER, PAPER_DARK)])
        parts.append(lattice(rim, "cloth", False, 30, tone).facing((0, s, 0)))
    outer = np.array([[(width, -length / 2, 0), (width, length / 2, 0)], [(width, -length / 2, edge), (width, length / 2, edge)]])
    parts.append(lattice(outer, "cloth", False, 30, np.tile(lin(PAPER_DARK), (2, 2, 1))).facing((1, 0, 0)))
    rng = np.random.default_rng(seed)
    for i in range(lines):
        q = length * (0.38 - 0.76 * i / max(1, lines - 1))
        a, b = 0.2, 0.9 - 0.3 * rng.uniform(0, 1) * (i % 3 == 2)
        t = np.linspace(a, b, 4)
        h = np.interp(t, x, high) + 0.008
        w = length * 0.022
        line = np.stack([np.stack([gutter + t * (width - gutter), np.full(4, q + s * w), h], -1) for s in (-1, 1)])
        parts.append(lattice(line, "cloth", False, 180, np.tile(lin("#7a6248"), (2, 4, 1))).facing((0, 0, 1)))
    return parts


# ============================================================================ books that live


def _wing(side):
    """Half of a flying book: cover below, pages above. Its hinge is the Y axis."""
    parts = leaves(1.04, 1.62, 0.17, 8, 3, 5, 3 + side, 0.02, 0.05, 0.05)
    out = [p.moved((0, 0, 0.05)) for p in parts]
    out.append(box((1.14, 1.78, 0.07), "skin", 0.02, (0.57, 0, 0.01)).paint(lambda p, n: lin(COVER)[None, :] * (0.72 + 0.28 * step(-0.4, 0.4, n[:, 2]))[:, None]))
    # Golden corners and a line on the cover, seen from below.
    for y in (-0.80, 0.80):
        q = np.array([(1.15, y, 0.0), (1.15, y * 0.66, 0.0), (0.84, y, 0.0)])
        for z in (-0.034, 0.05):
            parts_corner = Part(q + (0, 0, z), [(0, 1, 2)], "gold").facing((0, 0, 1 if z > 0 else -1)).paint(BRASS[2])
            out.append(parts_corner)
    part = merge(out)
    return part if side > 0 else part.moved(scale=(-1, 1, 1))


@asset(1500, zoom=1.0, ground=False)
def flyer():
    """A book that flies like a bird. Children `flyer_left` and `flyer_right` beat around the Y axis."""
    # The back of the book is the body, a rounded beam of leather with golden bands.
    parts = [sweep([(0, -0.90, -0.02), (0, 0.90, -0.02)], 0.15, 10, "skin").paint(COVER)]
    parts += [hoop(0.158, 0.028, 10, y, "y", (0, 0, -0.02), 4) for y in (-0.6, -0.2, 0.2, 0.6)]
    # Its head: two large eyes above the pages and a beak of folded red paper.
    parts += eyes([(-0.19, -0.80, 0.34), (0.19, -0.80, 0.34)], 0.205, (0, -1, 0.25))
    parts += [sweep([(s * 0.19, -0.7, 0.30), (s * 0.13, -0.66, 0.06)], [0.07, 0.10], 6, "cloth").paint(PAPER) for s in (-1, 1)]
    beak = np.array([(0, -1.32, 0.10), (-0.17, -0.90, 0.17), (0.17, -0.90, 0.17), (0, -0.92, 0.30), (0, -0.92, 0.0)])
    parts.append(Part(beak, [(0, 3, 1), (0, 2, 3), (0, 1, 4), (0, 4, 2)], "cloth").paint(lambda p, n: blend(lin("#c8362e"), lin("#ff8a4a"), 0.5 + 0.5 * n[:, 2])))
    # Thin legs of rolled paper that dangle, with three toes each.
    foot = lin("#ff9a48")
    for s in (-1, 1):
        heel = (s * 0.24, 0.30, -0.60)
        parts.append(sweep([(s * 0.12, 0.10, -0.10), (s * 0.17, 0.30, -0.34), heel], [0.05, 0.04, 0.05], 5, "cloth").paint(foot))
        parts += [sweep([heel, (s * 0.24 + a, 0.30 + b, -0.65)], [0.045, 0.02], 4, "cloth").paint(foot) for a, b in ((-0.11, -0.17), (0, -0.23), (0.11, -0.17))]
    # A ribbon as tail.
    line = np.array([(0, 0.8, 0.1), (0.03, 1.15, 0.16), (-0.03, 1.5, 0.08), (0.04, 1.85, 0.14)])
    tail = np.stack([line + (w, 0, 0) for w in (-0.10, 0.10)])
    tail[0, -1] += (-0.05, 0.12, 0)
    tail[1, -1] += (0.05, -0.06, 0)
    parts.append(lattice(tail, "cloth", False, 180, np.tile(lin("#e0483c"), (2, 4, 1))).facing((0, 0, 1)))
    body = merge(parts).object("flyer")
    for side, name in ((-1, "flyer_left"), (1, "flyer_right")):
        child = _wing(side).object(name)
        child.location, child.parent = (side * 0.06, 0, 0.0), body
    return body


@asset(900, zoom=0.9)
def chick():
    """A young book that waits to be fed: large eyes, a wide open beak and a tuft of ribbon. 3 high, stands on z = 0."""
    parts = []
    for s in (-1, 1):
        cover = box((0.16, 1.5, 2.2), "skin", 0.05, (s * 0.52, 0, 1.1)).paint(lambda p, n: lin(COVER)[None, :] * (0.66 + 0.4 * step(0, 2.2, p[:, 2]))[:, None])
        parts.append(cover)
        parts.append(hoop(0.10, 0.05, 6, 0, "x", (s * 0.61, -0.55, 0.3), 4))
    parts.append(sweep([(0, 0.74, 0.0), (0, 0.74, 2.2)], 0.58, 8, "skin", squash=0.4).paint(COVER))
    parts.append(box((0.9, 1.3, 1.95), "cloth", 0.05, (0, -0.05, 1.05)).paint(lambda p, n: blend(lin(PAPER_DARK), lin(PAPER_LIGHT), step(0.0, 2.0, p[:, 2]) + 0.14 * np.sign(np.sin(p[:, 0] * 44)))))
    parts += eyes([(-0.36, -0.62, 2.18), (0.36, -0.62, 2.18)], 0.40, (0, -1, 0.35))
    # The beak, open as wide as it goes.
    for z, tip, inner in ((1.62, (0, -1.75, 2.05), (0, -0.7, 1.45)), (1.12, (0, -1.6, 0.42), (0, -0.7, 1.3))):
        wide = [np.array((s * 0.44, -0.68, 1.36 + (z - 1.37) * 0.3)) for s in (-1, 1)]
        ridge = np.array((0, -0.68, z + (0.28 if z > 1.4 else -0.28)))
        shell = Part(np.array([wide[0], wide[1], tip, ridge]), [(0, 3, 2), (3, 1, 2)], "cloth").outward((0, -0.9, 1.37)).paint("#f08a3c")
        mouth = Part(np.array([wide[0], wide[1], tip, inner]), [(0, 1, 2), (0, 1, 3)], "cloth").paint("#b8243a")
        parts += [shell, mouth]
    parts.append(sweep(curve([(0, 0.2, 2.0), (0.1, 0.1, 2.7), (0.36, -0.1, 3.0), (0.52, -0.2, 2.75)], 6), [0.10, 0.13, 0.15, 0.13, 0.10, 0.04], 5, "cloth", squash=0.4).paint("#e0483c"))
    return occlude(merge(parts), 0.3, 0.6, 12, ground=0.0).object("chick")


@asset(1500, zoom=1.0)
def nest():
    """A nest of torn pages, 9 wide and 3 high. It stands on z = 0."""
    rng = np.random.default_rng(12)
    clay = Clay((-5.2, -4.2, -0.3), (5.2, 4.2, 3.4), 0.16)
    for i in range(20):
        t = i / 20 * TAU
        clay.add(ball((math.cos(t) * 3.4, math.sin(t) * 2.5, 1.15 + 0.2 * math.sin(i * 2.3)), (1.25, 1.1, 1.0)), 0.4)
    clay.add(ball((0, 0, 0.5), (3.4, 2.5, 0.6)), 0.4)
    body = clay.keep(low=0.0, k=0.1).body(1)
    body.push(0.14 * fnoise(body.v, 1.3, 3, 4))
    edge = body.ridges(10)
    hollow = np.linalg.norm(body.v[:, :2] / (3.1, 2.3), axis=1)
    body.paint(lambda p, n: blend(blend(lin("#8a6c48"), lin(PAPER), 0.55 + 0.5 * edge + 0.25 * n[:, 2] + 0.2 * fnoise(p * np.array((1, 1, 5)), 1.4, 2, 6)), lin("#4a3426"), 0.8 * step(1.05, 0.6, hollow)))
    parts = [body.reduce(420, "cloth")]
    for i in range(60):
        # Strips of paper, written on, wound around and sticking out.
        t = rng.uniform(0, TAU)
        r = rng.uniform(0.92, 1.12)
        long = rng.uniform(0.6, 1.5)
        z = rng.uniform(0.5, 2.6)
        a = np.linspace(t, t + long, 5)
        line = np.stack([np.cos(a) * 4.2 * r, np.sin(a) * 3.3 * r, z + 0.5 * np.sin(np.linspace(0, 3, 5) + i) * 0.5 + np.linspace(0, rng.uniform(-0.4, 0.9), 5)], -1)
        out = np.array((math.cos(t + long), math.sin(t + long), 0.4)) * rng.uniform(0.2, 1.1)
        line[-1] += out
        w = rng.uniform(0.2, 0.42)
        strip = np.stack([line + (0, 0, -w), line + (0, 0, w)])
        tone = lin((PAPER, PAPER_LIGHT, "#d8c090", "#c8a878")[i % 4])
        parts.append(lattice(strip, "cloth", False, 180, np.tile(tone, (2, 5, 1))).outward((0, 0, 1)))
        if i % 2 == 0:
            text = np.stack([line * (1.012, 1.012, 1) + (0, 0, -w * 0.3), line * (1.012, 1.012, 1) + (0, 0, w * 0.05)])
            parts.append(lattice(text[:, :4], "cloth", False, 180, np.tile(lin("#6a5240"), (2, 4, 1))).outward((0, 0, 1)))
    return occlude(merge(parts), 0.5, 1.2, 12, ground=0.0).object("nest")


@asset(1500, zoom=1.0, ground=False)
def moth():
    """A bookworm in the Czech sense: a moth that reads. Children `moth_left` and `moth_right` beat around Y. 2.4 long."""
    clay = Clay((-1.0, -1.5, -0.9), (1.0, 1.7, 1.1), 0.05)
    clay.add(ball((0, -0.72, 0.18), (0.52, 0.5, 0.48)), 0.05)
    clay.add(ball((0, 0.0, 0.0), (0.5, 0.62, 0.46)), 0.14)
    clay.add(ball((0, 0.8, -0.14), (0.38, 0.78, 0.34)), 0.12)
    body = clay.body(1)
    body.push(0.035 * fnoise(body.v, 5.5, 2, 3))
    body.paint(lambda p, n: blend(blend(lin("#7a5a4a"), lin("#e8cfae"), 0.55 + 0.4 * fnoise(p, 3.2, 2, 5) + 0.25 * n[:, 2]), lin("#5a3f38"), 0.7 * step(0.25, 0.9, np.sin(p[:, 1] * 9)) * step(0.3, 0.6, p[:, 1])))
    parts = [body.reduce(420, "cloth")]
    parts += eyes([(-0.24, -1.06, 0.3), (0.24, -1.06, 0.3)], 0.23, (0, -1, 0.1), ring_tone=BRASS[2])
    parts.append(sweep([(-0.05, -1.32, 0.36), (0.05, -1.32, 0.36)], 0.03, 4, "gold").paint(BRASS[2]))
    for s in (-1, 1):
        # Feathered feelers.
        line = curve([(s * 0.2, -0.86, 0.6), (s * 0.5, -1.2, 1.05), (s * 0.95, -1.45, 1.1)], 5)
        parts.append(sweep(line, np.linspace(0.05, 0.02, 5), 4, "cloth").paint("#5a3f38"))
        for q in line[1:]:
            for k in (-1, 1):
                parts.append(Part(np.array([q, q + (s * 0.12, 0.1 * k, 0.26 * k), q + (s * 0.16, 0.0, 0.04)]), [(0, 1, 2)], "cloth").paint("#c89a78"))
    whole = merge(parts).object("moth")
    for s, name in ((-1, "moth_left"), (1, "moth_right")):
        out = []
        for outline, z, tone, spot in (
            ([(0, -0.42), (0.8, -1.12), (1.8, -1.22), (2.3, -0.85), (2.2, -0.35), (1.5, 0.2), (0.3, 0.2)], 0.05, "#f0dcb4", (1.55, -0.6, 0.27)),
            ([(0, 0.0), (1.1, 0.12), (1.62, 0.62), (1.55, 1.25), (1.0, 1.55), (0.25, 0.8)], 0.0, "#dcb27e", (1.0, 0.8, 0.22)),
        ):
            flat = np.array([(x, y, z + 0.06 * x) for x, y in outline])
            middle = flat.mean(0)
            rim, core = lin("#7a5644"), lin(tone)
            f = fan(flat, "petal", middle, color=np.tile(rim, (len(flat), 1)))
            f.c = np.where((np.linalg.norm(f.p - middle, axis=-1) < 1e-6)[..., None], core * 1.1, rim)
            out.append(f.facing((0, 0, 1)))
            x, y, r = spot
            for k, (rr, c) in enumerate(((r, "#5a3f38"), (r * 0.62, "#f2b04a"), (r * 0.28, "#1c1420"))):
                out.append(fan(ring(rr, 8, z + 0.075 + 0.012 * k + 0.06 * x, at=(x, y, 0))[:-1], "petal").facing((0, 0, 1)).paint(c))
        part = merge(out)
        child = (part if s > 0 else part.moved(scale=(-1, 1, 1))).object(name)
        child.location, child.parent = (s * 0.3, -0.05, 0.2), whole
    return whole


@asset(2900, zoom=1.0)
def owl():
    """The wise owl that sits on many a bookcase: carved of pale stone, with golden spectacles on its beak. 9 high."""
    clay = Clay((-3.6, -3.4, -0.2), (3.6, 3.2, 9.4), 0.11)
    clay.add(ball((0, 0.1, 3.4), (2.35, 2.0, 2.9)), 0.3)
    clay.add(ball((0, -0.1, 6.6), (2.15, 1.9, 1.75)), 0.5)
    clay.add(ball((0, 0.6, 1.4), (1.9, 1.5, 1.2)), 0.3)
    for s in (-1, 1):
        clay.add(ball((s * 0.95, -1.35, 6.75), (1.06, 0.62, 1.06)), 0.18)
        clay.cut(ball((s * 0.95, -2.15, 6.75), (0.78, 0.62, 0.78)), 0.10)
        clay.add(cone((s * 1.35, -0.4, 7.7), (s * 1.95, -0.5, 9.05), 0.62, 0.10), 0.25)
        clay.add(ball((s * 2.15, 0.3, 3.7), (0.72, 1.5, 2.5), (0.12, s * 0.16, 0)), 0.14)
        clay.add(cone((s * 0.8, -1.3, 0.55), (s * 0.85, -1.95, 0.35), 0.42, 0.3), 0.12)
    # The brow that makes it strict.
    clay.add(path([(-1.9, -1.2, 7.95), (0, -1.95, 7.3), (1.9, -1.2, 7.95)], (0.22, 0.34, 0.22)), 0.16)
    clay.add(cone((0, -1.75, 6.6), (0, -2.35, 5.75), 0.36, 0.08), 0.10)
    body = clay.keep(low=0.0, k=0.08).body(2)
    p = body.v
    # Feathers in rows on the breast and the wings.
    front = step(0.4, -0.6, p[:, 1]) * step(5.6, 5.0, p[:, 2]) * step(0.9, 1.6, p[:, 2])
    scale = np.sin(p[:, 2] * 5.2 + 0.7 * np.abs(np.sin(p[:, 0] * 3.4)) * 2.0)
    body.push(0.075 * front * scale + 0.05 * np.sin(p[:, 2] * 7 + p[:, 1] * 2.5) * step(1.7, 2.2, np.abs(p[:, 0])))
    edge = body.ridges(18)
    body.paint(lambda p, n: blend(blend(lin(STONE_DARK), lin(STONE), 0.62 + 0.5 * edge), lin(STONE_LIGHT), 0.4 * np.clip(n[:, 2], 0, 1) + 0.3 * step(0.2, 0.9, edge)))
    parts = [body.reduce(1480, "plaster")]
    for s in (-1, 1):
        parts.append(orb((s * 0.95, -1.74, 6.75), 0.56, "eye", "#ffb84a", 12, 8))
        parts.append(orb((s * 0.95, -2.14, 6.75), 0.3, "skin", "#1c1420", 10, 6))
        parts.append(hoop(1.02, 0.12, 20, -2.42, "y", (s * 1.02, 0, 6.7), 6, "gold", BRASS[2]))
        parts.append(sweep([(s * 2.0, -2.36, 6.8), (s * 2.2, -1.2, 7.0), (s * 2.1, 0.0, 7.05)], 0.09, 5, "gold").paint(BRASS[1]))
    parts.append(sweep(curve([(-0.1, -2.42, 6.85), (0, -2.52, 7.02), (0.1, -2.42, 6.85)], 5), 0.09, 5, "gold").paint(BRASS[2]))
    # It stands on two books.
    for z, w, d, t, tone in ((-1.15, 6.2, 4.6, 1.15, "#8c2a34"), (-2.2, 6.8, 5.2, 1.05, "#2f5a86")):
        turn = 0.12 if z > -2 else -0.08
        parts.append(merge(
            box((w, d, 0.16), "cloth", 0.04, (0, 0, z + t - 0.08)).paint(tone),
            box((w, d, 0.16), "cloth", 0.04, (0, 0, z + 0.08)).paint(tone),
            box((w, 0.2, t), "cloth", 0.06, (0, -d / 2 + 0.05, z + t / 2)).paint(tone),
            box((w - 0.3, d - 0.4, t - 0.3), "cloth", 0.0, (0, 0.05, z + t / 2)).paint(PAPER),
            *[box((0.22, 0.24, t + 0.02), "gold", 0.0, (x, -d / 2 + 0.02, z + t / 2)).paint(BRASS[1]) for x in (-w * 0.36, -w * 0.28, w * 0.28, w * 0.36)],
        ).moved(rotation=(0, 0, turn)))  # fmt: skip
    return occlude(merge(parts), 0.55, 1.6, 16, ground=-2.2).moved((0, 0, 2.2)).object("owl")


@asset(3300, zoom=1.05)
def cat():
    """The cat of the library, asleep on her side of a bookcase: 19 long, 8 high. Children: `cat_tail`, which hangs down
    over the edge and swings around the X axis at its root, and `cat_ear`, which twitches."""
    clay = Clay((-11.5, -6.5, -0.3), (11.5, 6.5, 9.2), 0.2)
    clay.add(ball((1.4, 0.6, 3.5), (6.6, 4.3, 3.6)), 0.5)
    clay.add(ball((5.6, 0.7, 3.1), (3.7, 3.9, 3.1)), 0.7)
    clay.add(ball((-3.2, 0.2, 3.3), (3.6, 3.4, 3.1)), 0.8)
    # The head rests on the paws.
    clay.add(ball((-6.9, -1.3, 3.7), (3.1, 2.75, 2.55)), 0.5)
    clay.add(ball((-7.4, -3.4, 2.9), (1.35, 1.0, 0.9)), 0.35)
    for s in (-1, 1):
        clay.add(ball((-7.4 + s * 0.72, -3.7, 2.85), (0.86, 0.66, 0.66)), 0.18)
        clay.add(ball((-7.4 + s * 1.75, -2.8, 3.1), (0.95, 0.9, 0.9)), 0.4)
    clay.add(path([(-3.4, -2.6, 1.2), (-6.0, -3.8, 0.95), (-9.0, -4.0, 0.9)], (1.25, 1.05, 1.1)), 0.35)
    clay.add(path([(-4.4, -3.4, 1.0), (-6.4, -4.8, 0.85), (-8.6, -5.2, 0.85)], (1.1, 0.95, 1.05)), 0.3)
    clay.add(ball((4.4, -2.7, 2.4), (3.2, 1.9, 2.3)), 0.5)
    clay.add(path([(4.0, -3.6, 0.9), (0.8, -4.2, 0.85)], (1.1, 1.0)), 0.3)
    clay.add(cone((-5.2, -0.5, 5.6), (-4.6, -0.2, 7.9), 1.0, 0.16), 0.3)
    body = clay.keep(low=0.0, k=0.12).body(2)
    p = body.v
    body.push(0.07 * fnoise(p, 1.6, 2, 8))
    head = np.linalg.norm((p - (-6.9, -1.3, 3.7)) / (3.4, 3.1, 2.9), axis=1) < 1.05

    def fur(p, n):
        stripes = np.sin(p[:, 0] * 1.75 + 0.5 * fnoise(p, 0.35, 2, 3)) + 0.25 * fnoise(p, 1.2, 2, 5)
        on_head = np.sin(np.arctan2(p[:, 0] + 6.9, p[:, 2] - 2.0) * 9)
        dark = np.where(head, step(0.35, 0.8, on_head) * step(4.6, 5.6, p[:, 2]), step(0.35, 0.85, stripes) * step(2.4, 4.4, p[:, 2]))
        c = blend(lin("#e08a3c"), lin("#f7b468"), 0.5 + 0.4 * n[:, 2] + 0.15 * fnoise(p, 1.5, 2, 2))
        c = blend(c, lin("#a8521f"), 0.85 * dark)
        white = np.maximum(step(1.6, 0.9, np.abs(p[:, 0] + 7.4)) * step(3.6, 2.9, p[:, 2]) * step(-2.6, -3.3, p[:, 1]), step(1.35, 0.9, p[:, 2]) * step(-2.8, -3.6, p[:, 1]))
        return blend(c, lin("#fff0dc"), white)

    body.paint(fur)
    parts = [body.reduce(2300, "cloth", focus=head.astype(float))]
    for s in (-1, 1):
        # Closed eyes, whiskers.
        eye = curve([(-7.4 + s * 0.8, -3.72, 4.25), (-7.4 + s * 1.35, -3.72, 3.98), (-7.4 + s * 1.95, -3.34, 4.22)], 6)
        parts.append(sweep(eye, 0.09, 4, "skin").paint("#4a2418"))
        for k in (-1, 0, 1):
            a = np.array((-7.4 + s * 1.2, -4.1, 2.8 + 0.18 * k))
            parts.append(sweep([a, a + (s * 1.6, -0.2, 0.16 * k), a + (s * 2.9, 0.1, 0.42 * k - 0.15)], [0.035, 0.03, 0.01], 3, "skin", caps=(False, False)).paint("#fff4e4"))
    parts.append(orb((-7.4, -4.42, 3.22), 0.3, "skin", "#e8707a", 8, 5, 0.7))
    whole = occlude(merge(parts), 0.45, 1.8, 14, ground=0.0).object("cat")
    ear_clay = Clay((-1.4, -1.0, -0.4), (1.4, 1.0, 2.9), 0.12)
    ear_clay.add(cone((0, 0, 0), (0.1, 0.1, 2.3), 1.0, 0.16), 0.1)
    ear_clay.cut(ball((0.1, -1.0, 0.9), (0.62, 0.7, 1.1)), 0.1)
    ear = ear_clay.body(1).paint(lambda p, n: blend(lin("#e89848"), lin("#f0a0a0"), 0.8 * step(-0.2, -0.7, n[:, 1]) * step(0.8, 0.3, np.abs(p[:, 0])))).reduce(110, "cloth").object("cat_ear")
    ear.location, ear.rotation_euler, ear.parent = (-8.6, -0.7, 5.6), (0, -0.25, 0), whole
    line = curve([(0, 0, 0), (0.5, -0.6, -2.0), (0.2, -0.2, -5.0), (-0.6, -0.5, -8.0), (-0.1, -1.9, -9.6)], 12)
    tail = sweep(line, np.concatenate([np.linspace(1.0, 0.95, 9), [0.88, 0.7, 0.34]]), 9, "cloth").paint(lambda p, n: blend(lin("#e8964a"), lin("#a8521f"), 0.85 * step(0.2, 0.6, np.sin(p[:, 2] * 2.3))) * np.where(p[:, 2:3] < -8.8, 1.0, 1.0))
    child = tail.object("cat_tail")
    child.location, child.parent = (7.2, -3.6, 1.0), whole
    return whole


# ================================================================================ light


@asset(1500, zoom=1.0)
def reading_lamp():
    """The green lamp of all libraries, 13 high; its light is at (0, -1.6, 9.2)."""
    parts = [golden([(0.0, 0.0), (3.4, 0.0), (3.5, 0.35), (3.1, 0.75), (1.5, 1.05), (0.7, 1.6), (0.5, 2.2), (0.85, 2.7), (0.5, 3.2), (0.4, 6.4), (0.8, 6.8), (0.4, 7.2), (0.36, 9.4)], 18)]
    parts.append(sweep(curve([(0, 0, 9.2), (0, 0.5, 11.6), (0, -0.6, 12.9), (0, -1.6, 12.2)], 9), 0.3, 7, "gold").paint(BRASS[1]))
    # The shade: a long roof of green glass, white inside.
    n = 15
    a = np.linspace(np.pi * 0.06, np.pi * 0.94, n)
    for r, tone, mat, sign in ((3.0, None, "glass", 1), (2.86, "#fff0c8", "glow", -1)):
        rows = []
        for x, k in ((-5.4, 0.72), (-4.9, 0.93), (-3.4, 1.0), (0, 1.02), (3.4, 1.0), (4.9, 0.93), (5.4, 0.72)):
            rows.append(np.stack([np.full(n, x), -1.6 + np.cos(a) * r * k, 8.9 + np.sin(a) * r * k], -1))
        grid = np.stack(rows)
        shell = lattice(grid, mat, False, 180)
        if tone:
            shell.paint(lambda p, n_: lin(tone) * (0.10 + 0.20 * step(11.8, 8.9, p[:, 2]))[:, None])
        else:
            shell.paint(lambda p, n_: blend(lin("#0f6a44"), lin("#3fd08a"), step(8.9, 12, p[:, 2])))
        out = shell.outward((0, -1.6, 9.2))
        parts.append(out if sign > 0 else out.flipped())
    edge = [(x, -1.6 + math.cos(np.pi * 0.06) * 3.0 * k * s, 8.9 + math.sin(np.pi * 0.06) * 3.0 * k) for s, order in ((1, 1), (-1, -1)) for x, k in ((-5.4, 0.72), (-4.9, 0.93), (-3.4, 1.0), (3.4, 1.0), (4.9, 0.93), (5.4, 0.72))[::order]]
    parts.append(sweep(np.array(edge + edge[:1]), 0.13, 5, "gold", caps=(False, False)).paint(BRASS[2]))
    parts.append(orb((0, -1.6, 9.6), 0.8, "glow", "#ffd48a", 10, 7))
    parts.append(orb((0, -1.6, 12.15), 0.42, "gold", BRASS[2], 9, 6))
    # A little chain to pull.
    parts += [orb((2.6, -3.9, 8.6 - 0.34 * k), 0.12, "gold", BRASS[2], 5, 3) for k in range(8)]
    parts.append(orb((2.6, -3.9, 5.7), 0.28, "gold", BRASS[1], 7, 5))
    return occlude(merge(parts), 0.35, 1.4, 12, ground=0.0, skip=("glow", "window", "eye", "glass")).object("reading_lamp")


@asset(2600, zoom=1.0, ground=False)
def lustre():
    """A chandelier of the library: a brass ring of stars and moons with eight candles, radius 1 around the origin; its chain
    is hung on at z = 1.15."""
    parts = [golden([(0.0, -0.92), (0.10, -0.86), (0.17, -0.74), (0.09, -0.64), (0.2, -0.5), (0.24, -0.36), (0.12, -0.24), (0.08, 0.1), (0.16, 0.24), (0.08, 0.4), (0.06, 0.95), (0.11, 1.05), (0.0, 1.15)], 14)]
    parts += [hoop(0.78, 0.045, 24, -0.16, sides=5, tone=BRASS[2]), hoop(0.70, 0.022, 24, -0.04, sides=3, tone=BRASS[1]), hoop(0.42, 0.03, 20, 0.36, sides=5, tone=BRASS[2])]
    for i in range(8):
        t = i / 8 * TAU
        c, s = math.cos(t), math.sin(t)
        d = np.array((c, s, 0))
        arm = curve([d * 0.16 + (0, 0, -0.42), d * 0.44 + (0, 0, -0.62), d * 0.78 + (0, 0, -0.36), d * 0.86 + (0, 0, -0.1)], 6)
        parts.append(sweep(arm, 0.032, 5, "gold").paint(BRASS[1]))
        at = d * 0.86
        parts.append(golden([(0.02, -0.12), (0.12, -0.08), (0.13, -0.05), (0.05, -0.02), (0.06, 0.05)], 8, (at[0], at[1])))
        parts.append(sweep([at + (0, 0, 0.02), at + (0, 0, 0.34)], [0.048, 0.042], 6, "cloth").paint(lambda p, n: blend(lin("#d8a868"), lin("#fff0d0"), step(0.02, 0.36, p[:, 2]))))
        parts.append(orb(at + (0, 0, 0.45), 0.055, "glow", "#ffc86a", 6, 5, 1.9))
        parts.append(sweep([d * 0.76 + (0, 0, -0.14), d * 0.42 + (0, 0, 0.36), d * 0.06 + (0, 0, 0.92)], 0.014, 3, "gold", caps=(False, False)).paint(BRASS[2]))
        # Stars and moons between the arms.
        u = t + TAU / 16
        q = np.array((math.cos(u) * 0.79, math.sin(u) * 0.79, -0.34))
        side = np.array((-math.sin(u), math.cos(u), 0))
        up = np.array((0, 0, 1.0))
        if i % 2:
            shape = [((0.15 if k % 2 == 0 else 0.066) * math.cos(k / 10 * TAU + np.pi / 2), (0.15 if k % 2 == 0 else 0.066) * math.sin(k / 10 * TAU + np.pi / 2)) for k in range(10)]
        else:
            shape = [(0.15 * math.cos(b), 0.15 * math.sin(b)) for b in np.linspace(0.9, 5.4, 9)] + [(0.05 + 0.11 * math.cos(b), 0.11 * math.sin(b)) for b in np.linspace(5.0, 1.3, 7)]
        flat = np.array([q + side * a + up * b for a, b in shape])
        for f in (0.02, -0.02):
            parts.append(fan(flat + np.array((math.cos(u), math.sin(u), 0)) * f, "gold", q + np.array((math.cos(u), math.sin(u), 0)) * f if i % 2 else None).facing((math.cos(u) * f, math.sin(u) * f, 0)).paint(BRASS[2]))
    return merge(parts).object("lustre")


@asset(820, zoom=1.0)
def candle():
    """A candle in a brass holder with a handle, 11 high; its flame is at z = 11.6."""
    parts = [golden([(0.0, 0.0), (3.0, 0.0), (3.6, 0.5), (3.7, 0.9), (3.4, 0.8), (2.6, 0.45), (1.2, 0.5), (1.15, 2.2), (1.4, 2.4), (1.3, 2.6), (1.0, 2.5)], 18)]
    parts.append(sweep(ring(1.0, 12, 0, "y", (4.4, 0, 1.3), 2.2, 4.4), 0.22, 6, "gold").paint(BRASS[1]))
    rows, colors = [], []
    a = np.arange(12) / 12 * TAU
    for k, (r, z) in enumerate(((1.0, 2.2), (0.98, 6.0), (0.95, 9.6), (0.9, 10.5), (0.55, 10.35), (0.0, 10.3))):
        drip = 0.16 * np.maximum(0, np.sin(a * 3 + k)) * (k in (1, 2))
        rows.append(np.stack([np.cos(a) * (r + drip), np.sin(a) * (r + drip), np.full(12, z) + (0.25 * np.sin(a * 2 + 1) if k == 3 else 0)], -1))
        colors.append(np.tile(lin(("#c89a60", "#ecd0a0", "#fff0d0", "#fff6e0", "#ffd890", "#ffb85a")[k]), (12, 1)))
    parts.append(lattice(np.stack(rows), "cloth", True, 60, np.stack(colors)))
    for t, z0, z1 in ((0.6, 9.8, 5.2), (2.9, 10.2, 7.0), (4.6, 9.6, 3.6)):
        c, s = math.cos(t), math.sin(t)
        parts.append(sweep([(c * 0.84, s * 0.84, z0), (c * 0.96, s * 0.96, (z0 + z1) / 2), (c * 0.98, s * 0.98, z1)], [0.16, 0.2, 0.3], 6, "cloth").paint("#fff0d0"))
    parts.append(sweep([(0, 0, 10.2), (0.05, 0, 11.0)], 0.07, 4, "cloth").paint("#4a2a1c"))
    parts.append(orb((0.05, 0, 11.75), 0.42, "glow", "#ffbe5a", 9, 7, 2.1))
    return occlude(merge(parts), 0.4, 1.2, 12, ground=0.0).object("candle")


# ========================================================================== on the great desk


@asset(1400, zoom=1.05)
def inkwell():
    """An inkwell of cut glass with a goose quill in it. The glass is 7 wide and 6 high, the quill reaches up to 25."""
    parts = [box((7.2, 7.2, 4.4), "glass", 0.7, (0, 0, 2.3)).paint(lambda p, n: blend(lin("#1c1c5a"), lin("#6a7ae0"), step(0.4, 4.4, p[:, 2])))]
    parts.append(box((5.6, 5.6, 2.6), "skin", 0.4, (0, 0, 1.7)).paint("#15103a"))
    parts.append(golden([(1.9, 4.3), (2.5, 4.5), (2.5, 4.9), (1.8, 5.0), (1.75, 5.6), (2.0, 5.8), (1.95, 6.1), (1.5, 6.1), (1.45, 5.2)], 18))
    parts.append(fan(ring(1.5, 14, 5.3)[:-1], "skin").facing((0, 0, 1)).paint("#1a1248"))
    line = curve([(0.4, 0.2, 4.0), (1.6, 0.6, 9.0), (4.0, 1.4, 16.0), (7.6, 2.4, 22.0), (11.0, 3.0, 25.4)], 12)
    parts.append(sweep(line, np.linspace(0.26, 0.08, 12), 5, "cloth").paint("#fff0d8"))
    n = 26
    dense = curve(line, n)
    for side, wide in ((-1, 1.5), (1, 2.5)):
        t = np.linspace(0, 1, n)
        reach = wide * np.sin(np.clip((t - 0.26) / 0.74, 0, 1) * np.pi) ** 0.55 * (1 + 0.12 * np.sign(np.sin(t * 60)))
        out = np.array((0.86, -0.1, -0.5)) * side
        edge = dense + out[None] * reach[:, None] + np.array((0.5, 0.1, 0.8))[None] * reach[:, None] * 0.5
        keep = t > 0.27
        grid = np.stack([dense[keep], (dense[keep] + edge[keep]) / 2 + (0, -0.12, 0), edge[keep]])
        tone = np.stack([np.tile(lin(c), (keep.sum(), 1)) for c in ("#f4ead8", "#ffffff", "#cfd6f0")])
        parts.append(lattice(grid, "petal", False, 180, tone).facing((0, -1, 0)))
    return occlude(merge(parts), 0.3, 1.2, 10, ground=0.0, skip=("glow", "window", "eye", "glass")).object("inkwell")


@asset(950, zoom=1.05)
def spectacles():
    """Reading glasses that somebody has put down open. 17 wide, the glasses stand up 7 high, look along -Y."""
    parts = []
    for s in (-1, 1):
        at = (s * 4.3, 0, 3.7)
        parts.append(hoop(3.5, 0.34, 22, 0, "y", at, 5, "gold", BRASS[1]))
        parts.append(fan(ring(3.4, 22, 0, "y", at)[:-1], "crystal").facing((0, -1, 0)).paint("#5a78b8"))
        parts.append(sweep(curve([(s * 7.8, 0, 4.6), (s * 8.6, 0.8, 4.7), (s * 8.5, 7, 4.5), (s * 8.1, 13, 3.6), (s * 7.7, 15.6, 0.7)], 11), 0.27, 6, "gold").paint(BRASS[1]))
        parts.append(orb((s * 1.35, 0.5, 2.6), 0.42, "skin", "#ffd8c0", 7, 5, 1.6))
    parts.append(sweep(curve([(-1.0, 0, 4.6), (0, -0.2, 5.5), (1.0, 0, 4.6)], 7), 0.3, 6, "gold").paint(BRASS[2]))
    return merge(parts).object("spectacles")


@asset(1550, zoom=1.0)
def cup():
    """A cup of linden tea on its saucer, 10 wide and 7 high, painted with little bats and a golden rim."""
    white, blue = "#f6efe4", "#3f63b0"
    parts = [turned_shape([(0.0, 0.1), (3.0, 0.1), (3.1, 0.35), (6.4, 1.3), (6.7, 1.55), (6.3, 1.55), (3.2, 0.75), (0.0, 0.7)], 26, "skin", (white, white, white, blue, white, white, white, white), 50)]
    parts.append(turned_shape([(1.9, 0.75), (2.1, 1.1), (3.3, 2.1), (4.2, 3.9), (4.5, 6.2), (4.7, 6.9), (4.4, 6.9), (4.15, 6.0), (3.9, 5.7)], 26, "skin", (white, white, white, white, blue, white, white, white, white), 50))
    parts.append(fan(ring(4.05, 22, 5.9)[:-1], "skin").facing((0, 0, 1)).paint("#d8963c"))
    parts += [hoop(4.62, 0.10, 26, 6.95, sides=5, tone=BRASS[2]), hoop(6.62, 0.09, 26, 1.56, sides=5, tone=BRASS[2])]
    parts.append(sweep(curve([(4.4, 0, 5.8), (6.4, 0, 5.9), (7.0, 0, 4.2), (5.8, 0, 2.9), (4.0, 0, 3.0)], 11), 0.36, 7, "skin").paint(white))
    wing = [(0.0, 0.2), (0.12, 0.5), (0.3, 0.3), (0.9, 0.62), (0.8, 0.0), (0.5, 0.12), (0.3, -0.12), (0.0, -0.42)]
    for i in range(5):
        t = -np.pi / 2 + (i - 2) * 0.72
        q = np.array([(x, z) for x, z in wing] + [(-x, z) for x, z in wing[::-1][1:-1]]) * 0.95
        r = lambda z: np.interp(z, (2.1, 3.9, 6.2), (3.32, 4.22, 4.52)) + 0.03  # noqa: E731
        p = np.array([(math.cos(t + x / 4.3) * r(4.4 + z), math.sin(t + x / 4.3) * r(4.4 + z), 4.4 + z) for x, z in q])
        parts.append(fan(p, "skin", np.array((math.cos(t) * (r(4.4) + 0.02), math.sin(t) * (r(4.4) + 0.02), 4.4))).facing((math.cos(t), math.sin(t), 0)).paint(blue))
    parts.append(sweep([(-2.5, -1.4, 5.9), (-3.8, -2.6, 9.4), (-4.4, -3.2, 10.6)], [0.16, 0.18, 0.34], 6, "metal").paint("#d8dcec"))
    return occlude(merge(parts), 0.4, 1.4, 14, ground=0.0).object("cup")


@asset(420, zoom=1.0)
def pencil():
    """A pencil as thick as a tree trunk: 34 long along X, 2.4 thick, chewed at its end. It lies on z = 0."""
    a = np.arange(6) / 6 * TAU + TAU / 12
    r = 1.2
    parts = []
    rows, colors = [], []
    for x, k, c in ((-15.2, 1.0, "#e8b23c"), (10.8, 1.0, "#e8b23c")):
        rows.append(np.stack([np.full(6, x), np.cos(a) * r * k, np.sin(a) * r * k + 1.05], -1))
        colors.append(np.stack([lin(("#e8a834", "#f4c050", "#fff0a0", "#f4c050", "#d8942c", "#b87820")[i]) for i in range(6)]))
    parts.append(lattice(np.stack(rows), "skin", True, 20, np.stack(colors)))
    point = [np.stack([np.full(6, x), np.cos(a) * q, np.sin(a) * q + 1.05], -1) for x, q in ((10.8, r), (15.2, 0.36))]
    parts.append(lattice(np.stack(point), "cloth", True, 40, np.stack([np.tile(lin("#f2cf98"), (6, 1))] * 2)))
    tip = [np.stack([np.full(6, x), np.cos(a) * q, np.sin(a) * q + 1.05], -1) for x, q in ((15.2, 0.36), (16.6, 0.03))]
    parts.append(lattice(np.stack(tip), "skin", True, 60, np.stack([np.tile(lin("#3a3440"), (6, 1))] * 2)))
    parts.append(turned_shape([(1.24, -17.4), (1.3, -17.2), (1.3, -16.9), (1.22, -16.7), (1.3, -16.4), (1.22, -16.1), (1.3, -15.8), (1.26, -15.1)], 12, "metal", ["#c8d0e0"] * 8, 50).moved((0, 0, 1.05), (0, np.pi / 2, 0)))
    parts.append(turned_shape([(0.0, -19.4), (0.8, -19.3), (1.14, -18.8), (1.14, -17.3)], 12, "cloth", ("#f07a86", "#f58a94", "#f07a86", "#d8606c"), 60).moved((0, 0, 1.05), (0, np.pi / 2, 0)))
    return merge(parts).moved((0, 0, 0.1)).object("pencil")


@asset(1700, zoom=1.0)
def hourglass():
    """An hourglass, 14 high, its sand still running."""
    parts = [golden([(0.0, z), (3.7, z), (3.9, z + 0.3), (3.9, z + 0.8), (3.5, z + 1.1), (0.0, z + 1.1)], 18, mat="wood") for z in (0.0, 12.9)]
    for p in parts:
        p.paint(WALNUT[2])
    parts += [hoop(3.9, 0.14, 20, z, sides=5, tone=BRASS[2]) for z in (0.55, 13.45)]
    for i in range(3):
        t = i / 3 * TAU + 0.5
        parts.append(golden([(0.2, 1.1), (0.34, 1.6), (0.2, 2.2), (0.24, 6.6), (0.4, 7.0), (0.24, 7.4), (0.2, 11.8), (0.34, 12.4), (0.2, 12.9)], 8, (math.cos(t) * 3.2, math.sin(t) * 3.2)))
    # The glass itself cannot be seen, only the light on it.
    glass = curve([(0.6, 0, 1.1), (2.3, 0, 1.5), (2.65, 0, 3.0), (2.2, 0, 4.8), (0.7, 0, 6.4), (0.3, 0, 7.0), (0.7, 0, 7.6), (2.2, 0, 9.2), (2.65, 0, 11.0), (2.3, 0, 12.5), (0.6, 0, 12.9)], 15)
    for i in range(5):
        t = i / 5 * TAU
        parts.append(sweep(np.stack([glass[:, 0] * math.cos(t), glass[:, 0] * math.sin(t), glass[:, 2]], -1), 0.07, 3, "crystal", caps=(False, False)).paint("#9cc4ff"))
    sand = "#f4c25a"
    parts.append(turned_shape([(2.2, 1.3), (2.5, 2.4), (1.4, 3.2), (0.0, 4.3)], 14, "cloth", (sand, sand, "#ffdc8a", "#fff0b8"), 60))
    parts.append(turned_shape([(0.2, 7.0), (0.6, 7.6), (1.7, 8.7), (1.3, 8.6), (0.0, 8.0)], 14, "cloth", (sand, sand, sand, "#ffdc8a", sand), 60))
    parts.append(sweep([(0, 0, 7.0), (0, 0, 4.2)], 0.09, 4, "glow", caps=(False, False)).paint(lin("#ffd88a") * 0.4))
    return occlude(merge(parts), 0.35, 1.2, 12, ground=0.0, skip=("glow", "window", "eye", "glass")).object("hourglass")


@asset(1700, zoom=1.0)
def night_book():
    """The Book of Nights, open at the page: 34 wide, 24 deep, 5 high. Its pages shine; the game writes nothing on them."""
    parts = []
    for s in (-1, 1):
        block_ = merge(leaves(15.4, 22.0, 2.0, 12, 2, 0, 5, 0.3, 1.2, 0.6)).moved((0, 0, 1.0))
        block_.paint(lambda p, n: blend(lin("#b8965a"), lin("#fff0cc"), step(0.6, 3.0, p[:, 2]) * 0.8 + 0.15 * np.sign(np.sin(p[:, 2] * 22)) * (n[:, 2] < 0.4)))
        # The open page: its material is `cap`, which shines; the picture on it is drawn in the game.
        sheet = leaves(15.1, 21.4, 1.75, 14, 2, 0, 5, 0.3, 1.2, 0.6)[0].moved((0, 0, 1.55)).mat("cap").paint("#fff2d0")
        whole = merge(block_, box((16.6, 23.8, 0.9), "skin", 0.25, (8.4, 0, 0.5)).paint("#26326e"), *[box((2.6, 2.6, 1.2), "gold", 0.3, (15.6, y, 0.5)).paint(BRASS[2]) for y in (-10.9, 10.9)])
        both = merge(whole, sheet) if s > 0 else merge(whole, sheet).moved(scale=(-1, 1, 1))
        on_page = both.m == cave.MATS.index("cap")
        q = both.p[on_page]
        both.uv[on_page] = np.stack([(q[..., 0] + 15.1) / 30.2, (q[..., 1] + 10.7) / 21.4], -1)
        parts.append(both)
    parts.append(sweep([(0, -11.9, 0.5), (0, 11.9, 0.5)], 0.9, 8, "skin").paint("#1c2658"))
    # The ribbon that marks the page.
    line = curve([(0.4, 11.0, 2.4), (0.8, 4, 2.6), (0.9, -6, 2.6), (1.4, -12.4, 1.8), (1.8, -14.6, 0.3)], 12)
    strip = np.stack([line + (-0.55, 0, 0), line + (0.55, 0, 0)])
    parts.append(lattice(strip, "cloth", False, 180, np.tile(lin("#d8384a"), (2, 12, 1))).facing((0, 0, 1)))
    return occlude(merge(parts), 0.3, 1.5, 12, ground=0.0).object("night_book")


@asset(1300, zoom=1.05)
def telescope():
    """A brass telescope on three wooden legs, 26 high; it looks up along -Y."""
    parts = []
    tube_ = [(1.0, -9.0), (1.15, -8.8), (1.15, -7.6), (0.95, -7.4), (0.95, -5.6), (1.3, -5.4), (1.3, 0.4), (1.7, 0.7), (1.7, 7.4), (2.1, 7.7), (2.1, 9.6), (1.75, 9.8), (1.7, 9.0)]
    barrel = golden(tube_, 18)
    barrel = merge(barrel, fan(ring(1.72, 18, 9.1)[:-1], "crystal").facing((0, 0, 1)).paint("#7fb4ff"), turned_shape([(1.36, -5.2), (1.36, 0.2)], 18, "skin", ("#5a2a30", "#7a3a40"), 180))
    parts.append(barrel.moved((0, 0, 19.0), (np.radians(62), 0, 0)))
    parts.append(golden([(0.0, 14.8), (1.2, 14.9), (1.4, 15.4), (0.7, 16.0), (0.6, 17.4), (0.95, 17.9), (0.4, 18.4)], 14))
    parts.append(orb((1.5, 0, 18.7), 0.7, "gold", BRASS[2], 9, 6))
    for i in range(3):
        t = i / 3 * TAU + np.pi / 6
        c, s = math.cos(t), math.sin(t)
        for k in (-1, 1):
            a, b = np.array((c * 0.9 - s * k * 0.45, s * 0.9 + c * k * 0.45, 15.2)), np.array((c * 7.2 - s * k * 0.24, s * 7.2 + c * k * 0.24, 0.4))
            parts.append(sweep([a, b], [0.36, 0.28], 4, "wood", angle=30).paint(WALNUT[2]))
        parts.append(golden([(0.0, 0.0), (0.4, 0.1), (0.62, 0.7), (0.5, 1.3)], 8, (c * 7.2, s * 7.2)))
        parts.append(sweep([(c * 3.9, s * 3.9, 8.0), (0, 0, 7.4)], 0.12, 4, "gold", caps=(False, False)).paint(BRASS[1]))
    parts.append(orb((0, 0, 7.4), 0.45, "gold", BRASS[2], 8, 5))
    return occlude(merge(parts), 0.4, 1.4, 12, ground=0.0).object("telescope")


# ====================================================================================== the house


CREAM, OCHRE, OCHRE_DARK = "#f2dfbf", "#dba865", "#a8743f"
TILE, TILE_LIGHT = "#8e4438", "#b8604a"
COPPER, COPPER_LIGHT, COPPER_DARK = "#3f8a7a", "#7cc8ae", "#255a58"
WARM = ("#ff9a36", "#ffd488", "#ffb855")
COLD = ("#1c2a5c", "#35509a", "#26386f")


def arch(half, tall, count=12, z=0.0, x=0.0):
    """Outline of an opening with a round top, counter-clockwise seen from -Y, as (x, z)."""
    a = np.linspace(0, np.pi, count + 1)
    return [(x - half, z), (x + half, z)] + [(x + math.cos(t) * half, z + tall - half + math.sin(t) * half) for t in a[0 if tall > half else 1 :]] + ([(x - half, z)] if False else [])


def pane(x, z, half, tall, lit, y=-0.3, frame=1.0, round_=True, panes=True, fine=True):
    """A window on a wall that looks along -Y: frame of stone, glass, bars; `lit` = somebody has forgotten to put out the lamp."""
    outline = arch(half, tall, 8 if fine else 5, z, x) if round_ else [(x - half, z), (x + half, z), (x + half, z + tall), (x - half, z + tall)]
    flat = np.array([(u, y, w) for u, w in outline])
    tones = WARM if lit else COLD
    glass = fan(flat, "window").facing((0, -1, 0)).paint(lambda p, n: blend(lin(tones[0]), lin(tones[1]), step(z, z + tall, p[:, 2])) * (0.62 if lit else 0.8))
    line = np.array([(u, y - 0.25, w) for u, w in outline + outline[:1]])
    parts = [glass, sweep(line, 0.66 * frame, 4 if fine else 3, "stone", caps=(False, False), angle=60).paint(CREAM)]
    if panes:
        parts += [box((0.34, 0.3, tall - 0.6), "wood", 0.0, (x, y - 0.18, z + tall / 2), bottom=False).paint(CREAM)]
        parts += [box((half * 2 - 0.4, 0.3, 0.34), "wood", 0.0, (x, y - 0.18, z + tall * k)).paint(CREAM) for k in (0.34, 0.66)]
    if fine:
        parts.append(box((half * 2 + 2.6, 1.8, 0.9), "stone", 0.0, (x, y - 0.5, z - 0.6)).paint(CREAM))
    return parts


def cornice(x0, x1, z, y, deep, steps=((0.6, 1.2), (1.5, 1.0), (2.5, 1.4)), tone=CREAM):
    """A cornice that grows outwards from below; `steps` = (how far it stands out, height)."""
    parts, at = [], z
    for out, tall in steps:
        parts.append(box((x1 - x0 + out * 2, deep + out, tall), "stone", 0.0, ((x0 + x1) / 2, y + deep / 2 - out / 2, at + tall / 2)).paint(tone))
        at += tall
    return parts


def pilaster(x, z0, z1, y, wide=4.2, deep=1.4):
    parts = [box((wide, deep, z1 - z0 - 5), "plaster", 0.0, (x, y - deep / 2, (z0 + z1) / 2 - 0.4)).paint(CREAM)]
    parts.append(box((wide + 1.6, deep + 1.2, 2.4), "stone", 0.0, (x, y - deep / 2 - 0.3, z0 + 1.2)).paint(CREAM))
    parts.append(box((wide + 1.2, deep + 1.0, 1.0), "stone", 0.2, (x, y - deep / 2 - 0.3, z1 - 0.5)).paint(CREAM))
    # The capital: two curls and a leaf, in gold.
    for s in (-1, 1):
        parts.append(sweep(np.array([(x + s * (wide / 2 - 0.3 + 0.9 * math.cos(a) * (1 - a / 9)), y - deep - 0.5, z1 - 2.3 + 0.9 * math.sin(a) * (1 - a / 9)) for a in np.linspace(0, 5.6, 6)]), 0.3, 3, "gold").paint(BRASS[1]))
    parts.append(orb((x, y - deep - 0.2, z1 - 2.4), 0.95, "gold", BRASS[1], 6, 4, 1.3))
    return parts


def urn(at, size=1.0):
    return turned_shape([(0.9, 0.0), (1.1, 0.4), (0.4, 1.2), (1.6, 3.0), (1.6, 4.2), (1.2, 5.1), (0.3, 6.4), (0.0, 7.0)], 7, "stone", [CREAM] * 8, 50).moved(at, scale=size)


def onion(at, radius, tall, ribs=8):
    """A helmet of green copper as they stand on Bohemian towers, with a golden ball and a star on its top."""
    shape = np.array([(1.08, 0.0), (1.12, 0.03), (0.92, 0.09), (0.86, 0.13), (1.02, 0.2), (1.16, 0.3), (1.12, 0.4), (0.86, 0.5), (0.5, 0.59), (0.34, 0.66), (0.4, 0.69), (0.42, 0.74), (0.24, 0.8), (0.1, 0.9), (0.05, 1.0)])
    sides = ribs * 2
    a = np.arange(sides) / sides * TAU
    rows, tones = [], []
    for r, z in shape:
        bump = 1 + 0.045 * np.where(np.arange(sides) % 2 == 0, 1, -1) * (0.15 < z < 0.6)
        rows.append(np.stack([np.cos(a) * r * radius * bump, np.sin(a) * r * radius * bump, np.full(sides, z * tall)], -1))
        k = np.where(np.arange(sides) % 2 == 0, 0.75, 0.25)[:, None]
        tones.append(lin(COPPER) * (1 - k) + lin(COPPER_LIGHT) * k if z > 0.05 else np.tile(lin(COPPER_DARK), (sides, 1)))
    parts = [lattice(np.stack(rows), "skin", True, 60, np.stack(tones))]
    parts.append(orb((0, 0, tall * 1.02), radius * 0.16, "gold", BRASS[2], 9, 7))
    parts.append(sweep([(0, 0, tall), (0, 0, tall * 1.2)], [radius * 0.05, radius * 0.02], 4, "gold").paint(BRASS[1]))
    star = [((0.3 if k % 2 == 0 else 0.13) * radius * math.cos(k / 10 * TAU + np.pi / 2), (0.3 if k % 2 == 0 else 0.13) * radius * math.sin(k / 10 * TAU + np.pi / 2)) for k in range(10)]
    for y in (-0.12, 0.12):
        parts.append(fan(np.array([(u, y * radius * 0.3, tall * 1.24 + w) for u, w in star]), "gold", (0, y * radius * 0.6, tall * 1.24)).facing((0, y, 0)).paint(BRASS[2]))
    return merge(parts).moved(at)


def _golden_owl(size, at):
    clay = Clay((-3.4, -3.0, -0.2), (3.4, 3.0, 9.4), 0.16)
    clay.add(ball((0, 0.1, 3.4), (2.3, 1.9, 2.9)), 0.3)
    clay.add(ball((0, -0.1, 6.6), (2.1, 1.8, 1.7)), 0.5)
    for s in (-1, 1):
        clay.add(ball((s * 0.95, -1.35, 6.75), (1.06, 0.62, 1.06)), 0.18)
        clay.add(cone((s * 1.35, -0.4, 7.7), (s * 1.95, -0.5, 9.0), 0.62, 0.12), 0.25)
        clay.add(ball((s * 2.4, 0.2, 3.9), (0.8, 1.4, 2.6), (0.12, s * 0.3, 0)), 0.14)
    clay.add(cone((0, -1.75, 6.6), (0, -2.35, 5.75), 0.36, 0.1), 0.10)
    body = clay.keep(low=0.0, k=0.08).body(1)
    edge = body.ridges(12)
    body.paint(lambda p, n: blend(lin(BRASS[0]), lin(BRASS[2]), 0.55 + 0.5 * edge + 0.2 * n[:, 2]))
    eyes_ = [orb((s * 0.95, -1.9, 6.75), 0.55, "glow", "#ffd070", 8, 5) for s in (-1, 1)]
    return merge(body.reduce(460, "gold"), eyes_).moved(at, scale=size)


@asset(15500, zoom=1.0, ground=False, views=(dict(night=True, yaw=20, pitch=2), dict(night=False, yaw=-28, pitch=10), dict(night=False, yaw=0, pitch=0), dict(night=False, yaw=40, pitch=30)))
def library():
    """The Night Library from outside. The way leads along Y through its great window: 34 wide, from z = -15 to 30.
    The hill lies at z = -46."""
    ground = -46.0
    parts = []
    # The middle of the front, with the hole of the window.
    outline = [(17.0, -15.0), (17.0, 13.0)] + [(17 * math.cos(a), 13 + 17 * math.sin(a)) for a in np.linspace(0, np.pi, 19)[1:]] + [(-17.0, -15.0), (-8.5, -15.0), (0.0, -15.0), (8.5, -15.0)]
    half, low, high = 31.0, ground, 46.0

    def rim(x, z):
        k = min(half / max(abs(x), 1e-6), (high if z > 0 else -low) / max(abs(z), 1e-6))
        return x * k, z * k

    inner = np.array([(x, -6.0, z) for x, z in outline])
    grid = []
    for k in (0.0, 0.25, 1.0):
        row = []
        for x, z in outline:
            u, w = rim(x, z)
            row.append((x + (u - x) * k, -6.0, z + (w - z) * k))
        grid.append(row)
    front = lattice(np.array(grid), "plaster", True, 30).facing((0, -1, 0)).paint(lambda p, n: blend(lin(OCHRE_DARK), lin("#e6bb7c"), 0.3 + 0.7 * step(ground, 6, p[:, 2])))
    parts.append(front.box_mapped())
    # Corners of the rectangle that the rays do not reach.
    for s in (-1, 1):
        for z in (low, high):
            near = [(17.0 * s, z / abs(z) * 14, 0)]
            pts = [rim(x, w) for x, w in outline if x * s > 0]
            on_side = [q for q in pts if abs(abs(q[0]) - half) < 0.01 and q[1] * z > 0]
            on_edge = [q for q in pts if abs(q[1] - z) < 0.01]
            if on_side and on_edge:
                a = max(on_side, key=lambda q: abs(q[1]))
                b = max(on_edge, key=lambda q: abs(q[0]))
                tri = np.array([(a[0], -6.0, a[1]), (half * s, -6.0, z), (b[0], -6.0, b[1])])
                parts.append(Part(tri, [(0, 1, 2)], "plaster").facing((0, -1, 0)).box_mapped().paint(lambda p, n: blend(lin(OCHRE_DARK), lin("#e6bb7c"), 0.3 + 0.7 * step(ground, 6, p[:, 2]))))
        parts.append(box((0.4, 8.0, high - low), "plaster", 0.0, (s * half, -2.0, (low + high) / 2)).paint(OCHRE))
    # How thick the wall is, and the frame of the window.
    reveal = lattice(np.stack([inner, inner + (0, 11.0, 0)]), "plaster", True, 40)
    parts.append(reveal.facing((0, 0, 1)).paint(lambda p, n: blend(lin("#fff0cc"), lin("#e0a860"), step(-6, 5, p[:, 1]))))
    ring_ = np.array([(x, -6.6, z) for x, z in outline])
    parts.append(sweep(np.concatenate([ring_, ring_[:1]]) * (1.07, 1, 1.055), 1.7, 7, "stone", caps=(False, False)).paint(CREAM))
    parts.append(sweep(np.concatenate([ring_, ring_[:1]]) * (1.0, 1.07, 1.0), 0.5, 5, "gold", caps=(False, False)).paint(BRASS[2]))
    for s in (-1, 1):
        parts += pilaster(s * 25.6, -14, 45, -6.0, 5.0, 1.6)
        for z in (-28.0, -36.0):
            parts.append(box((9.0, 0.8, 6.4), "stone", 0.3, (s * 24.4, -6.2, z)).paint("#e9c88e"))
    for i in range(7):
        a = (i - 3) * 0.36
        parts.append(sweep([(math.sin(a) * 1.2, -8.6, 31.4), (math.sin(a) * 5.0, -8.2, 32.4 + math.cos(a) * 5.4)], [0.45, 1.1], 5, "gold").paint(BRASS[1 + i % 2]))
    parts.append(orb((0, -9.2, 31.6), 1.5, "gold", BRASS[2], 8, 6))
    # Its sill is a balcony.
    parts.append(box((44, 9, 2.0), "stone", 0.4, (0, -9.4, -17.4)).paint(CREAM))
    for i in range(15):
        x = -20.3 + i * 2.9
        if abs(x) > 13.5:
            parts.append(golden([(0.5, 0), (0.7, 0.4), (0.34, 1.0), (0.8, 2.2), (0.36, 3.6), (0.6, 4.4)], 5, (x, -13.0)).moved((0, 0, -16.4)).mat("stone").paint(CREAM))
    for s in (-1, 1):
        parts.append(box((8.8, 1.6, 0.9), "stone", 0.2, (s * 17.6, -13.0, -11.6)).paint(CREAM))
        parts.append(sweep(curve([(s * 15, -6, -26), (s * 15, -9.5, -24.6), (s * 15, -12, -20.6), (s * 15, -12.6, -18.6)], 7), 1.3, 6, "stone").paint(CREAM))
    # The door below it, with steps and two lamps.
    door = arch(6.4, 19, 10, ground + 2.6)
    parts.append(fan(np.array([(x, -6.5, z) for x, z in door]), "wood", (0, -6.5, ground + 12)).facing((0, -1, 0)).paint("#5a2c22"))
    parts.append(sweep(np.array([(x * 1.1, -7.0, z) for x, z in door[1:] + door[:1]]), 1.2, 6, "stone").paint(CREAM))
    parts += [box((0.5, 0.5, 18), "gold", 0.0, (0, -6.9, ground + 11.5)).paint(BRASS[1])] + [orb((s * 1.6, -7.2, ground + 10.5), 0.6, "gold", BRASS[2], 7, 5) for s in (-1, 1)]
    for k in range(3):
        parts.append(box((22 - k * 3.4, 9 - k * 2.4, 1.0), "stone", 0.2, (0, -10.4 + k * 1.2, ground + 0.4 + k * 0.95)).paint(CREAM))
    for s in (-1, 1):
        parts.append(golden([(0.8, 0), (0.9, 0.6), (0.3, 1.4), (0.26, 7.6), (0.7, 8.0), (0.5, 8.4)], 8, (s * 11.4, -13)).moved((0, 0, ground)))
        parts.append(orb((s * 11.4, -13, ground + 9.6), 1.2, "glow", "#ffc36a", 9, 7))
    # Wings on both sides.
    for s in (-1, 1):
        front = np.array([[(s * x, 0.0, z) for x in (31, 46, 62, 77)] for z in (low, -20, 10, high)], float)
        parts.append(lattice(front, "plaster", False, 30).facing((0, -1, 0)).box_mapped().paint(lambda p, n: blend(lin(OCHRE_DARK), lin(OCHRE), 0.25 + 0.75 * step(ground, 10, p[:, 2]))))
        for i, x in enumerate((40, 54, 68)):
            parts += pane(s * x, 4.0, 4.2, 26, (i + (s > 0)) % 3 == 1, -0.2)
            parts += pane(s * x, -30.0, 3.8, 18, (i * 2 + (s > 0)) % 5 == 2, -0.2, round_=False)
            parts.append(sweep(np.array([(s * x - 6, -0.8, 32.6), (s * x, -1.6, 36.4), (s * x + 6, -0.8, 32.6)]), 0.9, 4, "stone").paint(CREAM))
        parts.append(box((46.4, 2, 2.4), "stone", 0.3, (s * 54, -0.3, -6.4)).paint(CREAM))
        parts.append(box((47, 3, 5), "stone", 0.4, (s * 54, -0.3, ground + 2.4)).paint(STONE))
        for x in (33.4, 47, 61):
            parts += pilaster(s * x, -5, 45, 0.0)
        parts += cornice(31 if s > 0 else -76, 76 if s > 0 else -31, 45, 0, 3)
        # Its roof, broken like a hat, with dormers.
        x0, x1 = (30.0, 78.0) if s > 0 else (-78.0, -30.0)
        slope = np.array([[(x0, -3.5, 48.6), (x1, -3.5, 48.6)], [(x0, 4.5, 63.0), (x1 - s * 0 - (4 if s > 0 else 0), 4.5, 63.0)], [(x0, 20, 71.0), (x1 - (9 if s > 0 else 0), 20, 71.0)]])
        if s < 0:
            slope[1][0][0], slope[2][0][0] = x0 + 4, x0 + 9
        parts.append(lattice(slope, "roof", False, 30).facing((0, -1, 0.4)).paint(lambda p, n: blend(lin(TILE), lin(TILE_LIGHT), step(48, 71, p[:, 2]))))
        parts.append(lattice(slope[1:] * (1, -1, 1) + (0, 40, 0), "roof", False, 30).facing((0, 1, 0.4)).paint(TILE))
        for i, x in enumerate((42, 60)):
            parts.append(box((8, 11, 9), "plaster", 0.2, (s * x, 3.4, 54.6)).paint(OCHRE))
            parts += pane(s * x, 51.6, 2.0, 5.6, (i + (s > 0)) % 2 == 0, -2.3, 0.7, True, False, False)
            hat = np.array([[(s * x - 5.2, y, 58.8), (s * x, y, 62.6), (s * x + 5.2, y, 58.8)] for y in (-3.6, 9)])
            parts.append(lattice(hat, "roof", False, 20).facing((0, 0, 1)).paint(TILE_LIGHT))
            parts.append(Part(np.array([(s * x - 4, -2.2, 58.8), (s * x + 4, -2.2, 58.8), (s * x, -2.2, 62)]), [(0, 1, 2)], "plaster").facing((0, -1, 0)).paint(OCHRE))
        for x, y in ((50, 14), (70, 17)):
            parts.append(box((3.6, 3.6, 15), "plaster", 0.2, (s * x, y, 71)).paint(CREAM))
            parts.append(box((4.6, 4.6, 1.2), "stone", 0.2, (s * x, y, 78.6)).paint(STONE))
        parts += [urn((s * x, -1.6, 48.6), 0.9) for x in (33, 47.5, 61.5, 74.5)]
        # The round tower at the corner.
        tower = [(12.6, ground), (12.6, ground + 5), (11.2, ground + 6), (10.8, -8), (11.8, -7), (11.8, -5), (10.8, -4), (10.6, 45), (12.6, 47), (13.0, 49), (12.8, 50), (10.6, 50.6), (10.6, 60), (12.6, 62), (12.9, 64)]
        parts.append(turned_shape(tower, 18, "plaster", (STONE, STONE, OCHRE_DARK, OCHRE, CREAM, CREAM, OCHRE, "#e6bb7c", CREAM, CREAM, CREAM, "#e6bb7c", "#e6bb7c", CREAM, CREAM), 40, (s * 82, 6)))
        for z, tall, lit in ((-34, 12, True), (4, 20, s < 0), (31, 9, True), (52.0, 7, s > 0)):
            for turn in (-0.5, 0.42):
                q = merge(pane(0, z, 2.1, tall, lit if turn > 0 else not lit, 0.0, 0.8, True, tall > 8, False))
                parts.append(q.moved((s * 82 + math.sin(turn) * 11.0, 6 - math.cos(turn) * 11.0, 0), (0, 0, turn)))
        parts.append(onion((s * 82, 6, 63.6), 11.6, 36))
    # The gable over the window, with curls, a moon and the golden owl.
    parts += cornice(-31, 31, 45, -6, 4)
    g = [(-30, 48.6), (30, 48.6), (29, 52), (24, 54.4), (21.6, 59), (22.4, 63.4), (18.6, 66), (13.4, 67.6), (11.2, 73), (11, 77.6), (-11, 77.6), (-11.2, 73), (-13.4, 67.6), (-18.6, 66), (-22.4, 63.4), (-21.6, 59), (-24, 54.4), (-29, 52)]
    face = np.array([(x, -5.6, z) for x, z in g])
    parts.append(fan(face, "plaster", (0, -5.6, 60)).facing((0, -1, 0)).box_mapped().paint(lambda p, n: blend(lin(OCHRE), lin("#f0cc92"), step(48, 78, p[:, 2]))))
    parts.append(lattice(np.stack([np.concatenate([face, face[:1]]), np.concatenate([face, face[:1]]) + (0, 5, 0)]), "stone", False, 30).outward((0, -3, 60)).paint(CREAM))
    edge = np.array([(x, -6.2, z) for x, z in g[1:] + g[:1]])
    parts.append(sweep(curve(edge[:9], 20), 1.0, 5, "stone").paint(CREAM))
    parts.append(sweep(curve(edge[8:], 20), 1.0, 5, "stone").paint(CREAM))
    for s in (-1, 1):
        for x, z, r in ((25.4, 55.6, 3.0), (16.4, 68.6, 2.6)):
            a = np.linspace(0, 8.0, 14)
            parts.append(sweep(np.stack([s * (x + np.cos(a) * r * (1 - a / 10)), np.full(14, -6.8), z + np.sin(a) * r * (1 - a / 10)], -1), 0.62, 4, "gold").paint(BRASS[1]))
        parts.append(urn((s * 28.4, -4, 52.4), 1.15))
    parts.append(dial([(8.2, -5.9), (8.4, -6.6), (7.2, -7.0), (6.6, -6.4)], 28, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[1]), 40).moved((0, 0, 60)))
    parts.append(fan(ring(6.7, 26, -6.3, "y", (0, 0, 60))[:-1], "window").facing((0, -1, 0)).paint(lin("#2a3f8c") * 0.8))
    b = np.linspace(0.75, 5.53, 15)
    moon = [(4.6 * math.cos(q) + 0.6, 4.6 * math.sin(q)) for q in b] + [(1.5 + 3.5 * math.cos(q), 3.5 * math.sin(q)) for q in np.linspace(5.1, 1.18, 11)]
    parts.append(slab([(-x, z + 60) for x, z in moon][::-1], 0.6, "gold").moved((0, -6.4, 0)).paint(BRASS[2]))
    parts.append(box((25, 8, 2.2), "stone", 0.3, (0, -3.6, 78.6)).paint(CREAM))
    parts.append(_golden_owl(1.75, (0, -3.4, 79.6)))
    # The great dome behind it all.
    y = 92.0
    drum = [(45, 68), (45, 69), (46.6, 70), (46.6, 72), (43.4, 73), (43.4, 86), (46.4, 88), (47.4, 90.6), (46, 91.4)]
    parts.append(turned_shape(drum, 32, "plaster", (OCHRE_DARK, OCHRE, CREAM, CREAM, "#e6bb7c", "#e6bb7c", CREAM, CREAM, CREAM), 35, (0, y)))
    for i in range(9):
        t = (i - 4) * 0.36
        parts.append(merge(pane(0, 73.8, 3.6, 11, i % 3 != 1, 0.0, 0.9, True, True, False)).moved((math.sin(t) * 43.7, y - math.cos(t) * 43.7, 0), (0, 0, t)))
    sides = 32
    a = np.arange(sides) / sides * TAU
    rows, tones = [], []
    for k in np.linspace(0, 1, 11):
        r, z = 44.5 * math.cos(k * 1.40), 91.4 + 38 * math.sin(k * 1.40)
        bump = 1 + 0.022 * np.where(np.arange(sides) % 2 == 0, 1, -1)
        rows.append(np.stack([np.cos(a) * r * bump, y + np.sin(a) * r * bump, np.full(sides, z)], -1))
        q = np.where(np.arange(sides) % 2 == 0, 0.85, 0.2)[:, None]
        tones.append((lin(COPPER) * (1 - q) + lin(COPPER_LIGHT) * q) * (0.78 + 0.3 * k))
    parts.append(lattice(np.stack(rows), "skin", True, 50, np.stack(tones)))
    parts.append(turned_shape([(9.0, 127.6), (9.0, 129), (7.0, 130), (7.0, 140), (9.0, 142), (9.2, 143)], 14, "stone", (CREAM,) * 6, 40, (0, y)))
    for i in range(7):
        t = (i - 3) * 0.45
        parts.append(merge(pane(0, 131.4, 1.3, 7.4, True, 0.0, 0.6, True, False, False)).moved((math.sin(t) * 7.0, y - math.cos(t) * 7.0, 0), (0, 0, t)))
    parts.append(onion((0, y, 142.6), 7.6, 22, 7))
    whole = merge(parts)
    # Nothing here is quite straight.
    whole = whole.warped(lambda p: p + np.stack([1.5 * np.sin((p[:, 2] + 46) / 44), 0 * p[:, 0], 1.5 * np.sin(p[:, 0] / 27.0) * step(8, 60, np.abs(p[:, 0])) + 0.0 * p[:, 0]], -1))
    return whole.object("library")


@asset(620, zoom=1.0, ground=False)
def casement():
    """One leaf of the great window, its hinge on the Z axis: 16.6 wide along +X, from z = -14.6 to the round top."""
    parts = []
    w = 16.6
    top = lambda x: 13 + math.sqrt(max(0.0, 17.0**2 - (17.0 - x) ** 2)) - 0.5  # noqa: E731
    xs = np.linspace(0.6, w, 9)
    line = [(0.5, -14.6), (w, -14.6)] + [(x, top(x)) for x in xs[::-1]]
    frame = np.array([(x, 0, z) for x, z in line + line[:1]])
    parts.append(sweep(frame, 0.75, 5, "wood", caps=(False, False)).paint(CREAM))
    parts.append(sweep(frame * (1, 1, 1) + (0, -0.62, 0), 0.2, 4, "gold", caps=(False, False)).paint(BRASS[2]))
    columns = [0.6 + (w - 0.6) * k / 3 for k in range(4)]
    for x in columns[1:3]:
        parts.append(box((0.5, 0.6, top(x) + 14.4), "wood", 0.0, (x, 0, (top(x) - 14.6) / 2)).paint(CREAM))
    heights = [-14.6 + k * 6.9 for k in range(7)]
    for z in heights[1:]:
        left = next((x for x in np.linspace(0.6, w, 40) if top(x) >= z), w)
        parts.append(box((w - left, 0.6, 0.5), "wood", 0.0, ((w + left) / 2, 0, z)).paint(CREAM))
    for i in range(3):
        for k in range(7):
            x0, x1, z0, z1 = columns[i], columns[i + 1], heights[k], heights[k] + 6.9
            q = [(x0, min(z0, top(x0))), (x1, min(z0, top(x1))), (x1, min(z1, top(x1))), (x0, min(z1, top(x0)))]
            if q[2][1] - q[1][1] < 0.1:
                continue
            tone = lin(WARM[(i * 2 + k) % 3]) * (0.5 + 0.1 * ((i + k * 3) % 4))
            parts.append(Part(np.array([(x, 0, z) for x, z in q]), [(0, 1, 2), (0, 2, 3)], "window").facing((0, -1, 0)).paint(tone))
            parts.append(Part(np.array([(x, 0.05, z) for x, z in q]), [(0, 1, 2), (0, 2, 3)], "window").facing((0, 1, 0)).paint(tone))
    parts.append(orb((w - 0.6, -1.0, 0.0), 0.62, "gold", BRASS[2], 8, 6))
    return merge(parts).object("casement")


@asset(1500, zoom=1.0)
def postern():
    """The little back door of the library, 30 wide and 30 high, in a piece of its wall. The door stands ajar: ink runs out below it.
    It stands on z = 0."""
    parts = [box((30, 14, 24), "plaster", 0.3, (0, 7, 11)).paint(lambda p, n: blend(lin(OCHRE_DARK), lin(OCHRE), 0.2 + 0.8 * step(0, 16, p[:, 2])))]
    door = arch(5.6, 16, 10, 0.4)
    parts.append(fan(np.array([(x, -0.15, z) for x, z in door]), "skin", (0, -0.15, 8)).facing((0, -1, 0)).paint("#120c28"))
    parts.append(sweep(np.array([(x * 1.14, -0.5, z * 1.03) for x, z in door[1:] + door[:1]]), 1.2, 6, "stone").paint(CREAM))
    leaf = arch(5.4, 15.6, 10, 0.6)
    front, back = [fan(np.array([(x + 5.4, y, z) for x, z in leaf]), "wood", (5.4, y, 8)).facing((0, y + 0.3, 0)).paint("#7a4030") for y in (-0.6, 0.0)]
    parts.append(merge(front, back, orb((9.4, -0.9, 7.6), 0.5, "gold", BRASS[2], 7, 5)).moved((-5.4, -0.3, 0), (0, 0, -1.15)))
    parts += cornice(-15, 15, 23, 0, 14, ((0.5, 0.9), (1.2, 0.8), (1.9, 1.1)))
    roof = np.array([[(-17, -2.4, 25.6), (17, -2.4, 25.6)], [(-13, 7, 33), (13, 7, 33)]])
    parts.append(lattice(roof, "roof", False, 30).facing((0, -1, 1)).paint(lambda p, n: blend(lin(TILE), lin(TILE_LIGHT), step(25, 33, p[:, 2]))))
    for s in (-1, 1):
        parts.append(Part(np.array([(s * 17, -2.4, 25.6), (s * 17, 16, 25.6), (s * 13, 7, 33)]), [(0, 1, 2)], "roof").facing((s, 0, 0)).paint(TILE))
        parts += pane(s * 10.4, 8, 1.8, 7.4, s > 0, -0.1, 0.8, True, False)
        parts.append(sweep(curve([(s * 7.6, 0, 13.4), (s * 7.6, -1.6, 14.6), (s * 7.6, -2.6, 13.8)], 5), 0.2, 5, "metal").paint("#4a4460"))
        parts.append(orb((s * 7.6, -2.6, 12.6), 0.86, "glow", "#ffb85e", 9, 6, 1.2))
    parts.append(orb((0, -1.4, 19.4), 1.5, "gold", BRASS[1], 9, 6))
    for k in range(3):
        parts.append(box((15 + k * 3, 3.0, 0.9), "stone", 0.15, (0, -2.0 - k * 2.6, 0.1 - k * 0.8)).paint(STONE))
    return occlude(merge(parts), 0.45, 2.2, 14).object("postern")


if __name__ == "__main__":
    run("books", ASSETS, 6, dict(zoom=1.2))

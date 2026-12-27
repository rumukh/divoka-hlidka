"""Inside and on the deck of the mosquitoes' largest ship: engine room, galley, masts -> public/models/fleet.glb

    blender.exe --background --factory-startup --python tools/blender/fleet.py
    ... --python tools/blender/fleet.py -- --only stove,engine     previews of some assets only

The kit (parts, sweeps, turned shapes) lives in cave.py. The ships themselves are in hazards.py; the hull around
these things is built by the game (src/view/scenes/fleet.ts). Everything looks along -Y, to the way of the hero.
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


RED, CREAM, WINE = "#e8304e", "#ffe6c0", "#7a1f3c"
BRASS = ("#a8702c", "#e0a040", "#ffd36b", "#fff0b8")
COPPER = ("#7a3a24", "#b45c34", "#e08a4c", "#ffc890")
IRON = ("#4a4862", "#6e6c8c", "#9a9ab8", "#d4d6ea")
OAK = ("#9a6640", "#c08a58", "#dca872", "#f0c894")


def circle(radius, count, z=0.0, axis="z", at=(0, 0, 0)):
    """A closed ring of points around an axis."""
    a = np.linspace(0, TAU, count + 1)
    c, s, o = np.cos(a) * radius, np.sin(a) * radius, np.full(count + 1, float(z))
    p = {"z": (c, s, o), "y": (c, o, s), "x": (o, c, s)}[axis]
    return np.stack(p, -1) + np.asarray(at, float)


def hoop(radius, thick, count, z=0.0, axis="z", at=(0, 0, 0), sides=5, mat="gold", tone=BRASS[1]):
    return sweep(circle(radius, count, z, axis, at), thick, sides, mat, caps=(False, False)).paint(tone)


def rivets(radius, count, z, size=0.06, mat="gold", tone=BRASS[2], turn=0.0):
    out = []
    for i in range(count):
        a = i / count * TAU + turn
        out.append(orb((math.cos(a) * radius, math.sin(a) * radius, z), size, mat, tone, 5, 3))
    return merge(out)


def gauge(at, size=0.3, turn=0.0, value=0.7):
    """A round pressure gauge that looks along -Y."""
    face = dial([(size, 0.10), (size * 1.08, 0.0), (size * 0.96, -0.08), (size * 0.84, -0.05)], 12, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[0]), 40)
    pane = dial([(size * 0.85, -0.045), (0.0, -0.05)], 12, "glow", (lin("#ffe9b0") * 0.42, lin("#fff6dc") * 0.5), 180)
    a = math.radians(220 - 260 * value)
    tip = np.array((math.cos(a), 0, math.sin(a))) * size * 0.68
    hand = sweep([(-tip[0] * 0.2, -0.08, -tip[2] * 0.2), (tip[0], -0.08, tip[2])], [size * 0.07, size * 0.03], 3, "skin").paint("#c0203c")
    return merge(face, pane, hand).moved(at, (0, 0, turn))


# =================================================================================== engine room


@asset(2150)
def boiler():
    """A copper boiler, as round as a mosquito after dinner. The pipe goes up to 13."""
    pot = [(1.45, 0.0), (1.62, 0.10), (1.62, 0.34), (1.50, 0.42), (1.74, 1.3), (1.84, 2.4), (1.74, 3.5), (1.50, 4.3), (1.04, 4.95), (0.62, 5.2), (0.46, 5.35), (0.46, 5.8), (0.62, 5.9), (0.62, 6.05), (0.42, 6.15)]
    tone = [IRON[0], IRON[1], IRON[2], COPPER[0], COPPER[1], COPPER[2], COPPER[2], COPPER[1], COPPER[2], COPPER[3], COPPER[1], COPPER[1], BRASS[2], BRASS[2], BRASS[0]]
    parts = [turned_shape(pot, 20, "gold", tone, 50)]
    parts.append(sweep([(0, 0, 6.0), (0, 0, 9.0), (0, 0, 13.0)], 0.40, 9, "gold", caps=(False, False)).paint(lambda p, n: ramp(p[:, 2], (6.0, COPPER[1]), (13.0, COPPER[2]))))
    for z in (7.6, 10.4):
        parts.append(turned_shape([(0.40, z), (0.56, z), (0.56, z + 0.26), (0.40, z + 0.26)], 10, "gold", (BRASS[0], BRASS[2], BRASS[2], BRASS[0]), 30))
    for r, z in ((1.80, 1.62), (1.80, 3.18)):
        parts += [hoop(r + 0.03, 0.09, 20, z), rivets(r + 0.12, 14, z, 0.07)]
    # The fire door looks at the way: a grate with embers behind it, and something like a grin.
    y = -1.72
    parts.append(dial([(0.80, 0.25), (0.86, 0.0), (0.76, -0.12), (0.64, -0.06)], 14, "metal", (IRON[0], IRON[2], IRON[3], IRON[0]), 40).moved((0, y, 1.35)))
    parts.append(dial([(0.66, -0.05), (0.34, -0.02), (0.0, 0.0)], 14, "glow", (lin("#ff5a1e") * 0.5, lin("#ff9a3a") * 0.9, lin("#ffe08a") * 1.1), 180).moved((0, y, 1.35)))
    for k in range(-2, 3):
        x = k * 0.24
        h = math.sqrt(max(0.62**2 - x * x, 0.01))
        parts.append(sweep([(x, y - 0.12, 1.35 - h), (x, y - 0.12, 1.35 + h)], 0.05, 4, "metal", caps=(False, False)).paint(IRON[1]))
    parts.append(gauge((-0.55, -1.72, 2.62), 0.32, -0.28, 0.85))
    parts.append(gauge((0.55, -1.72, 2.62), 0.32, 0.28, 0.6))
    # A valve wheel, and a pipe that leaves at the side.
    parts.append(merge(hoop(0.42, 0.06, 12, 0.0, "y", tone=RED, mat="skin"), *[sweep([(0, 0, 0), (math.cos(a) * 0.42, 0, math.sin(a) * 0.42)], 0.04, 4, "skin").paint(RED) for a in (0.5, 2.6, 4.7)], sweep([(0, -0.1, 0), (0, 0.5, 0)], 0.09, 6, "gold").paint(BRASS[1])).moved((0, -1.95, 3.7)))
    side = curve([(1.55, 0, 3.6), (2.5, 0, 3.7), (2.75, 0, 3.2), (2.75, 0, 1.2), (2.75, 0, 0.0)], 9)
    parts.append(sweep(side, 0.22, 7, "gold", caps=(False, False)).paint(COPPER[2]))
    parts.append(turned_shape([(0.22, 1.5), (0.34, 1.5), (0.34, 1.7), (0.22, 1.7)], 8, "gold", (BRASS[1],) * 4, 30, (2.75, 0)))
    return occlude(merge(parts), 0.6, 1.4, 16, ground=0.0).object("boiler")


@asset(2200, zoom=1.1)
def engine():
    """A steam engine. Children: `engine_wheel` (turns around Y), `engine_piston` (slides along X), `engine_rod`
    (from the piston to the pin of the wheel, 3.4 long along +X; the pin is 1.15 from the hub)."""
    parts = [box((9.4, 2.2, 0.5), "metal", 0.08, (0, 0.2, 0.25)).paint(IRON[1])]
    for x in (-4.2, -1.5, 1.2, 4.2):
        parts += [orb((x, -0.75, 0.52), 0.13, "metal", IRON[3], 6, 3)]
    # The cylinder lies on the left, its end caps are brass.
    barrel_ = turned_shape([(0.0, -1.45), (0.95, -1.45), (1.05, -1.3), (1.05, -1.1), (0.86, -1.05), (0.86, 1.05), (1.05, 1.1), (1.05, 1.3), (0.95, 1.45), (0.0, 1.45)], 16, "gold", (BRASS[1], BRASS[2], BRASS[2], BRASS[0], COPPER[1], COPPER[2], BRASS[0], BRASS[2], BRASS[2], BRASS[1]), 40)
    parts.append(barrel_.moved((-3.1, 0.2, 2.6), (0, np.pi / 2, 0)))
    for z in (-1.2, 1.2):
        parts.append(merge([orb((-3.1 + z, 0.2 + math.cos(a) * 0.95, 2.6 + math.sin(a) * 0.95), 0.08, "metal", IRON[3], 5, 3) for a in np.arange(10) / 10 * TAU]))
    parts.append(box((1.5, 1.4, 1.5), "metal", 0.12, (-3.1, 0.2, 1.1)).paint(IRON[1]))
    parts.append(box((1.9, 0.9, 0.6), "gold", 0.1, (-3.1, 0.2, 3.75)).paint(COPPER[2]))
    parts.append(sweep(curve([(-3.1, 0.2, 4.0), (-3.1, 0.2, 5.6), (-3.1, 0.9, 6.3), (-3.1, 1.6, 6.4)], 8), 0.26, 8, "gold", caps=(False, False)).paint(COPPER[2]))
    parts.append(gauge((-3.1, -0.36, 3.75), 0.24, 0, 0.4))
    # Two rails for the piston, and the stand of the wheel.
    for z in (2.15, 3.05):
        parts.append(sweep([(-1.7, 0.2, z), (0.7, 0.2, z)], 0.07, 5, "metal").paint(IRON[3]))
    parts.append(box((0.24, 0.6, 1.3), "metal", 0.05, (0.7, 0.2, 2.6)).paint(IRON[1]))
    for y in (-0.15, 0.95):
        leg = np.array([(1.5, y, 0.4), (2.55, y, 2.95), (3.05, y, 2.95), (4.1, y, 0.4), (3.5, y, 0.4), (2.8, y, 2.2), (2.1, y, 0.4)])
        parts.append(slab([(x, z) for x, _, z in leg], 0.22, "metal", 0.03).paint(IRON[1]).moved((0, y, 0)))
        parts.append(dial([(0.42, 0.14), (0.42, -0.14), (0.0, -0.18)], 10, "gold", (BRASS[0], BRASS[2], BRASS[1]), 40).moved((2.8, y, 2.6)))
    obj = occlude(merge(parts), 0.6, 1.2, 14, ground=0.0).object("engine")

    hub = np.array((2.8, 0.4, 2.6))
    wheel = [hoop(2.15, 0.20, 26, 0.0, "y", sides=6, mat="skin", tone=RED), hoop(1.92, 0.07, 26, 0.0, "y", sides=4, tone=BRASS[2])]
    for i in range(6):
        a = i / 6 * TAU
        d = np.array((math.cos(a), 0, math.sin(a)))
        wheel.append(sweep([d * 0.3, d * 1.1 + (0, 0, 0), d * 2.05], [0.17, 0.10, 0.14], 5, "skin", caps=(False, False)).paint(lambda p, n: ramp(np.linalg.norm(p, axis=1), (0.3, WINE), (2.0, RED))))
    wheel.append(turned_shape([(0.0, -0.36), (0.36, -0.36), (0.42, -0.2), (0.42, 0.2), (0.36, 0.36), (0.0, 0.36)], 12, "gold", (BRASS[2], BRASS[2], BRASS[1], BRASS[1], BRASS[2], BRASS[2]), 40).moved(rotation=(np.pi / 2, 0, 0)))
    # The pin on which the rod pulls sits on a counterweight.
    wheel.append(merge(sweep([(0, -0.42, 0), (1.15, -0.42, 0)], [0.24, 0.20], 6, "gold").paint(BRASS[1]), sweep([(1.15, -0.8, 0), (1.15, -0.2, 0)], 0.13, 7, "metal").paint(IRON[3])))
    child = merge(wheel).moved(tuple(hub)).object("engine_wheel", hub)
    child.location, child.parent = hub, obj

    foot = np.array((-0.6, 0.2, 2.6))
    piston = merge(sweep([(-2.2, 0, 0), (0, 0, 0)], 0.13, 7, "metal").paint(IRON[3]), box((0.5, 0.62, 0.78), "gold", 0.08).paint(BRASS[1]))
    child = piston.moved(tuple(foot)).object("engine_piston", foot)
    child.location, child.parent = foot, obj
    rod = merge(box((3.1, 0.16, 0.26), "metal", 0.04, (1.7, 0, 0)).paint(IRON[3]), *[hoop(0.24, 0.08, 10, 0.0, "y", (x, 0, 0), 4) for x in (0.0, 3.4)])
    foot = foot + (0, -0.52, 0)
    child = rod.moved(tuple(foot)).object("engine_rod", foot)
    child.location, child.parent = foot, obj
    return obj


@asset(620, zoom=1.2, ground=False)
def gearwheel():
    """A cogwheel of radius 1 around Y, 0.24 thick."""
    n, parts = 12, []
    ring = []
    for i in range(n):
        for a, r in ((-0.30, 0.82), (-0.18, 1.0), (0.18, 1.0), (0.30, 0.82)):
            t = (i + a) / n * TAU
            ring.append((math.cos(t) * r, math.sin(t) * r))
    ring = np.array(ring)
    inner = np.array([(math.cos(t) * 0.62, math.sin(t) * 0.62) for t in np.arctan2(ring[:, 1], ring[:, 0])])
    for y, side in ((-0.12, -1), (0.12, 1)):
        rows = np.stack([np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], -1) for q in (ring, inner)])
        parts.append(lattice(rows, "gold", True, 20).facing((0, side, 0)).paint(BRASS[1]))
    rows = np.stack([np.stack([ring[:, 0], np.full(len(ring), y), ring[:, 1]], -1) for y in (-0.12, 0.12)])
    parts.append(lattice(rows, "gold", True, 20).outward().paint(BRASS[2]))
    rows = np.stack([np.stack([inner[:, 0], np.full(len(inner), y), inner[:, 1]], -1) for y in (-0.12, 0.12)])
    inside = lattice(rows, "gold", True, 20).outward().flipped()
    parts.append(inside.paint(BRASS[0]))
    for i in range(5):
        a = i / 5 * TAU + 0.2
        d = np.array((math.cos(a), 0, math.sin(a)))
        parts.append(sweep([d * 0.12, d * 0.66], [0.09, 0.07], 4, "gold", caps=(False, False)).paint(BRASS[1]))
    parts.append(turned_shape([(0.0, -0.19), (0.16, -0.19), (0.22, -0.12), (0.22, 0.12), (0.16, 0.19), (0.0, 0.19)], 10, "metal", (IRON[3], IRON[3], IRON[1], IRON[1], IRON[3], IRON[3]), 40).moved(rotation=(np.pi / 2, 0, 0)))
    return merge(parts).object("gearwheel")


@asset(330, zoom=1.2, ground=False)
def porthole():
    """A brass frame for a round window of radius 1; it covers a square hole of 2.1."""
    frame = dial([(1.60, 0.12), (1.62, -0.02), (1.52, -0.14), (1.16, -0.16), (1.02, -0.06), (0.98, 0.30)], 20, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[3], BRASS[1], BRASS[0]), 40)
    bolts = [orb((math.cos(a) * 1.34, -0.17, math.sin(a) * 1.34), 0.10, "metal", IRON[3], 6, 3) for a in np.arange(8) / 8 * TAU + 0.2]
    cross = [sweep([(-1.0, 0.06, 0), (1.0, 0.06, 0)], 0.05, 4, "gold", caps=(False, False)).paint(BRASS[1]), sweep([(0, 0.06, -1.0), (0, 0.06, 1.0)], 0.05, 4, "gold", caps=(False, False)).paint(BRASS[1])]
    return merge(frame, *bolts, *cross).object("porthole")


# ======================================================================================== galley


def pot_(at, radius, high, tone=COPPER, lid_=True, handle=True):
    x, y, z = at
    out = [turned_shape([(radius * 0.86, 0), (radius, 0.06), (radius, high), (radius * 1.08, high + 0.03), (radius * 1.08, high + 0.09), (radius * 0.94, high + 0.09)], 14, "gold", (tone[0], tone[1], tone[2], tone[3], tone[3], tone[1]), 40, (x, y)).moved((0, 0, z))]
    if lid_:
        out.append(turned_shape([(radius * 1.02, high + 0.07), (radius * 0.7, high + 0.20), (0.0, high + 0.26)], 14, "gold", (tone[2], tone[3], tone[2]), 60, (x, y)).moved((0, 0, z)))
        out.append(orb((x, y, z + high + 0.32), 0.09, "skin", RED, 7, 4))
    else:
        out.append(turned_shape([(radius * 0.94, high - 0.05), (0.0, high - 0.02)], 14, "cap", ("#c05a2a", "#ff9a4a"), 180, (x, y)).moved((0, 0, z)))
    if handle:
        for s in (-1, 1):
            out.append(sweep(curve([(x + s * radius, y, z + high * 0.8), (x + s * (radius + 0.22), y, z + high * 0.86), (x + s * (radius + 0.22), y, z + high * 0.6), (x + s * radius, y, z + high * 0.55)], 6), 0.045, 4, "gold").paint(BRASS[1]))
    return merge(out)


@asset(1700)
def stove():
    """The kitchen range: three pots, and a chimney that goes up to 13."""
    parts = [box((5.2, 2.2, 0.3), "metal", 0.05, (0, 0, 0.15)).paint(IRON[0]), box((4.9, 2.0, 1.9), "metal", 0.10, (0, 0, 1.25)).paint(IRON[1]), box((5.3, 2.3, 0.16), "metal", 0.05, (0, 0, 2.26)).paint(IRON[2])]
    for x, lit in ((-1.6, True), (0.0, True), (1.6, False)):
        parts.append(box((1.36, 0.10, 1.2), "metal", 0.05, (x, -1.03, 1.3)).paint(IRON[2]))
        parts.append(sweep([(x - 0.4, -1.16, 1.72), (x + 0.4, -1.16, 1.72)], 0.05, 5, "gold").paint(BRASS[2]))
        for k in range(3):
            parts.append(box((0.9, 0.04, 0.11), "glow" if lit else "metal", 0.0, (x, -1.09, 1.0 + k * 0.2)).paint(np.clip(lin("#ffa23a") * 0.9, 0, 1) if lit else IRON[0]))
    parts.append(sweep([(-2.6, -1.3, 2.05), (2.6, -1.3, 2.05)], 0.06, 6, "gold").paint(BRASS[2]))
    parts += [box((0.09, 0.3, 0.09), "gold", 0.0, (x, -1.2, 2.05)).paint(BRASS[1]) for x in (-2.4, 0, 2.4)]
    parts += [pot_((-1.55, -0.1, 2.34), 0.72, 1.0), pot_((0.15, 0.1, 2.34), 0.56, 0.62, BRASS, False)]
    # A frying pan with two eggs.
    parts.append(turned_shape([(0.0, 0.05), (0.52, 0.05), (0.62, 0.20), (0.67, 0.20), (0.56, 0.0), (0.0, 0.0)], 14, "metal", (IRON[0], IRON[0], IRON[1], IRON[2], IRON[1], IRON[1]), 40, (1.7, -0.35)).moved((0, 0, 2.34)))
    parts.append(sweep([(2.3, -0.5, 2.5), (3.3, -0.85, 2.66)], [0.06, 0.08], 5, "wood").paint(OAK[1]))
    for x, y in ((1.55, -0.2), (1.9, -0.52)):
        parts += [turned_shape([(0.24, 0.07), (0.17, 0.10), (0.0, 0.10)], 9, "cloth", ("#fffaf0", "#ffffff", "#ffffff"), 180, (x, y)).moved((0, 0, 2.34)), orb((x, y, 2.45), 0.085, "cap", "#ffc02a", 7, 4, 0.7)]
    pipe_ = curve([(2.0, 0.6, 2.3), (2.0, 0.6, 4.6), (2.0, 0.7, 6.0), (2.0, 0.7, 13.0)], 9)
    parts.append(sweep(pipe_, 0.30, 8, "metal", caps=(False, False)).paint(IRON[1]))
    for z in (3.2, 6.4, 9.6):
        parts.append(turned_shape([(0.30, z), (0.40, z), (0.40, z + 0.2), (0.30, z + 0.2)], 9, "gold", (BRASS[1],) * 4, 30, (2.0, 0.65)))
    return occlude(merge(parts), 0.6, 1.0, 16, ground=0.0).object("stove")


@asset(1600)
def washtub():
    """A tub full of foam, radius 2.6; the edge is 2.2 above the ground, so that captains look over it."""
    n = 22
    parts = []
    rng = np.random.default_rng(5)
    for i in range(n):
        a0, a1 = (i + 0.04) / n * TAU, (i + 0.96) / n * TAU
        tone = lin(OAK[int(rng.integers(0, 4))]) * rng.uniform(0.85, 1.05)
        rows = []
        for r, z in ((2.18, 0.0), (2.36, 0.7), (2.52, 1.4), (2.62, 2.2), (2.44, 2.2)):
            rows.append([(math.cos(a) * r, math.sin(a) * r, z) for a in (a0, a1)])
        parts.append(lattice(np.array(rows), "wood", False, 30).outward().paint(tone))
    parts.append(turned_shape([(2.10, 0.02), (2.16, 1.9)], n, "wood", ("#6a4630", "#8a5f42"), 180))
    for r, z in ((2.30, 0.42), (2.55, 1.72)):
        parts.append(sweep(circle(r, 24, z), 0.09, 4, "gold", caps=(False, False), squash=1.7).paint(BRASS[2]))
    # Foam: heaps of soft balls, white with a bluish shade.
    clay = Clay((-2.6, -2.6, 1.3), (2.6, 2.6, 4.0), 0.10)
    clay.add(ball((0, 0, 1.75), (2.2, 2.2, 0.6)), 0.1)
    for k in range(34):
        a, q = k * 2.39996, math.sqrt((k + 0.5) / 34)
        r = rng.uniform(0.36, 0.72) * (1.1 - 0.3 * q)
        clay.add(ball((math.cos(a) * q * 2.0, math.sin(a) * q * 2.0, 2.15 + (1 - q) * 0.95 + rng.uniform(-0.1, 0.2)), r), 0.08)
    foam = clay.body(1)
    ridge = foam.ridges(14)
    foam.paint(lambda p, nn: blend(blend(lin("#c8d8ff"), lin("#ffffff"), step(-0.4, 0.5, ridge)), lin("#ffd8f0"), 0.4 * step(0.2, 0.8, fnoise(p, 1.2, 2, 4))))
    parts.append(foam.reduce(620, "cloth"))
    # Plates that already have it behind them, and a brush.
    for x, y, z, tilt, turn in ((1.35, -1.1, 2.75, 1.05, 0.5), (0.7, -1.7, 2.62, 1.2, 0.1), (-1.5, -0.7, 2.8, 0.9, -0.9)):
        plate = turned_shape([(0.0, 0.02), (0.40, 0.02), (0.62, 0.12), (0.64, 0.10), (0.42, -0.04), (0.0, -0.04)], 14, "skin", ("#fff6e8", "#ffffff", "#7a9cff", "#ffffff", "#e0dcf0", "#e0dcf0"), 40)
        parts.append(plate.moved((x, y, z), (tilt, 0.2, turn)))
    return occlude(merge(parts), 0.4, 0.8, 14, ground=0.0).object("washtub")


@asset(1150, zoom=1.2)
def plates():
    """A crooked tower of dirty plates, 3 high, with a cup on top."""
    rng = np.random.default_rng(9)
    parts, x, y = [], 0.0, 0.0
    tones = (("#fff6e8", "#ff8a9a"), ("#fff6e8", "#7a9cff"), ("#e8f4ff", "#ffc24a"), ("#fff6e8", "#6ac8b0"))
    for i in range(15):
        x += rng.uniform(-0.07, 0.07) + 0.012
        y += rng.uniform(-0.05, 0.05)
        size = 0.80 + 0.12 * math.sin(i * 1.9)
        a, b = tones[int(rng.integers(0, 4))]
        parts.append(turned_shape([(size * 0.55, 0.0), (size, 0.12), (size * 0.97, 0.16), (size * 0.6, 0.06)], 11, "skin", (a, b, b, a), 40).moved((x, y, i * 0.17), (rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), i)))
    parts.append(turned_shape([(0.24, 0.0), (0.34, 0.08), (0.42, 0.5), (0.36, 0.5), (0.0, 0.42)], 10, "skin", ("#ffe6c0", "#ff8a9a", "#fff6e8", "#ffe6c0", "#8a4a2a"), 40).moved((x, y, 15 * 0.17), (0.12, -0.1, 0)))
    parts.append(hoop(0.16, 0.045, 8, 0.0, "y", (x + 0.5, y, 15 * 0.17 + 0.26), 4, "skin", "#ff8a9a"))
    return merge(parts).object("plates")


@asset(1250, zoom=1.1, ground=False)
def pans():
    """A rail with everything a cook needs; 7 long, hangs from z = 0."""
    parts = [sweep([(-3.5, 0, -0.5), (3.5, 0, -0.5)], 0.08, 6, "gold").paint(BRASS[2])]
    parts += [sweep([(x, 0, 0), (x, 0, -0.5)], 0.05, 4, "metal").paint(IRON[2]) for x in (-3.2, 0, 3.2)]

    def hung(x, part, long):
        hook = sweep(curve([(x, 0, -0.42), (x, -0.10, -0.55), (x, 0, -0.72)], 5), 0.035, 4, "metal").paint(IRON[3])
        return merge(hook, part.moved((x, 0, -0.7 - long)))

    for x, r, tone in ((-2.8, 0.62, COPPER), (-1.35, 0.46, IRON), (2.75, 0.55, COPPER)):
        pan = dial([(r, 0.10), (r * 1.06, -0.02), (r * 0.98, -0.12), (r * 0.8, 0.0), (0.0, 0.02)], 14, "gold" if tone is COPPER else "metal", (tone[1], tone[3], tone[2], tone[1], tone[2]), 40)
        back = dial([(r, 0.10), (0.0, 0.14)], 14, "gold" if tone is COPPER else "metal", (tone[1], tone[0]), 40).facing((0, 1, 0))
        grip = sweep([(0, 0, r), (0, 0, r + 0.75)], [0.07, 0.05], 5, "wood").paint(OAK[1])
        parts.append(hung(x, merge(pan, back, grip), r + 0.75))
    ladle = merge(sweep([(0, 0, 0), (0, 0, -1.25)], 0.045, 5, "metal").paint(IRON[3]), orb((0, -0.12, -1.42), 0.24, "metal", IRON[2], 9, 5, 0.8))
    parts.append(hung(-0.35, ladle, 0.0))
    # A string of sausages, and one of garlic.
    line = [(0.55 + 0.15 * math.sin(i * 1.5), 0.05 * math.cos(i * 2.1), -0.7 - i * 0.40) for i in range(6)]
    for i, (a, b) in enumerate(zip(line, line[1:])):
        a, b = np.array(a), np.array(b)
        parts.append(sweep([a, a * 0.8 + b * 0.2, a * 0.2 + b * 0.8, b], [0.03, 0.15, 0.15, 0.03], 7, "cap").paint(("#c8503a", "#e0704a")[i % 2]))
    for i in range(7):
        parts.append(orb((1.55 + 0.14 * (-1) ** i, -0.05, -0.85 - i * 0.23), 0.17, "skin", ("#fff2e0", "#f0dcea")[i % 2], 7, 5, 1.1))
    parts.append(sweep([(1.55, 0, -0.5), (1.55, 0, -2.4)], 0.03, 3, "cloth", caps=(False, False)).paint("#c8a878"))
    return merge(parts).object("pans")


@asset(1150, zoom=1.1, ground=False)
def socks():
    """What smells like that: a line of striped socks for six feet each, 9 long, hangs at z = 0."""
    xs = np.linspace(-4.5, 4.5, 17)
    sag = lambda x: -0.55 * (1 - (x / 4.5) ** 2)  # noqa: E731
    parts = [rope(np.stack([xs, 0 * xs, sag(xs)], -1), 0.05, 4, "#e8cb9c")]
    tones = ((RED, CREAM), ("#5ad0c0", "#fff2dc"), ("#b98cff", "#ffe08a"), ("#ff9a4a", CREAM), (RED, CREAM), ("#6a9cff", "#fff2dc"))
    for i, x in enumerate(np.linspace(-3.7, 3.7, 6)):
        z, turn = float(sag(x)), 0.10 * math.sin(i * 2.2)
        one, two = tones[i]
        # Leg, heel and toe: bands of two colours, thick enough to have been worn for a month.
        line = curve([(0, 0, 0.05), (0, 0, -0.7), (0.02, 0, -1.15), (0.25, 0, -1.42), (0.62, 0, -1.48)], 10)
        r = np.array([0.20, 0.19, 0.18, 0.18, 0.19, 0.21, 0.23, 0.22, 0.20, 0.10])
        bands = np.stack([np.tile(lin(one if k % 2 else two), (8, 1)) for k in range(10)])
        parts.append(sweep(line, r, 8, "cloth", bands, squash=0.62).moved((x, 0, z), (0, turn, 0)))
        parts.append(box((0.07, 0.12, 0.26), "wood", 0.0, (x, 0, z + 0.06)).paint(OAK[3]))
    return merge(parts).object("socks")


@asset(560, zoom=1.1, ground=False)
def hammock():
    """7 long, hangs at z = 0; with a blanket and a pillow. The lowest place is at -1.5."""
    xs = np.linspace(-1, 1, 11)
    deep = -1.45 * (1 - np.abs(xs) ** 2.2)
    wide = 0.95 * (1 - np.abs(xs) ** 4) + 0.06
    ys = np.linspace(-1, 1, 7)
    rows = np.array([[(x * 2.7, y * w * 0.9, z + 0.62 * abs(y) ** 1.8 * w) for y in ys] for x, z, w in zip(xs, deep, wide)])
    colors = np.stack([np.tile(lin(CREAM if k % 2 else "#6a86d8"), (7, 1)) for k in range(11)])
    parts = [lattice(rows, "cloth", False, 60, colors).facing((0, 0, 1)), lattice(rows - (0, 0, 0.05), "cloth", False, 60, colors * 0.7).facing((0, 0, -1))]
    for s in (-1, 1):
        for y in (-0.5, 0, 0.5):
            parts.append(sweep([(s * 2.6, y * 0.2, -0.05), (s * 3.5, 0, 0.35)], 0.03, 3, "cloth", caps=(False, False)).paint("#e8cb9c"))
    parts.append(orb((-1.75, 0, -0.35), 0.5, "cloth", "#ffffff", 9, 6, 0.5))
    return merge(parts).object("hammock")


# ========================================================================================== deck


@asset(1450, zoom=1.2)
def mast():
    """A mast of radius 1, 26 high, striped like a sweet; its middle is at z = 0."""
    rows, half = 47, 5
    z = np.linspace(-13, 13, rows)[:, None]
    stripes = []
    for k, tone in enumerate((RED, CREAM)):
        # The grid turns with the stripes, so that their edges are clean.
        a = (k + np.arange(half + 1)[None, :] / half) * math.pi - z / 6.5 * TAU
        stripes.append(lattice(np.stack([np.cos(a) * 0.9, np.sin(a) * 0.9, np.broadcast_to(z, a.shape)], -1), "wood", False, 60).paint(tone))
    parts = [merge(stripes).smooth(60).shade(lambda p, n: 0.9 + 0.1 * p[:, 0] / 0.9)]
    for q in (-9.0, -3.4, 3.4, 9.0):
        parts.append(turned_shape([(0.88, q - 0.32), (1.0, q - 0.32), (1.03, q), (1.0, q + 0.32), (0.88, q + 0.32)], 12, "gold", (BRASS[0], BRASS[2], BRASS[1], BRASS[2], BRASS[0]), 30))
    # Ropes that lead up on both sides.
    for s in (-1, 1):
        parts.append(rope(np.stack([np.full(9, s * 1.02), np.full(9, -0.35), np.linspace(-13, 13, 9)], -1), 0.07, 4, "#e8cb9c"))
    return merge(parts).object("mast")


@asset(920)
def funnel():
    """A ship's funnel, 5 high, leaning back, with a golden crown around the top."""
    tone = (IRON[1], IRON[1], RED, RED, CREAM, CREAM, RED, RED, "#2a2440", "#2a2440", "#14102a")
    shape = [(1.75, 0.0), (1.75, 0.3), (1.5, 0.35), (1.42, 2.1), (1.42, 2.15), (1.38, 3.1), (1.38, 3.15), (1.35, 4.2), (1.38, 4.25), (1.42, 5.0), (1.12, 5.0)]
    part = merge(turned_shape(shape, 18, "metal", tone, 40), turned_shape([(1.14, 4.9), (0.0, 4.2)], 18, "glow", (lin("#a83a1a") * 0.4, lin("#ff8a3a") * 0.6), 180))
    parts = [part, hoop(1.44, 0.09, 18, 5.0), hoop(1.44, 0.06, 18, 0.45)]
    for i in range(6):
        t = i / 6 * TAU
        parts.append(orb((math.cos(t) * 1.44, math.sin(t) * 1.44, 5.16), 0.14, "gold", BRASS[2], 6, 4))
    parts.append(sweep([(-1.62, 0, 0.4), (-1.55, 0, 5.4)], 0.12, 6, "gold").paint(BRASS[1]))
    return occlude(merge(parts).warped(lambda p: p + np.stack([0 * p[:, 2], p[:, 2] * 0.16, 0 * p[:, 2]], -1)), 0.5, 0.8, 12, ground=0.0).object("funnel")


@asset(880)
def cannon():
    """A cannon on wheels that looks along -Y, slightly upwards."""
    tube = turned_shape([(0.0, -1.55), (0.20, -1.50), (0.16, -1.30), (0.50, -1.15), (0.58, -0.7), (0.54, -0.6), (0.46, 0.6), (0.40, 1.5), (0.56, 1.62), (0.60, 1.86), (0.44, 1.95), (0.33, 1.95), (0.30, 1.2)], 16, "gold", (BRASS[2], BRASS[2], BRASS[1], BRASS[1], BRASS[2], BRASS[3], BRASS[1], BRASS[1], BRASS[2], BRASS[3], BRASS[2], BRASS[0], "#1a1430"), 40)
    parts = [tube.moved((0, 0.1, 1.45), (np.pi / 2 - 0.22, 0, 0))]
    for s in (-1, 1):
        cheek = [(-1.5, 0.35), (1.0, 0.35), (1.0, 0.9), (0.35, 1.55), (-0.35, 1.55), (-0.9, 1.0), (-1.5, 0.8)]
        side = slab(cheek, 0.22, "wood", 0.03).paint(OAK[1])
        parts.append(side.moved(rotation=(0, 0, -np.pi / 2)).moved((s * 0.72 - 0.11, 0, 0)))
        for y in (-0.7, 0.95):
            wheel = dial([(0.52, 0.14), (0.52, -0.14), (0.40, -0.16), (0.0, -0.10)], 14, "wood", (OAK[1], OAK[2], RED, RED), 40)
            hub = orb((0, -0.14, 0), 0.13, "gold", BRASS[2], 6, 3)
            parts.append(merge(wheel, hub).moved(rotation=(0, 0, s * np.pi / 2)).moved((s * 1.0, y, 0.52)))
    parts.append(box((1.6, 0.22, 0.2), "wood", 0.04, (0, -0.7, 0.55)).paint(OAK[0]))
    parts.append(box((1.6, 0.22, 0.2), "wood", 0.04, (0, 0.95, 0.55)).paint(OAK[0]))
    return occlude(merge(parts), 0.5, 0.6, 14, ground=0.0).object("cannon")


@asset(540)
def coil():
    """A coil of rope, radius 1.1, with a loose end."""
    t = np.linspace(0, 1, 60)
    a = t * TAU * 4.5
    r = 0.95 - 0.10 * np.sin(t * 9)
    line = np.stack([np.cos(a) * r, np.sin(a) * r, 0.13 + t * 0.85], -1)
    end = curve([line[0], (1.6, 0.3, 0.12), (2.1, -0.3, 0.12), (2.7, 0.1, 0.12)], 7)
    return occlude(merge(rope(line, 0.14, 4, "#e8cb9c", 0.5, (True, True)), rope(end, 0.13, 4, "#e8cb9c", 0.5, (True, True))), 0.5, 0.4, 12, ground=0.0).object("coil")


@asset(2000)
def deckhouse():
    """The captain's cabin, 11 wide: warm windows, a door that is too small, and the wheel on the roof."""
    parts = [box((11.0, 5.0, 4.2), "wood", 0.12, (0, 0, 2.1)).paint(OAK[2])]
    for x in np.linspace(-5.2, 5.2, 9):
        parts.append(box((0.26, 0.2, 4.2), "wood", 0.04, (x, -2.52, 2.1)).paint(OAK[0]))
    parts += [box((11.4, 0.3, 0.34), "wood", 0.05, (0, -2.55, z)).paint(RED) for z in (0.2, 4.1)]
    roof = box((12.2, 6.4, 0.32), "wood", 0.10, (0, 0, 4.42)).paint(RED)
    parts += [roof, box((12.4, 6.6, 0.12), "gold", 0.04, (0, 0, 4.24)).paint(BRASS[1])]
    for x in (-3.9, -1.95, 1.95, 3.9):
        frame = dial([(0.86, 0.1), (0.90, -0.06), (0.78, -0.14), (0.68, -0.06)], 16, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[1]), 40)
        pane = dial([(0.70, -0.05), (0.0, -0.08)], 16, "window", ("#ff9e36", "#fff0ae"), 180)
        parts.append(merge(frame, pane, sweep([(-0.7, -0.1, 0), (0.7, -0.1, 0)], 0.045, 4, "gold").paint(BRASS[1]), sweep([(0, -0.1, -0.7), (0, -0.1, 0.7)], 0.045, 4, "gold").paint(BRASS[1])).moved((x, -2.62, 2.45)))
    parts.append(box((1.5, 0.16, 2.9), "wood", 0.05, (0, -2.6, 1.6)).paint(WINE))
    parts.append(orb((0.5, -2.75, 1.6), 0.12, "gold", BRASS[2], 7, 4))
    parts.append(box((1.0, 0.06, 0.6), "window", 0.0, (0, -2.7, 2.5)).paint("#ffd06a"))
    for s in (-1, 1):
        parts.append(lamp(1.5, 6, bars=False, hoop=False).moved((s * 5.0, -3.3, 4.1)))
    # The wheel, which nobody holds.
    wheel = [hoop(1.15, 0.09, 18, 0.0, "y", mat="wood", tone=OAK[1])]
    for i in range(8):
        a = i / 8 * TAU
        d = np.array((math.cos(a), 0, math.sin(a)))
        wheel.append(sweep([d * 0.15, d * 1.55], [0.06, 0.08], 5, "wood").paint(OAK[2]))
    wheel.append(orb((0, -0.06, 0), 0.22, "gold", BRASS[2], 8, 5))
    parts.append(merge(wheel).moved((0, -1.6, 6.5)))
    parts.append(box((0.5, 0.5, 1.8), "wood", 0.08, (0, -1.2, 5.4)).paint(OAK[1]))
    return occlude(merge(parts), 0.55, 1.4, 14, ground=0.0).object("deckhouse")


if __name__ == "__main__":
    run("fleet", ASSETS, 5, dict(zoom=1.2))

"""The folk of the town -> public/models/folktown.glb: six people and the stork.

See folk_kit.py for how they are made and how to build only some of them, and folk_people.py for what all people share.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from folk_people import *  # noqa: E402,F403
from folk_kit import Part, _sided, math, np  # noqa: E402

# ------------------------------------------------------------------------------------- the baker


def pekarka():
    """Paní pekařka: 3.4 tall with her cap, as round as her loaves, with flour on her cheeks and a tray full of pretzels."""
    f = Figure("pekarka", hair=0.09, density=60, iris="#2f8088", pupil=0.46, wide=0.84)
    f.bone("hips", (0, 0.05, 1.2))
    f.bone("chest", (0, 0.04, 1.85), "hips")
    spine = chain(("hips", (0, 0, 1.2)), ("chest", (0, 0, 1.85)), soft=0.35)
    rows = [
        (0.3, 0.97, 0.88, 0.06, 0.045), (0.35, 0.98, 0.89, 0.06, 0.045), (0.8, 0.94, 0.85, 0.05, 0.034), (1.3, 0.86, 0.8, 0.03, 0.018), (1.6, 0.78, 0.74, 0.02), (1.9, 0.75, 0.68, 0.0), (2.12, 0.66, 0.55, 0.01),
        (2.26, 0.46, 0.42, 0.03), (2.37, 0.24, 0.24, 0.04),
    ]  # fmt: skip
    body = ovals(rows)
    f.add(gown(rows, "#6d4a38", count=39, folds=13, shade="#3a2418"), spine)

    cream, dust = lin("#cfc0a4"), lin("#ece6d8")
    floury = lambda p, n: blend(cream * (0.86 + 0.14 * n[:, 2:3]), dust, 0.8 * step(0.1, 0.45, fnoise(p, 2.6, 3, 4)))  # noqa: E731
    f.add(wrap(body, [(z, 0.075 - 0.011 * k, "#ffffff") for k, z in enumerate((0.5, 0.56, 0.95, 1.3, 1.67))], 18, start=-1.02, turn=2.04).paint(floury), spine)
    f.add(wrap(body, [(1.67, 0.03, "#ffffff"), (1.9, 0.028, "#ffffff"), (2.16, 0.024, "#ffffff")], 10, start=-0.52, turn=1.04).paint(floury), "chest")
    f.add(strap(body, girdle(body, lambda x, y: 1.67 + 0 * x, 30, 0.03)[:-1], 0.085, 0.02, ("#a08e70", "#c4b494", "#d6c8ac"), 0.03, 30, "cloth", closed=True), spine)
    f.both(strap(body, [(0.3, -0.52, 2.12), (0.36, -0.3, 2.28), (0.38, 0.02, 2.33), (0.34, 0.35, 2.24), (0.28, 0.6, 1.95)], 0.1, 0.014, ("#a08e70", "#c4b494", "#d6c8ac"), 0.016, 12, "cloth"), "chest")
    f.add(seam(girdle(body, lambda x, y: 0.5 + 0 * x, 19, 0.08, start=-1.02, turn=2.04), 0.014, "#a8977a", sides=4), "hips")
    f.add(bell([(2.2, 0.5, 0.47, 0.0, 0.05, "#a8977a"), (2.23, 0.51, 0.48, 0.0, 0.05, "#d6c9ae"), (2.32, 0.33, 0.33, 0.03, 0.02, "#cfc0a4"), (2.37, 0.25, 0.25, 0.04, 0, "#a8977a")], 40, folds=13), "chest")

    H, s = np.array((0, -0.03, 2.8)), 1.06

    def flour(q, c):
        side = np.stack([np.abs(q[:, 0]) * (1 + 0.1 * np.sign(q[:, 0])), q[:, 1], q[:, 2]], -1)
        spots = step(0.02, 0.3, fnoise(q, 7, 3, 9)) * near(side, (0.245, -0.24, -0.1), 0.05, 0.15)
        return blend(c, lin("#f0e8dd"), 0.85 * spots)

    solid = human(f, H, s, (0, 0.05, 2.25), wide=1.2, cheek=0.17, chin=0.95, double=1.12, nose=(0.066, 0.066, 0.06), thin=0.17, eye=(0.12, -0.262, 0.06), smile=(0.15, 0.075), lashes=2, paint=flour, blush=1.35, tris=1420)
    brows(f, solid, H, s, "#4a2a1a", 0.017, lift=0.02)
    brown = ("#4e2f1c", "#94623e")
    curls = [(0.35, -0.13, 0.1, 0.085), (0.395, -0.04, -0.01, 0.1), (0.4, 0.05, -0.14, 0.11), (0.35, 0.13, -0.27, 0.12), (0.2, 0.25, -0.33, 0.13)]
    wool = clay_of([(pair(ball(H + (x * s, y * s, z * s), r * s)), 0.02) for x, y, z, r in curls] + [(ball(H + (0, 0.2 * s, 0.0), (0.34 * s, 0.22 * s, 0.34 * s)), 0.05)], 0.02).body()
    wool.paint(lambda p, n: blend(lin(brown[0]), lin(brown[1]), 0.4 + 0.4 * n[:, 2] + 0.5 * fnoise(p, 8, 2, 3)))
    f.add(cull(wool.reduce(460, "fur"), solid), "head", lambda p, n: 0.55 + 0.45 * fnoise(p, 7, 2, 1), lambda p, n: np.stack([np.sign(p[:, 0]) * 0.5 + 0.6 * np.sin(p[:, 2] * 40), 0 * p[:, 0], -0.5 + 0.5 * np.cos(p[:, 2] * 40)], -1))
    fringe = [[H + (x * s, -0.24 * s, 0.33 * s), H + ((x * 1.3 + 0.02) * s, -0.33 * s, 0.26 * s), H + ((x * 1.75 + d) * s, -0.3 * s, 0.19 * s)] for x, d in ((-0.17, -0.03), (-0.1, -0.04), (0.04, 0.05), (0.12, 0.03), (0.18, 0.02))]
    f.add(locks(fringe, 0.036 * s, brown, rows=6), "head")

    # The cap: a frill, a band, and much air.
    f.bone("hat", H + (0, 0.08, 0.3), "head")
    linen, fold = "#d9cdb6", "#a8997c"
    cap = bell([
        (-0.05, 0.485, 0.47, 0, 0.075, fold), (-0.03, 0.5, 0.485, 0, 0.075, linen), (0.03, 0.42, 0.41, 0, 0.03, linen), (0.05, 0.405, 0.395, 0, 0, fold), (0.09, 0.405, 0.395, 0, 0, fold), (0.115, 0.45, 0.44, 0, 0.04, linen), (0.24, 0.5, 0.49, 0, 0.045, linen),
        (0.38, 0.42, 0.42, 0, 0.04, linen), (0.47, 0.22, 0.22, 0, 0.03, linen), (0.5, 0.0004, 0.0004, 0, 0, fold),
    ], 40, folds=13)  # fmt: skip
    f.add(cap.moved(scale=(1.06, 1.06, 1.1)).moved(H + (0, 0.05, 0.3), (math.radians(-13), math.radians(5), 0)), "hat")

    human_arms(f, (0.6, 0.02, 2.1), (0.86, -0.02, 1.62), (0.9, -0.36, 1.16), (0.235, 0.205, 0.14), "#6d4a38", bare=0.14, size=0.15, hem="#d6c9ae", sides=13, folds=0.025)
    shoes(f, (0.36, 0.02), 0.27, ("#2c1a14", "#5a3a2c"), laces="#8a6a50")
    f.both(sweep([(0.36, 0.08, 0.6), (0.36, 0.08, 0.35), (0.36, 0.08, 0.2)], (0.17, 0.15, 0.13), 10, "cloth", caps=(False, False)).paint("#8d7c68"), "foot_{}")

    f.bone("toy", (0, -1.05, 1.72), "chest")
    f.add(tray().moved((0, -1.05, 1.72), (math.radians(17), 0, 0)), "toy")
    return f


def tray():
    """A black tray with pretzels; two cloths against burnt fingers. Its middle is the origin."""
    w, d = 1.46, 0.6
    iron = "#24242b"
    parts = [box((w, d, 0.02), "claw", 0, (0, 0, -0.01)).paint(iron)]
    for x, y, a, b in ((0, d / 2, w + 0.05, 0.03), (0, -d / 2, w + 0.05, 0.03), (w / 2, 0, 0.03, d), (-w / 2, 0, 0.03, d)):
        parts.append(box((a, b, 0.06), "claw", 0.008, (x, y, 0.015)).paint("#3a3a44"))
    for i, (x, y, turn) in enumerate(((-0.47, 0.06, 0.2), (-0.03, 0.08, -0.15), (0.44, 0.07, 0.1), (-0.24, -0.12, -0.1), (0.21, -0.12, 0.25))):
        parts.append(pretzel(0.2, seed=i).moved((x, y, 0.05 + 0.03 * (i > 2)), (0.12, 0, turn)))
    for s in (1, -1):
        parts.append(tea_towel(s))
    return merge(parts)


def pretzel(size, seed=0):
    """It lies on the ground, its bow to the front."""
    t = np.linspace(-3.9, 3.9, 18)
    x, y = (3.3 - 0.4 * t**2) * np.sin(t), (2.5 - 0.3 * t**2) * np.cos(t)
    line = np.stack([x / 3.3 * size, -y / 3.3 * size * 0.95, 0.16 * size * np.cos(t * 1.55) + 0.18 * size], -1)
    r = size * 0.19 * (1 - 0.45 * (np.abs(t) / 3.9) ** 1.5)
    dark, gold = lin("#6e3512"), lin("#c67c30")
    dough = sweep(line, r, 5, "claw").paint(lambda p, n: blend(dark, gold, 0.25 + 0.55 * n[:, 2] + 0.3 * fnoise(p, 9, 2, seed)))
    top = np.random.default_rng(seed).choice(np.arange(3, 15), 8, replace=False)
    crumbs = line[top] + np.stack([0 * top, 0 * top, r[top] * 0.92], -1) + np.random.default_rng(seed + 9).normal(size=(8, 3)) * (0.01, 0.01, 0)
    return merge(dough, spines(crumbs, np.tile((1.0, 0, 0), (8, 1)), np.array((0, 0, 1.0)), 0.016, 0.013, ("#fff6e6", "#ffffff", "#ffffff"), seed))


def tea_towel(s):
    """White with red squares, folded over the end of the tray on the side `s`."""
    u, v = np.linspace(-0.13, 0.13, 6), np.linspace(0, 1, 9)
    grid = np.array([[(s * (0.6 + (0.16 if t < 0.12 else 0.2)) - s * 0.2 * max(0.12 - t, 0) * 8, -0.2 + a + 0.02 * math.sin(t * 5 + a * 20), 0.07 - 0.42 * max(t - 0.12, 0) + 0.01 * math.sin(a * 30)) for a in u] for t in v])
    tones = ("#e8dfd2", "#cf8480", "#a82a34")
    return quilt(grid, lambda i, j: tones[i % 2 + j % 2])


# ----------------------------------------------------------------------------- the chimney sweep


def kominice():
    """Kominice: 3.5 tall with her hat, wiry and sooty, with a round brush on a pole and a coil of rope."""
    f = Figure("kominice", hair=0.12, density=54, iris="#33878e", pupil=0.44, wide=0.86)
    f.bone("hips", (0, 0.02, 1.45))
    f.bone("chest", (0, 0.02, 1.85), "hips")
    spine = chain(("hips", (0, 0, 1.45)), ("chest", (0, 0, 1.85)), soft=0.22)
    coal, ash = "#46444c", "#64616a"
    rows = [(1.36, 0.29, 0.235, 0.02), (1.5, 0.285, 0.23, 0.02), (1.68, 0.245, 0.2, 0.02), (1.9, 0.275, 0.215, 0.01), (2.1, 0.3, 0.215, 0.02), (2.23, 0.235, 0.18, 0.03), (2.33, 0.12, 0.12, 0.03)]
    body = ovals(rows)
    f.add(gown(rows, "#524d50", count=26), spine)
    coat = grown(body, 0.045)
    f.add(wrap(body, [(1.5, 0.075, "#2c2b30"), (1.52, 0.08, ash), (1.7, 0.05, coal), (1.92, 0.045, coal), (2.12, 0.04, coal), (2.25, 0.035, ash)], 26, start=0.42, turn=TAU - 0.84), spine)
    for x in (1, -1):
        lapel = [[(x * 0.115, -0.265, 1.74), (x * 0.13, -0.275, 1.76)], [(x * 0.11, -0.255, 1.92), (x * 0.235, -0.24, 1.95)], [(x * 0.1, -0.225, 2.09), (x * 0.245, -0.19, 2.08)], [(x * 0.12, -0.13, 2.25), (x * 0.23, -0.1, 2.2)], [(x * 0.12, 0.08, 2.32), (x * 0.215, 0.09, 2.25)], [(0, 0.17, 2.32), (0, 0.23, 2.25)]]
        f.add(lattice(np.array(lapel), "cloth", False, 180).outward((0, 0.03, 1.9)).paint(lambda p, n: blend(lin("#3a383f"), lin("#7a7680"), 0.5 + 0.4 * n[:, 2])), "chest")
        flap = merge(box((0.13, 0.03, 0.1), "cloth", 0.01, (0, 0, -0.05)).paint("#3a383f"), box((0.14, 0.036, 0.04), "cloth", 0.008, (0, -0.002, -0.015)).paint("#64616a"))
        f.add(flap.moved((x * 0.225, -0.225, 1.67), (0, 0, x * 0.75)), "hips")
    for z in (1.62, 1.74, 1.86, 1.98):
        f.add(button(body, 0.0, z, 0.02, sides=7), spine)
    f.add(strap(body, girdle(body, lambda x, y: 1.5 + 0 * x, 26, 0.012)[:-1], 0.075, 0.02, ("#2a1810", "#54321f", "#7e5236"), 0.012, 26, "leather", closed=True), "hips")
    f.add(merge(box((0.12, 0.02, 0.1), "gold", 0.01).paint(BRASS[2]), box((0.07, 0.024, 0.055), "claw", 0).paint("#2a1810")).moved(front_of(body, 0, 1.5) + (0, -0.04, 0)), "hips")

    # Wide trousers that are tied below the knee, and boots.
    hip, knee, ankle = (0.145, 0.03, 1.46), (0.19, 0.0, 0.92), (0.2, 0.04, 0.5)
    trousers(f, hip, knee, ankle, (0.175, 0.2, 0.225, 0.215, 0.13), coal, folds=0.05, hem="#333138")
    leg = limb([hip, knee, ankle], [0.185, 0.225, 0.14])
    f.add(patch(leg, (0.24, -0.3, 0.9), (1, 0.25, 0), (0, 0, 1), 0.2, 0.2, "#8a5f3c"), "foot_l")
    f.add(patch(leg, (0.14, -0.3, 1.12), (1, 0, 0.2), (0, 0, 1), 0.14, 0.13, "#7c7884", mat="cloth").moved(scale=(-1, 1, 1)), "hips")
    shoes(f, (0.2, 0.02), 0.24, ("#231813", "#523a2c"), high=0.95, laces="#a88a62")

    H, s = np.array((0, -0.03, 2.72)), 1.04

    def soot(q, c):
        side = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1)
        spots = near(side, (0.2, -0.24, -0.06), 0.02, 0.12) * step(-0.1, 0.25, fnoise(q, 6, 3, 14)) + 0.8 * near(q, (0.06, -0.24, -0.3), 0.01, 0.07) + near(q, (-0.13, -0.26, 0.26), 0.02, 0.09)
        return blend(c, lin("#3a2c2a"), 0.62 * np.clip(spots, 0, 1))

    solid = human(f, H, s, (0, 0.03, 2.2), wide=0.96, cheek=0.115, chin=0.88, nose=(0.043, 0.05, 0.042), thin=0.085, ball_=(0.092, 0.08, 0.108), smile=(0.125, 0.06), lashes=2, paint=soot, blush=0.8, ear=0.095)
    brows(f, solid, H, s, "#4e2614", 0.017, lift=0.012)
    red = ("#4c2a1c", "#9a5a38")
    hairdo(f, solid, lambda p: np.maximum(-(p[1] - H[1]) - 0.62 * (p[2] - H[2] - 0.02), 0.62 * s - (p[2] - H[2]) - 0.98 * s), red, lift=0.075, hair=0.85, comb=(0, 0.25, -0.95), tris=340)
    side_locks = []
    for x in (1, -1):
        side_locks += [
            [H + (x * 0.24, -0.2, 0.26), H + (x * 0.33, -0.2, 0.1), H + (x * 0.31, -0.2, -0.12), H + (x * 0.36, -0.21, -0.27)], [H + (x * 0.29, -0.1, 0.24), H + (x * 0.37, -0.09, 0.02), H + (x * 0.35, -0.08, -0.22), H + (x * 0.43, -0.1, -0.36)],
            [H + (x * 0.3, 0.06, 0.2), H + (x * 0.36, 0.1, -0.05), H + (x * 0.33, 0.12, -0.3), H + (x * 0.4, 0.1, -0.46)], [H + (x * 0.15, 0.2, 0.0), H + (x * 0.22, 0.28, -0.25), H + (x * 0.24, 0.26, -0.45), H + (x * 0.33, 0.25, -0.56)],
        ]  # fmt: skip
    side_locks += [[H + (x, -0.25, 0.3), H + (x * 1.4 + 0.03, -0.335, 0.2), H + (x * 1.5 + d, -0.3, 0.1 + e)] for x, d, e in ((-0.13, -0.08, 0.0), (-0.05, -0.05, 0.05), (0.05, 0.1, 0.06), (0.13, 0.1, 0.0))]
    f.add(locks(side_locks, [*[0.036, 0.036, 0.04, 0.045] * 2, 0.034, 0.03, 0.034, 0.034], red), "head")

    f.bone("hat", H + (0, 0.05, 0.24), "head")
    felt, dusty, band = "#34323a", "#5a5660", "#6a4238"
    hat = bell([
        (lambda a: -0.03 - 0.045 * np.cos(2 * a), 0.45, 0.5, 0, 0, felt), (lambda a: -0.012 - 0.045 * np.cos(2 * a), 0.455, 0.505, 0, 0, dusty), (0.0, 0.31, 0.33, 0, 0, felt), (0.012, 0.295, 0.31, 0, 0, band), (0.1, 0.29, 0.305, 0, 0, band), (0.102, 0.284, 0.3, 0, 0, felt), (0.26, 0.285, 0.3, 0, 0, felt),
        (0.42, 0.32, 0.335, 0, 0, dusty), (0.435, 0.31, 0.325, 0, 0, dusty), (0.43, 0.0004, 0.0004, 0, 0, felt),
    ], 22, "felt")  # fmt: skip
    f.add(hat.moved(scale=(1.08, 1.08, 1.0)).moved(H + (0.0, 0.04, 0.27), (math.radians(-9), math.radians(-7), 0)), "hat")

    neck = melted([body, solid], 0.04)
    f.add(scarf(neck, lambda x, y: 2.28 + 0.14 * y, 0.046, "#9c2028", lift=0.022, count=18, sides=7, flat=1.35, mat="cloth"), "chest")
    f.bone("scarf", (0, -0.2, 2.2), "chest")
    for x in (1, -1):
        f.add(scarf_end([(x * 0.015, -0.2, 2.22), (x * 0.05, -0.26, 2.12), (x * 0.07, -0.265, 2.0)], 0.11, 0.012, "#9c2028", fringes=0, mat="cloth", rows=5, normal=(0.3 * x, -1, 0.1)), "scarf")

    s_, e_, w_ = np.array((0.29, 0.03, 2.12)), np.array((0.45, 0.05, 1.74)), np.array((0.47, -0.2, 1.42))
    human_arms(f, s_, e_, w_, (0.115, 0.105, 0.09), coal, size=0.115, grips=(True, False), gloves=("#1d1512", "#4c382e", "#6a4c3c"), folds=0.05, hem=ash)
    f.bone("toy", w_, "hand_l")
    f.add(upright(chimney_brush().moved(rotation=(math.radians(-42), math.radians(24), 0)), w_, (-1.5, 0.25, 0.0)), "toy")
    f.bone("bag", (-0.33, -0.02, 1.46), "hips")
    f.add(coil(0.27).moved((-0.44, -0.19, 1.3), (0, 0, math.radians(-24))), "bag")
    return f


def chimney_brush():
    """A ball of wires on a long pole, held at the origin."""
    top = np.array((0, 0, 1.38))
    parts = [sweep([(0, 0, -0.42), (0, 0, 0.4), top], 0.028, 7, "wood").paint(lambda p, n: blend(lin("#4a2c18"), lin("#8a5a34"), 0.5 + 0.4 * n[:, 2] + 0.4 * fnoise(p, 5, 2, 2)))]
    k = np.arange(170) + 0.5
    b, a = np.arccos(1 - 2 * k / 170), math.pi * (1 + 5**0.5) * k
    way = np.stack([np.cos(a) * np.sin(b), np.sin(a) * np.sin(b), np.cos(b)], -1)
    parts.append(spines(top + way * 0.05, way + (0.1, 0.2, 0.3), way, 0.3, 0.016, ("#0c0c10", "#26252b", "#4a4850"), 4, 0.07))
    parts.append(orb(top, 0.075, "metal", "#3a3940", 8, 5))
    return merge(parts)


def coil(r):
    """A coil of rope with a turn around its waist; it hangs from the origin and is seen from the front."""
    t = np.linspace(0, TAU, 12)
    rope = lambda p, n: blend(lin("#5c4022"), lin("#b08a56"), 0.45 + 0.4 * n[:, 2] + 0.35 * np.sin(np.arctan2(p[:, 0], p[:, 2] + r) * 46))  # noqa: E731
    parts = []
    for k in range(4):
        d, y = 1 - 0.055 * (k % 3), (k - 1.5) * 0.04
        parts.append(sweep(np.stack([np.sin(t) * r * 0.84 * d, y + 0.012 * np.sin(t * 2 + k), np.cos(t) * r * d - r], -1), 0.028, 5, "sack", caps=(False, False)).paint(rope))
    a = np.linspace(0, TAU * 2.2, 13)
    parts.append(sweep(np.stack([np.linspace(-0.04, 0.04, 13), np.sin(a) * 0.1, np.cos(a) * 0.045 - 0.02], -1), 0.022, 5, "sack").paint(rope))
    return merge(parts)


# ----------------------------------------------------------------------------------- the florist


def kvetinarka():
    """Květinářka: 3.6 tall, slim, in a straw hat full of asters, with a great bunch of them on her arm."""
    f = Figure("kvetinarka", hair=0.1, density=60, iris="#2f8a92", pupil=0.44, wide=0.88)
    f.bone("hips", (0, 0.02, 1.5))
    f.bone("chest", (0, 0.02, 1.92), "hips")
    spine = chain(("hips", (0, 0, 1.5)), ("chest", (0, 0, 1.92)), soft=0.25)
    skirt = [(0.46, 0.6, 0.55, 0.04, 0.06), (0.5, 0.605, 0.555, 0.04, 0.06), (0.9, 0.5, 0.46, 0.03, 0.05), (1.3, 0.37, 0.34, 0.02, 0.03), (1.58, 0.26, 0.225, 0.01, 0.01), (1.72, 0.225, 0.19, 0.01)]
    top = [(1.66, 0.225, 0.19, 0.01), (1.82, 0.24, 0.195, 0.01), (2.0, 0.27, 0.215, 0.0), (2.14, 0.275, 0.2, 0.01), (2.26, 0.215, 0.165, 0.02), (2.36, 0.105, 0.105, 0.03)]
    body, below = ovals(top), ovals(skirt)
    f.add(gown(top, "#d2c6b0", count=24), spine)
    f.add(gown(skirt, "#6a3f66", count=33, folds=11, mat="plaid", shade="#3c2038"), spine)
    f.both(sweep([(0.2, 0.05, 0.75), (0.2, 0.05, 0.45), (0.2, 0.05, 0.28)], (0.1, 0.09, 0.085), 9, "knit", caps=(False, False)).paint("#5a5a40"), "foot_{}")

    green, moss = "#64804c", "#4c6438"
    leafy = lambda p, n: blend(lin(moss), lin("#7c9860"), 0.4 + 0.3 * n[:, 2] + 0.4 * fnoise(p, 3, 3, 4))  # noqa: E731
    f.add(wrap(below, [(0.64, 0.07, green), (0.68, 0.075, green), (1.0, 0.055, green), (1.35, 0.035, green), (1.7, 0.02, green)], 20, "felt", start=-1.2, turn=2.4).paint(leafy), "hips")
    f.add(wrap(body, [(1.68, 0.02, green), (1.9, 0.018, green), (2.12, 0.016, green)], 12, "felt", start=-0.72, turn=1.44).paint(leafy), spine)
    f.both(strap(body, [(0.17, -0.19, 2.1), (0.19, -0.1, 2.23), (0.19, 0.03, 2.27), (0.16, 0.16, 2.18), (0.12, 0.2, 2.0)], 0.06, 0.012, (moss, green, "#7c9860"), 0.012, 11, "felt"), "chest")
    f.add(strap(body, girdle(body, lambda x, y: 1.7 + 0 * x, 22, 0.02)[:-1], 0.06, 0.016, (moss, green, "#7c9860"), 0.03, 22, "felt", closed=True), "hips")
    hem = girdle(below, lambda x, y: 0.63 + 0 * x, 40, 0.078, start=-1.2, turn=2.4)
    lace = np.stack([hem + (0, 0, 0.012), hem - np.array([(0, 0, 0.025 + 0.022 * abs(math.sin(i * 1.0))) for i in range(40)])])
    f.add(lattice(lace, "cloth", False, 180).outward((0, 0, 0.7)).paint("#d6c9ae"), "hips")
    for a in (-0.42, 0.42):
        pocket = [(z, 0.055 + 0.01 * (z > 1.3), moss) for z in (1.06, 1.1, 1.3, 1.33)]
        f.add(wrap(below, pocket, 7, "felt", start=a - 0.33, turn=0.66).paint(leafy), "hips")
        f.add(seam(girdle(below, lambda x, y: 1.33 + 0 * x, 7, 0.07, start=a - 0.33, turn=0.66), 0.011, "#8ba86c", sides=3), "hips")
    f.add(handful((-0.15, -0.39, 1.36), 4, 0.06, 0.14), "hips")
    f.add(bell([(2.3, 0.17, 0.165, 0.0, 0.05, "#b8ab92"), (2.32, 0.175, 0.17, 0.0, 0.05, "#ded3be"), (2.39, 0.115, 0.115, 0.02, 0, "#d2c6b0")], 26, folds=8), "chest")
    shoes(f, (0.2, 0.02), 0.22, ("#2c2a1c", "#66603e"), high=0.6, laces="#a89a66")

    H, s = np.array((0, -0.03, 2.75)), 1.0
    solid = human(f, H, s, (0, 0.03, 2.24), wide=0.93, cheek=0.112, chin=0.86, nose=(0.041, 0.05, 0.04), thin=0.08, ball_=(0.09, 0.08, 0.107), smile=(0.12, 0.062), lashes=3, blush=1.05, ear=0.09)
    brows(f, solid, H, s, "#6a3c26", 0.014, lift=0.02)
    chestnut = ("#54301f", "#a2663f")
    hairdo(f, solid, lambda p: np.maximum(-(p[1] - H[1]) - 0.62 * (p[2] - H[2]) - 0.0, -(p[2] - H[2]) - 0.32), chestnut, lift=0.055, hair=0.45, comb=(0, 0.7, -0.6), tris=420)
    tail = [H + (-0.05, 0.3, -0.16), H + (-0.16, 0.42, -0.24), H + (-0.24, 0.4, -0.5), H + (-0.3, 0.26, -0.72)]
    wisps = [[H + (x * 0.2, -0.24, 0.27), H + (x * 0.31, -0.24, 0.08), H + (x * 0.3, -0.24, -0.14), H + (x * 0.37, -0.26, -0.32)] for x in (1, -1)]
    wisps += [[H + (x * 0.27, -0.12, 0.26), H + (x * 0.35, -0.1, 0.06), H + (x * 0.32, -0.06, -0.12)] for x in (1, -1)]
    wisps += [[H + (0.02, -0.25, 0.32), H + (x * 0.15, -0.335, 0.24), H + (x * 0.26, -0.27, 0.12)] for x in (1.0, 0.75, -0.85, -1.1)]
    f.add(locks(wisps, [0.03, 0.03, 0.04, 0.04, 0.036, 0.03, 0.036, 0.034], chestnut), "head")
    f.bone("tail", tail[0], "head")
    f.add(locks([[p + (0.05 * math.cos(k), 0.05 * math.sin(k), 0.02 * k) for p in tail] for k in range(4)], 0.072, chestnut, rows=9), "tail")
    f.add(turned_shape([(0.06, -0.02), (0.085, 0.0), (0.06, 0.02)], 9, "cloth", ("#3f5a30", "#6a8a50", "#3f5a30"), 180).moved(H + (-0.09, 0.35, -0.19), (0.9, 0.5, 0)), "tail")

    f.bone("hat", H + (0, 0.05, 0.26), "head")
    straw, light, dark = "#b98f4e", "#dcb878", "#8a6430"
    brim = lambda lift: (lambda a: lift - 0.03 - 0.07 * np.cos(a * 2 + 0.3))  # noqa: E731
    hat = bell([
        (0.0, 0.3, 0.32, 0, 0, dark), (lambda a: -0.012 - 0.025 * np.cos(a * 2 + 0.3), 0.46, 0.48, 0, 0, straw), (brim(-0.012), 0.6, 0.62, 0, 0, straw), (brim(0.0), 0.61, 0.63, 0, 0, light), (lambda a: 0.0 - 0.025 * np.cos(a * 2 + 0.3), 0.48, 0.5, 0, 0, straw), (0.012, 0.345, 0.36, 0, 0, dark), (0.03, 0.335, 0.35, 0, 0, "#5f7a46"), (0.085, 0.33, 0.345, 0, 0, "#5f7a46"), (0.088, 0.327, 0.34, 0, 0, straw),
        (0.2, 0.31, 0.325, 0, 0, light), (0.265, 0.22, 0.235, 0, 0, straw), (0.28, 0.0004, 0.0004, 0, 0, light),
    ], 26, "sack")  # fmt: skip
    tilt = Matrix.Translation(Vector(H + (0, 0.15, 0.2))) @ Euler((math.radians(-40), math.radians(-14), 0)).to_matrix().to_4x4()
    f.add(hat.moved(matrix=tilt), "hat")
    bunch = []
    for a, r, z, size in ((-76, 0.46, 0.0, 0.12), (-100, 0.47, 0.0, 0.1), (-52, 0.46, 0.0, 0.1), (-88, 0.36, 0.13, 0.1), (-62, 0.37, 0.12, 0.09)):
        b = math.radians(a)
        way = unit((math.sin(b) * 0.9, -math.cos(b) * 0.9 - 0.5, -0.1))
        bunch.append(aster(size, "#8f63d0" if a % 4 else "#a57fe0").moved(matrix=facing(way, (math.sin(b) * r, -math.cos(b) * r, z))))
    for a, long in ((-34, 0.2), (-122, 0.24), (-72, 0.22), (-100, 0.2)):
        b = math.radians(a)
        bunch.append(sprig((math.sin(b) * 0.36, -math.cos(b) * 0.36, 0.05), (math.sin(b), -math.cos(b), 0.5), long))
    f.add(merge(bunch).moved(matrix=tilt), "hat")

    s_, e_, w_ = np.array((0.26, 0.03, 2.13)), np.array((0.41, 0.04, 1.77)), np.array((0.42, -0.2, 1.47))
    human_arms(f, s_, e_, w_, (0.105, 0.115, 0.075), "#d2c6b0", bare=0.2, size=0.1, grips=(True, False), folds=0.07, hem="#ded3be")
    f.bone("toy", w_, "hand_l")
    f.add(upright(bouquet().moved(rotation=(math.radians(14), math.radians(16), 0)), w_, (-1.45, 0.2, 0.0)), "toy")
    return f


def handful(at, count, size, spread):
    """Some asters that look out of a pocket."""
    parts = []
    for k in range(count):
        u = k / max(count - 1, 1) * 2 - 1
        spot = np.asarray(at, float) + (u * spread, -0.03 * (k % 2), 0.03 + 0.045 * ((k * 7) % 3))
        parts.append(aster(size, "#8f63d0" if k % 2 else "#a57fe0", count=9).moved(matrix=facing(unit((u * 0.5, -1, 0.5)), spot)))
        parts.append(sweep([spot + (0, 0.02, 0), spot + (0, 0.05, -0.14)], 0.007, 3, "cloth", caps=(False, False)).paint("#4a6a34"))
    return merge(parts)


def bouquet():
    """A bunch of asters, held at the origin where the stems are tied together."""
    parts = []
    for k in range(7):
        a = k / 7 * TAU
        parts.append(sweep([(math.cos(a) * 0.09, math.sin(a) * 0.07, -0.24), (math.cos(a) * 0.03, math.sin(a) * 0.03, 0.0), (math.cos(a) * 0.14, math.sin(a) * 0.12, 0.24)], 0.011, 4, "cloth", caps=(True, False)).paint("#5a7c3c"))
    parts.append(turned_shape([(0.045, -0.04), (0.056, 0.0), (0.045, 0.04)], 8, "cloth", ("#c8a878", "#e0c8a0", "#c8a878"), 180))
    k = np.arange(15) + 0.5
    b, a = np.arccos(1 - 1.05 * k / 15), math.pi * (1 + 5**0.5) * k
    for i in range(15):
        way = np.array((math.cos(a[i]) * math.sin(b[i]), math.sin(a[i]) * math.sin(b[i]), math.cos(b[i])))
        spot = np.array((0, 0, 0.3)) + way * (0.3, 0.27, 0.25)
        parts.append(aster(0.112 - 0.012 * (i % 3), ("#8f63d0", "#a57fe0", "#7a4fc0")[i % 3]).moved(matrix=facing(unit(way + (0, -0.35, 0.15)), spot)))
    for i in range(9):
        c = i / 9 * TAU
        parts.append(sprig((math.cos(c) * 0.12, math.sin(c) * 0.1, 0.16), (math.cos(c), math.sin(c), 0.75 + 0.5 * (i % 2)), 0.34))
    return merge(parts)


# -------------------------------------------------------------------------------- the bandmaster

GOLD = ("#8a5a1c", "#c8912e", "#ecc060")


def kapelnik():
    """Kapelník: 3.8 tall with his plume, stout and splendid: a red tunic with golden braids, a moustache like handlebars."""
    f = Figure("kapelnik", hair=0.09, density=60, iris="#7a4a22", pupil=0.5, wide=0.84)
    f.bone("hips", (0, 0.04, 1.5))
    f.bone("chest", (0, 0.03, 2.02), "hips")
    spine = chain(("hips", (0, 0, 1.5)), ("chest", (0, 0, 2.02)), soft=0.3)
    red, wine = "#97262c", "#6c1a22"
    rows = [(1.14, 0.63, 0.57, 0.05, 0.018), (1.18, 0.635, 0.575, 0.05, 0.018), (1.45, 0.61, 0.58, 0.03, 0.008), (1.7, 0.62, 0.62, -0.01), (1.95, 0.61, 0.57, -0.01), (2.14, 0.55, 0.45, 0.02), (2.28, 0.41, 0.34, 0.03), (2.4, 0.21, 0.2, 0.04)]
    body = ovals(rows)
    f.add(gown(rows, red, count=24, folds=6, mat="felt", shade=wine), spine)
    cord = lambda points, r=0.013: sweep(points, r, 4, "gold", caps=(False, False)).paint(lambda p, n: blend(lin(GOLD[1]), lin(GOLD[2]), 0.5 + 0.5 * np.sin((p[:, 0] + p[:, 2]) * 130)))  # noqa: E731
    f.add(cord(girdle(body, lambda x, y: 1.155 + 0 * x, 29, 0.014), 0.017), "hips")
    f.add(cord(np.array([front_of(body, 0.0, z) + (0, -0.008, 0) for z in np.linspace(1.16, 2.3, 10)]), 0.012), spine)
    # Braids over the chest: double cords, a loop at the end, a button in the middle.
    for k in range(5):
        z, half = 1.72 + 0.118 * k, 0.3 + 0.045 * k
        for dz in (0.016, -0.016):
            f.add(cord(girdle(body, lambda x, y, z=z + dz: z + 0.05 * np.abs(x), 8, 0.013, start=-half, turn=2 * half), 0.012), spine)
        for s in (1, -1):
            spot = girdle(body, lambda x, y, z=z: z + 0.05 * np.abs(x), 2, 0.018, start=s * half, turn=0.01)[0]
            f.add(orb(spot, 0.034, "gold", GOLD[2], 5, 4), spine)
        f.add(button(body, 0.0, z, 0.03, GOLD + ("#ffe6a4",)), spine)
    f.add(strap(body, girdle(body, lambda x, y: 1.52 + 0 * x, 25, 0.012)[:-1], 0.105, 0.022, ("#15131a", "#2e2a34", "#544e5e"), 0.012, 25, "leather", closed=True), "hips")
    f.add(merge(box((0.17, 0.03, 0.14), "gold", 0.012).paint(GOLD[2]), box((0.1, 0.034, 0.075), "claw", 0).paint("#15131a")).moved(front_of(body, 0, 1.52) + (0, -0.05, 0)), "hips")
    f.add(bell([(2.33, 0.245, 0.24, 0.03, 0, "#ecc060"), (2.35, 0.25, 0.245, 0.03, 0, "#ecc060"), (2.355, 0.24, 0.235, 0.03, 0, "#24222c"), (2.45, 0.215, 0.21, 0.03, 0, "#24222c"), (2.455, 0.225, 0.22, 0.03, 0, "#ecc060"), (2.475, 0.215, 0.21, 0.03, 0, "#ecc060"), (2.475, 0.17, 0.17, 0.03, 0, "#24222c")], 18, "felt"), "chest")
    # Cords from the right shoulder to the middle of the chest.
    for k in range(3):
        sag = 0.1 + 0.075 * k
        line = [(-0.47, -0.16, 2.24), (-0.42, -0.4, 2.1 - sag), (-0.2, -0.56, 2.0 - sag), (-0.02, -0.6, 2.12)]
        f.add(cord(onto(body, curve(line, 10), 0.022), 0.015), "chest")
    for s in (1, -1):
        f.add(epaulette().moved(scale=(s, 1, 1)).moved((s * 0.52, 0.02, 2.24), (0, s * 0.3, 0)), "chest")

    navy = "#363a52"
    trousers(f, (0.24, 0.05, 1.3), (0.3, 0.02, 0.95), (0.3, 0.05, 0.62), (0.25, 0.27, 0.285, 0.25, 0.17), navy, folds=0.03, stripe="#b8323a")
    shoes(f, (0.31, 0.04), 0.3, ("#1c1a22", "#565260"), high=1.35, sole="#0e0c10", tris=150)

    H, s = np.array((0, -0.03, 2.86)), 1.05
    solid = human(f, H, s, (0, 0.04, 2.3), wide=1.12, cheek=0.15, double=1.0, nose=(0.078, 0.078, 0.066), out=0.025, thin=0.16, smile=(0.12, 0.05), blush=1.2, ear=0.11, tris=1080)
    black = ("#2a1a14", "#5c3c2c")
    brows(f, solid, H, s, black[0], 0.026, lift=0.045)
    hairdo(f, solid, lambda p: np.maximum(-(p[1] - H[1]) - 0.5 * (p[2] - H[2]) + 0.05, -(p[2] - H[2]) - 0.2), black, lift=0.03, hair=0.4, tris=260)
    # The pride of the band: it moves when he speaks.
    f.pairs("whisk", H + (0.03, -0.4, -0.13), "head")
    beard = []
    for k, (a, b) in enumerate(((0.0, 0.0), (0.03, -0.012), (-0.028, 0.012))):
        beard.append([H + (0.0, -0.385, -0.125 + a * 0.6), H + (0.13, -0.42, -0.165 + a), H + (0.28, -0.385, -0.135 + a), H + (0.4, -0.33, -0.03 + b), H + (0.42 + b, -0.31, 0.06 + b), H + (0.375, -0.31, 0.105 + b)])
    f.both(locks(beard, [0.066, 0.05, 0.05], black, rows=9, sides=5, root=0.8, squash=0.95), "whisk_{}")
    shako(f, H)

    s_, e_, w_ = np.array((0.52, 0.02, 2.12)), np.array((0.77, 0.02, 1.7)), np.array((0.79, -0.28, 1.34))
    human_arms(f, s_, e_, w_, (0.2, 0.175, 0.145), red, mat="felt", size=0.14, grips=(False, True), cuff="#e2dccf", folds=0.025, hem=red, sides=13)
    way = unit(w_ - e_)
    for k in (0.62, 0.72, 0.82):
        ring = e_ + (w_ - e_) * k
        x, y = unit(np.cross(way, (0, 0, 1.0))), unit(np.cross(way, np.cross(way, (0, 0, 1.0))))
        a = np.linspace(0, TAU, 12)
        r = 0.175 + (0.145 - 0.175) * k + 0.012
        f.both(cord(ring + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * r, 0.011), "fore_{}")
    f.bone("toy", w_ * (-1, 1, 1), "hand_r")
    f.add(upright(baton(), w_ * (-1, 1, 1), (-1.35, -0.2, 0.0)), "toy")
    return f


def epaulette():
    """A golden shoulder with fringes; it lies on the left shoulder at the origin."""
    fringe = bell([(-0.12, 0.22, 0.18, 0, 0.07, GOLD[2]), (-0.01, 0.2, 0.165, 0, 0.03, GOLD[0])], 32, "gold", folds=16)
    dome = turned_shape([(0.205, -0.02), (0.21, 0.012), (0.17, 0.03), (0.16, 0.045), (0.09, 0.075), (0.0, 0.08)], 14, "gold", (GOLD[1], GOLD[2], GOLD[1], GOLD[2], GOLD[2], GOLD[2]), 50)
    return merge(fringe, dome.moved(scale=(1.0, 0.82, 1.0)))


def shako(f, H):
    """The tall red cap with a black peak, a golden eagle that is only a star with wings, and a white plume."""
    f.bone("hat", H + (0, 0.06, 0.26), "head")
    red, black = "#97262c", "#24222c"
    tilt = Matrix.Translation(Vector(H + (0, 0.05, 0.22))) @ Euler((math.radians(-7), math.radians(3), 0)).to_matrix().to_4x4()
    can = bell([
        (-0.02, 0.385, 0.375, 0, 0, black), (0.0, 0.39, 0.38, 0, 0, black), (0.06, 0.392, 0.382, 0, 0, black), (0.062, 0.398, 0.388, 0, 0, GOLD[2]), (0.09, 0.4, 0.39, 0, 0, GOLD[2]), (0.092, 0.39, 0.38, 0, 0, red), (0.25, 0.4, 0.39, 0, 0, red),
        (0.42, 0.435, 0.425, 0, 0, red), (0.422, 0.445, 0.435, 0, 0, GOLD[2]), (0.46, 0.45, 0.44, 0, 0, GOLD[2]), (0.465, 0.42, 0.41, 0, 0, black), (0.45, 0.0004, 0.0004, 0, 0, black),
    ], 16, "felt")  # fmt: skip
    a = np.linspace(-1.05, 1.05, 13)
    peak = np.array([np.stack([np.sin(a) * (0.39 + o * 0.75 * np.cos(a * 1.35)), -np.cos(a) * 0.38 - o * np.cos(a * 1.35), np.full(13, 0.01) - d * np.cos(a * 1.35)], -1) for o, d in ((0.0, 0.0), (0.09, 0.035), (0.17, 0.09), (0.165, 0.1), (0.0, 0.03))])
    shine = np.array([np.tile(lin(c), (13, 1)) for c in ("#1a1820", "#3a3744", "#1a1820", "#8a6a2c", "#0c0b0e")])
    badge = [star(0.075, GOLD[2]).moved((0, 0, 0.0))]
    for x in (1, -1):
        for k in range(4):
            badge.append(feather((x * 0.03, -0.02 + 0.025 * k, 0.012), (x, 0.32 + 0.12 * k, 0), (0, 0, 1), 0.17 - 0.02 * k, 0.05, tint((0, GOLD[1]), (1, GOLD[2])), rows=3, bend=-0.1).mat("gold"))
    f.add(can.moved(matrix=tilt), "hat")
    f.add(lattice(peak, "leather", False, 60, shine).moved(matrix=tilt), "hat")
    f.add(merge(badge).moved(matrix=tilt @ Matrix.Translation(Vector((0, -0.405, 0.24))) @ Euler((math.radians(86), 0, 0)).to_matrix().to_4x4()), "hat")
    root = tilt @ Vector((0.0, -0.36, 0.46))
    f.bone("plume", root, "hat")
    plume = []
    for i in range(14):
        a, k = i * 2.4, i / 13
        up = np.array((math.cos(a) * 0.28 + 0.18, math.sin(a) * 0.22 - 0.05, 1.0))
        tone = tint((0, "#b8323a"), (0.35, "#d8766e"), (0.6, "#e8e2da"), (1, "#f2ede6")) if i % 3 == 0 else tint((0, "#c8c0b4"), (1, "#f0ebe4"))
        plume.append(feather(np.array(root) + (0, 0.01, 0.05 * k), up, (math.cos(a), math.sin(a), 0.1), 0.38 - 0.1 * k, 0.1, tone, rows=5, bend=0.42, point=0.4))
    f.add(merge(plume), "plume", shade=False)
    f.add(turned_shape([(0.04, -0.02), (0.055, 0.02), (0.04, 0.06)], 9, "gold", (GOLD[1], GOLD[2], GOLD[1]), 60).moved(np.array(root)), "hat")


def baton():
    """A staff with a golden ball, held at the origin."""
    parts = [sweep([(0, 0, -0.42), (0, 0, 0.62)], 0.026, 8, "wood").paint("#5a2f1c")]
    parts.append(turned_shape([(0.03, 0.55), (0.05, 0.58), (0.032, 0.62), (0.06, 0.65), (0.105, 0.71), (0.12, 0.77), (0.105, 0.83), (0.06, 0.885), (0.03, 0.9), (0.035, 0.92), (0.0, 0.95)], 11, "gold", [GOLD[k % 3] for k in range(11)], 70))
    parts.append(turned_shape([(0.0, -0.47), (0.034, -0.45), (0.04, -0.41), (0.03, -0.37)], 9, "gold", (GOLD[1], GOLD[2], GOLD[1], GOLD[1]), 60))
    a = np.linspace(0, TAU * 4, 26)
    parts.append(sweep(np.stack([np.cos(a) * 0.031, np.sin(a) * 0.031, np.linspace(0.1, 0.54, 26)], -1), 0.007, 3, "gold", caps=(False, False)).paint(GOLD[2]))
    return merge(parts)


# --------------------------------------------------------------------------------- the astronomer


def hvezdar():
    """Hvězdář: 3.6 tall, a wild white beard, a coat full of stars and patches, a brass telescope in his arm."""
    f = Figure("hvezdar", hair=0.21, density=46, iris="#5c7a86", pupil=0.46, wide=0.92)
    f.bone("hips", (0, 0.04, 1.4))
    f.bone("chest", (0, 0.03, 1.9), "hips")
    spine = chain(("hips", (0, 0, 1.4)), ("chest", (0, 0, 1.9)), soft=0.3)
    vest = [(1.1, 0.4, 0.38, 0.04), (1.3, 0.415, 0.395, 0.03), (1.6, 0.4, 0.37, 0.01), (1.9, 0.38, 0.31, 0.01), (2.1, 0.35, 0.26, 0.03), (2.22, 0.24, 0.19, 0.04), (2.32, 0.13, 0.13, 0.04)]
    body = ovals(vest)
    f.add(gown(vest, "#7a5638", count=26, mat="tweed", shade="#4a3220"), spine)
    for z in (1.35, 1.5, 1.65, 1.8):
        f.add(button(body, 0.0, z, 0.024, sides=7), spine)
    coat = [(0.6, 0.62, 0.56, 0.07, 0.045), (0.64, 0.625, 0.565, 0.07, 0.045), (1.05, 0.54, 0.5, 0.05, 0.03), (1.45, 0.475, 0.45, 0.03, 0.015), (1.8, 0.445, 0.38, 0.02), (2.05, 0.42, 0.32, 0.03), (2.2, 0.32, 0.25, 0.04), (2.32, 0.17, 0.17, 0.04)]
    shell = ovals(coat)
    navy, deep, dusk = "#3c4870", "#242c4a", "#5a688e"
    gap = 0.4
    f.add(gown(coat, navy, count=32, folds=9, mat="felt", start=gap, turn=TAU - 2 * gap, shade=deep), spine)
    for s in (1, -1):
        edge = np.array([girdle(shell, lambda x, y, z=z: z + 0 * x, 2, 0.006, start=s * gap, turn=0.01)[0] for z in np.linspace(0.62, 2.0, 8)])
        f.add(seam(edge, 0.017, dusk, "felt", 4), spine)
        lapel = [[edge[-3] + (0, 0, 0.02), edge[-3] + (s * 0.03, -0.01, 0.05)], [edge[-2], edge[-2] + (s * 0.13, 0.0, 0.03)], [edge[-1], edge[-1] + (s * 0.15, 0.05, 0.02)], [(s * 0.2, -0.1, 2.3), (s * 0.3, -0.05, 2.22)], [(s * 0.17, 0.1, 2.36), (s * 0.29, 0.14, 2.25)], [(0, 0.2, 2.37), (0, 0.29, 2.27)]]
        f.add(lattice(np.array(lapel), "felt", False, 180).outward((0, 0.03, 1.9)).paint(lambda p, n: blend(lin(deep), lin(dusk), 0.45 + 0.5 * n[:, 2])), "chest")
    f.add(seam(girdle(shell, lambda x, y: 0.61 + 0 * x, 36, 0.012, start=gap, turn=TAU - 2 * gap), 0.016, dusk, "felt", 4), "hips")
    # Stars that he has sewn on himself, and a moon.
    for a, z, size in ((38, 1.95, 0.05), (62, 1.7, 0.036), (36, 1.32, 0.042), (58, 1.02, 0.05), (36, 0.82, 0.036), (78, 0.8, 0.044), (92, 1.35, 0.04), (-36, 1.98, 0.036), (-60, 1.9, 0.045), (-40, 1.55, 0.036), (-34, 1.12, 0.044), (-62, 0.78, 0.042), (-88, 1.1, 0.05), (-84, 1.6, 0.036)):
        f.add(star(size, "#e2b04a", "cloth", 5).moved(matrix=on(shell, a, z, 0.006) @ Matrix.Rotation(a * 0.2, 4, "Z")), spine)
    f.add(patch(shell, (-0.36, -0.45, 0.86), (1, -0.55, 0), (0, 0, 1), 0.17, 0.2, "#9a6a40"), "hips")
    f.add(patch(shell, (0.5, -0.2, 1.62), (0.4, 1, 0), (0, 0, 1), 0.15, 0.15, "#8a6a52", mat="check"), spine)
    pocket = [(z, 0.03 + 0.012 * (z > 1.2), deep) for z in (1.0, 1.03, 1.24, 1.27)]
    f.add(wrap(shell, pocket, 7, "felt", start=0.62, turn=0.6), "hips")
    for x, lean, tone in ((0.36, -0.2, "#e6dcc2"), (0.43, 0.05, "#d8ccae"), (0.48, 0.25, "#efe6d0")):
        f.add(paper_roll(0.03, 0.3, tone).moved((x, -0.36 + 0.3 * (x - 0.36), 1.27), (0.1, lean, 0)), "hips")

    trousers(f, (0.19, 0.05, 1.22), (0.24, 0.01, 0.86), (0.22, 0.04, 0.5), (0.2, 0.21, 0.225, 0.21, 0.12), "#8a6c50", mat="tweed", folds=0.05, hem="#5a4430")
    bands = [lin(c) for c in ("#4a7062", "#4a7062", "#c8783c", "#c8783c", "#4a7062", "#4a7062", "#c8783c", "#4a7062")]
    f.both(sweep(np.array([(0.22, 0.05, z) for z in (0.55, 0.47, 0.47, 0.42, 0.42, 0.35, 0.35, 0.25)]), 0.098, 10, "knit", caps=(False, False), color=np.array(bands)[:, None]), "foot_{}")
    shoes(f, (0.22, 0.03), 0.26, ("#241812", "#5c4232"))
    f.both(box((0.1, 0.03, 0.08), "gold", 0.01, (0.285, -0.16, 0.165), (-0.7, 0, math.radians(14))).paint(GOLD[2]), "foot_{}")

    H, s = np.array((0, -0.04, 2.78)), 1.06
    solid = human(f, H, s, (0, 0.04, 2.2), wide=1.0, cheek=0.13, nose=(0.074, 0.09, 0.064), out=0.03, thin=0.1, smile=(0.11, 0.05), blush=1.3, ear=0.11)
    white, grey = lin("#e4dfd6"), lin("#a7a29c")
    woolly = lambda p, n: blend(grey, white, 0.5 + 0.3 * n[:, 2] + 0.5 * fnoise(p * (1, 1, 0.5), 8, 2, 4))  # noqa: E731
    at = lambda x, y, z: H + np.array((x, y, z), float) * s  # noqa: E731
    # Hair that has never seen a comb: a wreath from ear to ear, high at the sides.
    wild = clay_of([
        (pair(ball(at(0.3, 0.05, 0.2), (0.12 * s, 0.17 * s, 0.17 * s))), 0.05), (pair(ball(at(0.34, 0.08, 0.0), (0.12 * s, 0.17 * s, 0.18 * s))), 0.05), (pair(ball(at(0.29, 0.16, -0.2), (0.14 * s, 0.14 * s, 0.17 * s))), 0.06),
        (ball(at(0, 0.24, 0.05), (0.3 * s, 0.17 * s, 0.36 * s)), 0.08), (ball(at(0, 0.02, 0.36), (0.23 * s, 0.27 * s, 0.11 * s)), 0.07), (pair(ball(at(0.14, -0.13, 0.37), (0.12 * s, 0.13 * s, 0.08 * s))), 0.05),
    ], 0.022)  # fmt: skip
    wild.cut(ball(at(0, -0.42, 0.0), (0.27 * s, 0.4 * s, 0.33 * s)), 0.04)
    out = lambda p, n: unit(p - at(0, 0.02, 0.02)) + 0.35 * np.stack([np.sin(p[:, 2] * 25), np.sin(p[:, 0] * 23), np.cos(p[:, 1] * 27)], -1)  # noqa: E731
    f.add(cull(wild.body().paint(woolly).reduce(460, "fur"), solid), "head", lambda p, n: 0.7 + 0.5 * fnoise(p, 5, 2, 8), out)
    beard = clay_of([
        (ball(at(0, -0.17, -0.34), (0.25 * s, 0.17 * s, 0.17 * s)), 0.05), (pair(ball(at(0.22, -0.07, -0.18), (0.1 * s, 0.14 * s, 0.17 * s))), 0.07), (ball(at(0, -0.22, -0.53), (0.21 * s, 0.13 * s, 0.2 * s)), 0.1), (ball(at(0, -0.24, -0.73), (0.13 * s, 0.09 * s, 0.17 * s)), 0.1),
    ], 0.02)  # fmt: skip
    beard.cut(ball(at(0, -0.42, -0.175), (0.13 * s, 0.22 * s, 0.075 * s)), 0.03)
    below = lambda p, n: (["jaw", "head"], np.stack([step(0.26, 0.12, np.abs(p[:, 0])), 1 - step(0.26, 0.12, np.abs(p[:, 0]))], -1))  # noqa: E731
    f.add(cull(beard.body().paint(woolly).reduce(420, "fur"), solid), below, lambda p, n: 0.42 + 0.4 * step(H[2] - 0.35, H[2] - 0.8, p[:, 2]), lambda p, n: np.stack([p[:, 0] * 0.8 + 0.25 * np.sin(p[:, 2] * 30), 0 * p[:, 0] - 0.25, 0 * p[:, 0] - 0.85], -1))
    lip = clay_of([(pair(limb([at(0.015, -0.375, -0.125), at(0.1, -0.385, -0.145), at(0.2, -0.32, -0.16)], [0.045 * s, 0.05 * s, 0.03 * s])), 0.02)], 0.012)
    f.add(lip.body().paint(woolly).reduce(170, "fur"), "head", 0.34, lambda p, n: np.stack([np.sign(p[:, 0]) * 0.8, 0 * p[:, 0] - 0.3, 0 * p[:, 0] - 0.4], -1))
    brows(f, solid, H, s, "#d8d2c8", 0.036, long=1.05, lift=0.012, mat="fur", hair=0.3)
    f.bone("glasses", at(0, -0.36, 0.0), "head")
    f.add(spectacles(at(0.112, -0.365, 0.045), 0.112 * s, "#b8863a", 0.009, 1.0, 18, bridge=0.012), "glasses", 0.07, shade=False)
    for x in (1, -1):
        f.add(seam([at(x * 0.215, -0.33, 0.06), at(x * 0.29, -0.15, 0.06), at(x * 0.31, 0.0, 0.05)], 0.007, GOLD[1], "gold", 3), "glasses")

    neck = melted([body, solid], 0.05)
    f.add(scarf(neck, lambda x, y: 2.27 + 0.1 * y, 0.062, "#30487a", lift=0.035, count=20, sides=7, flat=1.3), "chest")
    f.bone("scarf", (0.2, -0.3, 2.14), "chest")
    f.add(scarf_end([(0.17, -0.31, 2.18), (0.23, -0.42, 2.02), (0.27, -0.46, 1.75), (0.28, -0.47, 1.48)], 0.19, 0.02, "#30487a", fringes=7, long=0.11, rows=7), "scarf")
    for z, x, size in ((1.92, 0.245, 0.04), (1.72, 0.285, 0.032), (1.56, 0.26, 0.036)):
        f.add(star(size, "#e2b04a", "cloth").moved(matrix=facing((0.05, -1, 0.05), (x, -0.49 - 0.02 * (1.9 - z), z))), "scarf")

    s_, e_, w_ = np.array((0.38, 0.03, 2.06)), np.array((0.58, 0.04, 1.66)), np.array((0.6, -0.24, 1.32))
    human_arms(f, s_, e_, w_, (0.165, 0.155, 0.15), navy, mat="felt", size=0.13, grips=(False, True), cuff="#e2dccf", folds=0.035, hem=dusk, sides=13)
    f.bone("toy", w_ * (-1, 1, 1), "hand_r")
    f.add(upright(telescope().moved(scale=(1.3, 1.3, 1.12)).moved(rotation=(math.radians(10), math.radians(-30), 0)), w_ * (-1, 1, 1), (-1.25, 0.35, 0.0)), "toy")
    f.bone("bag", (-0.15, -0.42, 1.36), "hips")
    f.add(merge(seam(curve([(-0.05, -0.4, 1.5), (-0.12, -0.44, 1.36), (-0.15, -0.45, 1.22)], 7), 0.009, GOLD[1], "gold", 4), turned_shape([(0.06, -0.012), (0.068, 0.0), (0.06, 0.012), (0.0, 0.014)], 12, "gold", (GOLD[0], GOLD[2], GOLD[1], GOLD[2]), 60).moved((-0.15, -0.46, 1.15), (math.pi / 2, 0, 0))), "bag")
    return f


def telescope():
    """Brass, in three draws, with leather around the first; it is held at the origin and looks up along Z."""
    r = 0.075
    profile = [
        (0.0, -0.5), (0.05, -0.5), (0.066, -0.47), (0.066, -0.42), (0.05, -0.4), (0.05, -0.2), (0.062, -0.19), (0.062, -0.16), (0.058, -0.15), (0.058, 0.12), (r, 0.13), (r, 0.18), (0.07, 0.19), (0.07, 0.62), (0.08, 0.63), (0.08, 0.7), (0.095, 0.74), (0.098, 0.86), (0.085, 0.87), (0.08, 0.84), (0.0, 0.84),
    ]  # fmt: skip
    dark, mid, light = GOLD
    hide = "#4e3020"
    tones = [mid, light, light, mid, dark, mid, light, light, dark, mid, light, light, dark, hide, light, light, mid, light, dark, "#1c2a38", "#4a6c88"]
    body = turned_shape(profile, 14, "gold", tones, 45)
    leather = turned_shape([(0.074, 0.2), (0.076, 0.21), (0.076, 0.6), (0.074, 0.61)], 14, "leather", (hide, "#7a5036", "#7a5036", hide), 60)
    return merge(body, leather, turned_shape([(0.02, -0.02), (0.03, 0.0), (0.02, 0.03), (0.0, 0.035)], 8, "gold", (mid, light, light, light), 60).moved((0, -0.06, 0.15), (math.pi / 2, 0, 0)))


# ------------------------------------------------------------------------------ the station master


def vypravci():
    """Výpravčí: 3.9 tall and straight as a signal, in a red cap, with a whistle and a green disc."""
    f = Figure("vypravci", hair=0.07, density=70, iris="#33747e", pupil=0.46, wide=0.84)
    f.bone("hips", (0, 0.03, 1.72))
    f.bone("chest", (0, 0.02, 2.2), "hips")
    spine = chain(("hips", (0, 0, 1.72)), ("chest", (0, 0, 2.2)), soft=0.28)
    vest = [(1.55, 0.29, 0.25, 0.03), (1.8, 0.28, 0.235, 0.02), (2.05, 0.28, 0.225, 0.01), (2.28, 0.29, 0.22, 0.02), (2.42, 0.22, 0.175, 0.03), (2.52, 0.115, 0.115, 0.03)]
    body = ovals(vest)
    f.add(gown(vest, "#4c4a56", count=24, shade="#2c2a34"), spine)
    # Shirt and tie in the opening.
    f.add(wrap(body, [(2.2, 0.008, "#e4ded2"), (2.34, 0.01, "#e4ded2"), (2.44, 0.012, "#e4ded2")], 7, start=-0.42, turn=0.84), "chest")
    tie = [(0, -0.24, 2.44), (0, -0.262, 2.34), (0, -0.262, 2.2), (0, -0.252, 2.1)]
    f.add(sweep(curve(tie, 7), (0.035, 0.03, 0.036, 0.042, 0.05, 0.05, 0.02), 6, "cloth", squash=0.35, up=(0, -1, 0)).paint("#6a3428"), "chest")
    f.add(bell([(2.44, 0.155, 0.15, 0.025, 0, "#b8b2a6"), (2.45, 0.16, 0.155, 0.025, 0, "#ece6da"), (2.54, 0.125, 0.125, 0.025, 0, "#ece6da"), (2.54, 0.105, 0.105, 0.025, 0, "#b8b2a6")], 18), "chest")
    for z in (1.68, 1.8, 1.92, 2.04):
        f.add(button(body, 0.0, z, 0.019, sides=7), spine)
    chain_ = np.array([front_of(body, x, z) + (0, -0.012, 0) for x, z in ((0.0, 1.92), (0.05, 1.86), (0.11, 1.85), (0.17, 1.9))])
    f.add(seam(curve(chain_, 8), 0.008, GOLD[2], "gold", 3), spine)

    navy, night, dusk = "#3c4566", "#252b44", "#58628a"
    coat = [(1.22, 0.42, 0.37, 0.05, 0.02), (1.26, 0.425, 0.375, 0.05, 0.02), (1.6, 0.36, 0.32, 0.03, 0.01), (1.9, 0.325, 0.275, 0.01), (2.15, 0.34, 0.27, 0.01), (2.33, 0.335, 0.235, 0.03), (2.45, 0.23, 0.18, 0.04), (2.53, 0.13, 0.13, 0.04)]
    shell = ovals(coat)
    gap = 0.34
    f.add(gown(coat, navy, count=34, folds=7, mat="felt", start=gap, turn=TAU - 2 * gap, shade=night), spine)
    for s in (1, -1):
        edge = np.array([girdle(shell, lambda x, y, z=z: z + 0 * x, 2, 0.006, start=s * gap, turn=0.01)[0] for z in np.linspace(1.24, 2.08, 6)])
        f.add(seam(edge, 0.011, "#a8302e", "felt", 3), spine)
        lapel = [[edge[-1] - (0, 0, 0.12), edge[-1] - (0, -0.004, 0.1)], [edge[-1], edge[-1] + (s * 0.13, 0.015, 0.02)], [(s * 0.115, -0.24, 2.28), (s * 0.25, -0.215, 2.27)], [(s * 0.14, -0.13, 2.47), (s * 0.235, -0.12, 2.4)], [(s * 0.135, 0.1, 2.53), (s * 0.22, 0.12, 2.45)], [(0, 0.18, 2.53), (0, 0.25, 2.45)]]
        f.add(lattice(np.array(lapel), "felt", False, 180).outward((0, 0.03, 2.1)).paint(lambda p, n: blend(lin(night), lin(dusk), 0.45 + 0.5 * n[:, 2])), "chest")
        f.add(box((0.07, 0.012, 0.045), "felt", 0.004, (s * 0.165, -0.245, 2.37), (-0.35, 0, s * 0.5)).paint("#b8303a"), "chest")
        for z in (1.5, 1.72, 1.94):
            f.add(button(shell, s * 0.215, z, 0.027, GOLD + ("#ffe6a4",)), spine)
        f.add(box((0.2, 0.17, 0.02), "felt", 0.008, (s * 0.27, 0.02, 2.395), (0, s * 0.45, 0)).paint("#b8303a"), "chest")
    trousers(f, (0.15, 0.04, 1.42), (0.17, 0.01, 0.8), (0.18, 0.05, 0.2), (0.165, 0.16, 0.145, 0.14, 0.145), navy, folds=0.025, hem=night, stripe="#b8323a")
    shoes(f, (0.18, 0.02), 0.27, ("#1c1a22", "#565260"), laces="#3a3644")

    H, s = np.array((0, -0.03, 2.98)), 1.02
    solid = human(f, H, s, (0, 0.03, 2.42), wide=0.93, cheek=0.105, chin=0.95, drop=0.05, nose=(0.062, 0.088, 0.06), out=0.035, thin=0.095, smile=(0.115, 0.05), blush=1.0, ear=0.112)
    ash = ("#7c7874", "#bdb8b2")
    hairdo(f, solid, lambda p: np.maximum(-(p[1] - H[1]) - 0.5 * (p[2] - H[2]) + 0.03, -(p[2] - H[2]) - 0.17), ash, lift=0.03, hair=0.5, tris=240)
    at = lambda x, y, z: H + np.array((x, y, z), float) * s  # noqa: E731
    lip = clay_of([(pair(limb([at(0.012, -0.37, -0.128), at(0.075, -0.385, -0.142), at(0.15, -0.345, -0.165)], [0.034 * s, 0.038 * s, 0.018 * s])), 0.015)], 0.01)
    f.add(lip.body().paint(lambda p, n: blend(lin(ash[0]), lin("#d2cdc6"), 0.5 + 0.5 * n[:, 2])).reduce(150, "fur"), "head", 0.7, lambda p, n: np.stack([np.sign(p[:, 0]) * 0.7, 0 * p[:, 0] - 0.2, 0 * p[:, 0] - 0.6], -1))
    brows(f, solid, H, s, "#8a857f", 0.024, lift=0.012, mat="fur", hair=0.5)
    f.bone("glasses", at(0, -0.36, 0.0), "head")
    f.add(spectacles(at(0.11, -0.36, 0.05), 0.108 * s, "#8a7a5a", 0.008, 1.0, 18, bridge=0.012), "glasses", 0.07, shade=False)
    for x in (1, -1):
        f.add(seam([at(x * 0.21, -0.33, 0.06), at(x * 0.27, -0.15, 0.06), at(x * 0.285, 0.02, 0.05)], 0.007, "#8a7a5a", "gold", 3), "glasses")
    red_cap(f, H, s)

    s_, e_, w_ = np.array((0.3, 0.03, 2.3)), np.array((0.46, 0.04, 1.85)), np.array((0.47, -0.22, 1.47))
    human_arms(f, s_, e_, w_, (0.13, 0.12, 0.115), navy, mat="felt", size=0.12, grips=(True, True), cuff="#e8e2d6", folds=0.03, hem="#c8912e", sides=12)
    f.bone("toy", w_, "hand_l")
    f.add(upright(signal(), w_, (-1.35, -0.15, 0.0)), "toy")
    f.bone("tool", w_ * (-1, 1, 1), "hand_r")
    f.add(upright(whistle(), w_ * (-1, 1, 1), (-2.2, 0.5, 0.0)), "tool")
    f.bone("bag", (-0.38, -0.08, 1.5), "hips")
    f.add(satchel(0.34, 0.3, 0.13).moved((-0.44, -0.1, 1.52), (0, -0.05, math.radians(-58))), "bag")
    f.add(strap(shell, [(-0.36, -0.16, 1.5), (-0.27, -0.2, 1.8), (-0.24, -0.2, 2.1), (-0.25, -0.05, 2.42), (-0.22, 0.12, 2.42)], 0.055, 0.014, LEATHER, 0.01, 16, "leather"), spine)
    return f


def red_cap(f, H, s):
    """The red cap of the one who may send off trains."""
    f.bone("hat", H + (0, 0.05, 0.26), "head")
    red, wine, navy = "#a5242e", "#701720", "#282c42"
    tilt = Matrix.Translation(Vector(H + (0, 0.045, 0.21))) @ Euler((math.radians(-8), math.radians(-5), 0)).to_matrix().to_4x4()
    top = lambda lift: (lambda a: lift + 0.045 * np.cos(a))  # noqa: E731
    cap = bell([
        (-0.02, 0.335, 0.37, 0, 0, navy), (0.0, 0.34, 0.375, 0, 0, navy), (0.085, 0.34, 0.375, 0, 0, navy), (0.087, 0.345, 0.38, 0, 0, red), (top(0.17), 0.425, 0.455, 0, 0, red), (top(0.19), 0.432, 0.462, 0, 0, wine), (top(0.21), 0.425, 0.455, 0, 0, red),
        (top(0.235), 0.3, 0.32, 0, 0, red), (0.25, 0.0004, 0.0004, 0, 0, red),
    ], 28, "felt")  # fmt: skip
    a = np.linspace(-1.1, 1.1, 13)
    peak = np.array([np.stack([np.sin(a) * (0.342 + o * 0.7 * np.cos(a * 1.3)), -np.cos(a) * 0.376 - o * np.cos(a * 1.3), np.full(13, 0.0) - d * np.cos(a * 1.3)], -1) for o, d in ((0.0, 0.0), (0.09, 0.04), (0.165, 0.105), (0.16, 0.115), (0.0, 0.03))])
    shine = np.array([np.tile(lin(c), (13, 1)) for c in ("#15141b", "#3c3a48", "#1c1a22", "#0e0d12", "#0c0b0e")])
    line = np.stack([np.sin(a) * 0.35, -np.cos(a) * 0.386, np.full(13, 0.022)], -1)
    wings_ = [star(0.05, GOLD[2]).moved((0, 0, 0.01))]
    for x in (1, -1):
        for k in range(3):
            wings_.append(feather((x * 0.02, -0.01 + 0.022 * k, 0.012), (x, 0.3 + 0.16 * k, 0), (0, 0, 1), 0.125 - 0.018 * k, 0.04, tint((0, GOLD[1]), (1, GOLD[2])), rows=3, bend=-0.1).mat("gold"))
    f.add(cap.moved(matrix=tilt), "hat")
    f.add(lattice(peak, "leather", False, 60, shine).moved(matrix=tilt), "hat")
    f.add(seam(line, 0.011, GOLD[2], "gold", 4).moved(matrix=tilt), "hat")
    f.add(merge(wings_).moved(matrix=tilt @ Matrix.Translation(Vector((0, -0.425, 0.14))) @ Euler((math.radians(68), 0, 0)).to_matrix().to_4x4()), "hat")


def signal():
    """The green disc with its white rim on a wooden handle; it is held at the origin."""
    C = np.array((0, 0, 0.46))
    disc = [(0.0, -0.022), (0.185, -0.022), (0.187, -0.026), (0.235, -0.026), (0.245, 0.0), (0.235, 0.026), (0.187, 0.026), (0.185, 0.022), (0.0, 0.022)]
    green, white = "#1f8a48", "#ece8dc"
    parts = [turned_shape(disc, 24, "claw", (green, green, white, white, "#c8c2b2", white, white, green, green), 40).moved(C, (math.pi / 2, 0, 0))]
    parts.append(sweep([(0, 0, -0.16), (0, 0, 0.05), (0, 0, 0.24)], (0.028, 0.024, 0.02), 7, "wood").paint("#7a4a2c"))
    parts.append(turned_shape([(0.03, 0.17), (0.034, 0.2), (0.028, 0.24)], 9, "gold", (GOLD[1], GOLD[2], GOLD[1]), 60))
    return merge(parts)


def whistle():
    """A pea whistle between two fingers."""
    drum = turned_shape([(0.0, -0.022), (0.034, -0.022), (0.038, -0.016), (0.038, 0.016), (0.034, 0.022), (0.0, 0.022)], 11, "gold", (GOLD[1], GOLD[1], GOLD[2], GOLD[2], GOLD[1], GOLD[1]), 50).moved((0, 0, 0.05), (0, math.pi / 2, 0))
    return merge(drum, box((0.034, 0.085, 0.022), "gold", 0.004, (0, 0.05, 0.075)).paint(GOLD[2]))


# --------------------------------------------------------------------------------------- the stork


def cap():
    """Čáp: 3.0 tall on red legs, with a red shawl full of edelweiss; the letter comes into the beak."""
    f = Figure("cap", hair=0.075, density=88, sleek=0.2, iris="#8a4a1c", pupil=0.56, wide=0.94)
    white, shade, black = lin("#e6e1d8"), lin("#b9b4b4"), lin("#25262e")
    f.bone("hips", (0, 0.22, 1.42))
    f.bone("chest", (0, -0.1, 1.6), "hips")
    f.bone("neck", (0, -0.3, 1.88), "chest")
    f.bone("head", (0, -0.36, 2.42), "neck")
    f.bone("jaw", (0, -0.52, 2.545), "head")
    f.pairs("foot", (0.15, 0.12, 0.6))
    trunk_ = chain(("hips", (0, 0.2, 1.4)), ("chest", (0, -0.1, 1.6)), ("neck", (0, -0.31, 1.9)), ("head", (0, -0.36, 2.4)), soft=0.14)
    down = lambda p, n: blend(shade, white, 0.6 + 0.35 * n[:, 2] + 0.25 * fnoise(p, 5, 2, 3))  # noqa: E731
    shape, _ = trunk(f, [
        (limb([(0, 0.62, 1.3), (0, 0.3, 1.36), (0, -0.05, 1.5), (0, -0.26, 1.7)], [0.14, 0.34, 0.38, 0.24]), 0.05), (limb([(0, -0.24, 1.68), (0, -0.37, 1.94), (0, -0.33, 2.2), (0, -0.36, 2.5)], [0.22, 0.125, 0.095, 0.11]), 0.1),
        (pair(cone((0.15, 0.14, 1.3), (0.16, 0.12, 1.02), 0.15, 0.06)), 0.08),
    ], down, lambda p, n: 0.75, trunk_, comb=(0, 0.35, -0.9), tris=720, cell=0.019)  # fmt: skip
    red, coral = "#a83220", "#e0644a"
    bird_legs(f, (0.16, 0.12, 1.08), (0.18, 0.02, 0.0), 0.24, (red, coral), thick=0.105, shin=(0.17, 0.17, 0.56), claw=0.4)
    f.bone("tail", (0, 0.62, 1.3), "hips")
    f.add(merge([feather((0.035 * u, 0.55, 1.3), (0.1 * u, 1.0, -0.45), (0, 0.4, 1), 0.34 - 0.012 * abs(u), 0.12, tint((0, "#f0ece4"), (1, "#d6d2cc")), rows=3, point=0.2) for u in (-2, 2, -1, 1, 0)]), "tail")

    # The wings lie on his sides: white above, long black feathers below; they open for joy.
    f.pairs("wing", (0.27, -0.12, 1.72), "chest")
    out = np.array((1.0, 0.0, 0.35))
    parts = []
    for i in range(10):
        k = i / 9
        y, z = 0.02 + 0.3 * k, 1.3 + 0.2 * k
        spot = meet(shape, (0.8, y, z), (0, y, z), 0.02 + 0.004 * i)
        parts.append(feather(spot, (-0.12, 0.72 + 0.35 * k, -0.95 + 0.62 * k), out, 0.62 + 0.2 * k, 0.14, tint((0, "#34343e"), (0.7, "#1d1d25"), (1, "#121218"), edge="#4c4c5a", wide=0.8), rows=4, bend=0.06, point=0.7))
    for row, (count, long, z, y) in enumerate(((7, 0.36, 1.34, -0.02), (7, 0.32, 1.47, -0.07), (6, 0.28, 1.6, -0.1), (5, 0.22, 1.7, -0.12))):
        for i in range(count):
            at = np.array((0.8, y + 0.075 * i, z - 0.012 * i))
            spot = meet(shape, at, at * (0, 1, 1), 0.035 + 0.014 * row)
            parts.append(feather(spot, (0.0, 0.85, -0.62), out, long, 0.15, tint((0, "#d2cdc6"), (0.6, "#ebe6de"), (1, "#f2eee6"), edge="#b8b3b0", wide=0.75), rows=3, bend=0.06, point=0.15))
    f.both(merge(parts), "wing_{}", shade=False)

    H = np.array((0, -0.4, 2.62))
    eye = H + (0.1, -0.1, 0.045)

    def face(p, n, see):
        c = down(p, n)
        # Dark shadows around the eyes, that run out to the back.
        long = step(0.05, 0.02, np.abs(p[:, 2] - eye[2] - 0.015)) * step(eye[1] - 0.02, eye[1] + 0.02, p[:, 1]) * step(eye[1] + 0.2, eye[1] + 0.13, p[:, 1])
        return blend(c, black, 0.9 * np.maximum(step(0.13, 0.108, see), 0.7 * long))

    hair = lambda p, n, see: 0.7 - 0.35 * near(p, H + (0, -0.2, -0.02), 0.05, 0.16)  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.35, 0.0))) * (0.8, 0.9, 0.7) + np.array((0, 0, -0.2))  # noqa: E731
    bird_head(f, [
        (ball(H, (0.165, 0.2, 0.165)), 0.04), (pair(ball(H + (0.075, -0.05, -0.04), (0.1, 0.12, 0.1))), 0.05), (ball(H + (0, -0.14, -0.03), (0.09, 0.1, 0.075)), 0.05), (cone((0, -0.35, 2.36), H + (0, 0.02, -0.05), 0.105, 0.12), 0.08),
    ], eye, (0.085, 0.077, 0.094), face, hair, flow, turn=(0, 0, 6), lid="#c9c0b8", rim="#1a1518", lashes=2, tris=900, cell=0.0095)  # fmt: skip
    beak(f, H + (0, -0.175, -0.035), 0.82, 0.125, 0.13, ("#a82e1a", "#ee6a44"), hook=0.02, drop=0.3, gape=0.02, low=0.95, tris=(230, 200))
    f.bone("crest", H + (0, 0.05, 0.14), "head")
    crest = [(H + (0.028 * x, -0.05 + 0.06 * k, 0.145 - 0.012 * k), (0.35 * x + 0.1 * k, 0.1 + 0.35 * k, 1.0), 0.17 + 0.03 * math.sin(i * 2.1)) for i, (x, k) in enumerate((x, k) for k in range(3) for x in (-1.6, 0.0, 1.6))]
    f.add(tufts(crest, ((0, "#d8d2ca"), (1, "#f4f0ea")), 0.03, bend=0.18), "crest", 0.3, (0, 0.4, 0.9), shade=False)

    # The shawl: a red cloth over shoulders and back, tied in front.
    cloth, dark = "#a4242c", "#74161e"
    rows = [(lambda x, y: 1.43 + 0.26 * np.maximum(y + 0.1, 0) + 0.02 * np.sin(np.arctan2(x, -y) * 9), 0.075, dark), (lambda x, y: 1.46 + 0.26 * np.maximum(y + 0.1, 0) + 0.02 * np.sin(np.arctan2(x, -y) * 9), 0.08, cloth), (lambda x, y: 1.6 + 0.2 * np.maximum(y + 0.1, 0), 0.07, cloth), (lambda x, y: 1.74 + 0.1 * np.maximum(y + 0.1, 0), 0.055, cloth), (1.86, 0.045, cloth), (1.96, 0.04, dark)]
    f.add(wrap(shape, rows, 34, "felt", centre=(0.0, -0.2)), chain(("chest", (0, -0.1, 1.6)), ("neck", (0, -0.31, 1.9)), soft=0.12))
    f.add(scarf(shape, lambda x, y: 1.95 + 0.1 * (y + 0.36), 0.042, cloth, lift=0.03, count=16, sides=6, flat=1.2, mat="felt", centre=(0.0, -0.36)), "neck")
    hem = girdle(shape, rows[0][0], 45, 0.082, (0.0, -0.2))[:-1]
    fringe = [sweep([p, p + slope(shape, [p], 0.03)[0] * 0.02 - (0, 0, 0.06), p + slope(shape, [p], 0.03)[0] * 0.012 - (0, 0, 0.13)], (0.013, 0.014, 0.008), 3, "felt", caps=(False, False)).paint(cloth if k % 2 else "#c23c3e") for k, p in enumerate(hem)]
    f.add(merge(fringe), "chest")
    for a, z, size in ((-14, 1.62, 0.1), (24, 1.7, 0.075), (-48, 1.7, 0.08), (58, 1.6, 0.095), (100, 1.68, 0.07)):
        b = math.radians(a)
        spot = np.array((math.sin(b) * 1.1, -0.2 - math.cos(b) * 1.1, z))
        spot = meet(shape, spot, (0, -0.2, z), 0.088)
        f.add(edelweiss(size).moved(matrix=facing(slope(shape, [spot], 0.03)[0], spot)), "chest")
    f.bone("scarf", (0, -0.52, 1.72), "chest")
    for x in (1, -1):
        f.add(scarf_end([(x * 0.02, -0.51, 1.74), (x * 0.05, -0.58, 1.62), (x * 0.075, -0.56, 1.46)], 0.12, 0.013, cloth, fringes=5, long=0.08, mat="felt", rows=5, normal=(0.3 * x, -1, 0.1)), "scarf")
    f.add(orb((0, -0.535, 1.74), 0.042, "felt", "#c23c3e", 8, 5), "chest")

    f.bone("bag", (0.36, 0.02, 1.3), "chest")
    f.add(satchel(0.38, 0.32, 0.14).moved((0.44, 0.0, 1.32), (0, 0.04, math.radians(74))), "bag")
    f.add(strap(grown(shape, 0.075), [(0.44, -0.02, 1.34), (0.3, -0.36, 1.5), (0.05, -0.5, 1.66), (-0.22, -0.4, 1.8)], 0.055, 0.014, LEATHER, 0.01, 16, "leather"), "chest")
    return f


MAKERS = (pekarka, kvetinarka, kapelnik, cap, kominice, hvezdar, vypravci)

if __name__ == "__main__":
    run("folktown", MAKERS)

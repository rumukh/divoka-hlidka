"""The folk of the forest -> public/models/folkwoods.glb: the postmaster, the jay, and those who get letters there.

See folk_kit.py for how they are made and how to build only some of them.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from folk_kit import *  # noqa: E402,F403
from folk_kit import Matrix, Part, Vector, _sided, cave, math, np, run  # noqa: E402

# ------------------------------------------------------------------------- the postmaster, a badger


def razitko():
    """Poštmistr Razítko: 2.2 tall, in a waistcoat with sleeve guards and an eyeshade, a big rubber stamp in his hand."""
    f = Figure("razitko", hair=0.19, density=62, iris="#8a4a1c", pupil=0.5, wide=0.8)
    white, black, grey, dark = lin("#ddd2c2"), lin("#29231f"), lin("#a0968c"), lin("#5f5852")
    f.bone("hips", (0, 0.04, 0.5))
    f.bone("chest", (0, 0.04, 0.95), "hips")
    f.bone("head", (0, 0.02, 1.38), "chest")
    hinge = f.bone("jaw", (0, -0.12, 1.5), "head")
    shoulder, elbow, wrist = f.pairs("arm", (0.5, 0.02, 1.2), "chest"), f.pairs("fore", (0.75, 0.04, 0.93), "arm_{}"), f.pairs("hand", (0.8, -0.12, 0.64), "fore_{}")
    f.pairs("foot", (0.3, 0.0, 0.12))
    f.bone("tail", (0, 0.52, 0.45), "hips")

    # The body: a pear on two short legs.
    sole, toes = feet((0.31, -0.06, 0.0), 0.2)
    torso = clay_of([
        (ball((0, 0.06, 0.52), (0.6, 0.53, 0.4)), 0.1), (ball((0, -0.02, 0.82), (0.62, 0.56, 0.44)), 0.2), (ball((0, 0.03, 1.12), (0.52, 0.43, 0.34)), 0.2),
        (pair(ball((0.38, 0.02, 1.2), 0.2)), 0.15), (cone((0, 0.03, 1.2), (0, -0.02, 1.5), 0.3, 0.27), 0.15), (pair(cone((0.3, 0.02, 0.4), (0.31, 0.02, 0.12), 0.27, 0.17)), 0.1),
        *[(pair(s), k) for s, k in sole],
    ], 0.021)  # fmt: skip
    skin = shape_of(torso)
    clothed = waistcoat(f, skin)
    legs = standing(("hips", (0, 0, 0.5)), ("chest", (0, 0, 0.95)), low=0.1, high=0.42)

    def coat(p, n):
        c = blend(dark, grey, 0.2 + 0.3 * n[:, 2] + 0.5 * fnoise(p, 3, 2, 4))
        return blend(c, black, 0.9 * step(0.3, 0.12, p[:, 2]))

    body = torso.body().paint(coat)
    f.add(cull(body.reduce(1000, "fur"), clothed, deep=0.03), legs, lambda p, n: (0.9 - 0.72 * step(0.34, 0.1, p[:, 2])) * step(-0.03, 0.01, clothed.at(p)))
    f.both(claws(toes, 0.07, 0.027), "foot_{}")
    tail = clay_of([(limb([(0, 0.46, 0.48), (0, 0.66, 0.42), (0, 0.8, 0.3)], [0.13, 0.12, 0.05]), 0.02)], 0.02).body().paint(tones_of("#6d6660", "#b8ada2", 0.5, 0.85, 1))
    f.add(tail.reduce(140, "fur"), "tail", 1.0, (0, 0.5, -0.6))

    # Arms: shirt, leather guards, dark paws.
    bend = chain(("arm_{}", shoulder), ("fore_{}", elbow), ("hand_{}", wrist), soft=0.07)
    way = wrist - elbow
    f.both(sleeve([shoulder + (-0.1, 0, 0.05), shoulder + (0.06, 0.0, -0.04), (shoulder + elbow) / 2 + (0.02, 0, 0), elbow + (0, 0, 0.03)], [0.19, 0.205, 0.195, 0.165], "#c9b792", folds=0.02, seed=4, count=8, sides=13), bend)
    guard = np.array([elbow - way * 0.12, elbow + way * 0.0, elbow + way * 0.12, elbow + way * 0.5, elbow + way * 0.88, elbow + way * 1.0])
    f.both(sweep(guard, [0.175, 0.19, 0.184, 0.162, 0.143, 0.135], 13, "leather", caps=(False, False)).paint(lambda p, n: blend(lin("#1f1714"), lin("#5a4034"), 0.35 + 0.4 * n[:, 2] + 0.5 * step(0.02, 0.0, np.minimum(np.abs((p - elbow) @ unit(way)), np.abs((p - wrist) @ unit(way) + 0.01))))), bend)
    pawed = lambda p, n: blend(lin("#3b3532"), lin("#6b625c"), 0.45 + 0.5 * n[:, 2])  # noqa: E731
    for side, s, closed in (("l", 1, False), ("r", -1, True)):
        shapes, tips = paw(wrist, way, (-1, 0.1, 0.1), 0.135, grip=closed, curl=0.5)
        hand = clay_of([(cone(wrist - way * 0.25, wrist + way * 0.1, 0.11, 0.11), 0.05), *shapes], 0.012).body().paint(pawed).reduce(300, "fur")
        f.add(hand.moved(scale=(s, 1, 1)), f"hand_{side}", 0.06, (0, -0.2, -0.8))
        f.add(claws(tips, 0.055, 0.022).moved(scale=(s, 1, 1)), f"hand_{side}")
    grip = held(wrist * (-1, 1, 1), way * (-1, 1, 1), (1, 0.1, 0.1), 0.135, side=-1)
    f.bone("toy", np.array(grip)[:3, 3], "hand_r")
    f.add(stamp().moved(matrix=grip), "toy")

    head_of_razitko(f, white, black, grey, hinge)

    # His own bag, for letters that cannot wait.
    f.bone("bag", (0.52, -0.36, 0.78), "hips")
    f.add(satchel(0.42, 0.36, 0.17).moved((0.5, -0.43, 0.76), (0.0, 0.06, math.radians(38))), "bag")
    line = [(0.5, -0.36, 0.72), (0.33, -0.56, 0.8), (0.0, -0.6, 1.03), (-0.25, -0.34, 1.27), (-0.33, 0.02, 1.4), (-0.2, 0.4, 1.2), (0.2, 0.55, 0.9), (0.52, 0.3, 0.72), (0.62, -0.05, 0.7), (0.53, -0.32, 0.72)]
    f.add(strap(clothed, line, 0.085, 0.018, LEATHER, 0.002, 26, "leather"), chain(("hips", (0, 0, 0.5)), ("chest", (0, 0, 0.95)), soft=0.3))
    return f


def waistcoat(f, skin):
    """Navy with red seams, open in a V below the chin, over a cream shirt. Returns the shape of him with his clothes."""
    spine = chain(("hips", (0, 0, 0.5)), ("chest", (0, 0, 0.95)), soft=0.3)
    hem = lambda x, y: 0.57 - 0.12 * step(0.2, 0.04, np.abs(np.abs(x) - 0.11)) * step(-0.1, -0.3, y)  # noqa: E731
    neckline = lambda x, y: np.where(y < 0.02, 1.0 + 1.3 * np.abs(x), 1.4)  # noqa: E731
    arm = lambda p: 0.24 - np.sqrt((np.maximum(0.62 - np.abs(p[0]), 0)) ** 2 + (p[1] - 0.02) ** 2 * 0.9 + (p[2] - 1.19) ** 2 * 0.8)  # noqa: E731
    out = grown(skin, 0.05)
    clay = Clay(skin.lo - 0.06, skin.hi + 0.06, 0.018)
    clay.add(within(out, lambda p: hem(p[0], p[1]) - p[2], lambda p: p[2] - neckline(p[0], p[1]), arm, k=0.03), 0.01)
    clay.cut(path([(0.05, -0.8, 0.4), (0.05, -0.72, 0.8), (0.05, -0.55, 1.12)], (0.01,) * 3), 0.012)
    shape = shape_of(clay)
    navy, light = lin("#2a3557"), lin("#46547f")
    cloth = clay.body(1).paint(lambda p, n: blend(navy, light, 0.3 + 0.25 * n[:, 2] + 0.4 * fnoise(p, 4, 3, 7)))
    f.add(cull(cloth.reduce(880, "cloth", relax=0.02), skin), spine)
    edge = lambda x, y: hem(x, y) + 0.012  # noqa: E731
    f.add(seam(girdle(out, edge, 44, 0.002), 0.01, "#8c3044", sides=3), spine)
    for s in (1, -1):
        x = np.linspace(0.02, 0.33, 7)
        v = np.array([front_of(out, s * a, 1.0 + 1.3 * a) for a in x])
        f.add(seam(onto(out, v, 0.0), 0.009, "#8c3044", sides=3), spine)
        a = np.linspace(0, TAU, 17)
        hole = np.array([(s * 0.62, 0.02 + 0.253 * math.cos(b), 1.19 + 0.268 * math.sin(b)) for b in a])
        f.add(seam(onto(out, hole, 0.0), 0.008, "#8c3044", sides=3), spine)
    for k in range(5):
        f.add(button(shape, 0.0, 0.62 + 0.083 * k, 0.032), spine)
    # The shirt: what shows of it in the opening, and a soft collar.
    tone = "#c0ad85"
    front = Clay(skin.lo - 0.05, skin.hi + 0.05, 0.022)
    front.add(within(grown(skin, 0.026), lambda p: 0.95 - p[2], lambda p: p[2] - 1.38, k=0.02), 0.01)
    shirt = shape_of(front)
    f.add(cull(front.body(1).paint(plain(tone)).reduce(420, "cloth"), skin, shape), spine)
    for s in (1, -1):
        top = [(s * 0.03, -0.44, 1.2), (s * 0.13, -0.42, 1.3), (s * 0.27, -0.26, 1.38), (s * 0.33, 0.0, 1.42), (s * 0.21, 0.25, 1.43), (0, 0.33, 1.43)]
        low = [(s * 0.13, -0.6, 1.1), (s * 0.28, -0.53, 1.17), (s * 0.41, -0.3, 1.29), (s * 0.43, 0.02, 1.33), (s * 0.29, 0.34, 1.34), (0, 0.43, 1.34)]
        a, b = curve(top, 12), curve(np.array(top) + (np.array(low) - top) * np.array([1.05, 0.9, 0.7, 0.6, 0.6, 0.6])[:, None], 12)
        fold = np.stack([a - (0, 0, 0.02), a, (a + b) / 2 + (0, 0, 0.03), b, a * 0.35 + b * 0.65 - (0, 0, 0.03)])
        f.add(lattice(fold, "cloth", False, 70).outward((0, 0, 1.1)).paint(lambda p, n: blend(lin(tone) * 0.7, lin("#d6c6a2"), 0.45 + 0.6 * n[:, 2])), "chest")
        f.add(seam(b + (0, 0, 0.004), 0.007, "#94815c", sides=3), "chest")
    # A chain for his watch.
    watch = np.array([front_of(shape, x, z) for x, z in ((0.03, 0.93), (0.1, 0.86), (0.2, 0.87), (0.29, 0.93))])
    f.add(seam(onto(shape, curve(watch, 10), 0.012), 0.009, BRASS[2], "gold", 3), spine)
    return melted([shape, shirt], 0.01)


def stamp():
    """The great rubber stamp of the post office. Its handle runs along Z through the origin, the rubber is below."""
    wood = ("#5a2f1a", "#8a4a26", "#b9713c")
    parts = [turned_shape([(0.0, 0.215), (0.05, 0.21), (0.085, 0.17), (0.092, 0.13), (0.07, 0.085), (0.038, 0.055), (0.034, 0.0), (0.04, -0.06), (0.062, -0.1), (0.066, -0.13)], 14, "wood", (wood[2], wood[2], wood[1], wood[1], wood[0], wood[0], wood[1], wood[1], wood[2], wood[0]), 60)]
    parts.append(turned_shape([(0.07, -0.13), (0.075, -0.145), (0.07, -0.16)], 14, "gold", (BRASS[1], BRASS[3], BRASS[1]), 60))
    parts.append(box((0.36, 0.2, 0.07), "wood", 0.018, (0, 0, -0.195)).paint(wood[1]))
    parts.append(box((0.375, 0.215, 0.022), "gold", 0.006, (0, 0, -0.225)).paint(BRASS[2]))
    parts.append(box((0.34, 0.18, 0.035), "rubber", 0.008, (0, 0, -0.252)).paint("#5a1420"))
    return merge(parts)


def head_of_razitko(f, white, black, grey, hinge):
    H = np.array((0, -0.05, 1.66))
    shapes = [
        (ball(H + (0, 0.02, 0.01), (0.42, 0.4, 0.37)), 0.05), (pair(ball(H + (0.26, 0.0, -0.13), (0.25, 0.28, 0.24))), 0.12), (ball(H + (0, -0.24, -0.11), (0.22, 0.26, 0.17)), 0.12),
        (cone(H + (0, -0.36, -0.08), H + (0, -0.7, -0.07), 0.145, 0.088), 0.1), (pair(ball(H + (0.1, -0.44, -0.15), (0.12, 0.15, 0.09))), 0.06), (ball(H + (0, -0.4, -0.225), (0.145, 0.235, 0.085)), 0.08),
        (cone((0, 0.02, 1.3), (0, 0.0, 1.5), 0.27, 0.27), 0.15),
    ]  # fmt: skip
    muzzle = H + (0, -0.68, -0.07)

    def face(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        # From the nose over the eye to the ear and down the neck.
        up = q[:, 2] + 0.5 * np.maximum(q[:, 1] - 0.05, 0)
        middle = np.interp(up, (-0.12, -0.02, 0.07, 0.2, 0.4, 0.7), (0.085, 0.13, 0.19, 0.245, 0.275, 0.25))
        half = np.interp(up, (-0.12, -0.05, 0.06, 0.2, 0.5), (0.012, 0.05, 0.105, 0.12, 0.13))
        stripe = step(half + 0.014, half - 0.014, np.abs(x - middle) + 0.01 * fnoise(p, 9, 2, 1)) * step(-0.17, -0.1, q[:, 2]) * step(-0.46, -0.38, q[:, 1])
        c = blend(white, lin("#a99a88"), 0.45 * step(-0.08, -0.3, q[:, 2]) + 0.3 * fnoise(p, 4, 2, 2))
        c = blend(c, grey, step(0.14, 0.32, q[:, 1] + 0.05 * fnoise(p, 6, 2, 3)))
        return blend(c, black, np.maximum(stripe * step(0.42, 0.26, q[:, 1]), step(0.118, 0.1, see)))

    def whiskers(p, n, see):
        """Short around the eyes and on the muzzle, long on the cheeks."""
        q = p - H
        cheek = near(np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1), (0.4, 0.05, -0.18), 0.08, 0.36)
        long = 0.34 + 0.66 * cheek + 0.2 * step(0.0, 0.3, q[:, 1]) - 0.1 * step(0.1, 0.3, q[:, 2])
        return long * (1 - 0.82 * near(p, muzzle, 0.16, 0.44))

    def flow(p, n):
        """Hair grows from the nose to the back; on the cheeks it stands out to the sides."""
        out = unit(p - (muzzle + (0, -0.2, 0.05)))
        return out * (0.8, 0.8, 0.55) + np.array((0, 0, -0.28))

    mouth = Mouth(H + (0, -0.6, -0.17), 0.205, 0.095, 0.01, 0.34, 0.07, gap=0.005, lean=0.05)
    solid = head(f, shapes, H + (0.16, -0.345, 0.065), (0.086, 0.082, 0.094), mouth, hinge, face, whiskers, flow, turn=(0, 0, 8), lid="#4a413c", rim="#171210", tris=1780)
    f.add(nose(H + (0, -0.79, -0.035), 0.09, ("#120d0f", "#54444a"), (1.12, 0.95, 0.92)), "head")

    ear = round_ear(0.105, lin("#4a423d"), lin("#d8ccbc"))
    place = H + (0.33, 0.08, 0.215)
    f.pairs("ear", place, "head")
    f.both(ear.moved(place, (-0.1, 0.5, 0.35)), "ear_{}", lambda p, n: 0.24 * step(-0.2, 0.4, n[:, 1]) + 0.12, (0.3, 0.3, 0.6))
    eyeshade(f, solid, H)
    f.bone("glasses", H + (0, -0.42, 0.0), "head")
    f.add(spectacles(H + (0.13, -0.565, -0.045), 0.082, "#c98f3c", 0.0075, 1.0, 18), "glasses", 0.07, shade=False)
    for s in (1, -1):
        wire = [H + (s * 0.21, -0.54, -0.035), H + (s * 0.31, -0.33, 0.02), H + (s * 0.4, -0.1, 0.08), H + (s * 0.39, 0.06, 0.13)]
        f.add(seam(curve(wire, 6), 0.008, BRASS[2], "gold", 3), "glasses")


def eyeshade(f, solid, H):
    """A dome of green glass that runs out into a long peak, on a band of leather, as clerks had it at their desks."""
    band = lambda x, y: H[2] + 0.255 - 0.2 * (y - H[1])  # noqa: E731
    line = girdle(solid, band, 28, 0.025, (0, H[1] + 0.02))
    f.add(strap(grown(solid, 0.025), line[:-1], 0.036, 0.014, ("#5a3018", "#96602f", "#c48a4c"), 0.012, 28, "leather", closed=True), "head")
    a = np.linspace(-0.92, 0.92, 15)
    inner = girdle(solid, lambda x, y: band(x, y), 15, 0.032, (0, H[1] + 0.02), a[0], a[-1] - a[0])
    swell = np.cos(a * 1.6) ** 0.6
    rows, tones = [], ("#0a4a1c", "#12682a", "#083c17", "#0d5a24", "#22893f")
    # (outwards, up) from the band: first the dome above it, then the peak below.
    for out, up in ((-0.1, 0.085), (-0.04, 0.07), (0.0, 0.0), (0.14, -0.03), (0.27, -0.085)):
        way = np.stack([np.sin(a) * out * (0.75 if out > 0 else 1.0), -np.cos(a) * out, np.full(15, up)], -1)
        rows.append(inner + way * swell[:, None])
    green = np.array([np.tile(lin(c), (15, 1)) for c in tones])
    f.add(lattice(np.array(rows), "lens", False, 180, green).outward((0, 0, 1)), "head", 0.86, shade=False)
    f.add(seam(rows[-1], 0.008, "#0b5a2c", "rubber", 4), "head")


# ------------------------------------------------------------------------------- the hedgehog


def jezek():
    """Ježek Bodlík: 1.4 tall, with a red knitted scarf and a basket of apples."""
    f = Figure("jezek", hair=0.09, density=84, iris="#5a2c12", pupil=0.62, wide=0.92)
    cream, tan, brown = lin("#dfbe92"), lin("#a97a50"), lin("#2c1a11")
    f.bone("hips", (0, 0.05, 0.3))
    f.bone("chest", (0, 0.04, 0.55), "hips")
    f.bone("head", (0, 0.03, 0.78), "chest")
    hinge = f.bone("jaw", (0, -0.07, 0.9), "head")
    f.pairs("foot", (0.2, 0.0, 0.1))
    spine = (("hips", (0, 0, 0.3)), ("chest", (0, 0, 0.55)))
    share = standing(*spine, low=0.06, high=0.24)

    sole, toes = feet((0.2, -0.06, 0.0), 0.125)
    H = np.array((0, -0.05, 1.05))

    def spiny(p):
        """The hood: on the head from the brow over the temples to the neck, below it from the sides to the back."""
        hood = p[:, 1] - H[1] + 0.8 * (p[:, 2] - H[2]) - 0.03
        coat = p[:, 1] + 0.01 + 0.17 * step(0.22, 0.36, np.abs(p[:, 0])) - 0.12 * step(0.3, 0.1, p[:, 2])
        return step(-0.03, 0.03, np.where(p[:, 2] > 0.86, hood, coat))

    fur = lambda p, n: blend(blend(cream, tan, 0.35 + 0.35 * fnoise(p, 6, 2, 3) + 0.5 * step(0.12, 0.3, np.abs(p[:, 0]))), brown, spiny(p))  # noqa: E731
    shape, body = trunk(f, [
        (ball((0, 0.06, 0.42), (0.38, 0.36, 0.34)), 0.1), (ball((0, -0.04, 0.42), (0.33, 0.33, 0.31)), 0.1), (ball((0, 0.13, 0.62), (0.37, 0.31, 0.36)), 0.15), (ball((0, -0.02, 0.68), (0.27, 0.24, 0.2)), 0.12),
        (pair(cone((0.19, 0.0, 0.24), (0.2, 0.0, 0.08), 0.15, 0.1)), 0.08), *[(pair(s), k) for s, k in sole],
    ], fur, lambda p, n: (0.75 - 0.5 * step(0.2, 0.06, p[:, 2])) * (1 - 0.4 * spiny(p)), share, comb=(0, -0.1, -0.9), tris=760, cell=0.014)  # fmt: skip
    f.both(claws(toes, 0.045, 0.017), "foot_{}")

    paint = lambda p, n, see: blend(blend(fur(p, n), lin("#f3dfbd"), 0.7 * near(p, H + (0, -0.36, -0.08), 0.06, 0.26)), lin("#7a4c30"), 0.55 * step(0.16, 0.125, see) * step(0.02, 0.1, p[:, 2] - H[2] + 0.06))  # noqa: E731
    hair = lambda p, n, see: (0.62 + 0.5 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.26, -0.05, -0.12), 0.06, 0.2)) * (1 - 0.72 * near(p, H + (0, -0.42, -0.03), 0.1, 0.3))  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.55, 0.0))) * (0.9, 0.7, 0.8) + np.array((0, 0, -0.15))  # noqa: E731
    mouth = Mouth(H + (0, -0.35, -0.125), 0.15, 0.065, 0.008, 0.22, 0.06, gap=0.007)
    shapes = [
        (ball(H, (0.31, 0.28, 0.28)), 0.05), (pair(ball(H + (0.17, -0.06, -0.1), (0.17, 0.18, 0.15))), 0.08), (ball(H + (0, -0.2, -0.08), (0.17, 0.17, 0.12)), 0.08), (cone(H + (0, -0.26, -0.06), H + (0, -0.42, -0.03), 0.105, 0.06), 0.06),
        (ball(H + (0, 0.13, 0.0), (0.32, 0.24, 0.31)), 0.1), (cone((0, 0.02, 0.76), H, 0.22, 0.2), 0.1), (ball(H + (0, -0.2, -0.17), (0.13, 0.15, 0.08)), 0.06),
    ]  # fmt: skip
    solid = head(f, shapes, H + (0.125, -0.235, 0.055), (0.096, 0.085, 0.108), mouth, hinge, paint, hair, flow, turn=(0, 0, 8), lid="#c99a68", rim="#5a3420", tris=1520, cell=0.0095, reach=0.32, lips=0.009)
    f.add(nose(H + (0, -0.485, -0.015), 0.058, ("#0f0b0c", "#54464a"), (1.05, 1.0, 0.95), 150), "head")
    teeth(f, solid, mouth, (-0.02, 0.02), (0.034, 0.034))
    place = H + (0.268, -0.125, 0.1)
    f.pairs("ear", place, "head")
    f.both(round_ear(0.068, lin("#8a5f40"), lin("#dfae94"), 110).moved(place, (-0.05, 0.85, 0.05), (1.05, 0.72, 1.05)), "ear_{}", lambda p, n: 0.05 + 0.2 * step(-0.2, 0.4, n[:, 1]), (0.3, 0.3, 0.6))

    # Every spine grows out of the skin below it and goes with it.
    skull = clay_of(shapes, 0.014).body(1)
    for skin, bone, seed, gap, low in ((skull, "head", 3, 0.0318, 0.86), (body, share, 5, 0.0389, 0.14)):
        n = skin.normals()
        weight = spiny(skin.v) * step(low, low + 0.03, skin.v[:, 2]) * (1 if bone != "head" else step(-0.02, 0.0, shape.at(skin.v))) * (1 if bone == "head" else step(0.0, 0.02, solid.at(skin.v)))
        pick = scattered(skin.v, np.where(weight > 0.6, weight, 0), gap, seed)
        q, m = skin.v[pick], n[pick]
        # They stand out all around the face and lie down to the back.
        edge = step(-0.1, 0.2, q[:, 1] - H[1] if bone == "head" else q[:, 1])
        way = m * 0.95 + np.array((0, 0.46, 0.05))
        f.add(spines(q, m, way, 0.13 + 0.05 * edge, 0.0215, ("#160b06", "#6e4526", "#e2bd8a"), seed, 0.3), bone, shade=False)

    grips = arms(f, (0.27, -0.06, 0.66), (0.38, -0.1, 0.5), (0.38, -0.23, 0.38), (0.105, 0.088, 0.066), lambda p, n: blend(lin("#4a2f20"), blend(tan, cream, 0.4 + 0.35 * fnoise(p, 8, 2, 6)), step(0.37, 0.43, p[:, 2])), 0.6, size=0.078, grips=(False, True), tris=400, comb=(0.1, 0.2, -0.9), claw=(0.035, 0.0125))
    f.bone("toy", grips["r"].translation, "hand_r")
    f.add(apples().moved(grips["r"].translation), "toy")

    red = "#94161f"
    f.add(scarf(melted([shape, solid], 0.05), lambda x, y: 0.775 + 0.16 * y, 0.062, red, lift=0.018, count=22, sides=7), "chest")
    f.bone("scarf", (0.13, -0.3, 0.72), "chest")
    f.add(scarf_end([(0.12, -0.32, 0.74), (0.15, -0.395, 0.66), (0.17, -0.42, 0.52), (0.17, -0.415, 0.38)], 0.135, 0.022, red, long=0.075, rows=7), "scarf")
    f.add(sweep(curve([(0.05, -0.33, 0.74), (0.12, -0.37, 0.735), (0.19, -0.31, 0.745)], 5), (0.05, 0.068, 0.068, 0.06, 0.045), 7, "knit").paint(red), "chest")
    f.bone("bag", (0.33, -0.16, 0.42), "hips")
    f.add(satchel(0.25, 0.21, 0.1, letters=1).moved((0.3, -0.31, 0.42), (0.0, 0.08, math.radians(38))), "bag")
    line = [(0.33, -0.15, 0.42), (0.2, -0.33, 0.5), (0.0, -0.33, 0.62), (-0.2, -0.24, 0.74), (-0.27, 0.0, 0.8)]
    f.add(strap(shape, line, 0.045, 0.013, LEATHER, 0.012, 16, "leather"), chain(*spine, soft=0.2))
    return f


def apples():
    """A basket full of them. The origin is the top of its handle."""
    w, d, h = 0.4, 0.33, 0.21
    parts = [basket(w, d, h, ("#4a2a14", "#8f5a2c", "#c08a52"), handle=1.05)]
    for x, y, z, turn in ((-0.1, -0.05, 0.19, 0.0), (0.02, -0.09, 0.2, 2.0), (0.11, 0.0, 0.19, 4.0), (0.0, 0.06, 0.2, 1.0), (-0.1, 0.07, 0.18, 3.0), (0.0, -0.01, 0.25, 5.0)):
        parts.append(apple((x, y, z), 0.072, turn, leaf=turn in (2.0, 5.0), sides=8))
    return merge(parts).moved((0, 0, -h * 1.95))


# ------------------------------------------------------------------------------------ the jay

SKY, NIGHT, SNOW, ROSE = "#2f8fe6", "#14161f", "#e9e4e0", "#c98f78"


def krikla():
    """Sojka Křikla: 1.1 tall when she sits, with 2.6 from wing to wing. Folded and open wings are two models; the game changes
    them in the moment of taking off."""
    f = Figure("krikla", hair=0.07, density=92, sleek=0.3, iris="#4a3a52", pupil=0.68, wide=1.02)
    rose, pale, white, black = lin(ROSE), lin("#e6bfa6"), lin(SNOW), lin(NIGHT)
    f.bone("hips", (0, 0.03, 0.42))
    f.bone("chest", (0, -0.02, 0.56), "hips")
    f.bone("head", (0, -0.05, 0.7), "chest")
    f.bone("jaw", (0, -0.17, 0.825), "head")
    f.pairs("foot", (0.09, 0.04, 0.24), "hips")
    f.bone("tail", (0, 0.24, 0.36), "hips")

    def plumage(p, n):
        c = blend(pale, rose, 0.35 + 0.5 * step(-0.2, 0.25, p[:, 1] + 0.3 * (p[:, 2] - 0.4)) + 0.3 * fnoise(p, 5, 2, 2))
        c = blend(c, lin("#f0d9c4"), 0.8 * near(p, (0, -0.2, 0.4), 0.05, 0.26, (1, 0.8, 1.2)))
        return blend(c, white, step(0.13, 0.2, p[:, 1] - 0.25 * (p[:, 2] - 0.36)) + step(0.3, 0.22, p[:, 2]))

    spine = chain(("hips", (0, 0, 0.42)), ("chest", (0, 0, 0.56)), soft=0.12)
    shape, _ = trunk(f, [
        (ball((0, -0.02, 0.44), (0.225, 0.23, 0.235)), 0.1), (ball((0, 0.09, 0.4), (0.18, 0.21, 0.17), (0.5, 0, 0)), 0.1), (ball((0, -0.05, 0.58), (0.185, 0.18, 0.17)), 0.1),
        (cone((0, 0.18, 0.38), (0, 0.32, 0.31), 0.11, 0.06), 0.08), (pair(cone((0.09, 0.0, 0.32), (0.09, 0.03, 0.22), 0.085, 0.045)), 0.05),
    ], plumage, lambda p, n: 0.8 - 0.6 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), (0.2, 0.05, 0.48), 0.08, 0.17), spine, comb=(0, 0.75, -0.65), tris=640, cell=0.011)  # fmt: skip

    H = np.array((0, -0.08, 0.87))
    shapes = [(ball(H, (0.2, 0.195, 0.195)), 0.04), (pair(ball(H + (0.085, -0.05, -0.06), (0.115, 0.12, 0.11))), 0.05), (ball(H + (0, -0.12, -0.03), (0.105, 0.105, 0.09)), 0.05), (cone((0, -0.06, 0.66), H, 0.155, 0.16), 0.08)]
    eye = H + (0.09, -0.118, 0.045)

    def mask(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        c = blend(pale, rose, 0.4 + 0.6 * step(-0.12, 0.08, q[:, 1] + 0.4 * q[:, 2]) + 0.25 * fnoise(p, 7, 2, 4))
        front = step(0.0, -0.1, q[:, 1])
        c = blend(c, white, np.maximum(front * step(0.0, -0.05, q[:, 2]) * step(0.17, 0.12, x), 0.9 * step(0.125, 0.1, see) * front))
        # The black moustache runs from the beak down the cheek.
        tash = np.linalg.norm(np.stack([(x - 0.108 - 0.5 * (-0.06 - q[:, 2])) / 0.06, (q[:, 2] + 0.09) / 0.078], -1), axis=1)
        return blend(c, black, step(1.05, 0.95, tash + 0.08 * fnoise(p, 14, 2, 5)) * step(0.02, -0.02, q[:, 1]))

    hair = lambda p, n, see: 0.55 + 0.5 * step(0.02, 0.14, p[:, 1] - H[1]) - 0.3 * near(p, H + (0, -0.2, -0.02), 0.05, 0.14)  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.3, 0.0))) * (0.9, 0.8, 0.7) + np.array((0, 0, -0.1))  # noqa: E731
    solid = bird_head(f, shapes, eye, (0.078, 0.07, 0.088), mask, hair, flow, turn=(0, 0, 6), lid="#d8b09a", rim="#2a1a1c", lashes=3, tris=900, cell=0.0085)
    beak(f, H + (0, -0.165, -0.04), 0.275, 0.16, 0.13, ("#12131a", "#5a5a68"), hook=0.12, drop=0.06, gape=0.03, tris=(200, 170))
    f.bone("crest", H + (0, 0.02, 0.15), "head")
    crest = []
    for i in range(28):
        row, x = i % 4, (i / 27 - 0.5) * 0.25
        crest.append((H + np.array((x, -0.11 + 0.06 * row, 0.16 - 1.7 * x * x - 0.012 * row)), (x * 3.0, 0.1 + 0.34 * row, 1.0 - 0.1 * row), 0.26 + 0.025 * row - 0.8 * abs(x) + 0.05 * math.sin(i * 2.7)))
    f.add(tufts(crest, ((0, "#c47a5c"), (0.55, "#dc8f80"), (0.78, "#7a3f4c"), (1, "#17121a")), 0.028), "crest", 0.22, (0, 0.2, 1), shade=False)

    # Tail: white at the root, black, a little spread.
    tail = [feather((0.012 * u, 0.27, 0.345 + 0.006 * abs(u)), (0.075 * u, 1.0, -0.42), (0, 0.4, 1), 0.56 - 0.012 * abs(u), 0.085, tint((0, "#e9e4e0"), (0.1, "#e9e4e0"), (0.2, "#1a1d29"), (1, "#0f1118"), edge="#34384a"), rows=4, bend=0.05, point=0.15) for u in (-4, 4, -3, 3, -2, 2, -1, 1, 0)]
    f.add(merge(tail), "tail")
    open_wing(f)
    folded_wing(f, shape)
    bird_legs(f, (0.09, 0.03, 0.25), (0.1, 0.0, 0.0), 0.11, ("#1c181d", "#5f5258"), thick=0.125)

    navy = "#1c2c62"
    neck = melted([shape, solid], 0.04)
    f.add(scarf(neck, lambda x, y: 0.715 + 0.12 * y, 0.034, navy, lift=0.016, count=20, sides=7, flat=1.5, mat="cloth"), "chest")
    f.bone("scarf", (0, -0.26, 0.68), "chest")
    for s in (1, -1):
        f.add(scarf_end([(s * 0.012, -0.255, 0.685), (s * 0.045, -0.3, 0.62), (s * 0.06, -0.295, 0.53)], 0.085, 0.01, navy, fringes=0, mat="cloth", rows=5, normal=(0.3 * s, -1, 0.1)), "scarf")
    f.add(turned_shape([(0.034, -0.01), (0.036, 0.008), (0.028, 0.016), (0.02, 0.012), (0.0, 0.013)], 12, "gold", (BRASS[1], BRASS[3], BRASS[3], BRASS[1], BRASS[2]), 50).moved((0, -0.268, 0.69), (math.radians(80), 0, 0)), "chest")
    return f


def barred(t, u):
    """The famous blue feathers of a jay."""
    c = ramp(t, (0, "#8fd0ff"), (0.3, "#3f9df0"), (0.72, SKY), (1, "#1c62d0"))
    return blend(c, lin("#0d1220"), np.maximum(step(0.7, 0.8, t), 0.9 * step(0.5, 1.0, np.abs(u))))


BARS = np.array([0.0, 0.4, 0.7, 0.8, 1.0])


def open_wing(f):
    """The left wing, spread to the side, and its mirror image."""
    root, bend, hand = f.pairs("wing", (0.13, 0.0, 0.62), "chest"), f.pairs("wrist", (0.46, -0.05, 0.65), "wing_{}"), f.pairs("tip", (0.76, -0.03, 0.65), "wrist_{}")
    share = chain(("wing_{}", root), ("wrist_{}", bend), ("tip_{}", hand), soft=0.09)
    up = (0.0, 0.0, 1.0)
    dark = tint((0, "#dcd8d8"), (0.3, "#b9b6bc"), (0.5, "#3a3d4a"), (1, "#12141c"), edge="#8d8f9c", wide=0.75)
    light = tint((0, "#f2eeea"), (0.55, "#e9e4e0"), (0.72, "#20232e"), (1, "#0f1118"))
    feathers = []
    for i in range(9):
        k = i / 8
        a = math.radians(4 + 66 * k)
        feathers.append(feather(hand + (0.3 * (1 - k) - 0.02, 0.0, -0.004 * i), (math.cos(a), math.sin(a), 0.02), up, 0.47 + 0.1 * math.sin(math.pi * (0.25 + 0.6 * k)), 0.108, dark, rows=5, bend=0.06, point=0.25))
    for i in range(10):
        k = i / 9
        a = math.radians(74 + 24 * k)
        feathers.append(feather(hand + (bend - hand) * k * 1.85 + (0, 0.0, -0.03 - 0.003 * i), (math.cos(a), math.sin(a), -0.02), up, 0.45 - 0.05 * k, 0.125, light, rows=4, bend=0.08, point=0.0))
    f.both(merge(feathers), share, shade=False)
    blue = []
    for count, long, start, lift, wide in ((10, 0.115, 0.17, 0.014, 0.075), (10, 0.11, 0.11, 0.022, 0.072), (9, 0.105, 0.055, 0.03, 0.07), (8, 0.1, 0.0, 0.038, 0.066)):
        for i in range(count):
            k = i / (count - 1)
            a = math.radians(46 + 46 * k)
            blue.append(feather(hand + np.array((0.27 - 0.58 * k, start, lift + 0.004 * i)), (math.cos(a), math.sin(a), 0.0), up, long, wide, barred, bars=BARS, bend=0.08, point=0.1))
    f.both(merge(blue), share, shade=False)
    # The arm in its short feathers and the coverts of the upper arm, flat as a wing is.
    arm = clay_of([
        (limb([(0.05, 0.03, 0.6), root, bend, hand, hand + (0.29, 0.01, 0)], [0.11, 0.1, 0.062, 0.045, 0.014]), 0.02),
        (limb([(0.08, 0.12, 0.6), (0.26, 0.13, 0.64), (0.46, 0.1, 0.645)], [0.1, 0.085, 0.045]), 0.08), (limb([(0.12, 0.23, 0.6), (0.28, 0.23, 0.63)], [0.07, 0.05]), 0.08),
    ], 0.011)  # fmt: skip
    rose, pale = lin(ROSE), lin("#ead3c4")
    skin = arm.body().paint(lambda p, n: blend(blend(rose, lin("#b57a64"), 0.5 * step(0.35, 0.8, p[:, 0])), pale, step(0.0, -0.5, n[:, 2]))).reduce(340, "fur")
    f.both(skin.moved((0, 0, 0.63 * 0.6), scale=(1, 1, 0.4)), share, 0.45, (0.35, 0.9, 0.0), shade=False)


def folded_wing(f, body):
    """The left wing as it lies on her side."""
    f.pairs("fold", (0.17, -0.04, 0.6), "chest")
    black = tint((0, "#2a2d3a"), (0.7, "#171a24"), (1, "#0d0f16"), edge="#6d7080", wide=0.8)
    light = tint((0, "#f2eeea"), (0.5, "#e9e4e0"), (0.66, "#20232e"), (1, "#0f1118"))
    out = np.array((1.0, 0.1, 0.2))
    # What the feathers grow on: a shield with a rosy shoulder.
    shield = clay_of([
        (ball((0.185, 0.0, 0.56), (0.066, 0.135, 0.12), (0.45, 0, 0)), 0.03), (ball((0.196, 0.075, 0.475), (0.052, 0.18, 0.115), (0.42, 0, 0)), 0.06), (ball((0.182, 0.2, 0.41), (0.036, 0.15, 0.06), (0.4, 0, 0)), 0.05),
    ], 0.011)  # fmt: skip
    base = shape_of(shield)
    rosy = lambda p: np.maximum(step(0.525, 0.56, p[:, 2] + 0.62 * (p[:, 1] - 0.02)), step(-0.01, -0.04, p[:, 1]))  # noqa: E731
    f.both(shield.body().paint(lambda p, n: blend(lin("#20242f"), blend(lin(ROSE), lin("#b57a64"), 0.3 + 0.4 * fnoise(p, 6, 2, 1)), rosy(p))).reduce(340, "fur"), "fold_{}", lambda p, n: 0.6 * rosy(p), (0, 0.85, -0.45), shade=False)
    parts = []
    for i in range(6):
        parts.append(feather((0.212 - 0.005 * i, 0.15 + 0.01 * i, 0.385 + 0.018 * i), (-0.1, 1.0, -0.36 - 0.025 * i), out, 0.46 - 0.03 * i, 0.085, black, rows=4, bend=0.04, point=0.4))
    for i in range(5):
        spot = onto(base, [(0.35, 0.085 + 0.006 * i, 0.4 + 0.032 * i)], 0.008 + 0.004 * i)[0]
        parts.append(feather(spot, (-0.1, 1.0, -0.42 - 0.02 * i), out, 0.31 - 0.02 * i, 0.1, light, rows=5, bend=0.05, point=0.1))
    for count, long, y, lift in ((6, 0.085, 0.07, 0.012), (6, 0.085, 0.02, 0.018), (6, 0.08, -0.03, 0.024), (5, 0.075, -0.07, 0.03)):
        for i in range(count):
            spot = onto(base, [(0.35, y + 0.012 * i, 0.38 + 0.033 * i + 0.3 * (0.005 - y))], lift + 0.002 * i)[0]
            parts.append(feather(spot, (0.03, 0.92, -0.5), out, long, 0.056, barred, bars=BARS, bend=0.12, point=0.0))
    f.both(merge(parts), "fold_{}", shade=False)


# ------------------------------------------------------------------------------------- the beaver


def bobr():
    """Bobr Hráz: 1.7 tall, an engineer with a yellow helmet, plans on his back and a folding ruler in his hand."""
    f = Figure("bobr", hair=0.115, density=72, iris="#5a3418", pupil=0.58, wide=0.88)
    brown, light, deep = lin("#8f5c38"), lin("#c1905f"), lin("#4a2c1c")
    f.bone("hips", (0, 0.04, 0.4))
    f.bone("chest", (0, 0.03, 0.78), "hips")
    f.bone("head", (0, 0.0, 1.06), "chest")
    hinge = f.bone("jaw", (0, -0.1, 1.17), "head")
    f.pairs("foot", (0.25, 0.0, 0.12))
    spine = (("hips", (0, 0, 0.4)), ("chest", (0, 0, 0.78)))
    share = standing(*spine, low=0.08, high=0.34)
    sole, toes = feet((0.27, -0.1, 0.0), 0.18, spread=0.6)
    fur = lambda p, n: blend(blend(brown, deep, 0.45 * step(0.0, 0.4, p[:, 1]) + 0.35 * fnoise(p, 4, 2, 3) + 0.8 * step(0.12, 0.05, p[:, 2])), light, 0.8 * near(p, (0, -0.5, 0.55), 0.12, 0.5, (1, 1, 1.3)))  # noqa: E731
    shape, _ = trunk(f, [
        (ball((0, 0.05, 0.46), (0.49, 0.45, 0.39)), 0.1), (ball((0, 0.02, 0.8), (0.42, 0.37, 0.35)), 0.2), (pair(ball((0.29, 0.02, 0.96), 0.17)), 0.12), (cone((0, 0.02, 0.95), (0, -0.01, 1.2), 0.24, 0.22), 0.12),
        (pair(cone((0.24, 0.0, 0.3), (0.26, 0.0, 0.1), 0.21, 0.14)), 0.1), *[(pair(s), k) for s, k in sole],
    ], fur, lambda p, n: 0.95 - 0.7 * step(0.26, 0.08, p[:, 2]), share, tris=900, cell=0.018)  # fmt: skip
    f.both(claws(toes, 0.06, 0.024), "foot_{}")

    # The flat tail lies at his side, so that one sees its scales.
    f.bone("tail", (-0.2, 0.36, 0.27), "hips")
    rows, u = 13, np.linspace(-1, 1, 8)
    t = np.linspace(0, 1, rows)
    half = 0.23 * np.minimum(1, (t + 0.16) / 0.5) ** 0.8 * (1 - t**5) ** 0.5 + 0.004
    line = curve([(-0.1, 0.34, 0.3), (-0.42, 0.5, 0.22), (-0.76, 0.48, 0.22), (-1.04, 0.36, 0.3)], rows)
    up, out = unit((0.0, 0.5, 0.85)), unit((0.0, -0.85, 0.5))
    top = line[:, None] + up * (u[None] * half[:, None])[..., None] + out * (0.05 * (1 - u * u) + 0.012)[None, :, None]
    low = line[:, None] + up * (u[None] * half[:, None])[..., None] - out * 0.02
    scales = np.array([[lin("#5b4034") if (i + j) % 2 else lin("#2a1b16") for j in range(8)] for i in range(rows)])
    paddle = merge(lattice(top, "leather", False, 40, scales).facing(out), lattice(low, "leather", False, 180, scales * 0.7).facing(-out))
    f.add(paddle, "tail")

    H = np.array((0, -0.04, 1.29))
    paint = lambda p, n, see: blend(blend(blend(brown, deep, 0.4 * step(0.05, 0.3, p[:, 1]) + 0.35 * fnoise(p, 5, 2, 8)), light, 0.85 * near(p, H + (0, -0.36, -0.14), 0.1, 0.32)), deep, 0.5 * step(0.135, 0.105, see))  # noqa: E731
    hair = lambda p, n, see: (0.55 + 0.55 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.3, -0.02, -0.16), 0.06, 0.25)) * (1 - 0.78 * near(p, H + (0, -0.38, -0.05), 0.12, 0.32))  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.6, 0.0))) * (0.9, 0.8, 0.7) + np.array((0, 0, -0.25))  # noqa: E731
    mouth = Mouth(H + (0, -0.4, -0.165), 0.185, 0.085, 0.01, 0.26, 0.075, lean=0.04)
    solid = head(f, [
        (ball(H, (0.335, 0.32, 0.31)), 0.05), (pair(ball(H + (0.19, -0.08, -0.12), (0.2, 0.21, 0.17))), 0.1), (ball(H + (0, -0.24, -0.07), (0.2, 0.19, 0.14)), 0.1), (pair(ball(H + (0.085, -0.32, -0.09), (0.12, 0.12, 0.095))), 0.06),
        (ball(H + (0, -0.24, -0.21), (0.17, 0.17, 0.08)), 0.08), (cone((0, 0.02, 1.02), H, 0.23, 0.22), 0.12),
    ], H + (0.135, -0.265, 0.075), (0.092, 0.085, 0.104), mouth, hinge, paint, hair, flow, turn=(0, 0, 8), lid="#9a6844", rim="#2c1810", tris=1750, cell=0.0115, reach=0.38)  # fmt: skip
    f.add(nose(H + (0, -0.47, 0.0), 0.085, ("#1a100d", "#6a4a40"), (1.15, 0.9, 0.85), 170), "head")
    for s in (1, -1):
        f.add(box((0.062, 0.03, 0.115), "tooth", 0.012, H + (s * 0.034, -0.425, -0.205), (0.08, 0, 0)).paint(lambda p, n: blend(lin("#f0dfb4"), lin("#fff8e6"), step(H[2] - 0.16, H[2] - 0.24, p[:, 2]))), "head", shade=False)
    f.pairs("ear", H + (0.285, 0.06, 0.13), "head")
    f.both(round_ear(0.075, deep, lin("#b98468")).moved(H + (0.285, 0.06, 0.13), (0, 0.9, 0.35)), "ear_{}", 0.2, (0.3, 0.3, 0.5))

    # The helmet with its lamp.
    C = H + (0, 0.02, 0.17)
    f.bone("hat", C, "head")
    yellow, gold = "#e08c06", "#f5b020"
    dome = turned_shape([(0.4, -0.02), (0.405, 0.0), (0.345, 0.03), (0.33, 0.06), (0.32, 0.12), (0.27, 0.22), (0.16, 0.285), (0.0, 0.3)], 22, "claw", (yellow, gold, yellow, yellow, yellow, gold, gold, gold), 40)
    dome.v[:, 1] = np.where(dome.v[:, 2] < 0.035, dome.v[:, 1] * (1 + 0.1 * step(-0.2, -0.4, dome.v[:, 1])), dome.v[:, 1])
    hat = [dome.paint(lambda p, n: blend(lin("#c87404"), lin("#f5b020"), 0.45 + 0.5 * n[:, 2]))]
    for x, wide in ((0.0, 0.045), (0.13, 0.026), (-0.13, 0.026)):
        r = math.sqrt(0.33**2 - x * x)
        hat.append(sweep([(x, -math.cos(b) * r, 0.03 + math.sin(b) * (0.275 - abs(x) * 0.35)) for b in np.linspace(0.15, math.pi - 0.1, 11)], wide, 5, "claw", caps=(False, False), squash=0.6).paint("#f7b72c"))
    hat.append(turned_shape([(0.05, -0.04), (0.085, -0.03), (0.09, 0.03), (0.075, 0.045), (0.068, 0.03)], 14, "metal", ("#6d7483", "#b9c2d2", "#dfe6f0", "#dfe6f0", "#8f98a8"), 50).moved((0, -0.355, 0.12), (math.radians(82), 0, 0)))
    hat.append(ball_part((0, -0.385, 0.124), (0.07, 0.03, 0.07), "glow", "#fff0c0", 10, 5))
    f.add(merge(hat).moved(C, (math.radians(-9), 0, 0)), "hat")

    # A belt with pockets, and plans on his back.
    band = lambda x, y: 0.55 + 0.05 * y  # noqa: E731
    f.add(strap(shape, girdle(shape, band, 26, 0.03)[:-1], 0.085, 0.022, LEATHER, 0.03, 26, "leather", closed=True), chain(*spine, soft=0.2))
    f.add(box((0.1, 0.03, 0.09), "gold", 0.012, front_of(shape, 0.0, 0.55) + (0, -0.055, 0)).paint(BRASS[2]), "hips")
    for x, turn in ((0.33, 40), (-0.33, -40)):
        a = math.radians(turn)
        spot = onto(shape, [(x * 1.4, -0.36, 0.55)], 0.06)[0]
        f.add(satchel(0.17, 0.17, 0.085, letters=0).moved(spot, (0, 0, a)), "hips")
    f.add(pencil(0.26).moved(onto(shape, [(-0.16, -0.6, 0.54)], 0.06)[0] + (0, 0, 0.02), (0.1, 0.12, 0)), "hips")
    f.add(satchel(0.42, 0.46, 0.2, letters=0).moved((0, 0.42, 1.0), (0, 0, math.pi)), "chest")
    for x, y, lean in ((-0.13, 0.36, 0.1), (0.0, 0.42, -0.05), (0.13, 0.36, -0.16)):
        f.add(paper_roll(0.055, 0.46).moved((x, y, 1.12), (-0.12, lean, 0)), "chest")
    f.both(strap(shape, [(0.2, -0.33, 0.66), (0.23, -0.34, 0.85), (0.24, -0.16, 1.06), (0.22, 0.1, 1.1), (0.18, 0.34, 0.98)], 0.07, 0.018, LEATHER, 0.03, 12, "leather"), "chest")

    s, e, w = (0.35, -0.02, 0.96), (0.52, -0.05, 0.74), (0.53, -0.22, 0.56)
    grips = arms(f, s, e, w, (0.15, 0.125, 0.088), lambda p, n: blend(brown, blend(brown, deep, 0.8), step(0.7, 0.58, p[:, 2])), 0.75, size=0.105, grips=(True, True), tris=420, comb=(0.15, 0.3, -0.9), claw=(0.045, 0.017))
    f.bone("toy", grips["r"].translation, "hand_r")
    plans = merge([paper_roll(0.06, 0.62).moved((x, y, 0.06), (0.03, lean, 0)) for x, y, lean in ((0.0, 0.0, 0.05), (0.1, 0.05, -0.1), (0.05, -0.09, 0.2))])
    f.add(upright(plans.moved(rotation=(0, -0.45, 0)), grips["r"].translation, (-1.1, 0.2, 0.0)), "toy")
    f.bone("tool", grips["l"].translation, "hand_l")
    f.add(upright(ruler(), grips["l"].translation, (-1.1, -0.2, 0.0)), "tool")
    return f


def ball_part(at, radii, mat, tone, sides=10, rows=6):
    """A plain oval."""
    return orb((0, 0, 0), 1.0, mat, tone, sides, rows).moved(at, scale=tuple(np.broadcast_to(np.asarray(radii, float), (3,))))


def pencil(long, tone="#d8402c"):
    r = 0.016
    return turned_shape([(0.0, long / 2), (r * 0.3, long / 2 - r * 1.2), (r, long / 2 - r * 4), (r, -long / 2), (0.0, -long / 2)], 6, "paint", ("#2a2226", "#e8c89a", "#e8c89a", tone, "#ffb0a8"), 30)


def ruler():
    """A folding ruler, two parts of it side by side. It is held at its lower end."""
    parts = []
    for i, lean in enumerate((-0.09, 0.14)):
        long, at = 0.62, np.array((0.0, 0.026 * i, -0.09))
        way, side = np.array((math.sin(lean), 0, math.cos(lean))), np.array((math.cos(lean), 0, -math.sin(lean)))
        parts.append(box((0.1, 0.022, long), "claw", 0.006, at + way * long / 2, (0, lean, 0)).paint("#e8a80e" if i else "#ffc92e"))
        for k in range(12):
            deep = 0.05 if k % 4 == 0 else 0.028
            parts.append(box((deep, 0.003, 0.009), "claw", 0, at + way * (0.17 + k * 0.036) + side * (0.048 - deep / 2) - (0, 0.012, 0), (0, lean, 0)).paint("#2a1c10"))
        parts.append(turned_shape([(0.022, 0.0), (0.019, 0.016), (0.0, 0.018)], 8, "gold", (BRASS[1], BRASS[3], BRASS[3]), 60).moved(at + way * (long - 0.035) - (0, 0.01, 0), (math.pi / 2, 0, 0)))
    return merge(parts)


# -------------------------------------------------------------------------------------- the otter


def vydra():
    """Vydra: 1.8 tall, in a striped swimming suit, with a net full of letters over her shoulder."""
    f = Figure("vydra", hair=0.07, density=96, sleek=0.35, shine=1.1, iris="#4a2a16", pupil=0.6, wide=0.9)
    brown, cream, deep = lin("#80583f"), lin("#e6cba4"), lin("#4b3124")
    f.bone("hips", (0, 0.03, 0.42))
    f.bone("chest", (0, 0.0, 0.86), "hips")
    f.bone("head", (0, -0.01, 1.24), "chest")
    hinge = f.bone("jaw", (0, -0.1, 1.38), "head")
    f.pairs("foot", (0.19, 0.0, 0.12))
    spine = (("hips", (0, 0, 0.42)), ("chest", (0, 0, 0.86)))
    share = standing(*spine, low=0.08, high=0.3)
    sole, toes = feet((0.2, -0.08, 0.0), 0.155, spread=0.7)
    suit = lambda p: step(0.17, 0.2, p[:, 2]) * step(1.045, 1.02, p[:, 2] + 0.09 * step(0.2, 0.05, np.abs(p[:, 0])))  # noqa: E731
    fur = lambda p, n: blend(blend(brown, deep, 0.4 * step(0.0, 0.3, p[:, 1]) + 0.3 * fnoise(p, 5, 2, 3) + 0.5 * step(0.1, 0.04, p[:, 2])), cream, 0.95 * step(0.24, 0.1, np.abs(p[:, 0])) * step(-0.05, -0.14, p[:, 1]))  # noqa: E731
    dressed = lambda p, n: blend(fur(p, n), lin("#1f4c94"), step(0.17, 0.19, p[:, 2]) * step(0.9, 0.86, p[:, 2]))  # noqa: E731
    shape, _ = trunk(f, [
        (ball((0, 0.04, 0.46), (0.34, 0.32, 0.33)), 0.1), (ball((0, 0.0, 0.8), (0.3, 0.27, 0.34)), 0.15), (ball((0, 0.0, 1.06), (0.27, 0.22, 0.22)), 0.12), (pair(ball((0.2, 0.01, 1.1), 0.13)), 0.1), (cone((0, 0.0, 1.08), (0, -0.02, 1.36), 0.2, 0.19), 0.1),
        (pair(cone((0.17, 0.01, 0.32), (0.19, 0.0, 0.1), 0.16, 0.105)), 0.08), *[(pair(s), k) for s, k in sole],
    ], dressed, bare_under(lambda p, n: 0.8 - 0.5 * step(0.24, 0.08, p[:, 2]), suit), share, tris=760, cell=0.015)  # fmt: skip
    f.both(claws(toes, 0.045, 0.018), "foot_{}")
    f.bone("tail", (0, 0.3, 0.34), "hips")
    f.bone("tail2", (-0.12, 0.72, 0.13), "tail")
    tail = clay_of([(limb([(0, 0.2, 0.42), (-0.03, 0.46, 0.22), (-0.14, 0.74, 0.12), (-0.36, 0.98, 0.1), (-0.62, 1.06, 0.16)], [0.17, 0.15, 0.115, 0.075, 0.028]), 0.02)], 0.016).body().paint(lambda p, n: blend(brown, deep, 0.35 + 0.4 * step(0.4, 1.1, p[:, 1])))
    f.add(tail.reduce(320, "fur"), chain(("hips", (0, 0.2, 0.42)), ("tail", (0, 0.3, 0.34)), ("tail2", (-0.12, 0.72, 0.13)), soft=0.12), 0.8, (-0.4, 0.8, -0.2))

    # The suit: sharp stripes, round straps.
    blue, white = "#1f4c94", "#e3d9c4"
    rows, z = [], 0.36
    for i in range(10):
        tone = blue if i % 2 == 0 else white
        top = z + 0.066
        arch = lambda h: (lambda x, y: h + (0.05 * (1 - step(0.02, 0.2, np.abs(x)))) * step(0.45, 0.33, h) - 0.09 * step(0.92, 1.02, h) * step(0.2, 0.05, np.abs(x)))  # noqa: E731
        rows += [(arch(z), 0.018, tone), (arch(top), 0.018, tone)]
        z = top
    f.add(wrap(shape, rows, 24, "knit"), chain(*spine, soft=0.25))
    shorts = np.array([(0.15, 0.015, 0.42), (0.158, 0.01, 0.345), (0.158, 0.01, 0.345), (0.168, 0.005, 0.275), (0.168, 0.005, 0.275), (0.178, 0.0, 0.205), (0.178, 0.0, 0.19)])
    tones = np.array([lin(c) for c in (blue, blue, white, white, blue, blue, "#16386e")])
    f.both(sweep(shorts, (0.2, 0.2, 0.2, 0.192, 0.192, 0.18, 0.165), 16, "knit", caps=(False, False), color=tones[:, None]), chain(("foot_{}", (0.19, 0, 0.12)), ("hips", (0.17, 0, 0.3)), soft=0.1))
    f.both(strap(shape, [(0.145, -0.22, 0.98), (0.16, -0.15, 1.12), (0.165, 0.0, 1.2), (0.155, 0.14, 1.12), (0.14, 0.2, 0.98)], 0.075, 0.014, (blue, blue, "#4a7cc0"), 0.012, 12, "knit"), "chest")

    H = np.array((0, -0.05, 1.5))
    paint = lambda p, n, see: blend(blend(blend(brown, deep, 0.35 * step(0.0, 0.25, p[:, 1]) + 0.3 * fnoise(p, 5, 2, 8)), cream, np.maximum(step(H[2] - 0.0, H[2] - 0.09, p[:, 2] + 0.35 * np.maximum(p[:, 1] + 0.12, 0)), near(p, H + (0, -0.36, -0.05), 0.1, 0.19))), deep, 0.55 * step(0.125, 0.1, see) * step(H[2] - 0.02, H[2] + 0.06, p[:, 2]))  # noqa: E731
    hair = lambda p, n, see: (0.65 + 0.4 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.26, 0.0, -0.1), 0.06, 0.2)) * (1 - 0.75 * near(p, H + (0, -0.33, -0.05), 0.1, 0.28))  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.55, 0.0))) * (0.95, 0.85, 0.6) + np.array((0, 0, -0.12))  # noqa: E731
    mouth = Mouth(H + (0, -0.34, -0.13), 0.165, 0.075, 0.018, 0.24, 0.06, gap=0.008)
    solid = head(f, [
        (ball(H, (0.29, 0.28, 0.235)), 0.05), (pair(ball(H + (0.17, -0.07, -0.08), (0.16, 0.18, 0.14))), 0.08), (ball(H + (0, -0.2, -0.04), (0.18, 0.17, 0.11)), 0.08), (pair(ball(H + (0.075, -0.285, -0.07), (0.105, 0.1, 0.075))), 0.05),
        (ball(H + (0, -0.2, -0.155), (0.14, 0.15, 0.06)), 0.06), (cone((0, 0.0, 1.22), H, 0.185, 0.18), 0.1),
    ], H + (0.128, -0.215, 0.065), (0.082, 0.076, 0.09), mouth, hinge, paint, hair, flow, turn=(0, 0, 10), lid="#8a5f44", rim="#24140e", lashes=2, tris=1650, cell=0.0105, reach=0.34)  # fmt: skip
    f.add(nose(H + (0, -0.4, -0.005), 0.07, ("#17100f", "#5a4644"), (1.25, 0.85, 0.85), 150), "head")
    whiskers(f, [(H + (0.13, -0.33, z), (1.0, -0.25, h)) for z, h in ((-0.05, 0.22), (-0.075, 0.02), (-0.095, -0.2))], 0.3, 0.0055)
    f.pairs("ear", H + (0.245, 0.02, 0.07), "head")
    f.both(round_ear(0.055, deep, lin("#a87c60")).moved(H + (0.245, 0.02, 0.07), (0, 1.0, 0.3)), "ear_{}", 0.2, (0.3, 0.3, 0.5))

    # A knitted cap.
    knit, rib = "#2f66a8", "#4a86c8"
    f.bone("hat", H + (0, 0.03, 0.14), "head")
    cap = turned_shape([(0.255, -0.035), (0.285, -0.03), (0.292, 0.02), (0.28, 0.055), (0.262, 0.05), (0.27, 0.1), (0.225, 0.19), (0.12, 0.24), (0.0, 0.25)], 22, "knit", (rib, rib, rib, rib, knit, knit, knit, knit, knit), 60)
    f.add(cap.moved(H + (0, 0.035, 0.1), (math.radians(-13), math.radians(4), 0)), "hat")

    s, e, w = (0.25, 0.0, 1.09), (0.42, -0.03, 0.88), (0.44, -0.2, 0.72)
    arms(f, s, e, w, (0.105, 0.088, 0.064), lambda p, n: blend(brown, deep, 0.25 + 0.5 * step(0.8, 0.68, p[:, 2])), 0.8, size=0.085, grips=(True, False), tris=420, comb=(0.15, 0.3, -0.9), claw=(0.034, 0.013))
    # The net hangs on a pole that lies on her shoulders.
    f.bone("toy", (0.0, 0.2, 1.2), "chest")
    a, b = np.array((0.52, -0.42, 0.98)), np.array((-0.6, 0.3, 1.52))
    way = unit(b - a)
    pole = [sweep([a - way * 0.12, a, (a + b) / 2, b], (0.024, 0.026, 0.023, 0.022), 7, "wood").paint(lambda p, n: blend(lin("#7a4a26"), lin("#c08a52"), 0.5 + 0.5 * n[:, 2]))]
    ring_at = b + (-0.2, -0.02, 0.0)
    t = np.arange(15) / 14 * TAU
    pole.append(sweep(np.stack([ring_at[0] + np.cos(t) * 0.21, ring_at[1] + np.sin(t) * 0.2, ring_at[2] + 0.02 * np.cos(t)], -1), 0.016, 5, "wood", caps=(False, False)).paint("#9a6234"))
    sack = [(0.2, 0.0), (0.225, -0.12), (0.2, -0.27), (0.13, -0.38), (0.0, -0.43)]
    rings = np.array([np.stack([ring_at[0] + np.cos(t[:-1]) * r, ring_at[1] + np.sin(t[:-1]) * r, np.full(14, ring_at[2] + h)], -1) for r, h in sack])
    uv = np.stack(np.broadcast_arrays(np.linspace(0, 1.32, 15)[None], np.array([0.0, 0.12, 0.27, 0.4, 0.54])[:, None]), -1)
    pole.append(lattice(rings, "net", True, 180, uv=uv).paint("#c9b48c"))
    for i, (x, y, h, turn, lean) in enumerate(((-0.05, -0.06, -0.12, 0.3, 0.3), (0.07, 0.03, -0.2, -0.5, -0.4), (-0.03, 0.05, -0.27, 1.0, 0.8), (0.02, -0.08, -0.29, -0.2, -0.9))):
        pole.append(letter(0.25, True).moved(ring_at + (x, y, h), (0.2, lean, turn)))
    f.add(merge(pole), "toy", shade=False)
    line = [(-0.26, 0.0, 1.16), (-0.18, -0.19, 1.0), (0.05, -0.3, 0.76), (0.28, -0.22, 0.56), (0.36, 0.02, 0.5), (0.2, 0.3, 0.6), (-0.1, 0.27, 0.86), (-0.27, 0.08, 1.12)]
    f.add(strap(shape, line, 0.05, 0.013, LEATHER, 0.03, 24, "leather"), chain(*spine, soft=0.25))
    return f


# ------------------------------------------------------------------------------- the tree frog lady


def rosnicka():
    """Rosnička, who forecasts the weather: 1.3 tall, in a yellow raincoat, with a barometer."""
    f = Figure("rosnicka", iris="#c98a1c", pupil=0.62, wide=0.94)
    green, lime, deep, pale = lin("#5fae2a"), lin("#a5dc4c"), lin("#2f7a1f"), lin("#eef0b8")
    f.bone("hips", (0, 0.03, 0.42))
    f.bone("chest", (0, 0.0, 0.66), "hips")
    f.bone("head", (0, -0.01, 0.86), "chest")
    hinge = f.bone("jaw", (0, 0.02, 0.98), "head")
    f.pairs("foot", (0.17, 0.0, 0.05))
    spine = (("hips", (0, 0, 0.42)), ("chest", (0, 0, 0.66)))
    skin = lambda p, n: blend(blend(green, lime, 0.4 + 0.45 * n[:, 2] + 0.25 * fnoise(p, 5, 2, 2)), pale, 0.9 * step(-0.02, -0.12, p[:, 1]) * step(0.17, 0.07, np.abs(p[:, 0])))  # noqa: E731
    shape, _ = trunk(f, [(ball((0, 0.03, 0.46), (0.22, 0.2, 0.17)), 0.08), (ball((0, 0.0, 0.66), (0.19, 0.16, 0.17)), 0.1), (cone((0, 0.0, 0.72), (0, -0.01, 0.94), 0.13, 0.13), 0.08)], skin, 0.0, chain(*spine, soft=0.15), tris=260, cell=0.014, mat="skin")
    # Long legs with round toes.
    leg = lambda p, n: blend(green, lime, 0.45 + 0.5 * n[:, 2] + 0.3 * step(0.08, 0.02, p[:, 2]))  # noqa: E731
    shapes, tips = [(limb([(0.12, 0.02, 0.42), (0.2, -0.07, 0.24), (0.17, 0.03, 0.07)], [0.085, 0.066, 0.045]), 0.02), (cone((0.17, 0.03, 0.05), (0.19, -0.1, 0.035), 0.045, 0.034), 0.04)], []
    for a, long in ((-0.55, 0.2), (0.05, 0.26), (0.65, 0.21)):
        tip = np.array((0.185 + math.sin(a) * long, -0.07 - math.cos(a) * long, 0.026))
        shapes += [(cone((0.185, -0.06, 0.034), tip, 0.03, 0.022), 0.02), (ball(tip, (0.043, 0.043, 0.027)), 0.012)]
    stands = chain(("foot_{}", (0.17, 0.03, 0.05)), ("hips", (0.2, -0.05, 0.27)), soft=0.12)
    f.both(clay_of(shapes, 0.01).body().paint(leg).reduce(430, "skin"), stands)

    H = np.array((0, -0.04, 1.07))
    eye = H + (0.155, -0.12, 0.175)
    paint = lambda p, n, see: blend(blend(blend(green, lime, 0.42 + 0.4 * n[:, 2] + 0.25 * fnoise(p, 4, 2, 2)), pale, 0.95 * step(H[2] - 0.075, H[2] - 0.115, p[:, 2])), deep, 0.5 * step(0.15, 0.118, see) * step(H[2] + 0.14, H[2] + 0.2, p[:, 2]))  # noqa: E731
    cheeks = lambda p, n, see: blend(paint(p, n, see), lin("#ff9a7a"), 0.55 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.225, -0.2, -0.03), 0.02, 0.085))  # noqa: E731
    mouth = Mouth(H + (0, -0.26, -0.085), 0.27, 0.115, 0.0, 0.3, 0.075, gap=0.008)
    solid = head(f, [
        (ball(H + (0, 0.02, 0.0), (0.33, 0.28, 0.2)), 0.06), (pair(ball(eye + (0, 0.03, 0.0), 0.125)), 0.05), (ball(H + (0, -0.14, -0.02), (0.26, 0.2, 0.14)), 0.08), (ball(H + (0, -0.08, -0.13), (0.26, 0.24, 0.1)), 0.06), (cone((0, 0.0, 0.88), H, 0.13, 0.15), 0.1),
    ], eye, (0.108, 0.1, 0.112), mouth, hinge, cheeks, None, None, lid="#86c83c", rim="#2f6a1a", lashes=3, brim=0.0, tris=1500, cell=0.011, reach=0.42, lips=0.008, mat="skin", inside="#8a2436")  # fmt: skip
    for s in (1, -1):
        f.add(ball_part(H + (s * 0.035, -0.335, 0.03), (0.008, 0.006, 0.012), "mouth", "#2a4a14", 6, 4), "head", shade=False)

    # The raincoat with its cape, big buttons, and a hat that is longer behind.
    yellow, gold, shade = "#e39a08", "#f6b71e", "#a86a06"
    coat = bell([
        (0.27, 0.35, 0.31, 0.02, 0.05, shade), (0.285, 0.355, 0.315, 0.02, 0.05, gold), (0.3, 0.35, 0.31, 0.02, 0.05, yellow), (0.42, 0.305, 0.27, 0.02, 0.03, yellow), (0.55, 0.245, 0.215, 0.01, 0.01, yellow), (0.68, 0.225, 0.19, 0.0, 0, yellow), (0.78, 0.195, 0.165, 0.0, 0, gold), (0.84, 0.15, 0.14, 0.0, 0, yellow),
    ], 30, "wax", folds=7, start=0.1, turn=TAU - 0.2)  # fmt: skip
    f.add(coat, chain(*spine, soft=0.2))
    f.add(bell([(0.65, 0.29, 0.245, 0.0, 0.04, shade), (0.665, 0.295, 0.25, 0.0, 0.04, gold), (0.74, 0.255, 0.215, 0.0, 0.02, yellow), (0.8, 0.205, 0.175, 0.0, 0, yellow), (0.85, 0.15, 0.14, 0.0, 0, gold)], 26, "wax", folds=6, start=0.22, turn=TAU - 0.44), "chest")
    for z in (0.37, 0.48, 0.59):
        y = -np.interp(z, (0.3, 0.42, 0.55, 0.68), (0.31, 0.27, 0.215, 0.19)) + 0.012
        f.add(turned_shape([(0.026, -0.006), (0.027, 0.008), (0.018, 0.012), (0.0, 0.009)], 9, "claw", ("#6b3a1a", "#a8602c", "#8a4a22", "#8a4a22"), 50).moved((0.03, y, z), (math.radians(82), 0, 0.1)), chain(*spine, soft=0.2))
    f.bone("hat", H + (0, 0.1, 0.16), "head")
    brim = bell([
        (lambda a: -0.045 - 0.05 * np.cos(a) - 0.04 * np.sin(a) ** 2, 0.4, 0.41, 0.03, 0.03, shade), (lambda a: -0.03 - 0.05 * np.cos(a) - 0.04 * np.sin(a) ** 2, 0.41, 0.42, 0.03, 0.03, gold), (0.0, 0.27, 0.26, 0.0, 0, yellow), (0.02, 0.255, 0.245, 0.0, 0, "#8a5a1c"), (0.055, 0.25, 0.24, 0.0, 0, "#8a5a1c"), (0.06, 0.255, 0.245, 0.0, 0, yellow),
        (0.15, 0.225, 0.215, 0.0, 0, gold), (0.22, 0.14, 0.135, 0.0, 0, gold), (0.24, 0.0004, 0.0004, 0.0, 0, gold),
    ], 26, "wax", folds=5)  # fmt: skip
    f.add(brim.moved(H + (0, 0.17, 0.13), (math.radians(-47), 0, 0)), "hat")
    neck = melted([shape, solid], 0.04)
    f.add(scarf(neck, lambda x, y: 0.87 + 0.05 * y, 0.034, "#d8788c", lift=0.02, count=18, sides=7, flat=1.6, mat="cloth"), "chest")
    f.bone("scarf", (0.05, -0.17, 0.85), "chest")
    f.add(scarf_end([(0.05, -0.18, 0.86), (0.075, -0.25, 0.8), (0.085, -0.265, 0.7)], 0.09, 0.011, "#d8788c", fringes=0, mat="cloth", rows=5), "scarf")

    # Arms in wide sleeves, four long fingers with round tips.
    s, e, w = f.pairs("arm", (0.2, -0.01, 0.75), "chest"), f.pairs("fore", (0.31, -0.03, 0.6), "arm_{}"), f.pairs("hand", (0.32, -0.14, 0.48), "fore_{}")
    share = chain(("arm_{}", s), ("fore_{}", e), ("hand_{}", w), soft=0.06)
    way = unit(w - e)
    f.both(sleeve([s + (-0.07, 0, 0.03), s, (s + e) / 2 + (0.01, 0, 0), e, e + (w - e) * 0.45], [0.085, 0.095, 0.092, 0.09, 0.105], yellow, "wax", sides=12, count=8, folds=0.02, hem=gold), share)
    for side, x, grip in (("l", 1, True), ("r", -1, False)):
        shapes, tips = paw(w, way, (-1, 0.1, 0.1), 0.072, 3, 1.25, 0.3, 0.6, 0.24, True, grip)
        shapes += [(ball(at, 0.028), 0.01) for at, _ in tips]
        part = clay_of([(cone(e + way * 0.02, w, 0.04, 0.034), 0.03), *shapes], 0.0075).body().paint(leg).reduce(330, "skin")
        f.add(part.moved(scale=(x, 1, 1)), _sided(share, side))
    grip = held(w, way, (-1, 0.1, 0.1), 0.072)
    f.bone("toy", grip.translation, "hand_l")
    dial_, needle_at = barometer()
    f.add(upright(dial_, grip.translation, (-1.15, -0.25, 0.0)), "toy")
    f.bone("bag", (-0.33, -0.04, 0.5), "hips")
    f.add(satchel(0.23, 0.19, 0.1).moved((-0.37, -0.06, 0.5), (0, -0.08, math.radians(-62))), "bag")
    line = [(-0.35, -0.03, 0.5), (-0.2, -0.24, 0.6), (0.05, -0.22, 0.72), (0.2, -0.06, 0.82)]
    f.add(strap(grown(shape, 0.05), line, 0.04, 0.012, LEATHER, 0.01, 14, "leather"), chain(*spine, soft=0.2))
    return f


def barometer():
    """A brass barometer with a handle; its needle moves. It is held at the origin and looks to the front."""
    C, r = np.array((0, -0.03, 0.2)), 0.122
    parts = [turned_shape([(r, 0.02), (r * 1.08, 0.0), (r * 1.1, -0.03), (r * 0.98, -0.045), (r * 0.92, -0.03), (0.0, -0.03)], 24, "gold", (BRASS[1], BRASS[2], BRASS[3], BRASS[2], BRASS[1], BRASS[1]), 45).moved(C, (-math.pi / 2, 0, 0))]
    a = np.arange(20) / 20 * TAU
    face = np.stack([np.cos(a) * r * 0.9, np.full(20, 0.0), np.sin(a) * r * 0.9], -1) + C + (0, -0.033, 0)
    parts.append(fan(face, "claw", C + (0, -0.033, 0)).facing((0, -1, 0)).paint("#f6edd2"))
    # Sun, cloud and rain, and marks around them.
    for i in range(9):
        b = math.radians(-120 + 30 * i)
        parts.append(box((0.008, 0.003, 0.022), "claw", 0, C + (math.sin(b) * r * 0.78, -0.036, math.cos(b) * r * 0.78), (0, b, 0)).paint("#5a3a1c"))
    parts.append(ball_part(C + (0.055, -0.036, 0.045), (0.024, 0.004, 0.024), "claw", "#f0a020", 8, 4))
    for x, z, s in ((-0.066, 0.03, 0.02), (-0.045, 0.036, 0.022), (-0.054, 0.024, 0.024)):
        parts.append(ball_part(C + (x, -0.036, z), (s, 0.004, s * 0.75), "claw", "#7c93ad", 8, 4))
    parts.append(sweep([C + (0, -0.04, -0.03), C + (0.012, -0.041, 0.03), C + (0.026, -0.04, 0.085)], (0.009, 0.007, 0), 4, "claw").paint("#b3222e"))
    parts.append(ball_part(C + (0, -0.041, 0), 0.013, "gold", BRASS[3], 8, 4))
    parts.append(sweep([(0, 0, 0.09), (0, 0, 0.03), (0, 0, -0.05), (0, 0, -0.07)], (0.022, 0.02, 0.026, 0.03), 8, "gold").paint(BRASS[2]))
    t = np.linspace(0, TAU, 11)
    parts.append(sweep(np.stack([np.cos(t) * 0.035, np.full(11, 0.0), np.sin(t) * 0.035], -1) + C + (0, 0.01, r * 1.08 + 0.028), 0.008, 5, "gold", caps=(False, False)).paint(BRASS[2]))
    return merge(parts), C


# -------------------------------------------------------------------------------------- the snail


def snek():
    """Šnek Expres: 1.1 tall, with a racing number on his shell and goggles. His eyes are where a snail has them."""
    f = Figure("snek", iris="#5a3418", pupil=0.6, wide=0.88)
    sand, light, deep = lin("#a78662"), lin("#cbb089"), lin("#735539")
    f.bone("base", (0, 0, 0))
    f.bone("hips", (0, -0.1, 0.1), "base")
    f.bone("chest", (0, -0.3, 0.28), "hips")
    f.bone("head", (0, -0.4, 0.46), "chest")
    hinge = f.bone("jaw", (0, -0.4, 0.56), "head")
    f.bone("shell", (0, 0.2, 0.2), "base")
    tip = f.pairs("tip", (0.135, -0.5, 0.99), "head")
    share = chain(("base", (0, 0.1, 0.06)), ("hips", (0, -0.14, 0.12)), ("chest", (0, -0.3, 0.3)), soft=0.12)
    skin = lambda p, n: blend(blend(sand, light, 0.75 * step(-0.25, -0.5, p[:, 1] - 0.3 * p[:, 2]) + 0.3 * fnoise(p, 6, 2, 2)), deep, 0.5 * step(0.05, 0.0, p[:, 2]) + 0.35 * step(0.3, 0.8, p[:, 1]))  # noqa: E731
    foot = clay_of([
        (limb([(0, -0.42, 0.075), (0, -0.05, 0.09), (0, 0.4, 0.075), (0, 0.82, 0.03)], [0.13, 0.165, 0.13, 0.03]), 0.03), (limb([(0, -0.12, 0.12), (0, -0.3, 0.26), (0, -0.4, 0.46)], [0.17, 0.155, 0.13]), 0.08),
        (pair(ball((0.09, -0.36, 0.05), (0.12, 0.2, 0.06))), 0.06), (ball((0, 0.2, 0.02), (0.2, 0.5, 0.05)), 0.05),
    ], 0.014).keep(low=0.0, k=0.02)  # fmt: skip
    neck = shape_of(foot)
    f.add(foot.body().paint(skin).reduce(700, "skin"), share)

    H = np.array((0, -0.47, 0.62))
    rosy = lambda p, n, see: blend(skin(p, n), lin("#f08a70"), 0.5 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.15, -0.12, -0.03), 0.02, 0.075))  # noqa: E731
    mouth = Mouth(H + (0, -0.19, -0.045), 0.145, 0.075, 0.0, 0.2, 0.06, gap=0.007)
    solid = head(f, [
        (ball(H, (0.2, 0.2, 0.185)), 0.05), (ball(H + (0, -0.08, -0.07), (0.165, 0.15, 0.12)), 0.06), (pair(ball(H + (0.1, -0.08, -0.02), 0.09)), 0.05), (cone((0, -0.38, 0.42), H, 0.125, 0.14), 0.08),
    ], None, None, mouth, hinge, rosy, None, None, tris=1300, cell=0.0078, reach=0.26, lips=0.008, mat="skin", inside="#7a2030")  # fmt: skip
    for side, s in (("l", 1), ("r", -1)):
        one = clay_of([(limb([(s * 0.07, -0.44, 0.68), (s * 0.1, -0.46, 0.84), (s * 0.133, -0.49, 0.96)], [0.055, 0.036, 0.04]), 0.02), (ball(tip * (s, 1, 1) + (0, 0.03, -0.01), 0.1), 0.03)], 0.009)
        one.cut(ball(tip * (s, 1, 1), 0.111), 0.01)
        f.add(one.body().paint(skin).reduce(230, "skin"), chain(("head", (0, 0, 0.7)), (f"tip_{side}", (0, 0, 0.92)), soft=0.12))
    eyes(f, tip, (0.106, 0.1, 0.112), "#b8976c", "#664a30", mat="skin", parent="tip_{}")

    # A leather cap, and goggles that he will need any moment.
    cap = clay_of([(within(grown(solid, 0.02), lambda p: (p[1] - H[1] + 0.06) * -1 - 0.45 * (p[2] - H[2]), lambda p: H[2] - 0.13 - p[2], lambda p: 0.062 - np.sqrt((np.abs(p[0]) - 0.08) ** 2 + (p[1] + 0.445) ** 2), k=0.012), 0.004)], 0.0095)
    f.add(cap.body(1).paint(lambda p, n: blend(lin("#5a3018"), lin("#9a5c30"), 0.4 + 0.5 * n[:, 2])).reduce(330, "leather"), "head")
    f.bone("goggles", H + (0, -0.06, 0.16), "head")
    for s in (1, -1):
        rim = turned_shape([(0.058, -0.02), (0.07, -0.015), (0.074, 0.012), (0.062, 0.026), (0.054, 0.014)], 14, "gold", ("#4a2c12", "#6b431c", BRASS[1], BRASS[2], "#5a3614"), 60)
        glass = turned_shape([(0.056, 0.01), (0.04, 0.02), (0.0, 0.025)], 14, "claw", ("#120a06", "#2e1a0c", "#8a5a24"), 180)
        f.add(merge(rim, glass).moved(H + (s * 0.075, -0.115, 0.165), (math.radians(42), 0, math.radians(s * 14))), "goggles")
    belt = [H + (x * 0.14, y, 0.15 - 0.03 * k) for k, (x, y) in enumerate(((1, -0.12), (1.35, 0.0), (0.8, 0.13), (0, 0.18), (-0.8, 0.13), (-1.35, 0.0), (-1, -0.12)))]
    f.add(strap(grown(solid, 0.02), belt, 0.04, 0.01, LEATHER, 0.004, 14, "leather"), "goggles")
    snail_shell(f)
    # His own bag for express letters.
    f.bone("bag", (0.3, -0.02, 0.36), "shell")
    f.add(satchel(0.27, 0.22, 0.1).moved((0.3, -0.02, 0.38), (0, 0.05, math.radians(74))), "bag")
    f.add(strap(neck, [(0.1, -0.36, 0.42), (0.0, -0.5, 0.38), (-0.12, -0.34, 0.4), (-0.1, -0.16, 0.36), (0.05, -0.12, 0.38), (0.15, -0.24, 0.38), (0.1, -0.36, 0.42)], 0.04, 0.012, LEATHER, 0.006, 18, "leather"), "chest")
    return f


def snail_shell(f):
    """A spiral that is the same from both sides, with stripes, and a white disc with a number."""
    C, turns, n = np.array((0, 0.2, 0.53)), 2.35, 50
    t = np.linspace(0, 1, n)
    a = math.radians(212) - turns * TAU * t
    big, r = 0.265 * (1 - t) ** 1.15 + 0.012, 0.205 * (1 - t) ** 1.05 + 0.022
    line = np.stack([np.zeros(n), C[1] + np.cos(a) * big * 1.05, C[2] + np.sin(a) * big], -1)
    brown, amber, cream = lin("#4a200c"), lin("#a4541e"), lin("#d2904c")
    sides = 14
    q = np.arange(sides) / sides
    band = 0.5 + 0.5 * np.cos(q * TAU * 3)
    color = np.array([[blend(blend(amber, brown, 0.85 * step(0.45, 0.8, 0.5 + 0.5 * math.sin(k * 1.35))), cream, 0.5 * step(0.75, 0.95, band[i])) * (1 - 0.8 * step(0.5, 0.95, -math.sin(q[i] * TAU))) for i in range(sides)] for k in range(n)])
    # The inner turns stand out to the sides: so the spiral is seen.
    way = unit(np.gradient(line, axis=0))
    out = np.cross(way, (1.0, 0, 0))
    deep = 0.175 + 0.075 * t
    grid = line[:, None] + out[:, None] * (np.sin(q * TAU)[None] * r[:, None])[..., None] + np.array((1.0, 0, 0)) * (np.cos(q * TAU)[None] * deep[:, None])[..., None]
    f.add(lattice(grid, "claw", True, 180, color).outward(C), "shell")
    for s in (1, -1):
        disc = [turned_shape([(0.175, -0.012), (0.18, 0.004), (0.165, 0.012), (0.0, 0.014)], 22, "claw", ("#c9c0b0", "#f6f0e2", "#f6f0e2", "#f6f0e2"), 50), turned_shape([(0.158, 0.0125), (0.15, 0.0155), (0.142, 0.0155), (0.138, 0.013)], 22, "claw", ("#22335e",) * 4, 180)]
        for size, x, y, lean in (((0.12, 0.028, 0.01), 0.0, 0.062, 0.0), ((0.026, 0.155, 0.01), 0.012, -0.012, -0.38)):
            disc.append(box(size, "claw", 0.003, (x, y, 0.016), (0, 0, lean)).paint("#1a2444"))
        # High up at the front, where it does not hide the spiral.
        m = Matrix.Rotation(math.radians(-24 * s), 4, "Y") @ Matrix(((0, 0, s), (s, 0, 0), (0, 1, 0))).to_4x4()
        f.add(merge(disc).moved(scale=(0.74, 0.74, 1)).moved(matrix=Matrix.Translation(Vector((s * 0.172, float(C[1]) - 0.1, float(C[2]) + 0.27))) @ m), "shell")


# ----------------------------------------------------------------------------------- the three mice


def mouse(name, coat, inner, jacket, lower, *, iris="#3a2418", skirt=False, bow=None, glasses=None):
    """A pupil with a school bag, 0.85 tall with the ears."""
    f = Figure(name, hair=0.022, density=230, iris=iris, pupil=0.66, wide=0.98)
    fur, pale = lin(coat[0]), lin(coat[1])
    f.bone("hips", (0, 0.02, 0.17))
    f.bone("chest", (0, 0.0, 0.29), "hips")
    f.bone("head", (0, -0.005, 0.4), "chest")
    hinge = f.bone("jaw", (0, -0.03, 0.47), "head")
    f.pairs("foot", (0.065, -0.01, 0.03))
    spine = (("hips", (0, 0, 0.17)), ("chest", (0, 0, 0.29)))
    body = clay_of([(ball((0, 0.015, 0.2), (0.105, 0.095, 0.1)), 0.05), (ball((0, 0.0, 0.31), (0.085, 0.072, 0.08)), 0.05), (cone((0, 0.0, 0.33), (0, -0.005, 0.45), 0.05, 0.05), 0.04)], 0.009)
    shape = shape_of(body)
    if skirt:
        f.add(bell([(0.1, 0.15, 0.14, 0.01, 0.07, lower[1]), (0.11, 0.152, 0.142, 0.01, 0.07, lower[0]), (0.16, 0.128, 0.118, 0.01, 0.05, lower[0]), (0.225, 0.102, 0.09, 0.008, 0.0, lower[0])], 22, "cloth", folds=11), chain(*spine, soft=0.08))
    else:
        legs = sweep([(0.055, 0.012, 0.19), (0.065, 0.005, 0.12), (0.066, 0.0, 0.075)], (0.062, 0.052, 0.05), 9, "cloth", color=np.array([lin(lower[0]), lin(lower[0]), lin(lower[1])])[:, None], caps=(False, False))
        f.both(legs, chain(("foot_{}", (0.066, 0, 0.05)), ("hips", (0.06, 0.01, 0.14)), soft=0.05))
        f.add(wrap(shape, [(0.13, 0.008, lower[1]), (0.17, 0.012, lower[0]), (0.235, 0.012, lower[0])], 14), "hips")
    f.add(wrap(shape, [(0.195, 0.016, jacket[1]), (0.205, 0.02, jacket[1]), (0.207, 0.02, jacket[0]), (0.3, 0.017, jacket[0]), (0.375, 0.014, jacket[0]), (0.4, 0.008, jacket[1])], 18), chain(*spine, soft=0.08))
    for x in (1, -1):
        f.add(leaflet([(x * 0.004, -0.085, 0.395), (x * 0.062, -0.052, 0.41), (x * 0.05, -0.094, 0.352), (x * 0.012, -0.103, 0.355)], "cloth", "#f2ead6"), "chest")
    for z in (0.245, 0.295):
        f.add(button(grown(shape, 0.018), 0.0, z, 0.011, sides=6), chain(*spine, soft=0.08))
    pink = lambda p, n: blend(lin("#d98a80"), lin("#ffc2b4"), 0.5 + 0.5 * n[:, 2])  # noqa: E731
    sole, _ = feet((0.068, -0.02, 0.0), 0.05, 3)
    f.both(clay_of([(cone((0.066, 0.0, 0.08), (0.067, -0.005, 0.03), 0.024, 0.024), 0.02), *sole], 0.0065).body().paint(pink).reduce(84, "skin"), "foot_{}")
    f.bone("tail", (0, 0.1, 0.14), "hips")
    curl = curve([(0, 0.08, 0.15), (0.02, 0.18, 0.06), (0.1, 0.27, 0.05), (0.17, 0.25, 0.13), (0.15, 0.19, 0.2)], 10)
    f.add(sweep(curl, np.linspace(0.016, 0.004, 10), 5, "skin", caps=(False, True)).paint(pink), "tail")

    H = np.array((0, -0.012, 0.535))
    eye = H + (0.066, -0.098, 0.022)
    paint = lambda p, n, see: blend(blend(fur, pale, np.maximum(near(p, H + (0, -0.14, -0.06), 0.03, 0.12), 0.8 * step(0.085, 0.066, see))), lin("#ff9a8a"), 0.35 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.1, -0.1, -0.04), 0.01, 0.045))  # noqa: E731
    hair = lambda p, n, see: 0.7 * (1 - 0.8 * near(p, H + (0, -0.18, -0.03), 0.03, 0.12))  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.25, 0))) * (0.9, 0.8, 0.8)  # noqa: E731
    mouth = Mouth(H + (0, -0.142, -0.058), 0.06, 0.028, 0.006, 0.09, 0.028, gap=0.0042)
    head(f, [
        (ball(H, (0.142, 0.13, 0.125)), 0.02), (pair(ball(H + (0.07, -0.045, -0.045), (0.075, 0.075, 0.062))), 0.04), (cone(H + (0, -0.09, -0.03), H + (0, -0.175, -0.025), 0.06, 0.028), 0.04), (ball(H + (0, -0.09, -0.078), (0.055, 0.062, 0.032)), 0.03), (cone((0, 0, 0.42), H, 0.06, 0.07), 0.04),
    ], eye, (0.05, 0.046, 0.055), mouth, hinge, paint, hair, flow, turn=(0, 0, 8), lid=coat[2], rim="#4a2c28", lashes=3 if bow else 0, tris=720, cell=0.0062, reach=0.14, lips=0.004, fine=8)  # fmt: skip
    f.add(nose(H + (0, -0.205, -0.022), 0.02, ("#b8485a", "#ff9aa4"), (1.1, 1, 0.95), 60, holes=False), "head")
    whiskers(f, [(H + (0.035, -0.165, -0.035 + 0.008 * k), (1, -0.15, h)) for k, h in enumerate((-0.25, 0.0, 0.25))], 0.12, 0.0022)
    place = H + (0.092, 0.012, 0.085)
    f.pairs("ear", place, "head")
    f.both(round_ear(0.112, fur, lin(inner), 110).moved(place, (-0.12, 0.62, 0.3)), "ear_{}", lambda p, n: 0.4 * step(-0.3, 0.3, n[:, 1]), (0.3, 0.3, 0.5))

    # Arms in sleeves.
    s, e, w = f.pairs("arm", (0.088, -0.005, 0.35), "chest"), f.pairs("fore", (0.13, -0.015, 0.275), "arm_{}"), f.pairs("hand", (0.13, -0.06, 0.215), "fore_{}")
    share = chain(("arm_{}", s), ("fore_{}", e), ("hand_{}", w), soft=0.025)
    f.both(sleeve([s + (-0.03, 0, 0.015), s, e, w], [0.036, 0.041, 0.036, 0.032], jacket[0], sides=8, count=5, hem=jacket[1]), share)
    shapes, _ = paw(w, w - e, (-1, 0.1, 0.1), 0.032, 3, 1.0, 0.4)
    f.both(clay_of(shapes, 0.0042).body().paint(pink).reduce(92, "skin"), "hand_{}")

    # The school bag.
    f.bone("bag", (0, 0.09, 0.3), "chest")
    f.add(satchel(0.17, 0.17, 0.075, letters=0, tris=70).moved((0, 0.115, 0.375), (0, 0, math.pi)), "bag")
    f.both(strap(grown(shape, 0.018), [(0.05, 0.085, 0.35), (0.055, 0.02, 0.405), (0.056, -0.07, 0.37), (0.075, -0.08, 0.29), (0.09, -0.01, 0.235)], 0.022, 0.006, LEATHER, 0.0, 10, "leather"), "chest")
    if bow:
        knot = H + (0.045, -0.02, 0.135)
        silk = lambda p, n: blend(lin("#c83264"), lin(bow), 0.5 + 0.5 * n[:, 2])  # noqa: E731
        for x in (1, -1):
            f.add(clay_of([(ball(knot + (x * 0.04, 0, 0.012), (0.042, 0.018, 0.034), (0, x * -0.35, 0)), 0.01)], 0.006).body().paint(silk).reduce(70, "cloth"), "head")
        f.add(ball_part(knot, 0.017, "cloth", "#e0507e", 8, 5), "head")
    if glasses:
        f.bone("glasses", H + (0, -0.15, 0.02), "head")
        f.add(spectacles(eye + (0.004, -0.056, -0.002), 0.054, glasses, 0.0065, 1.0, 10, bridge=0.008), "glasses", 0.08, shade=False)
        for x in (1, -1):
            f.add(seam([H + (x * 0.123, -0.145, 0.025), H + (x * 0.142, -0.06, 0.04), H + (x * 0.135, 0.02, 0.05)], 0.0045, glasses, "gold", 3), "glasses")
    return f


def leaflet(corners, mat, tone):
    """One small flat piece that is seen from both sides."""
    return Part(np.array(corners, float), [(0, 1, 2), (0, 2, 3)], mat).facing((0, -1, 0.2)).paint(tone)


def mysky_a():
    return mouse("mysky_a", ("#7f828e", "#d9d6d6", "#8f929c"), "#f0a8a0", ("#22376e", "#3a5496"), ("#6a5a48", "#4a3e32"))


def mysky_b():
    return mouse("mysky_b", ("#e6dedb", "#fff8f2", "#e2d4d0"), "#ff9eaa", ("#8a2440", "#b84a62"), ("#7a1e38", "#a83c54"), skirt=True, bow="#ff8ab0")


def mysky_c():
    return mouse("mysky_c", ("#9a6c46", "#e8cda6", "#a87c56"), "#f0a890", ("#2c4a7c", "#4a6ca4"), ("#5a4a3c", "#3e3228"), glasses="#3f8f4a")


# ---------------------------------------------------------------------------------- the woodpecker


def strakapoud():
    """Doktor Strakapoud: 1.55 tall, in a white coat, with a stethoscope and a red cap that nature has given him."""
    f = Figure("strakapoud", hair=0.06, density=100, sleek=0.35, iris="#4a2a1c", pupil=0.6, wide=0.9)
    black, white, red = lin("#191a22"), lin("#ddd6cc"), lin("#c8182a")
    f.bone("hips", (0, 0.03, 0.55))
    f.bone("chest", (0, 0.0, 0.84), "hips")
    f.bone("head", (0, -0.02, 1.08), "chest")
    f.bone("jaw", (0, -0.2, 1.235), "head")
    f.pairs("foot", (0.11, 0.0, 0.3))
    share = chain(("hips", (0, 0, 0.55)), ("chest", (0, 0, 0.84)), soft=0.18)
    shape, _ = trunk(f, [
        (ball((0, 0.03, 0.6), (0.24, 0.235, 0.24)), 0.1), (ball((0, 0.0, 0.84), (0.215, 0.2, 0.22)), 0.1), (cone((0, 0.0, 0.92), (0, -0.03, 1.15), 0.155, 0.145), 0.08), (pair(cone((0.1, 0.0, 0.46), (0.11, 0.0, 0.33), 0.1, 0.06)), 0.06),
    ], lambda p, n: blend(blend(white, black, step(0.0, 0.06, p[:, 1])), red, np.maximum(0.95 * step(0.5, 0.42, p[:, 2]), step(0.98, 0.955, p[:, 2] + 0.5 * np.abs(p[:, 0])) * step(0.115, 0.095, np.abs(p[:, 0])) * step(0.0, -0.04, p[:, 1]))), lambda p, n: 0.55, share, comb=(0, 0.5, -0.8), tris=640, cell=0.013, sharp=True)  # fmt: skip
    bird_legs(f, (0.11, 0.0, 0.36), (0.13, -0.01, 0.0), 0.15, ("#3a3f4c", "#8a909c"), thick=0.12)
    f.bone("tail", (0, 0.24, 0.46), "hips")
    bars = tint((0, "#1a1b24"), (0.6, "#22242e"), (1, "#0f1016"), edge="#4a4e5c", wide=0.8)
    f.add(merge([feather((0.03 * u, 0.2, 0.47), (0.1 * u, 0.85, -0.75), (0, 0.6, 1), 0.5 - 0.03 * abs(u), 0.1, bars, rows=4, bend=-0.05, point=0.8) for u in (-3, 3, -2, 2, -1, 1, 0)]), "tail")
    f.add(merge([feather((0.05 * u, 0.17, 0.42), (0.1 * u, 0.7, -0.8), (0, -0.6, -1), 0.24, 0.1, tint((0, "#8f1020"), (1, "#e83a3c")), rows=4, point=0.2) for u in (-2, 2, -1, 1, 0)]), "tail")

    H = np.array((0, -0.05, 1.27))
    eye = H + (0.105, -0.125, 0.045)

    def mask(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        # White cheeks; black are the brow, the back of the head and a moustache from the beak to the neck; red is the crown.
        brow = step(0.085, 0.105, q[:, 2] - 0.25 * np.maximum(-q[:, 1] - 0.1, 0)) * step(-0.4, -0.3, q[:, 1])
        bridge = step(0.05, 0.03, x) * step(0.01, 0.04, q[:, 2])
        c = blend(white, black, np.maximum(np.maximum(step(0.03, 0.055, q[:, 1] + 0.25 * q[:, 2]), brow), bridge))
        c = blend(c, black, step(0.04, 0.026, np.abs(q[:, 2] + 0.1 + 0.3 * (q[:, 1] + 0.15))) * step(-0.2, -0.15, q[:, 1]) * step(0.03, 0.06, x))
        crown = step(0.13, 0.145, q[:, 2] + 0.35 * np.maximum(q[:, 1], 0)) * step(-0.12, -0.07, q[:, 1])
        back = step(0.09, 0.13, q[:, 1]) * step(-0.1, -0.04, q[:, 2]) * step(0.15, 0.12, x)
        c = blend(c, red, np.maximum(crown, back))
        return blend(c, black, step(0.108, 0.1, see))

    hair = lambda p, n, see: 0.6 + 0.3 * step(0.05, 0.12, p[:, 2] - H[2]) - 0.35 * near(p, H + (0, -0.2, -0.02), 0.05, 0.14)  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.35, -0.05))) * (0.8, 0.9, 0.6)  # noqa: E731
    bird_head(f, [
        (ball(H, (0.2, 0.205, 0.185)), 0.04), (pair(ball(H + (0.09, -0.06, -0.05), (0.115, 0.12, 0.105))), 0.05), (ball(H + (0, -0.14, -0.02), (0.1, 0.1, 0.08)), 0.05), (cone((0, -0.02, 1.05), H, 0.145, 0.15), 0.08),
    ], eye, (0.08, 0.072, 0.09), mask, hair, flow, turn=(0, 0, 6), lid="#c9beb2", rim="#1a1518", tris=900, cell=0.0092)  # fmt: skip
    beak(f, H + (0, -0.185, -0.025), 0.42, 0.12, 0.11, ("#1b1c24", "#555a68"), hook=0.0, drop=0.02, gape=0.02, low=0.92, tris=(190, 160))
    f.bone("crest", H + (0, 0.08, 0.13), "head")
    crest = []
    for i in range(30):
        k, x = i // 6, (i % 6 - 2.5 + 0.5 * (i // 6 % 2)) * 0.036
        crest.append((H + (x, -0.11 + 0.058 * k, 0.15 - 1.6 * x * x - 0.014 * k * k), (x * 2.6, 1.0, 0.62 - 0.2 * k), 0.24 - 0.5 * abs(x) + 0.03 * math.sin(i * 2.3)))
    f.add(tufts(crest, ((0, "#a81222"), (0.6, "#d8202c"), (1, "#ff5a4a")), 0.026, bend=0.1), "crest", 0.3, (0, 0.9, 0.2), shade=False)

    # The white coat: open in front, with lapels and a pocket.
    cloth, shade = "#dedbd6", "#b9b8bd"
    coat = [(0.4, 0.31, 0.29, 0.03, 0.03, shade), (0.412, 0.315, 0.295, 0.03, 0.03, cloth), (0.52, 0.285, 0.27, 0.03, 0.02, cloth), (0.68, 0.262, 0.25, 0.02, 0.0, cloth), (0.86, 0.245, 0.225, 0.0, 0.0, cloth), (0.99, 0.2, 0.185, 0.0, 0.0, cloth), (1.06, 0.16, 0.16, -0.01, 0.0, cloth)]
    f.add(bell(coat, 30, folds=6, start=0.16, turn=TAU - 0.32), share)
    for x in (1, -1):
        edge = np.array([(x * 0.04, -0.265, 0.42), (x * 0.042, -0.25, 0.6), (x * 0.05, -0.238, 0.76)])
        f.add(seam(curve(edge, 5), 0.008, shade, sides=3), share)
        lapel = np.array([
            [(x * 0.045, -0.24, 0.74), (x * 0.06, -0.246, 0.75)], [(x * 0.05, -0.235, 0.86), (x * 0.135, -0.22, 0.87)], [(x * 0.075, -0.195, 0.97), (x * 0.155, -0.16, 0.95)],
            [(x * 0.12, -0.11, 1.05), (x * 0.18, -0.09, 1.0)], [(x * 0.13, 0.03, 1.08), (x * 0.185, 0.04, 1.02)], [(0, 0.14, 1.08), (0, 0.195, 1.02)],
        ])  # fmt: skip
        grid = np.concatenate([lapel[:, :1], lapel[:, :1] * 0.5 + lapel[:, 1:] * 0.5 + (0, -0.012, 0.01), lapel[:, 1:]], 1)
        f.add(lattice(grid, "cloth", False, 180).outward((0, 0.02, 0.8)).paint(lambda p, n: blend(lin(shade), lin("#ece9e4"), 0.6 + 0.4 * n[:, 2])), share)
    f.add(box((0.095, 0.012, 0.085), "cloth", 0.006, (0.14, -0.228, 0.72), (0.05, 0, math.radians(32))).paint(shade), share)
    f.add(pencil(0.11).moved((0.12, -0.245, 0.765), (0.05, 0.1, 0)), share)
    for z in (0.52, 0.62, 0.72):
        f.add(turned_shape([(0.015, 0.0), (0.012, 0.008), (0.0, 0.009)], 7, "claw", ("#7c8290", "#b9bec8", "#b9bec8"), 50).moved((-0.075, -0.262 + 0.05 * (z - 0.5), z), (math.radians(86), 0, 0)), share)

    # Black wings in white sleeves.
    bar = lambda t, u: blend(ramp(t, (0, "#22242e"), (1, "#101118")), lin("#e6e0d6"), step(0.35, 0.8, np.abs(np.sin(t * 11))) * step(0.3, 0.75, np.abs(u)))  # noqa: E731
    s, e, w = wings(f, (0.2, 0.0, 0.93), (0.31, -0.02, 0.76), (0.32, -0.13, 0.62), (0.07, 0.066, 0.055), None, 0.0, bar, long=0.21, wide=0.07, fingers=5, rows=4, hang=0.2, sleeves=True)
    f.both(sleeve([s + (-0.07, 0, 0.03), s, (s + e) / 2 + (0.01, 0, 0), e, w], [0.075, 0.084, 0.08, 0.076, 0.072], cloth, sides=11, count=8, folds=0.02, hem=shade), chain(("arm_{}", s), ("fore_{}", e), ("hand_{}", w), soft=0.05))

    # The stethoscope hangs around his neck.
    tone = "#3a4152"
    f.bone("scarf", (0.0, -0.19, 0.93), "chest")
    f.add(sweep(curve([(-0.13, -0.16, 0.9), (-0.165, -0.02, 1.04), (0, 0.17, 1.08), (0.165, -0.02, 1.04), (0.13, -0.16, 0.9)], 14), 0.012, 6, "rubber", caps=(False, False)).paint(tone), "chest")
    f.add(sweep(curve([(-0.13, -0.16, 0.9), (-0.08, -0.255, 0.8), (0.0, -0.275, 0.76), (0.08, -0.255, 0.8), (0.13, -0.16, 0.9)], 12), 0.012, 6, "rubber", caps=(False, False)).paint(tone), "scarf")
    f.add(sweep(curve([(0.0, -0.275, 0.76), (0.01, -0.285, 0.68), (0.035, -0.29, 0.61)], 6), 0.012, 6, "rubber").paint(tone), "scarf")
    f.add(turned_shape([(0.036, -0.014), (0.045, -0.006), (0.045, 0.006), (0.033, 0.014), (0.0, 0.016)], 14, "metal", ("#8f98a8", "#c9d0dc", "#e8edf4", "#e8edf4", "#aab2c0"), 50).moved((0.04, -0.295, 0.575), (math.radians(84), 0, 0)), "scarf")
    f.bone("bag", (-0.3, 0.0, 0.6), "hips")
    f.add(satchel(0.24, 0.2, 0.1).moved((-0.315, -0.02, 0.62), (0, -0.08, math.radians(-66))), "bag")
    f.add(strap(grown(shape, 0.035), [(-0.27, -0.06, 0.62), (-0.18, -0.22, 0.72), (0.05, -0.23, 0.86), (0.19, -0.05, 0.98)], 0.04, 0.012, LEATHER, 0.012, 14, "leather"), share)
    return f


# ----------------------------------------------------------------------------------- the eagle owl


def vyr():
    """Profesor Výr: 2.1 tall, with a mortarboard, round spectacles and a heavy book."""
    f = Figure("vyr", hair=0.1, density=72, sleek=0.2, iris="#f08a12", pupil=0.5, wide=0.92)
    brown, buff, dark, pale = lin("#8a5c38"), lin("#d3a873"), lin("#3a241a"), lin("#ead2ab")
    f.bone("hips", (0, 0.05, 0.45))
    f.bone("chest", (0, 0.02, 0.9), "hips")
    f.bone("head", (0, 0.0, 1.22), "chest")
    f.bone("jaw", (0, -0.34, 1.43), "head")
    f.pairs("foot", (0.2, 0.0, 0.1))
    spine = (("hips", (0, 0, 0.45)), ("chest", (0, 0, 0.9)))
    share = standing(*spine, low=0.08, high=0.3)

    def back(p, n):
        """Dark strokes along the feathers."""
        c = blend(blend(brown, buff, 0.35 + 0.4 * fnoise(p, 5, 2, 3)), pale, 0.7 * step(0.05, -0.15, p[:, 1]))
        return blend(c, dark, 0.8 * step(0.12, 0.42, fnoise(p * (1, 1, 0.3), 9, 2, 4)))

    shape, body = trunk(f, [
        (ball((0, 0.07, 0.52), (0.49, 0.44, 0.42)), 0.1), (ball((0, 0.02, 0.88), (0.45, 0.4, 0.4)), 0.2), (cone((0, 0.02, 1.05), (0, 0.0, 1.35), 0.34, 0.33), 0.15), (pair(cone((0.2, 0.0, 0.3), (0.21, -0.01, 0.1), 0.19, 0.13)), 0.08),
    ], back, lambda p, n: 0.75 - 0.35 * step(0.1, -0.05, p[:, 1]) * step(0.2, 0.3, p[:, 2]), share, comb=(0, 0.1, -1), tris=620, cell=0.02)  # fmt: skip
    # Pale down with dark drops.
    vest = tint((0, "#c9aa7c"), (0.5, "#dcc49a"), (1, "#e6d3ae"))
    drop = lambda t, u: blend(vest(t, u), dark, 0.92 * step(1.0, 0.55, np.hypot((t - 0.66) / 0.3, u / 0.55)))  # noqa: E731
    part, roots = plumage(body, lambda p: step(0.1, -0.02, p[:, 1]) * step(0.22, 0.28, p[:, 2]) * step(1.16, 1.1, p[:, 2]), 0.1, 0.2, 0.15, drop, seed=3, rows=5, stand=0.06)
    f.add(part, rooted(share, roots), shade=False)
    f.bone("tail", (0, 0.42, 0.35), "hips")
    bars = lambda t, u: blend(blend(brown, buff, 0.35 + 0 * t), dark, 0.85 * step(0.2, 0.7, np.sin(t * 17)))  # noqa: E731
    f.add(merge([feather((0.05 * u, 0.36, 0.4), (0.12 * u, 0.6, -0.95), (0, 0.8, 0.5), 0.42 - 0.02 * abs(u), 0.15, bars, rows=7, point=0.1) for u in (-3, 3, -2, 2, -1, 1, 0)]), "tail")
    sole, toes = feet((0.21, -0.1, 0.0), 0.17, 3, spread=0.8)
    f.both(clay_of([(cone((0.21, 0.0, 0.16), (0.21, -0.04, 0.08), 0.12, 0.1), 0.05), *sole], 0.016).body().paint(lambda p, n: blend(buff, pale, 0.4 + 0.4 * n[:, 2])).reduce(260, "fur"), "foot_{}", 0.4)
    f.both(claws(toes, 0.11, 0.028, "#1c1614"), "foot_{}")

    H = np.array((0, -0.03, 1.5))
    eye = H + (0.165, -0.29, 0.03)

    def mask(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        front = step(-0.06, -0.16, q[:, 1])
        far = np.linalg.norm((np.stack([x, q[:, 2]], -1) - (0.16, 0.0)) / (1.0, 1.15), axis=1)
        c = blend(back(p, n), blend(pale, buff, 0.5 + 0.5 * np.sin(far * 70)), 0.9 * step(0.235, 0.215, far) * front)
        c = blend(c, dark, 0.95 * step(0.2, 0.225, far) * step(0.27, 0.245, far) * front)
        # White brows that run up into the ears, and a white beard.
        brow = step(0.05, 0.02, np.abs(q[:, 2] - 0.115 - 0.55 * x)) * front * step(0.27, 0.2, x)
        chin = near(p, H + (0, -0.33, -0.2), 0.05, 0.13)
        return blend(blend(c, lin("#f4ead6"), np.maximum(brow, chin)), dark, 0.75 * step(0.155, 0.135, see))

    hair = lambda p, n, see: 0.75 - 0.4 * step(0.3, 0.15, see) * step(H[1] - 0.05, H[1] - 0.2, p[:, 1])  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.42, -0.02))) * (1, 0.6, 0.9)  # noqa: E731
    bird_head(f, [
        (ball(H, (0.41, 0.34, 0.33)), 0.05), (pair(ball(H + (0.17, -0.12, -0.01), (0.22, 0.21, 0.22))), 0.1), (ball(H + (0, -0.2, -0.08), (0.15, 0.15, 0.16)), 0.1), (cone((0, 0.0, 1.2), H, 0.32, 0.32), 0.12),
    ], eye, (0.125, 0.11, 0.128), mask, hair, flow, lid="#c08f5c", rim="#1c100c", tris=1250, cell=0.0135)  # fmt: skip
    beak(f, H + (0, -0.335, -0.045), 0.13, 0.12, 0.13, ("#1c1a1e", "#5a5458"), hook=0.55, drop=0.5, gape=0.01, low=0.72, tris=(150, 120))
    f.pairs("ear", H + (0.22, -0.1, 0.24), "head")
    ears = [(H + (0.2 + 0.035 * k, -0.13 + 0.05 * j, 0.235 - 0.01 * k), (0.55 + 0.12 * k, 0.12 * j, 0.85), 0.34 - 0.045 * k - 0.03 * j) for k in range(3) for j in range(2)]
    f.both(tufts(ears, ((0, "#a87a50"), (0.5, "#7a4e30"), (1, "#3a241a")), 0.05, bend=0.1), "ear_{}", 0.4, (0.5, 0.2, 0.9), shade=False)

    f.bone("glasses", H + (0, -0.42, 0.02), "head")
    f.add(spectacles(eye + (0.0, -0.128, 0.0), 0.15, "#a8792a", 0.0095, 1.0, 20, bridge=0.02), "glasses", 0.07, shade=False)
    mortarboard(f, H)

    # Every feather is brown with a dark band and a pale tip: they lie on each other like tiles.
    places = np.array((0.0, 0.45, 0.62, 0.8, 0.88, 1.0))
    tile = tint((0, "#3a2418"), (0.45, "#66452e"), (0.62, "#66452e"), (0.8, "#22140e"), (0.88, "#a07c56"), (1, "#c4a47a"), edge="#7c5a3c", wide=0.7)
    _, _, w = wings(f, (0.4, 0.02, 1.0), (0.56, 0.0, 0.74), (0.56, -0.2, 0.56), (0.17, 0.13, 0.09), back, 0.25, tile, long=0.3, wide=0.12, fingers=5, rows=6, hang=0.3, cell=0.018, upper=False, coat=(0.088, 0.17, 0.125), bars=places)

    f.bone("toy", w * (-1, 1, 1), "hand_r")
    f.add(upright(tome().moved(rotation=(0, 0.12, 0)), w * (-1, 1, 1), (-1.0, 0.35, 0.0)), "toy")
    f.bone("bag", (0.42, -0.3, 0.5), "hips")
    f.add(satchel(0.32, 0.27, 0.13).moved((0.4, -0.37, 0.55), (0, 0.06, math.radians(40))), "bag")
    f.add(strap(grown(shape, 0.03), [(0.36, -0.34, 0.52), (0.15, -0.44, 0.78), (-0.15, -0.36, 1.02), (-0.34, -0.1, 1.16)], 0.06, 0.016, LEATHER, 0.02, 16, "leather"), chain(*spine, soft=0.25))
    return f


def mortarboard(f, H):
    """The hat of a professor, with a tassel that swings."""
    navy = "#20222e"
    f.bone("hat", H + (0, 0.02, 0.27), "head")
    f.add(merge(
        turned_shape([(0.27, -0.09), (0.285, -0.08), (0.28, 0.06), (0.2, 0.09)], 20, "felt", (navy, "#34384a", navy, navy), 60),
        box((0.66, 0.66, 0.03), "felt", 0.01, (0, 0, 0.1), (0, 0, math.radians(45))).paint(lambda p, n: blend(lin("#1c1e29"), lin("#3a3e52"), 0.4 + 0.5 * n[:, 2])),
        ball_part((0, 0, 0.12), (0.03, 0.03, 0.016), "gold", BRASS[2], 8, 4),
    ).moved(H + (0, 0.03, 0.29), (math.radians(-6), math.radians(5), 0)), "hat")  # fmt: skip
    corner = H + (0.31, -0.32, 0.375)
    f.bone("tassel", corner, "hat")
    f.add(seam([H + (0, 0.03, 0.41), H + (0.16, -0.14, 0.405), corner], 0.01, "#d89a1c", "knit", 4), "hat")
    fringe = turned_shape([(0.0, 0.03), (0.028, 0.015), (0.024, -0.01), (0.036, -0.03), (0.042, -0.14), (0.0, -0.14)], 9, "knit", ("#f0b838", "#f0b838", "#b87a10", "#e0a020", "#f6c650", "#b87a10"), 60)
    f.add(merge(seam([corner, corner - (0, 0.0, 0.09)], 0.01, "#d89a1c", "knit", 4), fringe.moved(corner - (0, 0, 0.1))), "tassel")


def tome():
    """The great book of everything. It leans on him; its back is on the left of the picture."""
    w, h, d = 0.44, 0.58, 0.15
    leather = lambda p, n: blend(lin("#5a2c18"), lin("#a05c30"), 0.4 + 0.35 * n[:, 2] + 0.4 * fnoise(p, 6, 2, 4))  # noqa: E731
    parts = [box((w * 0.97, d * 0.8, h * 0.95), "cloth", 0.004, (0.01, 0, 0)).paint(lambda p, n: blend(lin("#c9b488"), lin("#f0e2bd"), 0.5 + 0.5 * np.sin(p[:, 1] * 260)))]
    for y in (-1, 1):
        parts.append(box((w, 0.022, h), "leather", 0.008, (0, y * d * 0.45, 0)).paint(leather))
        for x in (1, -1):
            for z in (1, -1):
                parts.append(box((0.085, 0.03, 0.085), "gold", 0.008, (x * (w / 2 - 0.035), y * d * 0.45, z * (h / 2 - 0.035))).paint(BRASS[2]))
    a = np.linspace(math.pi / 2, math.pi * 1.5, 7)
    spine = np.array([np.stack([-w / 2 + 0.012 + np.cos(a) * 0.035, np.sin(a) * d * 0.5, np.full(7, z)], -1) for z in (-h / 2, h / 2)])
    parts.append(lattice(spine, "leather", False, 180).facing((-1, 0, 0)).paint(leather))
    for z in (-0.18, -0.06, 0.06, 0.18):
        parts.append(sweep(np.stack([-w / 2 + 0.008 + np.cos(a) * 0.04, np.sin(a) * d * 0.52, np.full(7, z)], -1), 0.01, 4, "gold", caps=(False, False)).paint(BRASS[1]))
    star = [(math.sin(k * math.pi / 5) * (0.075 if k % 2 == 0 else 0.032), math.cos(k * math.pi / 5) * (0.075 if k % 2 == 0 else 0.032)) for k in range(10)]
    parts.append(slab(star[::-1], 0.01, "gold").moved((0, -d * 0.45 - 0.009, 0.05)).paint(BRASS[2]))
    return merge(parts).moved((-0.02, -0.03, 0.12))


MAKERS = (razitko, krikla, jezek, snek, mysky_a, mysky_b, mysky_c, bobr, rosnicka, vydra, strakapoud, vyr)

if __name__ == "__main__":
    run("folkwoods", MAKERS)

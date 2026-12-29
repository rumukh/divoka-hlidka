"""The folk of the mountains -> public/models/folkpeaks.glb: four on four legs, two who stand up, and the gamekeeper.

See folk_kit.py for how they are made and how to build only some of them, and folk_people.py for the gamekeeper. Those on four
legs carry their letter in the mouth. The front legs hang on the bones `foot_l` and `foot_r`, the others on `hind_l` and
`hind_r`; the neck has a bone of its own.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from folk_people import *  # noqa: E402,F403
from folk_kit import math, np  # noqa: E402

# ------------------------------------------------------------------------------- on four legs


def beast(f, shapes, paint, hair, spine, legs, *, front=0.1, comb=(0, 0.75, -0.5), tris=1500, cell=0.02, k=0.1, focus=0.5):
    """A body on four legs. `legs`: for the front leg and the hind leg the place of its joint, and the heights between which it
    belongs to body and foot. `front`: between front and back. Returns its shape and who moves what."""
    for name, (top, _, _) in zip(("foot", "hind"), legs):
        f.pairs(name, top)
    back = chain(*spine, soft=0.22)

    def share(p, n):
        names, w = back(p, n)
        fore, left = step(front + 0.12, front - 0.12, p[:, 1]), step(-0.05, 0.05, p[:, 0])
        stands = fore * step(legs[0][1], legs[0][2], p[:, 2]) + (1 - fore) * step(legs[1][1], legs[1][2], p[:, 2])
        four = np.stack([left * fore, (1 - left) * fore, left * (1 - fore), (1 - left) * (1 - fore)], -1) * stands[:, None]
        return [*names, "foot_l", "foot_r", "hind_l", "hind_r"], np.concatenate([w * (1 - stands)[:, None], four], 1)

    clay = clay_of(shapes, cell, k)
    body = clay.body().paint(paint)
    f.add(body.reduce(tris, "fur", focus * borders(body)), share, hair, comb)
    return shape_of(clay), share


def tall_ear(long, wide, back, inside, *, tip=None, tris=150, deep=0.3):
    """A long ear that stands on the origin and looks to -Y. `tip`: colour of its upper end."""
    w, t = wide / 2, wide * deep
    clay = clay_of([(ball((0, 0, 0.52 * long), (w, t, 0.52 * long)), 0.02), (cone((0, 0, -0.03 * long), (0, 0, 0.25 * long), 0.5 * w, 0.8 * w), 0.3 * w)], wide * 0.055)
    hollow = ball((0, -1.05 * t, 0.53 * long), (0.76 * w, 1.05 * t, 0.42 * long))
    clay.cut(hollow, 0.08 * w)
    fur_, skin_, end = lin(back), lin(inside), lin(tip or back)
    paint = lambda p, n: blend(blend(fur_, skin_, step(0.06 * w, -0.03 * w, hollow.at(p))), end, step(0.76 * long, 0.86 * long, p[:, 2] + 0.12 * np.abs(p[:, 0])))  # noqa: E731
    return clay.body(1).paint(paint).reduce(tris, "fur")


def bristly(p, n):
    """Hair on the back of an ear only."""
    return 0.12 + 0.35 * step(-0.2, 0.4, n[:, 1])


def hoof(s, tone="#2c2320"):
    """Two toes that stand on the origin and look to -Y."""
    clay = clay_of([(pair(ball((0.4 * s, -0.12 * s, 0.32 * s), (0.42 * s, 0.86 * s, 0.6 * s))), 0.06 * s), (ball((0, 0.1 * s, 0.8 * s), (0.62 * s, 0.6 * s, 0.35 * s)), 0.1 * s)], s * 0.09).keep(low=0.0, k=0.01)
    return clay.body(1).paint(lambda p, n: blend(lin(tone), lin("#6a5850"), 0.25 + 0.45 * n[:, 2])).reduce(90, "claw")


def saddle(shape, y, z, reach, lift, tone, *, border=None, rows=8, columns=15):
    """A cloth over the back from y[0] to y[1]; `reach` in degrees to both sides, seen from the height z inside of the body."""
    a = np.radians(np.linspace(-reach, reach, columns))
    ys = np.linspace(*y, rows)
    if border:
        ys = np.array([ys[0], ys[0] + border[0], ys[0] + border[0], *ys[2:-2], ys[-1] - border[0], ys[-1] - border[0], ys[-1]])
    grid = []
    for v in ys:
        far = np.linspace(2.0, 0.0, 300)
        ray = np.stack([np.sin(a)[:, None] * far, np.full((columns, 300), v), z + np.cos(a)[:, None] * far], -1)
        d = shape.at(ray.reshape(-1, 3)).reshape(columns, 300)
        hit = np.argmax(d < lift, axis=1)
        grid.append(ray[np.arange(columns), hit])
    c = np.tile(lin(tone), (len(ys), columns, 1))
    if border:
        c[[0, 1, -2, -1]] = lin(border[1])
    return lattice(np.array(grid), "felt", False, 180, c).outward((0, np.mean(y), z)), np.array(grid)


# ------------------------------------------------------------------------------------- the chamois


def kamzik():
    """Kamzík: 2.6 tall with his horns, a mountaineer with a felt hat and a red rope."""
    f = Figure("kamzik", hair=0.075, density=80, sleek=0.25, iris="#7a4218", pupil=0.58, wide=0.94)
    brown, dark, cream, tan = lin("#875b3e"), lin("#4e3224"), lin("#dcc39c"), lin("#b98d62")
    f.bone("hips", (0, 0.45, 1.24))
    f.bone("chest", (0, -0.2, 1.28), "hips")
    f.bone("neck", (0, -0.38, 1.42), "chest")
    f.bone("head", (0, -0.54, 1.84), "neck")
    hinge = f.bone("jaw", (0, -0.72, 1.84), "head")

    def coat(p, n):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        c = blend(brown, dark, 0.55 * step(1.34, 1.5, z) * step(-0.3, -0.1, y) + 0.35 * fnoise(p, 4, 2, 3) + 0.4 * step(0.8, 0.6, z) * step(0.42, 0.55, z))
        throat = step(0.13, 0.08, x + 0.03 * fnoise(p, 8, 2, 1)) * step(-0.42, -0.5, y - 0.25 * np.maximum(z - 1.35, 0)) * step(0.95, 1.05, z)
        c = blend(c, tan, step(0.5, 0.3, z))
        return blend(c, cream, np.maximum(throat, 0.8 * step(0.1, 0.03, x) * step(1.02, 0.96, z) * step(0.8, 0.9, z)))

    spine = (("hips", (0, 0.45, 1.24)), ("chest", (0, -0.2, 1.28)), ("neck", (0, -0.4, 1.46)), ("head", (0, -0.56, 1.86)))
    shape, _ = beast(f, [
        (limb([(0, 0.58, 1.22), (0, 0.12, 1.15), (0, -0.32, 1.2)], [0.25, 0.265, 0.27]), 0.05), (limb([(0, -0.28, 1.28), (0, -0.44, 1.52), (0, -0.55, 1.84)], [0.23, 0.165, 0.14]), 0.1),
        (pair(limb([(0.14, -0.33, 1.1), (0.145, -0.35, 0.66), (0.15, -0.34, 0.38), (0.15, -0.37, 0.12)], [0.14, 0.08, 0.06, 0.07])), 0.06),
        (pair(limb([(0.14, 0.52, 1.14), (0.17, 0.44, 0.8), (0.17, 0.62, 0.48), (0.17, 0.56, 0.12)], [0.2, 0.125, 0.062, 0.07])), 0.06),
    ], coat, lambda p, n: 0.85 - 0.45 * step(0.8, 0.3, p[:, 2]), spine, (((0.14, -0.34, 1.05), 1.0, 0.8), ((0.16, 0.5, 1.05), 1.0, 0.78)), tris=1500, cell=0.017)  # fmt: skip
    f.both(hoof(0.105).moved((0.15, -0.38, 0)), "foot_{}")
    f.both(hoof(0.105).moved((0.17, 0.54, 0)), "hind_{}")
    f.bone("tail", (0, 0.8, 1.32), "hips")
    f.add(clay_of([(limb([(0, 0.74, 1.3), (0, 0.9, 1.42), (0, 0.96, 1.6)], [0.07, 0.1, 0.05]), 0.02)], 0.016).body().paint(tones_of("#3a261c", "#7a5238", 0.6, 1.0, 1)).reduce(120, "fur"), "tail", 1.0, (0, 0.3, 0.8))

    H = np.array((0, -0.66, 1.98))

    def face(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        c = blend(cream, tan, 0.3 * fnoise(p, 6, 2, 2) + 0.35 * step(0.0, 0.12, q[:, 1]))
        # A dark band from the ear over the eye to the corner of the mouth, and a brown forehead.
        way = np.interp(q[:, 1], (-0.42, -0.14, 0.1), (0.075, 0.15, 0.19))
        band = step(0.055, 0.03, np.abs(x - way) + 0.3 * np.abs(q[:, 2] - np.interp(q[:, 1], (-0.42, -0.14, 0.1), (-0.12, 0.02, 0.1))))
        c = blend(c, dark, np.maximum(0.85 * band, step(0.128, 0.105, see)))
        c = blend(c, brown, step(0.09, 0.14, q[:, 2]) * step(-0.24, -0.16, q[:, 1]))
        return blend(c, brown, step(0.1, 0.18, q[:, 1]) * step(0.05, 0.12, x + q[:, 1] * 0.2))

    mouth = Mouth(H + (0, -0.42, -0.2), 0.115, 0.055, 0.0, 0.2, 0.045, gap=0.006, lean=-0.05)
    head(f, [
        (ball(H, (0.195, 0.22, 0.2)), 0.05), (pair(ball(H + (0.1, -0.08, -0.07), (0.115, 0.14, 0.12))), 0.06), (cone(H + (0, -0.1, -0.04), H + (0, -0.42, -0.14), 0.155, 0.1), 0.08), (ball(H + (0, -0.43, -0.15), (0.11, 0.095, 0.085)), 0.05),
        (ball(H + (0, -0.34, -0.24), (0.085, 0.14, 0.05)), 0.05), (cone((0, -0.5, 1.7), H + (0, 0.02, -0.05), 0.15, 0.15), 0.08),
    ], H + (0.137, -0.135, 0.04), (0.092, 0.084, 0.104), mouth, hinge, face, lambda p, n, see: 0.55 * (1 - 0.7 * near(p, H + (0, -0.45, -0.1), 0.1, 0.3)), lambda p, n: unit(p - (H + (0, -0.7, -0.05))) * (0.8, 0.9, 0.6), turn=(0, 0, 10), lid="#a8845c", rim="#1f1410", lashes=3, tris=1650, cell=0.0095, reach=0.3, lips=0.007)  # fmt: skip
    f.add(nose(H + (0, -0.515, -0.115), 0.058, ("#15100f", "#54464a"), (1.1, 0.9, 0.85), 140), "head")
    f.pairs("ear", H + (0.16, 0.06, 0.12), "head")
    f.both(tall_ear(0.46, 0.2, "#7a5238", "#e2b99a", tip="#4e3224").moved(H + (0.16, 0.06, 0.12), (-0.1, 0.62, 0.35)), "ear_{}", bristly, (0.2, 0.3, 0.8))

    # Horns with rings.
    line = curve([H + (0.07, 0.07, 0.17), H + (0.085, 0.08, 0.36), H + (0.12, 0.13, 0.53), H + (0.19, 0.24, 0.6), H + (0.24, 0.34, 0.54)], 15)
    r = np.interp(np.linspace(0, 1, 15), (0, 0.6, 1), (0.05, 0.036, 0.006)) * (1 + 0.1 * np.array([(-1) ** i for i in range(15)]))
    f.both(sweep(line, r, 7, "claw", caps=(False, False)).paint(lambda p, n: blend(lin("#231a18"), lin("#75615a"), 0.3 + 0.35 * n[:, 2] + 0.3 * np.sin(p[:, 2] * 90))), "head")
    felt_hat(f, H + (0, -0.02, 0.16), 0.86, ("#3a4a26", "#66783e", "#5a3a22"))
    f.add(edelweiss(0.085).moved(matrix=facing((-0.5, -0.8, 0.25), H + (-0.14, -0.17, 0.235))), "hat")
    f.add(feather(H + (-0.17, -0.06, 0.2), (-0.35, 0.25, 1.0), (0.2, -1, 0.1), 0.3, 0.085, tint((0, "#e0d2b0"), (0.5, "#a87848"), (1, "#4a2c1c"), edge="#6a4428"), rows=5, point=0.7), "hat")

    # The rope: a coil around the neck that hangs down in front of the chest.
    red, spot = lin("#a8262a"), lin("#e8c8b0")
    a = np.linspace(0, TAU, 21)
    for k in range(5):
        d = 1 + 0.05 * k
        loop = np.stack([np.sin(a) * 0.29 * d, -0.36 + 0.29 * np.cos(a) * d + 0.02 * (k % 2), 1.3 + 0.3 * np.cos(a) * d - 0.05 * k + 0.012 * np.sin(a * 3 + k)], -1)
        inside = shape.at(loop) < 0.03
        loop[inside] = onto(shape, loop[inside], 0.03 + 0.012 * (k % 3))
        loop[-1] = loop[0]
        f.add(sweep(loop, 0.024, 5, "knit", caps=(False, False)).paint(lambda p, n: blend(red * (0.75 + 0.35 * n[:, 2:3]), spot, 0.75 * step(0.86, 0.95, np.sin(np.arctan2(p[:, 0], p[:, 2] - 1.25) * 17)))), "chest")
    spot_ = np.array((0.2, -0.56, 1.13))
    f.bone("bag", spot_ + (0, 0, 0.08), "chest")
    f.add(carabiner().moved(spot_, (0, 0, 0.35)), "bag")
    return f


def carabiner():
    """A steel ring of a climber, 0.24 tall."""
    ring = curve([(-0.04, 0, 0.09), (0.0, 0, 0.12), (0.045, 0, 0.09), (0.05, 0, -0.06), (0.01, 0, -0.115), (-0.045, 0, -0.08), (-0.045, 0, 0.0), (-0.04, 0, 0.09)], 15)
    return merge(sweep(ring, 0.013, 5, "metal", caps=(False, False)).paint("#aeb8c6"), sweep([(-0.045, 0, -0.045), (-0.045, 0, 0.05)], 0.02, 7, "metal").paint("#7f8b9c"))


def felt_hat(f, at, size, tones, *, tilt=(-8, 5), bone="hat"):
    """A hat of the mountains: a soft crown with a dent, a brim that is turned down in front, and a cord around it."""
    dark, light, cord = tones
    f.bone(bone, at, "head")
    s = size
    edge = lambda lift: (lambda a: s * (lift - 0.03 * np.cos(a) + 0.035 * np.cos(2 * a)))  # noqa: E731
    hat = bell([
        (edge(-0.012), 0.35 * s, 0.37 * s, 0, 0, dark), (edge(0.0), 0.355 * s, 0.375 * s, 0, 0, light), (0.008 * s, 0.235 * s, 0.25 * s, 0, 0, dark), (0.015 * s, 0.232 * s, 0.247 * s, 0, 0, cord), (0.055 * s, 0.226 * s, 0.24 * s, 0, 0, cord), (0.058 * s, 0.22 * s, 0.235 * s, 0, 0, light),
        (0.18 * s, 0.195 * s, 0.215 * s, 0, 0, light), (0.225 * s, 0.15 * s, 0.18 * s, 0, 0, light), (0.2 * s, 0.05 * s, 0.1 * s, 0, 0, dark), (0.195 * s, 0.0004, 0.0004, 0, 0, dark),
    ], 22, "felt")  # fmt: skip
    f.add(hat.moved(at, (math.radians(tilt[0]), math.radians(tilt[1]), 0)), bone)


# ----------------------------------------------------------------------------------- the St Bernard


def bernardyn():
    """Bernardýn: 2.4 tall, from the mountain rescue, with a red blanket and his little barrel."""
    f = Figure("bernardyn", hair=0.17, density=52, iris="#6a3a1a", pupil=0.58, wide=0.88)
    rust, dark, white, soot = lin("#97552c"), lin("#5e3018"), lin("#ddd2c0"), lin("#33211b")
    f.bone("hips", (0, 0.62, 1.12))
    f.bone("chest", (0, -0.28, 1.16), "hips")
    f.bone("neck", (0, -0.5, 1.35), "chest")
    f.bone("head", (0, -0.62, 1.6), "neck")
    hinge = f.bone("jaw", (0, -0.95, 1.68), "head")

    def coat(p, n):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        wave_ = 0.12 * fnoise(p, 2.2, 2, 5)
        c = blend(rust, dark, 0.5 * step(1.3, 1.55, z) + 0.5 * fnoise(p, 3, 2, 3))
        pale = np.maximum(step(0.75, 0.6, z + wave_), step(-0.42, -0.56, y + 0.35 * x + wave_))
        return blend(blend(c, white, pale), white * 0.82, 0.4 * pale * step(0.1, 0.5, fnoise(p, 5, 2, 9)))

    spine = (("hips", (0, 0.62, 1.12)), ("chest", (0, -0.28, 1.16)), ("neck", (0, -0.52, 1.42)))
    blanket = lambda p: step(0.93, 1.03, p[:, 2]) * step(-0.08, -0.02, p[:, 1]) * step(0.92, 0.86, p[:, 1])  # noqa: E731
    front, front_toes = feet((0.27, -0.52, 0.0), 0.2)
    hind, hind_toes = feet((0.28, 0.7, 0.0), 0.19)
    shape, _ = beast(f, [
        (limb([(0, 0.72, 1.1), (0, 0.2, 1.06), (0, -0.36, 1.12)], [0.42, 0.42, 0.46]), 0.05), (ball((0, -0.52, 1.1), (0.4, 0.33, 0.4)), 0.12), (cone((0, -0.45, 1.25), (0, -0.7, 1.7), 0.42, 0.36), 0.15),
        (pair(limb([(0.24, -0.45, 1.0), (0.26, -0.46, 0.5), (0.27, -0.48, 0.15)], [0.25, 0.175, 0.165])), 0.08), (pair(limb([(0.25, 0.7, 1.02), (0.29, 0.58, 0.66), (0.28, 0.8, 0.4), (0.28, 0.74, 0.14)], [0.33, 0.21, 0.15, 0.16])), 0.08),
        *[(pair(s), k) for s, k in (*front, *hind)],
    ], coat, bare_under(lambda p, n: 0.95 - 0.7 * step(0.5, 0.15, p[:, 2]), blanket), spine, (((0.25, -0.46, 0.95), 0.85, 0.6), ((0.27, 0.66, 0.95), 0.85, 0.6)), tris=1650, cell=0.024)  # fmt: skip
    f.both(claws(front_toes, 0.06, 0.024), "foot_{}")
    f.both(claws(hind_toes, 0.06, 0.024), "hind_{}")
    f.bone("tail", (0, 1.06, 1.25), "hips")
    f.bone("tail2", (0, 1.38, 1.6), "tail")
    brush = clay_of([(limb([(0, 0.96, 1.16), (0, 1.26, 1.36), (0, 1.38, 1.7), (0, 1.22, 2.0)], [0.14, 0.18, 0.2, 0.09]), 0.03)], 0.026).body()
    brush.paint(lambda p, n: blend(blend(rust, dark, 0.4 * fnoise(p, 4, 2, 2)), white, step(1.5, 1.75, p[:, 2] + 0.1 * fnoise(p, 4, 2, 7))))
    f.add(brush.reduce(330, "fur"), chain(("hips", (0, 0.95, 1.15)), ("tail", (0, 1.1, 1.26)), ("tail2", (0, 1.38, 1.6)), soft=0.12), 1.0, lambda p, n: np.stack([0.4 * n[:, 0], 0.4 * n[:, 1] + 0.2, 0 * p[:, 0] + 0.35], -1))

    H = np.array((0, -0.84, 1.87))

    def face(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        c = blend(blend(rust, dark, 0.4 * fnoise(p, 4, 2, 4)), white, step(0.105 + 0.05 * fnoise(p, 5, 2, 1), 0.06, x) * step(0.45, 0.3, q[:, 1]))
        c = blend(c, white, np.maximum(near(p, H + (0, -0.46, -0.16), 0.22, 0.3), step(-0.2, -0.32, q[:, 2])))
        shadow = step(0.19, 0.13, see) * step(-0.12, 0.0, q[:, 2]) * step(0.05, 0.08, x)
        return blend(c, soot, 0.9 * shadow)

    hair = lambda p, n, see: (0.35 + 0.65 * near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.36, 0.05, -0.15), 0.1, 0.35)) * (1 - 0.75 * near(p, H + (0, -0.5, -0.12), 0.18, 0.42))  # noqa: E731
    flow = lambda p, n: unit(p - (H + (0, -0.8, 0.0))) * (0.9, 0.8, 0.6) + np.array((0, 0, -0.35))  # noqa: E731
    mouth = Mouth(H + (0, -0.52, -0.23), 0.215, 0.075, 0.02, 0.32, 0.085, gap=0.008)
    solid = head(f, [
        (ball(H, (0.355, 0.35, 0.33)), 0.05), (pair(ball(H + (0.2, -0.1, -0.12), (0.2, 0.24, 0.2))), 0.12), (ball(H + (0, -0.36, -0.08), (0.2, 0.26, 0.16)), 0.1), (pair(ball(H + (0.11, -0.44, -0.16), (0.13, 0.17, 0.12))), 0.06),
        (ball(H + (0, -0.38, -0.29), (0.15, 0.2, 0.07)), 0.07), (cone((0, -0.55, 1.45), H, 0.4, 0.34), 0.12),
    ], H + (0.165, -0.29, 0.075), (0.088, 0.08, 0.098), mouth, hinge, face, hair, flow, turn=(0, 0, -6), lid="#5e3a26", rim="#1c1210", tris=1850, cell=0.013, reach=0.5, lips=0.012)  # fmt: skip
    f.add(nose(H + (0, -0.625, -0.02), 0.108, ("#120e10", "#54464c"), (1.1, 0.9, 0.9), 190), "head")
    # Ears that hang down, and a tongue that never finds room inside.
    ear = clay_of([(limb([(0, 0, 0.02), (0.1, -0.02, -0.03), (0.17, -0.05, -0.24), (0.15, -0.09, -0.46)], [0.08, 0.1, 0.13, 0.07]), 0.02)], 0.016).body().paint(lambda p, n: blend(rust, soot, 0.35 + 0.6 * step(-0.1, -0.42, p[:, 2])))
    f.pairs("ear", H + (0.29, 0.02, 0.2), "head")
    f.both(ear.reduce(170, "fur").moved(H + (0.29, 0.02, 0.2)), "ear_{}", 0.75, (0.3, 0.0, -0.9))
    pink = lambda p, n: blend(lin("#b0455a"), lin("#f08c98"), 0.55 + 0.45 * n[:, 2])  # noqa: E731
    f.bone("tongue", H + (0.1, -0.5, -0.27), "jaw")
    f.add(sweep(curve([H + (0.08, -0.3, -0.255), H + (0.1, -0.48, -0.262), H + (0.112, -0.58, -0.3), H + (0.116, -0.6, -0.4)], 10), np.array((0.8, 0.95, 1.0, 1.0, 1.02, 1.05, 1.08, 1.05, 0.9, 0.5)) * 0.062, 10, "skin", squash=0.3, up=(0, -0.7, 0.7)).paint(pink), "tongue")

    # The blanket with its cross, and the collar with the barrel.
    red, snow = "#a8222a", "#e6ddd0"
    cloth, grid = saddle(shape, (-0.02, 0.86), 1.05, 98, 0.075, red, border=(0.07, snow), rows=9)
    over = chain(("hips", (0, 0.62, 1.12)), ("chest", (0, -0.28, 1.16)), soft=0.4)
    f.add(cloth, over)
    for side in (0, -1):
        edge = curve(grid[:, side], 15)
        f.add(merge([sweep([p, p + (0, 0, -0.1)], (0.02, 0.012), 3, "felt", caps=(False, False)).paint(red if i % 2 else "#c8403c") for i, p in enumerate(edge)]), over)
    for s in (1, -1):
        tone = ("#c9bfb0", snow, snow)
        f.add(strap(shape, [(s * 0.7, y, 1.27) for y in (0.24, 0.33, 0.42, 0.51, 0.6)], 0.12, 0.008, tone, 0.082, 7, "felt"), over)
        f.add(strap(shape, [(s * x, 0.42, z) for x, z in ((0.42, 1.48), (0.55, 1.38), (0.65, 1.27), (0.7, 1.16), (0.72, 1.06))], 0.12, 0.008, tone, 0.084, 7, "felt"), over)
    neck = melted([shape, solid], 0.06)
    f.add(strap(neck, girdle(neck, lambda x, y: 1.5 + 0.55 * (y + 0.6), 26, 0.05, (0.0, -0.62))[:-1], 0.1, 0.028, ("#4a1218", "#8a2028", "#b04038"), 0.05, 26, "leather", closed=True), "neck")
    f.bone("bag", (0, -1.0, 1.33), "neck")
    f.add(keg().moved((0, -1.1, 1.17)), "bag")
    return f


def keg():
    """The little barrel of the rescue dogs; it lies across, its middle is the origin."""
    wood, light = "#7a4a28", "#a8703c"
    cask = turned_shape([(0.0, -0.215), (0.128, -0.215), (0.13, -0.235), (0.145, -0.235), (0.168, -0.12), (0.176, 0.0), (0.168, 0.12), (0.145, 0.235), (0.13, 0.235), (0.128, 0.215), (0.0, 0.215)], 16, "wood", ("#4a2a16", "#4a2a16", wood, wood, light, light, light, wood, wood, "#4a2a16", "#4a2a16"), 50)
    parts = [cask]
    for z in (-0.19, -0.1, 0.1, 0.19):
        r = float(np.interp(abs(z), (0, 0.12, 0.235), (0.18, 0.172, 0.149)))
        parts.append(turned_shape([(r, z - 0.018), (r + 0.007, z - 0.012), (r + 0.007, z + 0.012), (r, z + 0.018)], 16, "gold", (BRASS[1], BRASS[2], BRASS[2], BRASS[1]), 60))
    parts = [merge(parts).moved((0, 0, 0), (0, math.pi / 2, 0))]
    disc = turned_shape([(0.085, 0.0), (0.082, 0.012), (0.0, 0.014)], 14, "claw", ("#d8d0c2", "#f0e8da", "#f0e8da"), 60).moved((0, -0.176, 0), (math.pi / 2, 0, 0))
    parts += [disc, box((0.11, 0.012, 0.036), "claw", 0, (0, -0.192, 0)).paint("#b8202a"), box((0.036, 0.013, 0.11), "claw", 0, (0, -0.192, 0)).paint("#b8202a")]
    for x in (0.13, -0.13):
        parts.append(sweep(curve([(x, -0.03, 0.17), (x * 0.9, 0.0, 0.24), (x * 0.8, 0.06, 0.3)], 5), 0.017, 5, "leather", caps=(False, False)).paint("#6a2a22"))
    return merge(parts)


# ---------------------------------------------------------------------------------------- the lynx


def rys():
    """Rys: 2.0 tall with the tufts on his ears, spotted all over, in a warm scarf with fringes."""
    f = Figure("rys", hair=0.09, density=72, iris="#d88a1c", pupil=0.44, wide=0.98)
    sand, warm, white, black = lin("#b9834f"), lin("#96592e"), lin("#ddd0bb"), lin("#2a1b17")
    f.bone("hips", (0, 0.6, 1.0))
    f.bone("chest", (0, -0.2, 1.02), "hips")
    f.bone("neck", (0, -0.36, 1.14), "chest")
    f.bone("head", (0, -0.46, 1.3), "neck")
    hinge = f.bone("jaw", (0, -0.62, 1.4), "head")

    def spots(p, gap, size, seed):
        """Dark dots at places that keep a distance from each other."""
        at = p[scattered(p, np.ones(len(p)), gap, seed)]
        near_ = np.full(len(p), 9.0)
        for c in at:
            near_ = np.minimum(near_, np.linalg.norm((p - c) * (1, 0.8, 0.9), axis=1))
        return step(size, 0.55 * size, near_)

    def coat(p, n):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        c = blend(sand, warm, 0.7 * step(1.0, 1.25, z) + 0.3 * fnoise(p, 4, 2, 3))
        pale = np.maximum(step(0.86, 0.74, z) * step(0.13, 0.05, x), step(-0.44, -0.54, y + 0.4 * x)) + 0.5 * step(0.3, 0.1, z)
        c = blend(c, white, pale)
        return blend(c, black, 0.92 * spots(p, 0.115, 0.047, 4) * step(-0.4, -0.3, y + 0.4 * x))

    spine = (("hips", (0, 0.6, 1.0)), ("chest", (0, -0.2, 1.02)), ("neck", (0, -0.38, 1.18)))
    front, front_toes = feet((0.17, -0.42, 0.0), 0.15)
    hind, hind_toes = feet((0.19, 0.64, 0.0), 0.145)
    shape, _ = beast(f, [
        (limb([(0, 0.66, 1.0), (0, 0.2, 0.93), (0, -0.28, 0.98)], [0.265, 0.265, 0.285]), 0.05), (cone((0, -0.3, 1.05), (0, -0.52, 1.36), 0.24, 0.2), 0.1),
        (pair(limb([(0.15, -0.32, 0.9), (0.165, -0.34, 0.46), (0.17, -0.38, 0.12)], [0.16, 0.115, 0.11])), 0.06), (pair(limb([(0.15, 0.62, 0.94), (0.19, 0.5, 0.6), (0.19, 0.74, 0.37), (0.19, 0.68, 0.12)], [0.225, 0.145, 0.1, 0.105])), 0.06),
        *[(pair(s), k) for s, k in (*front, *hind)],
    ], coat, lambda p, n: 0.75 - 0.4 * step(0.4, 0.1, p[:, 2]), spine, (((0.16, -0.33, 0.85), 0.78, 0.58), ((0.17, 0.58, 0.85), 0.78, 0.58)), tris=2600, cell=0.0165, focus=0.8)  # fmt: skip
    f.both(claws(front_toes, 0.035, 0.014), "foot_{}")
    f.both(claws(hind_toes, 0.035, 0.014), "hind_{}")
    f.bone("tail", (0, 0.88, 1.12), "hips")
    stub = clay_of([(limb([(0, 0.82, 1.08), (0, 1.02, 1.22), (0, 1.08, 1.44)], [0.08, 0.1, 0.075]), 0.02)], 0.016).body().paint(lambda p, n: blend(warm, black, step(1.28, 1.34, p[:, 2] + 0.03 * fnoise(p, 9, 2, 1))))
    f.add(stub.reduce(170, "fur"), "tail", 0.8, (0, 0.3, 0.75))

    H = np.array((0, -0.62, 1.52))

    def face(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        c = blend(sand, warm, 0.7 * step(0.05, 0.2, q[:, 2]) + 0.3 * fnoise(p, 5, 2, 8))
        c = blend(c, white, np.maximum(step(-0.045, -0.085, q[:, 2] + 0.06 * step(0.12, 0.2, x)), near(p, H + (0, -0.32, -0.08), 0.1, 0.15)))
        c = blend(c, white, 0.9 * step(0.14, 0.115, see) * step(0.12, 0.05, q[:, 2]))
        c = blend(c, black, step(0.1, 0.088, see))
        # Stripes on the forehead and on the cheeks.
        lines = step(0.55, 0.85, np.sin(x * 62)) * step(0.1, 0.13, q[:, 2]) * step(0.0, -0.05, q[:, 1]) * step(0.15, 0.12, x)
        cheek = step(0.5, 0.85, np.sin((q[:, 2] - 0.5 * x) * 46 + 1)) * step(0.17, 0.21, x) * step(0.12, 0.04, q[:, 2]) * step(-0.24, -0.16, q[:, 2])
        return blend(c, black, 0.85 * np.maximum(lines, cheek))

    ruff = lambda p: near(np.abs(p) * (1, 0, 0) + p * (0, 1, 1), H + (0.27, 0.04, -0.17), 0.05, 0.2)  # noqa: E731
    mouth = Mouth(H + (0, -0.3, -0.125), 0.13, 0.055, 0.018, 0.2, 0.05, gap=0.006)
    solid = head(f, [
        (ball(H, (0.27, 0.25, 0.235)), 0.05), (pair(ball(H + (0.15, -0.06, -0.08), (0.15, 0.17, 0.13))), 0.08), (pair(ball(H + (0.21, 0.04, -0.14), (0.11, 0.12, 0.14))), 0.08), (ball(H + (0, -0.2, -0.06), (0.14, 0.15, 0.1)), 0.07), (pair(ball(H + (0.06, -0.285, -0.08), (0.085, 0.075, 0.062))), 0.04),
        (ball(H + (0, -0.21, -0.155), (0.1, 0.12, 0.05)), 0.05), (cone((0, -0.42, 1.2), H, 0.2, 0.19), 0.1),
    ], H + (0.12, -0.2, 0.05), (0.082, 0.075, 0.086), mouth, hinge, face, lambda p, n, see: (0.5 + 1.1 * ruff(p)) * (1 - 0.7 * near(p, H + (0, -0.34, -0.06), 0.08, 0.22)), lambda p, n: unit(p - (H + (0, -0.5, 0.0))) * (0.9, 0.7, 0.6) + np.array((0, 0, -0.2)), turn=(0, 0, 12), lid="#b98a58", rim="#1f1310", tris=2000, cell=0.0105, reach=0.32, lips=0.008)  # fmt: skip
    f.add(nose(H + (0, -0.36, -0.03), 0.046, ("#8a4a44", "#d8948a"), (1.15, 0.9, 0.85), 110, holes=False), "head")
    whiskers(f, [(H + (0.1, -0.31, z), (1.0, -0.2, h)) for z, h in ((-0.055, 0.2), (-0.078, 0.02), (-0.1, -0.18))], 0.3, 0.005)
    f.pairs("ear", H + (0.155, 0.03, 0.17), "head")
    ear = clay_of([(cone((0, 0, 0), (0, 0, 0.23), 0.105, 0.022), 0.02)], 0.009)
    hollow = cone((0, -0.075, 0.0), (0, -0.04, 0.2), 0.08, 0.012)
    ear.cut(hollow, 0.012)
    pointed = ear.body(1).paint(lambda p, n: blend(blend(warm, lin("#e8cdb4"), step(0.006, -0.004, hollow.at(p))), black, step(0.15, 0.19, p[:, 2]))).reduce(130, "fur")
    f.both(pointed.moved(H + (0.155, 0.03, 0.17), (-0.05, 0.32, 0.2)), "ear_{}", bristly, (0.2, 0.2, 0.9))
    root = H + (0.225, 0.035, 0.375)
    f.both(tufts([(root + (0.006 * k, 0, 0), (0.25 + 0.14 * k, 0.1 * k, 1.0), 0.17 - 0.03 * abs(k)) for k in (-1, 0, 1)], ((0, "#241814"), (1, "#0f0a0a")), 0.018, bend=0.12), "ear_{}", 0.35, (0.2, 0.1, 1), shade=False)

    # The scarf.
    tones = np.array([lin(c) for c in ("#a8302a", "#c8702a", "#a8302a", "#6a2a4c", "#a8302a", "#d89c38")])
    along = lambda t, count: tones[np.floor(np.asarray(t) * count + 1e-6).astype(int) % len(tones)]  # noqa: E731
    neck = melted([shape, solid], 0.06)
    f.add(scarf(neck, lambda x, y: 1.17 + 0.35 * (y + 0.42), 0.085, "#ffffff", lift=0.03, count=31, sides=8, flat=1.4, stripes=lambda t: along(t, 30), centre=(0.0, -0.42)), "neck")
    f.bone("scarf", (0.14, -0.7, 1.1), "neck")
    f.add(scarf_end([(0.12, -0.68, 1.12), (0.17, -0.79, 0.98), (0.2, -0.8, 0.78), (0.2, -0.78, 0.56)], 0.21, 0.024, "#ffffff", stripes=lambda t: along(t, 9), long=0.14, fringes=7, rows=10), "scarf")
    return f


# ----------------------------------------------------------------------------------------- the cow


def stracena():
    """Stračena: 4.0 long and 3.2 tall, black and white, with flowers behind her ear and a brass bell."""
    f = Figure("stracena", hair=0.05, density=64, sleek=0.4, iris="#6a3a1c", pupil=0.6, wide=0.94)
    white, black, pink = lin("#ddd6cc"), lin("#232128"), lin("#d88a86")
    f.bone("hips", (0, 1.05, 1.72))
    f.bone("chest", (0, -0.5, 1.75), "hips")
    f.bone("neck", (0, -0.85, 1.95), "chest")
    f.bone("head", (0, -1.2, 2.3), "neck")
    hinge = f.bone("jaw", (0, -1.55, 2.3), "head")

    patches = (
        ((0.5, -0.42, 1.95), 0.33), ((0.62, 0.3, 1.62), 0.3), ((0.3, 0.55, 2.2), 0.34), ((0.55, 1.15, 1.85), 0.37), ((0.42, 1.2, 1.1), 0.2), ((0.4, -0.7, 1.32), 0.17), ((0.3, -0.98, 2.35), 0.26),
        ((-0.5, -0.5, 1.7), 0.37), ((-0.6, 0.35, 1.95), 0.35), ((-0.5, 1.0, 1.55), 0.33), ((-0.25, 1.5, 2.0), 0.25), ((-0.33, -0.95, 2.25), 0.22), ((-0.42, 1.2, 0.95), 0.15),
    )  # fmt: skip

    def coat(p, n):
        rough = 0.13 * fnoise(p, 2.6, 3, 6)
        patch_ = np.max([step(r + 0.02, r - 0.02, np.linalg.norm((p - c) * (0.8, 1, 1), axis=1) + rough) for c, r in patches], 0)
        return blend(blend(white, white * 0.85, 0.5 * fnoise(p, 3, 2, 3)), black, patch_)

    spine = (("hips", (0, 1.05, 1.72)), ("chest", (0, -0.5, 1.75)), ("neck", (0, -0.9, 2.02)), ("head", (0, -1.22, 2.32)))
    shape, _ = beast(f, [
        (limb([(0, 1.22, 1.72), (0, 0.45, 1.58), (0, -0.55, 1.66)], [0.52, 0.62, 0.57]), 0.05), (limb([(0, -0.6, 1.76), (0, -0.98, 2.06), (0, -1.28, 2.42)], [0.45, 0.33, 0.28]), 0.15),
        (pair(limb([(0.3, -0.58, 1.4), (0.31, -0.6, 0.78), (0.32, -0.62, 0.2)], [0.27, 0.16, 0.145])), 0.1), (pair(limb([(0.3, 1.18, 1.5), (0.35, 1.02, 0.98), (0.34, 1.26, 0.6), (0.34, 1.2, 0.2)], [0.38, 0.22, 0.14, 0.145])), 0.1),
    ], coat, lambda p, n: 0.7, spine, (((0.31, -0.6, 1.25), 1.15, 0.85), ((0.33, 1.1, 1.25), 1.15, 0.85)), tris=2300, cell=0.031, front=0.2, focus=0.75)  # fmt: skip
    f.both(hoof(0.2, "#2a2422").moved((0.32, -0.64, 0)), "foot_{}")
    f.both(hoof(0.2, "#2a2422").moved((0.34, 1.18, 0)), "hind_{}")
    rosy = lambda p, n: blend(lin("#b8686a"), lin("#eaaea6"), 0.5 + 0.4 * n[:, 2])  # noqa: E731
    f.add(clay_of([(ball((0, 0.78, 0.98), (0.3, 0.33, 0.24)), 0.05), (pair(cone((0.13, 0.66, 0.84), (0.14, 0.64, 0.66), 0.055, 0.035)), 0.04), (pair(cone((0.12, 0.9, 0.84), (0.13, 0.9, 0.66), 0.055, 0.035)), 0.04)], 0.022).body().paint(rosy).reduce(230, "skin"), "hips")
    f.bone("tail", (0, 1.68, 1.95), "hips")
    f.bone("tail2", (0, 1.9, 1.35), "tail")
    cord = sweep(curve([(0, 1.62, 1.98), (0, 1.84, 1.8), (0, 1.9, 1.35), (0, 1.88, 0.98)], 8), (0.06, 0.05, 0.042, 0.038, 0.034, 0.03, 0.028, 0.026), 6, "fur", caps=(False, False)).paint(plain("#d6cfc6"))
    f.add(cord, chain(("tail", (0, 1.68, 1.95)), ("tail2", (0, 1.9, 1.35)), soft=0.15), 0.3)
    f.add(clay_of([(limb([(0, 1.88, 1.02), (0, 1.9, 0.82), (0, 1.88, 0.6)], [0.06, 0.11, 0.03]), 0.02)], 0.016).body().paint(plain("#2b2830")).reduce(110, "fur"), "tail2", 1.0, (0, 0, -1))

    H = np.array((0, -1.42, 2.5))

    def face(p, n, see):
        q = p - H
        x = np.abs(q[:, 0])
        blaze = step(0.115 + 0.04 * fnoise(p, 3, 2, 2), 0.075, x)
        c = blend(black, white, np.maximum(blaze, step(-0.36, -0.44, q[:, 1] + 0.12 * fnoise(p, 3, 2, 5))))
        muzzle = step(-0.47, -0.53, q[:, 1] + 0.2 * (q[:, 2] + 0.3))
        return blend(blend(c, pink, muzzle), lin("#f0b4aa"), 0.6 * muzzle * step(0.1, 0.7, n[:, 2]))

    mouth = Mouth(H + (0, -0.6, -0.375), 0.255, 0.12, 0.0, 0.34, 0.075, gap=0.009)
    solid = head(f, [
        (ball(H, (0.32, 0.34, 0.32)), 0.05), (cone(H + (0, -0.15, -0.02), H + (0, -0.55, -0.24), 0.275, 0.215), 0.12), (ball(H + (0, -0.62, -0.28), (0.29, 0.21, 0.2)), 0.08), (ball(H + (0, -0.52, -0.43), (0.22, 0.22, 0.09)), 0.08),
        (pair(ball(H + (0.16, -0.14, -0.14), (0.175, 0.21, 0.19))), 0.1), (cone((0, -1.05, 2.12), H + (0, 0.05, -0.05), 0.3, 0.28), 0.12),
    ], H + (0.215, -0.225, 0.07), (0.128, 0.116, 0.146), mouth, hinge, face, lambda p, n, see: 0.6 * step(-0.44, -0.36, p[:, 1] - H[1]), lambda p, n: unit(p - (H + (0, -0.9, -0.1))) * (0.7, 0.9, 0.6), turn=(0, 0, 10), lid="#3a3440", rim="#141016", lashes=3, tris=1750, cell=0.0145, reach=0.5, lips=0.01)  # fmt: skip
    for s in (1, -1):
        f.add(orb((0, 0, 0), 1.0, "mouth", "#7a3038", 8, 5).moved(H + (s * 0.115, -0.81, -0.2), (0.35, s * 0.5, 0), (0.035, 0.022, 0.05)), "head", shade=False)
    f.pairs("ear", H + (0.27, 0.06, 0.14), "head")
    f.both(tall_ear(0.4, 0.25, "#29262e", "#d8938c", tris=140).moved(H + (0.27, 0.06, 0.14), (-0.15, 1.42, 0.25)), "ear_{}", bristly, (0.6, 0.2, 0.1))
    horn = sweep(curve([H + (0.14, 0.04, 0.24), H + (0.27, 0.04, 0.35), H + (0.31, 0.02, 0.5), H + (0.25, 0.0, 0.66)], 9), (0.075, 0.075, 0.07, 0.063, 0.055, 0.045, 0.034, 0.02, 0.003), 9, "claw", caps=(False, False))
    f.both(horn.paint(lambda p, n: blend(blend(lin("#8a6a48"), lin("#d8bd8c"), 0.5 + 0.4 * n[:, 2]), lin("#5e4430"), step(H[2] + 0.5, H[2] + 0.64, p[:, 2]))), "head")
    tuft = clay_of([(ball(H + (0, 0.0, 0.31), (0.14, 0.15, 0.07)), 0.02), (ball(H + (0, -0.14, 0.27), (0.1, 0.09, 0.05)), 0.04)], 0.016).body().paint(plain("#e2dbd0"))
    f.add(tuft.reduce(120, "fur"), "head", 1.0, lambda p, n: np.stack([p[:, 0] * 4, 0 * p[:, 0] - 0.35, 0 * p[:, 0] + 0.45], -1))

    # Flowers behind her right ear.
    spot = H + (-0.25, -0.12, 0.23)
    bunch = [edelweiss(0.23).moved(matrix=facing((-0.45, -0.85, 0.2), spot + (-0.04, -0.12, -0.05)))]
    for at, tone, size in (((0.02, -0.08, 0.16), "#c86a9a", 0.115), ((-0.16, -0.05, 0.13), "#d8a02c", 0.105), ((0.12, -0.14, 0.03), "#d8a02c", 0.075), ((-0.22, -0.08, -0.12), "#c86a9a", 0.09)):
        bunch.append(aster(size, tone, "#f4e2a0", 6).moved(matrix=facing((-0.4 + at[0], -0.85, 0.35 + at[2]), spot + at)))
    for way in ((-0.9, -0.3, 0.3), (-0.3, -0.4, -0.9), (0.3, -0.4, 0.9)):
        bunch.append(sprig(spot + (0, -0.05, 0), way, 0.34))
    f.add(merge(bunch), "head")

    neck = melted([shape, solid], 0.08)
    ring = girdle(neck, lambda x, y: 2.02 + 0.75 * (y + 1.0), 26, 0.02, (0.0, -1.02))
    f.add(strap(neck, ring[:-1], 0.12, 0.03, LEATHER, 0.02, 26, "leather", closed=True), "neck")
    low = ring[int(np.argmin(ring[:, 1]))]
    f.bone("bag", low + (0, -0.05, -0.03), "neck")
    f.add(cow_bell().moved(low + (0, -0.08, -0.06)), "bag")
    return f


def cow_bell():
    """It hangs from the origin."""
    dark, mid, light = "#8a5a1c", "#c8912e", "#ecc060"
    bell_ = turned_shape([(0.0, -0.07), (0.07, -0.07), (0.115, -0.1), (0.13, -0.18), (0.145, -0.28), (0.185, -0.36), (0.19, -0.385), (0.165, -0.38), (0.12, -0.26), (0.0, -0.2)], 16, "gold", (mid, light, light, mid, mid, light, light, dark, "#4a2c10", "#2a180a"), 60)
    loop = np.linspace(0, math.pi, 8)
    return merge(bell_.moved(scale=(1, 0.8, 1)), sweep(np.stack([np.cos(loop) * 0.055, 0 * loop, np.sin(loop) * 0.07 - 0.075], -1), 0.017, 5, "gold", caps=(False, False)).paint(mid), orb((0, 0, -0.38), 0.045, "metal", "#6a6460", 7, 5))


# ---------------------------------------------------------------------------------------- the hare


def zajic():
    """Zajíc bělák: 1.7 tall with his ears, white as snow, on ice skates."""
    f = Figure("zajic", hair=0.065, density=100, iris="#7a4a22", pupil=0.58, wide=0.98)
    white, shade, grey = lin("#e2dfde"), lin("#b4b2bc"), lin("#8b8894")
    f.bone("hips", (0, 0.03, 0.46))
    f.bone("chest", (0, 0.0, 0.7), "hips")
    f.bone("head", (0, -0.01, 0.93), "chest")
    hinge = f.bone("jaw", (0, -0.07, 1.02), "head")
    f.pairs("foot", (0.1, 0.01, 0.26))
    spine = (("hips", (0, 0, 0.46)), ("chest", (0, 0, 0.7)))
    down = lambda p, n: blend(shade, white, 0.62 + 0.3 * n[:, 2] + 0.3 * fnoise(p, 6, 2, 3))  # noqa: E731
    share = standing(*spine, low=0.32, high=0.45)
    shape, _ = trunk(f, [
        (ball((0, 0.03, 0.5), (0.19, 0.18, 0.18)), 0.05), (ball((0, 0.0, 0.72), (0.15, 0.13, 0.18)), 0.08), (pair(ball((0.1, 0.0, 0.8), 0.075)), 0.05), (pair(cone((0.09, 0.0, 0.42), (0.1, 0.02, 0.33), 0.105, 0.075)), 0.05), (cone((0, 0.0, 0.78), (0, -0.01, 1.0), 0.1, 0.1), 0.05),
    ], down, 0.85, share, tris=560, cell=0.011)  # fmt: skip
    f.bone("tail", (0, 0.2, 0.46), "hips")
    f.add(orb((0, 0.25, 0.48), 0.085, "fur", "#e6e3e2", 10, 7), "tail", 1.0, (0, 0.6, 0.2))
    f.both(skate().moved((0.1, 0.0, 0), (0, 0, math.radians(9))), "foot_{}")

    H = np.array((0, -0.035, 1.12))
    side = lambda p: np.abs(p) * (1, 0, 0) + p * (0, 1, 1)  # noqa: E731
    face = lambda p, n, see: blend(blend(down(p, n), lin("#e8a8a0"), 0.35 * near(side(p), H + (0.13, -0.13, -0.05), 0.01, 0.06)), grey, 0.75 * step(0.092, 0.075, see))  # noqa: E731
    hair = lambda p, n, see: (0.6 + 0.6 * near(side(p), H + (0.18, 0.0, -0.09), 0.04, 0.15)) * (1 - 0.7 * near(p, H + (0, -0.22, -0.03), 0.06, 0.18))  # noqa: E731
    mouth = Mouth(H + (0, -0.205, -0.085), 0.088, 0.04, 0.01, 0.13, 0.036, gap=0.0045)
    solid = head(f, [
        (ball(H, (0.2, 0.185, 0.18)), 0.04), (pair(ball(H + (0.115, -0.05, -0.065), (0.115, 0.12, 0.1))), 0.05), (ball(H + (0, -0.14, -0.04), (0.095, 0.095, 0.065)), 0.04), (pair(ball(H + (0.042, -0.19, -0.055), (0.058, 0.052, 0.045))), 0.03),
        (ball(H + (0, -0.14, -0.108), (0.075, 0.085, 0.035)), 0.03), (cone((0, 0.0, 0.9), H, 0.1, 0.12), 0.05),
    ], H + (0.09, -0.14, 0.035), (0.068, 0.062, 0.08), mouth, hinge, face, hair, lambda p, n: unit(p - (H + (0, -0.36, 0.0))) * (0.9, 0.7, 0.6) + np.array((0, 0, -0.1)), turn=(0, 0, 10), lid="#b8aeb0", rim="#2a1c20", lashes=2, tris=1500, cell=0.0075, reach=0.21, lips=0.006)  # fmt: skip
    teeth(f, solid, mouth, (-0.0125, 0.0125), (0.022, 0.026))
    f.add(nose(H + (0, -0.243, -0.022), 0.027, ("#b8545e", "#f0a0a4"), (1.15, 0.9, 0.9), 80, holes=False), "head")
    whiskers(f, [(H + (0.06, -0.22, -0.05 + 0.014 * k), (1, -0.15, h)) for k, h in enumerate((-0.22, 0.0, 0.22))], 0.17, 0.0032)
    for s, lean in ((1, 0.42), (-1, 0.12)):
        place = H + (s * 0.085, 0.02, 0.13)
        f.bone("ear_l" if s > 0 else "ear_r", place, "head")
        f.add(tall_ear(0.52, 0.155, "#dedbda", "#dca09a", tip="#2e2a30", tris=170).moved(place, (-0.12, s * lean, s * 0.25)), "ear_l" if s > 0 else "ear_r", bristly, (0, 0.3, 0.9))

    arms(f, (0.13, 0.0, 0.8), (0.2, -0.02, 0.66), (0.2, -0.12, 0.55), (0.06, 0.055, 0.05), down, 0.8, size=0.056, tris=300, comb=(0.1, 0.1, -0.9), long=0.75, spread=0.35)
    blue, snow = lin("#30508c"), lin("#dcdad6")
    flakes = lambda t, count: np.where((np.floor(np.asarray(t) * count) % 3 == 1)[..., None], snow, blue)  # noqa: E731
    neck = melted([shape, solid], 0.03)
    f.add(scarf(neck, lambda x, y: 0.925 + 0.1 * y, 0.042, "#ffffff", lift=0.014, count=25, sides=7, flat=1.35, stripes=lambda t: flakes(t, 24)), "chest")
    f.bone("scarf", (-0.1, 0.06, 0.92), "chest")
    f.add(scarf_end([(-0.08, 0.04, 0.92), (-0.2, 0.12, 0.93), (-0.34, 0.15, 0.89), (-0.47, 0.16, 0.8)], 0.12, 0.014, "#ffffff", stripes=lambda t: flakes(t, 10), long=0.07, fringes=6, rows=11, normal=(0.1, -1, 0.35)), "scarf")
    return f


def skate():
    """A white boot on a steel blade; it stands on the origin."""
    boot = shoe(0.155, ("#a8a4aa", "#e6e2e0"), high=0.55, laces="#4a5a80", sole="#4a342c", tris=220).moved((0, 0, 0.085))
    t = np.linspace(0, 1, 9)
    line = np.stack([0 * t, 0.17 - 0.44 * t, 0.012 + 0.05 * np.maximum(t - 0.86, 0) * 7], -1)
    blade = sweep(line, 0.016, 4, "metal", squash=0.35, up=(1, 0, 0), turn=math.pi / 4).paint("#aab4c4")
    posts = [box((0.024, 0.05, 0.08), "metal", 0, (0, y, 0.05)).paint("#8a94a6") for y in (0.085, -0.11)]
    return merge(boot, blade, *posts)


# ------------------------------------------------------------------------------------- the marmot


def svist():
    """Svišť: 1.6 tall with his nightcap, round and sleepy, a lantern with a candle in his hand."""
    f = Figure("svist", hair=0.1, density=76, iris="#5a3418", pupil=0.6, wide=0.9)
    gold, brown, pale = lin("#a87a4c"), lin("#6b4730"), lin("#d2b080")
    f.bone("hips", (0, 0.06, 0.36))
    f.bone("chest", (0, 0.02, 0.72), "hips")
    f.bone("head", (0, -0.01, 0.98), "chest")
    hinge = f.bone("jaw", (0, -0.12, 1.06), "head")
    f.pairs("foot", (0.2, -0.05, 0.1))
    spine = (("hips", (0, 0, 0.36)), ("chest", (0, 0, 0.72)))
    share = standing(*spine, low=0.07, high=0.3)
    sole, toes = feet((0.21, -0.26, 0.0), 0.145, spread=0.6)
    fur = lambda p, n: blend(blend(gold, brown, 0.7 * step(-0.05, 0.3, p[:, 1]) + 0.4 * fnoise(p, 4, 2, 3) + 0.6 * step(0.12, 0.05, p[:, 2])), pale, 0.9 * near(p, (0, -0.42, 0.5), 0.12, 0.42, (1, 1, 1.5)))  # noqa: E731
    shape, _ = trunk(f, [
        (ball((0, 0.07, 0.42), (0.45, 0.41, 0.4)), 0.1), (ball((0, 0.01, 0.74), (0.36, 0.32, 0.34)), 0.15), (pair(ball((0.24, 0.0, 0.88), 0.14)), 0.1), (cone((0, 0.0, 0.88), (0, -0.03, 1.1), 0.24, 0.22), 0.1), *[(pair(s), k) for s, k in sole],
    ], fur, lambda p, n: 0.95 - 0.7 * step(0.22, 0.06, p[:, 2]), share, tris=820, cell=0.0165)  # fmt: skip
    f.both(claws(toes, 0.05, 0.02), "foot_{}")
    f.bone("tail", (-0.12, 0.42, 0.16), "hips")
    brush = clay_of([(limb([(-0.05, 0.34, 0.2), (-0.26, 0.52, 0.14), (-0.5, 0.46, 0.2), (-0.62, 0.32, 0.34)], [0.1, 0.13, 0.14, 0.05]), 0.02)], 0.018).body().paint(lambda p, n: blend(brown, lin("#3a261c"), step(-0.35, -0.6, p[:, 0])))
    f.add(brush.reduce(200, "fur"), "tail", 1.0, (-0.6, 0.2, 0.3))

    H = np.array((0, -0.06, 1.18))
    side = lambda p: np.abs(p) * (1, 0, 0) + p * (0, 1, 1)  # noqa: E731
    paint = lambda p, n, see: blend(blend(blend(gold, brown, 0.6 * step(0.0, 0.2, p[:, 1] - H[1]) + 0.35 * fnoise(p, 5, 2, 7) + 0.4 * step(0.02, 0.12, p[:, 2] - H[2]) * step(0.12, 0.05, np.abs(p[:, 0]))), pale, 0.95 * np.maximum(near(p, H + (0, -0.32, -0.09), 0.09, 0.17), 0.7 * near(side(p), H + (0.2, -0.12, -0.1), 0.05, 0.16))), brown, 0.6 * step(0.115, 0.09, see))  # noqa: E731
    hair = lambda p, n, see: (0.55 + 0.55 * near(side(p), H + (0.27, 0.0, -0.12), 0.05, 0.2)) * (1 - 0.75 * near(p, H + (0, -0.34, -0.03), 0.1, 0.27))  # noqa: E731
    mouth = Mouth(H + (0, -0.3, -0.12), 0.125, 0.06, 0.012, 0.2, 0.052, gap=0.0055)
    solid = head(f, [
        (ball(H, (0.28, 0.265, 0.245)), 0.05), (pair(ball(H + (0.165, -0.08, -0.09), (0.165, 0.17, 0.14))), 0.08), (ball(H + (0, -0.21, -0.05), (0.15, 0.14, 0.095)), 0.07), (pair(ball(H + (0.06, -0.275, -0.065), (0.082, 0.072, 0.062))), 0.04),
        (ball(H + (0, -0.2, -0.155), (0.12, 0.13, 0.055)), 0.06), (cone((0, 0.0, 0.94), H, 0.2, 0.19), 0.1),
    ], H + (0.122, -0.2, 0.05), (0.07, 0.064, 0.08), mouth, hinge, paint, hair, lambda p, n: unit(p - (H + (0, -0.52, 0.0))) * (0.9, 0.8, 0.6) + np.array((0, 0, -0.15)), turn=(0, 0, 6), lid="#9a7048", rim="#24150e", tris=1700, cell=0.01, reach=0.32, lips=0.008)  # fmt: skip
    teeth(f, solid, mouth, (-0.02, 0.02), (0.036, 0.04))
    f.add(nose(H + (0, -0.345, -0.012), 0.05, ("#2a2228", "#7a6c74"), (1.15, 0.9, 0.85), 120), "head")
    whiskers(f, [(H + (0.1, -0.28, -0.06 + 0.02 * k), (1, -0.2, h)) for k, h in enumerate((-0.2, 0.02, 0.2))], 0.24, 0.0045, "#d8cbb8")
    f.pairs("ear", H + (0.245, 0.02, 0.09), "head")
    f.both(round_ear(0.06, lin("#7a5236"), lin("#c89a80")).moved(H + (0.245, 0.02, 0.09), (0, 1.1, 0.3)), "ear_{}", 0.25, (0.3, 0.3, 0.5))
    nightcap(f, H, solid)

    grips = arms(f, (0.27, -0.03, 0.88), (0.42, -0.07, 0.68), (0.4, -0.24, 0.55), (0.12, 0.1, 0.07), lambda p, n: blend(gold, brown, 0.35 + 0.35 * fnoise(p, 6, 2, 5) + 0.6 * step(0.6, 0.5, p[:, 2])), 0.8, size=0.085, grips=(True, False), tris=360, comb=(0.12, 0.2, -0.9), claw=(0.04, 0.015))
    f.bone("toy", grips["l"].translation, "hand_l")
    f.add(lantern().moved(grips["l"].translation), "toy")
    return f


def nightcap(f, H, solid):
    """Blue with stars; its end hangs down at the side, with a ball of wool."""
    line = [H + (0.0, 0.03, 0.15), H + (-0.03, 0.05, 0.31), H + (-0.2, 0.07, 0.42), H + (-0.4, 0.06, 0.32), H + (-0.49, 0.04, 0.12)]
    f.bone("hat", H + (0, 0.03, 0.15), "head")
    f.bone("hat2", H + (-0.2, 0.07, 0.4), "hat")
    clay = clay_of([(limb(line, [0.285, 0.23, 0.135, 0.085, 0.045]), 0.02)], 0.014)
    clay.cut(ball(H + (0, 0, -0.14), (0.4, 0.4, 0.235)), 0.02)
    cap = shape_of(clay)
    hang = lambda p, n: (["hat", "hat2"], np.stack([1 - step(-0.1, -0.24, p[:, 0]), step(-0.1, -0.24, p[:, 0])], -1))  # noqa: E731
    f.add(cull(clay.body(1).paint(lambda p, n: blend(lin("#27407c"), lin("#4a6cb4"), 0.45 + 0.4 * n[:, 2] + 0.3 * fnoise(p, 5, 2, 2))).reduce(420, "cloth"), solid, deep=0.02), hang)
    body = clay.body(1)
    n = body.normals()
    for i in scattered(body.v, step(0.13, 0.17, body.v[:, 2] - H[2] + 0.4 * step(-0.2, -0.35, body.v[:, 0])) * step(0.35, 0.0, n[:, 1]), 0.13, 5):
        f.add(star(0.042, "#dcd6c8", "cloth").moved(matrix=facing(n[i], body.v[i] + n[i] * 0.004)), hang)
    f.add(strap(melted([solid, cap], 0.02), girdle(solid, lambda x, y: H[2] + 0.115 - 0.2 * (y - H[1]), 24, 0.02, (0, H[1]))[:-1], 0.075, 0.03, ("#2a4484", "#4a6cb4", "#6a8ccc"), 0.018, 24, "knit", closed=True), "hat")
    f.add(orb(line[-1] + np.array((-0.01, 0, -0.08)), 0.068, "fur", "#e2ddd4", 9, 6), "hat2", 0.75, lambda p, n: n)


def lantern():
    """A lantern of brass with a candle; it hangs from the origin."""
    dark, mid, light = "#6a4416", "#b8842c", "#e2b456"
    a = np.arange(6) / 6 * TAU
    parts = [turned_shape([(0.0, -0.42), (0.105, -0.42), (0.11, -0.4), (0.105, -0.375), (0.0, -0.37)], 12, "gold", (dark, mid, light, mid, dark), 50), turned_shape([(0.118, -0.16), (0.1, -0.13), (0.06, -0.085), (0.036, -0.075), (0.036, -0.05), (0.0, -0.045)], 12, "gold", (dark, light, mid, light, mid, dark), 50)]
    for b in a:
        spot = np.array((math.cos(b) * 0.092, math.sin(b) * 0.092, 0))
        parts.append(sweep([spot + (0, 0, -0.38), spot + (0, 0, -0.15)], 0.0085, 4, "gold", caps=(False, False)).paint(mid))
    t = np.linspace(0, TAU, 12)
    parts.append(sweep(np.stack([np.cos(t) * 0.045, 0 * t, np.sin(t) * 0.045 - 0.01], -1), 0.0085, 5, "gold", caps=(False, False)).paint(light))
    parts.append(turned_shape([(0.045, -0.37), (0.045, -0.27), (0.03, -0.262), (0.0, -0.265)], 10, "claw", ("#d8c49a", "#f4e4bc", "#fff0cc", "#fff0cc"), 60))
    parts.append(turned_shape([(0.004, -0.262), (0.024, -0.238), (0.02, -0.21), (0.0, -0.165)], 8, "glow", ("#ff9a30", "#ffc050", "#ffe080", "#fff0b0"), 180))
    return merge(parts)


# --------------------------------------------------------------------------------- the gamekeeper


def hajny():
    """Hajný: 3.4 tall with his hat, a small old man with a white beard, a basket of hay for the deer and a stick."""
    f = Figure("hajny", hair=0.19, density=48, iris="#5a3a1e", pupil=0.5, wide=0.88)
    f.bone("hips", (0, 0.04, 1.2))
    f.bone("chest", (0, 0.03, 1.66), "hips")
    spine = chain(("hips", (0, 0, 1.2)), ("chest", (0, 0, 1.66)), soft=0.3)
    green, deep, moss = "#54683e", "#303e24", "#76895a"
    rows = [(0.86, 0.59, 0.53, 0.06, 0.025), (0.9, 0.595, 0.535, 0.06, 0.025), (1.2, 0.56, 0.51, 0.04, 0.012), (1.5, 0.54, 0.49, 0.02), (1.76, 0.49, 0.39, 0.02), (1.94, 0.38, 0.29, 0.03), (2.06, 0.2, 0.19, 0.04)]
    body = ovals(rows)
    f.add(gown(rows, green, count=30, folds=8, mat="felt", shade=deep), spine)
    edge = np.array([front_of(body, 0.05, z) + (0, -0.01, 0) for z in np.linspace(0.88, 1.9, 8)])
    f.add(seam(edge, 0.014, moss, "felt", 4), spine)
    for z in (1.12, 1.32, 1.52, 1.72):
        f.add(button(body, -0.05, z, 0.034), spine)
    for a in (-0.72, 0.72):
        pocket = [(z, 0.016 + 0.014 * (z > 1.1), deep if z < 1.0 else moss) for z in (0.94, 0.97, 1.16, 1.19)]
        f.add(wrap(body, pocket, 6, "felt", start=a - 0.24, turn=0.48), "hips")
    f.add(bell([(1.9, 0.33, 0.3, 0.02, 0.0, deep), (1.915, 0.335, 0.305, 0.02, 0.0, moss), (2.04, 0.22, 0.215, 0.03, 0, green), (2.09, 0.19, 0.185, 0.03, 0, moss)], 22, "felt"), "chest")
    trousers(f, (0.22, 0.05, 1.0), (0.26, 0.01, 0.74), (0.25, 0.04, 0.46), (0.23, 0.245, 0.25, 0.22, 0.125), "#7a5e44", mat="tweed", folds=0.045, hem="#4a3626")
    f.both(sweep([(0.25, 0.05, 0.52), (0.25, 0.05, 0.36), (0.25, 0.05, 0.2)], (0.108, 0.112, 0.112), 10, "knit", caps=(False, False)).paint("#b8a888"), "foot_{}")
    shoes(f, (0.26, 0.03), 0.27, ("#3a2216", "#7a5034"), high=0.12, laces="#a83a2c", wide=1.08)

    H, s = np.array((0, -0.03, 2.5)), 1.04
    at = lambda x, y, z: H + np.array((x, y, z), float) * s  # noqa: E731
    solid = human(f, H, s, (0, 0.04, 1.95), wide=1.06, cheek=0.14, nose=(0.088, 0.1, 0.074), out=0.05, thin=0.12, smile=(0.125, 0.06), blush=1.35, ear=0.11)
    white, grey = lin("#e0dbd2"), lin("#a49f98")
    woolly = lambda p, n: blend(grey, white, 0.5 + 0.3 * n[:, 2] + 0.5 * fnoise(p * (1, 1, 0.5), 8, 2, 4))  # noqa: E731
    hairdo(f, solid, lambda p: np.maximum(-(p[1] - H[1]) - 0.5 * (p[2] - H[2]) + 0.04, -(p[2] - H[2]) - 0.24), ("#a49f98", "#e0dbd2"), lift=0.045, hair=0.55, tris=240)
    beard = clay_of([
        (ball(at(0, -0.17, -0.33), (0.27 * s, 0.17 * s, 0.17 * s)), 0.05), (pair(ball(at(0.24, -0.06, -0.17), (0.09 * s, 0.14 * s, 0.17 * s))), 0.07), (ball(at(0, -0.21, -0.48), (0.22 * s, 0.13 * s, 0.16 * s)), 0.1),
    ], 0.02)  # fmt: skip
    beard.cut(ball(at(0, -0.42, -0.18), (0.14 * s, 0.22 * s, 0.075 * s)), 0.03)
    below = lambda p, n: (["jaw", "head"], np.stack([step(0.26, 0.12, np.abs(p[:, 0])), 1 - step(0.26, 0.12, np.abs(p[:, 0]))], -1))  # noqa: E731
    f.add(cull(beard.body().paint(woolly).reduce(400, "fur"), solid), below, lambda p, n: 0.4 + 0.35 * step(H[2] - 0.3, H[2] - 0.65, p[:, 2]), lambda p, n: np.stack([p[:, 0] * 1.2, 0 * p[:, 0] - 0.25, 0 * p[:, 0] - 0.85], -1))
    lip = clay_of([(pair(limb([at(0.02, -0.365, -0.145), at(0.1, -0.38, -0.16), at(0.2, -0.32, -0.155)], [0.036 * s, 0.045 * s, 0.028 * s])), 0.02)], 0.012)
    f.add(lip.body().paint(woolly).reduce(150, "fur"), "head", 0.26, lambda p, n: np.stack([np.sign(p[:, 0]) * 0.8, 0 * p[:, 0] - 0.3, 0 * p[:, 0] - 0.4], -1))
    brows(f, solid, H, s, "#d8d2c8", 0.034, lift=0.012, mat="fur", hair=0.28)
    felt_hat(f, H + (0, 0.04, 0.2), 1.5, ("#36452a", "#5e7046", "#4e3420"), tilt=(-9, 4))
    side = H + (0.3, -0.1, 0.33)
    f.add(feather(side, (0.45, 0.3, 1.0), (0.3, -1, 0.1), 0.42, 0.11, tint((0, "#e0d2b0"), (0.45, "#a87848"), (1, "#4a2c1c"), edge="#6a4428"), rows=5, point=0.7), "hat")
    berries = [orb(side + at_, 0.026, "claw", "#b82028", 7, 5) for at_ in ((0.02, -0.05, 0.0), (0.06, -0.03, 0.03), (0.0, -0.055, 0.045))]
    f.add(merge(*berries, sprig(side, (0.8, -0.2, 0.3), 0.2), sprig(side, (0.3, -0.5, 0.7), 0.17)), "hat")

    # Binoculars on a strap, and the rucksack.
    neck = melted([body, solid], 0.05)
    f.bone("scarf", (0, -0.42, 1.72), "chest")
    f.add(strap(grown(neck, 0.012), [(0.09, -0.5, 1.56), (0.17, -0.46, 1.74), (0.22, -0.3, 1.94), (0.2, 0.0, 2.08), (0, 0.22, 2.09), (-0.2, 0.0, 2.08), (-0.22, -0.3, 1.94), (-0.17, -0.46, 1.74), (-0.09, -0.5, 1.56)], 0.032, 0.01, LEATHER, 0.012, 24, "leather"), "chest")
    spy = []
    for x in (0.075, -0.075):
        spy.append(turned_shape([(0.0, -0.1), (0.066, -0.1), (0.068, -0.08), (0.066, 0.0), (0.048, 0.03), (0.046, 0.09), (0.052, 0.1), (0.05, 0.12), (0.0, 0.115)], 11, "rubber", ("#3a5468", "#1c1a20", "#3c3844", "#2a2730", "#2a2730", "#2a2730", "#3c3844", "#1c1a20", "#1c1a20"), 50).moved((x, 0, 0)))
    spy.append(box((0.09, 0.05, 0.08), "rubber", 0.01, (0, 0, 0.0)).paint("#33303a"))
    f.add(merge(spy).moved((0, -0.57, 1.44), (0.12, 0, 0)), "scarf")
    f.add(satchel(0.62, 0.66, 0.26, letters=0).moved((0, 0.52, 1.92), (0, 0, math.pi)), "chest")
    f.both(strap(body, [(0.27, -0.4, 1.36), (0.31, -0.42, 1.56), (0.32, -0.25, 1.84), (0.29, 0.02, 1.95), (0.24, 0.3, 1.86)], 0.085, 0.02, LEATHER, 0.02, 13, "leather"), "chest")

    s_, e_, w_ = np.array((0.46, 0.02, 1.76)), np.array((0.69, 0.02, 1.4)), np.array((0.71, -0.25, 1.1))
    human_arms(f, s_, e_, w_, (0.185, 0.165, 0.14), green, mat="felt", size=0.118, grips=(True, True), folds=0.03, hem=moss, sides=12)
    f.bone("toy", w_ * (-1, 1, 1), "hand_r")
    f.add(hay_basket().moved(w_ * (-1, 1, 1) + (0, -0.02, 0)), "toy")
    f.bone("tool", w_, "hand_l")
    f.add(upright(stick(), w_, (-1.35, -0.15, 0.0)), "tool")
    return f


def hay_basket():
    """A wicker basket full of hay with two letters in it; the origin is the top of its handle."""
    w, d, h = 0.78, 0.58, 0.36
    parts = [basket(w, d, h, ("#5a3a1c", "#9a6c3a", "#c49a62"), handle=0.75)]
    rng = np.random.default_rng(4)
    a, r = rng.uniform(0, TAU, 80), np.sqrt(rng.uniform(0, 1, 80))
    root = np.stack([np.cos(a) * r * w * 0.42, np.sin(a) * r * d * 0.42, np.full(80, h * 0.8)], -1)
    way = np.stack([np.cos(a) * r * 1.2, np.sin(a) * r * 1.2, 0.75 - 0.5 * r], -1)
    parts.append(spines(root, way + (0.1, 0.2, 0.3), way, rng.uniform(0.16, 0.3, 80), 0.013, ("#7a6a30", "#a89a4c", "#d8c878"), 6, 0.6).mat("cloth"))
    parts.append(turned_shape([(0.42, 0.0), (0.3, 0.06), (0.0, 0.09)], 12, "cloth", ("#7a6c30", "#a0924a", "#b8a85c"), 180).moved(scale=(w, d, 1)).moved((0, 0, h * 0.8)))
    for x, lean in ((-0.12, -0.25), (0.08, 0.2)):
        parts.append(letter(0.3, True).moved((x, -0.05, h + 0.05), (0.2, lean, 0)))
    return merge(parts).moved((0, 0, -h * 1.66))


def stick():
    """A stick from the forest; the hand holds it at the origin."""
    line = curve([(0.03, 0, -1.02), (-0.02, 0.01, -0.5), (0.02, 0, 0.0), (-0.02, -0.01, 0.45), (0.05, 0, 0.72), (0.02, 0, 0.86)], 12)
    r = np.array([0.032, 0.03, 0.036, 0.031, 0.034, 0.038, 0.033, 0.036, 0.04, 0.036, 0.05, 0.03])
    return sweep(line, r, 7, "wood").paint(lambda p, n: blend(lin("#4a2e1a"), lin("#94683e"), 0.4 + 0.35 * n[:, 2] + 0.4 * fnoise(p * (1, 1, 0.3), 9, 2, 3)))


MAKERS = (zajic, hajny, kamzik, svist, bernardyn, rys, stracena)

if __name__ == "__main__":
    run("folkpeaks", MAKERS)

"""Pond kit: reeds, water lilies, frog, catfish, mill ... -> public/models/pond.glb

    blender.exe --background --factory-startup --python tools/blender/pond.py
    ... --python tools/blender/pond.py -- --only frog,lotus_a     previews of some assets only

The sculpting kit (soft shapes, reduction to the triangle budget, parts) lives in cave.py.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import _mound, _pots, _toadstool, lib, np  # noqa: E402

ASSETS = {}


def asset(budget, **preview):
    return cave.asset(budget, ASSETS, **preview)


# ===================================================================================== frog


def tint_from(shape, near, points):
    """1 inside a shape, fading to 0 at a distance of `near`: for painting regions."""
    return step(near, -near, shape.at(points))


@asset(2500, zoom=1.12)
def frog():
    """A chubby sitting frog: eyes on top of the head, a smile from ear to ear, pale belly."""
    clay = Clay((-1.25, -1.20, -0.12), (1.25, 1.00, 2.1), 0.02)
    eye, look = np.array((0.40, -0.33, 1.565)), 0.30
    clay.add(ball((0, 0.10, 0.56), (0.64, 0.62, 0.55), (0.35, 0, 0)), 0.05)
    clay.add(ball((0, -0.18, 0.54), (0.60, 0.54, 0.53)), 0.16)
    clay.add(ball((0, -0.24, 1.14), (0.77, 0.60, 0.42)), 0.17)
    clay.add(ball((0, -0.54, 1.00), (0.66, 0.38, 0.27)), 0.12)
    for s in (-1, 1):
        clay.add(ball((s * eye[0], eye[1] + 0.075, eye[2] - 0.015), 0.325), 0.10)
        clay.add(ball((s * 0.62, -0.46, 1.02), (0.20, 0.22, 0.17)), 0.10)
        clay.add(path([(s * 0.50, 0.32, 0.34), (s * 0.82, 0.02, 0.45), (s * 0.90, -0.26, 0.35)], (0.34, 0.31, 0.22)), 0.09)
        clay.add(path([(s * 0.80, 0.18, 0.10), (s * 0.90, -0.30, 0.08)], (0.13, 0.11)), 0.06)
        for toe, long in ((-0.30, 0.44), (0.05, 0.52), (0.42, 0.44)):
            tip = (s * (0.90 + math.sin(toe + 0.22) * long), -0.28 - math.cos(toe + 0.22) * long, 0.055)
            clay.add(cone((s * 0.90, -0.28, 0.08), tip, 0.080, 0.055), 0.05)
            clay.add(ball((tip[0], tip[1], 0.07), (0.10, 0.10, 0.072)), 0.03)
        clay.add(path([(s * 0.44, -0.38, 0.72), (s * 0.54, -0.60, 0.40), (s * 0.38, -0.74, 0.11)], (0.185, 0.135, 0.105)), 0.07)
        for toe, long in ((-0.75, 0.23), (-0.05, 0.28), (0.60, 0.24)):
            tip = (s * (0.38 + math.sin(toe) * long), -0.76 - math.cos(toe) * long, 0.05)
            clay.add(cone((s * 0.38, -0.76, 0.075), tip, 0.070, 0.050), 0.04)
            clay.add(ball((tip[0], tip[1], 0.065), (0.088, 0.088, 0.064)), 0.025)
    for s in (-1, 1):
        clay.cut(ball((s * eye[0], eye[1], eye[2]), look - 0.012), 0.025)
    # The smile: a groove on the surface that rises to the cheeks, with dimples at its ends.
    line = []
    for t in np.linspace(-1, 1, 25):
        x, z = 0.71 * math.sin(t * 1.25), 0.955 + 0.215 * abs(t) ** 2.4
        i, k = np.argmin(np.abs(clay.axes[0] - x)), np.argmin(np.abs(clay.axes[2] - z))
        inside = np.nonzero(clay.d[i, :, k] < 0)[0]
        line.append((x, float(clay.axes[1][inside[0]]), z))
    mouth = path(line, [0.016 + 0.018 * (1 - abs(t)) for t in np.linspace(-1, 1, 25)])
    clay.cut(mouth, 0.022)
    for s in (-1, 1):
        clay.cut(ball(line[0] if s < 0 else line[-1], 0.045), 0.03)
        clay.cut(ball((s * 0.10, -0.885, 1.225), 0.024), 0.02)
    body = clay.keep(low=0.0, k=0.03).body(2)
    ridge = body.ridges(24)
    spots = [(0.24, 0.40, 1.08, 0.13), (-0.28, 0.46, 0.98, 0.12), (0.02, 0.62, 0.80, 0.135), (0.46, 0.44, 0.80, 0.09), (-0.50, 0.40, 0.72, 0.11), (0.02, 0.20, 1.40, 0.10), (0.09, -0.12, 1.56, 0.05), (-0.08, -0.02, 1.56, 0.06), (0.80, 0.00, 0.76, 0.085), (-0.84, -0.03, 0.75, 0.09), (1.05, -0.02, 0.50, 0.075), (-1.05, 0.06, 0.48, 0.08), (0.30, 0.66, 0.46, 0.10), (-0.26, 0.68, 0.50, 0.095), (0.66, 0.00, 1.24, 0.07), (-0.68, 0.02, 1.22, 0.075)]
    chin_x, chin_z = [q[0] for q in line[12:]], [q[2] for q in line[12:]]

    def color(p, n):
        side = np.abs(p[:, 0])
        c = ramp(p[:, 2], (0.0, "#2f9a55"), (0.45, "#4fb85a"), (1.0, "#7ad654"), (1.75, "#aef062"))
        c = blend(c, lin("#2a9c80"), 0.40 * step(-0.2, 0.9, p[:, 1]))
        front = step(0.10, 0.70, -n[:, 1]) * step(0.60, 0.40, side)
        pale = front * step(1.06, 0.90, p[:, 2]) * step(-0.05, -0.35, p[:, 1])
        jaw = step(0.012, -0.03, p[:, 2] - np.interp(side, chin_x, chin_z)) * step(0.62, 0.80, p[:, 2]) * step(-0.12, -0.42, p[:, 1]) * step(0.80, 0.66, side)
        c = blend(c, lin("#f7f3b4"), np.clip(np.maximum(pale, jaw), 0, 1) * 0.95)
        cheek = np.sqrt((side - 0.62) ** 2 + (p[:, 1] + 0.62) ** 2 + (p[:, 2] - 1.12) ** 2)
        c = blend(c, lin("#ff9a86"), 0.65 * step(0.22, 0.05, cheek))
        c = blend(c, lin("#ffd06a"), 0.6 * step(0.16, 0.06, p[:, 2]) * step(-0.45, -0.75, p[:, 1]))
        c = blend(c, np.clip(c * 1.3 + 0.02, 0, 1), step(0.15, 0.9, ridge))
        c = blend(c, c * np.array((0.42, 0.5, 0.62)), 0.7 * step(0.10, 0.9, -ridge))
        return blend(c, lin("#43304a"), 0.92 * step(0.034, 0.012, np.abs(mouth.at(p))))

    body.paint(color)
    p = body.v
    face = step(0.80, 1.0, p[:, 2]) * step(0.05, -0.3, p[:, 1])
    focus = np.clip(0.55 * face + 0.45 * step(0.10, 0.03, np.abs(mouth.at(p))), 0, 1)
    skin = body.reduce(1550, "skin", focus=focus, focus_strength=0.25, symmetric=True)
    parts = [skin, decals(skin, spots, "#1f8a55", 8, 0.011, rim=1.25, bulge=1.8)]
    parts.append(decals(skin, [(s * 0.115, -0.90, 1.21, 0.030, 1.25, s * 0.5) for s in (-1, 1)], "#2c4a36", 6, 0.006))
    turn = lambda s: (math.radians(6), 0, s * math.radians(9))  # noqa: E731
    for s in (-1, 1):
        parts.append(_eye(look, "#ffc23a", "#ff8420", 18, 8).moved((s * eye[0], eye[1], eye[2]), turn(s)))
    obj = occlude(merge(parts), 0.75, 0.7, 28, ground=0.0).object("frog")

    a, t = np.meshgrid(np.linspace(0, np.pi, 11), np.linspace(-np.pi / 2, np.pi / 2, 7))
    sack = np.stack([np.cos(a) * np.cos(t) * 0.46, -np.sin(a) * np.cos(t) * 0.27, np.sin(t) * 0.23 - 0.145], -1)
    throat = lattice(sack, "skin").outward((0, 0.1, -0.145))
    throat.paint(lambda q, n: blend(ramp(q[:, 2] + 0.145, (-0.22, "#e9d98c"), (0.0, "#fbf6c6"), (0.22, "#f7efb0")), lin("#ffb59a"), 0.35 * step(0.5, 1.0, -n[:, 1])))
    child = throat.object("frog_throat")
    child.location = (0, -0.60, 0.93)
    child.parent = obj

    pivot = np.array((0, eye[1], eye[2]))
    lids = [_lid(look * 1.055).moved((s * eye[0], 0, 0)) for s in (-1, 1)]
    lid = merge(lids).object("frog_lids")
    lid.location = pivot
    lid.parent = obj
    return obj


def _eye(radius, inner, outer, columns=14, rows=9, pupil=36.0, iris=62.0, gloss=True):
    """A glossy eye looking along -Y: dark pupil, glowing iris, painted highlights. Angles in degrees."""
    ring = np.radians([0, pupil * 0.55, pupil * 0.96, pupil * 1.06, (pupil + iris) / 2, iris * 0.97, iris * 1.04, 90, 125][:rows])
    tones = ("#07050f", "#07050f", "#0d0818", inner, inner, outer, "#3a1c1c", "#23131f", "#1a0f1a")[:rows]
    a = np.arange(columns) / columns * TAU
    p = np.stack([np.stack([np.sin(t) * np.cos(a) * radius, np.full(columns, -math.cos(t) * radius), np.sin(t) * np.sin(a) * radius], -1) for t in ring])
    c = np.stack([np.tile(lin(q), (columns, 1)) for q in tones])
    low = np.clip(-np.sin(a), 0, 1)[None, :, None] * np.isin(np.arange(rows), (3, 4, 5))[:, None, None]
    uv = np.repeat(pupil_uv(ring, math.radians(pupil), math.radians(iris))[:, None], columns + 1, 1)
    part = lattice(p, "eye", True, 180, np.clip(c * (0.75 + 0.85 * low), 0, 1), uv=uv).facing((0, -1, 0))
    if gloss:
        for t, turn, size in ((27, 2.25, 0.22), (30, 5.3, 0.10)):
            t = math.radians(t)
            d = np.array((math.sin(t) * math.cos(turn), -math.cos(t), math.sin(t) * math.sin(turn)))
            u = np.cross(d, (0, 0, 1))
            u /= np.linalg.norm(u)
            v, b = np.cross(u, d), np.arange(8) / 8 * TAU
            spot = d + (np.cos(b)[:, None] * u + np.sin(b)[:, None] * v) * size
            spot = spot / np.linalg.norm(spot, axis=1, keepdims=True) * radius * 1.004
            shine = fan(spot, "glow", d * radius * 1.012, color=np.tile((0.62, 0.68, 0.78), (8, 1)))
            part = merge(part, shine if shine.n.reshape(-1, 3).mean(0) @ d > 0 else shine.flipped())
    return part


def _lid(radius, columns=9, rows=6, low="#6cc95a", high="#aef062"):
    """The open upper eyelid: a cap behind the eye. A turn by 2.6 around X (to the front) closes it."""
    a = np.linspace(-1, 1, columns)[None, :] * math.radians(86)
    t = np.linspace(math.radians(14), math.radians(150), rows)[:, None]
    p = np.stack(np.broadcast_arrays(np.sin(a) * np.ones_like(t), np.cos(a) * np.sin(t), np.cos(a) * np.cos(t)), -1) * radius
    c = np.concatenate([np.tile(lin("#3c8a4c"), (1, columns, 1)), np.tile(ramp(np.linspace(0, 1, rows), (0, high), (1, low))[:, None], (1, columns, 1))])
    return lattice(np.concatenate([p[:1] * 0.94, p]), "skin", False, 60, c).outward((0, 0, 0))

# ================================================================================== catfish


def _fish_shape(ys, wide, up, down, middle, lo=-12.4, hi=12.0):
    """A body along Y: half widths, half heights above and below the middle line at the stations `ys`."""
    t = np.linspace(lo, hi, 700)
    dense = np.linspace(0, len(ys) - 1, 700)
    place = curve(ys, 700)
    table = [np.interp(t, place, curve(q, 700)).astype(np.float32) for q in (wide, up, down, middle)]
    del dense

    def skin(p):
        x, y, z = p
        i = np.clip(((y - lo) / (hi - lo) * 699), 0, 699).astype(np.int32)
        w, u, d, m = (q[i] for q in table)
        z = z - m
        h = np.where(z > 0, u, d)
        k = np.sqrt((np.abs(x) / w) ** 2.0 + (z / h) ** 2.0) + 1e-6
        r = np.sqrt(x * x + z * z) + 1e-6
        side = np.minimum(r * (1 - 1 / k), (k - 1) * np.minimum(w, h) * 1.4)
        ends = np.maximum(ys[0] - y, y - ys[-1])
        return np.where(ends > 0, np.sqrt(np.maximum(side, 0) ** 2 + ends**2), side)

    w = max(wide)
    return Shape((-w, ys[0], min(m - d for m, d in zip(middle, down))), (w, ys[-1], max(m + u for m, u in zip(middle, up))), skin)


FISH = dict(
    ys=[-11.7, -10.8, -9.2, -7.2, -4.4, -1.0, 2.6, 6.0, 8.8, 10.6],
    wide=[1.30, 2.15, 2.78, 2.86, 2.56, 2.10, 1.58, 1.06, 0.62, 0.34],
    up=[0.70, 1.12, 1.52, 1.95, 2.32, 2.10, 1.62, 1.16, 0.80, 0.60],
    down=[0.70, 1.15, 1.62, 2.20, 2.56, 2.14, 1.46, 0.98, 0.70, 0.55],
    middle=[2.45, 2.42, 2.40, 2.50, 2.62, 2.70, 2.80, 2.92, 3.02, 3.08],
)


def _fish_paint(p, n, ridge, seed=0):
    """Marbled slate back, warm flanks, cream belly, mossy patches of a very old fish."""
    q = p + 0.5 * np.stack([fnoise(p, 0.5, 2, seed + k) for k in range(3)], -1)
    height = n[:, 2] * 0.55 + (p[:, 2] - 2.6) / 2.6 * 0.6 + 0.16 * fnoise(q, 0.7, 3, seed + 5)
    c = ramp(height, (-0.75, "#fbeecb"), (-0.35, "#eddcb0"), (-0.05, "#a9b59c"), (0.25, "#5e8b90"), (0.75, "#3c6480"), (1.1, "#34527a"))
    back = step(-0.15, 0.25, height)
    c = blend(c, lin("#274263"), 0.75 * back * step(0.05, 0.45, fnoise(q, 0.75, 3, seed + 9)))
    c = blend(c, lin("#86b7a4"), 0.55 * back * step(0.12, 0.55, fnoise(q, 0.9, 3, seed + 14)))
    c = blend(c, lin("#5f9a4e"), 0.75 * step(0.35, 0.9, n[:, 2]) * step(0.0, 0.5, fnoise(q, 0.55, 3, seed + 20)) * step(-9.5, -5.0, p[:, 1]))
    c = blend(c, np.clip(c * 1.35 + 0.02, 0, 1), step(0.15, 0.9, ridge))
    return blend(c, c * np.array((0.42, 0.45, 0.62)), 0.75 * step(0.1, 0.9, -ridge))


@asset(4500, zoom=1.3)
def catfish():
    """The giant old catfish: broad head, moustache of whiskers, kind little eyes, open mouth."""
    hinge, cut = np.array((0, -7.9, 1.75)), -4.6
    eye, look = np.array((2.05, -9.55, 3.52)), 0.40
    shape = _fish_shape(**FISH)
    clay = Clay((-3.7, -12.9, -0.4), (3.7, cut + 0.6, 5.6), 0.075)
    clay.add(shape, 0.05)
    for s in (-1, 1):
        clay.add(ball((s * 1.75, -8.9, 1.95), (1.15, 1.55, 0.95)), 0.5)
        clay.add(ball((s * (eye[0] - 0.10), eye[1] + 0.10, eye[2] - 0.05), (0.52, 0.56, 0.46)), 0.30)
    clay.cut(block((0, -11.3, 0.55), (8.0, 6.2, 3.0), 0.35), 0.12)
    clay.cut(block((0, -10.3, 0.0), (8.0, 6.0, 2.6), 0.35), 0.12)  # room behind the jaw: it covers this when it opens
    clay.cut(ball((0, -10.2, 1.95), (1.95, 2.35, 0.72)), 0.15)
    clay.cut(ball((0, -8.3, 1.75), (1.45, 1.9, 0.8)), 0.15)
    arc = [(2.62 * math.sin(a), -9.35 - 2.62 * math.cos(a), 2.12 + 0.20 * math.cos(a) - 0.18 * abs(math.sin(a)) ** 3) for a in np.linspace(-1.62, 1.62, 17)]
    clay.add(path(arc, [0.20 + 0.16 * math.cos(a * 0.85) for a in np.linspace(-1.62, 1.62, 17)]), 0.14)
    for s in (-1, 1):
        clay.cut(ball((s * eye[0], eye[1], eye[2]), look - 0.015), 0.05)
        clay.cut(ball((s * 0.62, -11.55, 3.06), 0.10), 0.06)
    clay.cut(block((0, cut + 3, 3), (12, 6, 12), 0.01), 0.02)
    body = clay.body(3)
    body.push(0.05 * fnoise(body.v, 0.9, 3, 3) * step(cut, cut - 1.5, body.v[:, 1]))
    ridge = body.ridges(26) * step(cut - 0.1, cut - 0.5, body.v[:, 1])
    roof, lips = ball((0, -10.0, 1.9), (2.05, 2.5, 0.80)), path(arc, [0.40] * len(arc))
    throat = ball((0, -8.3, 1.75), (1.65, 2.1, 1.0))

    def color(p, n):
        c = _fish_paint(p, n, ridge)
        c = blend(c, lin("#e0a096"), 0.8 * step(0.10, -0.12, lips.at(p)))
        inside = np.maximum(step(0.12, -0.10, roof.at(p)), step(-0.2, -0.7, n[:, 2]) * step(-8.5, -9.0, p[:, 1])) * step(2.72, 2.45, p[:, 2])
        c = blend(c, ramp(p[:, 1], (-11.8, "#e8808f"), (-9.5, "#b0486c"), (-7.6, "#5a2146")), inside)
        c = blend(c, lin("#7a2c54"), step(0.16, -0.05, throat.at(p)))
        cheek = np.sqrt((np.abs(p[:, 0]) - 2.55) ** 2 + (p[:, 1] + 8.5) ** 2 + (p[:, 2] - 2.35) ** 2)
        c = blend(c, lin("#ff9f8c"), 0.5 * step(1.05, 0.2, cheek))
        rim = np.sqrt((np.abs(p[:, 0]) - eye[0]) ** 2 + (p[:, 1] - eye[1]) ** 2 + (p[:, 2] - eye[2]) ** 2)
        return blend(c, lin("#d8e2c0"), 0.55 * step(0.62, 0.44, rim))

    p = body.paint(color).v
    socket = np.sqrt((np.abs(p[:, 0]) - eye[0]) ** 2 + (p[:, 1] - eye[1]) ** 2 + (p[:, 2] - eye[2]) ** 2)
    focus = np.maximum(0.6 * step(-7.0, -8.8, p[:, 1]), 0.9 * step(0.95, 0.6, socket))
    cap = (np.abs(p[:, 1] - cut) < 0.13) & (body.normals()[:, 1] > 0.4)
    head = body.reduce(1700, "skin", focus=focus, focus_strength=0.2, symmetric=True, ignore=cap)
    head, loop = open_end(head, 1, cut)

    # The rest of the body: even rings, so that it bends well.
    stations = np.concatenate([[cut + 0.55], np.linspace(cut + 1.4, 10.6, 18)])
    a = np.arange(16) / 16 * TAU
    w, u, d, m = (np.interp(stations, curve(FISH["ys"], 300), curve(FISH[k], 300))[:, None] for k in ("wide", "up", "down", "middle"))
    sn = np.sin(a)[None]
    rings = np.stack(np.broadcast_arrays(w * np.cos(a)[None], stations[:, None], m + np.where(sn > 0, u, d) * sn), -1)
    rear = merge(bridge(loop, rings[0], "skin"), lattice(rings, "skin", True).outward((0, 3, 2.8)), fan(rings[-1], "skin", rings[-1].mean(0) + np.array((0, 0.25, 0))).facing((0, 1, 0)))
    rear.smooth()
    key = {tuple(k): n for k, n in zip(np.round(head.p.reshape(-1, 3), 3).tolist(), head.n.reshape(-1, 3))}
    flat_p, flat_n = rear.p.reshape(-1, 3), rear.n.reshape(-1, 3)
    for i, k in enumerate(np.round(flat_p, 3).tolist()):
        if tuple(k) in key:
            flat_n[i] = key[tuple(k)]
    rear.n = flat_n.reshape(-1, 3, 3)
    rear.paint(lambda q, n: _fish_paint(q, n, np.zeros(len(q))))
    seam = {tuple(k): c for k, c in zip(np.round(head.p.reshape(-1, 3), 3).tolist(), head.c.reshape(-1, 3))}
    flat_c = rear.c.reshape(-1, 3)
    for i, k in enumerate(np.round(flat_p, 3).tolist()):
        if tuple(k) in seam:
            flat_c[i] = seam[tuple(k)]
    rear.c = flat_c.reshape(-1, 3, 3)

    parts = [head, rear]
    rng = np.random.default_rng(12)
    freckles = []
    for y in np.linspace(-7.2, 9.4, 17):
        y += rng.uniform(-0.3, 0.3)
        wide, high, mid = (np.interp(y, FISH["ys"], FISH[k]) for k in ("wide", "up", "middle"))
        t = rng.uniform(0.25, 1.1) * (1 if len(freckles) % 2 else -1)
        freckles.append((math.sin(t) * wide * 1.05, y, mid + math.cos(t) * high * 1.05, rng.uniform(0.16, 0.34) * (0.55 + 0.45 * wide / 2.8), 1.25, rng.uniform(0, 3)))
    skin = merge(head, rear)
    parts.append(decals(skin, freckles, "#223c5e", 7, 0.035, rim=1.5, bulge=1.5))
    gills = [(s * 2.9, -7.0 + k * 0.52, 2.25 + 0.08 * k, 0.40 - 0.03 * k, 0.36, s * 0.22) for s in (-1, 1) for k in range(3)]
    parts.append(decals(skin, gills, "#2f4f6c", 8, 0.06, rim=1.5, bulge=1.4))
    for s in (-1, 1):
        parts.append(_eye(look, "#ffd45a", "#e08a2e", 12, 7, pupil=42, iris=66).moved((s * eye[0], eye[1], eye[2]), (math.radians(6), 0, s * math.radians(44))))
        t = np.linspace(0, TAU, 12)
        lid = np.stack([np.cos(t) * 0.97, -0.34 - 0.06 * np.sin(t), np.sin(t) * 0.93], -1) * look
        tone = lambda q, n: blend(lin("#c9b9a0"), lin("#5b8799"), step(-0.3, 0.3, q[:, 2] / look))  # noqa: E731
        ring = sweep(lid, 0.075 + 0.045 * np.maximum(np.sin(t), -0.3), 4, "skin", caps=(False, False)).paint(tone)
        parts.append(ring.moved((s * eye[0], eye[1], eye[2]), (math.radians(6), 0, s * math.radians(44))))
    slate, warm = "#46708c", "#e09a80"
    ys = np.linspace(-3.4, -1.0, 7)
    dorsal = np.stack([0 * ys, ys, np.interp(ys, [-3.4, -1.0], [4.68, 4.60])], -1)
    parts.append(fin(dorsal, dorsal + np.stack([0 * ys, 1.0 + 0 * ys, 2.0 * np.sin(np.linspace(0.35, 2.9, 7)) ** 0.7], -1), 3, "skin", slate, warm, 0.22, 0.12, 1))
    ys = np.linspace(0.4, 10.2, 15)
    low = np.interp(ys, FISH["ys"], np.array(FISH["middle"]) - np.array(FISH["down"]))
    anal = np.stack([0 * ys, ys, low + 0.15], -1)
    parts.append(fin(anal, anal + np.stack([0 * ys, 0.65 + 0 * ys, -1.45 * np.sin(np.linspace(0.25, 2.75, 15)) ** 0.6], -1), 3, "skin", "#8d8f92", warm, 0.18, 0.12, 2))
    a = np.linspace(-1.25, 1.25, 13)
    root = np.stack([0 * a, 9.9 + 0.3 * np.cos(a), 3.05 + 0.60 * np.sin(a) / math.sin(1.25)], -1)
    edge = np.stack([0 * a, 9.75 + 2.45 * np.cos(a * 0.88) ** 0.6, 3.05 + 2.75 * np.sin(a) / math.sin(1.25)], -1)
    parts.append(fin(root, edge, 4, "skin", slate, warm, 0.26, 0.12, 3))
    for s in (-1, 1):
        t = np.linspace(0, 1, 7)
        root = np.stack([s * (2.50 + 0 * t), -6.4 + 1.1 * t, 1.25 - 0.10 * t], -1)
        edge = np.stack([s * (3.6 + 1.75 * np.sin(np.pi * (0.25 + 0.65 * t)) - 0.5 * t), -5.4 + 3.1 * t, 0.75 - 0.25 * t], -1)
        parts.append(fin(root, edge, 3, "skin", slate, warm, 0.26, 0.10, 4 + s, bend=(0, 0, -0.35)))
        t = np.linspace(0, 1, 5)
        root = np.stack([s * (1.25 + 0 * t), -0.6 + 0.8 * t, 0.95 + 0.05 * t], -1)
        edge = np.stack([s * (1.7 + 0.8 * np.sin(np.pi * (0.2 + 0.7 * t))), 0.2 + 1.7 * t, 0.35 + 0 * t], -1)
        parts.append(fin(root, edge, 3, "skin", "#8d8f92", warm, 0.18, 0.10, 8 + s))
        whisker = curve([(s * 2.05, -10.95, 2.30), (s * 3.1, -12.0, 2.65), (s * 4.5, -11.6, 2.75), (s * 5.4, -9.6, 2.05), (s * 5.55, -7.0, 1.75), (s * 5.0, -4.8, 2.25)], 13)
        parts.append(sweep(whisker, np.linspace(0.25, 0.05, 13), 6, "skin", caps=(False, True)).paint(lambda q, m: ramp(q[:, 1], (-12, "#e0a096"), (-8, "#7d7f92"), (-4.8, "#3c5a78"))))
        short = curve([(s * 1.5, -11.0, 3.05), (s * 1.9, -11.9, 3.45), (s * 2.5, -12.2, 3.5), (s * 2.9, -12.0, 3.25)], 5)
        parts.append(sweep(short, np.linspace(0.13, 0.035, 5), 4, "skin", caps=(False, True)).paint("#b8959c"))
    obj = occlude(merge(parts), 0.7, 2.0, 24).object("catfish")
    clay = Clay((-3.4, -13.0, -0.8), (3.4, -6.4, 2.6), 0.07)
    clay.add(shape, 0.05)
    clay.add(ball((0, -9.7, 0.95), (2.7, 2.75, 0.85)), 0.25)
    clay.keep(high=1.72, k=0.1)
    clay.cut(block((0, -3.4, 1.0), (9, 8.2, 6), 0.4), 0.2)
    corners = [ball((s * 2.0, -7.95, 1.50), (0.62, 0.68, 0.62)) for s in (-1, 1)]
    for corner in corners:  # round corners at the hinge: they stay in place while the jaw turns
        clay.add(corner, 0.2)
    clay.cut(ball((0, -9.9, 1.75), (1.92, 2.25, 0.62)), 0.12)
    low = [(2.50 * math.sin(a), -9.35 - 2.50 * math.cos(a), 1.62 - 0.10 * math.cos(a)) for a in np.linspace(-1.62, 1.62, 17)]
    clay.add(path(low, [0.18 + 0.16 * math.cos(a * 0.85) for a in np.linspace(-1.62, 1.62, 17)]), 0.14)
    clay.add(ball((0, -9.7, 1.12), (1.05, 1.75, 0.34)), 0.12)
    clay.cut(cone((0, -11.2, 1.42), (0, -8.9, 1.46), 0.06, 0.06), 0.08)
    jaw = clay.body(3)
    ridge2 = jaw.ridges(26)
    bowl, tongue, lips2 = ball((0, -9.9, 1.75), (2.0, 2.32, 0.70)), ball((0, -9.7, 1.12), (1.10, 1.80, 0.40)), path(low, [0.38] * len(low))

    def jaw_color(p, n):
        c = _fish_paint(p, n, ridge2)
        c = blend(c, ramp(p[:, 1], (-11.8, "#c9607c"), (-8.0, "#6a2850")), step(0.10, -0.08, bowl.at(p)))
        c = blend(c, lin("#ff8f9c"), step(0.08, -0.06, tongue.at(p)) * step(0.0, 0.4, n[:, 2]))
        c = blend(c, lin("#d99a94"), 0.8 * step(0.08, -0.10, lips2.at(p)))
        near = np.minimum(corners[0].at(p), corners[1].at(p))
        return blend(c, lin("#c97f86"), step(0.20, 0.0, near) * step(0.9, 1.2, p[:, 2]))

    jaw.paint(jaw_color)
    parts = [jaw.reduce(480, "skin", symmetric=True)]
    for s in (-1, 1):
        for x, y, long in ((0.62, -11.35, 1.5), (1.35, -10.75, 1.9)):
            line = curve([(s * x, y, 0.92), (s * x * 1.1, y - 0.25, 0.35), (s * x * 1.25, y + 0.1, 0.92 - long * 0.75), (s * x * 1.35, y + 0.6, 0.92 - long)], 5)
            parts.append(sweep(line, np.linspace(0.12, 0.03, 5), 4, "skin", caps=(False, True)).paint(lambda q, m: ramp(q[:, 2], (-1.0, "#6d7f92"), (0.9, "#e0c0a4"))))
    chin = merge(parts).moved(matrix=Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(17), 4, "X") @ Matrix.Translation(-hinge))
    child = occlude(chin, 0.7, 1.6, 24).object("catfish_jaw", tuple(hinge))
    child.parent = obj
    return obj


# ================================================================================ dragonfly


@asset(700)
def dragonfly():
    """Slim and jewelled, with goggle eyes and glassy wings; along Y, head towards -Y."""
    teal, deep, gold = "#19c8c0", "#1a5fa8", "#ffd35a"
    parts, ys, rs, tones = [], [], [], []
    z = lambda y: 0.32 + 0.05 * np.sin((np.asarray(y) + 1) * 2.2)  # noqa: E731
    y0, count = -0.02, 7
    for k in range(count):
        long = 0.154
        a, r = y0 + k * long, 0.075 - 0.028 * math.sin(k / count * np.pi) + (0.012 if k > 5 else 0)
        ys += [a + 0.008, a + long * 0.55]
        rs += [r * 0.74, r]
        tones += [lin(gold) * 0.8, lin(teal) if k % 2 else lin(deep) * 1.3]
    ys.append(1.09)
    rs.append(0.022)
    tones.append(lin(deep))
    line = np.stack([np.zeros(len(ys)), ys, z(ys)], -1)
    parts.append(sweep(line, rs, 5, "skin", np.array(tones)[:, None].repeat(5, 1), caps=(False, True)))
    for s in (-1, 1):
        tail = curve([(s * 0.012, 1.06, z(1.06)), (s * 0.05, 1.13, z(1.1) + 0.02), (s * 0.03, 1.20, z(1.1) + 0.01)], 3)
        parts.append(sweep(tail, [0.018, 0.016, 0.004], 3, "skin", caps=(False, False)).paint(deep))
    clay = Clay((-0.32, -0.95, 0.0), (0.32, 0.15, 0.7), 0.013)
    clay.add(ball((0, -0.40, 0.33), (0.175, 0.29, 0.195), (0.12, 0, 0)), 0.03)
    clay.add(ball((0, -0.16, 0.33), (0.115, 0.20, 0.13)), 0.08)
    clay.add(ball((0, -0.56, 0.35), (0.12, 0.13, 0.13)), 0.05)
    clay.add(ball((0, -0.735, 0.335), (0.145, 0.125, 0.130)), 0.03)
    clay.add(ball((0, -0.835, 0.285), (0.085, 0.060, 0.065)), 0.03)
    body = clay.body(2)

    def color(p, n):
        c = ramp(p[:, 2], (0.14, "#f7e6a0"), (0.24, teal), (0.38, deep), (0.52, "#3a3f9f"))
        stripe = np.sin((p[:, 1] + 0.25 * p[:, 2]) * 34)
        c = blend(c, lin(gold), 0.8 * step(0.3, 0.8, stripe) * step(-0.60, -0.55, p[:, 1]) * step(0.46, 0.36, p[:, 2]) * step(-0.12, -0.2, p[:, 1]))
        return blend(c, lin("#a8f0c8"), step(-0.60, -0.68, p[:, 1]) * step(0.38, 0.28, p[:, 2]))

    parts.append(body.paint(color).reduce(150, "skin", symmetric=True))
    for s in (-1, 1):
        ball_ = orb((0, 0, 0), 0.128, "eye", "#ffffff", 9, 7)
        ball_.paint(lambda p, n: ramp(p[:, 2], (-0.12, "#2a0f4f"), (0.0, "#7a2fd0"), (0.10, "#ff6ad0")))
        parts.append(ball_.moved((s * 0.108, -0.765, 0.395), (0, 0, 0), (0.92, 1.0, 1.12)))
        d = np.array((s * 0.30, -0.78, 0.55))
        d /= np.linalg.norm(d)
        parts.append(orb(np.array((s * 0.108, -0.765, 0.395)) + d * 0.122, 0.026, "glow", "#ffffff", 4, 3))
        for y, reach in ((-0.50, -0.16), (-0.38, 0.02), (-0.26, 0.20)):
            leg = [(s * 0.09, y, 0.20), (s * 0.24, y + reach * 0.5, 0.19), (s * 0.27, y + reach, 0.02)]
            parts.append(sweep(leg, [0.020, 0.017, 0.010], 3, "skin", caps=(False, False)).paint("#2c2f6a"))
    obj = occlude(merge(parts), 0.55, 0.3, 24).object("dragonfly")

    def wing(y, long, wide, sweep_, seed):
        """Both wings of a pair; the root is at the origin of the child."""
        halves = []
        for s in (-1, 1):
            u = np.array((0, 0.15, 0.34, 0.54, 0.72, 0.87, 0.96, 1.0))
            front = np.stack([u * long, u * sweep_ - 0.03 - 0.05 * np.sin(u * np.pi), 0.05 * np.sin(u * 2.2)], -1)
            w = wide * np.array((0.28, 0.70, 0.94, 1.0, 0.96, 0.78, 0.50, 0.12))
            rows = np.stack([front, front + np.stack([0 * u, w * 0.42, 0.012 + 0 * u], -1), front + np.stack([0 * u, w, -0.006 + 0 * u], -1)])
            c = np.stack([ramp(u, (0, "#3fb8d8"), (0.5, "#a4ecff"), (1, "#8f7bff")), ramp(u, (0, "#8fe0f0"), (0.5, "#e6ffff"), (1, "#c9a8ff")), ramp(u, (0, "#6fd0e8"), (0.5, "#b4f2ff"), (1, "#b48cff"))])
            c[0, 5], c[1, 5] = lin("#2f3fb0"), lin("#7f7fe8")
            c[:, 2::2] *= 0.86
            halves.append(lattice(rows, "petal", False, 180, c * 0.62).facing((0, 0, 1)).moved(scale=(s, 1, 1)))
        return merge(halves)

    for name, y, h, long, wide, sweep_ in (("dragonfly_wings_a", -0.46, 0.50, 1.22, 0.30, -0.16), ("dragonfly_wings_b", -0.28, 0.485, 1.12, 0.38, 0.14)):
        child = wing(y, long, wide, sweep_, 1).object(name)
        child.location = (0, y, h)
        child.parent = obj
    return obj

# ==================================================================================== plants


# Vertex colours are multiplied by the leaf atlas (2.1 x its colour): this takes the green out again.
LEAF_TINT = np.array((0.86, 0.99, 0.39))
# A strip inside the reed blades of the atlas that is opaque from end to end: lower end, upper end.
REED = np.array(((0.6302, 0.2739), (0.6201, 0.4414)))


def _blade(foot, high, lean, turn, width, tones, bend=1.0, kink=None, rows=6):
    """One reed leaf with a keel: rises, bows over to `turn` and ends in a point.

    Real geometry with the material `leaf`, so that it sways in the wind and has the fibres of the atlas.
    """
    t = np.linspace(0, 1, rows)
    out = np.array((math.cos(turn), math.sin(turn), 0))
    reach = lean * high * (0.35 * t + 0.65 * t ** (1 + bend))
    rise = high * (t - 0.30 * lean * t**3)
    if kink:
        over = np.maximum(t - kink, 0)
        rise, reach = rise - over * high * 1.5, reach + over * high * 0.45
    line = np.asarray(foot, float) + out * reach[:, None] + np.array((0, 0, 1)) * rise[:, None]
    size = width * np.interp(t, (0, 0.12, 0.45, 0.8, 1), (0.55, 0.85, 1.0, 0.62, 0.02))
    side = np.cross(out, (0, 0, 1))
    tangent, _, _ = frames(line)
    up = np.cross(np.tile(side, (rows, 1)), tangent)
    across = np.array((-1.0, 0.0, 1.0))[None, :, None]
    fold = np.array((0.16, -0.26, 0.16))[None, :, None]
    points = line[:, None] + (side[None, None] * across + up[:, None] * fold) * size[:, None, None]
    c = np.repeat(ramp(t, *tones)[:, None], 3, 1) * np.array((1.0, 0.70, 1.0))[None, :, None] / LEAF_TINT
    uv = REED[0] + (REED[1] - REED[0]) * t[:, None, None] + across * np.array((0.0030, 0.0))
    return lattice(points, "leaf", False, 180, np.clip(c, 0, 1), uv=uv).facing((*out[:2], 1.2))


GREEN = ((0, "#4a7a3c"), (0.3, "#7bb04c"), (0.75, "#b0d060"), (1, "#e6de80"))
DRY = ((0, "#7a6238"), (0.4, "#b89a54"), (1, "#ecd290"))
COOL = ((0, "#2f6a50"), (0.4, "#4f9f6c"), (0.8, "#8cc86c"), (1, "#cfe28a"))


def _cattail(foot, high, lean, turn, size):
    """A stalk with a velvety brown head and a spike; `bark` sways together with the leaves."""
    out = np.array((math.cos(turn), math.sin(turn), 0))
    at = lambda t: np.asarray(foot, float) + out * lean * high * t**1.7 + np.array((0, 0, high * t))  # noqa: E731
    neck, long = 0.76, 0.17 * high / 6 + 0.09
    stalk = np.stack([at(t) for t in (0, 0.35, 0.62, neck + 0.02)])
    parts = [sweep(stalk, np.array((0.065, 0.055, 0.045, 0.040)) * size, 3, "bark", caps=(False, False)).paint(lambda p, n: ramp(p[:, 2] / high, (0, "#5a7a42"), (0.6, "#a8bf62")))]
    d = at(neck + 0.02) - at(neck)
    d /= np.linalg.norm(d)
    base, head = at(neck), long * high
    ts, rs = np.array((0.0, 0.05, 0.30, 0.80, 0.97, 1.0)), np.array((0.02, 0.13, 0.158, 0.148, 0.10, 0.025))
    tones = np.stack([np.tile(lin(c), (7, 1)) for c in ("#6f3e20", "#8a4f2a", "#a5623a", "#bd7a48", "#d39a62", "#d39a62")])
    parts.append(sweep(base + d * head * ts[:, None], rs * size, 7, "bark", tones, caps=(False, False)))
    tip = base + d * head
    parts.append(sweep([tip - d * 0.03, tip + d * 0.42 * size], [0.034 * size, 0.008], 3, "bark", caps=(False, False)).paint("#ecd48a"))
    return merge(parts)


def _reeds(name, seed, high, spread, blades, tails, size=1.0):
    rng = np.random.default_rng(seed)
    parts = []
    for k in range(blades):
        a = k * 2.39996 + rng.uniform(-0.3, 0.3)
        r = spread * math.sqrt((k + 0.4) / blades)
        foot = (math.cos(a) * r, math.sin(a) * r, -0.35)
        tall = high * rng.uniform(0.62, 1.0) * (1 - 0.25 * r / spread) * 0.98
        tones = DRY if k % 6 == 5 else COOL if k % 3 == 1 else GREEN
        kink = 0.62 if k % 7 == 4 else None
        parts.append(_blade(foot, tall, rng.uniform(0.12, 0.46), a + rng.uniform(-0.7, 0.7), 0.165 * size * rng.uniform(0.85, 1.2), tones, rng.uniform(0.8, 2.0), kink))
    for x, y, tall, lean, turn in tails:
        parts.append(_cattail((x, y, -0.35), tall + 0.35, lean, turn, size))
    return occlude(merge(parts), 0.7, 1.4, 24, ground=0.0).object(name)


@asset(600)
def reeds_a():
    return _reeds("reeds_a", 4, 5.0, 0.55, 18, [(0.10, 0.05, 4.66, 0.06, 0.5), (-0.28, -0.10, 3.80, 0.12, 3.4)])


@asset(600)
def reeds_b():
    return _reeds("reeds_b", 9, 6.4, 0.80, 15, [(0.15, 0.0, 5.90, 0.05, 1.0), (-0.35, 0.15, 4.75, 0.10, 2.8), (0.30, -0.35, 4.1, 0.14, 5.4)], 1.15)


@asset(600)
def reeds_c():
    return _reeds("reeds_c", 15, 7.6, 1.05, 15, [(0.0, 0.1, 7.07, 0.04, 0.8), (-0.5, -0.1, 5.8, 0.09, 3.3), (0.5, -0.3, 5.0, 0.12, 5.7)], 1.3)


def _pad(radius, columns, seed, notch=0.17, lift=0.13, turn=0.0, at=(0, 0, 0), tilt=(0, 0), fine=False, tones=("#2f8a52", "#66b857", "#c4e07c", "#a8566e")):
    """A lily leaf: notch, pale veins, turned-up wavy rim with a rosy edge that dips into the water."""
    n = columns | 1
    a = np.linspace(notch, TAU - notch, n)
    wave = around(a, 5, seed) * 0.5 + np.sin(a * 3 + seed) * 0.4
    vein = np.arange(n) % 2 == 1
    near = np.minimum(a - notch, TAU - notch - a)
    edge = radius * (1 + 0.035 * around(a, 7, seed + 2)) * (1 - 0.13 * np.exp(-((near / 0.15) ** 2)))
    dark, light, bright, rose = (lin(t) for t in tones)
    cloud = (1 + 0.24 * around(a, 6, seed + 4))[:, None]
    high = lambda s: lift * radius / 2 * (0.12 + 0.88 * s**5) * (1 + 0.6 * wave * s**2)  # noqa: E731
    points, colors = [np.zeros((n, 3)) + np.array((0.05 * radius, 0, 0.03))], [np.tile(bright, (n, 1))]
    for s in ((0.55, 0.90, 1.0) if fine else (0.72, 1.0)):
        points.append(np.stack([np.cos(a) * edge * s, np.sin(a) * edge * s, high(s)], -1))
        body = blend(dark, light, np.full(n, 0.10 + 0.60 * s)) * cloud
        ray = blend(body, bright, np.where(vein, 0.80 * (1.15 - s * 0.6), 0.0))
        colors.append(blend(ray, rose, np.full(n, 0.0 if s < 0.95 else 0.45)))
    points.append(np.stack([np.cos(a) * edge * 0.985, np.sin(a) * edge * 0.985, np.full(n, -0.09)], -1))
    colors.append(np.tile(rose * 0.65, (n, 1)))
    p = np.stack(points)
    part = lattice(p, "skin", False, 62, np.clip(np.stack(colors), 0, 1)).facing((0, 0, 1))
    sides = []
    for j, d in ((0, 1), (n - 1, -1)):
        q = p[:-1, j]
        sides.append(lattice(np.stack([q, q * np.array((1, 1, 0)) - np.array((0, 0, 0.08))]), "skin", False, 60).facing((0, -d, 0)).paint(rose * 0.6))
    return merge(part, sides).moved(at, (*tilt, turn))


@asset(300, pitch=32)
def lilypad_a():
    return occlude(_pad(1.75, 39, 3, turn=-2.0, fine=True), 0.4, 0.5, 24).object("lilypad_a")


@asset(300, pitch=32)
def lilypad_b():
    parts = [
        _pad(1.55, 23, 5, turn=-0.6, at=(-0.95, -0.35, 0)),
        _pad(1.20, 19, 8, turn=2.4, at=(1.35, 0.55, 0.02), tilt=(0.03, -0.04), tones=("#4a9a48", "#93c853", "#e0ec92", "#b8606c")),
        _pad(0.85, 13, 11, turn=0.7, at=(0.62, -1.42, 0.03), tilt=(-0.05, 0.05), tones=("#2f7a5c", "#55ae72", "#bfe39a", "#95506f")),
    ]
    return occlude(merge(parts), 0.4, 0.6, 24).object("lilypad_b")


def _snail(scale=1.0):
    """A little snail with a crisp spiral on its round house, looking along -Y."""
    at, wide, half = np.array((0.0, 0.22, 0.60)), 0.47, 0.29
    house = orb((0, 0, 0), 1.0, "skin", "#ffffff", 8, 5).moved(at, (0, np.pi / 2, 0), (wide, wide, half))
    house.paint(lambda p, n: ramp(np.hypot(p[:, 1] - at[1], p[:, 2] - at[2]) / wide, (0, "#ffe2a0"), (0.6, "#ffb45c"), (1, "#e0703f")))
    parts = [house]
    t = np.linspace(0, 1, 11)
    turn, r = -1.9 - t * TAU * 1.35, 0.90 * (1 - t) ** 0.85 + 0.05
    for s in (-1, 1):
        rows = []
        for q in (r + 0.075 * (1.1 - t), r - 0.075 * (1.1 - t)):
            q = np.clip(q, 0.0, 0.985)
            rows.append(at + 1.035 * np.stack([s * half * np.sqrt(1 - q**2), wide * q * np.cos(turn), wide * q * np.sin(turn)], -1))
        parts.append(lattice(np.stack(rows), "skin").facing((s, 0, 0)).paint("#a8402f"))
    foot = [(-0.72, 0.12, 0.20), (-0.30, 0.19, 0.17), (0.35, 0.16, 0.11), (0.88, 0.02, 0.02)]
    rings = np.array([[(x * w, y, z * h) for x, z in ((-1.1, 0), (-0.62, 0.95), (0.62, 0.95), (1.1, 0))] for y, w, h in foot])
    parts.append(lattice(rings, "skin").facing((0, 0, 1)).paint(lambda p, n: ramp(p[:, 1], (-0.9, "#ffe2ad"), (0.8, "#d9a56c"))))
    parts.append(orb((0, -0.76, 0.25), 0.19, "skin", "#ffe2ad", 6, 5))
    for s in (-1, 1):
        parts.append(sweep([(s * 0.06, -0.80, 0.34), (s * 0.13, -0.92, 0.60)], [0.036, 0.026], 3, "skin", caps=(False, False)).paint("#ffe2ad"))
        parts.append(orb((s * 0.135, -0.925, 0.64), 0.075, "eye", "#1a1020", 4, 3))
    return merge(parts).moved(scale=scale)

@asset(300, pitch=28)
def lilypad_c():
    pad = _pad(2.35, 23, 13, turn=-1.1, tones=("#388a50", "#74bd58", "#d6ea88", "#b05a72"))
    snail = _snail(1.0).moved((-0.45, -0.05, 0.05), (0, 0, 0.55))
    return occlude(merge(pad, snail), 0.5, 0.6, 24).object("lilypad_c")

def _petal(long, wide, cup, tilt, turn, tones, base=0.10, curl=0.0, high=0.0, rows=(0.0, 0.28, 0.60, 0.86, 1.0)):
    """A cupped petal with thickness. `tilt` 0 stands upright, pi/2 lies flat."""
    s = np.array(rows)
    outline = curve([(0, 0.30), (0.28, 0.82), (0.60, 1.0), (0.86, 0.62), (1, 0.0)], 60)
    w = wide * np.maximum(np.interp(s, outline[:, 0], outline[:, 1]), 0) / 2
    bow = np.sin(s * np.pi) * cup * long * 0.35 - curl * s**3 * long
    inner, outer = [], []
    for d, sink in ((inner, 1.0), (outer, 1.0)):
        extra = 0.0 if d is inner else -0.055 * long * np.sin(np.minimum(s * 1.05, 1) * np.pi) ** 0.7
        dish = -cup * w * 0.85 + extra
        d.append(np.stack([np.stack([-w, -bow, s * long], -1), np.stack([0 * w, -bow + dish, s * long], -1), np.stack([w, -bow, s * long], -1)], 1))
    c0, c1, c2 = (lin(t) for t in tones)
    col = np.array([np.interp(s, (0, 0.55, 1), (c0[k], c1[k], c2[k])) for k in range(3)]).T
    inside = np.stack([col, np.clip(col * 1.12, 0, 1), col], 1)
    outside = np.stack([col, col * 0.86, col], 1)
    parts = [lattice(inner[0], "petal", False, 180, inside).facing((0, 1, 0.2)), lattice(outer[0], "petal", False, 180, outside).facing((0, -1, -0.2))]
    part = merge(parts).smooth(140)
    m = Matrix.Rotation(turn, 4, "Z") @ Matrix.Translation((0, -base, high)) @ Matrix.Rotation(tilt, 4, "X")
    return part.moved(matrix=m)


@asset(900, pitch=30)
def lotus_a():
    """Open lotus: four whorls of petals around a glowing heart."""
    rng = np.random.default_rng(6)
    parts = []
    whorls = [
        (8, 0.98, 0.56, 0.42, 82, 0.0, 0.00, ("#ffd9e6", "#ff9fd0", "#e85fae")),
        (8, 0.92, 0.54, 0.50, 58, 0.39, 0.03, ("#ffe6ea", "#ffb0d8", "#f06fb8")),
        (7, 0.80, 0.48, 0.55, 36, 0.1, 0.06, ("#fff2e4", "#ffc4e0", "#f583c4")),
        (5, 0.60, 0.38, 0.60, 17, 0.5, 0.09, ("#fff6dc", "#ffd6e8", "#f99fd0")),
    ]
    for count, long, wide, cup, tilt, start, high, tones in whorls:
        for k in range(count):
            a = start + k / count * TAU + rng.uniform(-0.05, 0.05)
            t = math.radians(tilt + rng.uniform(-4, 4))
            parts.append(_petal(long * rng.uniform(0.94, 1.04), wide, cup, t, a, tones, 0.10, 0.06, high + 0.05))
    heart = turned_shape([(0.09, 0.08), (0.155, 0.27), (0.15, 0.31), (0.0, 0.325)], 9, "glow", ("#ff9a3c", "#ffd35a", "#fff0a0", "#ffe07a"), 60)
    parts.append(heart)
    for k in range(9):
        a = k / 9 * TAU
        foot, head = np.array((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.12)), np.array((math.cos(a) * 0.25, math.sin(a) * 0.25, 0.36))
        parts.append(sweep([foot, head], [0.012, 0.030], 3, "glow", caps=(False, True)).paint("#ffc04a"))
    return occlude(merge(parts).moved(scale=0.85), 0.55, 0.4, 26, ground=0.0).object("lotus_a")


@asset(900)
def lotus_b():
    """A bud about to open, light shining out of its tip."""
    parts = []
    stem = sweep(curve([(0.05, 0, -0.25), (0.0, 0.02, 0.05), (-0.02, 0, 0.30)], 4), [0.075, 0.07, 0.065, 0.085], 6, "skin", caps=(False, False))
    parts.append(stem.paint(lambda p, n: ramp(p[:, 2], (-0.25, "#3f6a4a"), (0.3, "#8fbf6a"))))
    whorls = [
        (4, 0.52, 0.40, 0.75, 26, 0.4, 0.27, ("#4f8f4f", "#86b860", "#c9d88a")),
        (5, 0.86, 0.50, 0.85, 13, 0.0, 0.29, ("#ffd3e4", "#ff8fc8", "#d94a9c")),
        (5, 0.95, 0.48, 0.80, 7, 0.63, 0.30, ("#ffe0ea", "#ffa6d4", "#e85fae")),
        (4, 0.92, 0.40, 0.70, 3, 0.2, 0.31, ("#fff0e0", "#ffc0de", "#f27cc0")),
    ]
    for count, long, wide, cup, tilt, start, high, tones in whorls:
        for k in range(count):
            parts.append(_petal(long, wide, cup, math.radians(tilt), start + k / count * TAU, tones, 0.085, -0.05 if tilt < 20 else 0.12, high, (0, 0.17, 0.36, 0.56, 0.75, 0.90, 1)))
    parts.append(orb((0, 0, 0.98), 0.075, "glow", "#ffe07a", 7, 5, 2.0))
    return occlude(merge(parts), 0.55, 0.4, 26, ground=0.0).object("lotus_b")


# ==================================================================================== stones


def _pebble(name, seed, lumps, tris, cell, moss):
    """Smooth river stones: wet and dark below, sleek above, cushions of moss on top."""
    r = max(math.hypot(c[0], c[1]) + max(e) for c, e, _ in lumps) + 0.2
    clay = Clay((-r, -r, -0.35), (r, r, max(c[2] + e[2] for c, e, _ in lumps) + 0.3), cell)
    for c, e, turn in lumps:
        clay.add(ball(c, e, turn), 0.10)
    body = clay.keep(low=-0.15, k=0.05).body(3)
    size = (body.v.max(0) - body.v.min(0)).max()
    body.push(size * 0.018 * fnoise(body.v, 2.4 / size, 3, seed))
    top = body.v[:, 2].max()
    green = step(0.42, 0.85, body.normals()[:, 2] + 0.45 * fnoise(body.v, 2.6 / size, 3, seed + 6)) * step(0.35 * top, 0.7 * top, body.v[:, 2]) * moss
    body.push(green * size * 0.022 * (1 + 0.7 * fnoise(body.v, 9 / size, 2, seed + 8)))
    ridge = body.ridges(30)

    def color(p, n):
        q = p + 0.3 * np.stack([fnoise(p, 1.0, 2, seed + k) for k in range(3)], -1)
        c = blend(lin("#6f7ea6"), lin("#8f9cc0"), 0.5 + 0.9 * fnoise(q, 1.4 / size * 2, 3, seed + 3))
        c = blend(c, lin("#8c7fa8"), 0.6 * step(0.1, 0.6, fnoise(q, 1.0 / size * 2, 3, seed + 9)))
        vein = np.abs(fnoise(q, 1.5 / size * 2, 2, seed + 12))
        c = blend(c, lin("#c4cde4"), 0.6 * step(0.055, 0.0, vein))
        c = blend(c, lin("#c9d4f0"), 0.5 * step(0.1, 0.9, ridge))
        c = blend(c, lin("#3a4468"), 0.7 * step(0.1, 0.9, -ridge))
        c = blend(c, lin("#3c4a5c"), 0.75 * step(0.34 * top, 0.10 * top, p[:, 2] + 0.10 * top * fnoise(p, 2, 2, seed + 1)))
        fuzz = blend(lin("#4f8a44"), lin("#a4cf62"), 0.5 + 0.9 * fnoise(p, 5 / size * 2, 2, seed + 15))
        return blend(c, fuzz, green)

    part = body.paint(color).reduce(tris, "rock")
    part.box_mapped()
    return occlude(part, 0.7, size * 0.3, 28, ground=0.0).object(name)


@asset(350)
def stone_a():
    lumps = [((-0.08, 0.02, 0.36), (0.92, 0.74, 0.52), (0, 0.10, 0.3)), ((0.72, -0.36, 0.12), (0.34, 0.30, 0.24), (0, 0, 0.5))]
    return _pebble("stone_a", 3, lumps, 340, 0.03, 1.0)


@asset(350)
def stone_b():
    lumps = [((-0.30, 0.10, 0.62), (1.35, 1.10, 0.98), (0.05, -0.14, 0.2)), ((1.05, -0.35, 0.34), (0.74, 0.66, 0.56), (0, 0.1, 0.6)), ((-1.0, -0.95, 0.12), (0.42, 0.36, 0.28), (0, 0, 0.2))]
    return _pebble("stone_b", 8, lumps, 345, 0.05, 1.0)

# Opaque part of some cells of the leaf atlas (tools/source/leaves.json, "tight"; V points up).
CELLS = {
    "fern": (0.0400, 0.2539, 0.2100, 0.4961),
    "grass": (0.2554, 0.2700, 0.4937, 0.4800),
    "ivy": (0.7539, 0.2539, 0.9961, 0.4961),
    "bush": (0.0044, 0.0039, 0.2461, 0.2461),
    "clover": (0.5039, 0.0039, 0.7461, 0.2461),
}


def card(kind, high, tone="#b4c98e", bend=0.0, sink=0.05):
    """A leaf card standing on the origin and facing -Y; with `bend` it bows towards the viewer."""
    u0, v0, u1, v1 = CELLS[kind]
    s = np.linspace(0, 1, 3 if bend else 2)[:, None]
    x = np.array(((-1.0, 1.0),)) * high * (u1 - u0) / (v1 - v0) / 2
    p = np.stack(np.broadcast_arrays(x, -bend * high * s**2, high * (s - 0.3 * bend * s**2) - sink), -1)
    uv = np.stack(np.broadcast_arrays(np.array(((u0, u1),)), v0 + (v1 - v0) * s), -1)
    c = np.broadcast_to((lin(tone) * (0.60 + 0.55 * s))[:, None], (len(s), 2, 3))
    part = lattice(p, "leaf", False, 180, np.clip(c, 0, 1), uv=uv).facing((0, -1, 0))
    part.n = part.n * 0.55 + np.array((0, 0, 0.8))  # shaded like a soft clump, not like a sheet of paper
    part.n /= np.linalg.norm(part.n, axis=-1, keepdims=True)
    return part


def tuft(kind, high, at, seed, count=2, tone="#b4c98e", bend=0.25, lean=0.15):
    """A few cards crossing each other."""
    rng = np.random.default_rng(seed)
    turn = rng.uniform(0, np.pi)
    return merge([card(kind, high * rng.uniform(0.85, 1.1), tone, bend).moved(at, (lean, 0, turn + k * TAU / count + rng.uniform(-0.3, 0.3))) for k in range(count)])


# ===================================================================================== wood


def _bark_paint(p, n, ridge, seed, along=(0.25, 1.6, 1.6), low="#4a3240", mid="#7d5a48", high="#a98662"):
    """Furrowed bark: violet-brown in the cracks, warm and pale on the ridges, lichen here and there."""
    run = fnoise(p * np.array(along), 1.6, 3, seed)
    c = blend(lin(mid), lin(high), step(-0.1, 0.6, run))
    c = blend(c, lin("#6a5470"), 0.6 * step(0.05, 0.6, fnoise(p, 0.7, 3, seed + 3)))
    c = blend(c, lin("#9db08a"), 0.55 * step(0.22, 0.6, fnoise(p, 1.3, 3, seed + 7)))
    c = blend(c, lin("#d3b48a"), 0.6 * step(0.1, 0.9, ridge))
    return blend(c, lin(low), 0.85 * step(0.05, 0.8, -ridge))


def _moss(clay, height, thick, tris, seed, lobes=1.5, cell_smooth=2, floor=None):
    """A crisp cushion of moss over the upper side of whatever is in the clay.

    `height(x, y)` is the level above which it grows; its edge hangs down in lobes.
    """
    x, y, z = (a.reshape(s) for a, s in zip(clay.axes, ((-1, 1, 1), (1, -1, 1), (1, 1, -1))))
    gx, gy = np.meshgrid(clay.axes[0], clay.axes[1], indexing="ij")
    flat = np.stack([gx.ravel(), gy.ravel(), np.zeros(gx.size)], -1)
    edge = height(gx, gy) + 0.42 * lobes * fnoise(flat, 1.1 / lobes, 2, seed).reshape(gx.shape)
    moss = Clay(clay.lo, clay.lo + 1, clay.cell)
    moss.axes = clay.axes
    puff = thick * (1 + 0.55 * fnoise(flat, 1.7, 2, seed + 4).reshape(gx.shape))
    moss.d = smax(clay.d - puff[..., None], (edge[..., None] - z) * 0.8, 0.10).astype(np.float32)
    moss.d = smax(moss.d, -(clay.d + 0.12), 0.02)
    if floor is not None:
        moss.d = np.maximum(moss.d, floor - z)
    body = moss.body(cell_smooth)
    ridge = body.ridges(20)

    def color(p, n):
        c = blend(lin("#4c8a3f"), lin("#93c455"), step(-0.2, 0.9, n[:, 2]) * 0.75 + 0.5 * fnoise(p, 1.8, 3, seed + 9))
        c = blend(c, lin("#d3e87a"), 0.6 * step(0.15, 0.9, ridge) * step(0.0, 0.6, n[:, 2]))
        return blend(c, lin("#2f5a3f"), 0.7 * step(0.1, 0.9, -ridge))

    # The bark texture, twice as fine, turns the smooth cushion into fibres.
    return body.paint(color).reduce(tris, "bark").box_mapped(scale=2.2)


TINY = ("#8d2f4e", "#d9533f", "#ff7a4a", "#ffb27a", "#ffe6c0", "#e07a4c", "#fff0b0")


def _little(x, y, z, high, wide, seed, tones=TINY, lean=0.12, columns=9, spots=2):
    """A small toadstool for the foot of a log or a post."""
    a = seed * 2.4
    top = (x + math.cos(a) * lean * high, y + math.sin(a) * lean * high, z + high * 0.74)
    profile = [(0, z + high), (0.55 * wide, z + high * 0.93), (0.92 * wide, z + high * 0.76), (wide, z + high * 0.62)]
    places = [(0.35, 0.20, 0.17 * wide), (0.55, 0.62, 0.15 * wide), (0.55, 0.90, 0.12 * wide)][:spots]
    return _toadstool(
        profile, [(x, y, z - 0.08), (x, y, z + high * 0.35), top], [0.30 * wide, 0.22 * wide, 0.19 * wide], tones, ("#b9a08a", "#ecd9bd", "#fff6e4"),
        columns=columns, rows=4, gills=5, sides=5, stem_rows=3, tilt=(0.12 * math.cos(a), 0.12 * math.sin(a)), wave=(0.03 * wide, 2), seed=seed, depth=0.10 * high, spots=places, spot_sides=5,
    )  # fmt: skip


@asset(1200, zoom=1.25)
def log():
    """A fallen giant along X: torn roots at -X, a broken hollow end at +X, moss, shelves, a snag."""
    line = curve([(-7.5, 0.20, 1.35), (-4.0, -0.15, 1.18), (0.0, 0.12, 1.10), (4.0, -0.08, 1.05), (8.2, 0.12, 1.12)], 9)
    radii = [1.42, 1.28, 1.18, 1.14, 1.10, 1.06, 1.03, 1.00, 1.02]
    clay = Clay((-8.7, -2.6, -0.5), (8.7, 2.6, 4.6), 0.085)
    clay.add(path(line, radii), 0.1)
    rng = np.random.default_rng(4)
    for a in (0.35, 1.30, 2.35, 3.30, 4.30, 5.35):
        d = np.array((0, math.cos(a), math.sin(a)))
        root = [np.array((-6.9, 0.15, 1.35)) + d * 0.75, np.array((-7.7, 0.18, 1.35)) + d * 1.35, np.array((-8.2 - rng.uniform(0, 0.2), 0.2, 1.35)) + d * rng.uniform(1.75, 2.15)]
        clay.add(path(root, (0.62, 0.40, 0.15)), 0.28)
    snag = [(1.7, 0.05, 1.7), (2.25, -0.25, 2.65), (3.05, -0.55, 3.75)]
    clay.add(path(snag, (0.50, 0.36, 0.27)), 0.25)
    clay.add(path([(-2.9, 0.6, 1.7), (-3.2, 1.35, 2.25)], (0.36, 0.26)), 0.2)
    clay.add(ball((4.9, -0.95, 1.2), (0.42, 0.24, 0.40)), 0.2)
    clay.cut(ball((4.9, -1.22, 1.2), (0.20, 0.16, 0.20)), 0.08)
    x, y, z = clay.axes[0][:, None, None], clay.axes[1][None, :, None], clay.axes[2][None, None, :]
    gy, gz = np.meshgrid(clay.axes[1], clay.axes[2], indexing="ij")
    torn = 7.35 + 0.55 * around(np.arctan2(gz - 1.1, gy), 9, 3) + 0.35 * np.sin(np.arctan2(gz - 1.1, gy) * 2 + 1)
    clay.d = smax(clay.d, x - torn[None].astype(np.float32), 0.06)
    snapped = 3.72 + 0.35 * fnoise(np.stack([gy.ravel() * 0 + 1, gy.ravel(), gz.ravel()], -1), 3.0, 2, 5).reshape(gy.shape)[0:1, :]
    clay.d = np.where((x > 2.2) & (x < 4.2) & (z > 2.4), smax(clay.d, z - float(snapped.mean()), 0.05), clay.d)
    clay.cut(cone((9.0, 0.12, 1.12), (4.6, -0.05, 1.08), 0.76, 0.60), 0.08)
    clay.cut(ball((-8.55, 0.2, 1.35), (0.75, 0.62, 0.62)), 0.25)
    clay.keep(low=-0.22, k=0.05)
    body = clay.body(2)
    body.push(0.055 * fnoise(body.v * np.array((0.22, 1, 1)), 2.4, 3, 6))
    ridge = body.ridges(24)

    def color(p, n):
        c = _bark_paint(p, n, ridge, 3)
        mid = np.stack([np.interp(p[:, 0], line[:, 0], line[:, k]) for k in (1, 2)], -1)
        off = np.linalg.norm(p[:, 1:] - mid, axis=1)
        inner = step(0.92, 0.80, off) * step(4.2, 5.0, p[:, 0])
        c = blend(c, ramp(p[:, 0], (4.8, "#2a1a26"), (6.3, "#7a4a34"), (7.4, "#dba56a")), inner)
        end = step(0.35, 0.8, n[:, 0]) * step(6.6, 7.0, p[:, 0])
        c = blend(c, lin("#e0b078"), end)
        c = blend(c, lin("#d9a670"), step(3.45, 3.62, p[:, 2]) * step(0.2, 0.7, n[:, 2]))
        c = blend(c, lin("#d0a070"), 0.8 * step(-7.9, -8.15, p[:, 0]) * step(0.9, 0.5, np.linalg.norm(p[:, 1:] - (0.2, 1.35), axis=1)))
        return blend(c, lin("#4a3a4c"), 0.55 * step(0.55, 0.0, p[:, 2]))

    trunk = body.paint(color).reduce(570, "bark")
    middle, facing = trunk.p.mean(1), trunk.n.mean(1)
    off = np.hypot(middle[:, 1] - 0.05, middle[:, 2] - 1.1)
    trunk.m[((middle[:, 0] > 6.6) & (facing[:, 0] > 0.6)) | ((middle[:, 0] > 4.7) & (off < 0.78))] = cave.MATS.index("wood")
    bark_mapped(trunk, [(line, 1.1), (np.array(snag), 0.35)], 3.2)
    trunk.box_mapped("wood")
    moss = _moss(clay, lambda x, y: 1.72 + 0.10 * np.sin(x * 0.9) + 0.9 * step(5.6, 7.4, x) + 0.9 * step(-6.3, -7.6, x) + 3.0 * step(1.0, 0.55, np.hypot((x - 2.45) / 1.15, (y + 0.25) / 0.75)), 0.10, 210, 5)
    parts = [trunk, moss]
    for x, z, wide, deep, seed in ((-1.35, 1.02, 0.78, 0.74, 1), (-0.45, 1.46, 0.60, 0.60, 2), (-2.15, 1.48, 0.50, 0.50, 3)):
        parts.append(shelf(0, 0, wide, deep, 0.20, 8, seed, spots=1, fine=False).moved((x, -1.02 + 0.25 * abs(z - 1.1), z), (0, 0, 0.05)))
    parts.append(_little(5.9, 0.10, 2.05, 0.66, 0.38, 2, columns=8))
    leaves = [tuft("fern", 1.25, (-5.2, 0.25, 2.35), 3, 3, bend=0.5), tuft("fern", 1.0, (0.55, 0.45, 2.05), 5, 2, bend=0.5), tuft("clover", 0.55, (4.3, 0.05, 1.98), 7, 2, "#c4d498")]
    for x, z, high, turn in ((-3.75, 1.95, 1.15, 0.2), (3.45, 1.85, 1.05, -0.25)):
        leaves.append(card("ivy", high, "#a4bd84").moved((x, -1.10, z), (0.12, np.pi + turn, 0)))
    return merge(occlude(merge(parts), 0.75, 1.3, 24, ground=0.0), leaves).object("log")


@asset(700)
def stump():
    """An old stump with a splintered hinge, year rings, moss, and somebody at home in the hollow."""
    clay = Clay((-2.3, -2.2, -0.4), (2.3, 2.2, 3.5), 0.05)
    clay.add(path([(0, 0, -0.3), (0.04, 0, 0.7), (-0.03, 0.05, 1.8), (0.05, 0.05, 3.3)], (1.12, 0.98, 0.88, 0.94)), 0.05)
    rng = np.random.default_rng(8)
    for k, a in enumerate((-2.25, -1.05, -0.15, 0.95, 2.0, 3.05)):
        d, long = np.array((math.cos(a), math.sin(a))), rng.uniform(1.45, 1.95)
        root = [(*d * 0.55, 1.35), (*d * 0.98, 0.70), (*d * 1.30, 0.26), (*d * long, 0.02)]
        clay.add(path(root, (0.40, 0.36, 0.28, 0.13)), 0.20)
    x, y, z = clay.axes[0][:, None, None], clay.axes[1][None, :, None], clay.axes[2][None, None, :]
    top = 2.62 + 0.05 * x
    spire = 0.62 * np.clip(1 - np.abs(np.arctan2(y, x) - 1.9) / 0.75, 0, 1) * (np.sqrt(x * x + y * y) > 0.62) * (0.65 + 0.35 * np.abs(np.sin(np.arctan2(y, x) * 11)))
    clay.d = smax(clay.d, (z - top - spire) * 0.8, 0.04).astype(np.float32)
    clay.cut(ball((0.05, -1.05, 1.62), (0.34, 0.55, 0.44)), 0.10)
    clay.keep(low=-0.2, k=0.05)
    body = clay.body(2)
    body.push(0.06 * fnoise(body.v * np.array((1, 1, 0.2)), 2.4, 3, 6) * step(2.6, 2.3, body.v[:, 2]))
    ridge = body.ridges(24)

    def color(p, n):
        c = _bark_paint(p, n, ridge, 8, (1.6, 1.6, 0.25))
        c = blend(c, lin("#241626"), step(0.40, 0.25, np.sqrt((p[:, 0] - 0.05) ** 2 + ((p[:, 2] - 1.62) / 1.25) ** 2)) * step(-0.80, -0.72, p[:, 1]) * step(-1.4, -1.0, p[:, 1]))
        c = blend(c, lin("#e0b078"), step(2.50, 2.60, p[:, 2]) * np.maximum(step(0.4, 0.8, n[:, 2]), step(2.72, 2.80, p[:, 2])))
        return blend(c, lin("#4a3a4c"), 0.55 * step(0.5, 0.0, p[:, 2]))

    trunk = body.paint(color).reduce(300, "bark")
    bark_mapped(trunk, [([(0, 0, -0.3), (0.02, 0.02, 1.5), (0.05, 0.05, 3.3)], 0.95)], 3.2)
    middle, facing = trunk.p.mean(1), trunk.n.mean(1)
    trunk.m[(middle[:, 2] > 2.66) | ((middle[:, 2] > 2.45) & (facing[:, 2] > 0.6))] = cave.MATS.index("wood")
    trunk.box_mapped("wood")
    parts = [trunk, _moss(clay, lambda x, y: 0.55 + 3.2 * step(1.30, 0.95, np.hypot(x, y)) - 1.35 * step(0.55, 0.85, np.hypot(x, y)) * step(-0.1, 0.5, x + 0.3 * y) * step(1.1, 1.0, np.hypot(x, y)) - 0.15 * x, 0.075, 110, 3, 0.8, floor=-0.1)]
    rings, tones = [], []
    for k, (r, c) in enumerate(((0.80, "#c98f58"), (0.62, "#f0cd96"), (0.44, "#c98f58"), (0.26, "#f0cd96"), (0.0, "#a8703f"))):
        a = np.arange(9) / 9 * TAU
        q = r * (1 + 0.07 * around(a, 4, 5))
        rings.append(np.stack([0.05 + np.cos(a) * q, 0.05 + np.sin(a) * q, 2.665 + 0.05 * np.cos(a) * q], -1))
        tones.append(np.tile(lin(c), (9, 1)))
    parts.append(lattice(np.stack(rings), "wood", True, 180, np.stack(tones)).facing((0, 0, 1)))
    for s in (-1, 1):
        parts.append(orb((0.05 + s * 0.115, -0.80, 1.66), 0.085, "glow", "#ffe27a", 6, 4))
        parts.append(orb((0.05 + s * 0.115, -0.875, 1.66), 0.036, "eye", "#120a18", 4, 3))
    parts.append(_little(1.05, -1.22, 0.05, 0.80, 0.42, 3, spots=2, columns=7))
    leaves = [tuft("fern", 1.35, (-1.25, -0.75, 0.05), 4, 2, bend=0.5), tuft("clover", 0.60, (0.35, -1.62, 0.0), 6, 1, "#c4d498")]
    return merge(occlude(merge(parts), 0.75, 1.0, 26, ground=0.0), leaves).object("stump")


OLD = ("#a87c56", "#8f6a4c", "#b98c62", "#7f6252", "#a08468", "#98744f")


def _wet(part, level=0.0, reach=0.7):
    """Darkens and greens wood near the water line."""

    def color(p, n):
        w = step(level + reach, level + 0.1, p[:, 2])
        return blend(np.ones(3), lin("#5f7a4c") * 1.1, 0.85 * w)

    return part.shade(color)


@asset(1500)
def pier():
    """Crooked plank pier along Y; z = 0 is the water. The lantern end looks towards -Y."""
    rng = np.random.default_rng(21)
    parts, y = [], -4.45
    deck = lambda q: 1.22 - 0.10 * math.cos(q * 0.62) + 0.035 * q  # noqa: E731
    k = 0
    while y < 4.4:
        width = rng.uniform(0.46, 0.66)
        if k != 4:
            long = 3.35 + rng.uniform(-0.22, 0.30)
            board = plank(long, width, 0.13, "wood", OLD[int(rng.integers(6))], rng, 0.03)
            twist = (rng.uniform(-0.025, 0.025), rng.uniform(-0.03, 0.03), np.pi / 2 + rng.uniform(-0.035, 0.035))
            if k == 9:
                twist = (0.05, -0.10, np.pi / 2 + 0.11)
            parts.append(board.moved((rng.uniform(-0.07, 0.07), y + width / 2, deck(y + width / 2) + 0.13 + rng.uniform(-0.015, 0.025)), twist))
        else:
            stub = plank(1.25, width, 0.13, "wood", OLD[3], rng, 0.03, worn=0.8)
            parts.append(stub.moved((-1.12, y + width / 2, deck(y) + 0.08), (0, 0.16, np.pi / 2 + 0.05)))
        y += width + rng.uniform(0.03, 0.09)
        k += 1
    for x in (-1.12, 1.12):
        beam = np.array([(x + 0.03 * math.sin(q), q, deck(q) - 0.16) for q in np.linspace(-4.35, 4.45, 5)])
        parts.append(sweep(beam, 0.20, 4, "wood", turn=np.pi / 4).paint("#6d5244"))
    tops = {}
    for j, q in enumerate((-4.05, -0.2, 3.85)):
        for side in (-1, 1):
            high = {(0, -1): 4.35, (0, 1): 2.25, (1, -1): 2.0, (1, 1): 2.35, (2, -1): 2.45, (2, 1): 1.95}[j, side]
            foot = np.array((side * 1.82, q + rng.uniform(-0.1, 0.1), -2.3))
            head = np.array((side * (1.74 + rng.uniform(-0.05, 0.16)), q + rng.uniform(-0.18, 0.18), high))
            tops[j, side] = head
            pole = post(foot, head, 0.25, 0.185, OLD[(j * 2 + (side > 0)) % 6], 6, "wood", 0.012, 0.30, j * 3 + side + 1, 4, 0.75)
            parts.append(_wet(pole, 0.0, 0.8))
        parts.append(sweep([(-1.95, q, deck(q) - 0.40), (1.95, q, deck(q) - 0.36)], 0.17, 4, "wood", turn=np.pi / 4).paint("#7a5d4a"))
    for a, b in (((-1.75, -4.25, -0.9), (1.7, -4.25, 0.85)), ((1.75, -4.10, -0.9), (-1.7, -4.10, 0.85))):
        parts.append(_wet(sweep([a, b], 0.10, 4, "wood", turn=np.pi / 4).paint("#8a6a52"), 0.0, 0.6))
    # ropes
    def swag(a, b, dip, n=6):
        t = np.linspace(0, 1, n)[:, None]
        return a * (1 - t) + b * t - np.array((0, 0, dip)) * np.sin(t * np.pi)

    for a, b, dip in ((tops[0, 1], tops[1, 1], 0.55), (tops[1, 1], tops[2, 1], 0.45)):
        parts.append(rope(swag(a - (0, 0, 0.25), b - (0, 0, 0.25), dip), 0.050, 4, "#d9bd8c"))
        for q in (a, b):
            t = np.linspace(0, TAU, 6)
            parts.append(sweep(np.stack([q[0] + 0.215 * np.cos(t), q[1] + 0.215 * np.sin(t), q[2] - 0.25 + 0.03 * np.sin(t)], -1), 0.052, 3, "cloth", caps=(False, False)).paint("#e0c493"))
    # lantern on the tall post
    head = tops[0, -1]
    arm = curve([head + (0.10, 0, -0.45), head + (0.55, -0.05, -0.10), head + (0.98, -0.10, -0.12)], 5)
    parts.append(sweep(arm, [0.06, 0.055, 0.05, 0.045, 0.04], 5, "metal").paint("#5a4a58"))
    parts.append(lamp(1.0, 6).moved(arm[-1] + (0, 0, 0.0)))
    # bucket
    bucket = turned_shape([(0.24, 0.0), (0.34, 0.56), (0.30, 0.56), (0.24, 0.20)], 9, "wood", ("#7d5a42", "#b98c62", "#d8b07c", "#4a382f"), 40)
    water = fan(np.array([(math.cos(a) * 0.27, math.sin(a) * 0.27, 0.40) for a in np.arange(9) / 9 * TAU]), "eye", color=np.tile(lin("#3f6f9f"), (9, 1))).facing((0, 0, 1))
    pail = [bucket, water]
    for z, r in ((0.12, 0.268), (0.42, 0.322)):
        pail.append(turned_shape([(r + 0.004, z - 0.035), (r + 0.016, z + 0.035)], 9, "metal", ("#6a5f72", "#b4a8bc"), 40))
    a = np.linspace(0, np.pi, 7)
    pail.append(sweep(np.stack([np.cos(a) * 0.34, -np.sin(a) * 0.30, 0.54 + 0.06 * np.sin(a)], -1), 0.016, 3, "metal", caps=(False, False)).paint("#8d8296"))
    parts.append(merge(pail).moved((1.05, -2.35, deck(-2.35) + 0.15), (0, 0, 0.5)))
    # fishing rod with a float
    rod = curve([(-1.0, -1.2, 1.35), (-0.55, -3.3, 2.35), (-0.05, -5.2, 3.0), (0.25, -6.2, 2.95)], 6)
    parts.append(sweep(rod, [0.050, 0.042, 0.033, 0.026, 0.02, 0.014], 4, "wood", caps=(True, False)).paint("#c99a5c"))
    parts.append(sweep([rod[-1], (0.27, -6.28, 0.12)], 0.010, 3, "cloth", caps=(False, False)).paint("#e8e4f0"))
    parts.append(turned_shape([(0.0, -0.10), (0.085, 0.0), (0.075, 0.07), (0.0, 0.16)], 7, "skin", ("#ffffff", "#fff3e4", "#ff5a4a", "#ff7a5c"), 50).moved((0.27, -6.28, 0.03)))
    return occlude(merge(parts), 0.75, 1.0, 24).object("pier")


@asset(1800)
def boat():
    """Clinker-built rowing boat along Y, bow towards -Y; z = 0 is the water line."""
    n = 11
    t = np.linspace(0, 1, n)
    y = 3.75 - 7.4 * t
    beam = 1.36 * np.sin(np.clip(0.30 + t * 0.70, 0, 1) * np.pi) ** 0.62 * (1 - 0.02 * t)
    beam[-1] = 0.05
    beam = np.interp(t, (0, 0.2, 0.45, 0.7, 0.88, 1.0), (0.92, 1.28, 1.40, 1.14, 0.62, 0.05))
    sheer = 0.80 + 0.28 * (1 - t) ** 3 + 0.80 * t**3.2
    keel = -0.46 + 0.12 * (1 - t) ** 3 + 0.62 * np.clip((t - 0.70) / 0.30, 0, 1) ** 2.2
    rake = -0.42 * np.clip((t - 0.75) / 0.25, 0, 1) ** 1.6

    def hull(s, inset=0.0):
        """Points along the boat at the height parameter s (0 keel, 1 rail) of the +X side."""
        a = s * 1.45
        w = np.maximum(beam - inset, 0.02) * np.sin(a) ** 0.72 / math.sin(1.45) ** 0.72
        z = keel + inset * 0.8 + (sheer - keel - inset * 0.8 * (1 - s)) * (1 - np.cos(a)) / (1 - math.cos(1.45)) * 0.98 + 0.02 * s
        return np.stack([w, y + rake * s, z], -1)

    parts = []
    cuts = np.array((0.04, 0.30, 0.52, 0.76, 1.0))
    colors = ("#2f7f8c", "#2a7482", "#358a96", "#f0dcb4")
    rng = np.random.default_rng(5)
    for k in range(4):
        low, high = hull(cuts[k]), hull(min(cuts[k + 1] + 0.02, 1))
        out = np.array((0.055, 0, -0.015))
        rows = np.stack([low, low + out * (1 if k else 0.2), high + out * 0.25])
        tone = lin(colors[k])
        wear = np.stack([np.tile(tone * 0.55, (n, 1)), tone * (0.86 + 0.16 * rng.random((n, 1))), tone * (1.05 + 0.16 * rng.random((n, 1)))])
        rub = (rng.random((3, n)) > 0.80)[..., None] * (k > 0)
        wear = np.where(rub, wear * 0.45 + lin("#c9a070") * 0.55, wear)
        strake = lattice(rows, "wood", False, 35, np.clip(wear, 0, 1)).facing((1, 0, -0.3))
        strake.uv = strake.uv[..., ::-1].copy()
        parts += [strake, strake.moved(scale=(-1, 1, 1))]
    inner = np.stack([hull(s, 0.075) for s in (0.0, 0.34, 0.68, 1.0)])
    inside = lattice(inner, "wood", False, 60, np.stack([np.tile(lin(c), (n, 1)) for c in ("#6a4c3c", "#8f6a4c", "#a87c56", "#c49a6c")])).facing((-1, 0, 0.5))
    inside.uv = inside.uv[..., ::-1].copy()
    parts += [inside, inside.moved(scale=(-1, 1, 1))]
    # rail, keel, stem, transom
    rail = hull(1.0, 0.03)
    section = np.array([(-0.085, -0.03), (0.085, -0.03), (0.075, 0.055), (-0.075, 0.055)])
    side = np.array((1.0, 0, 0))
    ring = rail[:, None] + side * section[None, :, :1] + np.array((0, 0, 1.0)) * section[None, :, 1:]
    gun = lattice(ring, "wood", True, 40).outward().paint(lambda p, m: ramp(m[:, 2], (-0.5, "#7a5238"), (0.5, "#b07c4e"), (1, "#dba76c")))
    parts += [gun, gun.moved(scale=(-1, 1, 1))]
    spine = np.stack([0 * y, y, keel], -1)
    spine = np.concatenate([spine, [(0, y[-1] + rake[-1] * 0.5, (keel[-1] + sheer[-1]) / 2), (0, y[-1] + rake[-1] - 0.05, sheer[-1] + 0.06), (0, y[-1] + rake[-1] - 0.02, sheer[-1] + 0.36)]])
    parts.append(sweep(spine, [0.085] * n + [0.10, 0.105, 0.085], 4, "wood", turn=np.pi / 4, caps=(True, True)).paint(lambda p, m: ramp(p[:, 2], (-0.5, "#54403c"), (0.4, "#8f6444"), (1.8, "#c08a58"))))
    stern = np.array([hull(s)[0] for s in (0.04, 0.30, 0.52, 0.76, 1.0)])
    outline = np.concatenate([stern, (stern * (-1, 1, 1))[::-1]])
    outline[4:6, 2] += 0.02
    back = fan(outline + (0, 0.03, 0), "wood", (0, y[0] + 0.05, 0.35), color=np.tile(lin("#2f7f8c"), (10, 1))).facing((0, 1, 0))
    front = fan(outline - (0, 0.05, 0), "wood", (0, y[0] - 0.05, 0.35), color=np.tile(lin("#9a7252"), (10, 1))).facing((0, -1, 0))
    parts += [back, front, batten((-1.0, 0), (1.0, 0), 0.15, 0.10, "wood", "#b07c4e").moved((0, y[0] + 0.05, sheer[0] + 0.01), (-np.pi / 2, 0, 0))]
    # ribs, floor, seats
    for q in (0.16, 0.36, 0.56, 0.74):
        i = q * (n - 1)
        at = lambda s: np.array([np.interp(i, np.arange(n), hull(s, 0.10)[:, j]) for j in range(3)])  # noqa: E731
        rib = np.stack([at(s) for s in (0.02, 0.35, 0.70, 0.98)])
        for m in (1, -1):
            parts.append(sweep(rib * (m, 1, 1), 0.055, 3, "wood", caps=(False, False)).paint("#7a583f"))
    for x, tone in ((-0.36, OLD[0]), (0.0, OLD[2]), (0.36, OLD[1])):
        parts.append(plank(4.6 - abs(x) * 1.2, 0.33, 0.05, "wood", tone, rng, 0.02).moved((x, 0.55, -0.16 + abs(x) * 0.12)))
    for q, wide, tone in ((2.55, 0.52, OLD[2]), (0.45, 0.46, OLD[0]), (-1.55, 0.44, OLD[4])):
        reach = float(np.interp(-q, -y, beam)) * 1.86
        parts.append(plank(reach, wide, 0.07, "wood", tone, rng, 0.025).moved((0, q, 0.44), (0, 0, np.pi / 2)))
    cushion = box((0.74, 0.46, 0.15), "cloth", 0.06, (0.1, 0.45, 0.52), (0, 0, 0.12), bottom=False).paint(lambda p, m: ramp(p[:, 2], (0.45, "#a83a5a"), (0.6, "#f0708a")))
    parts.append(cushion)
    # oars: one in its lock with the blade over the water, one stowed inside
    def oar(a, b, turn):
        a, b = np.asarray(a, float), np.asarray(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        blade = [(0.035, 0.0), (0.155, 0.35), (0.15, 1.02), (0.0, 1.14), (-0.15, 1.02), (-0.155, 0.35), (-0.035, 0.0)]
        shaft = sweep([a, a + d * 0.30, a + d * 0.34, b], [0.034, 0.034, 0.052, 0.046], 5, "wood", caps=(True, False)).paint("#d3a468")
        leaf_ = slab(np.array(blade), 0.045, "wood", 0.0, 40).paint(lambda p, m: np.where(p[:, 2:3] > 0.72, lin("#e2604a"), lin("#d3a468")))
        m = Matrix.Translation(Vector(b - d * 0.06)) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4() @ Matrix.Rotation(turn, 4, "Z")
        return merge(shaft, leaf_.moved((0, 0.022, 0)).moved(matrix=m))

    parts.append(oar((-0.35, -0.10, 1.02), (2.75, 0.75, 0.42), 0.4))
    parts.append(oar((-0.62, -2.15, 0.55), (-0.55, 1.35, 0.56), 1.45))
    for s in (-1, 1):
        x = float(np.interp(-0.05, y[::-1], beam[::-1]))
        a = np.linspace(-0.3, np.pi + 0.3, 6)
        lock = np.stack([np.cos(a) * 0.10, 0 * a, 0.15 - np.sin(a) * 0.10], -1)[::1]
        parts.append(sweep(lock, 0.022, 3, "metal", caps=(False, False)).paint("#8d8296").moved((s * x, 0.08, 0.90), (0, 0, np.pi / 2)))
    # lantern on a pole at the bow, a coil of rope behind it
    pole = curve([(0.0, -2.75, 0.10), (0.03, -2.85, 1.55), (-0.04, -2.95, 2.75), (0.05, -3.25, 3.15), (0.06, -3.62, 3.02)], 7)
    parts.append(sweep(pole, [0.065, 0.06, 0.055, 0.05, 0.045, 0.04, 0.035], 5, "wood", caps=(False, True)).paint(lambda p, m: ramp(p[:, 2], (0, "#6d4c38"), (3.2, "#c08a58"))))
    parts.append(lamp(0.88, 6).moved(pole[-1] + (0, 0, 0.02)))
    a = np.linspace(0, TAU * 2.6, 19)
    coil = np.stack([np.cos(a) * (0.30 - 0.004 * a), np.sin(a) * (0.30 - 0.004 * a), 0.02 + a / TAU * 0.075], -1)
    parts.append(rope(coil, 0.052, 4, "#e0c493", 0.5, (True, True)).moved((0.0, -2.25, 0.02)))
    return occlude(merge(parts), 0.75, 0.9, 24).object("boat")


# ================================================================================ small props


def _arrow(long, high, tone, seed, flip=False):
    """A crooked arrow board facing -Y, pointing to +X (or -X)."""
    rng = np.random.default_rng(seed)
    h = high / 2
    o = [(-0.30, -h), (long * 0.45, -h * rng.uniform(0.92, 1.08)), (long - 0.26, -h * 0.98), (long, rng.uniform(-0.03, 0.03)), (long - 0.26, h), (long * 0.4, h * rng.uniform(0.94, 1.1)), (-0.32, h * 0.95), (-0.24, 0.02)]
    c = lin(tone)
    board = slab(np.array(o), 0.10, "wood", 0.025, 30).paint(lambda p, n: c * (0.82 + 0.30 * (p[:, 2:3] / high + 0.5)) * np.where(np.abs(n[:, 1:2]) > 0.8, 1.0, 1.25))
    board.uv = board.uv[..., ::-1].copy()
    return board.moved(rotation=(0, 0, np.pi)).moved((0, -0.10, 0)) if flip else board


@asset(500)
def signpost():
    """Three arrow boards with little pictures instead of words: moon, lotus, fish."""
    foot, head = np.array((0.05, 0, -0.35)), np.array((-0.10, 0.02, 2.90))
    parts = [post(foot, head, 0.155, 0.115, "#9a7252", 7, "wood", 0.02, 0.2, 4, 5)]
    at = lambda z: foot + (head - foot) * ((z - foot[2]) / (head[2] - foot[2]))  # noqa: E731
    for z, long, tone, flip, tilt, turn, seed in ((2.28, 1.12, "#c08a58", False, -0.07, -0.16, 1), (1.76, 1.05, "#a87c56", True, 0.05, 0.20, 2), (1.28, 0.86, "#b98c62", False, 0.09, -0.34, 3)):
        c = at(z) + np.array((0, -0.11, 0))
        parts.append(_arrow(long, 0.40, tone, seed, flip).moved(c, (0, tilt, turn)))
        w = Matrix.Translation(c) @ Euler((0, tilt, turn)).to_matrix().to_4x4() @ Matrix.Translation(((-1 if flip else 1) * long * 0.42, -0.108, 0))
        if seed == 1:
            a = np.linspace(0.75, TAU - 0.75, 9)
            ring = [(math.cos(q) * 0.135, math.sin(q) * 0.135) for q in a] + [(0.030, -0.055), (-0.018, 0.0), (0.030, 0.055)]
            icon = fan(np.array([(x, 0, z_) for x, z_ in ring]), "glow", (-0.075, 0, 0), color=np.tile(lin("#ffe9a0"), (12, 1)))
        elif seed == 2:
            leaves = []
            for q in (-0.95, -0.48, 0.0, 0.48, 0.95):
                d, m = np.array((math.sin(q), math.cos(q))), np.array((math.cos(q), -math.sin(q)))
                ring = [np.array((0, -0.10)), d * 0.12 + m * 0.045 - (0, 0.10), d * 0.225 - (0, 0.10), d * 0.12 - m * 0.045 - (0, 0.10)]
                leaves.append(fan(np.array([(x, -0.002 * abs(q), z_) for x, z_ in ring]), "skin", color=np.tile(lin("#ff9fd0" if q else "#ffd0e8"), (4, 1))).facing((0, -1, 0)))
            icon = merge(leaves)
        else:
            ring = [(-0.17, 0.0), (-0.08, -0.065), (0.04, -0.07), (0.12, -0.02), (0.20, -0.09), (0.18, 0.0), (0.20, 0.09), (0.12, 0.02), (0.04, 0.07), (-0.08, 0.065)]
            icon = fan(np.array([(x, 0, z_) for x, z_ in ring]), "skin", (-0.03, 0, 0), color=np.tile(lin("#7fd8f0"), (10, 1)))
        parts.append(icon.facing((0, -1, 0)).moved(matrix=w))
    for s in (-1, 1):
        roof = np.array([[(0, -0.24, 0.20), (0, 0.24, 0.20)], [(s * 0.30, -0.27, 0.0), (s * 0.30, 0.27, 0.0)]])
        slope = lattice(roof, "wood", False, 30).facing((s, 0, 1)).paint(lambda p, n: ramp(p[:, 2], (0, "#8f3f34"), (0.2, "#d9744f")))
        under = lattice(roof - (0, 0, 0.05), "wood", False, 30).facing((-s, 0, -1)).paint("#6b4436")
        rim = [lattice(np.stack([roof[:, j], roof[:, j] - (0, 0, 0.05)]), "wood", False).facing((0, d, 0)).paint("#e08a62") for j, d in ((0, -1), (1, 1))]
        eave = lattice(np.stack([roof[1], roof[1] - (0, 0, 0.05)]), "wood", False).facing((s, 0, 0)).paint("#e08a62")
        parts.append(merge(slope, under, rim, eave).moved(head + (0, 0, -0.02), (0, 0.05, 0)))
    hook = curve([at(0.95) + (0.05, -0.02, 0), at(0.98) + (0.30, -0.10, 0.10), at(0.98) + (0.46, -0.16, 0.0)], 4)
    parts.append(sweep(hook, 0.022, 3, "metal", caps=(False, True)).paint("#5a4a58"))
    parts.append(lamp(0.52, 5, bars=False, hoop=False).moved(hook[-1] + (0, 0, 0.06)))
    parts.append(_mound([(0.05, 0, 0.42, 0.22), (-0.30, -0.16, 0.26, 0.14), (0.32, 0.12, 0.24, 0.13)], 60, 4, low="#4c7a45", high="#93c455", mat="rock", cell=0.035).box_mapped(scale=1.7))
    leaves = [tuft("grass", 0.75, (-0.30, -0.22, 0.05), 4, 2), tuft("clover", 0.42, (0.36, -0.20, 0.0), 6, 1, "#c4d498")]
    return merge(occlude(merge(parts), 0.75, 0.7, 26, ground=0.0), leaves).object("signpost")


@asset(500)
def fence():
    """Crooked village fence along X with clay jugs drying on the pales."""
    rng = np.random.default_rng(14)
    parts = []
    for k, x in enumerate((-2.85, 0.05, 2.85)):
        parts.append(post((x, 0.10, -0.3), (x + rng.uniform(-0.12, 0.12), 0.10 + rng.uniform(-0.05, 0.05), 1.72 + 0.12 * (k == 1)), 0.135, 0.11, OLD[k], 6, "wood", 0.02, 0.45, k + 2, 3))
    rails = {}
    for z in (0.52, 1.18):
        line = np.array([(x, 0.0 + 0.02 * math.sin(x * 2), z + 0.05 * math.sin(x * 1.1 + z * 3)) for x in np.linspace(-3.0, 3.0, 4)])
        rails[z] = line
        parts.append(sweep(line, 0.075, 4, "wood", turn=np.pi / 4).paint("#8a6a52"))
    x, k = -2.62, 0
    while x < 2.7:
        w, high = rng.uniform(0.25, 0.34), rng.uniform(1.38, 1.68)
        if k == 6:
            high = 0.95
        tone = lin(OLD[int(rng.integers(6))]) * rng.uniform(0.9, 1.15)
        tip = 0.17 if k != 6 else 0.05
        rows = [[(-w / 2, -0.055 + 0.055, z), (-w / 2, -0.055, z), (w / 2, -0.055, z), (w / 2, 0.0, z)] for z in (0.06, high - tip)]
        front = lattice(np.array(rows), "wood", False, 30).facing((0, -1, 0))
        back = lattice(np.array([[(-w / 2, 0, z), (w / 2, 0, z)] for z in (0.06, high - tip)]), "wood", False).facing((0, 1, 0))
        ridge_ = np.array((rng.uniform(-0.03, 0.03), 0, high))
        crown = [np.array(q) for q in rows[1]]
        peak = [ridge_ + (0, -0.055, 0), ridge_]
        cap = merge(
            Part([crown[1], crown[2], peak[0]], [(0, 1, 2)], "wood").facing((0, -1, 0)), Part([crown[3], crown[0], peak[1]], [(0, 1, 2)], "wood").facing((0, 1, 0)),
            Part([crown[0], crown[1], peak[0], peak[1]], [(0, 1, 2), (0, 2, 3)], "wood").facing((-1, 0, 1)), Part([crown[2], crown[3], peak[1], peak[0]], [(0, 1, 2), (0, 2, 3)], "wood").facing((1, 0, 1)),
        )  # fmt: skip
        pale = merge(front, back, cap).paint(lambda p, n, tone=tone, high=high: tone * (0.55 + 0.62 * step(0.0, 0.9 * high, p[:, 2]))[:, None])
        pale.uv = pale.p[..., [0, 2]] + k * 0.37
        parts.append(pale.moved((x + w / 2, -0.075, 0), (rng.uniform(-0.03, 0.03), rng.uniform(-0.07, 0.07) if k != 6 else 0.16, rng.uniform(-0.05, 0.05))))
        if k in (3, 11):
            jug = turned_shape([(0.135, -0.05), (0.10, 0.0), (0.175, 0.18), (0.12, 0.34), (0.0, 0.38)], 7, "stone", ("#e58a5c", "#a8482f", "#fff0d0", "#d9744f", "#b04a34"), 60)
            parts.append(jug.moved((x + w / 2, -0.10, high - 0.24), (0.10, 0.14 if k == 3 else -0.18, 0)))
        x += w + rng.uniform(0.07, 0.14)
        k += 1
    leaves = [tuft("grass", h, (x, y, 0.0), k + 3, 2) for k, (x, y, h) in enumerate(((-2.75, -0.18, 0.75), (-1.35, 0.12, 0.60), (0.15, -0.20, 0.85), (1.55, 0.10, 0.62), (2.75, -0.16, 0.78)))]
    return merge(occlude(merge(parts), 0.75, 0.7, 26, ground=0.0), leaves).object("fence")

# ===================================================================================== mill


def _wall_grid(width, height, columns, rows, seed, low, high, mat="plaster", wobble=0.05, damp=2.2, z0=0.0):
    """A plaster or stone wall facing -Y, a little uneven, damp and dirty below."""
    x, z = np.meshgrid(np.linspace(-width / 2, width / 2, columns), np.linspace(0, height, rows))
    flat = np.stack([x.ravel(), 0 * x.ravel(), z.ravel()], -1)
    y = wobble * fnoise(flat, 0.45, 2, seed).reshape(x.shape)
    y[:, [0, -1]] = 0
    part = lattice(np.stack([x, y, z + z0], -1), mat, False, 180, uv=np.stack([x, z + z0], -1)).facing((0, -1, 0))

    def color(p, n):
        t = step(z0, z0 + damp, p[:, 2] + 0.5 * fnoise(p, 0.6, 2, seed + 1))
        c = blend(lin(low), lin(high), t)
        return c * (1 + 0.20 * fnoise(p, 0.55, 3, seed + 2))[:, None]

    return part.paint(color)


def _strip(a, b, width, y, mat, color):
    """A flat slat facing -Y from (x, z) a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array((-d[1], d[0])) * width / 2
    rows = [[(*q[:1], y, q[1]) for q in (e - n, e + n)] for e in (a, b)]
    return lattice(rows, mat).facing((0, -1, 0)).paint(color)


def _window(width, high, lit=1.0, shutters=None, flowers=None, seed=1, frame="#94674a"):
    """A lit casement facing -Y. The origin is the middle of the window on the wall (y = 0)."""
    w, h, y = width / 2, high / 2, -0.10
    rng = np.random.default_rng(seed)
    x, z = np.meshgrid((-w, 0.0, w), (-h, -0.1 * h, h))
    tones = np.array([[lin(c) for c in row] for row in (("#ff9a36", "#ffc05a", "#ff9a36"), ("#ffc35a", "#fff3b8", "#ffc35a"), ("#ff8f30", "#ffb24a", "#ff8f30"))])
    parts = [lattice(np.stack([x, np.full_like(x, y), z], -1), "window", False, 180, np.clip(tones * lit, 0, 1)).facing((0, -1, 0))]
    c = lin(frame)
    for s in (-1, 1):
        parts.append(batten((s * (w + 0.07), -h - 0.1), (s * (w + 0.07), h + 0.14), 0.20, 0.24, "wood", c * rng.uniform(0.9, 1.15)))
    parts.append(batten((-w - 0.28, h + 0.10), (w + 0.28, h + 0.12), 0.24, 0.30, "wood", c * 1.15, ends=True))
    parts.append(batten((-w - 0.28, -h - 0.09), (w + 0.28, -h - 0.09), 0.17, 0.40, "wood", c * 1.35, ends=True))
    parts += [_strip((0, -h), (0, h), 0.09, y - 0.02, "wood", c * 1.1), _strip((-w, 0.15 * h), (w, 0.15 * h), 0.09, y - 0.025, "wood", c * 1.1)]
    if shutters:
        t = lin(shutters)
        for s in (-1, 1):
            leaf_ = [batten((s * w * 0.52, -h), (s * w * 0.52, h), w * 1.02, 0.08, "wood", lambda p, n: t * (0.80 + 0.35 * step(-h, h, p[:, 2]))[:, None])]
            leaf_ += [_strip((s * 0.05, q * h), (s * w * 0.99, q * h), 0.13, -0.095, "wood", t * 1.4) for q in (-0.62, 0.62)]
            parts.append(merge(leaf_).moved((s * (w + 0.18), -0.10, rng.uniform(-0.03, 0.03)), (0, rng.uniform(-0.03, 0.03), -s * rng.uniform(0.15, 0.45))))
    if flowers:
        parts.append(batten((-w - 0.08, -h - 0.30), (w + 0.08, -h - 0.30), 0.28, 0.58, "wood", "#a8674a", ends=True))
        for k, q in enumerate(np.linspace(-w * 0.78, w * 0.78, 3)):
            parts.append(card("bush", 0.58, "#b4d088", 0.3).moved((q, -0.36, -h - 0.16), (0.1, 0, rng.uniform(-0.3, 0.3))))
            for _ in range(2):
                at = (q + rng.uniform(-0.18, 0.18), -0.55 - rng.uniform(0, 0.10), -h + rng.uniform(-0.05, 0.22))
                parts.append(orb(at, 0.085, "petal", flowers[int(rng.integers(len(flowers)))], 4, 3))
    return merge(parts)


def _quoin(x, y, z0, z1, a, b, tone):
    """A rounded corner stone on the outside of a wall corner at (x, y), `a` long in X and `b` in Y."""
    sx, sy, r = math.copysign(1, x), math.copysign(1, y), 0.09
    rows = []
    for z, inset in ((z0, r), (z0 + r, 0.0), (z1 - r, 0.0), (z1, r)):
        ox, oy = x + sx * (0.11 - inset), y + sy * (0.11 - inset)
        rows.append([(x - sx * a, y - sy * 0.05, z), (x - sx * a, oy, z), (ox, oy, z), (ox, y - sy * b, z), (x - sx * 0.05, y - sy * b, z)])
    part = lattice(np.array(rows), "stone", False, 45).outward((0, 0, (z0 + z1) / 2))
    part.box_mapped()
    return part.paint(lambda p, n: blend(tone, lin("#7fae62"), 0.6 * step(1.4, -0.2, p[:, 2])) * (0.95 + 0.25 * np.clip(n[:, 2:3], 0, 1)))


ROOF = ("#b5533c", "#c9623f", "#d9744f", "#a84a3a", "#c06a4a", "#9a4a42")


@asset(7000, zoom=1.2)
def mill():
    """The water mill: stone base, half-timbered floors that lean out, a sagging shingle roof, a big wheel."""
    rng = np.random.default_rng(31)
    parts, leaves = [], []
    wide, deep, base, eaves, tall = 9.6, 9.0, 5.2, 10.6, 18.6
    cw, cd, out, lean = wide / 2, deep / 2, 0.42, 0.018
    w2, d2 = cw + out, cd + out
    dark, brown = "#6f4b38", "#8a5d43"
    teal, flowers = "#3f9a9c", ("#ff6d9e", "#ffd166", "#ffffff", "#ff8a5c")

    # Stone base with big corner stones; it stands in the water on the side of the wheel.
    for k, (w, d) in enumerate(((wide, cd), (deep, cw), (wide, cd), (deep, cw))):
        wall = _wall_grid(w, base + 1.3, 6, 4, 3 + k, "#5f6a7c", "#aba2b4", "stone", 0.05, 2.6, -1.3)
        wall.shade(lambda p, n, k=k: blend(np.ones(3), lin("#8fc06a") * 1.2, 0.65 * step(1.6, -0.4, p[:, 2] + 0.9 * fnoise(p, 0.7, 2, 4 + k))))
        parts.append(wall.moved(matrix=Matrix.Rotation(k * np.pi / 2, 4, "Z") @ Matrix.Translation((0, -d, 0))))
    for x in (-cw, cw):
        for y in (-cd, cd):
            z = np.concatenate([[-0.6], np.cumsum(rng.uniform(1.25, 1.5, 4)) - 0.6])
            z = -0.6 + (z + 0.6) * (base + 0.5) / (z[-1] + 0.6)
            for k in range(4):
                a, b = (1.45, 0.80) if k % 2 else (0.80, 1.45)
                tone = lin(("#aea6ba", "#9690ac", "#bfb0b0", "#a0a6bc")[int(rng.integers(4))]) * rng.uniform(0.9, 1.12)
                parts.append(_quoin(x, y, z[k] + 0.02, z[k + 1] - 0.02, a * rng.uniform(0.9, 1.1), b * rng.uniform(0.9, 1.1), tone))

    # Upper floor: plaster and timbers, leaning out a little; windows sit in the same frame.
    high = eaves - base
    windows = {
        0: [(-2.55, _window(1.35, 1.65, 1.0, teal, flowers, 2)), (2.50, _window(1.35, 1.65, 0.95, teal, flowers, 3))],
        1: [(-2.60, _window(1.20, 1.45, 1.0, teal, None, 10)), (2.60, _window(1.20, 1.45, 0.85, None, None, 11))],
        2: [(-2.40, _window(1.30, 1.60, 0.8, None, None, 5)), (2.40, _window(1.30, 1.60, 0.55, None, None, 6))],
        3: [(-2.50, _window(1.25, 1.55, 0.9, teal, None, 8)), (2.50, _window(1.25, 1.55, 1.0, teal, None, 9))],
    }
    for k, (w, d) in enumerate(((2 * w2, d2), (2 * d2, w2), (2 * w2, d2), (2 * d2, w2))):
        side = [_wall_grid(w, high, 6, 4, 11 + k, "#c2a27e", "#f4dfb8", wobble=0.025)]
        side += [batten((-w / 2, 0.20), (w / 2, 0.20), 0.46, 0.20, "wood", dark), batten((-w / 2, high - 0.18), (w / 2, high - 0.18), 0.36, 0.14, "wood", dark)]
        side += [batten((x, 0.4), (x + rng.uniform(-0.08, 0.08), high - 0.35), t, 0.14, "wood", c) for x, t, c in ((-w / 2 + 0.2, 0.40, dark), (0.0, 0.32, brown), (w / 2 - 0.2, 0.40, dark))]
        side += [batten((s * (w / 2 - 0.35), 0.45), (s * (w / 2 - 1.05), high - 0.4), 0.26, 0.11, "wood", brown) for s in (-1, 1)]
        side.append(batten((-w / 2 + 0.2, 1.40), (w / 2 - 0.2, 1.34), 0.24, 0.115, "wood", brown))
        side += [win.moved((x, -0.02, 2.62)) for x, win in windows[k]]
        parts.append(merge(side).moved(matrix=Matrix.Rotation(k * np.pi / 2, 4, "Z") @ Matrix.Translation((0, -d, base)) @ Matrix.Rotation(lean, 4, "X")))
    for y in (-1, 1):
        for x in np.linspace(-w2 + 0.5, w2 - 0.5, 6):
            joist = [[(x + a, y * r, base + z) for a, z in ((-0.16, 0.0), (-0.16, -0.31), (0.16, -0.31), (0.16, 0.0))] for r in (cd, d2 + 0.12)]
            parts += [lattice(joist, "wood", False, 30).outward((x, y * cd, base)).paint("#8f6448"), fan(np.array(joist[1]), "wood").facing((0, y, 0)).paint("#c8955f")]
    floor = np.array([[(-w2, -d2, base), (w2, -d2, base), (w2, d2, base), (-w2, d2, base)], [(0.2 - cw, 0.2 - cd, base), (cw - 0.2, 0.2 - cd, base), (cw - 0.2, cd - 0.2, base), (0.2 - cw, cd - 0.2, base)]])
    parts.append(lattice(floor, "wood", True, 30).facing((0, 0, -1)).paint("#5a4034"))

    # Roof: the ridge runs along Y and sags; crooked shingles in rows.
    d3, w3, rows = d2 + 0.75, w2 + 0.95, 13
    sag = lambda y: -0.70 * np.cos(np.clip(y / d3, -1, 1) * np.pi / 2) ** 1.4  # noqa: E731

    def slope(side):
        def surface(u, v):
            t, y = np.asarray(v, float) / rows, (np.asarray(u, float) - 0.5) * 2 * d3
            z = eaves - 0.62 + (tall - eaves + 0.62) * (0.80 * t + 0.20 * np.maximum(t, 0) ** 2.2) + sag(y) * t + 0.10 * np.sin(y * 0.9 + 0.6) * (1 - t) - 0.16 * np.sin(np.pi * t)
            return np.stack(np.broadcast_arrays(side * w3 * (1 - t), y, z), -1)

        return surface

    for side in (-1, 1):
        surface = slope(side)
        cover = shingles(surface, [17] * rows, ROOF, 40 + side, mat="wood", lift=0.17, thick=0.12, long=1.5, wide=0.97, tip=None, jitter=0.06, closed=False, moss=0.10)
        cover.uv *= np.array((1.35, 1.95))
        parts.append(cover)
        g = np.linspace(0, 1, 5)
        under = np.stack([surface(g, np.full(5, v)) for v in np.linspace(0, rows, 4)]) - np.array((0, 0, 0.10))
        parts.append(lattice(under, "wood", False, 60).facing((-side, 0, -1)).paint("#5e4234"))
        for y in (0.0, 1.0):
            line = surface(np.full(5, y), np.linspace(-0.12, rows, 5)) + np.array((0, 0.05 if y else -0.05, -0.06))
            parts.append(sweep(line, 0.21, 4, "wood", turn=np.pi / 4, caps=(True, False)).paint(lambda p, n: ramp(p[:, 2], (eaves, "#8f6448"), (tall, "#c8955f"))))
    ys = np.linspace(-d3 - 0.08, d3 + 0.08, 12)
    for k in range(11):
        ring = [np.array([(math.cos(q) * r, y, tall + sag(y) - 0.10 + math.sin(q) * r) for q in np.linspace(-0.25, np.pi + 0.25, 5)]) for y, r in ((ys[k], 0.37), (ys[k + 1] + 0.10, 0.29))]
        parts.append(lattice(np.stack(ring), "wood", False, 60).facing((0, 0, 1)).paint(lin(ROOF[int(rng.integers(6))]) * rng.uniform(1.0, 1.25)))
    for y, r in ((-1, 0.36), (1, 0.28)):
        end = [(math.cos(q) * r, y * (d3 + (0.08 if y < 0 else 0.17)), tall - 0.10 + math.sin(q) * r) for q in np.linspace(-0.25, np.pi + 0.25, 6)]
        parts.append(fan(np.array(end), "wood").facing((0, y, 0)).paint("#e08a62"))

    # Gables.
    for y in (-1, 1):
        grid = [[(x * (w2 * (1 - q) * 0.985 + 0.05), 0.0, eaves - 0.05 + (tall - 0.95 - eaves) * q) for x in np.linspace(-1, 1, 4)] for q in np.linspace(0, 1, 5)]
        gable = lattice(np.array(grid), "plaster", False, 180, uv=np.array(grid)[..., [0, 2]]).facing((0, -1, 0))
        gable.paint(lambda p, n: blend(lin("#dcc096"), lin("#f8e6c2"), step(eaves, tall, p[:, 2])) * (1 + 0.18 * fnoise(p, 0.6, 3, 9))[:, None])
        beams = [((-w2 + 0.1, 0.05), (w2 - 0.1, 0.05), 0.42, 0.18), ((-w2 * 0.60, 3.15), (w2 * 0.60, 3.15), 0.32, 0.15)]
        beams += [((s * 1.85, 0.2), (s * 1.85, 3.0), 0.28, 0.12) for s in (-1, 1)] + [((s * 4.3, 0.3), (s * 2.95, 2.4), 0.28, 0.12) for s in (-1, 1)] + [((s * 1.80, 3.3), (s * 1.10, 4.9), 0.26, 0.12) for s in (-1, 1)]
        face = [gable, *[batten((a[0], eaves + a[1]), (b[0], eaves + b[1]), t, proud, "wood", dark if proud > 0.13 else brown) for a, b, t, proud in beams]]
        if y < 0:
            face += [_window(1.40, 1.75, 1.0, teal, None, 4).moved((0, -0.02, eaves + 1.72)), round_window(0.46, 10, 1.0, plain=True).moved((0, -0.04, eaves + 4.55))]
        parts.append(merge(face).moved(matrix=Matrix.Rotation(0 if y < 0 else np.pi, 4, "Z") @ Matrix.Translation((0, -d2 - 0.02 - lean * high, 0))))

    # Ground floor: round windows, stairs, landing and the round door under its own little roof.
    parts.append(round_window(0.56, 10, 0.95, plain=True).moved((-2.75, -cd - 0.04, 2.55)))
    parts.append(round_window(0.52, 10, 0.75, plain=True).moved((-cw - 0.04, 1.8, 2.35), (0, 0, -np.pi / 2)))
    landing, front = 1.62, -cd
    parts.append(round_door(1.02, ("#c8503c", "#b8453a", "#d9644a"), 14, 4, seed=5, peep="heart").moved((1.55, front - 0.04, landing + 1.05)))
    grey = "#b4aac2"
    parts.append(plank(1.9, 3.1, 0.34, "stone", grey, rng, 0.07, worn=0.1).moved((1.55, front - 0.95, landing)))
    plinth = np.array([[(0.15, front, z), (0.15, front - 1.75, z), (2.95, front - 1.75, z), (2.95, front, z)] for z in (-0.6, landing - 0.3)])
    parts.append(lattice(plinth, "stone", False, 30).outward((1.55, front, 0.5)).box_mapped().paint(lambda p, n: blend(lin("#6f7a78"), lin("#9890ae"), step(-0.4, 1.2, p[:, 2]))))
    for k in range(5):
        z = landing * (5 - k) / 6
        parts.append(plank(1.78, 0.60, z + 0.55, "stone", grey, rng, 0.06, worn=0.0).moved((3.33 + k * 0.55, front - 0.98 + rng.uniform(-0.05, 0.05), z), (0, 0, rng.uniform(-0.03, 0.03))))
    heads = []
    for k, (x, z) in enumerate(((0.18, landing), (1.65, landing), (3.05, landing), (4.45, landing * 0.45), (5.85, 0.0))):
        head = np.array((x + rng.uniform(-0.06, 0.06), front - 1.84, z + 1.14))
        parts.append(post((x, front - 1.80, z - 0.15), head, 0.115, 0.09, "#a87c56", 5, "wood", 0.02, 0.4, k + 1, 2))
        heads.append(head - (0, 0, 0.12))
    parts.append(sweep(np.array(heads), 0.09, 5, "wood").paint("#c8955f"))
    parts.append(sweep(np.array(heads) - (0, 0, 0.55), 0.06, 3, "wood", caps=(False, False)).paint("#a87650"))
    porch = lambda u, v: np.stack(np.broadcast_arrays(1.55 + (u - 0.5) * 3.2, front - 1.75 + 1.75 * v / 3, landing + 2.62 + 1.05 * v / 3 - 0.10 * np.sin(u * np.pi)), -1)  # noqa: E731
    parts.append(shingles(porch, [5, 5, 5], ROOF, 77, lift=0.13, thick=0.10, tip=None, closed=False, moss=0.1))
    g = np.linspace(0, 1, 3)
    parts.append(lattice(np.stack([porch(g, np.full(3, v)) for v in (0.0, 3.0)]) - (0, 0, 0.09), "wood").facing((0, 0, -1)).paint("#6b4a38"))
    for s in (-1, 1):
        parts.append(sweep([(1.55 + s * 1.38, front + 0.05, landing + 1.75), (1.55 + s * 1.38, front - 1.45, landing + 2.60)], 0.09, 4, "wood", turn=np.pi / 4, caps=(False, False)).paint("#8f6448"))
    parts.append(lamp(1.0, 6, bars=False, hoop=False).moved((0.32, front - 1.62, landing + 2.70)))

    # Dormer on the slope towards the wheel, chimney behind it.
    at = -2.1
    seat = slope(1)(np.array((0.5 + at / (2 * d3),)), np.array((4.3,)))[0]
    cheek = lambda p, n: lin("#f2ddb4") * (0.8 + 0.25 * step(-0.3, 1.4, p[:, 2]))[:, None]  # noqa: E731
    shell = np.array([[(-0.98, 2.1, z), (-0.98, 0.0, z), (0.98, 0.0, z), (0.98, 2.1, z)] for z in (-0.5, 1.45)])
    bay = [lattice(shell, "plaster", False, 30).outward((0, 1.0, 0.5)).box_mapped().paint(cheek), Part([(-0.98, 0, 1.45), (0.98, 0, 1.45), (0, 0, 2.4)], [(0, 1, 2)], "plaster").facing((0, -1, 0)).paint(cheek)]
    bay += [_window(1.05, 1.15, 1.0, None, None, 12).moved((0, -0.01, 0.62)), *[batten((x, -0.4), (x, 1.5), 0.24, 0.12, "wood", dark) for x in (-0.86, 0.86)]]
    for s in (-1, 1):
        hat = lambda u, v, s=s: np.stack(np.broadcast_arrays(s * 1.5 * (1 - v / 3), (u - 0.5) * 3.2 + 1.05, 1.22 + 1.28 * v / 3), -1)  # noqa: E731
        bay.append(shingles(hat, [4, 4, 4], ROOF, 80 + s, lift=0.12, thick=0.09, tip=None, closed=False))
        bay.append(lattice(np.stack([hat(np.array((0.0, 1.0)), np.full(2, v)) for v in (0.0, 3.0)]) - (0, 0, 0.07), "wood").facing((-s, 0, -1)).paint("#6b4a38"))
        bay.append(sweep([(s * 1.55, -0.56, 1.16), (0, -0.56, 2.50)], 0.11, 4, "wood", turn=np.pi / 4, caps=(False, False)).paint("#c8955f"))
    parts.append(merge(bay).moved(seat + np.array((-0.10, 0, 0.15)), (0, 0, np.pi / 2)))
    cx, cy = 1.9, 2.3
    zs = np.linspace(13.4, 18.7, 7)
    course = [[(cx + a * r + 0.05 * math.sin(k * 1.7), cy + b * r + 0.05 * math.cos(k * 2.1), z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for k, z in enumerate(zs) for r in (0.70 - 0.012 * k + 0.03 * (k % 2),)]
    parts.append(lattice(np.array(course), "stone", True, 30).box_mapped().paint(lambda p, n: ramp(p[:, 2], (13, "#a0806e"), (18.7, "#c8a48e")) * (1 + 0.25 * fnoise(p, 1.5, 2, 3))[:, None]))
    parts.append(box((1.75, 1.75, 0.32), "stone", 0.09, (cx, cy, 18.84), (0, 0, 0.04)).paint("#cdb2a0"))
    for a, b in ((-0.36, -0.1), (0.36, 0.12)):
        parts.append(turned_shape([(0.27, 18.95), (0.31, 19.10), (0.25, 19.72), (0.31, 19.86), (0.0, 19.70)], 7, "stone", ("#a8553f", "#c9623f", "#d9744f", "#f0a07a", "#2a181c"), 40, (cx + a, cy + b)))

    # The axle, its bearing and the flume that feeds the wheel.
    hub = np.array((w2 + 1.65, 0.0, 4.7))
    parts.append(sweep([(cw - 0.3, 0, 4.7), (w2 + 3.05, 0, 4.7)], 0.36, 7, "wood", caps=(False, True)).paint("#8a5d43"))
    for y in (-1, 1):
        parts.append(post((w2 + 2.95, y * 1.15, -1.3), (w2 + 2.95, y * 0.28, 4.55), 0.25, 0.20, "#9a7252", 5, "wood", 0.01, 0.2, 3 + y, 2))
    parts.append(box((0.55, 1.35, 0.42), "wood", 0.0, (w2 + 2.95, 0, 4.22)).paint("#8f6448"))
    lead = np.array([(hub[0], 8.8, 11.05), (hub[0], 4.5, 10.85), (hub[0], 0.75, 10.62)])
    for off, a, b in (((0, 0, 0), 1.55, 0.12), ((-0.74, 0, 0.30), 0.12, 0.70), ((0.74, 0, 0.30), 0.12, 0.70)):
        section = np.array([(-a, -b), (a, -b), (a, b), (-a, b)]) / 2
        ring = (lead + np.array(off))[:, None] + np.stack([section[:, 0], 0 * section[:, 0], section[:, 1]], -1)[None]
        parts.append(lattice(ring, "wood", True, 30).outward().paint(lin("#9a7252") * rng.uniform(0.9, 1.15)))
        parts += [fan(ring[e], "wood").facing((0, d, 0)).paint("#c8955f") for e, d in ((0, 1), (-1, -1))]
    stream = np.concatenate([lead + np.array((0, 0, 0.34)), [(hub[0], 0.35, 10.80), (hub[0], 0.02, 10.30)]])
    water = np.stack([stream - np.array((0.64, 0, 0)), stream + np.array((0.64, 0, 0))], 1)
    parts.append(lattice(water, "eye").facing((0, -0.3, 1)).paint(lambda p, n: ramp(p[:, 1], (0.0, "#e4f8ff"), (1.0, "#8fd0f0"), (8.8, "#4f8fc8"))))
    for y in (7.9, 4.3):
        for x in (-1, 1):
            parts.append(post((hub[0] + x * 1.15, y, -1.3), (hub[0] + x * 0.80, y, 10.9), 0.23, 0.17, "#9a7252", 5, "wood", 0.008, 0.3, int(y) + x + 2, 3))
        parts.append(sweep([(hub[0] - 1.1, y, 10.55), (hub[0] + 1.1, y, 10.55)], 0.16, 4, "wood", turn=np.pi / 4).paint("#8a5d43"))
        parts.append(sweep([(hub[0] - 1.05, y, 3.0), (hub[0] + 0.92, y, 7.6)], 0.12, 4, "wood", turn=np.pi / 4, caps=(False, False)).paint("#8a5d43"))
    for (x, y, z), r, turn in (((-2.75, -1.05, 0.0), 0.66, 0.2), ((-1.60, -1.0, 0.0), 0.58, 1.1)):
        sack = turned_shape([(r * 0.8, 0), (r * 1.02, r * 0.45), (r * 0.86, r * 1.15), (r * 0.28, r * 1.52), (r * 0.42, r * 1.80), (0.0, r * 1.66)], 7, "cloth", ("#a88c66", "#d8bd90", "#ecd7ac", "#c9a878", "#f3e2bd", "#b99a6c"), 70, turn=turn)
        parts.append(sack.moved((x, front + y + 0.2, z - 0.05), (0.05, 0.04, 0)))

    # Ivy climbs the corner next to the door side, ferns and grass grow along the wall.
    for x, z, size, turn in ((-4.45, -0.2, 2.1, 0.1), (-3.75, -0.1, 1.7, -0.2), (-4.55, 1.35, 1.9, 0.15), (-4.05, 1.55, 1.5, -0.3), (-4.6, 2.7, 1.8, 0.05), (-4.2, 3.05, 1.4, -0.35), (-4.65, 3.95, 1.6, 0.12), (-4.35, 4.7, 1.7, -0.2), (-4.75, 5.55, 1.5, 0.2)):
        wall = -cd - 0.24 if z < 3.8 else -d2 - 0.24
        leaves.append(card("ivy", size, "#a9c486", sink=0.0).moved((x, wall - rng.uniform(0, 0.08), z), (0.04, turn, rng.uniform(-0.12, 0.12))))
    for z, y, size in ((-0.2, -3.9, 1.9), (1.2, -4.1, 1.7), (2.5, -3.95, 1.5), (3.6, -4.15, 1.3)):
        leaves.append(card("ivy", size, "#a9c486", sink=0.0).moved((-cw - 0.24, y, z), (0.04, rng.uniform(-0.2, 0.2), -np.pi / 2)))
    for k, (x, y) in enumerate(((-0.55, -0.55), (-3.4, -0.5), (6.35, -1.2))):
        leaves.append(tuft("fern" if k % 2 == 0 else "grass", 1.25, (x, front + y, 0.0), 20 + k, 3, bend=0.45))
    obj = merge(occlude(merge(parts), 0.8, 2.4, 20, ground=-1.3), leaves).object("mill")
    child = occlude(_wheel(5.5, 1.75), 0.75, 1.4, 20).object("mill_wheel")
    child.location = hub
    child.parent = obj
    return obj

def _wheel(radius, width):
    """An overshot wheel turning around X: two spoked rims, planked buckets, moss and iron."""
    rng = np.random.default_rng(9)
    parts, n = [], 16
    a = np.arange(n) / n * TAU
    tones = ("#8f6a4c", "#a87c56", "#7f6252", "#98744f")
    for side in (-1, 1):
        x0, x1 = side * (width / 2 - 0.19), side * width / 2
        rim = np.stack([np.stack([np.full(n, x), np.cos(a) * r, np.sin(a) * r], -1) for x, r in ((x0, radius - 0.62), (x1, radius - 0.62), (x1, radius), (x0, radius), (x0, radius - 0.62))])
        ring = lattice(rim, "wood", True, 40)
        probe = np.array((0, 0, 1.0))
        top = ring.p.mean(1)
        outer = np.abs(np.hypot(top[:, 1], top[:, 2]) - radius * math.cos(np.pi / n)) < 0.08
        ring = ring if (ring.n[outer].mean(1)[:, 1:] * top[outer][:, 1:]).sum() > 0 else ring.flipped()
        del probe
        ring.paint(lambda p, m: blend(lin("#8f6a4c"), lin("#c49a6c"), step(radius - 0.5, radius, np.hypot(p[:, 1], p[:, 2]))))
        ring.shade(lambda p, m: 1 + 0.25 * np.sin(np.arctan2(p[:, 2], p[:, 1]) * 8 + side))
        parts.append(ring)
        for k in range(8):
            t = (k + 0.5) / 8 * TAU
            d = np.array((0, math.cos(t), math.sin(t)))
            spoke = [d * 0.45 + (side * (width / 2 - 0.24), 0, 0), d * (radius - 0.45) + (side * (width / 2 - 0.10), 0, 0)]
            parts.append(sweep(spoke, 0.15, 4, "wood", turn=np.pi / 4, caps=(False, False)).paint(lin(tones[k % 4])))
        hub = dial([(0.72, 0.0), (0.72, -0.18), (0.58, -0.28), (0.40, -0.28), (0.38, -0.20)], 10, "metal", ("#5f5568", "#8d8296", "#b4a8bc", "#6a5f72", "#3f3748"), 35)
        parts.append(hub.moved((side * (width / 2 - 0.16), 0, 0), (0, 0, side * np.pi / 2)))
    count = 16
    for k in range(count):
        t = k / count * TAU
        out, turn = np.array((0, math.cos(t), math.sin(t))), np.array((0, -math.sin(t), math.cos(t)))
        w = width - 0.40
        quad = [out * (radius + 0.12) + turn * 0.52, out * (radius - 0.55) + turn * 0.02, out * (radius - 0.58) - turn * 0.52]
        rows = np.array([[q + np.array((x, 0, 0)) for x in (-w / 2, w / 2)] for q in quad])
        tone = lin(tones[int(rng.integers(4))]) * rng.uniform(0.85, 1.2)
        front = lattice(rows, "wood", False, 20)
        back = lattice(rows - turn * 0.09, "wood", False, 20)
        front = front.facing(turn + out * 0.6)
        back = back.facing(-turn - out * 0.6)
        lip = lattice(np.stack([rows[0], rows[0] - turn * 0.09]), "wood", False).facing(out)
        bucket = merge(front, back, lip).paint(tone)
        bucket.shade(lambda p, m: np.interp(np.hypot(p[:, 1], p[:, 2]), (radius - 0.6, radius + 0.1), (0.7, 1.25)))
        parts.append(bucket)
    wheel = merge(parts)
    return wheel.shade(lambda p, m: blend(np.ones(3), lin("#8fc06a") * 1.15, 0.6 * step(0.05, 0.5, fnoise(p, 0.9, 3, 5)) * step(radius - 1.2, radius - 0.3, np.hypot(p[:, 1], p[:, 2]))))

if __name__ == "__main__":
    run("pond", ASSETS, 5, dict(zoom=1.35))

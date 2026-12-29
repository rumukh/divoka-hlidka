"""World 2, the post: what lies on the way, the actors of the tasks, traps, switches and hiding places
-> public/models/mail.glb

    blender.exe --background --factory-startup --python tools/blender/mail.py
    ... --python tools/blender/mail.py -- --only mail_letter,mail_box_street --draft     small previews of some assets

The kit lives in cave.py. She is 1.3 tall. Everything stands on z = 0 and looks to -Y. Every name begins with `mail_`,
because the game keeps the models of all files in one list. Moving parts are children, and their origin is the hinge:

* `_sign`   the blank enamel plate. Its writing lies on the plane y = 0, its middle is the origin.
* `_flag`   raised, its pole along +Z. The game turns it down around Y.
* `_flap`   closed, it hangs from the X axis. The game opens it towards -Y.
* `_left`, `_right`   leaves of doors and the parting front of hiding places, hinged on the Z axis.
* `_snow`   lies on top in winter only.

The writing, the pictures on doors, ropes and bending trees are made in the game (`src/view/round`).
"""

import json
import math
import os
import struct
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


# Deep, middle, light.
ORANGE = ("#b04a0c", "#f07c14", "#ffab45")
NAVY = ("#101f4e", "#1f3c80", "#4a6fc0")
BRASS = ("#8a5a1c", "#dc9c30", "#ffcb50", "#fff2bc")
PAPER = ("#cfb27c", "#f4e2b8", "#fff6de")
WAX = ("#74101a", "#c61f2c", "#ff6e5a")
TIMBER = ("#6b4530", "#a0704a", "#c99a66", "#ecc792")
MOSS = ("#3f6a34", "#7da548", "#c6dd74")
SNOW = ("#8fb0e6", "#dcebff", "#ffffff")
AUTUMN = ("#d9622b", "#e8a33a", "#b8402a", "#f2c14e", "#c8752a", "#e07f2a", "#a8552a")
DARK = "#1a1018"


# ============================================================================== outlines and rings


def flat(outline, y=0.0):
    """Points (x, z) as points of the plane at `y`."""
    o = np.asarray(outline, float)
    return np.stack([o[:, 0], np.full(len(o), float(y)), o[:, 1]], -1)


def rounded(w, h, r, n=4):
    """Outline of a rounded rectangle, counter-clockwise seen from -Y."""
    out = []
    for x, z, a0 in ((w / 2 - r, r - h / 2, -90), (w / 2 - r, h / 2 - r, 0), (r - w / 2, h / 2 - r, 90), (r - w / 2, r - h / 2, 180)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            out.append((x + math.cos(a) * r, z + math.sin(a) * r))
    return np.array(out)


def arch(w, foot, spring, n=14, squash=1.0):
    """A gravestone: straight sides from `foot` up to `spring`, a half circle above. Counter-clockwise."""
    a = np.linspace(0, np.pi, n + 1)
    top = np.stack([np.cos(a) * w / 2, spring + np.sin(a) * w / 2 * squash], -1)
    return np.concatenate([[(w / 2, foot)], top, [(-w / 2, foot)]])


def rim(hx, hy, z, n=24, power=5.0, turn=0.0):
    """A rounded square around Z."""
    a = (np.arange(n) + 0.5) / n * TAU
    c, s = np.cos(a), np.sin(a)
    k = (np.abs(c) ** power + np.abs(s) ** power) ** (-1 / power)
    p = np.stack([c * k * hx, s * k * hy, np.full(n, float(z))], -1)
    t = math.cos(turn), math.sin(turn)
    return np.stack([p[:, 0] * t[0] - p[:, 1] * t[1], p[:, 0] * t[1] + p[:, 1] * t[0], p[:, 2]], -1)


def ring(radius, count, z=0.0, axis="z", at=(0, 0, 0), start=0.0, turn=TAU):
    a = np.linspace(start, start + turn, count + 1)
    c, s, o = np.cos(a) * radius, np.sin(a) * radius, np.full(count + 1, float(z))
    p = {"z": (c, s, o), "y": (c, o, s), "x": (o, c, s)}[axis]
    return np.stack(p, -1) + np.asarray(at, float)


def hoop(radius, thick, count, z=0.0, axis="z", at=(0, 0, 0), sides=6, mat="gold", tone=BRASS[1]):
    return sweep(ring(radius, count, z, axis, at), thick, sides, mat, caps=(False, False)).paint(tone)


def shell(rings, mat, tones, angle=40.0, caps=(True, True)):
    """Closed rings from the bottom up, one colour for each, with flat ends."""
    rings = [np.asarray(r, float) for r in rings]
    n = len(rings[0])
    tone = np.stack([np.tile(lin(t), (n, 1)) for t in tones])
    parts = [lattice(np.stack(rings), mat, True, angle, tone).outward()]
    for r, t, wanted, way in ((rings[0], tones[0], caps[0], -1), (rings[-1], tones[-1], caps[1], 1)):
        if wanted:
            parts.append(fan(r, mat, r.mean(0), color=np.tile(lin(t), (n, 1))).facing((0, 0, way)))
    return merge(parts)


# =================================================================================== paint


def glaze(tones, low, high, seed=0.0, up=0.5):
    """Enamel and paint: deep below, light on whatever looks to the sky."""
    deep, mid, light = (lin(c) for c in tones[:3])

    def color(p, n):
        c = blend(deep, mid, 0.5 + 0.5 * step(low, high, p[:, 2]))
        return blend(c, light, np.clip(up * n[:, 2], 0, 1) + 0.09 * fnoise(p, 0.9, 2, seed) + 0.06)

    return color


def brassy(p, n):
    return blend(lin(BRASS[1]), lin(BRASS[3]), np.clip(0.15 + 0.55 * n[:, 2] - 0.25 * n[:, 1], 0, 1))


def grained(tones, seed=0.0, along=(0.35, 3.0, 3.0)):
    """Old wood: runs of light and dark along the grain, pale worn edges."""
    deep, mid, light, pale = (lin(c) for c in tones[:4])

    def color(p, n):
        run = fnoise(p * np.array(along), 1.3, 3, seed)
        c = blend(mid, light, 0.45 + 0.7 * run)
        c = blend(c, deep, 0.6 * step(0.15, 0.7, -run))
        return blend(c, pale, np.clip(0.42 * n[:, 2], 0, 1))

    return color


def snowy(p, n):
    return blend(blend(lin(SNOW[0]), lin(SNOW[1]), step(-0.7, 0.35, n[:, 2])), lin(SNOW[2]), step(0.1, 0.9, n[:, 2]))


def turfy(seed=0.0):
    def color(p, n):
        c = blend(lin(MOSS[0]), lin(MOSS[1]), 0.5 + 0.45 * n[:, 2] + 0.3 * fnoise(p, 2.2, 2, seed))
        return blend(c, lin(MOSS[2]), 0.55 * step(0.2, 0.9, fnoise(p, 4.0, 2, seed + 3)) * step(0.2, 0.8, n[:, 2]))

    return color


# ============================================================================= parts of the post


def horn(size=1.0, count=24, sides=6):
    """The post horn, as on her cap: 2 wide, 1.2 high, its middle is the origin."""
    line = [(-1.02, -0.03, 0.56), (-0.60, -0.04, 0.47), (-0.16, -0.05, 0.36), (0.28, -0.03, 0.22), (0.50, 0.0, -0.10), (0.34, 0.0, -0.45), (0.0, 0.0, -0.58)]
    line += [(-0.34, 0.0, -0.45), (-0.50, 0.0, -0.10), (-0.28, 0.05, 0.22), (0.16, 0.05, 0.36), (0.60, 0.03, 0.47), (1.0, 0.0, 0.58)]
    t = np.linspace(0, 1, count)
    r = np.interp(t, (0, 0.04, 0.10, 0.5, 0.78, 0.90, 1.0), (0.13, 0.12, 0.066, 0.092, 0.108, 0.16, 0.34))
    tube = sweep(curve(line, count), r, sides, "gold", caps=(True, True), angle=70).paint(brassy)
    return tube.moved(scale=size)


def seal(radius=0.24, mark=True, tones=WAX):
    """A blob of sealing wax; its back lies on y = 0."""
    n = 15
    a = np.arange(n) / n * TAU
    wobble = 1 + 0.09 * np.sin(3 * a + 1.0) + 0.06 * np.sin(5 * a)
    rows, tone = [], []
    for q, y, c in ((0.96, 0.0, 0), (1.06, -0.22, 1), (0.93, -0.42, 2), (0.76, -0.44, 2), (0.69, -0.30, 0), (0.0, -0.33, 1)):
        k = 1 + (wobble - 1) * min(1, q * 1.2)
        rows.append(np.stack([np.cos(a) * q * k, np.full(n, y), np.sin(a) * q * k], -1))
        tone.append(np.tile(lin(tones[c]), (n, 1)))
    parts = [lattice(np.stack(rows), "skin", True, 60, np.stack(tone)).facing((0, -1, 0))]
    if mark:
        tube = horn(0.44, 13, 4).mat("skin").paint(tones[2])
        parts.append(tube.moved((0.0, -0.33, -0.02)))
    return merge(parts).moved(scale=radius)


SIGN = (3.3, 1.26)


def plate(w=SIGN[0], h=SIGN[1], border=NAVY, corner=0.27):
    """An enamel sign with a raised edge and four brass screws."""
    outer, face = rounded(w, h, corner), rounded(w - 0.26, h - 0.26, corner - 0.11)
    rings = [flat(rounded(w - 0.12, h - 0.12, corner - 0.05), 0.19), flat(outer, 0.12), flat(outer, 0.03), flat(rounded(w - 0.12, h - 0.12, corner - 0.05), -0.04), flat(rounded(w - 0.22, h - 0.22, corner - 0.09), -0.03), flat(face, 0.0)]
    tone = np.stack([np.tile(lin(c), (len(outer), 1)) for c in (border[0], border[1], border[1], border[2], border[1], border[0])])
    parts = [lattice(np.stack(rings), "tooth", True, 60, tone).outward((0, 0.08, 0))]
    parts.append(fan(flat(face), "tooth", (0, 0, 0), color=np.tile(lin("#f6e8c6"), (len(face), 1))).facing((0, -1, 0)))
    parts[-1].c[np.linalg.norm(parts[-1].p, axis=-1) < 1e-6] = lin("#fffaf0")
    parts.append(fan(rings[0], "tooth", (0, 0.19, 0)).facing((0, 1, 0)).paint(border[0]))
    return merge(parts)


def flag(height=1.75, cloth=PAPER, trim=NAVY):
    """Up: something has been delivered. A swallowtail with a horn, on a brass pole."""
    parts = [sweep([(0, 0, -0.12), (0, 0, height)], (0.062, 0.05), 6, "gold").paint(BRASS[1])]
    parts.append(dial([(0.0, 0.10), (0.21, 0.10), (0.21, -0.12), (0.13, -0.19), (0.0, -0.19)], 12, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[3], BRASS[2]), 45))
    parts.append(orb((0, 0, height + 0.06), 0.115, "gold", BRASS[2], 8, 5))
    u, v = np.linspace(0, 1, 7), np.linspace(0, 1, 7)
    high, long = 0.82, 1.18
    rows, tone = [], []
    for q in v:
        end = long - 0.34 * (1 - abs(2 * q - 1))
        x = 0.03 + u * end
        rows.append(np.stack([x, 0.075 * np.sin(u * 5.2 + 0.4) * u ** 0.5, height - 0.12 - high * (1 - q) - 0.06 * u], -1))
        edge = min(q, 1 - q) < 0.1
        tone.append(np.stack([lin(trim[1]) if edge or k > 0.99 else blend(lin(cloth[1]), lin(cloth[2]), 0.5 + 0.5 * math.cos(k * 5.2)) for k in u]))
    parts.append(lattice(np.stack(rows), "cloth", False, 180, np.stack(tone)).facing((0, -1, 0)))
    for y in (-0.06, 0.09):
        parts.append(horn(0.27, 13, 4).moved((0.45, y, height - 0.55)))
    return merge(parts)


def flap(w=1.7, h=0.46, mat="gold", tones=BRASS):
    """The lid of the slot."""
    parts = [slab(rounded(w, h, 0.12) + (0, -h / 2 + 0.02), 0.075, mat, 0.03).paint(glaze(tones, -h, 0, up=0.7))]
    parts.append(sweep([(-w / 2 + 0.06, -0.05, 0), (w / 2 - 0.06, -0.05, 0)], 0.055, 6, "gold").paint(BRASS[1]))
    parts.append(orb((0, -0.12, -h * 0.60), 0.075, "gold", BRASS[3], 7, 5))
    return merge(parts)


def slot(w=1.7, h=0.46, mat="gold", tones=BRASS):
    """The dark opening behind the flap: its upper edge is z = 0, its frame stands out of the plane y = 0."""
    outer, inner = rounded(w + 0.24, h + 0.24, 0.17) + (0, -h / 2), rounded(w - 0.04, h - 0.04, 0.09) + (0, -h / 2)
    rows = [flat(outer, 0.05), flat(outer, -0.08), flat(rounded(w + 0.12, h + 0.12, 0.13) + (0, -h / 2), -0.11), flat(inner, -0.06), flat(inner, 0.02)]
    tone = np.stack([np.tile(lin(c), (len(outer), 1)) for c in (tones[0], tones[1], tones[2], tones[0], DARK)])
    return merge(lattice(np.stack(rows), mat, True, 45, tone).facing((0, -1, 0)), fan(rows[-1], "skin", (0, 0.02, -h / 2)).facing((0, -1, 0)).paint(DARK))


def child(parent, part, name, at=(0, 0, 0)):
    """A moving part, modelled around its own hinge, at its place in the parent."""
    o = part.object(f"{parent.name}_{name}")
    o.location, o.parent = at, parent
    return o


def hung(part, at, others, strength=0.5, distance=0.9, samples=16):
    """Occlusion of a moving part by what is behind it."""
    return occlude(part.moved(at), strength, distance, samples, others=others).moved([-v for v in at])


def fittings(body, at_sign, at_flag, at_flap, flaps, name, budget_flag=1.75):
    """Finishes a letterbox: hangs sign, flag and flap on it."""
    whole = body.object(name)
    child(whole, hung(plate(), at_sign, [body], 0.35), "sign", at_sign)
    child(whole, flag(budget_flag), "flag", at_flag)
    child(whole, hung(flaps, at_flap, [body], 0.4), "flap", at_flap)
    return whole


# ================================================================================= what she collects


def envelope(w=1.36, h=0.98, d=0.15, tones=PAPER, mat="cloth", ink=True, seal_=None):
    """A fat envelope: its back with the seal to -Y, the address and a stamp on the other side."""
    a, b = w / 2, h / 2

    def puff(x, z):
        return d * (np.clip(1 - np.abs(x / a) ** 3, 0, 1) * np.clip(1 - np.abs(z / b) ** 3, 0, 1)) ** 0.55

    def on(side):
        return lambda p: np.stack([p[:, 0], side * (0.04 + puff(p[:, 0], p[:, 2])) + p[:, 1], p[:, 2]], -1)

    deep, mid, light = (lin(c) for c in tones)
    # The body: two pillows with round corners.
    u, v = np.linspace(-1, 1, 8), np.linspace(-1, 1, 6)
    U, V = np.meshgrid(u, v)
    soft = 1 - 0.045 * (np.abs(U) * np.abs(V)) ** 7
    grid = np.stack([U * a * soft, np.zeros_like(U), V * b * soft], -1)
    edge = np.maximum(np.abs(U) ** 4, np.abs(V) ** 4)
    tone = blend(light, mid, 0.9 * edge + 0.1)
    parts = [lattice(grid, mat, False, 180, tone).facing((0, side, 0)).warped(on(side)) for side in (-1, 1)]
    line = np.concatenate([grid[0], grid[1:, -1], grid[-1, ::-1][1:], grid[::-1, 0][1:-1]])
    parts.append(lattice(np.stack([line + (0, y, 0) for y in (-0.04, 0.04)]), mat, True, 60).outward().paint(blend(deep, mid, 0.35)))
    tip = 0.17

    def leaf_(rows, cols, half, z, y, tone_, up):
        """A flap of paper on the back, with its dark edge."""
        t, q = np.linspace(0, 1, rows)[:, None], np.linspace(-1, 1, cols)[None]
        sheet = np.stack(np.broadcast_arrays(q * half(t), y, z(t, q)), -1)
        top = lattice(sheet, mat, False, 180, tone_(t, q)).facing((0, -1, 0)).warped(on(-1))
        rand = np.concatenate([sheet[:, 0], sheet[-1, 1:-1], sheet[::-1, -1]])
        return [top, lattice(np.stack([rand, rand + (0, -y * 0.95, 0)]), mat, False, 60).facing((0, 0, -up)).paint(blend(deep, mid, 0.2)).warped(on(-1))]

    # From below a wide one, from above the one that is sealed. Both have round tips.
    parts += leaf_(6, 7, lambda t: a * 0.985 * (1 - t) ** 0.94 + 0.05 * np.sin(np.pi * t), lambda t, q: -b * 0.985 + (b * 0.985 + 0.02) * t * (1 - 0.05 * q**2), -0.022, lambda t, q: blend(mid, light, 0.55 - 0.35 * t * np.ones_like(q)), -1)
    parts += leaf_(8, 7, lambda t: a * 0.985 * (1 - t**1.35) + 0.12 * np.sin(np.pi * np.clip(t, 0, 1)) ** 2, lambda t, q: b * 0.985 - (b * 0.985 + tip) * t * (1 - 0.10 * q**2 * t), -0.05, lambda t, q: blend(light, mid, 0.55 * step(0.55, 1.0, t) * np.ones_like(q)), 1)
    if seal_ is not None:
        parts.append(seal_.moved((0, -0.085 - puff(np.array(0.0), np.array(tip)), -tip + 0.03)))
    if ink:
        def stroke(x0, x1, z, thick=0.055):
            x = np.linspace(x0, x1, 5)
            wave = 0.018 * np.sin(x * 21)
            rows = np.stack([np.stack([x, np.full(5, 0.012), z + wave + e], -1) for e in (-thick / 2, thick / 2)])
            return lattice(rows, "skin", False).facing((0, 1, 0)).paint(NAVY[1]).warped(on(1))

        parts += [stroke(-0.40, 0.26, 0.05), stroke(-0.40, 0.14, -0.10), stroke(-0.40, 0.32, -0.25)]
        for size, y, c in ((0.29, 0.014, "#fffaf0"), (0.22, 0.022, "#e8641e"), (0.11, 0.030, "#ffd98a")):
            parts.append(fan(flat(rounded(size * 0.86, size, size * 0.12, 1), y), "skin").facing((0, 1, 0)).paint(c).moved((-a * 0.68, 0, b * 0.52)).warped(on(1)))
    return merge(parts)


@asset(900, ground=False)
def mail_letter():
    """A lost letter, 1.36 wide. Its middle is the origin."""
    return occlude(envelope(seal_=seal(0.235)), 0.4, 0.35, 16).object("mail_letter")


@asset(1100, ground=False)
def mail_letter_gold():
    """The golden letter at the end of a secret hollow."""
    tones = ("#a86a14", "#f0b63a", "#ffe894")
    parts = [envelope(tones=tones, mat="gold", ink=False, seal_=seal(0.25, tones=("#0c1c54", "#2348b0", "#7ca8ff")))]
    # A rim of beads.
    a, b = 0.67, 0.48
    for x, z in [(s * a, t) for s in (-1, 1) for t in (-b, 0, b)] + [(t, s * b) for s in (-1, 1) for t in (-0.34, 0, 0.34)]:
        parts.append(orb((x, 0, z), 0.052, "gold", BRASS[3], 6, 4))
    return occlude(merge(parts), 0.3, 0.35, 14).object("mail_letter_gold")


@asset(900, ground=False)
def mail_letter_open():
    """A letter that has been opened: the sheet looks out, with lines of writing and a heart."""
    w, h = 1.5, 1.0
    deep, mid, light = (lin(c) for c in PAPER)
    parts = []
    # Back wall and front pocket.
    parts.append(slab(rounded(w, h, 0.05, 2) + (0, h / 2), 0.03, "cloth").paint(mid).moved((0, 0.10, 0)))
    u, v = np.linspace(-1, 1, 7), np.linspace(0, 1, 5)
    dip = 0.42 * (1 - np.abs(u)[None] ** 1.2)
    z = v[:, None] * (h - dip)
    bulge = 0.13 * (1 - np.abs(u)[None] ** 3) * np.sin(np.pi * np.clip(v[:, None] * 0.8 + 0.1, 0, 1))
    pocket = np.stack(np.broadcast_arrays(u[None] * w / 2, -0.05 - bulge, z), -1)
    parts.append(lattice(pocket, "cloth", False, 180, blend(light, mid, 0.5 * np.abs(u)[None] ** 3 + 0.3 * (1 - v[:, None]))).facing((0, -1, 0)))
    fold = np.stack([np.stack([q * w / 2 * (1 - t), -0.075 - 0.13 * (1 - np.abs(q * (1 - t)) ** 3) * np.sin(np.pi * np.clip(t * 0.45 + 0.1, 0, 1)), np.full(5, 0.015 + 0.50 * t)], -1) for t in np.linspace(0, 1, 5) for q in [np.linspace(-1, 1, 5)]])
    parts.append(lattice(fold, "cloth", False, 180, blend(mid, light, np.repeat(np.linspace(0.8, 0.2, 5)[:, None], 5, 1))).facing((0, -1, 0)))
    rand = np.concatenate([fold[:, 0], fold[::-1, -1]])
    parts.append(lattice(np.stack([rand, rand + (0, 0.022, 0)]), "cloth", False, 60).facing((0, 0, 1)).paint(deep))
    side = np.array([[(s * w / 2, y, z_) for z_ in (0.0, h)] for s, y in ((-1, -0.05), (-1, 0.1))])
    parts.append(lattice(side, "cloth", False).facing((-1, 0, 0)).paint(deep))
    parts.append(lattice(side * (-1, 1, 1), "cloth", False).facing((1, 0, 0)).paint(deep))
    # The flap stands open.
    lid = np.array([(-w / 2, h), (w / 2, h), (0.10, h + 0.60), (-0.10, h + 0.60)])
    parts.append(slab(lid, 0.028, "cloth").paint(blend(deep, mid, 0.55)).moved((0, 0.12, 0)))
    # The sheet, a little askew, bends to the front.
    q, t = np.linspace(-1, 1, 5), np.linspace(0, 1, 6)
    page = np.stack(np.broadcast_arrays(q[None] * 0.60, 0.03 - 0.22 * np.clip(t[:, None] - 0.3, 0, 1) ** 2 + 0.03 * np.sin(q[None] * 3), 0.10 + 1.42 * t[:, None]), -1)
    sheet = [lattice(page, "cloth", False, 180, blend(light, mid, 0.25 * (1 - t[:, None]))).facing((0, -1, 0))]

    def line(x0, x1, z0, tone=NAVY[1], thick=0.05):
        x = np.linspace(x0, x1, 6)
        k = (z0 - 0.10) / 1.42
        y = 0.03 - 0.22 * max(k - 0.3, 0) ** 2 - 0.03
        return lattice(np.stack([np.stack([x, y + 0.03 * np.sin(x * 5), z0 + 0.014 * np.sin(x * 26) + e], -1) for e in (-thick / 2, thick / 2)]), "skin", False).facing((0, -1, 0)).paint(tone)

    sheet += [line(-0.44, 0.30, 1.32), line(-0.44, 0.44, 1.18), line(-0.44, 0.18, 1.04), line(-0.44, 0.36, 0.90)]
    heart = [(0, -1.0), (0.62, -0.30), (0.95, 0.25), (0.80, 0.72), (0.40, 0.80), (0, 0.42), (-0.40, 0.80), (-0.80, 0.72), (-0.95, 0.25), (-0.62, -0.30)]
    sheet.append(slab(np.array(heart) * 0.12, 0.02, "skin").paint(WAX[1]).moved((0.40, -0.05, 1.05)))
    parts.append(merge(sheet).moved((0.03, 0, 0), (0, 0.07, 0)))
    return occlude(merge(parts), 0.4, 0.5, 18).object("mail_letter_open")


def perforated(w, h, teeth_x, teeth_z, depth=0.055):
    """Outline of a stamp: round bites along all four sides."""
    out = []

    def side(a, b, count):
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / count
        long = np.linalg.norm(d)
        inward = np.array((-d[1], d[0])) / long
        for k in range(count):
            m = a + d * (k + 0.5)
            for t in (-0.34, -0.17, 0.17, 0.34):
                deep = depth if abs(t) < 0.3 else 0
                out.append(m + d * t + inward * deep * 1.6)

    x, z = w / 2, h / 2
    side((-x, -z), (x, -z), teeth_x)
    side((x, -z), (x, z), teeth_z)
    side((x, z), (-x, z), teeth_x)
    side((-x, z), (-x, -z), teeth_z)
    return np.array(out)


@asset(2100, ground=False)
def mail_stamp():
    """A rare stamp, 1.24 wide: a glider before the evening sun. Child `mail_stamp_frame`, a golden ring that turns around it."""
    w, h, thick = 1.16, 1.42, 0.13
    edge = perforated(w, h, 6, 7, 0.062)
    inner = edge * (1 - 0.05 / np.abs(edge).max())
    n = len(edge)
    tone = np.stack([np.tile(lin(c), (n, 1)) for c in ("#e8dcc0", "#fff8e8", "#fff8e8", "#e8dcc0")])
    parts = [lattice(np.stack([flat(inner, thick / 2), flat(edge, thick / 2 - 0.03), flat(edge, 0.03 - thick / 2), flat(inner, -thick / 2)]), "skin", True, 40, tone).outward((0, 0, 0))]
    parts += [fan(flat(inner, s * thick / 2), "skin", (0, s * thick / 2, 0)).facing((0, s, 0)).paint("#fff8e8") for s in (-1, 1)]

    def picture():
        """The picture in the plane y = 0, looking to -Y; higher layers lie nearer."""
        pw, ph = 0.90, 1.16
        ground_ = rounded(pw, ph, 0.05, 2)
        rows = np.linspace(-ph / 2, ph / 2, 7)
        sky = np.stack([np.stack([np.linspace(-pw / 2, pw / 2, 3), np.zeros(3), np.full(3, z)], -1) for z in rows])
        glow = ramp(np.linspace(0, 1, 7), (0, "#1c2f78"), (0.30, "#c8387a"), (0.48, "#ff8a3c"), (0.62, "#ffc25a"), (1, "#2f7fc8"))
        out = [lattice(sky, "skin", False, 180, np.repeat(glow[:, None], 3, 1)).facing((0, -1, 0))]
        out.append(lattice(np.stack([flat(ground_, 0.0), flat(rounded(pw + 0.05, ph + 0.05, 0.07, 2), -0.03), flat(rounded(pw + 0.1, ph + 0.1, 0.09, 2), 0.0)]), "gold", True, 60).facing((0, -1, 0)).paint(BRASS[2]))
        a = np.arange(14) / 14 * TAU
        sun = np.stack([np.cos(a) * 0.27, np.full(14, -0.012), np.sin(a) * 0.27 + 0.16], -1)
        out.append(fan(sun, "skin", (0, -0.03, 0.16)).facing((0, -1, 0)).paint("#fff0a8"))
        for z0, amp, k, c, y in ((-0.22, 0.09, 4.2, "#5a3f9a", -0.02), (-0.36, 0.10, 6.0, "#2c3c86", -0.032), (-0.47, 0.05, 9.0, "#16285e", -0.044)):
            x = np.linspace(-pw / 2, pw / 2, 9)
            top = z0 + amp * np.sin(x * k + z0 * 20)
            hill = np.stack([np.stack([x, np.full(9, y), np.full(9, -ph / 2)], -1), np.stack([x, np.full(9, y), top], -1)])
            out.append(lattice(hill, "skin", False).facing((0, -1, 0)).paint(c))
        # She glides: four paws, the fur stretched between them, two ears and a feather of a tail.
        half = [(0.0, 0.315), (0.035, 0.33), (0.075, 0.385), (0.105, 0.335), (0.10, 0.255), (0.145, 0.225), (0.31, 0.30), (0.345, 0.26), (0.255, 0.10), (0.25, -0.02), (0.31, -0.135), (0.26, -0.155), (0.075, -0.085), (0.12, -0.235), (0.085, -0.38), (0.0, -0.45)]
        shape = np.array(half + [(-x, z) for x, z in half[::-1][1:-1]])[::-1]
        out.append(slab(shape * 0.96 + (0, 0.17), 0.05, "skin", 0.012).paint("#2a1f50").moved((0.02, -0.02, 0.0), (0, 0.14, 0)))
        return merge(out)

    parts.append(picture().moved((0, -thick / 2 - 0.004, 0)))
    parts.append(picture().moved((0, thick / 2 + 0.004, 0), (0, 0, np.pi)))
    whole = occlude(merge(parts), 0.3, 0.3, 14).object("mail_stamp")
    n = 30
    a = np.arange(n) / n * TAU
    line = np.stack([np.cos(a) * 0.98, np.zeros(n), np.sin(a) * 1.10], -1)
    band = [(-0.05, -0.10), (0.03, -0.12), (0.075, 0.0), (0.03, 0.12), (-0.05, 0.10)]
    hoop_ = sweep(np.concatenate([line, line[:1]]), 1.0, 5, "gold", caps=(False, False), section=band, up=(0, 1, 0), angle=50).paint(brassy)
    gems = [hoop_]
    for k in range(8):
        t = k / 8 * TAU
        at = (math.cos(t) * 0.98, 0, math.sin(t) * 1.10)
        gems.append(orb(at, 0.10 if k % 2 else 0.15, "gold", BRASS[3] if k % 2 else BRASS[2], 7, 5))
    child(whole, merge(gems), "frame")
    return whole


def nut(profile, sides, tones, cap=3, lean=0.0):
    """A hazelnut turned around Z: the first rows are the pale scar at its foot."""
    rows = len(profile)
    a = np.arange(sides) / sides * TAU
    p = np.stack([np.stack([np.cos(a) * r, np.sin(a) * r * 0.94, np.full(sides, z)], -1) for r, z in profile])
    streak = 1 + 0.14 * np.cos(a * sides / 2)[None, :, None]
    c = np.stack([np.tile(lin(tones[0] if i < cap else tones[1]), (sides, 1)) for i in range(rows)])
    t = np.linspace(0, 1, rows)[:, None]
    c = blend(c, lin(tones[2]), np.where(np.arange(rows)[:, None] >= cap, 0.75 * step(0.5, 0.95, t), 0)) * np.where(np.arange(rows)[:, None, None] >= cap, streak, 1)
    return lattice(p, "skin", True, 180, np.clip(c, 0, 1)).outward((0, 0, 0)).moved(rotation=(lean, 0, 0))


NUT = ("#e8c890", "#b4682c", "#f0b468")


@asset(120, ground=False)
def mail_nut_a():
    """A hazelnut, 0.62 high. Its middle is the origin."""
    return nut([(0.0, -0.27), (0.17, -0.255), (0.27, -0.16), (0.315, 0.0), (0.27, 0.15), (0.14, 0.27), (0.0, 0.33)], 9, NUT, 2).object("mail_nut_a")


@asset(120, ground=False)
def mail_nut_b():
    """One that still sits in its frill of green."""
    kernel = nut([(0.27, -0.06), (0.285, 0.05), (0.235, 0.18), (0.11, 0.29), (0.0, 0.34)], 8, NUT, 0)
    n = 12
    a = np.arange(n) / n * TAU
    odd = np.arange(n) % 2
    rows = [np.stack([np.cos(a) * r, np.sin(a) * r, np.full(n, z)], -1) for r, z in ((0.0, -0.34), (0.26, -0.24))]
    rows.append(np.stack([np.cos(a) * (0.35 + 0.05 * odd), np.sin(a) * (0.35 + 0.05 * odd), -0.03 + 0.17 * odd], -1))
    c = np.stack([np.tile(lin("#4f7a2c"), (n, 1)), np.tile(lin("#7fb03c"), (n, 1)), np.where(odd[:, None], lin("#d4e67c"), lin("#8fbc48"))])
    husk = lattice(np.stack(rows), "skin", True, 180, c).outward((0, 0, 0.1))
    return merge(kernel, husk).object("mail_nut_b")


@asset(120, ground=False)
def mail_nut_c():
    """A long one, darker, with a leaf."""
    kernel = nut([(0.0, -0.32), (0.15, -0.30), (0.235, -0.18), (0.27, 0.0), (0.22, 0.19), (0.0, 0.38)], 8, ("#e0bc84", "#8f4a22", "#dc9a52"), 2, 0.12)
    leaf = np.array([(0.0, 0.0), (0.13, 0.10), (0.17, 0.26), (0.08, 0.42), (0.0, 0.52), (-0.08, 0.42), (-0.17, 0.26), (-0.13, 0.10)])
    p = np.stack([leaf[:, 0], -0.03 - 0.35 * np.abs(leaf[:, 0]), leaf[:, 1]], -1)
    blade = fan(p, "cloth", (0, 0.0, 0.25)).facing((0, -1, 0)).paint(lambda q, n: blend(lin("#5c8a30"), lin("#d2e070"), step(0.0, 0.5, q[:, 2])))
    return merge(kernel, blade.moved((0.05, -0.06, 0.24), (0.5, 0.35, 0.3), 0.85)).object("mail_nut_c")


def pine_cone(size=1.0, rows=8, per=8, seed=1):
    """A pine cone along Z, 1 high at size 1, with its middle in the origin."""
    rng = np.random.default_rng(seed)
    outline = [(0.0, -0.46), (0.20, -0.42), (0.29, -0.22), (0.28, 0.0), (0.19, 0.24), (0.0, 0.42)]
    parts = [turned_shape(outline, 6, "skin", ("#4a2818",) * 6, 180).outward((0, 0, 0))]
    for i in range(rows):
        t = i / (rows - 1)
        z = -0.40 + 0.80 * t
        r = float(np.interp(z, [q[1] for q in outline], [q[0] for q in outline]))
        n = max(4, round(per * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 0.8 + 0.2)))))
        for k in range(n):
            a = (k + 0.5 * (i % 2)) / n * TAU + rng.uniform(-0.05, 0.05)
            wide = min(0.17, math.pi * (r + 0.09) / n * 1.18)
            long = 0.15 * (1.0 - 0.35 * t)
            out, side, up = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0)), np.array((0, 0, 1.0))
            root, low = out * r * 0.75 + up * (z + 0.06), out * r * 0.8 + up * (z - 0.09)
            tip = out * (r + long) + up * (z + 0.045 + 0.05 * t)
            wing = out * (r + long * 0.62) + up * (z + 0.03 + 0.05 * t)
            v = np.array([root, wing - side * wide, tip, wing + side * wide, low])
            scale = Part(v, [(0, 1, 2), (0, 2, 3), (4, 2, 1), (4, 3, 2)], "skin")
            # Shaded as one round thing, with a light edge on each scale.
            nose = {0: up, 1: out * 0.7 - side * 0.5 + up * 0.5, 2: out + up * 0.45, 3: out * 0.7 + side * 0.5 + up * 0.5, 4: -up * 0.6 + out * 0.6}
            scale.n = np.array([nose[q] / np.linalg.norm(nose[q]) for q in range(5)])[scale.f]
            tone = rng.uniform(0.85, 1.15)
            c = np.array([lin("#6a3c22"), lin("#a86a3a"), lin("#e8b878"), lin("#a86a3a"), lin("#4a2818")]) * tone
            scale.c = np.clip(c, 0, 1)[scale.f]
            parts.append(scale)
    return merge(parts).moved(scale=size)


@asset(420, ground=False)
def mail_cone():
    """A pine cone, 0.8 long. It is thrown; its middle is the origin."""
    return pine_cone(0.86).object("mail_cone")


@asset(1200)
def mail_cones():
    """Five cones in a heap, on a few needles."""
    parts = []
    places = [((-0.42, -0.08, 0.27), (1.45, 0.2, 0.5), 0.84), ((0.40, -0.16, 0.26), (1.5, -0.1, -0.7), 0.80), ((0.02, 0.36, 0.27), (1.4, 0.0, 1.9), 0.86), ((0.02, -0.04, 0.70), (1.25, 0.3, 0.1), 0.84), ((0.05, -0.62, 0.22), (1.5, 0.3, 1.2), 0.66)]
    for k, (at, turn, size) in enumerate(places):
        parts.append(pine_cone(size, 7, 7, k + 3).moved(at, turn))
    rng = np.random.default_rng(5)
    for k in range(16):
        a = k / 16 * TAU + rng.uniform(-0.2, 0.2)
        foot = np.array((math.cos(a) * 0.45, math.sin(a) * 0.4, 0.03))
        way = np.array((math.cos(a + rng.uniform(-0.5, 0.5)), math.sin(a + rng.uniform(-0.5, 0.5)), rng.uniform(0.0, 0.25))) * rng.uniform(0.35, 0.55)
        parts.append(sweep([foot, foot + way], (0.022, 0.008), 3, "skin", caps=(False, False)).paint(("#7fa04a", "#a8b85c", "#c89a50")[k % 3]))
    return occlude(merge(parts), 0.55, 0.4, 16, ground=0.0).object("mail_cones")


# =================================================================================== letterboxes
#
# Four of a family: orange from the post, a cream plate with a navy edge, the same flag. The plates are as wide as a
# word of nine letters and hang where she cannot hide them.


def pebbles(places, seed, tris, low="#6f6a80", high="#c9c2c4", mat="rock", cell=0.07):
    """Field stones melted into one Part: (x, y, z, rx, ry, rz, turn)."""
    rng = np.random.default_rng(seed)
    lo = np.min([(x - a, y - b, z - c) for x, y, z, a, b, c, _ in places], 0) - 0.25
    hi = np.max([(x + a, y + b, z + c) for x, y, z, a, b, c, _ in places], 0) + 0.25
    clay = Clay(lo, hi, cell)
    tones, where = [], []
    for x, y, z, a, b, c, t in places:
        clay.add(ball((x, y, z), (a, b, c), (rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), t)), 0.035)
        tones.append(blend(lin(low), lin(high), rng.uniform(0.25, 0.8)) * (1 + 0.10 * rng.normal(size=3)))
        where.append((x, y, z))
    body = clay.keep(low=-0.12, k=0.04).body(2)
    body.push(0.025 * fnoise(body.v, 2.6, 2, seed))
    ridge = body.ridges(16)
    near = np.argmin(np.linalg.norm(body.v[:, None] - np.array(where)[None], axis=-1), 1)

    def color(p, n):
        c = np.array(tones)[near]
        c = blend(c, lin(high), 0.35 * step(0.1, 0.9, ridge) + 0.2 * np.clip(n[:, 2], 0, 1))
        c = blend(c, lin("#3a3450"), 0.75 * step(0.1, 0.9, -ridge))
        return blend(c, lin(MOSS[1]), 0.55 * step(0.25, 0.7, fnoise(p, 1.5, 2, seed + 4)) * step(0.1, 0.7, n[:, 2]))

    return body.paint(np.clip(color(body.v, body.normals()), 0, 1)).reduce(tris, mat).box_mapped()


def blades(places, seed, tones=("#4f7a34", "#a9cf5c"), high=0.42, wide=0.055):
    """Tufts of grass out of real blades: (x, y, count)."""
    rng = np.random.default_rng(seed)
    parts = []
    for x, y, count in places:
        for k in range(count):
            a = k / count * TAU + rng.uniform(-0.4, 0.4)
            h = high * rng.uniform(0.65, 1.15)
            d = np.array((math.cos(a), math.sin(a), 0)) * h * rng.uniform(0.25, 0.75)
            side = np.array((-math.sin(a), math.cos(a), 0)) * wide
            foot = np.array((x + rng.uniform(-0.08, 0.08), y + rng.uniform(-0.06, 0.06), -0.03))
            mid, tip = foot + d * 0.35 + (0, 0, h * 0.62), foot + d + (0, 0, h * 0.95)
            v = np.array([foot - side, foot + side, mid + side * 0.8, mid - side * 0.8, tip])
            c = np.array([lin(tones[0]) * 0.7, lin(tones[0]) * 0.7, blend(lin(tones[0]), lin(tones[1]), 0.6), blend(lin(tones[0]), lin(tones[1]), 0.6), lin(tones[1])])
            blade = Part(v, [(0, 1, 2), (0, 2, 3), (3, 2, 4)], "cloth").facing((-d[0], -d[1], 0.4))
            blade.c = np.clip(c, 0, 1)[blade.f]
            blade.n = blade.n * 0.4 + np.array((0, 0, 0.8))
            blade.n /= np.linalg.norm(blade.n, axis=-1, keepdims=True)
            parts.append(blade)
    return merge(parts)


def leafed(kind, size, tones, bend=0.25):
    """A single leaf, lying in the XY plane with its stalk at the origin and its tip along +Y. Both sides show (`cloth`)."""
    half = {
        "beech": [(0.0, 0.0), (0.16, 0.12), (0.27, 0.36), (0.25, 0.62), (0.13, 0.85), (0.0, 1.0)],
        "oak": [(0.0, 0.0), (0.08, 0.10), (0.20, 0.20), (0.14, 0.34), (0.30, 0.46), (0.19, 0.60), (0.27, 0.76), (0.12, 0.92), (0.0, 1.0)],
        "maple": [(0.0, 0.0), (0.10, 0.12), (0.42, 0.10), (0.34, 0.27), (0.58, 0.52), (0.30, 0.52), (0.32, 0.70), (0.12, 0.66), (0.0, 1.0)],
    }[kind]
    q = np.array(half)
    n = len(q)
    lift = lambda x, y: -bend * (y - 0.45) ** 2 + 0.55 * np.abs(x)  # noqa: E731
    right = np.stack([q[:, 0], q[:, 1], lift(q[:, 0], q[:, 1])], -1)
    left = right * (-1, 1, 1)
    spine = np.stack([np.zeros(n), q[:, 1], lift(np.zeros(n), q[:, 1])], -1)
    v = np.concatenate([spine, right, left]) * size
    f = [t for i in range(n - 1) for t in ((i, n + i, n + i + 1), (i, n + i + 1, i + 1), (i, 2 * n + i + 1, 2 * n + i), (i, i + 1, 2 * n + i + 1))]
    part = Part(v, f, "cloth").smooth(180).facing((0, 0, 1))
    deep, light = lin(tones[0]), lin(tones[1])
    part.c = blend(light, deep, np.clip(np.abs(part.p[..., 0]) / size * 1.7 + 0.12, 0, 1))
    return part


def scattered(places, seed, kinds=("oak", "beech", "maple"), size=(0.34, 0.5)):
    """Autumn leaves on a surface: (x, y, z, normal)."""
    rng = np.random.default_rng(seed)
    parts = []
    for k, (x, y, z, up) in enumerate(places):
        tone = lin(AUTUMN[int(rng.integers(len(AUTUMN)))]) * rng.uniform(0.85, 1.1)
        leaf = leafed(kinds[k % len(kinds)], rng.uniform(*size), (tone * 0.72, np.clip(tone * 1.25, 0, 1)), rng.uniform(0.1, 0.5))
        turn = Matrix.Rotation(rng.uniform(0, TAU), 4, "Z")
        tilt = Vector((0, 0, 1)).rotation_difference(Vector(up)).to_matrix().to_4x4()
        wag = Matrix.Rotation(rng.uniform(-0.3, 0.3), 4, "X") @ Matrix.Rotation(rng.uniform(-0.3, 0.3), 4, "Y")
        parts.append(leaf.moved(matrix=Matrix.Translation((x, y, z)) @ tilt @ wag @ turn @ Matrix.Translation((0, -0.2, 0.02))))
    return merge(parts)


def cushion(lumps, tris, seed, paint_=snowy, mat="cloth", cell=0.06, noise=0.03, low=None):
    """Snow or moss that lies on something: balls (x, y, z, rx, ry, rz) melted together."""
    lo = np.min([(x - a, y - b, z - c) for x, y, z, a, b, c in lumps], 0) - 0.3
    hi = np.max([(x + a, y + b, z + c) for x, y, z, a, b, c in lumps], 0) + 0.3
    clay = Clay(lo, hi, cell)
    for x, y, z, a, b, c in lumps:
        clay.add(ball((x, y, z), (a, b, c)), 0.16)
    if low is not None:
        clay.keep(low=low, k=0.05)
    body = clay.body(2)
    body.push(noise * fnoise(body.v, 1.8, 2, seed))
    return body.paint(paint_).reduce(tris, mat)


def icicles(places):
    """(x, y, z, length)"""
    parts = []
    for x, y, z, long in places:
        parts.append(turned_shape([(0.075, 0.03), (0.055, -long * 0.35), (0.028, -long * 0.75), (0.0, -long)], 5, "glass", ("#d4e8ff", "#c4dcff", "#dcecff", "#ffffff"), 180).outward((0, 0, -long / 3)).moved((x, y, z)))
    return merge(parts)


def standing(foot_y=0.0, high=1.35):
    """The foot of a street box: a navy post with brass rings on a round stone."""
    parts = [turned_shape([(0.66, -0.15), (0.68, 0.10), (0.60, 0.20), (0.30, 0.24)], 14, "stone", ("#6d6878", "#a8a2ac", "#cfc8c8", "#a8a2ac"), 40)]
    parts.append(turned_shape([(0.36, 0.20), (0.33, 0.30), (0.20, 0.42), (0.175, 0.70), (0.175, high - 0.25), (0.30, high - 0.05), (0.34, high + 0.05)], 12, "metal", (NAVY[1],) * 5 + (NAVY[2], NAVY[1]), 60))
    parts.append(hoop(0.205, 0.05, 12, 0.52, tone=BRASS[2]))
    return merge(parts).moved((0, foot_y, 0))


@asset(3000)
def mail_box_street():
    """The box of every Czech street: orange, under a round navy roof, with the horn in its gable."""
    w, spring, top = 2.5, 2.95, 4.2
    parts = [standing()]
    front = slab(arch(w, 1.32, spring, 16), 1.7, "skin", 0.11, 40).moved((0, 0.85, 0))
    parts.append(front.paint(glaze(ORANGE, 1.2, 3.4, 1)))
    # A lighter bead runs along the front edge, and a navy skirt around the foot.
    bead = flat(arch(w - 0.16, 1.36, spring, 16), -0.865)
    parts.append(sweep(bead, 0.045, 5, "skin", caps=(False, False)).paint(ORANGE[2]))
    parts.append(shell([rim(1.18, 0.80, 1.10), rim(1.34, 0.94, 1.20), rim(1.34, 0.94, 1.38), rim(1.22, 0.84, 1.44)], "skin", (NAVY[0], NAVY[1], NAVY[2], NAVY[1]), 40))
    # The roof: a bent sheet with a rolled brass edge.
    a = np.linspace(-0.20, np.pi + 0.20, 19)
    section = np.array([(1.27, -1.12), (1.42, -1.12), (1.42, 0.96), (1.27, 0.96)])
    sheet = np.stack([np.stack([np.cos(t) * section[:, 0], section[:, 1], spring + np.sin(t) * section[:, 0]], -1) for t in a])
    roof = merge(lattice(sheet, "skin", True, 40), fan(sheet[0], "skin").facing((0, 0, -1)), fan(sheet[-1], "skin").facing((0, 0, -1)))
    parts.append(roof.outward((0, -0.1, spring)).paint(glaze(NAVY, 2.4, 4.0, 3, 0.65)))
    for y in (-1.12, 0.96):
        parts.append(sweep(np.stack([np.cos(a) * 1.345, np.full(19, y), spring + np.sin(a) * 1.345], -1), 0.085, 6, "gold").paint(brassy))
    parts.append(horn(0.66).moved((0, -0.95, 3.62)))
    parts.append(slot(1.62, 0.42).moved((0, -0.86, 3.06)))
    body = merge(parts)
    whole = fittings(occlude(body, 0.6, 1.0, 20, ground=0.0), (0, -1.14, 1.98), (1.56, -0.42, 2.86), (0, -0.955, 3.05), flap(1.62, 0.42), "mail_box_street")
    snow = cushion([(math.cos(t) * 1.32, y, spring + math.sin(t) * 1.40, 0.42, 0.62, 0.20) for t in (1.05, 1.32, 1.57, 1.82, 2.1) for y in (-0.62, 0.45)] + [(0.95, -0.6, 3.98, 0.3, 0.4, 0.14)], 200, 3)
    child(whole, snow, "snow")
    return whole


def tit():
    """The head of a great tit that looks out of its hole; the middle of the hole is the origin."""

    def coat(p, n):
        x, z = np.abs(p[:, 0]), p[:, 2]
        c = np.tile(lin("#1d2440"), (len(p), 1))
        c = blend(c, lin("#fffaf0"), step(0.085, 0.10, x) * step(-0.135, -0.115, z) * step(0.065, 0.045, z))
        return blend(c, lin("#ffd23a"), step(-0.13, -0.15, z) * step(0.03, 0.05, x))

    parts = [orb((0, 0.03, -0.02), 0.262, "skin", "#ffffff", 22, 17, 0.96).paint(coat)]
    parts.append(turned_shape([(0.075, 0.0), (0.055, 0.09), (0.0, 0.2)], 7, "skin", ("#d8841c", "#f6a930", "#ffcf6a"), 180).outward((0, 0, 0.05)).moved((0, -0.205, -0.035), (math.pi / 2 + 0.12, 0, 0)))
    for s in (-1, 1):
        parts.append(orb((s * 0.105, -0.185, 0.055), 0.056, "eye", "#0c0810", 10, 7))
        parts.append(orb((s * 0.105 + 0.018, -0.234, 0.079), 0.021, "glow", lin("#ffffff") * 0.8, 6, 4))
    return merge(parts)


@asset(3900)
def mail_box_bird():
    """A birdhouse with a slot. Child `mail_box_bird_guest`: somebody looks out of the round hole."""
    rng = np.random.default_rng(9)
    parts = [post((0.05, 0.05, -0.2), (0, 0.05, 1.55), 0.24, 0.19, TIMBER[1], 8, seed=4, rows=5)]
    for s in (-1, 1):
        parts.append(sweep([(s * 0.12, 0.05, 0.86), (s * 0.72, 0.05, 1.42)], 0.085, 6, "wood").paint(TIMBER[1]))
    eaves, ridge, foot, half, deep = 3.02, 4.12, 1.36, 1.20, 0.76
    gable = lambda x: eaves + (ridge - eaves) * (1 - abs(x) / half)  # noqa: E731
    xs = np.linspace(-half, half, 6)
    for i in range(5):
        x0, x1 = xs[i] + 0.012, xs[i + 1] - 0.012
        middle = [(0.0, gable(0.0))] if x0 < 0 < x1 else []
        dz = rng.uniform(-0.05, 0.03)
        outline = np.array([(x0, foot + dz), (x1, foot + dz), (x1, gable(x1)), *middle, (x0, gable(x0))])
        tone = lin((TIMBER[2], TIMBER[1], "#b98350", TIMBER[2], "#a87848")[i]) * rng.uniform(0.92, 1.1)
        board = slab(outline, 0.13, "wood", 0.03).moved((0, -deep + 0.13 + rng.uniform(-0.012, 0.012), 0))
        parts.append(board.paint(lambda p, n, t=tone: np.clip(t * (0.72 + 0.4 * step(1.2, 3.6, p[:, 2]) + 0.14 * fnoise(p * np.array((3, 3, 0.4)), 1.5, 2, 5))[:, None], 0, 1)))
    for s in (-1, 1):
        for k in range(3):
            z0, z1 = foot + k * 0.56 + 0.01, foot + (k + 1) * 0.56 - 0.01
            tone = lin(("#a87848", TIMBER[1], TIMBER[2])[(k + (s > 0)) % 3])
            parts.append(box((0.12, 2 * deep - 0.10, z1 - z0), "wood", 0.03, (s * (half - 0.05), 0.02, (z0 + z1) / 2)).paint(tone))
    back = flat(np.array([(-half, foot), (half, foot), (half, eaves), (0, ridge), (-half, eaves)]), deep)
    parts.append(fan(back, "wood").facing((0, 1, 0)).paint(TIMBER[1]))
    parts.append(box((2 * half, 2 * deep, 0.12), "wood", 0.03, (0, 0, foot)).paint(TIMBER[0]))
    # Orange shingles on both sides of the roof.
    low, high = (1.66, 2.74), (0.0, 4.30)
    for s in (-1, 1):

        def surface(u, v, s=s, sink=0.0):
            t = np.asarray(v) / 5
            bow = 0.05 * np.sin(np.pi * np.clip(t, 0, 1))
            x, z = low[0] + (high[0] - low[0]) * t, low[1] + (high[1] - low[1]) * t - bow - sink
            return np.stack(np.broadcast_arrays(s * x, -1.10 + 2.08 * np.asarray(u), z), -1)

        parts.append(shingles(surface, [6, 6, 6, 6, 6], ("#d8640f", "#f08a26", "#c4560e", "#f79a38", "#e4741a"), 6 + s, closed=False, tip=(0.30, 0.0), lift=0.075, thick=0.05))
        u, v = np.meshgrid(np.linspace(0, 1, 2), np.linspace(0, 5, 3))
        parts.append(lattice(surface(u, v, sink=0.05), "wood", False).facing((s * -0.5, 0, -1)).paint(TIMBER[0]))
        for y in (-1.11, 0.98):
            parts.append(batten((s * 1.68, 2.70), (s * -0.03, 4.31), 0.17, 0.09, "skin", NAVY[1], 0, True).moved((0, y + (0.09 if y > 0 else 0), 0)))
    parts.append(sweep([(0, -1.26, 4.33), (0, 1.08, 4.33)], 0.10, 7, "skin").paint(NAVY[1]))
    parts += [orb((0, y, 4.33), 0.15, "gold", BRASS[2], 9, 6) for y in (-1.28, 1.1)]
    hole = dial([(0.46, 0.02), (0.46, -0.10), (0.40, -0.15), (0.33, -0.12), (0.32, 0.0)], 20, "skin", (ORANGE[0], ORANGE[1], ORANGE[2], ORANGE[1], DARK), 50)
    dark = fan(ring(0.32, 20, 0.0, "y")[:-1], "skin").facing((0, -1, 0)).paint(DARK)
    parts.append(merge(hole, dark).moved((0, -deep - 0.01, 3.60)))
    parts.append(slot(1.5, 0.36, "skin", ORANGE).moved((0, -deep - 0.01, 3.03)))
    parts.append(blades([(0.32, -0.1, 5), (-0.28, 0.15, 5), (0.1, 0.3, 4)], 4))
    body = merge(parts)
    whole = fittings(occlude(body, 0.6, 1.0, 20, ground=0.0), (0, -1.05, 1.98), (1.46, -0.30, 2.62), (0, -deep - 0.105, 3.02), flap(1.5, 0.36, "skin", ORANGE), "mail_box_bird")
    child(whole, tit(), "guest", (0, -deep - 0.02, 3.58))
    lumps = [(s * x, y, z, 0.40, 0.62, 0.24) for s in (-1, 1) for x, z in ((0.16, 4.36), (0.50, 4.03), (0.84, 3.70), (1.16, 3.38), (1.42, 3.10)) for y in (-0.66, 0.0, 0.52)]
    child(whole, cushion(lumps, 300, 5), "snow")
    return whole


def snail(size=1.0):
    """A snail that looks to -X, on z = 0; 1 long at size 1."""
    clay = Clay((-0.75, -0.3, -0.05), (0.7, 0.3, 0.75), 0.03)
    clay.add(path([(0.55, 0, 0.05), (0.1, 0, 0.10), (-0.36, 0, 0.13), (-0.50, 0, 0.34)], (0.05, 0.13, 0.12, 0.13)), 0.05)
    body = clay.keep(low=0.0, k=0.02).body(2).paint(lambda p, n: blend(lin("#b98a5a"), lin("#f4d8a8"), 0.5 + 0.5 * n[:, 2])).reduce(110, "skin")
    parts = [body]
    t = np.linspace(0, 1, 22)
    a = t * TAU * 2.1 - 0.6
    r = 0.30 * (1 - 0.86 * t) + 0.02
    spiral = np.stack([0.12 + np.cos(a) * r, np.zeros(22), 0.42 + np.sin(a) * r], -1)
    parts.append(sweep(spiral, 0.17 * (1 - 0.62 * t), 7, "skin").paint(lambda p, n: blend(lin("#c8642c"), lin("#ffd08a"), 0.45 + 0.4 * n[:, 2] + 0.35 * np.sin(np.arctan2(p[:, 2] - 0.42, p[:, 0] - 0.12) * 7))))
    for s in (-1, 1):
        parts.append(sweep([(-0.52, s * 0.05, 0.42), (-0.60, s * 0.10, 0.64)], (0.025, 0.018), 4, "skin", caps=(False, False)).paint("#f4d8a8"))
        parts.append(orb((-0.60, s * 0.10, 0.66), 0.045, "eye", "#100c14", 6, 4))
    return merge(parts).moved(scale=size)


def calm(part):
    """Mushroom caps of the kit glow by themselves; here the sun shines on them."""
    for name in ("cap", "glow"):
        part.m[part.m == cave.MATS.index(name)] = cave.MATS.index("skin")
    return part


def toadstool(at, high, wide, seed, tones=("#8a2418", "#d8461c", "#f7742a", "#ffb060", "#fff0d4", "#e8a878", "#fff6e0"), columns=10, spots=3):
    """A small one, for the foot of something."""
    x, y, z = at
    a = seed * 2.4
    top = (x + math.cos(a) * 0.12 * high, y + math.sin(a) * 0.12 * high, z + high * 0.74)
    profile = [(0, z + high), (0.55 * wide, z + high * 0.93), (0.92 * wide, z + high * 0.76), (wide, z + high * 0.62)]
    places = [(0.25, 0.20, 0.15 * wide), (0.6, 0.62, 0.14 * wide), (0.55, 0.92, 0.12 * wide)][:spots]
    return calm(cave._toadstool(profile, [(x, y, z - 0.08), (x, y, z + high * 0.35), top], [0.30 * wide, 0.22 * wide, 0.19 * wide], tones, ("#b9a08a", "#ecd9bd", "#fff6e4"), columns=columns, rows=4, gills=5, sides=6, stem_rows=3, tilt=(0.12 * math.cos(a), 0.12 * math.sin(a)), wave=(0.03 * wide, 2), seed=seed, depth=0.10 * high, spots=places, spot_sides=6))


@asset(3700)
def mail_box_log():
    """A carved stump under a red cap. A snail lives on it."""
    clay = Clay((-2.0, -1.9, -0.3), (2.0, 1.9, 3.5), 0.065)
    clay.add(path([(0, 0.05, -0.2), (0.03, 0.05, 0.8), (-0.03, 0.05, 2.0), (0.02, 0.05, 3.2)], (1.30, 1.14, 1.04, 1.06)), 0.05)
    for k, a in enumerate((-2.5, -1.0, -0.1, 1.0, 2.1, 3.0)):
        d = np.array((math.cos(a), math.sin(a)))
        clay.add(path([(*d * 0.75, 0.95), (*d * 1.18, 0.38), (*d * (1.55 + 0.12 * (k % 2)), 0.02)], (0.40, 0.33, 0.14)), 0.22)
    # The front is planed.
    clay.cut(block((0, -1.62, 1.95), (2.6, 1.30, 2.6), 0.10), 0.05)
    clay.keep(low=-0.2, high=3.15, k=0.05)
    body = clay.body(2)
    body.push(0.055 * fnoise(body.v * np.array((1, 1, 0.22)), 2.3, 3, 6) * step(-0.99, -0.90, body.v[:, 1]))
    ridge = body.ridges(24)

    def color(p, n):
        run = fnoise(p * np.array((1.6, 1.6, 0.25)), 1.6, 3, 8)
        c = blend(lin("#7d5a48"), lin("#b08a64"), step(-0.1, 0.6, run))
        c = blend(c, lin("#d3b48a"), 0.6 * step(0.1, 0.9, ridge))
        c = blend(c, lin("#4a3240"), 0.8 * step(0.05, 0.8, -ridge))
        c = blend(c, lin(MOSS[1]), 0.7 * step(0.8, 0.2, p[:, 2] + 0.5 * fnoise(p, 1.4, 2, 3)))
        planed = step(-0.90, -0.96, p[:, 1]) * step(0.55, 0.8, p[:, 2]) * step(0.2, 0.7, -n[:, 1])
        grain = blend(lin("#c08a54"), lin("#ecc48c"), 0.5 + 0.7 * fnoise(p * np.array((3.0, 1, 0.35)), 1.3, 3, 2))
        return blend(c, grain, planed)

    trunk = body.paint(color).reduce(640, "bark")
    bark_mapped(trunk, [([(0, 0, -0.3), (0.02, 0.02, 1.5), (0.05, 0.05, 3.3)], 1.05)], 3.2)
    middle, facing = trunk.p.mean(1), trunk.n.mean(1)
    trunk.m[(middle[:, 1] < -0.88) & (facing[:, 1] < -0.6) & (middle[:, 2] > 0.6)] = cave.MATS.index("wood")
    trunk.box_mapped("wood")
    parts = [trunk]
    # The cap: orange red with cream spots, tilted back a little so that the slot can be seen from above.
    caps = ("#a8300f", "#d8481a", "#f07326", "#ffb469", "#fff0d8", "#dca070", "#fff6e6")
    profile = [(0, 4.42), (0.55, 4.36), (1.08, 4.12), (1.52, 3.70), (1.76, 3.28), (1.80, 3.10)]
    spots = [(0.10, 0.30, 0.20), (0.40, 0.10, 0.24), (0.42, 0.42, 0.20), (0.40, 0.70, 0.27), (0.44, 0.92, 0.17), (0.66, 0.24, 0.17), (0.70, 0.58, 0.19), (0.68, 0.78, 0.22), (0.76, 0.02, 0.16), (0.74, 0.40, 0.15)]
    parts.append(calm(cave._toadstool(profile, [(0, 0.05, 2.7), (0, 0.05, 2.95), (0, 0.05, 3.25)], [0.95, 0.96, 1.0], caps, ("#c08a54", "#e8c48e", "#f4d8a8"), columns=26, rows=8, gills=18, sides=12, stem_rows=3, tilt=(0.02, -0.075), wave=(0.05, 3), spots=spots, spot_sides=7, seed=3, depth=0.16)))
    parts.append(slot(1.5, 0.36, "skin", ORANGE).moved((0, -0.985, 2.80)))
    parts.append(snail(0.80).moved((0.95, -0.62, 3.88), (0.32, 0.62, 0.45)))
    parts.append(toadstool((-1.42, -0.86, 0.02), 0.78, 0.40, 2, caps))
    parts.append(toadstool((-1.78, -0.50, 0.0), 0.52, 0.27, 5, caps, 8, 2))
    parts.append(blades([(1.30, -0.95, 6), (1.62, -0.45, 5), (-0.9, -1.45, 5), (0.35, -1.55, 5)], 7))
    whole = fittings(occlude(merge(parts), 0.6, 1.0, 20, ground=0.0), (0, -1.28, 1.70), (1.36, -0.72, 2.52), (0, -1.08, 2.79), flap(1.5, 0.36, "skin", ORANGE), "mail_box_log")
    lumps = [(math.cos(a) * r, 0.05 + math.sin(a) * r, z, 0.5, 0.5, 0.18) for r, z, n in ((0.0, 4.42, 1), (0.62, 4.32, 6), (1.12, 4.02, 9)) for a in np.arange(n) / n * TAU]
    child(whole, cushion(lumps, 260, 8), "snow")
    return whole


@asset(4100)
def mail_box_alp():
    """A log cabin on stones, from the mountains. The snow on its roof is `mail_box_alp_snow`, below it lie shingles."""
    rng = np.random.default_rng(12)
    stones = []
    for ring_, z, count, r in ((0, 0.12, 9, 1.0), (1, 0.50, 8, 0.92), (2, 0.84, 7, 0.86)):
        for k in range(count):
            a = (k + 0.5 * ring_) / count * TAU + rng.uniform(-0.1, 0.1)
            stones.append((math.cos(a) * r, math.sin(a) * r * 0.68, z, rng.uniform(0.34, 0.44), rng.uniform(0.28, 0.36), rng.uniform(0.20, 0.27), a))
    parts = [pebbles(stones, 5, 620)]
    foot, radius, courses = 1.12, 0.205, 5
    tones = ("#8a5a3a", "#a06c44", "#b87f50", "#94623e", "#ac764a")
    for k in range(courses):
        z = foot + radius + k * radius * 1.86
        for y in (-0.72, 0.72):
            line = [(-1.44, y, z), (-0.5, y + rng.uniform(-0.012, 0.012), z), (0.5, y, z + rng.uniform(-0.012, 0.012)), (1.44, y, z)]
            tone = tones[int(rng.integers(5))]
            log_ = sweep(line, [radius * 0.95, radius, radius, radius * 0.95], 9, "wood", caps=(True, True)).paint(grained((TIMBER[0], tone, TIMBER[2], TIMBER[3]), k + y))
            log_.c[np.abs(log_.n[..., 0]) > 0.9] = lin("#e8bd84")
            parts.append(log_)
        for x in (-1.12, 1.12):
            zz = z + radius * 0.93
            if k < courses - 1:
                side = sweep([(x, -1.02, zz), (x, 1.02, zz)], radius * 0.95, 8, "wood").paint(tones[int(rng.integers(5))])
                side.c[np.abs(side.n[..., 1]) > 0.9] = lin("#e8bd84")
                parts.append(side)
    # The gable: upright boards with a heart.
    eaves, ridge, half = 3.02, 4.02, 1.32
    xs = np.linspace(-half, half, 8)
    gable = lambda x: eaves + (ridge - eaves) * (1 - abs(x) / 1.62)  # noqa: E731
    for y, way in ((-0.80, -1), (0.80, 1)):
        for i in range(7):
            x0, x1 = xs[i] + 0.01, xs[i + 1] - 0.01
            middle = [(0.0, gable(0.0))] if x0 < 0 < x1 else []
            board = slab(np.array([(x0, eaves - 0.10), (x1, eaves - 0.10), (x1, gable(x1)), *middle, (x0, gable(x0))]), 0.09, "wood", 0.02).paint(lin(tones[(i * 2 + 1) % 5]) * rng.uniform(0.95, 1.12))
            parts.append(board.moved((0, y, 0), (0, 0, 0 if way < 0 else np.pi)))
    heart = np.array([(0, -1.0), (0.62, -0.30), (0.95, 0.25), (0.80, 0.72), (0.40, 0.80), (0, 0.42), (-0.40, 0.80), (-0.80, 0.72), (-0.95, 0.25), (-0.62, -0.30)])
    parts.append(slab(heart * 0.26, 0.05, "skin", 0.015).paint(WAX[1]).moved((0, -0.88, 3.48)))
    low, high = (1.78, 3.02), (0.0, 4.20)
    for s in (-1, 1):

        def surface(u, v, s=s, sink=0.0):
            t = np.asarray(v) / 4
            x, z = low[0] + (high[0] - low[0]) * t, low[1] + (high[1] - low[1]) * t - sink
            return np.stack(np.broadcast_arrays(s * x, -1.28 + 2.40 * np.asarray(u), z), -1)

        parts.append(shingles(surface, [6, 6, 6, 6], ("#8d6f5c", "#a5876e", "#77604f", "#b0917a", "#947866"), 16 + s, closed=False, tip=None, lift=0.075, thick=0.055))
        u, v = np.meshgrid(np.linspace(0, 1, 2), np.linspace(0, 4, 3))
        parts.append(lattice(surface(u, v, sink=0.05), "wood", False).facing((s * -0.5, 0, -1)).paint(TIMBER[0]))
        parts.append(batten((s * 1.82, 2.98), (s * -0.04, 4.22), 0.20, 0.10, "wood", TIMBER[2], 0, True).moved((0, -1.28, 0)))
    parts.append(slot(1.5, 0.36, "skin", ORANGE).moved((0, -0.93, 3.02)))
    parts.append(lamp(0.62, 6, tone="#4a4258", trim=BRASS[2], hoop=True).moved((-1.50, -1.14, 3.16)))
    whole = fittings(occlude(merge(parts), 0.6, 1.0, 20, ground=0.0), (0, -1.16, 1.94), (1.66, -0.62, 2.40), (0, -1.025, 3.01), flap(1.5, 0.36, "skin", ORANGE), "mail_box_alp", 1.9)
    lumps = [(s * x, y, z, 0.62, 0.62, 0.27) for s in (-1, 1) for x, z in ((0.30, 4.17), (0.78, 3.88), (1.22, 3.60), (1.58, 3.34)) for y in (-0.78, -0.08, 0.64)]
    snow = [cushion(lumps, 420, 6)]
    snow.append(icicles([(-1.74, -1.18, 3.12, 0.42), (-1.12, -1.32, 3.44, 0.26), (1.74, -1.2, 3.12, 0.36), (1.52, -1.30, 3.24, 0.55), (1.15, -1.32, 3.44, 0.22), (1.80, -0.5, 3.1, 0.40), (-1.80, 0.1, 3.1, 0.5), (1.78, 0.5, 3.1, 0.3)]))
    child(whole, merge(snow), "snow")
    return whole


# ============================================================================= doors and tunnels
#
# Their middle is 2.95 high, the opening has a radius of 2.86. A picture on a medallion covers the leaves (radius 2.35);
# the picture is made in the game, its golden rim is the child `_rim`.

DOOR_Z, DOOR_R = 2.95, 2.86


def door_ring(section, count, mat, angle=50):
    """A frame around the opening. `section` [(radius, y), ...] is a closed outline; V runs along the ring."""
    a = np.linspace(0, TAU, count + 1)
    q = np.asarray(section, float)
    p = np.stack([np.stack([np.sin(t) * q[:, 0], q[:, 1], DOOR_Z + np.cos(t) * q[:, 0]], -1) for t in a])
    out = lattice(p, mat, True, angle)
    face = out.p.mean(1)
    turn = np.arctan2(face[:, 0], face[:, 2] - DOOR_Z)
    core = np.stack([np.sin(turn) * q[:, 0].mean(), np.full(len(turn), q[:, 1].mean()), DOOR_Z + np.cos(turn) * q[:, 0].mean()], -1)
    n = np.cross(out.p[:, 1] - out.p[:, 0], out.p[:, 2] - out.p[:, 0])
    return out if (n * (face - core)).sum() > 0 else out.flipped()


def door_leaf(side, tones, strap, boards=4, handle=BRASS[2]):
    """Half of a round door, hinged at the origin; closed it reaches from there to the middle of the opening."""
    r = DOOR_R - 0.04
    parts = []
    xs = np.linspace(0.012, r, boards + 1)
    for i in range(boards):
        q = np.linspace(xs[i] + 0.012, xs[i + 1] - 0.012, 3)
        h = np.sqrt(np.maximum(r * r - q * q, 0.0))
        outline = np.concatenate([np.stack([q, -h], -1), np.stack([q[::-1], h[::-1]], -1)])
        tone = lin(tones[i % len(tones)])
        board = slab(outline, 0.20, "wood", 0.03).moved((0, 0.10, 0))
        parts.append(board.paint(lambda p, n, t=tone, i=i: np.clip(t * (0.80 + 0.24 * step(-2.4, 2.4, p[:, 2]) + 0.12 * fnoise(p * np.array((3, 3, 0.35)), 1.4, 2, i + 2))[:, None], 0, 1)))
    for z in (-1.35, 1.35):
        w = math.sqrt(r * r - z * z) - 0.12
        for y in (-0.10, 0.15):
            parts.append(batten((0.42, z), (w, z), 0.24, 0.05, "metal", strap, y, True, 0.02))
        parts += [orb((x, -0.16, z), 0.06, "gold", BRASS[2], 6, 4) for x in (0.62, w * 0.62, w - 0.2)]
        for s in (-1, 1):
            curl = [(0.46, -0.13, z), (0.26, -0.13, z + s * 0.12), (0.22, -0.13, z + s * 0.32), (0.40, -0.13, z + s * 0.36)]
            parts.append(sweep(curve(curl, 7), np.linspace(0.075, 0.04, 7), 5, "metal").paint(strap))
    parts.append(hoop(0.22, 0.045, 14, 0, "y", (0.42, -0.24, 0.0), 6, tone=handle))
    parts.append(orb((0.42, -0.17, 0.24), 0.10, "gold", handle, 8, 5))
    # Modelled to the right of the middle; the hinge is its outer edge.
    return merge(parts).moved(scale=(side, 1, 1)).moved((-side * DOOR_R, 0, 0))


def medallion():
    """The golden rim of the picture; its middle is the origin."""
    parts = [dial([(2.34, 0.10), (2.56, 0.10), (2.60, -0.02), (2.50, -0.12), (2.38, -0.10), (2.33, 0.02)], 52, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[3], BRASS[2], BRASS[0]), 50)]
    for k in range(4):
        a = (k + 0.5) / 4 * TAU
        parts.append(orb((math.cos(a) * 2.47, -0.12, math.sin(a) * 2.47), 0.13, "gold", BRASS[3], 8, 5))
    return merge(parts)


def with_leaves(frame, name, tones, strap):
    whole = frame.object(name)
    for side, tag_ in ((-1, "left"), (1, "right")):
        child(whole, occlude(door_leaf(side, tones, strap), 0.45, 0.5, 14), tag_, (side * DOOR_R, 0, DOOR_Z))
    child(whole, medallion(), "rim", (0, -0.32, DOOR_Z))
    return whole


@asset(6600, zoom=1.0)
def mail_door_burrow():
    """A round door in a mound of turf and stones, 7.2 wide. Roots creep over its frame of oak."""
    rng = np.random.default_rng(21)
    parts = []
    frame = door_ring([(DOOR_R, 0.42), (DOOR_R, -0.36), (DOOR_R + 0.07, -0.46), (DOOR_R + 0.36, -0.46), (DOOR_R + 0.44, -0.36), (DOOR_R + 0.44, 0.42)], 44, "wood", 40)
    turn = np.arctan2(frame.p[..., 0], frame.p[..., 2] - DOOR_Z)
    turn = np.where(turn.max(1, keepdims=True) - turn > np.pi, turn + TAU, turn)
    piece = np.floor(turn.mean(1) / TAU * 11 % 11).astype(int)
    tone = np.array([lin(TIMBER[1 + k % 2]) * (0.92 + 0.16 * ((k * 7) % 5) / 4) for k in range(11)])[piece]
    frame.c = np.clip(tone[:, None] * (0.9 + 0.35 * np.clip(frame.n[..., 2:3], 0, 1)), 0, 1)
    parts.append(frame)
    for k in range(11):
        a = k / 11 * TAU
        parts.append(orb((math.sin(a) * (DOOR_R + 0.215), -0.47, DOOR_Z + math.cos(a) * (DOOR_R + 0.215)), 0.085, "gold", BRASS[2], 7, 4))
    # Stones up to the height of the handle, turf above.
    stones = []
    for a in np.radians((98, 112, 127, 142, 157, 203, 218, 233, 248, 262)):
        r = DOOR_R + 0.56 + rng.uniform(-0.03, 0.03)
        stones.append((math.sin(a) * r, 0.05 + rng.uniform(-0.05, 0.05), max(0.1, DOOR_Z + math.cos(a) * r), rng.uniform(0.32, 0.40), 0.58, rng.uniform(0.38, 0.48), 0))
    parts.append(pebbles(stones, 8, 640, cell=0.085))
    clay = Clay((-3.9, -0.9, 2.2), (3.9, 1.0, 7.1), 0.10)
    for a in np.linspace(-1.60, 1.60, 21):
        r = DOOR_R + 0.52
        clay.add(ball((math.sin(a) * r, 0.02, DOOR_Z + math.cos(a) * r), (0.33, 0.62 + 0.06 * math.sin(a * 9), 0.30 + 0.05 * math.cos(a * 7))), 0.2)
    turf = clay.body(2)
    turf.push(0.05 * fnoise(turf.v, 1.9, 2, 4))
    parts.append(turf.paint(turfy(2)).reduce(700, "bark").box_mapped(scale=2.2))
    # Roots.
    for points, r in (
        ([(-3.35, -0.25, 0.0), (-3.30, -0.50, 1.6), (-2.75, -0.58, 3.9), (-1.55, -0.60, 5.55), (-0.35, -0.55, 6.05)], (0.27, 0.22, 0.17, 0.12, 0.05)),
        ([(3.45, 0.0, 3.2), (2.95, -0.52, 4.55), (1.95, -0.62, 5.35), (1.15, -0.55, 5.95)], (0.20, 0.17, 0.12, 0.05)),
        ([(3.5, -0.1, 0.0), (3.25, -0.52, 1.0), (3.02, -0.58, 2.15), (3.2, -0.45, 3.0)], (0.26, 0.20, 0.13, 0.05)),
    ):
        root = sweep(curve(points, 12), curve(np.array(r), 12), 7, "bark", caps=(False, True))
        root.uv *= 0.6
        parts.append(root.paint(lambda p, n: blend(lin("#6b4a3a"), lin("#b88a62"), 0.45 + 0.4 * n[:, 2] - 0.2 * n[:, 1])))
    # The horn above the door, two small lights, and what grows there.
    parts.append(slab(rounded(1.7, 0.95, 0.42, 5), 0.14, "wood", 0.04).paint(TIMBER[2]).moved((0, -0.52, 6.18)))
    parts.append(horn(0.62).moved((0, -0.74, 6.18)))
    for x in (-2.55, 2.55):
        parts.append(sweep([(x * 0.93, -0.35, 5.62), (x, -0.85, 5.74), (x * 1.02, -0.98, 5.58)], 0.045, 5, "metal", caps=(False, False)).paint("#4a4258"))
        parts.append(lamp(0.66, 6, tone="#4a4258", trim=BRASS[2]).moved((x * 1.02, -0.98, 5.60)))
    parts.append(toadstool((-1.62, -0.28, 6.02), 0.62, 0.34, 4))
    parts.append(toadstool((1.72, -0.18, 5.96), 0.50, 0.28, 6, spots=2))
    parts.append(blades([(-3.35, -0.5, 6), (3.45, -0.55, 6), (-2.7, -0.5, 5), (2.75, -0.6, 5), (3.7, 0.1, 5), (-3.75, 0.1, 5)], 3))
    top = blades([(x, 0.0, 5) for x in (-2.4, -0.95, 0.85, 2.35)], 6, high=0.36)
    top.v[:, 2] += DOOR_Z + np.sqrt(np.maximum((DOOR_R + 0.80) ** 2 - top.v[:, 0] ** 2, 0)) - 0.06
    parts.append(top)
    return with_leaves(occlude(merge(parts), 0.6, 1.2, 18, ground=0.0), "mail_door_burrow", ("#2f8f86", "#27807a", "#3aa196", "#2a8880"), "#3c3448")


@asset(5900, zoom=1.0)
def mail_door_town():
    """The door of a town house, 7.2 wide: a ring of sandstone in a rosy wall under tiles."""
    rng = np.random.default_rng(33)
    parts = []
    stones, gap = 17, 0.012
    for k in range(stones):
        out = 0.62 if k == 0 else (0.50 if k % 2 else 0.42)
        y0 = -0.62 if k == 0 else -0.50 + rng.uniform(-0.02, 0.02)
        t = np.linspace((k - 0.5 + gap) / stones * TAU, (k + 0.5 - gap) / stones * TAU, 3)
        r0, r1 = DOOR_R, DOOR_R + out
        outline = np.concatenate([np.stack([np.sin(t) * r1, np.cos(t) * r1], -1), np.stack([np.sin(t[::-1]) * r0, np.cos(t[::-1]) * r0], -1)])[::-1]
        tone = lin(("#e2c49a", "#cba678", "#d8b688")[k % 3]) * rng.uniform(0.94, 1.08)
        stone = slab(outline, 0.5 - y0, "stone", 0.05, 35).moved((0, 0.5, DOOR_Z))
        parts.append(stone.paint(lambda p, n, t=tone: np.clip(t * (0.82 + 0.25 * step(0.0, 4.5, p[:, 2]) + 0.08 * fnoise(p, 1.6, 2, 3))[:, None], 0, 1)))
    # The wall around it.
    n = 40
    a = np.arange(n) / n * TAU
    square = np.stack([np.clip(np.sin(a) * 6.0, -3.56, 3.56), np.clip(DOOR_Z + np.cos(a) * 6.0, 0.0, 6.5)], -1)
    inner = np.stack([np.sin(a) * (DOOR_R + 0.30), DOOR_Z + np.cos(a) * (DOOR_R + 0.30)], -1)

    def rosy(p, n_):
        c = blend(lin("#b9705f"), lin("#e8a88e"), step(-0.4, 2.2, p[:, 2]))
        return blend(c, lin("#f6cdb0"), 0.35 * step(0.0, 0.8, fnoise(p, 0.7, 3, 5)))

    for y, way in ((-0.30, -1), (0.40, 1)):
        wall = lattice(np.stack([flat(inner, y), flat(square, y)]), "plaster", True, 40).facing((0, way, 0))
        wall.uv = wall.p[..., [0, 2]].copy()
        parts.append(wall.paint(rosy))
    for s in (-1, 1):
        side = lattice(np.array([[(s * 3.56, -0.30, 0.0), (s * 3.56, 0.40, 0.0)], [(s * 3.56, -0.30, 6.5), (s * 3.56, 0.40, 6.5)]]), "plaster").facing((s, 0, 0))
        side.uv = side.p[..., [1, 2]].copy()
        parts.append(side.paint(rosy))
        for k in range(5):
            w = 0.62 if k % 2 else 0.42
            parts.append(box((w, 0.82, 0.62), "stone", 0.05, (s * (3.60 - w / 2), 0.05, 0.32 + k * 1.34)).paint(lin("#d8b688") * rng.uniform(0.9, 1.05)))
    # Tiles on top.
    parts.append(box((7.35, 1.05, 0.16), "wood", 0.04, (0, 0.05, 6.52)).paint(TIMBER[1]))
    for s, count in ((-1, 3), (1, 2)):

        def surface(u, v, s=s, rows=count):
            t = np.asarray(v) / rows
            return np.stack(np.broadcast_arrays(-3.72 + 7.44 * np.asarray(u), 0.05 + s * (0.78 - 0.76 * t), 6.52 + 0.68 * t), -1)

        parts.append(shingles(surface, [12] * count, ("#c2583a", "#d9724a", "#b04c34", "#cc6440", "#e08a5a"), 5 + count, mat="roof", closed=False, tip=(0.24, 0.0), lift=0.07, thick=0.05))
    parts += [box((0.82, 0.30, 0.17), "roof", 0.05, (x, 0.05, 7.22 + rng.uniform(-0.015, 0.015))).paint(lin("#d9724a") * rng.uniform(0.85, 1.1)) for x in np.linspace(-3.35, 3.35, 9)]
    parts.append(box((3.4, 0.62, 0.16), "stone", 0.05, (0, -0.62, 0.0)).paint("#c9bfc0"))
    parts.append(horn(0.5).moved((0, -0.74, DOOR_Z + DOOR_R + 0.32)))
    for s in (-1, 1):
        parts.append(sweep(curve([(s * 2.95, -0.30, 5.52), (s * 2.95, -0.80, 5.74), (s * 2.95, -0.98, 5.52)], 6), 0.045, 5, "metal", caps=(False, False)).paint("#3c3448"))
        parts.append(lamp(0.78, 6, tone="#3c3448", trim=BRASS[2]).moved((s * 2.95, -0.98, 5.54)))
    return with_leaves(occlude(merge(parts), 0.55, 1.2, 18, ground=0.0), "mail_door_town", ("#25479a", "#1f3c86", "#2d54b0", "#23438f"), "#2a2438")


def hollow_log(seed, radius=2.08, inner=1.62, front=-2.6, back=1.6, high=1.66):
    """A hollow log along Y, wide enough to run through, with two sticks that carry a sign."""
    n, rows = 26, 9
    a = np.arange(n) / n * TAU
    ys = np.linspace(front, back, rows)
    torn = 0.14 * around(a, 9, seed + 3)
    outer, hole, tone = [], [], []
    for i, y in enumerate(ys):
        rough = torn if i in (0, rows - 1) else np.zeros(n)
        r = radius * (1 + 0.045 * around(a, 7, seed, y * 0.35) + 0.030 * np.sin(a * 3 + y * 0.6 + seed)) * (1.05 if i == 0 else 1)
        outer.append(np.stack([np.cos(a) * r, y + rough, high + np.sin(a) * r], -1))
        r = inner * (1 + 0.03 * around(a, 6, seed + 11, y * 0.4))
        hole.append(np.stack([np.cos(a) * r, y + rough, high + np.sin(a) * r], -1))
        run_ = around(a, 16, seed + 5, y * 0.15)
        moss = np.clip(1.6 * (np.sin(a) - 0.45 + 0.35 * around(a, 6, seed + 9, y * 0.8)), 0, 1)
        c = blend(blend(lin("#7a5644"), lin("#b48c64"), 0.5 + 0.6 * run_), lin("#5a4258"), 0.5 * step(0.2, 0.7, -run_))
        tone.append(blend(c, lin(MOSS[1]) * 1.05, 0.9 * moss))
    core = (0, (front + back) / 2, high)
    parts = [lattice(np.stack(outer), "bark", True, 180, np.clip(np.stack(tone), 0, 1)).outward(core)]
    depth = np.abs(np.linspace(-1, 1, rows))[:, None]
    dim = blend(lin("#2c1a20"), lin("#a8744a"), depth**2.2) * np.ones((rows, n, 1))
    parts.append(lattice(np.stack(hole), "wood", True, 180, dim).outward(core).flipped())
    for i, way in ((0, -1), (rows - 1, 1)):
        rings = [outer[i] * (1 - t) + hole[i] * t + np.array((0, way * (0.05 if 0 < t < 1 else 0), 0)) for t in np.linspace(0, 1, 5)]
        tones = [np.tile(lin(c), (n, 1)) for c in ("#8a5a38", "#e8bd84", "#c8935c", "#f0cd96", "#b07c4c")]
        parts.append(lattice(np.stack(rings), "wood", True, 60, np.stack(tones)).facing((0, way, 0)))
    # A branch that has broken off.
    s = 1 if seed % 2 else -1
    stub = curve([(s * radius * 0.86, -0.6, high + 0.9), (s * radius * 1.16, -0.7, high + 1.35), (s * radius * 1.22, -0.72, high + 1.75)], 5)
    parts.append(sweep(stub, (0.34, 0.27, 0.24, 0.22, 0.21), 8, "bark").paint("#a07a58"))
    parts.append(fan(ring(0.19, 8, 0, "z", stub[-1] + (0, 0, 0.01))[:-1], "wood").facing((0, 0, 1)).paint("#ecc48c"))
    for x in (-1.15, 1.15):
        parts.append(sweep([(x * 0.92, -2.05, 3.35), (x, -2.22, 4.1), (x, -2.24, 5.3)], (0.13, 0.115, 0.10), 7, "wood").paint(TIMBER[1]))
        parts.append(orb((x, -2.24, 5.34), 0.13, "gold", BRASS[2], 8, 5))
    return parts


def log_lid():
    """A round lid of planks that falls shut in the mouth of a log; it hangs from the X axis at its upper edge."""
    r = 1.60
    parts = []
    xs = np.linspace(-r, r, 6)
    for i in range(5):
        q = np.linspace(xs[i] + 0.012, xs[i + 1] - 0.012, 3)
        h = np.sqrt(np.maximum(r * r - q * q, 0.02))
        outline = np.concatenate([np.stack([q, -h], -1), np.stack([q[::-1], h[::-1]], -1)])
        parts.append(slab(outline, 0.16, "wood", 0.03).paint(lin((TIMBER[2], "#b98350", TIMBER[1])[i % 3]) * (0.95 + 0.08 * (i % 2))))
    for z in (-0.75, 0.75):
        parts.append(batten((-1.30, z), (1.30, z), 0.26, 0.07, "wood", TIMBER[0], -0.16, True, 0.02))
    return merge(parts).moved((0, 0.08, -r))


def on_log(seed, count, low=0.8, high=2.3):
    """Places for leaves on top of a hollow log."""
    rng = np.random.default_rng(seed)
    return [(math.cos(a) * 2.12, y, 1.66 + math.sin(a) * 2.12, (math.cos(a), 0, math.sin(a))) for a, y in zip(rng.uniform(low, high, count), rng.uniform(-2.2, 1.3, count))]


@asset(2800, zoom=1.0)
def mail_log_a():
    """A hollow log to run through, 4.2 long; its sign stands on top. Its front end is 2.6 before the origin."""
    parts = hollow_log(3)
    parts.append(toadstool((-1.55, -2.0, 2.92), 0.62, 0.36, 3))
    parts.append(toadstool((-1.92, -1.3, 2.55), 0.46, 0.26, 7, spots=2))
    parts.append(scattered(on_log(3, 14), 4))
    parts.append(blades([(2.0, -2.5, 6), (-2.05, -2.6, 6), (2.35, -1.6, 5), (-2.4, -1.5, 5)], 5))
    whole = occlude(merge(parts), 0.55, 1.2, 16, ground=0.0).object("mail_log_a")
    child(whole, plate(3.5, 1.5, corner=0.32), "sign", (0, -2.44, 4.66))
    child(whole, log_lid(), "lid", (0, -2.30, 1.66 + 1.60))
    return whole


@asset(3000, zoom=1.0)
def mail_log_b():
    """The other one, with shelves of fungus and a snail."""
    parts = hollow_log(6)
    for x, z, wide, deep, k in ((1.98, 2.05, 0.55, 0.50, 1), (1.86, 2.62, 0.44, 0.42, 2)):
        fungus = calm(shelf(0, 0, wide, deep, 0.17, 9, k, spots=1, fine=False))
        parts.append(fungus.moved((x, -1.3 - 0.5 * k, z), (0, 0, math.pi / 2)))
    parts.append(snail(0.85).moved((0.35, -1.15, 3.70), (0, 0.05, 0.6)))
    parts.append(scattered(on_log(6, 12), 9))
    parts.append(blades([(2.05, -2.55, 6), (-2.0, -2.5, 6), (2.4, -1.4, 5), (-2.35, -1.6, 5)], 8))
    whole = occlude(merge(parts), 0.55, 1.2, 16, ground=0.0).object("mail_log_b")
    child(whole, plate(3.5, 1.5, corner=0.32), "sign", (0, -2.44, 4.66))
    child(whole, log_lid(), "lid", (0, -2.30, 1.66 + 1.60))
    return whole


# ============================================================================ stepping stones, airmail


def tag(w=3.0, h=1.3):
    """A luggage label of thick card; its writing stands on y = 0."""
    cut = 0.20
    outline = np.array([(-w / 2 + cut, -h / 2), (w / 2 - cut, -h / 2), (w / 2, -h / 2 + cut), (w / 2, h / 2 - cut), (w / 2 - cut, h / 2), (-w / 2 + cut, h / 2), (-w / 2, h / 2 - cut), (-w / 2, -h / 2 + cut)])
    less = lambda e: outline * (1 - 2 * e / w, 1 - 2 * e / h)  # noqa: E731
    rows = [flat(less(0.03), 0.13), flat(outline, 0.09), flat(outline, 0.02), flat(less(0.03), -0.025), flat(less(0.085), -0.02), flat(less(0.10), 0.0)]
    tone = np.stack([np.tile(lin(c), (8, 1)) for c in (NAVY[0], NAVY[1], NAVY[1], NAVY[2], NAVY[1], NAVY[0])])
    parts = [lattice(np.stack(rows), "tooth", True, 30, tone).outward((0, 0.05, 0))]
    parts.append(fan(rows[-1], "tooth", (0, 0, 0)).facing((0, -1, 0)).paint("#fbefd2"))
    parts.append(fan(rows[0], "tooth", (0, 0.13, 0)).facing((0, 1, 0)).paint(TIMBER[2]))
    return merge(parts)


PARCEL = 0.55


def parcel_body(half, high, seed, tones, power=7.0, columns=28, waves=0.03):
    """Wrapped in paper: soft edges and creases. Its flat top is z = `high`."""
    rows = [(0.93, -0.06), (0.985, 0.04), (1.0, high * 0.45), (0.995, high - 0.07), (0.96, high - 0.012), (0.84, high), (0.45, high), (0.0, high)]
    rings, tone = [], []
    deep, mid, light = (lin(c) for c in tones)
    for k, z in rows:
        q = rim(half[0] * k, half[1] * k, z, columns, power)
        wob = fnoise(q + (0, 0, seed), 1.7, 2, seed)
        if k > 0.9:
            q[:, :2] *= (1 + waves * wob)[:, None]
        rings.append(q)
        crease = np.abs(np.sin(q[:, 0] * 2.6 + q[:, 1] * 3.3 + z * 4 + 2 * wob))
        tone.append(blend(blend(deep, mid, 0.35 + 0.65 * min(1, z / high + 0.2)), light, 0.10 + 0.42 * crease))
    return lattice(np.stack(rings), "cloth", True, 50, np.clip(np.stack(tone), 0, 1)).outward((0, 0, high / 2))


def cord(points, thick=0.05, tone="#f4e4c0", sides=5):
    return rope(points, thick, sides, tone, 0.45)


def over(half, high, aside, wide=None):
    """A line over a parcel from one foot to the other, along X (`half`[1] is not needed) at y = `aside`."""
    q = np.array([(-1.0, 0.0), (-1.0, 0.92), (-0.93, 1.0), (0.0, 1.0), (0.93, 1.0), (1.0, 0.92), (1.0, 0.0)])
    return np.stack([q[:, 0] * half, np.full(7, aside + (wide or 0.0)), q[:, 1] * high], -1)


def bow(at, size=0.42, tone="#f4e4c0", thick=0.045):
    """A small flat bow of string."""
    x, y, z = np.asarray(at, float) + (0, 0, thick)
    parts = [orb((x, y, z), thick * 2.2, "cloth", tone, 7, 4, 0.8)]
    for s in (-1, 1):
        loop = curve([(x, y, z), (x + s * size * 0.62, y - size * 0.40, z), (x + s * size, y - size * 0.05, z), (x + s * size * 0.55, y + size * 0.22, z), (x, y, z)], 9)
        parts.append(sweep(loop, thick, 4, "cloth", caps=(False, False)).paint(tone))
        parts.append(sweep(curve([(x, y, z), (x + s * size * 0.35, y - size * 0.55, z), (x + s * size * 0.55, y - size * 0.95, z)], 4), (thick, thick, thick, thick * 1.5), 4, "cloth").paint(tone))
    return merge(parts)


def finished_parcel(name, parts, back):
    """The label stands at the far edge, on two pegs, so that nobody lands on it."""
    for x in (-0.9, 0.9):
        parts.append(sweep([(x, back, 0.45), (x, back + 0.02, 1.5)], 0.06, 6, "wood").paint(TIMBER[2]))
    whole = occlude(merge(parts), 0.5, 0.7, 18, ground=0.0).object(name)
    child(whole, tag(), "sign", (0, back - 0.10, 1.44))
    return whole


@asset(1100)
def mail_parcel_a():
    """A stepping stone, 2.6 wide, its top 0.55 high: brown paper and string, a seal and a stamp."""
    h = PARCEL
    parts = [parcel_body((1.30, 1.24), h, 2, ("#8a5a30", "#c08a50", "#e6b87c"))]
    parts.append(cord(over(1.345, h + 0.03, 0.34)))
    parts.append(cord(over(1.285, h + 0.03, 0.22)).moved(rotation=(0, 0, math.pi / 2)))
    parts.append(bow((-0.22, 0.34, h + 0.03)))
    parts.append(seal(0.19).moved((0.72, -1.25, 0.27)))
    for size, y, c in ((0.40, 0.0, "#fff6e0"), (0.31, -0.012, "#2f62b8"), (0.15, -0.024, "#ffd98a")):
        parts.append(fan(flat(rounded(size * 0.9, size, 0.03, 1), y), "skin").facing((0, -1, 0)).paint(c).moved((-0.86, -1.275, 0.28)))
    return finished_parcel("mail_parcel_a", parts, 1.02)


@asset(1050)
def mail_parcel_b():
    """The second one: pale paper with blue dots, a red ribbon."""
    h = PARCEL
    parts = [parcel_body((1.32, 1.18), h, 5, ("#8fa8c8", "#dfe8f0", "#ffffff"), 6.0)]
    for x, y in [(x, y) for x in (-0.98, -0.55, 0.10, 0.52, 0.95) for y in (-0.82, -0.42, 0.62)]:
        parts.append(fan(ring(0.085, 8, h + 0.006, "z", (x + 0.08 * math.sin(y * 9), y, 0))[:-1], "skin").facing((0, 0, 1)).paint("#5a86d0"))
    for x, z in ((-1.0, 0.18), (-0.62, 0.38), (0.12, 0.16), (0.48, 0.38), (0.9, 0.18)):
        parts.append(fan(ring(0.075, 8, 0, "y", (x, -1.192, z))[:-1], "skin").facing((0, -1, 0)).paint("#5a86d0"))
    for half, aside, turn in ((1.345, 0.12, 0), (1.205, 0.24, math.pi / 2)):
        ribbon = lattice(np.stack([over(half, h + 0.018, aside, e) for e in (-0.13, 0.13)]), "cloth", False, 60).outward((0, 0, 0.2))
        parts.append(ribbon.paint(lambda p, n: blend(lin("#d3263a"), lin("#ff7a6a"), 0.4 * np.clip(n[:, 2], 0, 1))).moved(rotation=(0, 0, turn)))
    parts.append(bow((-0.24, 0.12, h + 0.02), 0.46, "#ff7a6a", 0.06))
    return finished_parcel("mail_parcel_b", parts, 0.98)


@asset(1200)
def mail_parcel_c():
    """A hat box with stripes, a navy lid and a cord."""
    h, n = PARCEL, 32
    a = np.arange(n) / n * TAU
    stripes = np.where((np.arange(n) // 2 % 2 == 0)[:, None], lin("#f2913a"), lin("#fff0d0"))
    side = np.stack([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(n, z)], -1) for r, z in ((1.20, -0.06), (1.22, 0.02), (1.22, 0.36))])
    parts = [lattice(side, "skin", True, 50, np.stack([stripes * k for k in (0.6, 0.8, 1.0)])).outward((0, 0, 0.2))]
    lid = [(1.20, 0.30), (1.31, 0.30), (1.32, 0.34), (1.32, h - 0.05), (1.28, h), (0.7, h), (0.0, h)]
    parts.append(turned_shape(lid, n, "skin", (NAVY[0], NAVY[1], NAVY[1], NAVY[2], NAVY[2], "#3358a6", "#3358a6"), 45).outward((0, 0, 0.2)))
    parts.append(hoop(1.325, 0.035, 32, 0.37, tone=BRASS[2]))
    star = np.array([(math.sin(k / 10 * TAU) * r, math.cos(k / 10 * TAU) * r - 0.12, h + 0.008) for k in range(10) for r in [0.62 if k % 2 == 0 else 0.28]])
    parts.append(fan(star, "gold", (0, -0.12, h + 0.02)).facing((0, 0, 1)).paint(BRASS[2]))
    for s in (-1, 1):
        parts.append(cord(curve([(s * 1.24, 0.0, 0.30), (s * 1.42, -0.12, 0.16), (s * 1.34, -0.3, 0.03)], 5), 0.045, "#ffe0a0"))
        parts.append(orb((s * 1.27, 0, 0.42), 0.075, "gold", BRASS[2], 7, 5))
    return finished_parcel("mail_parcel_c", parts, 0.96)


def feather(length, wide, tone, tip, lean=0.0):
    """A quill of folded paper, lying in the XZ plane from the origin to +X."""
    t = np.array((0.0, 0.25, 0.6, 0.88, 1.0))
    w = wide * np.array((0.55, 0.9, 1.0, 0.75, 0.15))
    rows = [np.stack([t * length, np.full(5, y), w * k + lean * t * length], -1) for y, k in ((0.03, -0.62), (-0.045, 0.0), (0.03, 0.38))]
    c = np.where((t > 0.7)[:, None], lin(tip), lin(tone))
    return lattice(np.stack(rows), "cloth", False, 30, np.stack([c * 0.82, c, c * 0.94])).facing((0, -1, 0))


@asset(180, ground=False)
def mail_crumple():
    """What is left of a wrong letter: a ball of paper, 1.1 wide."""
    ball_ = orb((0, 0, 0), 0.52, "cloth", PAPER[2], 11, 8)
    at = ball_.v
    out = 1 + 0.30 * fnoise(at, 2.6, 2, 4) - 0.16 * np.abs(np.sin(5 * fnoise(at, 1.5, 2, 9)))
    ball_.v = at * out[:, None]
    ball_.smooth(24)
    return occlude(ball_.paint(lambda p, n: blend(lin(PAPER[0]), lin(PAPER[2]), step(0.36, 0.58, np.linalg.norm(p, axis=1)))), 0.4, 0.4, 12).object("mail_crumple")


@asset(420, ground=False)
def mail_airmail():
    """A letter that flies: a blank sheet, 2.4 wide, which the game makes as wide as its word, and two wings of folded
    paper (`_left`, `_right`, hinged on the Z axis). Its writing stands on y = 0."""
    w, h, r = 2.4, 1.16, 0.10
    at = lambda e, y: flat(rounded(w - 2 * e, h - 2 * e, r - e, 3), y)  # noqa: E731
    rows = [at(0.04, 0.17), at(0.0, 0.12), at(0.0, 0.04), at(0.04, 0.0)]
    parts = [lattice(np.stack(rows), "tooth", True, 50).outward((0, 0.08, 0)).paint("#efdcb0")]
    parts.append(fan(rows[-1], "tooth").facing((0, -1, 0)).paint("#fff4da"))
    parts.append(fan(rows[0], "tooth").facing((0, 1, 0)).paint("#e8d4a4"))
    whole = merge(parts).object("mail_airmail")
    wing = merge(feather(1.02, 0.46, "#ffffff", NAVY[2], 0.42).moved((0, 0.06, 0.10)), feather(0.92, 0.44, "#f4f0e8", ORANGE[1], 0.10), feather(0.70, 0.40, "#e8e4e0", NAVY[2], -0.22).moved((0, -0.05, -0.08)))
    child(whole, wing, "right", (w / 2 - 0.06, 0.14, 0.18))
    child(whole, wing.moved(scale=(-1, 1, 1)), "left", (-w / 2 + 0.06, 0.14, 0.18))
    return whole


# ==================================================================================== number locks


def dial_face(radius, start=-2.1, turn=4.2, marks=21, big=5):
    """An enamel dial that looks to -Y, with marks along its upper arc. Below its middle there is room for a number."""
    parts = [dial([(radius, 0.05), (radius, 0.0), (0.0, 0.0)], 44, "tooth", ("#d8c090", "#f4e6c4", "#fffaf0"), 40)]
    for k in range(marks):
        a = start + turn * k / (marks - 1)
        long, wide = (0.17, 0.034) if k % big == 0 else (0.09, 0.018)
        q = np.array([(-wide, radius * 0.93 - long), (wide, radius * 0.93 - long), (wide, radius * 0.93), (-wide, radius * 0.93)])
        c, s = math.cos(a), math.sin(a)
        turned = np.stack([q[:, 0] * c + q[:, 1] * s, -q[:, 0] * s + q[:, 1] * c], -1)
        parts.append(fan(flat(turned, -0.012), "tooth").facing((0, -1, 0)).paint(NAVY[0] if k % big else WAX[1]))
    return merge(parts)


@asset(3600)
def mail_scales():
    """Large postal scales, 5.5 high. Children: `_sign` (the dial, with room for a number), `_needle` (turns around Y),
    `_pan` with a parcel on it (goes up and down)."""
    base = [rim(1.62, 1.02, 0.18, 28), rim(1.70, 1.10, 0.26, 28), rim(1.70, 1.10, 0.46, 28), rim(1.55, 0.98, 0.58, 28), rim(1.45, 0.90, 1.05, 28), rim(1.10, 0.72, 1.36, 28)]
    parts = [shell(base, "skin", (NAVY[0], NAVY[1], NAVY[2], NAVY[1], NAVY[1], NAVY[2]), 40)]
    parts.append(sweep(np.concatenate([base[2], base[2][:1]]) + (0, 0, 0.02), 0.055, 5, "gold", caps=(False, False)).paint(BRASS[2]))
    for x in (-1.32, 1.32):
        for y in (-0.72, 0.72):
            parts.append(turned_shape([(0.0, -0.05), (0.20, -0.02), (0.24, 0.08), (0.17, 0.20), (0.24, 0.26)], 9, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[1], BRASS[1]), 60, (x, y)))
    parts.append(horn(0.62).moved((0, -1.02, 0.84), (-0.10, 0, 0)))
    # The drum: orange outside, with a rim of brass around the dial.
    z0, r = 2.62, 1.52
    drum = dial([(r - 0.10, 0.62), (r + 0.02, 0.56), (r + 0.06, 0.40), (r + 0.06, -0.50)], 40, "skin", (ORANGE[0], ORANGE[1], ORANGE[1], ORANGE[1]), 45).outward((0, 0, 0))
    drum.paint(glaze(ORANGE, -1.6, 1.2, 4))
    bezel = dial([(r + 0.06, -0.48), (r + 0.11, -0.60), (r + 0.03, -0.72), (r - 0.12, -0.67), (r - 0.14, -0.54)], 40, "gold", (BRASS[1], BRASS[2], BRASS[3], BRASS[2], BRASS[0]), 60)
    back = fan(ring(r - 0.10, 40, 0, "y", (0, 0.62, 0))[:-1], "skin").facing((0, 1, 0)).paint(ORANGE[0])
    parts.append(merge(drum, bezel, back).moved((0, 0, z0)))
    for s in (-1, 1):
        scroll = curve([(s * 1.30, -0.05, 1.05), (s * 1.78, -0.05, 1.50), (s * 1.72, -0.05, 2.05), (s * 1.48, -0.05, 1.92)], 9)
        parts.append(sweep(scroll, np.linspace(0.13, 0.06, 9), 7, "gold").paint(brassy))
    parts.append(turned_shape([(0.42, 4.02), (0.36, 4.12), (0.20, 4.20), (0.18, 4.45)], 14, "gold", (BRASS[1], BRASS[2], BRASS[1], BRASS[1]), 60))
    whole = occlude(merge(parts), 0.55, 1.0, 18, ground=0.0).object("mail_scales")
    child(whole, dial_face(r - 0.12), "sign", (0, -0.55, z0))
    pointer = np.array([(-0.055, -0.22), (0.055, -0.22), (0.045, 0.70), (0.13, 0.70), (0.0, 1.10), (-0.13, 0.70), (-0.045, 0.70)])
    boss = dial([(0.16, 0.0), (0.16, -0.07), (0.10, -0.11), (0.0, -0.11)], 12, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[2]), 45)
    child(whole, merge(slab(pointer, 0.05, "skin", 0.012).paint(WAX[1]), boss), "needle", (0, -0.60, z0))
    dish = [(0.20, -0.12), (0.28, 0.0), (1.05, 0.10), (1.42, 0.26), (1.46, 0.32), (1.40, 0.34), (1.02, 0.19), (0.0, 0.14)]
    load = [parcel_body((0.82, 0.62), 0.78, 7, ("#8a5a30", "#c08a50", "#e6b87c"), columns=20)]
    load.append(cord(over(0.86, 0.81, 0.05), 0.04))
    load.append(cord(over(0.66, 0.81, -0.05), 0.04).moved(rotation=(0, 0, math.pi / 2)))
    load += [bow((0.05, 0.05, 0.80), 0.32), seal(0.15).moved((-0.45, -0.63, 0.42))]
    pan = merge(turned_shape(dish, 26, "gold", (BRASS[1], BRASS[1], BRASS[1], BRASS[2], BRASS[3], BRASS[3], BRASS[2], BRASS[1]), 50), merge(load).moved((0.0, 0.0, 0.16), (0, 0, 0.22)))
    child(whole, occlude(pan, 0.45, 0.6, 16), "pan", (0, 0, 4.45))
    return whole


@asset(3400)
def mail_safe():
    """A safe, 4.6 high, with letters in golden light behind its door. Children: `_door` (hinged on the Z axis at its left
    edge), and in it `_wheel` and `_sign`, the dial with room for a number."""
    steel = ("#2c3a5c", "#4f6596", "#8fa6d4")
    w, h, d, z0 = 3.5, 3.5, 2.3, 0.32
    zm = z0 + h / 2
    outer = lambda e, y: flat(rounded(w - 2 * e, h - 2 * e, 0.34 - e * 0.5, 5), y) + (0, 0, zm)  # noqa: E731
    rows = [outer(0.12, d / 2), outer(0.0, d / 2 - 0.12), outer(0.0, 0.10 - d / 2), outer(0.08, -d / 2), outer(0.34, -d / 2), outer(0.36, 0.10 - d / 2), outer(0.40, d / 2 - 0.3)]
    tone = np.stack([np.tile(lin(c), (len(rows[0]), 1)) for c in (steel[0], steel[1], steel[1], steel[2], steel[1], "#8a5a2a", "#ffc46a")])
    parts = [lattice(np.stack(rows[:5]), "skin", True, 40, tone[:5]).outward((0, 0, zm)), lattice(np.stack(rows[4:]), "skin", True, 40, tone[4:]).facing((0, -1, 0))]
    parts.append(fan(rows[0], "skin").facing((0, 1, 0)).paint(steel[0]))
    parts.append(fan(rows[-1], "glow", (0, d / 2 - 0.3, zm)).facing((0, -1, 0)).paint(lambda p, n: lin("#ffa63a") * (0.10 + 0.22 * step(1.6, 0.2, np.hypot(p[:, 0], p[:, 2] - zm)))[:, None]))
    for y in (-d / 2 + 0.34, d / 2 - 0.34):
        q = outer(0.0, y)
        parts.append(sweep(np.concatenate([q, q[:1]]), 0.075, 5, "gold", caps=(False, False)).paint(brassy))
    for x in (-1.30, 1.30):
        for y in (-0.75, 0.75):
            parts.append(turned_shape([(0.26, -0.05), (0.30, 0.05), (0.20, 0.18), (0.30, 0.36)], 10, "gold", (BRASS[0], BRASS[1], BRASS[2], BRASS[1]), 60, (x, y)))
    parts.append(turned_shape([(0.62, z0 + h - 0.05), (0.66, z0 + h + 0.06), (0.30, z0 + h + 0.12)], 14, "gold", (BRASS[1], BRASS[2], BRASS[1]), 50))
    parts.append(horn(0.62).moved((0, -0.1, z0 + h + 0.44)))
    # What is kept in it.
    for x, z, turn, k in ((-0.62, 1.12, 0.32, 1.0), (0.55, 1.10, -0.28, 1.05), (-0.05, 1.72, 0.10, 1.0), (0.82, 1.98, 0.62, 0.9), (-0.86, 2.02, -0.55, 0.9)):
        sheet = box((1.36, 0.10, 0.94), "cloth", 0.03).paint(PAPER[2])
        lid = fan(np.array([(-0.66, -0.06, 0.45), (0.66, -0.06, 0.45), (0, -0.075, -0.12)]), "cloth").facing((0, -1, 0)).paint(PAPER[1])
        parts.append(merge(sheet, lid, seal(0.15, False).moved((0, -0.07, -0.08))).moved((x, -0.42 + 0.18 * (z - 1.1), z), (-0.12, turn, 0), k))
    whole = occlude(merge(parts), 0.55, 1.0, 16, ground=0.0).object("mail_safe")
    # The door.
    dw, dh = w - 0.72, h - 0.72
    leaf = lambda e, y: flat(rounded(dw - 2 * e, dh - 2 * e, 0.24 - e * 0.4, 4), y) + (dw / 2, 0, 0)  # noqa: E731
    rows = [leaf(0.05, 0.26), leaf(0.0, 0.20), leaf(0.0, -0.10), leaf(0.07, -0.17), leaf(0.24, -0.17), leaf(0.29, -0.11)]
    tone = np.stack([np.tile(lin(c), (len(rows[0]), 1)) for c in (steel[0], steel[1], steel[1], steel[2], steel[1], steel[0])])
    door = [lattice(np.stack(rows), "skin", True, 40, tone).outward((dw / 2, 0.05, 0))]
    door.append(fan(rows[-1], "skin", (dw / 2, -0.11, 0)).facing((0, -1, 0)).paint(steel[1]))
    door.append(fan(rows[0], "skin", (dw / 2, 0.26, 0)).facing((0, 1, 0)).paint(steel[1]))
    for z in (-0.95, 0.95):
        door.append(sweep([(0.02, -0.14, z - 0.24), (0.02, -0.14, z + 0.24)], 0.11, 8, "gold").paint(BRASS[1]))
    door += [orb((x, -0.17, z), 0.07, "gold", BRASS[2], 7, 4) for x in (0.28, dw - 0.28) for z in (-dh / 2 + 0.28, dh / 2 - 0.28)]
    door.append(dial([(1.18, 0.0), (1.18, -0.14), (1.10, -0.22), (0.96, -0.20), (0.94, -0.10)], 36, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[2], BRASS[0]), 45).moved((dw / 2, -0.11, 0.18)))
    leaf_ = child(whole, occlude(merge(door), 0.4, 0.6, 14), "door", (-dw / 2, -d / 2 + 0.06, zm))
    child(whole, dial_face(0.95, 0.0, TAU * 24 / 25, 25), "sign", (dw / 2, -0.22, 0.18)).parent = leaf_
    wheel = [dial([(0.17, 0.0), (0.17, -0.16), (0.10, -0.22), (0.0, -0.22)], 12, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[2]), 45)]
    for k in range(3):
        a = k / 3 * TAU + 0.5
        wheel.append(sweep([(0, -0.10, 0), (math.cos(a) * 0.42, -0.12, math.sin(a) * 0.42)], (0.055, 0.045), 6, "gold").paint(BRASS[1]))
        wheel.append(orb((math.cos(a) * 0.45, -0.12, math.sin(a) * 0.45), 0.10, "gold", BRASS[3], 8, 5))
    child(whole, merge(wheel), "wheel", (dw / 2, -0.12, -1.10)).parent = leaf_
    return whole


@asset(3400)
def mail_doorbell():
    """The bell of a town house, 5.7 high. Children: `_dial` (turns around Y, with ten holes), `_sign` (its middle, with
    room for a number), `_bell` (swings at its hook)."""
    parts = [turned_shape([(1.10, -0.10), (1.12, 0.12), (0.95, 0.26)], 20, "stone", ("#8f8a98", "#c4bcc2", "#d8d0d0"), 40).moved(scale=(1.15, 0.8, 1))]
    parts.append(slab(arch(2.7, 0.20, 2.85, 16), 0.50, "wood", 0.09, 40).moved((0, 0.25, 0)).paint(grained((NAVY[0], NAVY[1], NAVY[2], "#6f92d8"), 3, (3.0, 3.0, 0.35))))
    edge = flat(arch(2.56, 0.26, 2.85, 16), -0.265)
    parts.append(sweep(np.concatenate([edge, edge[:1]]), 0.06, 5, "gold", caps=(False, False)).paint(brassy))
    # A little roof over the bell.
    for s in (-1, 1):

        def surface(u, v, s=s):
            t = np.asarray(v) / 3
            return np.stack(np.broadcast_arrays(s * (1.62 - 1.62 * t), -0.92 + 1.34 * np.asarray(u), 4.72 + 0.88 * t), -1)

        parts.append(shingles(surface, [5, 5, 5], ("#d8640f", "#f08a26", "#c4560e", "#f79a38"), 8 + s, closed=False, tip=(0.30, 0.0), lift=0.07, thick=0.05))
        u, v = np.meshgrid(np.linspace(0, 1, 2), np.linspace(0, 3, 2))
        parts.append(lattice(surface(u, v) - (0, 0, 0.06), "wood", False).facing((s * -0.4, 0, -1)).paint(TIMBER[0]))
        parts.append(sweep([(s * 1.02, 0.12, 3.35), (s * 1.12, 0.12, 5.02)], 0.10, 7, "wood").paint(TIMBER[1]))
        parts.append(batten((s * 1.66, 4.66), (s * -0.03, 5.61), 0.17, 0.08, "skin", NAVY[1], 0, True).moved((0, -0.93, 0)))
    parts.append(sweep([(-1.2, 0.0, 4.98), (1.2, 0.0, 4.98)], 0.085, 7, "wood").paint(TIMBER[2]))
    parts.append(orb((0, -0.95, 5.66), 0.14, "gold", BRASS[2], 9, 6))
    zc = 2.35
    parts.append(dial([(1.18, 0.0), (1.18, -0.12), (1.10, -0.20), (1.02, -0.18), (1.00, -0.06)], 40, "gold", (BRASS[0], BRASS[1], BRASS[3], BRASS[2], BRASS[0]), 45).moved((0, -0.24, zc)))
    parts.append(slot(1.2, 0.30).moved((0, -0.25, 0.98)))
    whole = occlude(merge(parts), 0.5, 0.9, 16, ground=0.0).object("mail_doorbell")
    disc = [dial([(0.99, -0.05), (0.97, -0.10), (0.58, -0.10), (0.56, -0.05)], 48, "gold", (BRASS[1], BRASS[2], BRASS[2], BRASS[1]), 40)]
    for k in range(10):
        b = math.radians(-60 + k * 33)
        at = (math.sin(b) * 0.79, 0.0, math.cos(b) * 0.79)
        disc.append(dial([(0.17, -0.10), (0.155, -0.135), (0.13, -0.12)], 9, "gold", (BRASS[1], BRASS[3], BRASS[0]), 45).moved(at))
        disc.append(fan(ring(0.13, 9, 0, "y", at)[:-1] + (0, -0.115, 0), "skin").facing((0, -1, 0)).paint("#fff2d0" if k % 2 else "#ffd98a"))
    child(whole, merge(disc), "dial", (0, -0.26, zc))
    child(whole, dial([(0.57, 0.04), (0.57, 0.0), (0.0, 0.0)], 32, "tooth", ("#d8c090", "#f4e6c4", "#fffaf0"), 40), "sign", (0, -0.38, zc))
    cup = [(0.0, 0.02), (0.10, 0.02), (0.13, -0.10), (0.30, -0.20), (0.38, -0.48), (0.44, -0.80), (0.62, -1.02), (0.64, -1.08), (0.56, -1.08), (0.40, -0.80), (0.0, -0.5)]
    bell = [turned_shape(cup, 22, "gold", (BRASS[1], BRASS[1], BRASS[1], BRASS[2], BRASS[1], BRASS[1], BRASS[2], BRASS[3], BRASS[0], BRASS[0], BRASS[0]), 60)]
    bell.append(orb((0, 0, -1.10), 0.13, "gold", BRASS[1], 8, 6))
    bell.append(cord([(0, 0, -1.12), (0.02, 0, -1.40), (0, 0, -1.62)], 0.035, WAX[2]))
    child(whole, merge(bell).moved(scale=0.92), "bell", (0, -0.10, 4.90))
    return whole


# ==================================================================================== hiding places
#
# All are about 4 wide, 4 deep and 2.6 high, because the game makes them as large as the script says. In front there is a
# dark hollow, and `_left` and `_right` cover it: they are hinged on the Z axis and swing towards -Y when she slips in.

ATLAS = {"oak": (0.00391, 0.75391, 0.24609, 0.99609), "linden": (0.75439, 0.75391, 0.99609, 0.99561), "spruce": (0.54004, 0.50391, 0.70996, 0.74609), "ivy": (0.75391, 0.25391, 0.99609, 0.49609), "bush": (0.00439, 0.00391, 0.24609, 0.24609), "dead": (0.75391, 0.00391, 0.99609, 0.24609)}


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def sprays(kind, at, face, size, tones, seed=1, turn=np.pi, normal=None, low=0.72, bend=0.12):
    """Cards of the leaf atlas: their middles, the way they look, their size and colour, one for each. `turn`: how far they
    may be rotated. They are shaded with `normal`, so that a clump looks soft."""
    u0, v0, u1, v1 = ATLAS[kind]
    rng = np.random.default_rng(seed)
    at, face = np.atleast_2d(np.asarray(at, float)), unit(np.atleast_2d(face))
    n = len(at)
    ref = np.where(np.abs(face[:, 2:]) < 0.93, np.array([[0, 0, 1.0]]), np.array([[0, 1.0, 0]]))
    a = unit(np.cross(ref, face))
    b = np.cross(face, a)
    t = rng.uniform(-turn, turn, n)[:, None]
    a, b = a * np.cos(t) + b * np.sin(t), b * np.cos(t) - a * np.sin(t)
    size = np.broadcast_to(size, (n,))[:, None]
    wide = (u1 - u0) / (v1 - v0)
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    v = np.stack([at + (a * x * wide + b * y) * size / 2 - face * size * bend * (1 if x * y > 0 else -0.4) for x, y in corners], 1).reshape(-1, 3)
    i = np.arange(n)[:, None] * 4
    f = np.concatenate([i + (0, 1, 2), i + (0, 2, 3)])
    part = Part(v, f, "leaf")
    soft = unit(face if normal is None else normal)
    part.n = np.repeat(soft, 4, 0)[f]
    tone = np.broadcast_to(np.array([lin(q) if isinstance(q, str) else q for q in tones]), (n, 3)) if len(tones) in (1, n) else np.array([lin(q) for q in tones])[rng.integers(0, len(tones), n)]
    k = np.where(b[:, 2:] >= 0, 1, -1)
    shade_ = np.stack([low + (1.08 - low) * (0.5 + 0.5 * y * k[:, 0]) for _, y in corners], 1).reshape(-1, 1)
    part.c = np.clip(np.repeat(tone, 4, 0) * shade_, 0, 1)[f]
    uv = np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    part.uv = np.tile(uv, (n, 1))[f]
    return part


def sown(part, count, seed, where=None):
    """Places all over a part, more where it is larger, with the normals there."""
    rng = np.random.default_rng(seed)
    p = part.p
    area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    if where is not None:
        area = area * where(p.mean(1), unit(part.n.mean(1)))
    pick = rng.choice(len(area), count, p=area / area.sum())
    u, v = rng.random(count), rng.random(count)
    u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
    w = np.stack([1 - u - v, u, v], -1)[..., None]
    return (p[pick] * w).sum(1), unit((part.n[pick] * w).sum(1))


def mound(lumps, tris, paint_, hollow=True, mat="cloth", cell=0.075, noise=0.05, seed=1):
    """A heap with a hollow in front. Its lumps are balls (x, y, z, rx, ry, rz)."""
    clay = Clay((-2.5, -2.4, -0.3), (2.5, 2.4, 3.2), cell)
    for x, y, z, a, b, c in lumps:
        clay.add(ball((x, y, z), (a, b, c)), 0.22)
    if hollow:
        clay.cut(ball((0, -1.62, 0.62), (0.90, 1.22, 0.98)), 0.10)
    body = clay.keep(low=-0.08, k=0.06).body(2)
    body.push(noise * fnoise(body.v, 1.5, 3, seed))

    def color(p, n):
        inside = step(1.10, 0.84, np.sqrt((p[:, 0] / 0.94) ** 2 + ((p[:, 1] + 1.62) / 1.26) ** 2 + ((p[:, 2] - 0.62) / 1.02) ** 2)) if hollow else np.zeros(len(p))
        return blend(paint_(p, n), lin(DARK), inside)

    return body.paint(color).reduce(tris, mat)


def not_hollow(p, n):
    return (np.sqrt((p[:, 0] / 1.0) ** 2 + ((p[:, 1] + 1.62) / 1.3) ** 2 + ((p[:, 2] - 0.62) / 1.08) ** 2) > 1.0) & (p[:, 2] > 0.05)


def with_front(body, name, left, right, hinge=(1.12, -1.42), others=()):
    """`left` and `right` are modelled where they are when closed."""
    whole = body.object(name)
    for tag_, part, s in (("left", left, -1), ("right", right, 1)):
        at = (s * hinge[0], hinge[1], 0.0)
        child(whole, part.moved([-v for v in at]), tag_, at)
    return whole


HEAP = [(0, 0.15, 0.2, 1.72, 1.60, 1.95), (-0.85, 0.35, 0.1, 1.15, 1.20, 1.35), (0.95, 0.15, 0.1, 1.05, 1.25, 1.20), (0.15, 1.0, 0.1, 1.40, 1.00, 1.30), (0.0, 0.0, 0.0, 2.05, 1.85, 0.62)]
FRONT = [(0.50, -1.50, 0.42, 0.60, 0.46, 0.78), (0.62, -1.66, 0.12, 0.68, 0.40, 0.42), (0.42, -1.42, 0.92, 0.46, 0.40, 0.52)]


def halves(build):
    """The front in two halves: `build(side)` gives one, side -1 or 1."""
    return build(-1), build(1)


def leafy(p, n):
    k = 0.5 + 0.5 * fnoise(p, 4.2, 2, 3)
    c = blend(blend(lin("#9c3818"), lin("#e07a2a"), step(0.25, 0.75, k)), lin("#f0b444"), step(0.62, 0.8, 0.5 + 0.5 * fnoise(p, 5.0, 2, 8)))
    return c * (0.62 + 0.38 * step(-0.2, 0.8, n[:, 2]))[:, None]


DEAD = ("#ff9c4a", "#ffc24e", "#ff7a34", "#ffd86a", "#f0643a", "#ffae3c")


@asset(2100)
def mail_cover_leaves():
    """A heap of autumn leaves to hide in."""
    heap = mound(HEAP, 420, leafy, seed=4, noise=0.10)

    def dressed(part, count, single, seed, where=None):
        at, n = sown(part, count, seed, where)
        out = [sprays("dead", at + n * 0.05, n + 0.25 * np.random.default_rng(seed).normal(size=n.shape), np.random.default_rng(seed + 1).uniform(1.0, 1.35, count), DEAD, seed, normal=unit(n + (0, 0, 0.5)), low=0.85, bend=0.05)]
        at, n = sown(part, single, seed + 7, where)
        out.append(scattered([(*(q + m * 0.06), m) for q, m in zip(at, n)], seed + 3, size=(0.36, 0.56)))
        return out

    parts = [heap, *dressed(heap, 96, 24, 5, not_hollow)]
    rng = np.random.default_rng(8)
    a = rng.uniform(0, TAU, 12)
    around_ = np.stack([np.cos(a) * rng.uniform(2.0, 2.3, 12), np.sin(a) * rng.uniform(1.9, 2.2, 12), np.full(12, 0.03)], -1)
    parts.append(sprays("dead", around_, np.tile((0, 0, 1.0), (12, 1)), 1.2, DEAD, 3, low=0.9, bend=0.0))
    body = occlude(merge(parts), 0.4, 0.8, 14, ground=0.0)

    def half(s):
        lump = mound([(s * x, y, z, r, q, h) for x, y, z, r, q, h in FRONT], 70, leafy, False, seed=6 + s)
        return occlude(merge(lump, *dressed(lump, 30, 9, 12 + s)), 0.4, 0.6, 12, ground=0.0)

    return with_front(body, "mail_cover_leaves", *halves(half))


@asset(2300)
def mail_cover_bush():
    """A thick round bush with red berries."""
    lumps = [(0, 0.15, 1.25, 1.55, 1.45, 1.28), (-1.05, 0.25, 0.95, 0.98, 1.10, 0.95), (1.10, 0.2, 0.90, 0.95, 1.10, 0.92), (0.1, 1.0, 1.0, 1.25, 0.95, 1.05), (0.35, -0.2, 1.95, 0.95, 0.90, 0.72)]
    green = ("#a8c860", "#bcd66a", "#8fb454", "#d2e07c", "#9cbc58")

    def dark(p, n):
        k = 0.5 + 0.5 * fnoise(p, 3.4, 2, 2)
        return blend(blend(lin("#2f5a2c"), lin("#6a9640"), k), lin("#94b850"), 0.4 * np.clip(n[:, 2], 0, 1) * k)

    def dressed(part, count, seed, where=None):
        rng = np.random.default_rng(seed)
        at, n = sown(part, count, seed, where)
        face = unit(n + 0.42 * rng.normal(size=n.shape))
        kinds = rng.random(count) < 0.7
        out = [sprays(kind, (at + n * 0.10)[pick], face[pick], rng.uniform(0.85, 1.25, pick.sum()), green, seed + k, turn=0.7, normal=unit(n + (0, 0, 0.45))[pick], low=0.62) for k, (kind, pick) in enumerate((("bush", kinds), ("linden", ~kinds)))]
        spots, m = sown(part, count // 7, seed + 5, where)
        out += [orb(q + w * 0.30, 0.075, "skin", ("#e03226", "#f0503a")[i % 2], 6, 4) for i, (q, w) in enumerate(zip(spots, m))]
        return out

    core = mound(lumps, 260, dark, seed=9, noise=0.16)
    parts = [core, *dressed(core, 200, 3, not_hollow)]
    parts += [sweep([(x, y, -0.1), (x * 1.4, y * 1.3, 0.7)], (0.12, 0.08), 5, "bark").paint("#7a5a44") for x, y in ((-0.5, -0.4), (0.55, -0.3), (0.0, 0.6))]
    parts.append(blades([(-1.5, -1.3, 5), (1.55, -1.2, 5), (-1.9, 0.2, 5), (1.9, 0.4, 5)], 12))
    body = occlude(merge(parts), 0.45, 0.9, 12, ground=0.0)

    def half(s):
        lump = mound([(s * x, y, z + 0.12, r, q, h) for x, y, z, r, q, h in FRONT] + [(s * 0.40, -1.22, 1.42, 0.55, 0.45, 0.42)], 60, dark, False, seed=3 + s)
        return occlude(merge(lump, *dressed(lump, 62, 21 + s)), 0.4, 0.6, 12, ground=0.0)

    return with_front(body, "mail_cover_bush", *halves(half))


def straws(at, n, seed, long=(0.45, 0.85), wide=0.035, tones=("#f0cc6a", "#ffe49a", "#d8a848", "#f8d880")):
    """Blades of straw that lie on a surface and stick out a little; one long triangle each."""
    rng = np.random.default_rng(seed)
    k = len(at)
    side = unit(np.cross(n, rng.normal(size=(k, 3))))
    down = unit(np.cross(side, n) + 0.55 * n * rng.uniform(0.1, 1.0, (k, 1)) - (0, 0, 0.35))
    size = rng.uniform(*long, (k, 1))
    v = np.stack([at - side * wide, at + side * wide, at + down * size], 1).reshape(-1, 3)
    soft = unit(n + (0, 0, 0.3))
    f = np.arange(3 * k).reshape(-1, 3)
    way = (np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]) * soft).sum(1) < 0
    v[f[way, 0]], v[f[way, 1]] = v[f[way, 1]].copy(), v[f[way, 0]].copy()
    part = Part(v, f, "cloth")
    part.n = np.repeat(soft, 3, 0).reshape(-1, 3, 3)
    part.c = np.array([lin(t) for t in tones])[rng.integers(0, len(tones), k)][:, None] * np.array((0.72, 0.72, 1.1))[None, :, None]
    part.c = np.clip(part.c, 0, 1)
    return part


@asset(1700)
def mail_cover_hay():
    """A haycock with a fork in it."""

    def gold(p, n):
        run_ = fnoise(p * np.array((3.2, 3.2, 0.7)), 1.5, 3, 5)
        return blend(blend(lin("#a87a34"), lin("#e8bc58"), 0.55 + 0.6 * run_), lin("#fbe298"), 0.4 * np.clip(n[:, 2], 0, 1))

    lumps = [(0, 0.1, 0.4, 1.80, 1.75, 1.35), (0, 0.15, 1.2, 1.35, 1.30, 1.20), (0.05, 0.2, 1.95, 0.80, 0.78, 0.68), (0, 0, 0, 1.98, 1.90, 0.5)]
    heap = mound(lumps, 420, gold, seed=2, noise=0.09)
    at, n = sown(heap, 330, 4, not_hollow)
    parts = [heap, straws(at, n, 5)]
    rng = np.random.default_rng(3)
    a = rng.uniform(0, TAU, 40)
    foot = np.stack([np.cos(a) * 1.95, np.sin(a) * 1.85, np.full(40, 0.04)], -1)
    parts.append(straws(foot, np.stack([np.cos(a), np.sin(a), np.full(40, 0.3)], -1), 8, (0.35, 0.65)))
    # The fork, and a poppy that has been mown with the grass.
    handle = sweep([(0.55, 0.3, 1.9), (1.35, 0.1, 3.45)], (0.065, 0.055), 7, "wood").paint(TIMBER[2])
    parts.append(handle)
    parts += [sweep(curve([(0.62, 0.28, 2.05), (0.52 + x, 0.32 + x * 0.3, 1.85), (0.36 + x, 0.36 + x * 0.3, 1.45)], 5), (0.045, 0.045, 0.04, 0.035, 0.02), 5, "metal").paint("#6a6480") for x in (-0.24, 0.0, 0.24)]
    for x, y, z, tone in ((-0.9, -1.0, 1.55, "#e8402c"), (-1.25, -0.7, 1.1, "#5a7ae0"), (0.95, -0.95, 1.45, "#fff4e0")):
        a = np.arange(10) / 10 * TAU
        r = np.where(np.arange(10) % 2, 0.20, 0.13)
        q = np.stack([np.cos(a) * r, np.full(10, -0.03), np.sin(a) * r], -1)
        bloom = merge(fan(q, "petal", (0, 0.02, 0)).facing((0, -1, 0)).paint(tone), orb((0, -0.02, 0), 0.055, "skin", "#ffd040", 6, 4))
        parts.append(bloom.moved((x, y - 0.12, z), (0.5, 0, math.atan2(x, 1.2) * 0.9)))
    body = occlude(merge(parts), 0.45, 0.9, 12, ground=0.0)

    def half(s):
        lump = mound([(s * x, y, z, r, q, h) for x, y, z, r, q, h in FRONT], 80, gold, False, seed=5 + s, noise=0.07)
        at, n = sown(lump, 90, 31 + s)
        return occlude(merge(lump, straws(at, n, 33 + s)), 0.4, 0.6, 12, ground=0.0)

    return with_front(body, "mail_cover_hay", *halves(half))


def sheet_half(s, top, tone, stripe, half=0.98, low=0.06, seed=0):
    """Half of a cloth that hangs from `top` (x, y, z at its middle edge) down to the ground, in folds."""
    u, v = np.linspace(0, 1, 9), np.linspace(0, 1, 7)
    x = s * (0.02 + u * half)
    rows, tones = [], []
    for q in v:
        z = top[2] + (low - top[2]) * q
        y = top[1] - 0.34 * q**0.7 - 0.10 * np.sin(u * 13 + seed) * (0.25 + 0.75 * q)
        rows.append(np.stack([top[0] + x * (1 + 0.06 * q), y, z - 0.05 * np.sin(u * 6.5 + seed) * q], -1))
        k = 0.82 + 0.18 * np.sin(u * 13 + seed + 1.5)
        band = lin(stripe) if 0.7 < q < 0.95 else lin(tone)
        tones.append(np.clip(band[None] * k[:, None], 0, 1))
    return lattice(np.stack(rows), "cloth", False, 180, np.stack(tones)).facing((0, -1, 0))


@asset(2200)
def mail_cover_basket():
    """A laundry basket, full to the brim; sheets hang down in front of a hole in it."""
    n, rows = 40, 8
    zs = np.linspace(0.04, 1.62, rows)
    a = (np.arange(n) + 0.5) / n * TAU - np.pi / 2
    gap = np.abs(np.angle(np.exp(1j * (a + np.pi / 2)))) < 0.40
    k = (np.abs(np.cos(a)) ** 3.2 + np.abs(np.sin(a)) ** 3.2) ** (-1 / 3.2)
    ring_, tone = [], []
    for i, z in enumerate(zs):
        r = 1.62 + 0.24 * z / 1.62
        weave = np.where((np.arange(n) + i) % 2 == 0, 0.045, -0.02)
        ring_.append(np.stack([np.cos(a) * k * (r + weave), np.sin(a) * k * (r + weave) * 0.92, np.full(n, z)], -1))
        tone.append(np.where(((np.arange(n) + i) % 2 == 0)[:, None], lin("#d8a45c"), lin("#a8703a")) * (0.72 + 0.28 * i / rows))
    wall = lattice(np.stack(ring_), "skin", True, 25, np.stack(tone)).outward((0, 0, 0.8))
    middle = wall.p.mean(1)
    keep = ~((np.abs(middle[:, 0]) < 0.72) & (middle[:, 1] < -1.0) & (middle[:, 2] < 1.32))
    wall = Part(wall.v, wall.f[keep], wall.m[keep], wall.n[keep], wall.c[keep], wall.uv[keep])
    parts = [wall]
    inner = np.stack([np.stack([np.cos(a) * k * 1.56, np.sin(a) * k * 1.44, np.full(n, z)], -1) for z in (0.03, 1.55)])[:, ::2]
    parts.append(lattice(inner, "skin", True).outward((0, 0, 0.8)).flipped().paint(DARK))
    top = np.stack([np.cos(a) * k * 1.90, np.sin(a) * k * 1.75, np.full(n, 1.66)], -1)
    parts.append(rope(np.concatenate([top, top[:1]]), 0.115, 6, "#d8a45c", 0.5))
    foot = np.stack([np.cos(a) * k * 1.66, np.sin(a) * k * 1.53, np.full(n, 0.07)], -1)[::2]
    parts.append(rope(np.concatenate([foot, foot[:1]]), 0.09, 5, "#b87c40", 0.5))
    for s in (-1, 1):
        arch_ = curve([(s * 1.88, -0.42, 1.62), (s * 2.10, -0.30, 2.05), (s * 2.12, 0.30, 2.05), (s * 1.88, 0.42, 1.62)], 9)
        parts.append(rope(arch_, 0.085, 5, "#c8924c", 0.6))
    # The laundry: soft lumps in several colours.
    for x, y, z, r, q, h, c, seed in ((-0.75, 0.25, 1.72, 1.02, 1.05, 0.58, "#fff6ea", 1), (0.80, 0.15, 1.70, 0.98, 1.10, 0.62, "#8fb4ea", 2), (0.05, 0.55, 2.02, 0.95, 0.85, 0.55, "#ffd2d8", 3), (0.0, -0.65, 1.68, 1.15, 0.72, 0.48, "#fffaf0", 4)):
        lump = Clay((x - r - 0.3, y - q - 0.3, z - h - 0.3), (x + r + 0.3, y + q + 0.3, z + h + 0.4), 0.075)
        lump.add(ball((x, y, z), (r, q, h)), 0.1)
        body_ = lump.body(2)
        fold = np.abs(np.sin(2.3 * fnoise(body_.v, 1.1, 2, seed) + body_.v[:, 0] * 1.7 + seed))
        body_.push(0.13 * fold - 0.05)
        parts.append(body_.paint(lambda p, m, c=c, f=fold: np.clip(lin(c) * (0.70 + 0.34 * f)[:, None], 0, 1)).reduce(130, "cloth"))
    parts.append(garment("sock", "#e8503c", 1.5, "#fff4e0").moved((1.42, -1.40, 1.72), (0.12, 0, 0.35)))
    parts.append(garment("shirt", "#ffc24e", 1.6, "#ffc24e").moved((-1.45, -1.32, 1.74), (0.12, 0.1, -0.35)))
    body = occlude(merge(parts), 0.5, 0.9, 14, ground=0.0)
    left, right = (occlude(sheet_half(s, (0, -1.78, 1.80), "#fffaf0", "#5a86d0" if s < 0 else "#5a86d0", seed=s), 0.3, 0.4, 10, ground=0.0) for s in (-1, 1))
    return with_front(body, "mail_cover_basket", left, right, (1.0, -1.78))


@asset(420, ground=False)
def mail_twig():
    """A broken twig that holds a letter: the letter hangs from the origin, the twig comes from above and behind."""
    parts = []
    line = curve([(0.75, 0.75, 1.25), (0.42, 0.40, 0.92), (0.12, 0.12, 0.62), (0.02, 0.0, 0.42), (0.0, -0.10, 0.38)], 9)
    parts.append(sweep(line, np.linspace(0.105, 0.04, 9), 6, "wood").paint(lambda p, n: blend(lin("#7a5640"), lin("#b48a62"), 0.5 + 0.5 * n[:, 2])))
    parts.append(sweep([(0.42, 0.40, 0.92), (0.10, 0.52, 1.18), (-0.15, 0.55, 1.22)], (0.055, 0.04, 0.02), 5, "wood", caps=(False, False)).paint("#8a6448"))
    parts.append(sweep([(0.18, 0.16, 0.68), (0.50, 0.05, 0.60)], (0.045, 0.02), 5, "wood", caps=(False, False)).paint("#8a6448"))
    leaves_ = [(-0.18, 0.52, 1.20, (-0.4, -0.7, 0.6)), (0.02, 0.48, 1.12, (0.2, -0.8, 0.5)), (0.52, 0.02, 0.60, (0.5, -0.8, 0.2)), (0.62, 0.55, 1.12, (0.3, -0.6, 0.7)), (0.36, 0.30, 0.95, (-0.2, -0.8, 0.4))]
    parts.append(scattered(leaves_, 3, ("oak", "maple", "beech"), (0.40, 0.52)))
    return merge(parts).object("mail_twig")


def ico_ball(at, radius, seed):
    """A snowball, not quite round."""
    ball_ = orb((0, 0, 0), radius, "cloth", SNOW[1], 10, 7).warped(lambda q: q * (1 + 0.07 * fnoise(q + seed, 2.4, 2, seed))[:, None])
    return ball_.paint(snowy).moved(at)


@asset(1800)
def mail_cover_snow():
    """A heap of snow with a twig of fir and a red mitten."""
    lumps = [(0, 0.15, 0.25, 1.72, 1.60, 1.80), (-0.95, 0.35, 0.1, 1.10, 1.20, 1.10), (1.0, 0.15, 0.1, 1.05, 1.25, 1.25), (0.15, 1.0, 0.1, 1.45, 1.00, 1.15), (0.0, 0.0, -0.05, 2.15, 2.0, 0.55), (-0.35, -0.1, 1.55, 0.75, 0.75, 0.62)]
    heap = mound(lumps, 620, snowy, seed=7, noise=0.07)
    parts = [heap]
    at = np.array([(1.15, 0.30, 1.95), (1.35, 0.15, 1.65), (0.95, 0.5, 2.15), (-1.45, -0.55, 0.95), (-1.62, -0.35, 0.75)])
    parts.append(sprays("spruce", at, [(0.5, -0.8, 0.5), (0.8, -0.6, 0.3), (0.1, -0.8, 0.6), (-0.5, -0.9, 0.3), (-0.8, -0.6, 0.2)], (1.35, 1.2, 1.2, 0.95, 0.9), ("#8fb088", "#a8c498"), 3, turn=0.5))
    mitten = Clay((-0.4, -0.3, -0.1), (0.5, 0.3, 0.95), 0.04)
    mitten.add(ball((0, 0, 0.55), (0.24, 0.14, 0.33)), 0.05)
    mitten.add(ball((0.24, 0, 0.42), (0.10, 0.10, 0.20), (0, 0.6, 0)), 0.06)
    mitten.add(cone((0, 0, 0.05), (0, 0, 0.40), 0.17, 0.19), 0.05)
    glove = mitten.body(2)
    glove.paint(lambda p, n: blend(blend(lin("#a81c28"), lin("#f0483c"), 0.55 + 0.45 * n[:, 2]), lin("#fff4e4"), step(0.20, 0.12, p[:, 2])))
    parts.append(glove.reduce(150, "cloth").moved((-0.62, -1.02, 1.62), (-0.55, 0.25, 0.5), 1.15))
    body = occlude(merge(parts), 0.4, 0.9, 14, ground=0.0)

    def half(s):
        balls = [(0.33, -1.66, 0.30, 0.35), (0.97, -1.52, 0.28, 0.34), (0.30, -1.55, 0.86, 0.32), (0.86, -1.40, 0.80, 0.30), (0.42, -1.34, 1.34, 0.28)]
        parts = [ico_ball((s * x, y, z), r, k + s) for k, (x, y, z, r) in enumerate(balls)]
        return occlude(merge(parts), 0.5, 0.6, 14, ground=0.0)

    return with_front(body, "mail_cover_snow", *halves(half))


@asset(2100)
def mail_cover_barrel():
    """A big barrel that lies on its side, with straw in it and a curtain of sackcloth."""
    n, long = 26, 3.5
    zc = 1.42
    a = np.arange(n * 2) / (n * 2) * TAU
    joint = np.where(np.arange(n * 2) % 2 == 0, 0.985, 1.0)
    ys = np.linspace(-long / 2, long / 2, 7)
    radius = lambda y: 1.20 + 0.20 * np.cos(y / long * np.pi)  # noqa: E731
    rng = np.random.default_rng(4)
    pick = np.repeat(np.array([lin(("#a86c3c", "#c08850", "#94602f", "#b57a44")[q]) for q in rng.integers(0, 4, n)]) * rng.uniform(0.9, 1.1, (n, 1)), 2, 0)
    pick[::2] *= 0.55
    ring_ = [np.stack([np.cos(a) * radius(y) * joint, np.full(2 * n, y), zc + np.sin(a) * radius(y) * joint], -1) for y in ys]
    parts = [lattice(np.stack(ring_), "wood", True, 180, np.repeat(pick[None], 7, 0)).outward((0, 0, zc))]
    b = a[::2]
    inside = [np.stack([np.cos(b) * (radius(y) - 0.13), np.full(n, y), zc + np.sin(b) * (radius(y) - 0.13)], -1) for y in ys[::2]]
    dim = np.stack([np.tile(lin(c), (n, 1)) for c in ("#8a5a34", "#4a2e20", DARK, DARK)])
    parts.append(lattice(np.stack(inside), "wood", True, 180, dim).outward((0, 0, zc)).flipped())
    parts.append(lattice(np.stack([ring_[0][::2], inside[0]]), "wood", True, 180).facing((0, -1, 0)).paint("#ecc48c"))
    parts.append(fan(inside[-1], "wood").facing((0, -1, 0)).paint(DARK))
    parts.append(fan(ring_[-1][::2] - (0, 0.1, 0), "wood").facing((0, 1, 0)).paint("#a87444"))
    for y in (-1.55, -0.85, 0.85, 1.55):
        r = float(radius(y)) + 0.015
        band = np.stack([np.stack([np.cos(b) * (r + e), np.full(n, y + d), zc + np.sin(b) * (r + e)], -1) for d, e in ((-0.13, 0.0), (-0.12, 0.05), (0.12, 0.05), (0.13, 0.0))])
        parts.append(lattice(band, "metal", True, 40).outward((0, y, zc)).paint("#6a6078"))
        parts.append(orb((math.cos(1.2) * (r + 0.05), y, zc + math.sin(1.2) * (r + 0.05)), 0.06, "metal", "#a8a0b8", 6, 4))
    for s in (-1, 1):
        for y in (-1.0, 1.0):
            wedge = np.array([(s * 0.55, 0.0), (s * 1.45, 0.0), (s * 1.18, 0.52)] if s > 0 else [(-1.45, 0.0), (-0.55, 0.0), (-1.18, 0.52)])
            parts.append(slab(wedge, 0.42, "wood", 0.04).moved((0, y + 0.21, 0)).paint(TIMBER[1]))
    k = 46
    x = rng.uniform(-0.75, 0.75, k)
    parts.append(straws(np.stack([x, np.full(k, -long / 2 + rng.uniform(-0.05, 0.35)), 0.38 + 0.25 * x**2], -1), np.tile((0, -0.6, 0.6), (k, 1)), 6, (0.4, 0.75)))
    body = occlude(merge(parts), 0.5, 0.9, 14, ground=0.0)

    def half(s):
        cloth_ = sheet_half(s, (0, -long / 2 - 0.02, 2.44), "#c8a878", "#a88454", 0.92, 0.42, 2 + s)
        # It follows the round opening.
        reach = np.sqrt(np.maximum(1.06**2 - np.clip(cloth_.v[:, 2] - zc, -1.05, 1.05) ** 2, 0.02))
        cloth_.v[:, 0] = np.sign(cloth_.v[:, 0]) * np.minimum(np.abs(cloth_.v[:, 0]), reach + 0.06)
        return occlude(cloth_, 0.3, 0.4, 10)

    whole = with_front(body, "mail_cover_barrel", *halves(half), (0.98, -long / 2))
    child(whole, cushion([(x, y, 2.78 - 0.16 * abs(x), 0.62, 0.72, 0.17) for x in (-0.45, 0.45) for y in (-1.05, 0.0, 1.05)], 180, 5), "snow")
    return whole


def blossom(size, tones, petals=5):
    """A flower that looks along +Z."""
    n = petals * 2
    a = np.arange(n) / n * TAU
    r = np.where(np.arange(n) % 2 == 0, 1.0, 0.55) * size
    q = np.stack([np.cos(a) * r, np.sin(a) * r, np.where(np.arange(n) % 2 == 0, 0.32, 0.12) * size], -1)
    c = np.where((np.arange(n) % 2 == 0)[:, None], lin(tones[1]), lin(tones[0]))
    return merge(fan(q, "petal", (0, 0, 0), color=c).facing((0, 0, 1)), orb((0, 0, 0.10 * size), 0.24 * size, "skin", tones[2], 5, 3))


@asset(2400)
def mail_cover_flowers():
    """A tub of flowers as they stand on every square; more of them hang down in front."""
    n = 24
    a = np.arange(n * 2) / (n * 2) * TAU
    joint = np.where(np.arange(n * 2) % 2 == 0, 0.975, 1.0)
    rng = np.random.default_rng(14)
    pick = np.repeat(np.array([lin(("#a86c3c", "#c08850", "#94602f", "#b57a44")[q]) for q in rng.integers(0, 4, n)]), 2, 0)
    pick[::2] *= 0.55
    zs, rs = (0.0, 0.62, 1.22), (1.55, 1.70, 1.84)
    wall = lattice(np.stack([np.stack([np.cos(a) * r * joint, np.sin(a) * r * joint * 0.96, np.full(2 * n, z)], -1) for z, r in zip(zs, rs)]), "wood", True, 180, np.repeat(pick[None], 3, 0)).outward((0, 0, 0.6))
    middle = wall.p.mean(1)
    keep = ~((np.abs(middle[:, 0]) < 0.62) & (middle[:, 1] < -1.0))
    wall = Part(wall.v, wall.f[keep], wall.m[keep], wall.n[keep], wall.c[keep], wall.uv[keep])
    b = a[::3]
    parts = [wall, lattice(np.stack([np.stack([np.cos(b) * r, np.sin(b) * r, np.full(len(b), z)], -1) for z, r in ((0.02, 1.45), (1.18, 1.72))]), "wood", True).outward((0, 0, 0.6)).flipped().paint(DARK)]
    for z, r in ((0.24, 1.62), (0.96, 1.80)):
        band = np.stack([np.stack([np.cos(a[::2]) * (r + e), np.sin(a[::2]) * (r + e) * 0.96, np.full(n, z + d)], -1) for d, e in ((-0.09, 0.0), (-0.08, 0.05), (0.08, 0.05), (0.09, 0.0))])
        parts.append(lattice(band, "metal", True, 40).outward((0, 0, z)).paint("#6a6078"))
    colors = (("#d8347a", "#ff7ab0", "#ffd84a"), ("#f0a020", "#ffd050", "#a85a10"), ("#e8e0f0", "#ffffff", "#ffc83a"), ("#7a48c8", "#b48cff", "#ffe06a"), ("#d83028", "#ff6a50", "#ffd84a"))
    green = ("#9cc05c", "#b4d066", "#86aa50", "#c8dc78")

    def planted(part, leaves_, flowers, seed, where=None, size=(0.17, 0.27)):
        r_ = np.random.default_rng(seed)
        at, m = sown(part, leaves_, seed, where)
        out = [sprays("linden", at + m * 0.05, unit(m + 0.4 * r_.normal(size=m.shape)), r_.uniform(0.7, 1.0, leaves_), green, seed, turn=0.9, normal=unit(m + (0, 0, 0.45)), low=0.62)]
        at, m = sown(part, flowers, seed + 3, where)
        for i, (q, w) in enumerate(zip(at, m)):
            tilt = Vector((0, 0, 1)).rotation_difference(Vector(unit(w + (0, -0.25, 0.15)))).to_matrix().to_4x4()
            out.append(blossom(r_.uniform(*size), colors[int(r_.integers(5))], 5).moved(matrix=Matrix.Translation(Vector(q + w * 0.24)) @ tilt))
        return out


    def dark(p, m):
        k = 0.5 + 0.5 * fnoise(p, 3.4, 2, 2)
        return blend(blend(lin("#2f5a2c"), lin("#6a9640"), k), lin("#94b850"), 0.4 * np.clip(m[:, 2], 0, 1) * k)

    dome = mound([(0, 0.05, 1.20, 1.62, 1.50, 0.88), (-0.7, 0.2, 1.65, 0.85, 0.85, 0.62), (0.65, 0.3, 1.75, 0.85, 0.85, 0.66), (0, -0.5, 1.5, 1.1, 0.8, 0.6)], 150, dark, False, seed=3)
    above = lambda p, m: p[:, 2] > 1.15  # noqa: E731
    parts += [dome, *planted(dome, 84, 46, 5, above)]
    body = occlude(merge(parts), 0.45, 0.9, 12, ground=0.0)

    def half(s):
        lump = mound([(s * 0.46, -1.80, 1.05, 0.50, 0.24, 0.42), (s * 0.50, -1.84, 0.58, 0.46, 0.20, 0.48), (s * 0.40, -1.82, 0.22, 0.34, 0.16, 0.26)], 60, dark, False, seed=4 + s)
        return occlude(merge(lump, *planted(lump, 22, 11, 41 + s)), 0.4, 0.6, 12, ground=0.0)

    return with_front(body, "mail_cover_flowers", *halves(half), (0.95, -1.72))


# ============================================================================================= traps


@asset(700)
def mail_trap_net():
    """What one sees of a net on the ground: its cords between too many leaves, and four pegs. Child `mail_trap_net_tree`:
    a sapling, upright and 5.4 high, that stands behind it to the right; the game bends it, and makes the net and the rope."""
    rng = np.random.default_rng(6)
    a = rng.uniform(0, TAU, 26)
    r = np.sqrt(rng.uniform(0.0, 1.0, 26)) * 1.18
    at = np.stack([np.cos(a) * r, np.sin(a) * r, 0.03 + 0.05 * rng.random(26)], -1)
    parts = [sprays("dead", at, np.tile((0, 0, 1.0), (26, 1)) + 0.16 * rng.normal(size=(26, 3)), rng.uniform(0.85, 1.15, 26), DEAD, 5, low=0.9, bend=0.05)]
    parts.append(scattered([(math.cos(q) * w, math.sin(q) * w, 0.07, (0.2 * math.cos(q), 0.2 * math.sin(q), 1)) for q, w in zip(rng.uniform(0, TAU, 14), rng.uniform(0.2, 1.25, 14))], 6))
    whole = merge(parts).object("mail_trap_net")
    long = 5.4
    line = np.stack([0.05 * np.sin(np.linspace(0, 5, 12)), 0.04 * np.cos(np.linspace(0, 4, 12)), np.linspace(0, long, 12)], -1)
    trunk = sweep(line, np.linspace(0.15, 0.045, 12), 7, "wood", caps=(False, True))
    trunk.paint(lambda p, n: blend(lin("#8a6a4c"), lin("#d8b888"), 0.5 + 0.6 * fnoise(p * np.array((3, 3, 1.4)), 1.3, 2, 3)) * (1 - 0.45 * step(0.75, 0.95, np.sin(p[:, 2] * 6.5)))[:, None])
    tree = [trunk]
    tips, faces = [], []
    for k, z in enumerate(np.linspace(2.0, 5.2, 9)):
        q = k * 2.4
        d = np.array((math.cos(q), math.sin(q), 0.55))
        end = np.array((0, 0, z)) + d * (0.75 - 0.06 * k)
        tree.append(sweep([(0, 0, z - 0.1), end], (0.035, 0.015), 4, "wood", caps=(False, False)).paint("#a88460"))
        tips += [end, end - d * 0.28 + (0, 0, 0.10)]
        faces += [d + (0.3, -0.6, 0.3), -d + (0.1, -0.9, 0.6)]
    tree.append(sprays("linden", np.array(tips), np.array(faces), np.random.default_rng(2).uniform(0.62, 0.92, len(tips)), ("#ffdc5c", "#ffc24a", "#e8d468", "#ffb03c"), 7, turn=0.8, normal=np.array(faces) + (0, 0, 0.8)))
    child(whole, merge(tree), "tree", (1.55, 1.15, 0.0))
    return whole


@asset(1700)
def mail_trap_box():
    """A crate that leans on a stick; below it lies a nut. Children: `_crate` (hinged on the X axis at its rear edge,
    closed), `_stick` (its foot is the origin), `_nut`."""
    wide, deep, high = 2.3, 2.1, 1.45
    rng = np.random.default_rng(7)
    plate_ = merge(
        turned_shape([(0.0, 0.05), (0.42, 0.04), (0.60, 0.13), (0.63, 0.11), (0.40, 0.0)], 16, "skin", ("#dfe8f4", "#ffffff", "#5a86d0", "#4a6fc0", "#c8d4e4"), 60).facing((0, 0, 1)),
        scattered([(math.cos(q) * w, math.sin(q) * w, 0.03, (0, 0, 1)) for q, w in zip(rng.uniform(0, TAU, 8), rng.uniform(0.9, 1.4, 8))], 9),
        sweep([(0.35, -1.35, 0.0), (0.38, -1.38, 0.34)], 0.055, 6, "wood").paint(TIMBER[2]),
        cord(curve([(0.36, -1.36, 0.26), (0.18, -1.18, 0.10), (0.0, -0.98, 0.16)], 6), 0.028),
    )
    whole = plate_.object("mail_trap_box")
    tones = ("#c08a52", "#a8703c", "#d8a468", "#b57c46")
    boards = []

    def board(size, at):
        boards.append(box(size, "wood", 0.025, at).paint(lin(tones[int(rng.integers(4))]) * rng.uniform(0.9, 1.1)))

    # Modelled closed, with the hinge at y = 0 and the opening below.
    for i in range(3):
        z = 0.24 + i * 0.47
        for y in (-0.04, -deep + 0.04):
            board((wide, 0.09, 0.34), (0, y, z))
        for x in (-wide / 2 + 0.04, wide / 2 - 0.04):
            board((0.09, deep - 0.16, 0.34), (x, -deep / 2, z))
    for i in range(4):
        board((0.47, deep, 0.09), (-wide / 2 + 0.29 + i * 0.573, -deep / 2, high))
    for x in (-wide / 2 + 0.12, wide / 2 - 0.12):
        for y in (-0.12, -deep + 0.12):
            boards.append(box((0.15, 0.15, high), "wood", 0.02, (x, y, high / 2)).paint(TIMBER[0]))
    for x in (-0.86, 0.86):
        boards.append(box((0.17, deep + 0.06, 0.07), "wood", 0.02, (x, -deep / 2, high + 0.07)).paint(TIMBER[1]))
    mark = slab(np.array([(0, -0.34), (0.40, 0.32), (-0.40, 0.32)]), 0.012, "skin").paint(WAX[1])
    boards.append(merge(mark, slab(np.array([(0, -0.22), (0.28, 0.25), (-0.28, 0.25)]), 0.02, "skin").paint("#ffe9b0"), slab(rounded(0.08, 0.22, 0.03, 2) + (0, 0.02), 0.03, "skin").paint(DARK), slab(rounded(0.085, 0.08, 0.03, 2) + (0, 0.20), 0.03, "skin").paint(DARK)).moved((0, -deep - 0.01, 0.80), (0, math.pi, 0)))
    child(whole, occlude(merge(boards), 0.5, 0.8, 14), "crate", (0, deep / 2, 0))
    stick = [sweep([(0, 0, 0), (0.02, 0.01, 1.18)], (0.075, 0.065), 7, "wood").paint(TIMBER[2]), hoop(0.10, 0.032, 9, 0.14, mat="cloth", tone="#f4e4c0")]
    child(whole, merge(stick), "stick", (0, -0.98, 0))
    child(whole, nut([(0.0, -0.27), (0.17, -0.255), (0.27, -0.16), (0.315, 0.0), (0.27, 0.15), (0.14, 0.27), (0.0, 0.33)], 11, NUT, 2).moved(scale=1.2), "nut", (0, 0, 0.36))
    return whole


# ========================================================================================== switches


@asset(1250)
def mail_bell():
    """A brass bell on a post, 3.5 high. Child `mail_bell_bell` swings around the X axis at its hook."""
    parts = [post((0, 0.35, -0.2), (0.03, 0.32, 3.05), 0.19, 0.15, TIMBER[1], 8, seed=3, rows=5)]
    parts.append(sweep(curve([(0.02, 0.34, 2.25), (0.01, 0.0, 2.72), (0.02, -0.42, 2.98)], 6), 0.085, 6, "wood").paint(TIMBER[1]))
    parts.append(box((0.20, 1.25, 0.18), "wood", 0.03, (0.02, -0.08, 3.05)).paint(TIMBER[2]))
    for s in (-1, 1):
        roof = slab(np.array([(0.0, 0.0), (0.98, -0.52), (0.98, -0.42), (0.0, 0.11)]), 1.5, "wood", 0.03).moved((0, 0.72, 3.52), scale=(s, 1, 1))
        parts.append(roof.paint(ORANGE[1] if s > 0 else "#e4741a"))
    parts.append(sweep([(0, -0.84, 3.60), (0, 0.78, 3.60)], 0.085, 6, "skin").paint(NAVY[1]))
    parts += [sweep([(s * 0.10, y, 3.12), (s * 0.06, y, 3.5)], 0.07, 5, "wood").paint(TIMBER[1]) for s in (-1, 1) for y in (-0.5, 0.35)]
    parts.append(blades([(0.25, 0.1, 5), (-0.28, 0.45, 5), (0.05, 0.65, 4)], 5))
    whole = occlude(merge(parts), 0.5, 0.8, 14, ground=0.0).object("mail_bell")
    cup = [(0.0, 0.02), (0.10, 0.02), (0.13, -0.10), (0.30, -0.20), (0.38, -0.48), (0.44, -0.80), (0.62, -1.02), (0.64, -1.08), (0.56, -1.08), (0.40, -0.80), (0.0, -0.5)]
    bell = [turned_shape(cup, 24, "gold", (BRASS[1], BRASS[1], BRASS[1], BRASS[2], BRASS[1], BRASS[1], BRASS[2], BRASS[3], BRASS[0], BRASS[0], BRASS[0]), 60)]
    bell.append(hoop(0.40, 0.025, 24, -0.55, tone=BRASS[3]))
    bell.append(orb((0, 0, -1.12), 0.14, "gold", BRASS[1], 8, 6))
    bell.append(cord([(0, 0, -1.15), (0.02, 0, -1.50), (0, 0, -1.80)], 0.04, WAX[2]))
    bell.append(orb((0, 0, -1.86), 0.09, "cloth", WAX[1], 7, 5, 1.4))
    child(whole, merge(bell), "bell", (0.02, -0.42, 2.94))
    return whole


@asset(900)
def mail_lever():
    """A wooden lever with a red knob in a box of planks, 2.5 high. Child `mail_lever_arm` turns around the X axis; it
    stands upright, the game leans it back and pulls it to the front."""
    rng = np.random.default_rng(5)
    parts = []
    for i in range(3):
        parts.append(box((1.5, 1.24, 0.27), "wood", 0.04, (0, 0, 0.15 + i * 0.28), (0, 0, rng.uniform(-0.02, 0.02))).paint(lin((TIMBER[1], TIMBER[2], TIMBER[1])[i]) * rng.uniform(0.9, 1.1)))
    for x in (-0.66, 0.66):
        for y in (-0.55, 0.55):
            parts.append(box((0.17, 0.17, 0.98), "wood", 0.03, (x, y, 0.47)).paint(TIMBER[0]))
    parts.append(slab(rounded(0.34, 0.98, 0.15, 4), 0.03, "metal").moved((0, 0, 0.88), (-math.pi / 2, 0, 0)).paint("#4a4258"))
    parts.append(slab(rounded(0.20, 0.84, 0.09, 4), 0.02, "skin").moved((0, 0, 0.915), (-math.pi / 2, 0, 0)).paint(DARK))
    arrow = np.array([(-0.09, -0.30), (0.09, -0.30), (0.09, 0.02), (0.24, 0.02), (0.0, 0.32), (-0.24, 0.02), (-0.09, 0.02)])
    parts.append(slab(arrow, 0.03, "skin").moved((0, -0.64, 0.42), (0, math.pi, 0)).paint(ORANGE[2]))
    parts.append(blades([(-0.85, -0.4, 5), (0.9, 0.2, 5)], 6))
    whole = occlude(merge(parts), 0.5, 0.7, 14, ground=0.0).object("mail_lever")
    arm = [sweep([(0, 0, -0.2), (0, 0, 1.45)], (0.095, 0.075), 8, "wood").paint(TIMBER[3]), hoop(0.10, 0.04, 10, 0.35), orb((0, 0, 1.55), 0.27, "skin", WAX[1], 14, 10)]
    arm[-1].paint(glaze(WAX, 1.2, 1.9, up=0.55))
    child(whole, merge(arm), "arm", (0, 0, 0.72))
    return whole


@asset(2100)
def mail_cage():
    """A wooden cage with straw, 3.1 wide and 2.9 high, with room for somebody 2 high. Children: `_door` (hinged on the Z axis at
    its left edge) and in it `_latch`, a brass lock that falls down."""
    rng = np.random.default_rng(8)
    w, d, h = 3.1, 2.7, 2.7
    parts = []
    for i in range(6):
        parts.append(box((w / 6 - 0.03, d, 0.14), "wood", 0.03, (-w / 2 + w / 12 + i * w / 6, 0, 0.17)).paint(lin(TIMBER[1 + i % 2]) * rng.uniform(0.9, 1.1)))
    for x in (-w / 2 + 0.05, w / 2 - 0.05):
        for y in (-d / 2 + 0.05, d / 2 - 0.05):
            parts.append(box((0.24, 0.24, h), "wood", 0.04, (x, y, h / 2)).paint(TIMBER[0]))
        parts.append(box((0.20, d, 0.20), "wood", 0.03, (x, 0, h - 0.10)).paint(TIMBER[1]))
        parts.append(box((0.16, d, 0.16), "wood", 0.03, (x, 0, 0.32)).paint(TIMBER[1]))
        for k in range(6):
            y = -d / 2 + 0.42 + k * 0.374
            parts.append(sweep([(x, y, 0.3), (x, y, h - 0.15)], 0.062, 6, "wood", caps=(False, False)).paint(TIMBER[2]))
    for z in (0.32, h - 0.10):
        parts.append(box((w, 0.18, 0.18), "wood", 0.03, (0, d / 2 - 0.05, z)).paint(TIMBER[1]))
    parts.append(box((w, 0.20, 0.20), "wood", 0.03, (0, -d / 2 + 0.05, h - 0.10)).paint(TIMBER[1]))
    parts += [sweep([(x, d / 2 - 0.05, 0.3), (x, d / 2 - 0.05, h - 0.15)], 0.062, 6, "wood", caps=(False, False)).paint(TIMBER[2]) for x in np.linspace(-1.12, 1.12, 7)]
    for i in range(6):
        parts.append(box((w + 0.2, d / 6 - 0.03, 0.10), "wood", 0.025, (rng.uniform(-0.05, 0.05), -d / 2 + d / 12 + i * d / 6, h + 0.05), (0, 0, rng.uniform(-0.015, 0.015))).paint(lin((TIMBER[2], TIMBER[1], "#b98350")[i % 3]) * rng.uniform(0.9, 1.1)))
    parts.append(hoop(0.30, 0.055, 14, 0, "y", (0, 0, h + 0.36), 6, "metal", "#6a6078"))
    k = 110
    at = np.stack([rng.uniform(-1.3, 1.3, k), rng.uniform(-1.15, 1.1, k), 0.26 + 0.10 * rng.random(k)], -1)
    parts.append(straws(at, unit(np.stack([rng.normal(size=k) * 0.5, rng.normal(size=k) * 0.5, np.ones(k)], -1)), 9, (0.45, 0.8), 0.045))
    whole = occlude(merge(parts), 0.5, 0.8, 12, ground=0.0).object("mail_cage")
    dw, dh = w - 0.42, h - 0.48
    door = [box((0.17, 0.13, dh), "wood", 0.03, (x, 0, dh / 2)).paint(TIMBER[1]) for x in (0.085, dw - 0.085)]
    door += [box((dw, 0.13, 0.17), "wood", 0.03, (dw / 2, 0, z)).paint(TIMBER[2]) for z in (0.085, dh * 0.5, dh - 0.085)]
    door += [sweep([(x, 0, 0.1), (x, 0, dh - 0.1)], 0.062, 6, "wood", caps=(False, False)).paint(TIMBER[3]) for x in np.linspace(0.45, dw - 0.45, 5)]
    door += [batten((0.0, z), (0.85, z), 0.13, 0.05, "metal", "#6a6078", -0.065, True) for z in (0.35, dh - 0.35)]
    leaf = child(whole, merge(door), "door", (-dw / 2, -d / 2 + 0.05, 0.26))
    lock = [slab(rounded(0.42, 0.40, 0.10, 3) + (0, -0.32), 0.16, "gold", 0.03).paint(brassy), hoop(0.13, 0.04, 12, 0, "y", (0, -0.08, -0.12), 5, "metal", "#8a84a0"), orb((0, -0.17, -0.30), 0.055, "skin", DARK, 6, 4), slab(np.array([(-0.025, -0.44), (0.025, -0.44), (0.02, -0.30), (-0.02, -0.30)]), 0.02, "skin").moved((0, -0.155, 0)).paint(DARK)]
    child(whole, merge(lock), "latch", (dw - 0.1, -0.08, dh * 0.5 + 0.10)).parent = leaf
    return whole


# =========================================================================== boards, signposts, a sack


@asset(1700)
def mail_board():
    """A notice board under a small roof, 4.6 wide and 4.6 high, with notes on it. Child `mail_board_sign`: a blank plate."""
    rng = np.random.default_rng(3)
    parts = [post((x, 0.1, -0.2), (x * 1.01, 0.1, 4.05), 0.17, 0.14, TIMBER[1], 8, seed=k, rows=5) for k, x in enumerate((-1.95, 1.95))]
    parts.append(slab(rounded(4.1, 2.25, 0.12, 3) + (0, 2.32), 0.16, "wood", 0.04).paint(TIMBER[1]))
    parts.append(slab(rounded(3.76, 1.92, 0.08, 3) + (0, 2.32), 0.03, "cloth").moved((0, -0.16, 0)).paint(lambda p, n: blend(lin("#b8844c"), lin("#dcb07c"), 0.5 + 0.7 * fnoise(p, 5.0, 2, 3))))
    for s in (-1, 1):

        def surface(u, v, s=s):
            t = np.asarray(v) / 3
            return np.stack(np.broadcast_arrays(-2.45 + 4.9 * np.asarray(u), 0.08 + s * (0.86 - 0.86 * t), 3.95 + 0.62 * t), -1)

        parts.append(shingles(surface, [9, 9, 9] if s < 0 else [6, 6, 6], ("#d8640f", "#f08a26", "#c4560e", "#f79a38"), 4 + s, closed=False, tip=(0.30, 0.0), lift=0.07, thick=0.05))
        u, v = np.meshgrid(np.linspace(0, 1, 2), np.linspace(0, 3, 2))
        parts.append(lattice(surface(u, v) - (0, 0, 0.06), "wood", False).facing((0, s * -0.4, -1)).paint(TIMBER[0]))
    parts.append(sweep([(-2.5, 0.08, 4.60), (2.5, 0.08, 4.60)], 0.09, 6, "skin").paint(NAVY[1]))
    notes = ((-1.35, 2.75, 0.72, 0.52, -0.08, "#fff8e4"), (-0.45, 2.85, 0.62, 0.74, 0.06, "#ffe6a8"), (0.52, 2.72, 0.80, 0.56, -0.05, "#dcecff"), (1.38, 2.80, 0.58, 0.70, 0.09, "#fff8e4"), (-1.20, 1.98, 0.86, 0.56, 0.05, "#ffd8d0"), (-0.12, 1.92, 0.66, 0.60, -0.07, "#fff8e4"), (1.05, 1.95, 0.90, 0.58, 0.03, "#fff8e4"))
    for i, (x, z, a, b, turn, tone) in enumerate(notes):
        u, v = np.meshgrid(np.linspace(-1, 1, 3), np.linspace(-1, 1, 3))
        page = np.stack([u * a / 2, -0.012 - 0.05 * np.clip(-v, 0, 1) ** 2 * (0.4 + 0.6 * np.abs(u)), v * b / 2], -1)
        note = [lattice(page, "cloth", False, 180).facing((0, -1, 0)).paint(tone)]
        for k in range(3):
            q = b * (0.18 - 0.17 * k)
            long = a * rng.uniform(0.45, 0.78)
            note.append(slab(np.array([(-a * 0.38, q), (-a * 0.38 + long, q), (-a * 0.38 + long, q + 0.035), (-a * 0.38, q + 0.035)]), 0.004, "skin", back=False).paint(NAVY[1] if i % 3 else "#8a5a3a").moved((0, -0.016 - (0.012 if q < 0 else 0), 0)))
        note.append(orb((0, -0.045, b * 0.42), 0.05, "skin", (WAX[1], NAVY[2], ORANGE[1])[i % 3], 6, 4))
        parts.append(merge(note).moved((x, -0.19, z), (0, turn, 0)))
    parts.append(blades([(-2.0, -0.2, 6), (1.95, -0.2, 6), (-1.7, 0.2, 4), (2.2, 0.3, 4)], 9))
    whole = occlude(merge(parts), 0.45, 0.8, 14, ground=0.0).object("mail_board")
    child(whole, plate(2.6, 0.78, corner=0.18), "sign", (0, -0.62, 3.70))
    return whole


def arrow_board(length, high, tone, seed):
    """A pointed board that shows to +X; its writing side looks to -Y."""
    a, b = length, high / 2
    outline = np.array([(-0.35, -b), (a - 0.45, -b * 1.02), (a, 0.02), (a - 0.45, b), (-0.35, b * 0.96), (-0.22, 0.0)])
    board = slab(outline, 0.14, "wood", 0.035).moved((0, 0.07, 0))
    c = lin(tone)
    return board.paint(lambda p, n: np.clip(c * (0.92 + 0.22 * fnoise(p * np.array((0.5, 2, 5)), 1.5, 2, seed))[:, None], 0, 1))


@asset(1100)
def mail_signpost_a():
    """A signpost with three boards that point in all directions, 4.4 high."""
    parts = [post((0, 0, -0.2), (0.08, 0, 4.25), 0.18, 0.14, TIMBER[1], 8, seed=6, rows=5, dome=0.7)]
    for z, turn, long, tone, k in ((3.62, 0.25, 1.75, ORANGE[1], 1), (2.90, math.pi - 0.35, 1.60, "#f4e2b8", 2), (2.20, -0.5, 1.45, NAVY[2], 3)):
        flip = abs(turn) > math.pi / 2
        board = arrow_board(long, 0.56, tone, k)
        if flip:
            board, turn = board.moved(scale=(-1, 1, 1)), turn - math.pi
        s = -1 if flip else 1
        mark = (horn(0.20, 12, 4) if k == 1 else envelope(0.52, 0.36, 0.04, ink=False, seal_=seal(0.085, False)) if k == 2 else slab(np.array([(math.sin(q / 10 * TAU) * r, math.cos(q / 10 * TAU) * r) for q in range(10) for r in [0.17 if q % 2 == 0 else 0.075]])[::-1], 0.04, "gold").paint(BRASS[2]))
        parts.append(merge(board, mark.moved((s * long * 0.40, -0.13, 0))).moved((0.05, -0.20, z), (0, 0.03 * k - 0.05, turn)))
    parts.append(blades([(0.25, -0.2, 6), (-0.3, 0.1, 5), (0.1, 0.35, 5)], 7))
    parts.append(toadstool((-0.42, -0.30, 0.0), 0.42, 0.23, 3, spots=2))
    return occlude(merge(parts), 0.45, 0.8, 14, ground=0.0).object("mail_signpost_a")


@asset(700)
def mail_signpost_b():
    """A signpost with one blank plate, 3.6 high. Child `mail_signpost_b_sign`."""
    parts = [post((0, 0.12, -0.2), (0.05, 0.12, 3.35), 0.19, 0.15, TIMBER[1], 8, seed=9, rows=5, dome=0.7)]
    parts.append(horn(0.42, 16, 5).moved((0.05, -0.12, 3.05)))
    parts.append(blades([(0.25, -0.1, 6), (-0.3, 0.2, 5), (0.1, 0.45, 5)], 8))
    whole = occlude(merge(parts), 0.45, 0.8, 14, ground=0.0).object("mail_signpost_b")
    child(whole, plate(3.0, 1.1, corner=0.24), "sign", (0.03, -0.26, 2.15))
    return whole


@asset(2200)
def mail_sack():
    """A sack full of letters, 2.7 high."""
    clay = Clay((-1.5, -1.4, -0.2), (1.5, 1.4, 2.6), 0.06)
    clay.add(ball((0, 0, 0.72), (1.12, 1.0, 0.95)), 0.1)
    clay.add(cone((0, 0, 0.7), (0.03, 0, 1.75), 0.95, 0.70), 0.2)
    for x, y in ((-0.85, -0.45), (0.88, -0.35), (0.0, 0.75)):
        clay.add(ball((x, y, 0.22), (0.42, 0.40, 0.34)), 0.2)
    clay.cut(ball((0.03, 0, 2.15), (0.60, 0.58, 0.55)), 0.06)
    body = clay.keep(low=0.0, high=1.95, k=0.06).body(2)
    fold = np.sin(np.arctan2(body.v[:, 1], body.v[:, 0]) * 9 + 2 * fnoise(body.v, 0.9, 2, 3))
    body.push(0.035 * fold * step(0.7, 1.5, body.v[:, 2]))
    parts = [body.paint(lambda p, n: blend(blend(lin("#a8804c"), lin("#e4c48c"), 0.5 + 0.25 * fold + 0.3 * n[:, 2]), lin(DARK), step(0.62, 0.50, np.hypot(p[:, 0], p[:, 1])) * step(1.3, 1.5, p[:, 2]))).reduce(460, "cloth")]
    a = np.linspace(0, TAU, 25)
    r = 0.80 + 0.03 * np.sin(a * 9)
    parts.append(rope(np.stack([0.02 + np.cos(a) * r, np.sin(a) * r * 0.97, 1.55 + 0.03 * np.sin(a * 2)], -1), 0.065, 5, "#f0dcb0", 0.5))
    parts.append(bow((0.0, -0.84, 1.52), 0.42).moved(rotation=(0, 0, 0)))
    parts.append(horn(0.40, 16, 5).mat("skin").paint(NAVY[1]).moved((0, -1.06, 0.86), (0.05, 0, 0), (1, 0.4, 1)))
    rng = np.random.default_rng(5)
    for k, (x, y, z, tx, ty, tz) in enumerate(((-0.34, -0.22, 2.02, -0.25, 0.45, 0.2), (0.34, -0.25, 2.08, -0.15, -0.40, -0.25), (0.02, 0.02, 2.30, -0.10, 0.10, 0.05), (-0.42, 0.25, 2.05, 0.15, 0.85, 0.1), (0.45, 0.22, 2.12, 0.1, -0.75, 0.0), (0.05, -0.42, 1.98, -0.5, -0.1, 0.0))):
        tones = PAPER if k % 3 else ("#a8b8d0", "#dce8f4", "#ffffff")
        sheet = box((1.02, 0.07, 0.72), "cloth", 0.02).paint(tones[2])
        lid = fan(np.array([(-0.49, -0.04, 0.34), (0.49, -0.04, 0.34), (0, -0.06, -0.08)]), "cloth").facing((0, -1, 0)).paint(tones[1])
        parts.append(merge(sheet, lid, seal(0.12, False, WAX if k % 2 else ("#0c1c54", "#2348b0", "#7ca8ff")).moved((0, -0.05, -0.05))).moved((x, y, z), (tx, ty, tz)))
    return occlude(merge(parts), 0.5, 0.8, 16, ground=0.0).object("mail_sack")


# ============================================================================================ output

TEXTURED = ("wood", "bark", "rock", "stone", "plaster", "roof", "leaf", "eye")


def slim(path_):
    """Makes a GLB lighter: no texture coordinates for materials that have no texture, and normals of three bytes."""
    with open(path_, "rb") as file:
        data = file.read()
    size = struct.unpack("<I", data[12:16])[0]
    doc, body = json.loads(data[20 : 20 + size]), data[28 + size :]
    corners = [part for mesh in doc["meshes"] for part in mesh["primitives"]]
    for part in corners:
        if doc["materials"][part["material"]]["name"].split(".")[0] not in TEXTURED:
            part["attributes"].pop("TEXCOORD_0", None)
    normals = {part["attributes"]["NORMAL"] for part in corners}
    used = sorted({i for part in corners for i in (part["indices"], *part["attributes"].values())})
    accessors, views, out = [], [], bytearray()
    for i in used:
        accessor = dict(doc["accessors"][i])
        view = dict(doc["bufferViews"][accessor["bufferView"]])
        block_ = body[view.get("byteOffset", 0) :][: view["byteLength"]]
        if i in normals:
            n = np.zeros((accessor["count"], 4), np.int8)
            n[:, :3] = np.round(np.frombuffer(block_, np.float32).reshape(-1, 3) * 127)
            block_ = n.tobytes()
            accessor.update(componentType=5120, normalized=True)
            view["byteStride"] = 4
        view.update(byteOffset=len(out), byteLength=len(block_))
        accessor["bufferView"] = len(views)
        out += block_ + bytes(-len(block_) % 4)
        accessors.append(accessor)
        views.append(view)
    place = {old: new for new, old in enumerate(used)}
    for part in corners:
        part["indices"] = place[part["indices"]]
        part["attributes"] = {key: place[i] for key, i in part["attributes"].items()}
    doc.update(accessors=accessors, bufferViews=views, buffers=[{"byteLength": len(out)}])
    for key in ("extensionsUsed", "extensionsRequired"):
        doc[key] = sorted({*doc.get(key, []), "KHR_mesh_quantization"})
    head = json.dumps(doc, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    with open(path_, "wb") as file:
        file.write(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(out)))
        file.write(struct.pack("<I4s", len(head), b"JSON") + head)
        file.write(struct.pack("<I4s", len(out), b"BIN\0") + out)
    print("SLIM", os.path.basename(path_), os.path.getsize(path_) // 1024, "KB")


if __name__ == "__main__":
    publish = cave.publish
    cave.publish = lambda group, objs: slim(publish(group, lib.tidy_uv(objs, TEXTURED)))
    run("mail", ASSETS, 8, dict(zoom=1.15))

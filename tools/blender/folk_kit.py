"""What the folk of World 2 are made of. folk_woods.py, folk_town.py and folk_peaks.py share it.

They are sculpted with the kit in cave.py. New here is the `Figure`: somebody with bones and hair.

* Every part hangs on a bone or is shared by several, so that arms, tails and necks bend softly. All bones look along the
  axes of the model: the game turns them like ordinary objects. Their names start with the name of the figure.
* Colours of `fur` carry the length of the hair in the fourth channel, and `_comb` says which way it lies.
* An eye is a bone as large as the eye: the game puts a ball of radius 1 into it. The lids are part of the figure and turn
  around the middle of the eye.
* The file is written here and not by Blender, because of `_comb`, and because it is half as large.

The front looks towards -Y, up is +Z, the right hand is at -X. Everybody stands on z = 0.

    blender.exe --background --factory-startup --python tools/blender/folk_woods.py
    ... --python tools/blender/folk_woods.py -- jezek snek      builds only these; the others are as in the last run
"""

import json
import os
import pickle
import shutil
import struct
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import Euler, Matrix, Vector, lib, math, np  # noqa: E402

# The materials of the bodies are in src/view/round/foes-looks.ts; `fur` and `lens` are not among them. On `lens` the fourth
# channel says how much of the glass is seen.
for _name in "fur lens felt tweed plaid shirt check knit sack wax leather rubber nose hair paint net feather glass tooth claw mouth".split():
    if _name not in cave.MATS:
        cave.MATS.append(_name)

# Their threads follow the texture coordinates: units, or for a feather from side to side (-1 to 1) and from the root to the tip.
WOVEN = ("tweed", "plaid", "shirt", "check", "knit", "sack", "net", "hair", "wood", "feather")

CACHE = os.path.join(lib.ROOT, ".captures", "folk", "cache")

# What all of them share.
CREAM, WAX = "#fff4d8", ("#7a0f1a", "#c8283a", "#ff7a6a")
LEATHER = ("#4a2617", "#8a4d2a", "#c07f48")
BRASS = ("#7a4a20", "#c0822f", "#eab552", "#ffe2a0")
DEEP = "#2a0a14"


# ------------------------------------------------------------------------------------- shapes


def pair(shape):
    """The same shape on both sides; it is described on the left side of the figure (+X)."""
    far = max(abs(shape.lo[0]), abs(shape.hi[0]))
    return Shape((-far, *shape.lo[1:]), (far, *shape.hi[1:]), lambda p: shape.fn((np.abs(p[0]), p[1], p[2])))


def grown(shape, by):
    return Shape(shape.lo - by, shape.hi + by, lambda p: shape.fn(p) - by)


def within(shape, *others, k=0.02):
    """What the shapes have in common, with a soft edge."""

    def common(p):
        d = shape.fn(p)
        for other in others:
            d = smax(d, other(p) if callable(other) else other.fn(p), k)
        return d

    return Shape(shape.lo, shape.hi, common)


def turned(shape, at, rotation):
    """The shape turned around a point (degrees)."""
    m = np.array(Euler([math.radians(a) for a in rotation]).to_matrix())
    at = np.asarray(at, float)
    corners = np.array([(x, y, z) for x in (shape.lo[0], shape.hi[0]) for y in (shape.lo[1], shape.hi[1]) for z in (shape.lo[2], shape.hi[2])])
    box = (corners - at) @ m.T + at

    def fn(p):
        x, y, z = (a - b for a, b in zip(p, at))
        return shape.fn([m[0][i] * x + m[1][i] * y + m[2][i] * z + at[i] for i in range(3)])

    return Shape(box.min(0), box.max(0), fn)


def limb(points, radii, count=12):
    """A smooth limb through some points."""
    return path(curve(points, count).tolist(), curve(radii, count).tolist())


def melted(shapes, k):
    """Several shapes as one."""

    def fn(p):
        d = shapes[0].fn(p)
        for s in shapes[1:]:
            d = smin(d, s.fn(p), k)
        return d

    return Shape(np.min([s.lo for s in shapes], 0), np.max([s.hi for s in shapes], 0), fn)


def clay_of(shapes, cell, k=0.08, room=0.1):
    """Clay with a list of shapes melted into it: a shape, or (shape, k)."""
    pairs = [s if isinstance(s, tuple) else (s, k) for s in shapes]
    lo, hi = np.min([s.lo for s, _ in pairs], 0) - room, np.max([s.hi for s, _ in pairs], 0) + room
    clay = Clay(lo, hi, cell)
    for s, soft in pairs:
        clay.add(s, soft)
    return clay


def shape_of(clay):
    """The clay itself as a shape, for clothes and paint."""
    d, lo, cell = clay.d.copy(), clay.lo.astype(float), clay.cell
    top = np.array(d.shape) - 1.001

    def fn(p):
        x, y, z = np.broadcast_arrays(*p)
        q = [np.clip((a - o) / cell, 0, t) for a, o, t in zip((x, y, z), lo, top)]
        away = np.sqrt(sum((a - (o + b * cell)) ** 2 for a, o, b in zip((x, y, z), lo, q)))
        i = [a.astype(np.int64) for a in q]
        f = [a - b for a, b in zip(q, i)]
        out = 0.0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[0] if dx else 1 - f[0]) * (f[1] if dy else 1 - f[1]) * (f[2] if dz else 1 - f[2])
                    out = out + w * d[i[0] + dx, i[1] + dy, i[2] + dz]
        return out + away

    return Shape(lo, lo + top * cell, fn)


def slope(shape, points, h=0.01):
    """Which way is out of a shape at some points."""
    p = np.asarray(points, float)
    g = np.stack([shape.at(p + h * np.eye(3)[k]) - shape.at(p - h * np.eye(3)[k]) for k in range(3)], -1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def onto(shape, points, lift=0.0):
    """The nearest places on the surface of a shape, or `lift` above it."""
    p = np.array(points, float)
    for _ in range(6):
        p = p - slope(shape, p) * (shape.at(p) - lift)[:, None]
    return p


def meet(shape, start, goal, lift=0.0):
    """Where one meets a shape, or comes as near as `lift`, on the way from one place to another. Safer than `onto` from far
    away: the clay does not know exactly how far it is."""
    way = np.linspace(start, goal, 400)
    return way[int(np.argmax(shape.at(way) < lift))]


def turned_shape(profile, *more, **settings):
    """As in cave.py, but the profile may also be written from the top down."""
    return cave.turned_shape(profile, *more, **settings).outward()


def bare_under(hair, *covers):
    """No hair where clothes lie on it. `covers`: (p) -> 1 where something covers the skin."""

    def fn(p, n):
        long = hair(p, n) if callable(hair) else np.full(len(p), float(hair))
        for cover in covers:
            long = long * (1 - cover(p))
        return long

    return fn


# ------------------------------------------------------------------------------------- figures


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def near(p, at, inner, outer, stretch=(1, 1, 1)):
    """1 near a point, 0 far from it."""
    return step(outer, inner, np.linalg.norm((p - np.asarray(at, float)) / np.asarray(stretch, float), axis=-1))


def chain(*links, soft=0.1):
    """Shares a soft part between bones that follow each other: (bone, place), ..."""
    names, at = [n for n, _ in links], np.array([p for _, p in links], float)
    ways = unit(np.diff(at, axis=0)) if len(at) > 1 else np.zeros((0, 3))

    def share(p, _n):
        past = [np.ones(len(p))]
        for i in range(1, len(at)):
            way = unit(ways[i - 1] + (ways[i] if i < len(ways) else ways[i - 1]))
            past.append(past[-1] * step(-soft, soft, (p - at[i]) @ way))
        past.append(np.zeros(len(p)))
        return names, np.stack([a - b for a, b in zip(past, past[1:])], -1)

    return share


class Figure:
    """Somebody: bones, parts that hang on them, and what the game has to know about the looks."""

    def __init__(self, name, hair=0.12, density=52, **look):
        self.name = name
        self.look = {"hair": hair, "density": density, **look}
        self.bones, self.parts = {}, []

    def bone(self, name, at, parent=None, scale=(1, 1, 1), turn=(0, 0, 0)):
        """`at` is a place in the figure, `turn` in degrees."""
        self.bones[name] = dict(at=np.asarray(at, float), parent=parent, scale=np.asarray(scale, float), turn=turn)
        return self.bones[name]["at"]

    def add(self, part, bone, hair=0.0, comb=None, shade=True):
        """Hangs a part on a bone, or shares it: bone(p, n) -> names and weights. `hair` and `comb` may be functions, too."""
        p, n = part.p.reshape(-1, 3), part.n.reshape(-1, 3)
        names, weights = bone(p, n) if callable(bone) else ([bone], np.ones((len(p), 1)))
        long = np.broadcast_to(np.asarray(hair(p, n) if callable(hair) else hair, float), (len(p),))
        lies = np.broadcast_to(np.asarray(comb(p, n) if callable(comb) else (0, 0.45, -0.8) if comb is None else comb, float), p.shape)
        self.parts.append(dict(part=part, names=names, weights=weights, hair=np.clip(long, 0, 1), comb=np.clip(lies, -1, 1), shade=shade))
        return part

    def tuck(self, solid, deep, back):
        """Takes away what the body has inside of the head: one would see it through the open mouth. In front of `back` nothing
        may stay, because the jaw goes down and the neck does not."""
        for d in self.parts:
            if "chest" not in d["names"] or "head" in d["names"]:
                continue
            part = d["part"]
            p = part.p.reshape(-1, 3)
            keep = ~(solid.at(p) < np.where(p[:, 1] < back, -0.012, -deep)).reshape(-1, 3).all(1)
            corners = np.repeat(keep, 3)
            d["part"] = Part(part.v, part.f[keep], part.m[keep], part.n[keep], part.c[keep], part.uv[keep])
            for name in ("weights", "hair", "comb"):
                d[name] = d[name][corners]

    def both(self, part, bone, hair=0.0, comb=None, shade=True):
        """The part and its mirror image. `bone` is written with {} for the side."""
        for side, s in (("l", 1), ("r", -1)):
            here = part if s > 0 else part.moved(scale=(-1, 1, 1))
            self.add(here, _sided(bone, side), _mirrored(hair, s), None if comb is None else _mirrored(comb, s), shade)

    def pairs(self, name, at, parent=None):
        """A bone on both sides; `at` is on the left (+X)."""
        x, y, z = at
        for side, s in (("l", 1), ("r", -1)):
            self.bone(f"{name}_{side}", (s * x, y, z), parent and parent.format(side))
        return np.array(at, float)

    # ------------------------------------------------------------------------------- output

    def frame(self, name):
        """Where a bone is: a matrix from its own space to that of the figure."""
        b = self.bones[name]
        m = np.eye(4)
        m[:3, :3] = np.array(Euler([math.radians(a) for a in b["turn"]]).to_matrix()) * b["scale"]
        m[:3, 3] = b["at"]
        return m

    def occluded(self, strength=0.75, distance=0.55, samples=26):
        """Shade in all folds and under everything that stands out."""
        shaded = [d for d in self.parts if d["shade"]]
        whole = merge([d["part"] for d in shaded])
        occlude(whole, strength, distance, samples, ground=0.0, skip=("glow", "eye", "lens"))
        at = 0
        for d in shaded:
            d["part"].c = whole.c[at : at + d["part"].tris]
            at += d["part"].tris

    def pack(self):
        """What the file needs: the bones, and for every material its corners."""
        self.occluded()
        for name, k in (("fur", 0.8), ("hair", 0.78), ("leather", 0.72), ("wood", 0.8), ("skin", 0.88), ("felt", 0.76), ("cloth", 0.84), ("tweed", 0.8), ("knit", 0.86)):
            for d in self.parts:
                mine = d["part"].m == cave.MATS.index(name)
                c = d["part"].c[mine]
                grey = (c @ np.array((0.3, 0.6, 0.1)))[..., None]
                d["part"].c[mine] = grey + (c - grey) * k
        # The sun is strong and everything bright gets a halo: no fur or cloth is as white as paper.
        for d in self.parts:
            c = d["part"].c
            bright = ~np.isin(d["part"].m, [cave.MATS.index(n) for n in ("tooth", "glow", "lens", "gold", "metal")])
            d["part"].c = c * (1 - 0.26 * bright[:, None] * step(0.38, 0.85, c @ np.array((0.3, 0.6, 0.1))))[..., None]
        order = list(self.bones)
        missing = {b for d in self.parts for b in d["names"]} - set(order)
        if missing:
            raise ValueError(f"{self.name} has no bones {sorted(missing)}")
        rows = {}
        for d in self.parts:
            part = d["part"]
            k = part.tris * 3
            joints, weights = _strongest([order.index(b) for b in d["names"]], d["weights"])
            corner = np.concatenate([part.p.reshape(-1, 3), unit(part.n.reshape(-1, 3)), part.c.reshape(-1, 3), d["hair"][:, None], d["comb"], joints, weights, part.uv.reshape(-1, 2)], 1)
            for m in np.unique(part.m):
                rows.setdefault(cave.MATS[m], []).append(corner[np.repeat(part.m == m, 3)].reshape(-1, 3, corner.shape[1]))
            assert len(corner) == k
        count = sum(len(r) for v in rows.values() for r in v)
        return dict(name=self.name, look=self.look, tris=count, order=order, bones=self.bones, frames={b: self.frame(b) for b in order}, meshes={m: np.concatenate(v) for m, v in rows.items()})


def thing(name, part):
    """Something without bones, packed like a figure."""
    f = Figure(name)
    f.bone("still", (0, 0, 0))
    f.add(part, "still")
    pack = f.pack()
    return {**pack, "look": {}, "order": []}


def _sided(bone, side):
    if isinstance(bone, str):
        return bone.format(side)

    def share(p, n):
        s = np.array((1 if side == "l" else -1, 1, 1))
        names, weights = bone(p * s, n * s)
        return [b.format(side) for b in names], weights

    return share


def _mirrored(value, s):
    """`hair` and `comb` for the other side."""
    if s > 0 or isinstance(value, (bool, int, float)):
        return value
    flip = np.array((-1, 1, 1))
    if not callable(value):
        return np.asarray(value, float) * flip

    def fn(p, n):
        out = np.asarray(value(p * flip, n * flip), float)
        return out * flip if out.ndim == 2 or out.shape == (3,) else out

    return fn


def _strongest(ids, weights):
    """The four strongest bones of every corner."""
    n, k = weights.shape
    if k < 4:
        weights = np.concatenate([weights, np.zeros((n, 4 - k))], 1)
        ids = [*ids, *[ids[0]] * (4 - k)]
    pick = np.argsort(-weights, 1)[:, :4]
    w = np.maximum(np.take_along_axis(weights, pick, 1), 0)
    w[w < 0.004] = 0
    joints = np.asarray(ids)[pick]
    joints[w == 0] = 0
    return joints, w / np.maximum(w.sum(1, keepdims=True), 1e-9)


# -------------------------------------------------------------------------------------- faces


def _lid(low, tones, spread=118.0, columns=12):
    """One lid around a ball of radius 1: half a shell with a rolled edge. The edge lies level, the game turns it."""
    rows = [(1.012, 3), (1.06, -3.5), (1.105, 5), (1.095, 26), (1.085, 56), (1.085, 90)]
    a = np.radians(np.linspace(-spread, spread, columns))
    grid, color = [], []
    skin, rim = lin(tones[0]), lin(tones[1])
    for i, (r, up) in enumerate(rows):
        b = math.radians(up)
        grid.append(np.stack([np.sin(a) * math.cos(b), -np.cos(a) * math.cos(b), np.full(columns, math.sin(b))], -1) * r)
        color.append(np.tile(rim if i < 2 else blend(rim, skin, [0.4, 1, 1, 1][i - 2]), (columns, 1)))
    part = lattice(np.array(grid), "skin", False, 180, np.array(color)).outward((0, 0.4, 0.2))
    return part.moved(scale=(1, 1, -1)) if low else part


def _lashes(count, tone="#1d1218"):
    """They stand at the outer end of the upper lid, the last one is the longest."""
    parts = []
    for k in range(count):
        a = math.radians(70 - (count - 1 - k) * 17)
        root = np.array((math.sin(a), -math.cos(a), 0.0)) * 1.08
        away = np.array((math.sin(a + 0.4), -math.cos(a + 0.4), 0.0))
        long = 0.5 - 0.085 * (count - 1 - k)
        line = [root + away * long * f + np.array((0, 0, h * long)) for f, h in ((0, 0), (0.42, 0.02), (0.78, 0.22), (1.0, 0.52))]
        parts.append(sweep(line, (0.05, 0.042, 0.026, 0.004), 4, "claw", caps=(False, False)).paint(tone))
    return parts


def eyes(figure, at, radii, lid, rim="#2b1c1a", turn=(0, 0, 0), lashes=0, mat="fur", parent="head", fine=12):
    """Both eyes with their lids. `at` is the left one; `turn` in degrees turns an oval eye."""
    radii = np.broadcast_to(np.asarray(radii, float), (3,))
    for side, s in (("l", 1), ("r", -1)):
        spot = np.asarray(at, float) * (s, 1, 1)
        lies = (turn[0], turn[1] * s, turn[2] * s)
        figure.bone(f"eye_{side}", spot, parent.format(side), radii, lies)
        figure.bone(f"lid_{side}", spot, f"eye_{side}", radii, lies)
        figure.bone(f"low_{side}", spot, f"eye_{side}", radii, lies)
        m = Matrix(figure.frame(f"eye_{side}").tolist())
        for name, low in (("lid", False), ("low", True)):
            parts = [_lid(low, (lid, rim), columns=fine).mat(mat), *([] if low else _lashes(lashes))]
            figure.add(merge(parts).moved(scale=(s, 1, 1)).moved(matrix=m), f"{name}_{side}", shade=False)


def sockets(clay, at, radii, turn=(0, 0, 0), brim=0.2, k=0.05):
    """Room for the eyes, with a soft brim around them."""
    radii = np.broadcast_to(np.asarray(radii, float), (3,))
    ball_ = lambda f: pair(ball(at, radii * f, [math.radians(a) for a in turn]))  # noqa: E731
    if brim:
        clay.add(ball_(1 + brim), k)
    clay.cut(ball_(1.13), 0.02)
    return ball_(1.0)


class Mouth:
    """A mouth that can open: a slit along a smile, room behind it, and a jaw that takes along what is below."""

    def __init__(self, at, wide, curl=0.05, dip=0.0, deep=0.25, tall=0.1, gap=0.009, lean=0.0):
        """`curl`: how much higher the corners are. `dip`: two arcs below the nose, as cats have them. `lean`: rise to the back."""
        self.at, self.wide, self.curl, self.dip = np.asarray(at, float), wide, curl, dip
        self.deep, self.tall, self.gap, self.lean = deep, tall, gap, lean

    def line(self, x, y):
        """How high the lips meet."""
        u = np.abs(x - self.at[0]) / self.wide
        return self.at[2] + self.curl * u**2.2 - self.dip * np.sin(np.pi * np.minimum(u / 0.8, 1)) + self.lean * (y - self.at[1])

    def cut(self, clay):
        (cx, cy, cz), w = self.at, self.wide
        self.open = max(self.gap, 1.2 * clay.cell)

        def slit(p):
            x, y, z = p
            u = np.minimum(np.abs(x - cx) / w, 1)
            flat = np.abs(z - self.line(x, y)) - self.open * (1 - 0.3 * u**2)
            return np.maximum(np.maximum(flat, np.abs(x - cx) - w), y - cy - self.deep)

        lo, hi = (cx - w, cy - 0.4, cz - self.dip - 0.1), (cx + w, cy + self.deep, cz + self.curl + 0.1 + abs(self.lean) * self.deep)
        clay.cut(ball((cx, cy + self.deep * 0.62, cz - self.tall * 0.3 + self.lean * self.deep * 0.6), (w * 0.8, self.deep * 0.52, self.tall)), 0.02)
        clay.cut(Shape(lo, hi, slit), 0.008)
        return self

    def close(self, v):
        """Brings the lips together. The slit had to be wider than a cell of the clay, or skin would hang between them."""
        u, d, g = np.abs(v[:, 0] - self.at[0]) / self.wide, v[:, 2] - self.line(v[:, 0], v[:, 1]), self.open
        close = step(6 * g, g, np.abs(d)) * step(1.25, 0.97, u) * step(1.1 * self.deep, 0.8 * self.deep, v[:, 1] - self.at[1])
        out = v.copy()
        out[:, 2] -= np.sign(d) * close * 0.9 * g * (1 - 0.3 * np.minimum(u, 1) ** 2)
        return out

    def weight(self, p, n, hinge, reach, soft=0.16):
        """How much the jaw takes a place along: everything below the lips, less and less towards the hinge. The corners of the
        mouth stay closed, so that the lower lip hangs in an arc."""
        u = np.abs(p[:, 0] - self.at[0]) / self.wide
        loose = 0.001 + soft * step(0.9, 1.3, u)
        below = step(-loose, loose, self.line(p[:, 0], p[:, 1]) - p[:, 2])
        arc = np.maximum(1 - np.minimum(u, 1) ** 2.4, 0) ** 0.75
        front = step(hinge[1], hinge[1] + 0.75 * (self.at[1] - hinge[1]), p[:, 1])
        return below * arc * front * step(reach, 0.45 * reach, np.linalg.norm(p - self.at, axis=1))

    def tongue(self, solid, tones=("#c9485e", "#ff93a0")):
        """It never looks out of the closed mouth."""
        (cx, cy, cz), w = self.at, self.wide
        whole = pair(ball((cx + w * 0.16, cy + self.deep * 0.42, cz - self.tall * 0.72), (w * 0.34, self.deep * 0.4, self.tall * 0.34)))
        clay = clay_of([(within(whole, grown(solid, -0.045 * w), k=0.03 * w), 0.002)], w * 0.05)
        body = clay.body(1)
        return body.paint(lambda p, n: blend(lin(tones[0]), lin(tones[1]), 0.5 + 0.5 * n[:, 2])).reduce(80, "skin")


def _jawed(p, w, hinge, angle, back=False):
    """Places with the jaw turned down by an angle, or back again."""
    a, b = 1 - w + w * math.cos(angle), w * math.sin(angle)
    y, z = p[:, 1] - hinge[1], p[:, 2] - hinge[2]
    if back:
        k = a * a + b * b
        y, z = (a * y + b * z) / k, (a * z - b * y) / k
    else:
        y, z = a * y - b * z, b * y + a * z
    return np.stack([p[:, 0], y + hinge[1], z + hinge[2]], -1)


def reduced(body, count, mat, focus=None, jaw=None, hinge=None, symmetric=True):
    """Like Body.reduce, but with an open mouth, so that the lips stay apart. Returns the part and how much of every corner
    belongs to the jaw."""
    angle = 0.0 if jaw is None else 0.55
    w0 = np.zeros(len(body.v)) if jaw is None else jaw
    hinge = (0, 0, 0) if hinge is None else hinge
    wide = Body(_jawed(body.v, w0, hinge, angle), body.f, body.c)
    low_v, low_f = cave._decimate(wide, count, focus, 0.3, symmetric)
    e = np.unique(np.sort(np.concatenate([low_f[:, [0, 1]], low_f[:, [1, 2]], low_f[:, [2, 0]]]), 1), axis=0)
    weight = len(wide.v) / len(low_v)
    for _ in range(2):
        idx, w = cave._nearest(low_v, low_f, wide.v)
        low_v = cave._solve(idx, w, wide.v, e, weight * 0.01, weight * 0.05, low_v)
    idx, w = cave._nearest(low_v, low_f, wide.v)
    fit = lambda values, start, anchor: cave._solve(idx, w, values, e, weight * 0.01, weight * anchor, start)  # noqa: E731
    c = fit(body.c, np.full_like(low_v, 0.5), 0.002)
    share = np.clip(fit(np.stack([w0] * 2, -1), np.full((len(low_v), 2), 0.0), 0.002)[:, 0], 0, 1)
    share = np.where(share < 0.04, 0, np.where(share > 0.96, 1, share))
    shut = _jawed(low_v, share, hinge, angle, back=True)
    part = Part(shut, low_f, mat).smooth()
    start = np.zeros_like(low_v)
    start[low_f.ravel()] = part.n.reshape(-1, 3)
    n = unit(fit(body.normals(), start, 0.08))
    part.n, part.c = n[low_f], np.clip(c, 0, 1)[low_f]
    return part, share[low_f].ravel()


def mouth_faces(part, solid, mouth, tone):
    """Whatever lies inside of the solid head and does not look outwards belongs to the mouth: large triangles of the cheeks lie a
    little inside, too. It gets darker towards the throat."""
    p = part.p
    middle = p.mean(1)
    looks = (unit(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])) * slope(solid, middle)).sum(1)
    deep_in = solid.at(middle) / mouth.wide
    inside = (deep_in < -0.03) & ((looks < 0.4) | (deep_in < -0.25))
    part.m[inside] = cave.MATS.index("mouth")
    deep = step(mouth.at[1] + 0.1 * mouth.deep, mouth.at[1] + 0.85 * mouth.deep, part.p[inside][..., 1])
    part.c[inside] = blend(lin(tone), lin(DEEP), 0.7 * deep)
    return part


def borders(body, wide=3):
    """Where two colours meet (0 to 1): there the mesh has to be finer, or the edge gets blurred."""
    shade = body.c @ np.array((0.3, 0.6, 0.1))
    edge = np.zeros(len(shade))
    spread = lambda v: np.maximum.at(edge, body.f.ravel(), np.repeat(v, body.f.shape[1]))  # noqa: E731
    spread(np.ptp(shade[body.f], axis=1))
    for _ in range(wide):
        spread(edge[body.f].max(1))
    return step(0.03, 0.1, edge)


def teeth(f, solid, mouth, places, size, bone="head"):
    """Teeth that hang from the upper lip, inside: one sees them when the mouth is open. `places`: how far from the middle."""
    w, h = size
    for x in places:
        z = float(mouth.line(np.array([x]), np.array([mouth.at[1]]))[0])
        spot = front_of(solid, x, z) + (0, 0.35 * w, 0.25 * h)
        f.add(box((w, 0.5 * w, 1.5 * h), "tooth", 0.2 * w, spot - (0, 0, 0.5 * h)).paint("#f4ead2"), bone, shade=False)


def head(f, shapes, eye, radii, mouth, hinge, paint, hair, flow, *, turn=(0, 0, 0), lid="#6b4a3a", rim="#2b1c1a", lashes=0, brim=0.2, tris=2100, cell=0.012,
         reach=0.42, lips=0.013, mat="fur", inside="#8c2233", focus=None, bone="head", lip="#33201d", fine=12):  # fmt: skip
    """A head with eyes and a mouth. `paint(p, n, see)` and `hair(p, n, see)`: `see` is the distance to the middle of the nearer
    eye; it may have none. Returns the head without the mouth, as a shape for hats and scarves."""
    clay = clay_of(shapes, cell)
    big = 0.05
    see = lambda p: np.full(len(p), 9.0)  # noqa: E731
    if eye is not None:
        eye = np.asarray(eye, float)
        sockets(clay, eye, radii, turn, brim, 0.35 * float(np.mean(radii)))
        eyes(f, eye, radii, lid, rim, turn, lashes, mat, bone, fine)
        big = float(np.max(radii))
        see = lambda p: np.minimum(np.linalg.norm(p - eye, axis=1), np.linalg.norm(p - eye * (-1, 1, 1), axis=1))  # noqa: E731
    solid = shape_of(clay)
    mouth.cut(clay)

    def off(p):
        """How far from the lips."""
        return np.abs(p[:, 2] - mouth.line(p[:, 0], p[:, 1])) + step(0.98 * mouth.wide, 1.25 * mouth.wide, np.abs(p[:, 0])) + step(0.45 * mouth.deep, 0.7 * mouth.deep, p[:, 1] - mouth.at[1])

    body = clay.body(1)
    w = mouth.weight(body.v, body.normals(), np.asarray(hinge, float), reach)
    body.v = mouth.close(body.v)
    wet = lambda p: step(-0.01 * mouth.wide, -0.05 * mouth.wide, solid.at(p))  # noqa: E731
    body.paint(lambda p, n: blend(blend(paint(p, n, see(p)), lin(lip), 0.9 * step(lips * 1.5, lips * 0.5, off(p))), lin(inside), wet(p)))
    need = 0.35 * step(big * 1.7, big * 1.1, see(body.v)) + 0.6 * step(0.05, 0.02, off(body.v)) + 0.45 * near(body.v, mouth.at, 0.6 * mouth.wide, 1.8 * mouth.wide) + 0.35 * borders(body)
    part, jaw = reduced(body, tris, mat, np.clip(need if focus is None else need + focus(body.v), 0, 0.9), w, hinge)
    mouth_faces(part, solid, mouth, inside)
    long = lambda p, n: hair(p, n, see(p)) * step(big * 1.1, big * 1.75, see(p)) * step(lips * 0.4, lips * 2.6, off(p)) * step(-0.012, -0.002, solid.at(p)) if mat == "fur" else 0.0  # noqa: E731
    f.add(part, lambda p, n: ([bone, "jaw"], np.stack([1 - jaw, jaw], -1)), long, flow)
    f.add(mouth.tongue(solid), "jaw", shade=False)
    f.tuck(solid, 0.25 * mouth.wide, mouth.at[1] + mouth.deep)
    return solid


def beak(f, at, long, wide, tall, tones, *, hook=0.12, drop=0.1, gape=0.02, low=0.82, tris=(260, 220), inside=("#7a1a2a", "#e0566a"), tongue=True, bone="head", cell=None):
    """A beak that opens. `at`: the middle of its root; `hook`: how far the tip bends down, `drop`: how much lower the tip is, both in
    lengths; `low`: length of the lower half. The upper half hangs on the head, the lower one on the bone `jaw`."""
    at = np.asarray(at, float)
    t = np.linspace(0, 1, 9)
    ridge = lambda s, k: np.stack([np.zeros(9), -long * s * t, -long * (drop * t + k * t**3.2)], -1) + at  # noqa: E731
    r = np.sqrt(wide * tall) / 2
    squeeze = np.array((wide / 2 / r, 1.0, tall / 2 / r))
    fill = (1 - t**1.7) ** 0.8 * r + 0.045 * r

    def shell(line, thin):
        """A limb with an oval section."""
        round_ = path(((line - at) / squeeze).tolist(), np.maximum(fill - thin, 0.012 * r).tolist())
        grow = float(squeeze.min())
        fn = lambda p: round_.fn([(p[i] - at[i]) / squeeze[i] for i in range(3)]) * grow  # noqa: E731
        return Shape(round_.lo * squeeze + at - 0.01, round_.hi * squeeze + at + 0.01, fn)

    cell = cell or r * 0.1
    edge = lambda p: at[2] + (p[1] - at[1]) * drop + gape * step(at[1] - 0.45 * long, at[1] + 0.05 * long, p[1])  # noqa: E731
    dark, light = lin(tones[0]), lin(tones[1])
    parts = []
    for upper, line, count in ((True, ridge(1.0, hook), tris[0]), (False, ridge(low, 0.25 * hook), tris[1])):
        outer, inner = shell(line, 0.0), shell(line, 0.2 * r)
        s = 1 if upper else -1
        clay = Clay(outer.lo - 0.02, outer.hi + 0.02, cell)
        clay.add(within(outer, lambda p, s=s: s * (edge(p) - p[2]) + 0.004, k=0.12 * r), 0.004)
        clay.cut(inner, 0.05 * r)
        body = clay.body(1)
        wet = lambda p, outer=outer: step(-0.06 * r, -0.14 * r, outer.at(p))  # noqa: E731
        red, pink = lin(inside[0]), lin(inside[1])
        body.paint(lambda p, n, wet=wet: blend(blend(dark, light, 0.35 + 0.4 * n[:, 2] + 0.5 * step(at[1], at[1] - long, p[:, 1])), blend(pink, red, step(at[1] - 0.5 * long, at[1], p[:, 1])), wet(p)))
        part = body.reduce(count, "claw")
        middle = part.p.reshape(-1, 3)
        part.m[(wet(middle).reshape(-1, 3).min(1) > 0.5)] = cave.MATS.index("mouth")
        f.add(part, bone if upper else "jaw", shade=False)
        parts.append(part)
    if tongue:
        tip = clay_of([(limb([at + (0, 0.1 * long, -0.12 * r), at + (0, -0.3 * long, -0.3 * r - drop * 0.3 * long), at + (0, -0.62 * low * long, -0.12 * r - drop * 0.6 * long)], [0.3 * r, 0.32 * r, 0.12 * r]), 0.01)], r * 0.1).body(1)
        f.add(tip.paint(plain("#ff8a98")).reduce(70, "skin"), "jaw", shade=False)
    return parts


def bird_head(f, shapes, eye, radii, paint, hair, flow, *, turn=(0, 0, 0), lid="#c98a6a", rim="#2b1c1a", lashes=0, brim=0.12, tris=1100, cell=0.012, mat="fur", focus=None, bone="head", share=None):
    """A head without lips; the beak comes extra. `paint(p, n, see)` and `hair(p, n, see)` as in `head`."""
    clay = clay_of(shapes, cell)
    eye = np.asarray(eye, float)
    sockets(clay, eye, radii, turn, brim, 0.35 * float(np.mean(radii)))
    solid = shape_of(clay)
    eyes(f, eye, radii, lid, rim, turn, lashes, mat, bone)
    big = float(np.max(radii))
    see = lambda p: np.minimum(np.linalg.norm(p - eye, axis=1), np.linalg.norm(p - eye * (-1, 1, 1), axis=1))  # noqa: E731
    body = clay.body(1).paint(lambda p, n: paint(p, n, see(p)))
    need = 0.5 * step(big * 1.8, big * 1.1, see(body.v)) + 0.5 * borders(body) + (0 if focus is None else focus(body.v))
    part = body.reduce(tris, mat, np.clip(need, 0, 0.9))
    f.add(part, share or bone, lambda p, n: hair(p, n, see(p)) * step(big * 1.08, big * 1.6, see(p)) * step(-0.012, -0.002, solid.at(p)), flow)
    return solid


def bird_legs(f, knee, foot, size, tones, *, thick=0.2, shin=None, toes=((-0.45, 1.0), (0.0, 1.15), (0.5, 1.0)), back=0.7, claw=0.5, sides=6):
    """Thin legs with scales and long toes. `knee`: where the leg comes out of the feathers, `foot`: on the ground."""
    knee, foot = np.asarray(knee, float), np.asarray(foot, float)
    dark, light = lin(tones[0]), lin(tones[1])
    ankle = foot + (0, 0.05 * size, 0.24 * size)
    line = [knee, *([] if shin is None else [np.asarray(shin, float)]), ankle]
    leg = curve(line, 9)
    r = thick * size * (1 + 0.1 * np.array([(-1) ** i for i in range(9)]))
    parts = [sweep(leg, r, sides, "claw", caps=(False, False))]
    tips = []
    for a, long in toes:
        way = np.array((math.sin(a), -math.cos(a), 0.0))
        pts = [ankle, foot + way * 0.4 * size * long + (0, 0, 0.27 * size), foot + way * size * long + (0, 0, 0.13 * size)]
        parts.append(sweep(curve(pts, 6), np.array((1.0, 1.05, 0.9, 0.98, 0.8, 0.7)) * thick * size * 0.95, sides, "claw", caps=(False, True)))
        tips.append((np.asarray(pts[-1]), unit(way + (0, 0, -0.15))))
    if back:
        way = np.array((0.1, 1.0, 0.0))
        parts.append(sweep([ankle, foot + way * 0.35 * size * back + (0, 0, 0.2 * size), foot + way * 0.75 * size * back + (0, 0, 0.1 * size)], np.array((1.0, 0.9, 0.65)) * thick * size, sides, "claw", caps=(False, True)))
        tips.append((foot + way * 0.75 * size * back + (0, 0, 0.1 * size), unit(way + (0, 0, -0.15))))
    skin = merge(parts).paint(lambda p, n: blend(dark, light, 0.4 + 0.4 * n[:, 2] + 0.25 * np.sin(p[:, 2] * 60 / size * 0.2)))
    f.both(skin, "foot_{}")
    f.both(claws(tips, claw * size * 0.45, thick * size * 0.6), "foot_{}")


def nose(at, size, tones, stretch=(1, 1, 1), tris=220, holes=True, tilt=0.0):
    """A wet nose with two nostrils. `size` is half its width."""
    s = size
    clay = clay_of([
        (pair(ball((0.42 * s, 0, 0.12 * s), (0.62 * s, 0.6 * s, 0.52 * s))), 0.3 * s), (ball((0, -0.05 * s, 0.1 * s), (0.75 * s, 0.62 * s, 0.5 * s)), 0.3 * s),
        (ball((0, 0.05 * s, -0.38 * s), (0.36 * s, 0.45 * s, 0.42 * s)), 0.3 * s),
    ], s * 0.07)  # fmt: skip
    if holes:
        clay.cut(pair(ball((0.48 * s, -0.5 * s, -0.06 * s), (0.2 * s, 0.3 * s, 0.13 * s), (0, 0.5, 0))), 0.08 * s)
        clay.cut(cone((0, -0.72 * s, 0.0), (0, -0.6 * s, -0.8 * s), 0.045 * s, 0.05 * s), 0.08 * s)
    body = clay.body(1)
    dark, light = lin(tones[0]), lin(tones[1])
    edge = body.ridges(14)
    body.paint(lambda p, n: blend(dark, light, 0.35 + 0.45 * n[:, 2] + 0.35 * edge))
    return body.reduce(tris, "claw").moved(at, (math.radians(tilt), 0, 0), stretch)


def round_ear(size, back, inside, tris=140):
    """A small round ear; it looks towards -Y and stands on its origin."""
    s = size
    clay = clay_of([(ball((0, 0, 0.55 * s), (s, 0.42 * s, s)), 0.02), (cone((0, 0, 0), (0, 0, 0.5 * s), 0.6 * s, 0.5 * s), 0.1)], s * 0.09)
    clay.cut(ball((0, -0.5 * s, 0.62 * s), (0.66 * s, 0.5 * s, 0.68 * s)), 0.1 * s)
    hollow = ball((0, -0.5 * s, 0.62 * s), (0.7 * s, 0.56 * s, 0.72 * s))
    return clay.body(1).paint(lambda p, n: blend(back, inside, step(0.05 * s, -0.05 * s, hollow.at(p)))).reduce(tris, "fur")


# ------------------------------------------------------------------------------------ clothes


def strap(shape, points, wide, thick, tones, lift=0.0, count=None, mat="skin", closed=False, edge=None):
    """A band of leather or cloth that lies on a shape along some points."""
    line = np.asarray(points, float)
    line = onto(shape, curve(line, count or len(line) * 4), lift)
    if closed:
        line[-1] = line[0]
    out = slope(shape, line, 0.03)
    way = unit(np.gradient(line, axis=0))
    if closed:
        way[0] = way[-1] = unit(line[1] - line[-2])
        out[-1] = out[0]
    side = unit(np.cross(way, out))
    w, t = wide / 2, thick
    ring = [(-w, 0), (-w, 0.7 * t), (-0.8 * w, t), (0.8 * w, t), (w, 0.7 * t), (w, 0)]
    grid = np.stack([line + side * x + out * y for x, y in ring], 1)
    dark, mid, light = (lin(c) for c in tones)
    trim = lin(edge) if edge else light
    color = np.stack([dark, blend(mid, trim, 0.4), trim if edge else mid, trim if edge else mid, blend(mid, trim, 0.4), dark])
    part = lattice(grid, mat, False, 40, np.tile(color[None], (len(line), 1, 1)))
    outward = (part.n.mean(1) * slope(shape, part.p.mean(1), 0.03)).sum()
    return part if outward > 0 else part.flipped()


def wrap(shape, rows, count=26, mat="cloth", *, centre=(0.0, 0.0), start=0.0, turn=TAU, angle=180.0, far=1.6):
    """Cloth around a shape, row by row from below: (height, distance from the shape, colour), ... The height may be a function of
    (x, y). Two rows at the same height with two colours give a sharp stripe. With less than a full `turn` it stays open."""
    whole = turn > TAU - 1e-6
    grid, color = [], []
    for height, lift, tone in rows:
        high = height if callable(height) else (lambda x, y, h=height: np.full(np.shape(x), h))
        line = girdle(shape, high, count + whole, lift, centre, start, turn, far)
        grid.append(line[:-1] if whole else line)
        color.append(np.tile(lin(tone), (count, 1)))
    part = lattice(np.array(grid), mat, whole, angle, np.array(color))
    return part.outward((*centre, float(np.mean([g[:, 2].mean() for g in grid]))))


def bell(rows, count=30, mat="cloth", *, folds=0, start=0.0, turn=TAU, angle=180.0, phase=0.0):
    """A skirt, a coat, a brim: ovals from below, (z, half width, half depth, y, depth of the folds, colour), ..."""
    whole = turn > TAU - 1e-6
    a = np.linspace(start, start + turn, count + whole)[: count]
    grid, color = [], []
    for z, rx, ry, y, deep, tone in rows:
        k = 1 + deep * np.cos(folds * a + phase)
        grid.append(np.stack([np.sin(a) * rx * k, y - np.cos(a) * ry * k, (z(a) if callable(z) else np.full(count, float(z)))], -1))
        color.append(np.tile(lin(tone), (count, 1)))
    return lattice(np.array(grid), mat, whole, angle, np.array(color)).outward()


def upright(part, at, turn):
    """A thing that stands upright when the hand that holds it at its origin is turned by `turn` (as in folk-moves.ts, `steady`)."""
    a, b, c = turn
    m = Matrix.Rotation(b, 4, "Z") @ Matrix.Rotation(a, 4, "X") @ Matrix.Rotation(-c, 4, "Y")
    return part.moved(matrix=Matrix.Translation(Vector(np.asarray(at, float).tolist())) @ m.inverted())


def whiskers(f, roots, long, thick, tone="#efe9e2", bone="head", droop=0.12):
    """Whiskers on both sides: (root, way), ..."""
    parts = []
    for root, way in roots:
        d = unit(way)
        root = np.asarray(root, float)
        parts.append(sweep([root, root + d * long * 0.5 + (0, 0, 0.03 * long), root + d * long - (0, 0, droop * long)], (thick, thick * 0.7, 0), 3, "claw", caps=(False, False)).paint(tone))
    f.both(merge(parts), bone, shade=False)


def paper_roll(r, long, tone="#efe6cf"):
    """A rolled sheet along Z, its middle at the origin."""
    h = long / 2
    profile = [(r * 0.35, h * 0.97), (r * 0.7, h * 0.97), (r * 0.72, h), (r, h), (r, -h), (0.0, -h)]
    return turned_shape(profile, 10, "cloth", ("#8a7a5c", "#c9b88e", tone, tone, tone, "#c9b88e"), 50)


def facing(direction, at=(0, 0, 0)):
    """The matrix that turns a thing that looks along +Z towards a direction."""
    return Matrix.Translation(Vector(at)) @ Vector((0, 0, 1)).rotation_difference(Vector(direction)).to_matrix().to_4x4()


def button(shape, x, z, size, tones=BRASS, side=-1, sides=8, mat="gold", y=2.0):
    """A button on the front of a shape at (x, z)."""
    at = front_of(shape, x, z, y * side)
    out = slope(shape, [at], 0.02)[0]
    disc = turned_shape([(size, -0.3 * size), (0.92 * size, 0.38 * size), (0.62 * size, 0.28 * size), (0.0, 0.3 * size)], sides, mat, (tones[0], tones[3], tones[1], tones[2]), 60)
    return disc.moved(matrix=facing(out, at))


def front_of(shape, x, z, start=-4.0):
    """Where one meets a shape at (x, z), coming from the front or, with a positive `start`, from the back."""
    return meet(shape, (x, start, z), (x, 0.0, z))


def plain(tone):
    """Paint of one colour."""
    return lambda p, n: np.tile(lin(tone), (len(p), 1))


def tones_of(low, high, a, b, axis=2, seed=None, rough=0.0):
    """Paint: from one colour to another along an axis, with a few soft patches."""
    dark, light = lin(low), lin(high)

    def color(p, n):
        t = step(a, b, p[:, axis]) + 0.18 * n[:, 2]
        if seed is not None:
            t = t + rough * fnoise(p, 5, 3, seed)
        return blend(dark, light, t)

    return color


def girdle(shape, height, count=40, lift=0.0, centre=(0.0, 0.0), start=0.0, turn=TAU, far=1.6):
    """A line around the outside of a shape at the height `height(x, y)`. The angle 0 is in front, then to +X."""
    a = np.linspace(start, start + turn, count)
    r = np.linspace(far, 0.0, 400)
    x, y = centre[0] + np.sin(a)[:, None] * r, centre[1] - np.cos(a)[:, None] * r
    z = np.broadcast_to(np.asarray(height(x, y), float), x.shape)
    d = shape.fn((x, y, z)) - lift
    k = np.maximum(np.argmax(d < 0, axis=1), 1)
    i = np.arange(count)
    t = d[i, k - 1] / np.maximum(d[i, k - 1] - d[i, k], 1e-9)
    mix_ = lambda v: v[i, k - 1] * (1 - t) + v[i, k] * t  # noqa: E731
    return np.stack([mix_(x), mix_(y), mix_(z)], -1)


def seam(points, radius, tone, mat="cloth", sides=4):
    """A cord, a hem or piping along some points."""
    return sweep(points, radius, sides, mat, caps=(False, False)).paint(tone)


def cull(part, *shapes, deep=0.012):
    """Takes away what nobody will ever see: faces inside of other things."""
    p = part.p.reshape(-1, 3)
    keep = np.ones(part.tris, bool)
    for shape in shapes:
        keep &= ~(shape.at(p) < -deep).reshape(-1, 3).all(1)
    return Part(part.v, part.f[keep], part.m[keep], part.n[keep], part.c[keep], part.uv[keep])


def sleeve(points, radii, tone, mat="cloth", sides=14, count=9, folds=0.0, seed=1, hem=None):
    """A tube of cloth around an arm, with a few folds and a hem at its lower end."""
    line, r = curve(points, count), curve(radii, count)
    rng = np.random.default_rng(seed)
    r = r * (1 + folds * np.array([(-1) ** i for i in range(count)]) * rng.uniform(0.6, 1.2, count))
    dark = lin(tone) * 0.82
    color = np.array([lin(tone) if i % 2 == 0 else dark * 0.4 + lin(tone) * 0.6 for i in range(count)])[:, None]
    parts = [sweep(line, r, sides, mat, color=color, caps=(False, False), turn=rng.uniform(0, 1))]
    if hem is not None:
        way = unit(line[-1] - line[-2])
        rim = np.stack([line[-1] - way * 0.05, line[-1] - way * 0.02, line[-1] + way * 0.012, line[-1] + way * 0.012])
        parts.append(sweep(rim, np.array((1.0, 1.1, 1.1, 0.72)) * r[-1], sides, mat, caps=(False, False), angle=50).paint(hem))
    return merge(parts)


# -------------------------------------------------------------------------------- hands and feet


def paw(wrist, way, palm, size=0.12, fingers=4, long=1.0, curl=0.25, spread=0.5, thick=0.27, thumb=True, grip=False):
    """A left hand as a shape, and the tips of its fingers with their directions. `way`: where the fingers point, `palm`:
    where the palm looks. `grip`: closed around a stick that points to the side of the thumb."""
    d, n = unit(way), np.asarray(palm, float)
    n = unit(n - d * (n @ d))
    side = np.cross(d, n)
    at = lambda a, b, c: np.asarray(wrist, float) + (d * a + side * b + n * c) * size  # noqa: E731
    m = Matrix((tuple(side), tuple(n), tuple(d))).transposed().to_euler()
    shapes, tips = [(ball(at(0.72, 0, 0.05), (0.88 * size, 0.56 * size, 0.98 * size), tuple(m)), 0.3 * size)], []
    for i in range(fingers):
        u = (i / (fingers - 1) - 0.5) * 2 if fingers > 1 else 0.0
        reach = long * (1.0 - 0.13 * abs(u + 0.2) ** 1.5)
        if grip:
            line = [at(1.05, u * 0.62, 0.05), at(1.6, u * 0.66, 0.3), at(1.55, u * 0.66, 0.95), at(0.95, u * 0.64, 1.05)]
        else:
            a = u * spread
            line = [at(1.05, u * 0.62, 0.0), at(1.05 + 0.55 * reach * math.cos(a), u * 0.66 + 0.5 * reach * math.sin(a), 0.1 * curl), at(1.05 + 1.05 * reach * math.cos(a * 1.2), u * 0.7 + 0.95 * reach * math.sin(a), 0.75 * curl)]
        shapes.append((limb(line, [thick * size, thick * 1.02 * size, thick * 0.86 * size], 7), 0.12 * size))
        tips.append((line[-1], unit(np.subtract(line[-1], line[-2]))))
    if thumb:
        line = [at(0.45, -0.6, 0.1), at(0.95, -1.05, 0.35), at(1.3, -1.0, 0.75)] if grip else [at(0.4, -0.6, 0.05), at(0.75, -1.05, 0.2), at(1.2, -1.32, 0.3 + 0.3 * curl)]
        shapes.append((limb(line, [thick * 1.1 * size, thick * 1.05 * size, thick * 0.9 * size], 6), 0.18 * size))
        tips.append((line[-1], unit(np.subtract(line[-1], line[-2]))))
    return shapes, tips


def held(wrist, way, palm, size, out=0.5, side=1):
    """Where a stick lies in a closed hand: its Z axis points to the side of the thumb, its front (-Y) along the fingers. `side`:
    1 for the left hand, -1 for the right one."""
    d, n = unit(way), np.asarray(palm, float)
    n = unit(n - d * (n @ d))
    up = np.cross(n, d) * side
    m = np.eye(4)
    m[:3, :3] = np.stack([np.cross(-d, up), -d, up], -1)
    m[:3, 3] = np.asarray(wrist, float) + (d * 1.12 + n * out) * size
    return Matrix(m.tolist())


def claws(tips, long, thick, tone="#17110f", down=(0, 0, -0.35)):
    """Small curved claws at the ends of fingers or toes."""
    parts = []
    for at, way in tips:
        a = np.asarray(at) + way * thick * 0.4
        parts.append(sweep([a - way * long * 0.3, a + way * long * 0.45, a + (way + np.asarray(down, float) * 0.8) * long], (thick, thick * 0.8, 0), 4, "claw", caps=(False, False)).paint(tone))
    return merge(parts)


def feet(at, size, toes=4, forward=1.0, spread=0.35):
    """The left foot as a list of shapes, and the tips of its toes. `at` is the middle of the sole."""
    at = np.asarray(at, float)
    shapes, tips = [(ball(at + (0, 0.05 * size, 0.42 * size), (0.78 * size, 1.0 * size, 0.46 * size)), 0.3 * size)], []
    for i in range(toes):
        u = (i / (toes - 1) - 0.5) * 2
        root = at + np.array((u * 0.5, -0.55, 0.32)) * size
        tip = at + np.array((u * (0.62 + 0.1 * spread), -(1.18 - 0.16 * u * u) * forward, 0.24)) * size
        shapes.append((cone(root, tip, 0.27 * size, 0.24 * size), 0.1 * size))
        tips.append((tip, unit((u * spread, -1, -0.1))))
    return shapes, tips


# --------------------------------------------------------------------------------------- bodies


def standing(*links, low, high, soft=0.3, wide=0.06):
    """Shares a trunk between the bones of the back and the feet: these stand still while he sways."""
    spine = chain(*links, soft=soft)

    def share(p, n):
        names, w = spine(p, n)
        stands, left = step(high, low, p[:, 2]), step(-wide, wide, p[:, 0])
        return [*names, "foot_l", "foot_r"], np.concatenate([w * (1 - stands)[:, None], (stands * left)[:, None], (stands * (1 - left))[:, None]], 1)

    return share


def trunk(f, shapes, paint, hair, share, *, comb=None, tris=900, cell=0.018, k=0.1, hidden=(), mat="fur", sharp=False):
    """The body without head and arms. `hidden`: clothes that cover it. `sharp`: more triangles where colours meet. Returns its shape and the dense mesh."""
    clay = clay_of(shapes, cell, k)
    body = clay.body().paint(paint)
    part = body.reduce(tris, mat, 0.6 * borders(body) if sharp else None)
    f.add(cull(part, *hidden, deep=0.02) if hidden else part, share, hair, comb)
    return shape_of(clay), body


def arms(f, shoulder, elbow, wrist, radii, paint, hair=0.5, *, size=0.1, palm=(-1, 0.1, 0.1), grips=(False, False), fingers=4, long=1.0, thick=0.27, curl=0.4, spread=0.5,
         thumb=True, tris=480, cell=None, comb=None, mat="fur", claw=None, bare=0.12, start=None, parent="chest"):  # fmt: skip
    """Both arms with their hands, in one piece. `grips`: closed around a stick, left and right. `claw`: length and thickness.
    `radii`: at the shoulder, above the elbow, at the wrist. Returns where a stick lies in each hand."""
    s, e, w = f.pairs("arm", shoulder, parent), f.pairs("fore", elbow, "arm_{}"), f.pairs("hand", wrist, "fore_{}")
    root = s - (0.6 * radii[0], 0, 0) if start is None else np.asarray(start, float)
    share = chain(("arm_{}", s), ("fore_{}", e), ("hand_{}", w), soft=0.75 * radii[1])
    way = w - e
    long_ = lambda p, n: (hair(p, n) if callable(hair) else np.full(len(p), float(hair))) * (bare + (1 - bare) * step(0.25 * size, -1.2 * size, (p - w) @ unit(way)))  # noqa: E731
    out, made = {}, {}
    for side, sign, grip in (("l", 1, grips[0]), ("r", -1, grips[1])):
        if grip not in made:
            shapes, tips = paw(w, way, palm, size, fingers, long, curl, spread, thick, thumb, grip)
            clay = clay_of([(limb([root, s, e, w + way * 0.02], [radii[0], radii[0], radii[1], radii[2]], 14), 0.03), *shapes], cell or size * 0.1)
            body = clay.body()
            fold = 1 + 0.4 * np.minimum(body.ridges(10), 0) * step(-0.6 * size, 0.2 * size, (body.v - w) @ unit(way))
            made[grip] = body.paint(lambda p, n, fold=fold: paint(p, n) * fold[:, None]).reduce(tris, mat), tips
        part, tips = made[grip]
        flip = lambda x: x if sign > 0 else x.moved(scale=(-1, 1, 1))  # noqa: E731, B023
        f.add(flip(part), _sided(share, side), _mirrored(long_, sign), None if comb is None else _mirrored(comb, sign))
        if claw:
            f.add(flip(claws(tips, *claw)), f"hand_{side}")
        out[side] = held(w * (sign, 1, 1), way * (sign, 1, 1), np.asarray(palm, float) * (sign, 1, 1), size, side=sign)
    return out


def scattered(points, weight, gap, seed=1):
    """Places that keep a distance from each other, chosen where the weight is high. Returns their numbers."""
    rng = np.random.default_rng(seed)
    order = np.argsort(-(np.log(np.maximum(rng.random(len(points)), 1e-12)) / np.maximum(weight, 1e-6)))[: int((weight > 0.02).sum())]
    cells, chosen = {}, []
    for i in order:
        p = points[i]
        key = tuple(np.floor(p / gap).astype(int))
        close = any(((points[j] - p) ** 2).sum() < gap * gap for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for j in cells.get((key[0] + dx, key[1] + dy, key[2] + dz), ()))
        if not close:
            cells.setdefault(key, []).append(i)
            chosen.append(i)
    return np.array(chosen)


def spines(points, normals, way, long, thick, tones, seed=1, wild=0.25):
    """Three-sided thorns, dark at the root and light at the tip."""
    rng = np.random.default_rng(seed)
    n = len(points)
    long = np.broadcast_to(np.asarray(long, float), (n,))
    d = unit(way + rng.normal(size=(n, 3)) * wild)
    side = unit(np.cross(d, normals + (0.01, 0.02, 0.03)))
    up = np.cross(side, d)
    a = np.arange(3) / 3 * TAU + rng.uniform(0, 2, (n, 1))
    ring = lambda t, r: points[:, None] + d[:, None] * (long * t)[:, None, None] + (side[:, None] * np.cos(a)[..., None] + up[:, None] * np.sin(a)[..., None]) * r  # noqa: E731
    v = np.concatenate([ring(np.full(n, -0.08), thick), (points + d * long[:, None])[:, None]], 1)
    f = (np.arange(n)[:, None, None] * 4 + np.array([(0, 1, 3), (1, 2, 3), (2, 0, 3)])[None]).reshape(-1, 3)
    shade = rng.uniform(0.7, 1.2, (n, 1, 1))
    tip = blend(lin(tones[1]), lin(tones[2]), rng.uniform(0, 1, n))[:, None]
    c = np.concatenate([np.tile(lin(tones[0]), (n, 3, 1)), tip], 1) * shade
    return Part(v.reshape(-1, 3), f, "claw", None, c.reshape(-1, 3)[f]).smooth()


# -------------------------------------------------------------------------------------- feathers


def feather(root, way, up, long, wide, tones, *, rows=5, bend=0.12, point=0.5, skew=0.12, start=0.12, bars=None, seed=0):
    """One feather from `root` along `way`; `up` is its upper side. `tones(t, u)`: colours for places from the root (0) to the tip
    (1) and from side to side (-1 to 1). It bends down by `bend` of its length; `point`: 0 = round, 1 = pointed."""
    d, u_ = unit(way), np.asarray(up, float)
    u_ = unit(u_ - d * (u_ @ d))
    side = np.cross(d, u_)
    t = np.concatenate([np.linspace(0, 0.86, rows - 1), [1.0]]) if bars is None else np.asarray(bars, float)
    full = np.minimum(1, (t + start) / 0.3) ** 0.6 * (1 - np.clip((t - 0.55) / 0.47, 0, 1) ** (3.2 - 2 * point)) ** 0.7
    grid = []
    for x in (-1.0, 0.0, 1.0):
        half = wide * 0.5 * full * (1 + skew * x)
        lift = -bend * long * t**2 + (0.0 if x == 0 else -0.09 * wide)
        grid.append(np.asarray(root, float) + d * (long * t)[:, None] + side * (half * x)[:, None] + u_ * lift[:, None])
    grid = np.stack(grid, 1)
    u = np.array([-1.0, 0.0, 1.0])
    tt, uu = np.meshgrid(t, u, indexing="ij")
    color = tones(tt.ravel(), uu.ravel()).reshape(len(t), 3, 3)
    part = lattice(grid, "feather", False, 180, color, uv=np.stack([uu, tt * long], -1))
    return part if (part.n.mean(1) @ u_).sum() > 0 else part.flipped()


def plumage(body, weight, gap, long, wide, tones, *, seed=1, lift=0.012, stand=0.12, rows=3, way=(0, 0.1, -1), point=0.1):
    """Small feathers all over a dense body, like tiles on a roof. `weight(p)`: where they grow (0 to 1). Returns the part and,
    for every corner, the place where its feather grows, to share it between bones."""
    n = body.normals()
    pick = scattered(body.v, weight(body.v), gap, seed)
    rng = np.random.default_rng(seed)
    parts, roots = [], []
    for i in pick:
        out = n[i]
        d = np.asarray(way, float) + rng.normal(size=3) * 0.08
        d = unit(d - out * (d @ out)) + out * stand
        k = rng.uniform(0.85, 1.15)
        parts.append(feather(body.v[i] + out * lift, d, out, long * k, wide * k, tones, rows=rows, bend=0.1, point=point))
        roots += [body.v[i]] * (parts[-1].tris * 3)
    return merge(parts), np.array(roots)


def rooted(share, roots):
    """Every feather goes with the skin that it grows on, and stays in shape."""
    return lambda p, n: share(roots, n)


def wings(f, shoulder, elbow, wrist, radii, paint, hair, tones, *, long=0.3, wide=0.09, fingers=4, rows=5, hang=0.32, spread=0.5, tris=260, cell=0.012, parent="chest", palm=(-1, 0.1, 0.1), sleeves=False, upper=True, coat=None, bars=None):  # fmt: skip
    """Wings that are used as arms: feathers instead of fingers, and more of them hanging from the arm. `coat`: small feathers on
    the arm itself, (gap, length, width). `bars`: places of the cross bars along a feather."""
    s, e, w = f.pairs("arm", shoulder, parent), f.pairs("fore", elbow, "arm_{}"), f.pairs("hand", wrist, "fore_{}")
    share = chain(("arm_{}", s), ("fore_{}", e), ("hand_{}", w), soft=0.75 * radii[1])
    way, n = unit(w - e), np.asarray(palm, float)
    n = unit(n - way * (n @ way))
    side = np.cross(way, n)
    if not sleeves:
        arm = clay_of([(limb([s - (0.6 * radii[0], 0, 0), s, e, w, w + way * 0.5 * radii[2]], [radii[0], radii[0], radii[1], radii[2], radii[2] * 0.6], 14), 0.03)], cell)
        body = arm.body().paint(paint)
        f.both(body.reduce(tris, "fur"), share, hair, (0.1, 0.35, -0.9))
        if coat:
            small, roots = plumage(body, lambda p: step(s[0] - 0.05, s[0] + 0.03, p[:, 0]) * step(w[2] - 0.02, w[2] + 0.05, p[:, 2]), *coat, tones, seed=6, way=(0.1, 0.35, -1), stand=0.05)
            f.add(small, rooted(_sided(share, "l"), roots), shade=False)
            f.add(small.moved(scale=(-1, 1, 1)), rooted(_sided(share, "r"), roots * (-1, 1, 1)), shade=False)
    tips = []
    for i in range(fingers):
        u = (i / (fingers - 1) - 0.5) * 2
        a = u * spread
        tips.append(feather(w + side * u * radii[2] * 0.75 - n * 0.004 * i, way * math.cos(a) + side * math.sin(a), -n, long * (1 - 0.16 * abs(u)), wide, tones, rows=5, bend=-0.12, point=0.3, bars=bars))
    f.both(merge(tips), "hand_{}", shade=False)
    for bone, a, b, k in (("arm_{}", s, e, 1.15), ("fore_{}", e, w, 1.0)):
        if bone == "arm_{}" and (sleeves or not upper):
            continue
        parts = [feather(a + (b - a) * (i + 0.5) / rows + (radii[1] * 0.75, 0.02, 0), (0.12, 0.55, -1.0), (1, 0.1, 0.25), hang * k * (1 - 0.3 * i / rows), wide * 1.15, tones, rows=4, bend=0.08, point=0.15, bars=bars) for i in range(rows)]
        f.both(merge(parts), bone, shade=False)
    return s, e, w


def tufts(places, tones, thick, *, sides=4, rows=4, bend=0.25, mat="fur"):
    """Pointed locks that are seen from every side: (root, way, length), ..."""
    parts = []
    for root, way, long in places:
        root, d = np.asarray(root, float), unit(way)
        t = np.linspace(0, 1, rows)
        line = root + d * (long * t)[:, None] + np.array((0, 1.0, -0.3)) * (bend * long * t**2)[:, None]
        r = thick * np.array([0.7, *(1 - t[1:-1] ** 1.6), 0.0])
        parts.append(sweep(line, r, sides, mat, color=ramp(t, *tones)[:, None], caps=(False, False)))
    return merge(parts)


def tint(*stops, edge=None, wide=0.65):
    """Colours along a feather, with another colour at its sides."""

    def tones(t, u):
        c = ramp(t, *stops)
        return c if edge is None else blend(c, lin(edge), step(wide, 1.0, np.abs(u)))

    return tones


# --------------------------------------------------------------------------------------- things


def scarf(shape, height, radius, tone, *, lift=0.0, count=22, sides=8, flat=1.35, stripes=None, wave=0.12, seed=2, centre=(0.0, 0.0), mat="knit"):
    """A thick knitted roll around a neck. `height(x, y)`: how high it lies. `stripes(v)`: colours along it."""
    rng = np.random.default_rng(seed)
    line = girdle(shape, height, count, lift, centre, start=math.pi)[:-1]
    around_ = np.concatenate([line[-1:], line, line[:1]])
    way = unit(around_[2:] - around_[:-2])
    out = unit(np.cross(way, (0, 0, 1)))
    up = np.cross(out, way)
    r = radius * (1 + wave * np.sin(np.linspace(0, TAU, count)[:-1] * 3 + rng.uniform(0, 6)) * rng.uniform(0.6, 1.2, count - 1))
    ring = _oval(sides, flat)
    grid = line[:, None] + (out[:, None] * ring[None, :, :1] + up[:, None] * ring[None, :, 1:]) * r[:, None, None]
    grid = np.concatenate([grid, grid[:1]])
    color = None if stripes is None else stripes(np.linspace(0, 1, count))[:, None]
    part = lattice(grid, mat, True, 180, color).outward()
    return part if stripes else part.paint(lambda p, n: blend(lin(tone) * 0.7, lin(tone) * 1.15, 0.5 + 0.5 * n[:, 2]))


def _oval(sides, flat):
    a = np.arange(sides) / sides * TAU
    return np.stack([np.cos(a), np.sin(a) * flat], -1)


def scarf_end(points, wide, thick, tone, *, fringes=6, long=0.1, stripes=None, normal=(0, -1, 0), mat="knit", rows=9):
    """A hanging end with fringes, along some points."""
    line = curve(points, rows)
    way = unit(np.gradient(line, axis=0))
    side = unit(np.cross(way, np.asarray(normal, float)))
    out = np.cross(side, way)
    w = wide / 2
    ring = [(-w, 0), (-0.8 * w, thick), (0, thick * 1.15), (0.8 * w, thick), (w, 0), (0.8 * w, -thick), (-0.8 * w, -thick)]
    grid = np.stack([line + side * x + out * y for x, y in ring], 1)
    c = np.tile(lin(tone), (rows, 1)) if stripes is None else stripes(np.linspace(0, 1, rows))
    parts = [lattice(grid, mat, True, 180, c[:, None])]
    parts[0] = parts[0].outward()
    parts.append(fan(grid[-1], mat).facing(way[-1]).paint(c[-1]))
    for i in range(fringes):
        u = (i + 0.5) / fringes * 2 - 1
        a = line[-1] + side[-1] * u * w * 0.92
        parts.append(sweep([a - way[-1] * 0.01, a + way[-1] * long * 0.6 + side[-1] * 0.01 * math.sin(i * 2.4), a + way[-1] * long], (thick * 0.62, thick * 0.6, thick * 0.35), 4, mat, caps=(False, False)).paint(c[-1]))
    return merge(parts)


def basket(w, d, h, tones=("#7a4a20", "#c08a48", "#e2b878"), handle=1.0, columns=22):
    """A wicker basket; its bottom stands on z = 0, the handle goes from left to right."""
    a = np.linspace(0, TAU, columns, endpoint=False)
    rows = [(0.0, 0.0), (0.74, 0.0), (0.86, 0.1), (0.95, 0.45), (1.0, 0.82), (1.05, 0.88), (1.06, 0.95), (1.0, 1.0), (0.92, 0.96), (0.9, 0.7)]
    grid = np.array([np.stack([np.cos(a) * w / 2 * r, np.sin(a) * d / 2 * r, np.full(columns, h * z)], -1) for r, z in rows])
    dark, mid, light = (lin(c) for c in tones)
    color = np.array([np.tile(c, (columns, 1)) for c in (dark, dark, mid, mid, mid, light, light, light, dark, dark * 0.6)])
    body = lattice(grid, "sack", True, 50, color).outward()
    body.uv *= 0.62
    parts = [body]
    if handle:
        t = np.linspace(0, math.pi, 13)
        line = np.stack([np.cos(t) * w * 0.49, np.zeros(13), h * 0.9 + np.sin(t) * handle * h], -1)
        grip = sweep(line, 0.03 * w + 0.008, 6, "sack", caps=(False, False)).paint(lambda p, n: blend(mid, light, 0.5 + 0.5 * n[:, 2]))
        grip.uv *= 0.62
        parts.append(grip)
    return merge(parts)


def apple(at, size, turn=0.0, tones=("#8f1420", "#d8302c", "#f0b040"), leaf=True, sides=10):
    """Red on one side, yellow on the other."""
    s = size
    rows = [(0.12, -0.8), (0.55, -0.86), (0.95, -0.3), (0.98, 0.25), (0.62, 0.78), (0.22, 0.8), (0.0, 0.55)]
    part = turned_shape([(r * s, z * s) for r, z in rows], sides, "claw", tones[1:2] * len(rows), 180)
    dark, red, gold = (lin(c) for c in tones)
    part.paint(lambda p, n: blend(blend(red, dark, 0.5 - 0.6 * n[:, 2]), gold, 0.8 * step(0.35, 0.95, np.cos(np.arctan2(p[:, 1], p[:, 0]) - 1.2) + 0.2 * n[:, 2])))
    parts = [part, sweep([(0, 0, 0.55 * s), (0.08 * s, 0, 1.15 * s)], 0.07 * s, 4, "wood", caps=(False, True)).paint("#4a2c18")]
    if leaf:
        parts.append(feather((0.05 * s, 0, 0.9 * s), (0.9, 0.2, 0.35), (0, 0, 1), 1.0 * s, 0.6 * s, tint((0, "#3f7a2a"), (1, "#86b83e")), rows=4).mat("cloth"))
    return merge(parts).moved(at, (0.15 * math.sin(turn * 3), 0.2 * math.cos(turn * 2), turn))


def satchel(w, h, d, tones=LEATHER, letters=2, seed=3, tris=130):
    """A leather bag. Its opening is at the origin, it hangs down, and its flap looks to the front."""
    dark, mid, light = (lin(c) for c in tones)
    body = clay_of([(block((0, 0, -h * 0.52), (w, d, h * 0.94), 0.22 * d), 0.01)], w * 0.045).body(1)
    body.paint(lambda p, n: blend(dark, mid, 0.35 + 0.5 * step(-h, 0, p[:, 2]) + 0.25 * n[:, 2]))
    parts = [body.reduce(tris, "leather")]
    rows = [(d * 0.46, -0.02 * h), (d * 0.1, 0.045 * h), (-d * 0.38, 0.03 * h), (-d * 0.57, -0.1 * h), (-d * 0.6, -0.34 * h), (-d * 0.58, -0.56 * h), (-d * 0.55, -0.6 * h), (-d * 0.5, -0.57 * h)]
    u = np.linspace(-1, 1, 7)
    half = [1.0, 1.02, 1.03, 1.03, 1.0, 0.86, 0.8, 0.8]
    grid = np.array([np.stack([u * w * 0.51 * k, np.full(7, y), np.full(7, z) + (0.1 * h * np.abs(u) ** 3 if i in (4, 5, 6, 7) else 0)], -1) for i, ((y, z), k) in enumerate(zip(rows, half))])
    tone = np.array([blend(mid, light, 0.1 + 0.9 * (np.abs(u) > 0.9)) if i < 5 else np.tile(blend(mid, light, 0.75), (7, 1)) for i in range(len(rows))])
    parts.append(lattice(grid, "leather", False, 60, tone).outward((0, 0.1 * d, -0.4 * h)))
    parts.append(box((w * 0.16, d * 0.1, h * 0.3), "leather", d * 0.03, (0, -d * 0.63, -h * 0.5)).paint(dark * 1.4))
    frame = [(-0.13 * w, -0.09 * h), (0.13 * w, -0.09 * h), (0.13 * w, 0.09 * h), (-0.13 * w, 0.09 * h), (-0.13 * w, -0.09 * h)]
    parts.append(sweep([(x, -d * 0.7, z - h * 0.47) for x, z in frame], 0.022 * w, 4, "gold", caps=(False, False)).paint(BRASS[2]))
    rng = np.random.default_rng(seed)
    for i in range(letters):
        lean = rng.uniform(-0.2, 0.2) + (0.22 if i % 2 else -0.18)
        parts.append(letter(w * 0.72, True).moved(((i - 0.5) * 0.14 * w, d * (0.22 - 0.24 * i), h * 0.1), (0.08, lean, 0)))
    return merge(parts)


def spectacles(places, radius, tone=BRASS[2], thick=0.011, flat=1.0, count=18, glass=0.12, bridge=0.02):
    """Round glasses in front of both eyes, looking to the front. `flat` < 1 cuts off the top: half-moons."""
    parts = []
    for s in (1, -1):
        c = np.asarray(places, float) * (s, 1, 1)
        a = np.linspace(0, TAU, count + 1)
        x, z = np.cos(a) * radius, np.minimum(np.sin(a) * radius, radius * flat)
        ring = np.stack([c[0] + x, c[1] + 0.12 * np.abs(x * s + radius) * 0.4, c[2] + z], -1)
        ring[-1] = ring[0]
        parts.append(sweep(ring, thick, 5, "gold", caps=(False, False)).paint(tone))
        parts.append(fan(ring[:-1], "lens", ring[:-1].mean(0) - (0, 0.02, 0)).facing((0, -1, 0)).paint("#dff0ff"))
    a, b = np.asarray(places, float) + (-radius * 0.95, 0, radius * 0.25 * flat), np.asarray(places, float) * (-1, 1, 1) + (radius * 0.95, 0, radius * 0.25 * flat)
    parts.append(sweep([a, (a + b) / 2 + (0, -0.02, bridge), b], thick * 0.9, 5, "gold", caps=(False, False)).paint(tone))
    return merge(parts)


# ------------------------------------------------------------------------------------ letters


def letter(size=0.62, plain_=False):
    """An envelope with a red seal. It stands upright and shows its back with the seal to the front. `plain_`: one of many,
    seen from afar."""
    w, h, t = size / 2, size * 0.34, size * 0.022
    paper, fold, shade = lin(CREAM), lin("#d9c79c"), lin("#f4e2b8")
    if plain_:
        a = np.arange(7) / 7 * TAU
        spot = np.stack([np.cos(a) * h * 0.28, np.full(7, -t * 2), np.sin(a) * h * 0.28], -1)
        return merge(box((2 * w, 2 * t, 2 * h), "cloth").paint(paper), fan(spot, "claw", (0, -t * 3, 0)).facing((0, -1, 0)).paint(WAX[1]))
    parts = [box((2 * w, 2 * t, 2 * h), "cloth", t * 0.9).paint(paper)]
    flap = np.array([[(-w * 0.97, -t * 1.15, h * 0.97), (0, -t * 1.2, h * 0.97), (w * 0.97, -t * 1.15, h * 0.97)], [(-w * 0.03, -t * 2.6, -h * 0.12), (0, -t * 2.8, -h * 0.16), (w * 0.03, -t * 2.6, -h * 0.12)]])
    parts.append(lattice(flap, "cloth", False, 30, np.stack([np.tile(paper, (3, 1)), np.tile(shade, (3, 1))])).facing((0, -1, 0)))
    for a, b in (((-0.95, 0.94), (0, -0.16)), ((0.95, 0.94), (0, -0.16)), ((-0.95, -0.94), (-0.12, 0.02)), ((0.95, -0.94), (0.12, 0.02))):
        deep = 2.75 if b[0] == 0 else 1.15
        line = [(a[0] * w, -t * 1.2, a[1] * h), (b[0] * w, -t * deep, b[1] * h)]
        parts.append(sweep(line, t * 0.4, 3, "cloth", caps=(False, False)).paint(fold))
    r = h * 0.3
    a = np.arange(14) / 14 * TAU
    rows = [(1.0, 0.0), (1.06, 0.35), (0.9, 0.62), (0.7, 0.5), (0.0, 0.46)]
    wax = np.array([np.stack([np.cos(a) * r * f * (1 + 0.07 * np.sin(3 * a + 1) * (f > 0.8)), np.full(14, -t * 2.6 - r * up * 0.6), np.sin(a) * r * f * (1 + 0.06 * np.cos(4 * a) * (f > 0.8))], -1) for f, up in rows])
    parts.append(lattice(wax, "claw", True, 60, np.array([np.tile(lin(c), (14, 1)) for c in (WAX[0], WAX[1], WAX[2], WAX[0], WAX[1])])).outward((0, 0.5, 0)))
    return merge(parts)


# ----------------------------------------------------------------------------------- the file

_UP = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]], float)


def _y_up(v):
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


class _File:
    """The binary part of a GLB."""

    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []

    def put(self, data, kind, code, normalized=False, target=None, stride=None, bounds=False):
        while len(self.blob) % 4:
            self.blob.append(0)
        view = dict(buffer=0, byteOffset=len(self.blob), byteLength=data.nbytes)
        if target:
            view["target"] = target
        if stride:
            view["byteStride"] = stride
        self.blob += data.tobytes()
        self.views.append(view)
        entry = dict(bufferView=len(self.views) - 1, componentType=code, count=len(data), type=kind)
        if normalized:
            entry["normalized"] = True
        if bounds:
            entry["min"], entry["max"] = data.min(0).tolist(), data.max(0).tolist()
        self.accessors.append(entry)
        return len(self.accessors) - 1


def _whole(weights):
    """Weights as bytes that add up to 255."""
    w = np.floor(weights * 255).astype(int)
    w[:, 0] += 255 - w.sum(1)
    return w.astype(np.uint8)


def _primitive(file, corners, material, name):
    furry, woven = name == "fur", name in WOVEN
    flat = corners.reshape(-1, corners.shape[2])
    fine = np.array([1e5] * 3 + [250] * 3 + [2000] * 4 + [60 if furry else 0] * 3 + [1] * 4 + [250] * 4 + [1e4 if woven else 0] * 2)
    _, first, index = np.unique(np.round(flat * fine).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    v = flat[first]
    pad = lambda a, t: np.concatenate([a, np.zeros((len(a), 1))], 1).astype(t)  # noqa: E731
    attributes = dict(
        POSITION=file.put(_y_up(v[:, :3]).astype(np.float32), "VEC3", 5126, target=34962, bounds=True),
        NORMAL=file.put(pad(np.round(_y_up(v[:, 3:6]) * 32767), np.int16), "VEC3", 5122, True, 34962, 8),
        COLOR_0=file.put(np.round(np.clip(v[:, 6:10], 0, 1) * 65535).astype(np.uint16), "VEC4", 5123, True, 34962),
        JOINTS_0=file.put(v[:, 13:17].astype(np.uint8), "VEC4", 5121, target=34962),
        WEIGHTS_0=file.put(_whole(v[:, 17:21]), "VEC4", 5121, True, 34962),
    )
    if furry:
        attributes["_COMB"] = file.put(pad(np.round(_y_up(v[:, 10:13]) * 127), np.int8), "VEC3", 5120, True, 34962, 4)
    if woven:
        attributes["TEXCOORD_0"] = file.put(np.stack([v[:, 21], 1 - v[:, 22]], -1).astype(np.float32), "VEC2", 5126, target=34962)
    index = index.ravel().reshape(-1, 3)
    good = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 2] != index[:, 0])
    return dict(attributes=attributes, indices=file.put(index[good].astype(np.uint16).ravel(), "SCALAR", 5123, target=34963), material=material)


def _node_of(name, m):
    """A bone as glTF wants it; `m` leads from its space to that of the bone above it."""
    at, turn, size = Matrix((_UP @ m @ _UP.T).tolist()).decompose()
    node = dict(name=name, translation=[round(c, 5) for c in at])
    if abs(turn.w) < 0.99999:
        node["rotation"] = [turn.x, turn.y, turn.z, turn.w]
    if max(abs(c - 1) for c in size) > 1e-4:
        node["scale"] = [round(c, 5) for c in size]
    return node


def _swap(draft, path):
    """Puts the new file in the place of the old one. Windows refuses that while a dev server has the old one open; then its
    contents are replaced, which is allowed."""
    try:
        os.replace(draft, path)
    except PermissionError:
        shutil.copyfile(draft, path)
        os.remove(draft)


def write(path, packs):
    """All figures as one GLB."""
    file, nodes, meshes, skins, materials = _File(), [], [], [], []
    tops = []
    for pack in packs:
        base = len(nodes)
        order, bones = pack["order"], pack["bones"]
        primitives = []
        for material, corners in sorted(pack["meshes"].items()):
            if material not in materials:
                materials.append(material)
            primitives.append(_primitive(file, corners, materials.index(material), material))
        meshes.append(dict(name=pack["name"], primitives=primitives))
        if not order:
            nodes.append(dict(name=pack["name"], mesh=len(meshes) - 1))
            tops.append(len(nodes) - 1)
            continue
        for name in order:
            b = bones[name]
            m = pack["frames"][name] if b["parent"] is None else np.linalg.inv(pack["frames"][b["parent"]]) @ pack["frames"][name]
            node = _node_of(f"{pack['name']}_{name}", m)
            below = [base + order.index(c) for c in order if bones[c]["parent"] == name]
            if below:
                node["children"] = below
            nodes.append(node)
        inverse = np.stack([np.linalg.inv(_UP @ pack["frames"][n] @ _UP.T).T for n in order]).astype(np.float32)
        skins.append(dict(joints=[base + i for i in range(len(order))], inverseBindMatrices=file.put(inverse.reshape(-1, 16), "MAT4", 5126)))
        nodes.append(dict(name=f"{pack['name']}_body", mesh=len(meshes) - 1, skin=len(skins) - 1))
        roots = [base + i for i, n in enumerate(order) if bones[n]["parent"] is None]
        nodes.append(dict(name=pack["name"], children=[*roots, len(nodes) - 1], extras=pack["look"]))
        tops.append(len(nodes) - 1)
    head = dict(
        asset=dict(version="2.0", generator="folk_kit.py"), scene=0, scenes=[dict(nodes=tops)], nodes=nodes, meshes=meshes, skins=skins,
        materials=[dict(name=m) for m in materials], accessors=file.accessors, bufferViews=file.views, buffers=[dict(byteLength=len(file.blob))],
        extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"],
    )  # fmt: skip
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob = bytes(file.blob) + b"\0" * (-len(file.blob) % 4)
    draft = f"{path}.part"
    with open(draft, "wb") as out:
        out.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(text) + 8 + len(blob)))
        out.write(struct.pack("<II", len(text), 0x4E4F534A) + text)
        out.write(struct.pack("<II", len(blob), 0x004E4942) + blob)
    _swap(draft, path)
    print(f"WRITTEN {os.path.relpath(path, lib.ROOT)}: {len(packs)} figures, {sum(p['tris'] for p in packs)} triangles, {os.path.getsize(path) // 1024} KB", flush=True)


def run(group, makers):
    """Builds the figures that are named after `--`, or all of them, and writes public/models/<group>.glb with a letter for
    everybody."""
    wanted = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    lib.reset()
    os.makedirs(CACHE, exist_ok=True)
    packs = []
    for make in makers:
        store = os.path.join(CACHE, f"{make.__name__}.pickle")
        if wanted and make.__name__ not in wanted:
            if os.path.exists(store):
                with open(store, "rb") as f:
                    packs.append(pickle.load(f))
            continue
        began = time.time()
        pack = make().pack()
        with open(store, "wb") as f:
            pickle.dump(pack, f)
        print(f"FIGURE {pack['name']}: {pack['tris']} triangles, {len(pack['order'])} bones, {time.time() - began:.0f} s", flush=True)
        packs.append(pack)
    write(os.path.join(lib.MODELS, f"{group}.glb"), [*packs, thing("folk_letter", letter())])

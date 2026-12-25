"""Trees, bushes, ferns and grass: public/models/trees.glb.

    blender.exe --background --factory-startup --python tools/blender/trees.py [-- options]

    (none)            build everything, write trees.glb and check the file
    --only a,b        build only these assets and do not write the GLB
    --preview a,b     night, day and close-up pictures (all = every asset)
    --views=night     only these views of the preview: night, day, close, trunk
    --sheet           sheet-trees.png          --forest   trees-forest.png

How it works
  Wood    trunk, roots and branches are one smooth body (a union of thick lines with knots and hollows,
          given as a distance function). Every limb is a tube whose rings are pushed onto that body, so
          that branches grow out of the trunk with soft collars and matching normals.
  Crown   a set of ellipsoid clumps. The light in it is computed as in a cloud: every card vertex looks
          at the sky through the clumps. That gives the dark inside and the bright tops.
  Cards   quads with a cell of the leaf atlas. Their normals point away from the clump centre (80 %) and
          the crown centre (20 %), stored as free custom normals. The game must not flip them on
          back faces (three.js does so for DoubleSide: set faceDirection to 1).
"""

import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403
import numpy as np  # noqa: E402
from leaves import enlarge, replace_file, to_srgb, write_png  # noqa: E402

TEXTURES = os.path.join(ROOT, "public", "textures")
SOURCE = os.path.join(ROOT, "tools", "source")
with open(os.path.join(SOURCE, "leaves.json"), encoding="utf-8") as _f:
    CELLS = {c["name"]: c for c in json.load(_f)["cells"]}
BARK_TILE = 3.2  # metres covered by the bark texture: trunks wrap around a whole number of them
CALM = (0.7094, 1.6688, 0.8344, 2.0438)  # part of the bark texture without furrows (also when it is upside down)
PI = math.pi
UP = np.array([0.0, 0.0, 1.0])
MADE, INTENT = {}, {}  # triangles per material for the log, wanted normals for the check


# ----------------------------------------------------------------------------------- helpers


def col(value):
    return np.array(srgb(value))


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def polar(degrees, radius, z=0.0):
    a = math.radians(degrees)
    return np.array([math.cos(a) * radius, math.sin(a) * radius, z])


def ramp(stops, t):
    """Colour ramp: stops [(position, linear rgb), ...]."""
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][k] for s in stops]) for k in range(3)], -1)


def noise3(p, seed=0):
    """Smooth value noise in [-1, 1]; p (..., 3)."""
    p = np.asarray(p, float) + seed * np.array([7.31, 3.17, 5.71])
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)

    def value(dx, dy, dz):
        h = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647
        h = (h ^ (h >> 13)) * 1274126177
        return ((h ^ (h >> 16)) & 0xFFFF) / 32767.5 - 1

    x0 = lerp(lerp(value(0, 0, 0), value(1, 0, 0), f[..., 0]), lerp(value(0, 1, 0), value(1, 1, 0), f[..., 0]), f[..., 1])
    x1 = lerp(lerp(value(0, 0, 1), value(1, 0, 1), f[..., 0]), lerp(value(0, 1, 1), value(1, 1, 1), f[..., 0]), f[..., 1])
    return lerp(x0, x1, f[..., 2])


def spline(points, count):
    """Catmull-Rom curve through the points, evenly spaced."""
    p = np.asarray(points, float)
    if len(p) == 2:
        return lerp(p[0], p[1], np.linspace(0, 1, count)[:, None])
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(1, len(q) - 2):
        t = np.linspace(0, 1, 16, endpoint=False)[:, None]
        a, b, c, d = q[i - 1], q[i], q[i + 1], q[i + 2]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    line = np.concatenate(out + [p[-1:]])
    return resample(line, np.linspace(0, 1, count))


def lengths(line):
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])


def resample(line, at):
    """Points at the given fractions of the length."""
    s = lengths(line)
    return np.stack([np.interp(np.asarray(at) * s[-1], s, line[:, k]) for k in range(3)], -1)


def bends(line, count):
    """Places for `count` rings along a line, closer together where it bends."""
    turn = np.linalg.norm(np.diff(unit(np.gradient(line, axis=0)), axis=0), axis=1)
    s = lengths(line)
    weight = np.diff(s) / s[-1] + 1.3 * turn / max(turn.sum(), 0.8)
    way = np.concatenate([[0], np.cumsum(weight)])
    return np.interp(np.linspace(0, 1, count), way / way[-1], s / s[-1])


def fibonacci(count, turn=0.0):
    """Evenly spread directions."""
    i = np.arange(count) + 0.5
    z = 1 - 2 * i / count
    a = i * 2.399963 + turn
    r = np.sqrt(1 - z * z)
    return np.stack([r * np.cos(a), r * np.sin(a), z], -1)


# ------------------------------------------------------------------------------- mesh builder


class Plant:
    """Collects vertices that own their normal, colour and UV, and builds one mesh from them."""

    MATERIALS = ("bark", "leaf", "skin")

    def __init__(self, name, seed):
        self.name, self.rng = name, np.random.default_rng(seed)
        self.parts = []

    def add(self, mat, points, normals, colors, uvs, faces):
        points = np.asarray(points, float).reshape(-1, 3)
        n = len(points)
        self.parts.append((
            self.MATERIALS.index(mat), points, unit(np.broadcast_to(normals, (n, 3)).astype(float)),
            np.broadcast_to(colors, (n, 3)).astype(float), np.broadcast_to(uvs, (n, 2)).astype(float), np.asarray(faces, np.int64),
        ))

    def grid(self, mat, points, normals, colors, uvs, hide=None):
        """A quad grid (rows, columns, ...). Faces between four `hide` points are left out."""
        rows, cols = points.shape[:2]
        i = np.arange(rows * cols).reshape(rows, cols)
        faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        if hide is not None:
            faces = faces[~hide.reshape(-1)[faces].all(1)]
        self.add(mat, points, normals.reshape(-1, 3), colors.reshape(-1, 3), uvs.reshape(-1, 2), faces)

    def triangles(self, mat=None):
        return sum(len(f) * (f.shape[1] - 2) for m, *_, f in self.parts if mat is None or self.MATERIALS[m] == mat)

    def build(self, height=None):
        MADE[self.name] = {m: self.triangles(m) for m in self.MATERIALS if self.triangles(m)}
        INTENT[self.name] = (self.parts, height)
        used = sorted({p[0] for p in self.parts})
        points = np.concatenate([p[1] for p in self.parts])
        if height:
            points = points * (height / points[:, 2].max())
        normals, colors, uvs = (np.concatenate([p[k] for p in self.parts]) for k in (2, 3, 4))
        loops, sizes, mats, offset = [], [], [], 0
        for m, p, *_, faces in self.parts:
            loops.append((faces + offset).ravel())
            sizes.append(np.full(len(faces), faces.shape[1]))
            mats.append(np.full(len(faces), used.index(m)))
            offset += len(p)
        loops, sizes, mats = np.concatenate(loops), np.concatenate(sizes), np.concatenate(mats)
        mesh = bpy.data.meshes.new(self.name)
        mesh.vertices.add(len(points))
        mesh.vertices.foreach_set("co", points.astype(np.float32).ravel())
        mesh.loops.add(len(loops))
        mesh.loops.foreach_set("vertex_index", loops.astype(np.int32))
        mesh.polygons.add(len(sizes))
        mesh.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
        mesh.polygons.foreach_set("use_smooth", np.ones(len(sizes), bool))
        for m in used:
            mesh.materials.append(material(self.MATERIALS[m]))
        mesh.polygons.foreach_set("material_index", mats.astype(np.int32))
        layer = mesh.uv_layers.new(name="UVMap")
        layer.uv.foreach_set("vector", uvs[loops].astype(np.float32).ravel())
        color = mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
        rgba = np.concatenate([np.clip(colors, 0, 1), np.ones((len(colors), 1))], 1)
        color.data.foreach_set("color", rgba[loops].astype(np.float32).ravel())
        mesh.color_attributes.active_color = color
        mesh.update(calc_edges=True)
        free = mesh.attributes.new("custom_normal", "FLOAT_VECTOR", "CORNER")
        free.data.foreach_set("vector", normals[loops].astype(np.float32).ravel())
        mesh.update()
        return link(bpy.data.objects.new(self.name, mesh))


# ------------------------------------------------------------------------------------- wood


def melt(a, b, k):
    """Smooth minimum of two distances."""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


class Wood:
    """Trunk, roots and branches as one body."""

    def __init__(self, plant, paint_bark, crown=None, calm=False, shade=0.75):
        """`calm` = smooth bark without furrows (birch); `shade` = brightness deep in the crown."""
        self.plant, self.paint_bark, self.crown, self.calm, self.shade = plant, paint_bark, crown, calm, shade
        self.limbs, self.features, self.lines, self.hole = [], [], [], None

    def limb(self, points, radii, sides, rows, at=None, blend=None, reach=1.7, twist=0.0, angles=None, face=None, tip=True):
        """`points` with a radius each; `at` places the rings (fractions of the length), by default at the bends.

        `angles` places the columns (-0.5 to 0.5 around the direction `face` in degrees).
        """
        line = spline(points, max(len(points) * 4, 9))
        s = lengths(np.asarray(points, float))
        radii = np.interp(np.linspace(0, 1, len(line)), s / s[-1], radii)
        self.limbs.append(dict(
            line=line, radii=radii, sides=sides, at=bends(line, rows) if at is None else np.asarray(at, float),
            blend=blend or max(1.1 * float(radii[0]), 0.08), reach=reach, twist=twist, angles=angles, face=face, tip=tip,
        ))
        return line

    def knot(self, center, size, blend=None):
        """A round burl."""
        center = np.asarray(center, float)
        self.features.append(lambda p, d: melt(d, np.linalg.norm(p - center, axis=-1) - size, blend or size * 1.4))

    def hollow(self, center, outward, half, depth):
        """An oval hole with a thick lip in the first limb. `half` = half width and half height."""
        center, z = np.asarray(center, float), unit(np.asarray(outward, float))
        x = unit(np.cross(UP, z))
        y = np.cross(z, x)

        def oval(p, *r):
            q = np.stack([(p - center) @ x, (p - center) @ y, (p - center) @ z], -1)
            q[..., 0] = q[..., 0] / self.drop(q[..., 1] / half[1])
            k0, k1 = np.linalg.norm(q / r, axis=-1), np.linalg.norm(q / np.square(r), axis=-1)
            return k0 * (k0 - 1) / (k1 + 1e-9)

        self.features.append(lambda p, d: melt(d, oval(p, half[0] * 1.55, half[1] * 1.36, 0.36), 0.35))  # the lip
        self.hole = dict(center=center, x=x, y=y, z=z, half=half, grow=1.0,
                         carve=lambda p, d, k: -melt(-d, oval(p, half[0] * k, half[1] * k, depth * k), 0.09))

    @staticmethod
    def drop(y):
        """Width of the hollow at a height of -1 to 1: wide below, narrow and a little crooked above."""
        return 1.0 - 0.26 * np.clip(y, -1.4, 1.4) + 0.07 * np.sin(y * 4.0 + 0.6)

    def rim(self, p):
        """Position on the hollow: 0 in the middle, 1 on the rim, large everywhere else."""
        h = self.hole
        q = p - h["center"]
        y = (q @ h["y"]) / h["half"][1]
        return np.where(q @ h["z"] > -1.1, np.hypot((q @ h["x"]) / h["half"][0] / self.drop(y), y), 9.0)

    def mouth(self, limb, paint_all):
        """The hollow as a round patch: rings around its middle, laid onto the carved surface."""
        h = self.hole
        rings, sides = np.array([0.55, 0.84, 0.99, 1.14, 1.36, 1.66]), 14
        e = np.broadcast_to(rings[:, None], (len(rings), sides + 1))
        a = np.linspace(2 * PI, 0, sides + 1)[None, :]
        x, y = e * np.cos(a), e * np.sin(a)
        start = h["center"] + h["x"] * (x * self.drop(y) * h["half"][0])[..., None] + h["y"] * (y * h["half"][1])[..., None]
        t = np.full(e.shape, 1.6)
        for _ in range(60):  # from outside towards the trunk
            t = t - np.clip(self.distance(start + h["z"] * t[..., None]), -0.2, 0.4) * 0.7
        points = start + h["z"] * t[..., None]
        s = np.interp(points[..., 2], limb["path"][:, 2], limb["fine"] * limb["length"])
        q = points - self.follow(limb, "path", s / limb["length"])
        side = limb["side"][0]
        angle = np.arctan2(q[..., 1], q[..., 0]) - math.atan2(side[1], side[0])
        middle = 2 * PI * float(np.mean(limb["turn"]))
        angle = (angle - middle + PI) % (2 * PI) - PI + middle
        paint_all(0, points, s, angle, np.linalg.norm(q, axis=-1), e)
        n = sides  # the darkness behind it
        self.plant.add("bark", points[0, :n], h["z"], np.zeros(3), np.zeros(2), [(0, i + 1, i) for i in range(1, n - 1)])

    def distance(self, p):
        shape = p.shape[:-1]
        p = p.reshape(-1, 3)
        total = None
        for limb in self.limbs:
            a, r = limb["line"][:-1], limb["radii"]
            ab = limb["line"][1:] - a
            pa = p[:, None] - a
            t = np.clip((pa * ab).sum(-1) / (ab * ab).sum(-1), 0, 1)
            d = (np.linalg.norm(pa - ab * t[..., None], axis=-1) - (r[:-1] + (r[1:] - r[:-1]) * t)).min(1)
            total = d if total is None else melt(total, d, limb["blend"])
        for feature in self.features:
            total = feature(p, total)
        if self.hole is not None:
            total = self.hole["carve"](p, total, self.hole["grow"])
        return total.reshape(shape)

    def normal(self, p, e=0.03):
        d = [self.distance(p + np.eye(3)[k] * e) - self.distance(p - np.eye(3)[k] * e) for k in range(3)]
        return unit(np.stack(d, -1))

    def occlusion(self, p, n):
        out = np.zeros(p.shape[:-1])
        for h, w in ((0.15, 0.3), (0.45, 0.3), (1.1, 0.25), (2.2, 0.15)):
            q = p + n * h
            out += w * np.clip(1 - np.minimum(self.distance(q), np.maximum(q[..., 2], 0) + 0.02) / h, 0, 1)
        return 1 - out

    def frame(self, limb):
        """Axis, two cross directions and length of a limb."""
        if "path" not in limb:
            fine = np.linspace(0, 1, 65)
            path = resample(limb["line"], fine)
            tangent = unit(np.gradient(path, axis=0))
            side = [unit(np.cross(tangent[0], [0.31, 0.95, 0.05]))]
            for t in tangent[1:]:
                side.append(unit(side[-1] - t * (side[-1] @ t)))
            side = np.array(side)
            limb.update(fine=fine, path=path, tangent=tangent, side=side, up=np.cross(tangent, side), length=lengths(limb["line"])[-1])
        return limb

    def follow(self, limb, key, f):
        return np.stack([np.interp(f, limb["fine"], limb[key][:, k]) for k in range(3)], -1)

    def surface(self, limb, f, angle):
        """Walks from the axis of a limb outwards until the surface is reached."""
        self.frame(limb)
        axis = self.follow(limb, "path", f)
        ray = unit(self.follow(limb, "side", f)) * np.cos(angle)[..., None] + unit(self.follow(limb, "up", f)) * np.sin(angle)[..., None]
        radius = np.interp(f, np.linspace(0, 1, len(limb["radii"])), limb["radii"])
        t = radius * 0.25
        for _ in range(26):
            t = np.clip(t - self.distance(axis + ray * t[..., None]) * 0.85, 0.02, radius * limb["reach"])
        return axis, ray, t, radius

    def mesh(self):
        girths = {}

        def paint_all(index, points, s, angle, radius, rim=None, hide=None):
            normals = self.normal(points)
            shade = 0.25 + 0.75 * self.occlusion(points, normals)
            if self.crown is not None:
                shade = shade * lerp(self.shade, 1.0, self.crown.sky(points))
            colors = self.paint_bark(points, normals, s, angle, radius, index) * shade[..., None]
            if rim is not None:  # black inside, a lighter lip
                colors = colors * (lerp(1.0, 0.03, smooth(1.0, 0.8, rim)) * (1 + 0.3 * np.exp(-(((rim - 1.18) / 0.16) ** 2))))[..., None]
            girth = girths.setdefault(index, 2 * PI * float(np.mean(radius)))
            if self.calm:
                row, column = np.indices(angle.shape) % 2
                uv = np.stack([lerp(CALM[0], CALM[2], column), lerp(CALM[1], CALM[3], row)], -1)
            else:
                if girth > 0.7 * BARK_TILE:
                    u = angle / (2 * PI) * BARK_TILE * max(1, round(girth / BARK_TILE))
                else:  # mirrored at the back: no seam
                    u = np.broadcast_to(np.abs(np.linspace(-1, 1, angle.shape[1])) * girth * 0.5, angle.shape)
                uv = np.stack([u + 0.37 * index, s + 0.71 * index], -1)
            self.plant.grid("bark", points, normals, colors, uv, hide)

        for index, limb in enumerate(self.limbs):
            self.frame(limb)
            at, sides, total = limb["at"], limb["sides"], limb["length"]
            turn = np.linspace(0, 1, sides + 1) if limb["angles"] is None else np.asarray(limb["angles"], float)
            if limb["face"] is not None:
                side = limb["side"][0]
                turn = turn + (limb["face"] - math.degrees(math.atan2(side[1], side[0]))) / 360
            limb["turn"] = turn
            f = np.broadcast_to(at[:, None], (len(at), sides + 1))
            angle = 2 * PI * turn[None, :] + limb["twist"] * f * total
            open_ = index == 0 and self.hole is not None
            if open_:  # the trunk itself stays behind the patch of the hollow
                self.hole["grow"] = 1.3
            axis, ray, t, radius = self.surface(limb, f, angle)
            if limb["tip"]:
                t[-1] = t[-1] * 0.12
            points = axis + ray * t[..., None]
            paint_all(index, points, f * total, angle, radius, hide=self.rim(points) < 1.32 if open_ else None)
            if open_:
                self.hole["grow"] = 1.0
                self.mouth(limb, paint_all)

    def marks(self, index, f, angle, wide, high, color, lift=0.02):
        """Lens-shaped dark patches on the bark. `wide` in radians, `high` in units."""
        limb = self.frame(self.limbs[index])
        f, angle, wide, high = (np.asarray(v, float)[:, None] for v in (f, angle, wide, high))
        u = np.array([-1.0, -0.38, 0.38, 1.0, 0.38, -0.38])[None]
        v = np.array([0.0, 0.5, 0.5, 0.0, -0.5, -0.5])[None]
        axis, ray, t, radius = self.surface(limb, np.clip(f + v * high / limb["length"], 0, 1), angle + u * wide)
        points = axis + ray * (t + lift)[..., None]
        n = len(points)
        i = np.arange(n * 6).reshape(n, 6)
        faces = np.concatenate([i[:, q] for q in ([0, 5, 1], [1, 5, 4], [1, 4, 2], [2, 4, 3])])
        # Counter-clockwise from outside.
        a, b, c = (points.reshape(-1, 3)[faces[:, q]] for q in range(3))
        wrong = (np.cross(b - a, c - a) * ray.reshape(-1, 3)[faces[:, 0]]).sum(-1) < 0
        faces[wrong] = faces[wrong][:, ::-1]
        uv = np.stack(np.broadcast_arrays(lerp(CALM[0], CALM[2], u[0] / 2 + 0.5)[None], np.full((n, 1), lerp(CALM[1], CALM[3], 0.5)) + v * 0.05), -1)
        self.plant.add("bark", points, self.normal(points).reshape(-1, 3), color, uv.reshape(-1, 2), faces)


def bark_painter(ridge, groove, moss, seed, side=(-0.75, 0.55), moss_low=0.75, moss_high=0.25, fade=6.0, tint=None):
    """Bark with streaks along the wood, darker grooves and moss on one side and on top of branches."""
    ridge, groove, moss = col(ridge), col(groove), col(moss)
    toward = unit(np.array([side[0], side[1], 0.0]))

    def paint_bark(p, n, s, angle, radius, index):
        around = np.stack([np.cos(angle) * radius * 2.6, np.sin(angle) * radius * 2.6, np.broadcast_to(s * 0.22, angle.shape)], -1)
        streak = 0.6 * noise3(around * 1.4, seed + index) + 0.4 * noise3(around * 3.1 + 9, seed + index)
        broad = noise3(p * 0.35, seed + 3)
        c = lerp(groove, ridge, np.clip(0.58 + 0.55 * streak + 0.2 * broad, 0, 1)[..., None])
        if tint is not None:
            c = tint(c, p, n, s, angle, radius, index)
        amount = lerp(moss_high, moss_low, 1 - smooth(0.3, fade, p[..., 2]))
        cover = (n @ toward) * 0.55 + n[..., 2] * 0.5 + 0.55 * noise3(p * 0.8, seed + 5) + 0.25 * noise3(p * 2.3, seed + 6)
        m = smooth(0.95 - amount, 1.45 - amount, cover)
        tone = 0.85 + 0.3 * noise3(p * 1.7, seed + 8)
        return lerp(c, moss * np.array([1.0, 1.0, 1.0]) * tone[..., None], (m * 0.9)[..., None])

    return paint_bark


# ------------------------------------------------------------------------------------- crown

_DIRS = fibonacci(44)
_WEIGHTS = np.maximum(0.12, 0.3 + 0.7 * _DIRS[:, 2])


class Crown:
    """Leaf clumps: ellipsoids (x, y, z, rx, ry, rz)."""

    def __init__(self, plant, clumps, stops, density=0.3, hue=0.09, contrast=1.0):
        c = np.asarray(clumps, float)
        self.plant, self.c, self.r = plant, c[:, :3], c[:, 3:6]
        self.main, self.parent = len(c), np.arange(len(c))
        volume = self.r.prod(1)
        self.center = (self.c * volume[:, None]).sum(0) / volume.sum()
        self.stops, self.density, self.contrast = stops, density, contrast
        # Neighbouring clumps differ a little in hue and brightness (golden-ratio steps: never twice alike).
        step = (np.arange(len(c)) * 0.618 + plant.rng.uniform()) % 1
        self.hue = (step - 0.5) * 2 * hue
        self.value = np.exp(((step * 3.7) % 1 - 0.5) * 0.16)
        self.calibrate()

    def calibrate(self):
        self.scale = 1.0
        self.scale = float(np.percentile(self.sky(self.c + self.r * (0, 0, 1.0)), 85))

    def puffs(self, count, size=0.52, out=0.72, low=-0.35):
        """Adds small clumps on the big ones: a second, finer scale of bumps."""
        rng = self.plant.rng
        c, r, parent = [], [], []
        for k in range(self.main):
            d = fibonacci(count * 2, rng.uniform(0, 6.28))
            d = d[d[:, 2] > low]
            p = self.c[k] + d * self.r[k] * out
            q = np.linalg.norm((p[:, None] - self.c) / self.r, axis=-1)
            q[:, k] = 9
            p = p[q.min(1) > 0.8]
            p = p[np.sort(rng.permutation(len(p))[:count])]
            s = size * rng.uniform(0.85, 1.15, (len(p), 1))
            c.append(p)
            r.append(s * self.r[k].mean() * np.array([1.0, 1.0, 0.86]))
            parent.append(np.full(len(p), k))
        self.c, self.r = np.concatenate([self.c] + c), np.concatenate([self.r] + r)
        self.parent = np.concatenate([self.parent] + parent)
        self.hue = self.hue[self.parent] + np.where(np.arange(len(self.c)) >= self.main, rng.normal(0, 0.025, len(self.c)), 0)
        self.value = self.value[self.parent]
        self.calibrate()

    def sky(self, p):
        """How much sky light reaches a point inside the crown (1 = open sky)."""
        shape = p.shape[:-1]
        q = (p.reshape(-1, 3)[:, None] - self.c) / self.r
        c = (q * q).sum(-1) - 1
        total = 0.0
        for d, w in zip(_DIRS, _WEIGHTS):
            e = d / self.r
            a, b = (e * e).sum(-1), (q * e).sum(-1)
            root = np.sqrt(np.maximum(b * b - a * c, 0))
            depth = (np.maximum((-b + root) / a, 0) - np.maximum((-b - root) / a, 0)).sum(1)
            total = total + w * np.exp(-self.density * depth)
        return np.clip(total / _WEIGHTS.sum() / self.scale, 0, 1.1).reshape(shape)

    def normal(self, p, k):
        """80 % away from the clump centre (for a puff also from its clump), 20 % from the crown centre."""
        m = self.parent[k]
        near, big = unit((p - self.c[k]) / self.r[k] ** 2), unit((p - self.c[m]) / self.r[m] ** 2)
        return unit(0.8 * unit(0.55 * near + 0.45 * big) + 0.2 * unit(p - self.center))

    def color(self, p, n, k, shift=0.0):
        """`k` and `shift` may be arrays."""
        m = self.parent[k]
        out = np.linalg.norm((p - self.c[k]) / self.r[k], axis=-1)
        height = np.clip((p[..., 2] - self.c[m][..., 2]) / self.r[m][..., 2], -1.2, 1.2)
        tone = 0.5 * self.sky(p) + 0.12 * (n[..., 2] * 0.5 + 0.5) + 0.14 * smooth(0.45, 1.1, out) + 0.14 + 0.2 * height
        tone = np.clip((tone - 0.5) * self.contrast + 0.5 + shift, 0, 1)
        h = self.hue[k][..., None] * np.array([1.0, 0.12, -1.0])
        return ramp(self.stops, tone) * (1 + h) * self.value[k][..., None]

    def spots(self, k, count, rho, avoid=0.74):
        """Directions spread evenly over the part of a clump that no other clump hides."""
        rng, tries = self.plant.rng, count
        for _ in range(40):
            d = fibonacci(tries, rng.uniform(0, 6.28))
            axis = unit(rng.normal(size=3))
            d = d * 0.5 + 0.866 * np.cross(axis, d) + 0.5 * axis * (d @ axis)[:, None]  # turned by 60 degrees
            q = np.linalg.norm(((self.c[k] + d * self.r[k] * rho)[:, None] - self.c) / self.r, axis=-1)
            q[:, k] = 9
            if k >= self.main:
                q[:, self.parent[k]] = np.maximum(q[:, self.parent[k]], np.where(q[:, self.parent[k]] > 0.62, 9, 0))
            ok = np.nonzero(q.min(1) > avoid)[0]
            if len(ok) >= count:
                return d[rng.permutation(ok)[:count]]
            tries = int(tries * 1.2) + 2
        return d[ok]

    def dress(self, counts, cells, size, rho=(0.78, 1.0), out=0.5, around=0.8, up=0.3, tilt=0.4, fold=0.0, bend=0.12, shift=0.0, avoid=0.74, rows=1, start=0.45, upright=0.5, warp=0.15):
        """Covers the clumps with cards; `counts` is a dict {clump: number}.

        `out`, `around`, `up`  direction in which the twigs grow
        `tilt`                 how far a card may lean away from lying on the clump
        `upright`              flat cards on top and below lean by this much, so that they never look like lines
        """
        rng = self.plant.rng
        d, k = [], []
        for i, count in counts.items():
            if count >= 1:
                s = self.spots(i, int(count), sum(rho) / 2, avoid)
                d.append(s)
                k.append(np.full(len(s), i))
        d, k = np.concatenate(d), np.concatenate(k)
        n = len(d)
        normal = unit(d / self.r[k])
        flat = polar(0, 1) * 0 + unit(rng.normal(size=(n, 3)) * (1, 1, 0))
        flat = np.where((flat * normal).sum(-1, keepdims=True) < 0, -flat, flat)
        face = unit(normal * (1, 1, 1 - 0.35 * upright) + flat * upright * np.abs(normal[:, 2:]) * 1.3 + unit(rng.normal(size=(n, 3))) * tilt)
        lift = np.where(d[:, 2:] > -0.25, up, -0.5 * abs(up))
        tangent = unit(np.cross(normal, rng.normal(size=(n, 3))))
        grow = normal * out + tangent * around * rng.uniform(0.6, 1.3, (n, 1)) + UP * lift
        grow = unit(grow - face * (grow * face).sum(-1, keepdims=True))
        scale = rng.uniform(size[0], size[1], n)
        center = self.c[k] + d * self.r[k] * rng.uniform(rho[0], rho[1], (n, 1))
        base = center - grow * (scale * start)[:, None]
        names = rng.choice(cells, n)
        cards(self.plant, base, grow, face, scale, names, lambda p: self.normal(p, k[:, None, None]),
              lambda p, nn: self.color(p, nn, np.broadcast_to(k[:, None, None], p.shape[:-1]), shift), fold, bend, rows, warp=warp)

    def share(self, total, puffs=0.0):
        """Splits a number of cards over the clumps by their surface; `puffs` is the part for the puffs."""
        area = (self.r[:, 0] * self.r[:, 2]) ** 1.0
        small = np.arange(len(area)) >= self.main
        out = {}
        for mask, part in ((~small, 1 - puffs), (small, puffs)):
            if part > 0 and mask.any():
                for i in np.nonzero(mask)[0]:
                    out[int(i)] = round(total * part * area[i] / area[mask].sum())
        return out


def cards(plant, base, grow, face, size, cells, normal, color, fold=0.0, bend=0.0, rows=1, width=1.0, mirror=True, part=None, warp=0.0):
    """N leaf cards: they start at `base`, grow along `grow` and look towards `face`.

    fold  the middle line is raised by this share of the width (roof shape, 2 quads across)
    bend  the tip bows away from `face` by this share of the length
    part  (left, right) share of the cell width, for narrow strands
    warp  opposite corners are raised and lowered by this share of the size. The quad folds along its
          diagonal, so that a card seen from the side is still a leaf and not a line
    """
    base, grow, face = (np.asarray(v, float).reshape(-1, 3) for v in (base, grow, face))
    n = len(base)
    size, width = np.broadcast_to(size, (n,)), np.broadcast_to(width, (n,))
    cells = [cells] * n if isinstance(cells, str) else list(cells)
    boxes = np.array([CELLS[c]["tight"] for c in cells])
    kinds = np.array([CELLS[c]["grow"] for c in cells])
    if part is not None:
        lo, hi = (np.broadcast_to(np.asarray(v, float), (n,)) for v in part)
        w = boxes[:, 2] - boxes[:, 0]
        boxes[:, 0], boxes[:, 2] = boxes[:, 0] + w * lo, boxes[:, 0] + w * hi
    w, h = (boxes[:, 2] - boxes[:, 0]) * 4, (boxes[:, 3] - boxes[:, 1]) * 4
    sideways = kinds == "right"
    w, h = np.where(sideways, h, w) * size * width, np.where(sideways, w, h) * size
    side = np.cross(grow, face)
    folded = np.any(np.asarray(fold) != 0)
    a = np.linspace(-0.5, 0.5, 3 if folded else 2)[None, None, :, None]
    b = np.linspace(0, 1, rows + 1)[None, :, None, None]
    w4, h4 = w[:, None, None, None], h[:, None, None, None]
    fold4, bend4 = (np.broadcast_to(v, (n,))[:, None, None, None] for v in (fold, bend))
    points = (base[:, None, None] + side[:, None, None] * a * w4 + grow[:, None, None] * b * h4
              + face[:, None, None] * (fold4 * w4 * (0.5 - np.abs(a)) - bend4 * h4 * b * b
                                       + warp * plant.rng.choice([-1.0, 1.0], n)[:, None, None, None] * h4 * 2 * a * (2 * b - 1)))
    flip = plant.rng.choice([-1.0, 1.0], n) if mirror else np.ones(n)
    s = a[..., 0] * flip[:, None, None] + 0.5
    s, t = np.broadcast_arrays(s, b[..., 0])
    lo, hi = boxes[:, None, None, :2], boxes[:, None, None, 2:]
    up, down = np.stack([s, t], -1), np.stack([s, 1 - t], -1)
    along_u = np.stack([t, a[..., 0] + 0.5 + np.zeros_like(t)], -1)
    pick = kinds[:, None, None, None]
    uv = lo + (hi - lo) * np.where(pick == "right", along_u, np.where(pick == "down", down, up))
    normals = normal(points)
    colors = color(points, normals)
    r, c = points.shape[1:3]
    i = np.arange(n * r * c).reshape(n, r, c)
    faces = np.stack([i[:, :-1, :-1], i[:, :-1, 1:], i[:, 1:, 1:], i[:, 1:, :-1]], -1).reshape(-1, 4)
    plant.add("leaf", points, normals.reshape(-1, 3), colors.reshape(-1, 3), uv.reshape(-1, 2), faces)


# Vertex colours of the leaves (they multiply the atlas): cool and dark inside, warm and light outside.
OAK = [(0.0, (0.035, 0.10, 0.22)), (0.3, (0.11, 0.28, 0.31)), (0.6, (0.31, 0.54, 0.36)), (0.85, (0.60, 0.78, 0.40)), (1.0, (0.86, 0.95, 0.46))]


# -------------------------------------------------------------------------------------- oaks


def bough(start, end, rng, rise=0.35, wiggle=0.2, points=6):
    """The crooked line of a branch: first outwards, then up into its clump."""
    start, end = np.asarray(start, float), np.asarray(end, float)
    way = end - start
    flat = way * (1, 1, 0)
    a = start + flat * 0.38 + UP * way[2] * (0.38 - rise)
    b = start + flat * 0.78 + UP * way[2] * (0.78 - rise)
    t = np.linspace(0, 1, points)[:, None]
    line = (1 - t) ** 3 * start + 3 * t * (1 - t) ** 2 * a + 3 * t * t * (1 - t) * b + t**3 * end
    line[1:-1] += rng.normal(0, wiggle, (points - 2, 3)) * (1, 1, 0.6)
    return line


def roots(wood, azimuths, size):
    """Roots that flow out of the trunk, creep over the ground and dive into it."""
    rng = wood.plant.rng
    for a in azimuths:
        r, bend = rng.uniform(4.0, 5.2), rng.choice([-1, 1]) * rng.uniform(8, 20)
        line = [polar(a, 0.35, 2.7), polar(a, 1.1, 1.35), polar(a + bend * 0.4, 2.0, 0.5), polar(a + bend, 3.1, 0.13), polar(a + bend * 0.7, r, -0.5)]
        wood.limb(np.array(line) * size, np.array([0.6, 0.66, 0.5, 0.34, 0.1]) * size, 6, 5, at=(0.2, 0.42, 0.6, 0.78, 1), blend=0.55 * size)


def oak_a_clumps():
    ring = [(4, 8.3, 11.8, 3.6, 2.5), (60, 7.2, 12.7, 3.4, 2.4), (117, 7.7, 11.4, 3.5, 2.4), (177, 8.8, 12.4, 3.7, 2.6), (238, 7.2, 11.2, 3.4, 2.3), (298, 7.5, 12.6, 3.6, 2.5)]
    middle = [(28, 4.9, 16.2, 3.7, 2.8), (122, 5.1, 15.6, 3.6, 2.7), (208, 4.9, 16.6, 3.7, 2.8), (286, 4.7, 15.7, 3.6, 2.7)]
    out = [(*polar(a, r, z), s, s * 0.95, h) for a, r, z, s, h in ring + middle]
    out += [(0.7, 0.4, 18.7, 3.8, 3.7, 2.9), (*polar(187, 12.0, 9.9), 2.1, 2.0, 1.4), (*polar(338, 11.2, 9.6), 1.9, 1.8, 1.3)]
    return out


def oak_a():
    """The old oak of the pond: short thick trunk with a hollow, wide crown of clear clumps."""
    plant = Plant("oak_a", 11)
    rng = plant.rng
    crown = Crown(plant, oak_a_clumps(), OAK, density=0.26, contrast=1.3)
    big = crown.c[: crown.main].copy(), crown.r[: crown.main].copy()
    crown.puffs(4)
    wood = Wood(plant, bark_painter("#c2aa8f", "#7d6655", "#86a452", 4, (-0.9, -0.3)), crown)
    trunk = [(0, 0, -0.6), (0.05, 0, 0.8), (-0.2, 0.05, 2.4), (-0.45, 0.1, 4.0), (-0.2, 0.1, 5.7), (0.2, 0, 7.4), (0.35, 0.1, 9.4), (0.2, 0.2, 12.5), (0.6, 0.4, 17.2)]
    at = np.array([0, 0.045, 0.085, 0.125, 0.155, 0.18, 0.205, 0.23, 0.255, 0.28, 0.315, 0.36, 0.41, 0.47, 0.54, 0.66, 0.82, 1])
    around = np.array([-0.5, -0.41, -0.32, -0.235, -0.165, -0.105, -0.05, 0.0, 0.05, 0.105, 0.165, 0.235, 0.32, 0.41, 0.5])
    wood.limb(trunk, [1.75, 1.45, 1.28, 1.24, 1.36, 1.2, 0.85, 0.5, 0.2], 14, 18, at=at, angles=around, face=-78, reach=1.5)
    roots(wood, (14, 88, 152, 214, 306), 1.0)
    wood.knot((0.95, -0.55, 5.2), 0.5, 1.0)
    wood.knot((-1.3, -0.75, 2.3), 0.4, 0.9)
    for k, c in enumerate(big[0]):
        if k == 10:
            continue
        low = k < 6
        far = np.linalg.norm(c[:2])
        z = 6.1 + 0.22 * k if low else 8.6 + 0.35 * (k - 6)
        if k > 10:  # the outermost little clumps hang on the neighbouring boughs
            near = wood.lines[3 if k == 11 else 0]
            start = near[int(len(near) * 0.55)]
            wood.limb(bough(start, c, rng, 0.1, 0.15, 5), [0.26, 0.2, 0.16, 0.12, 0.08], 4, 4)
            continue
        start = np.array([0.0, 0.05, z])
        line = wood.limb(bough(start, c - UP * big[1][k][2] * 0.35, rng, 0.3 if low else 0.05, 0.2), np.linspace(0.68 if low else 0.5, 0.15, 6), 7 if low else 6, 7 if low else 5, reach=1.6)
        wood.lines.append(line)
        side_twigs(wood, line, c, big[1][k], 2 if low else 1)
    axis = np.array([-0.4, 0.09, 3.55])
    outward = polar(-78, 1.0)
    wood.hollow(axis + outward * 1.18, outward, (0.55, 0.82), 0.85)
    wood.mesh()
    crown.dress(crown.share(210), ["oak"], (3.2, 4.0), (0.5, 0.72), 0.3, 0.9, 0.1, 0.35, shift=-0.12)
    crown.dress(crown.share(960, 0.55), ["oak", "oak", "oak2"], (2.0, 2.9), (0.86, 1.02), 0.4, 0.9, 0.25, 0.4)
    crown.dress(crown.share(180, 0.6), ["oak", "oak", "oak2"], (2.0, 2.6), (0.95, 1.08), 0.7, 0.7, 0.45, 0.5, warp=0.2)
    return plant.build(22)


def oak_b_clumps():
    ring = [(-10, 9.2, 11.2, 3.6, 2.4), (46, 7.4, 13.2, 3.4, 2.5), (102, 7.2, 11.6, 3.3, 2.3), (158, 7.8, 13.6, 3.5, 2.5), (212, 7.6, 11.4, 3.5, 2.4), (264, 7.0, 12.6, 3.4, 2.4), (310, 7.4, 14.4, 3.1, 2.3)]
    middle = [(12, 5.4, 16.6, 3.5, 2.7), (98, 4.6, 16.8, 3.4, 2.6), (182, 4.9, 17.6, 3.6, 2.8), (258, 4.2, 16.4, 3.3, 2.6)]
    return [(*polar(a, r, z), s, s * 0.95, h) for a, r, z, s, h in ring + middle] + [(1.4, -0.3, 19.2, 3.3, 3.2, 2.6)]


def oak_b():
    """A slimmer oak that leans, with a knotty trunk and one long low bough."""
    plant = Plant("oak_b", 23)
    rng = plant.rng
    crown = Crown(plant, oak_b_clumps(), OAK, density=0.26, contrast=1.3)
    big = crown.c[: crown.main].copy(), crown.r[: crown.main].copy()
    crown.puffs(4)
    wood = Wood(plant, bark_painter("#bfa88e", "#7b6554", "#86a452", 31, (0.7, 0.6)), crown)
    trunk = [(0, 0, -0.6), (0.1, 0, 0.8), (0.5, -0.1, 2.4), (0.8, -0.1, 4.2), (0.5, 0, 6.0), (-0.1, 0.1, 7.8), (-0.4, 0.2, 9.8), (0.2, 0.1, 13.0), (1.3, -0.2, 17.6)]
    at = np.array([0, 0.045, 0.09, 0.135, 0.18, 0.23, 0.28, 0.33, 0.39, 0.45, 0.53, 0.66, 0.82, 1])
    wood.limb(trunk, [1.55, 1.25, 1.1, 1.08, 1.2, 1.05, 0.75, 0.46, 0.18], 14, 14, at=at, reach=1.5)
    roots(wood, (40, 108, 176, 238, 330), 0.9)
    wood.knot((1.75, -0.6, 3.6), 0.45, 0.8)
    wood.knot((-0.35, -0.95, 4.9), 0.34, 0.7)
    for k, c in enumerate(big[0][:-1]):
        low = k < 7
        z = 6.2 + 0.24 * k if low else 9.0 + 0.4 * (k - 7)
        start = resample(np.asarray(trunk, float), [(z + 0.6) / 18.4])[0]
        line = wood.limb(bough(start, c - UP * big[1][k][2] * 0.35, rng, 0.3 if low else 0.05, 0.2), np.linspace(0.6 if low else 0.44, 0.14, 6), 7 if low else 6, 7 if low else 5, reach=1.6)
        side_twigs(wood, line, c, big[1][k], 2 if low else 1)
    wood.mesh()
    crown.dress(crown.share(210), ["oak"], (3.2, 4.0), (0.5, 0.72), 0.3, 0.9, 0.1, 0.35, shift=-0.12)
    crown.dress(crown.share(1010, 0.55), ["oak", "oak", "oak2"], (2.0, 2.9), (0.86, 1.02), 0.4, 0.9, 0.25, 0.4)
    crown.dress(crown.share(180, 0.6), ["oak", "oak", "oak2"], (2.0, 2.6), (0.95, 1.08), 0.7, 0.7, 0.45, 0.5, warp=0.2)
    return plant.build(22)


def side_twigs(wood, line, clump, size, count, radius=0.16):
    """Twigs from a bough into its clump, so that no bare ends stick out."""
    rng = wood.plant.rng
    first = rng.uniform(0, 360)
    for i, t in enumerate((0.62, 0.76, 0.9)[:count]):
        p = line[int((len(line) - 1) * t)]
        end = clump + polar(first + 360 * i / count + rng.uniform(-30, 30), 0.55, rng.uniform(-0.1, 0.25)) * size
        wood.limb([p, lerp(p, end, 0.5) - UP * 0.12, end], [radius, radius * 0.7, radius * 0.3], 3, 3)


# ----------------------------------------------------------------------------- linden and birch

LINDEN = [(0.0, (0.03, 0.10, 0.20)), (0.3, (0.09, 0.28, 0.28)), (0.6, (0.25, 0.54, 0.36)), (0.85, (0.52, 0.78, 0.43)), (1.0, (0.78, 0.95, 0.50))]
BIRCH = [(0.0, (0.07, 0.16, 0.24)), (0.3, (0.18, 0.35, 0.31)), (0.6, (0.44, 0.66, 0.34)), (0.85, (0.80, 0.88, 0.38)), (1.0, (0.98, 0.98, 0.46))]


def linden_clumps():
    out = []
    for i, d in enumerate(fibonacci(16, 0.7)):
        s = 2.7 + 0.25 * math.sin(i * 2.3)
        if d[2] > -0.86:
            squeeze = 1 - 0.16 * max(d[2], 0)
            out.append((*(d * (4.1 * squeeze, 4.1 * squeeze, 4.0) + (0, 0, 9.5)), s, s, s * 0.86))
    return out + [(0, 0, 9.2, 3.6, 3.6, 3.4)]


def linden_a():
    """The round tree of the town square."""
    plant = Plant("linden_a", 41)
    rng = plant.rng
    crown = Crown(plant, linden_clumps(), LINDEN, density=0.28, contrast=1.3)
    big = crown.c[: crown.main].copy(), crown.r[: crown.main].copy()
    crown.puffs(3, 0.46, 0.68)
    wood = Wood(plant, bark_painter("#bbab99", "#7c6c60", "#86a452", 51), crown)
    trunk = [(0, 0, -0.5), (0.03, 0, 1.0), (-0.08, 0.05, 2.6), (0.05, 0, 4.2), (0.1, 0.05, 6.5), (0, 0, 9.5), (0.1, 0, 12.5)]
    wood.limb(trunk, [0.95, 0.74, 0.66, 0.68, 0.52, 0.34, 0.14], 12, 12, at=[0, 0.05, 0.1, 0.16, 0.23, 0.3, 0.37, 0.44, 0.52, 0.64, 0.8, 1], reach=1.5)
    for a in (30, 105, 170, 250, 320):
        wood.limb([polar(a, 0.2, 1.5), polar(a, 0.65, 0.7), polar(a + 5, 1.2, 0.2), polar(a - 5, 1.9, -0.4)], [0.34, 0.36, 0.26, 0.1], 5, 4, at=(0.2, 0.5, 0.75, 1), blend=0.4)
    for k, c in enumerate(big[0][:-1]):
        if k % 2 == 0 or c[2] < 9:
            start = np.array([0.05, 0, 4.0 + 0.32 * k])
            wood.limb(bough(start, c - UP * 0.4, rng, 0.0, 0.15, 5), np.linspace(0.3, 0.08, 5), 5, 5, reach=1.6)
    wood.mesh()
    crown.dress(crown.share(120), ["linden"], (2.8, 3.6), (0.5, 0.72), 0.3, 0.9, 0.1, 0.35, shift=-0.12)
    crown.dress(crown.share(1020, 0.5), ["linden"], (1.7, 2.4), (0.86, 1.02), 0.4, 0.9, 0.1, 0.4)
    crown.dress(crown.share(120, 0.6), ["linden"], (1.7, 2.2), (0.95, 1.08), 0.7, 0.7, 0.4, 0.5, warp=0.2)
    return plant.build(16)


BIRCH_TRUNK = [(0, 0, -0.5), (0.05, 0, 1.2), (0.32, 0.05, 3.6), (0.36, 0.1, 6.2), (0.05, 0.1, 9.0), (-0.1, 0, 12.0), (0.15, 0, 15.0), (0.2, 0, 17.6)]


def birch_boughs():
    """Branches that rise steeply and hang over at the end."""
    line, out, n = np.asarray(BIRCH_TRUNK, float), [], 17
    for i in range(n):
        t = i / (n - 1)
        z = 4.7 + 10.6 * t
        a, reach, rise = i * 137.5 + 20, lerp(4.4, 1.0, t**1.15) * (1.0, 0.66, 0.86)[i % 3], lerp(2.9, 1.7, t)
        start = np.array([np.interp(z, line[:, 2], line[:, q]) for q in range(3)])
        out.append(np.array([start, start + polar(a, reach * 0.3, rise * 0.62), start + polar(a + 5, reach * 0.68, rise), start + polar(a + 9, reach, rise * 0.8)]))
    return out


def birch_clumps():
    """Slim tassels that hang from the branches, with sky between them."""
    out = []
    for i, line in enumerate(birch_boughs()):
        long = float(np.linalg.norm((line[-1] - line[0]) * (1, 1, 0)))
        for t in ((0.5, 0.78, 1.0) if long > 3.2 else (0.62, 1.0) if long > 1.5 else (0.9,)):
            q = resample(spline(line, 24), [t])[0]
            s = (0.86 if t == 1.0 else 0.72) * (1.12 - 0.02 * i) + 0.06 * math.sin(i * 2.1 + t * 5)
            out.append((*(q - UP * 1.15 * s), s, s, 1.75 * s))
    return out + [(0.2, 0, 16.7, 0.6, 0.6, 1.35)]


def tassels(plant, crown, lines, per, size, width):
    """Hanging sprays along branches: one card arches over, the next one falls straight down from it."""
    rng = plant.rng
    base, grow, scale = [], [], []
    for i, points in enumerate(lines):
        line = spline(points, 24)
        way = (line[-1] - line[0]) * (1, 1, 0)
        n = max(int(round(per * (0.7 + np.linalg.norm(way)))), 2)
        turn = rng.uniform(0, 360)
        for j in range(n):
            q = resample(line, [lerp(0.3, 1.0, (j + rng.uniform(0.1, 0.9)) / n)])[0]
            turn += 137.5
            side = unit(unit(way) * 0.55 + polar(turn, 1.0))
            s = rng.uniform(*size) * lerp(1.0, 0.72, i / len(lines))
            for d in (side * rng.uniform(0.5, 1.0) + UP * rng.uniform(-0.75, 0.15), side * rng.uniform(0.0, 0.22) - UP):
                d = unit(d)
                base.append(q)
                grow.append(d)
                scale.append(s)
                q = q + d * s * 0.6
    top = resample(np.asarray(BIRCH_TRUNK, float), [0.93])[0]
    for i in range(max(int(per * 2), 3)):  # the leader
        base.append(top + UP * rng.uniform(-0.5, 0.5))
        grow.append(unit(polar(i * 137.5, rng.uniform(0.15, 0.5)) + UP))
        scale.append(0.62 * size[1])
    base, grow, scale = np.array(base), np.array(grow), np.array(scale)
    face = unit(np.cross(grow, rng.normal(size=grow.shape)))
    middle = base + grow * scale[:, None] * 0.5
    k = np.linalg.norm((middle[:, None] - crown.c) / crown.r, axis=-1).argmin(1)[:, None, None]
    cards(plant, base, grow, face, scale, "birch", lambda q: crown.normal(q, k),
          lambda q, m: crown.color(q, m, np.broadcast_to(k, q.shape[:-1])), bend=0.1, warp=0.14, width=width)


def birch(name, seed, per, size, width, far=False):
    """White, slim, airy; the twigs hang."""
    plant = Plant(name, seed)
    rng = plant.rng
    crown = Crown(plant, birch_clumps(), BIRCH, density=0.2, contrast=1.25)
    wood = Wood(plant, birch_bark(71), crown, calm=True, shade=0.92)
    lines = birch_boughs()
    wood.limb(BIRCH_TRUNK, [0.66, 0.46, 0.38, 0.33, 0.27, 0.19, 0.11, 0.03], 5 if far else 10, 6 if far else 13,
              at=(0, 0.08, 0.24, 0.5, 0.75, 1) if far else (0, 0.05, 0.1, 0.16, 0.24, 0.32, 0.41, 0.5, 0.6, 0.7, 0.8, 0.9, 1), reach=1.5)
    if far:
        for line in lines[:4]:
            wood.limb(line, [0.15, 0.11, 0.07, 0.03], 3, 3, reach=1.6)
        wood.mesh()
        tassels(plant, crown, lines, per, size, width)
        return plant.build(18)
    for a in (20, 140, 260):
        wood.limb([polar(a, 0.1, 1.0), polar(a, 0.42, 0.45), polar(a + 6, 0.85, 0.05), polar(a, 1.3, -0.35)], [0.22, 0.24, 0.16, 0.06], 5, 4, at=(0.2, 0.5, 0.75, 1), blend=0.25)
    marks = []
    for line in lines:
        wood.limb(line, [0.13, 0.095, 0.06, 0.025], 4, 4, reach=1.6)
        marks.append((line[0][2], math.atan2(*(line[-1] - line[0])[1::-1])))
    wood.mesh()
    # Dark marks: many short ones, and a "moustache" below every branch.
    n = 58
    f = 0.07 + 0.72 * np.sort(rng.uniform(0, 1, n)) ** 1.25
    long = rng.uniform(0.5, 1.0, n)
    dark = col("#37302f")
    wood.marks(0, f, rng.uniform(0, 2 * PI, n), 0.2 + 0.5 * long * rng.uniform(0.6, 1.2, n), 0.05 + 0.075 * long, dark)
    side = wood.limbs[0]["side"][0]
    zero = math.atan2(side[1], side[0])
    z, a = (np.array(v) for v in zip(*marks))
    ok = z < 12.5
    wood.marks(0, (z[ok] - 0.16 + 0.5) / 18.1, a[ok] - zero, np.full(ok.sum(), 0.7), np.full(ok.sum(), 0.3), dark, 0.03)
    tassels(plant, crown, lines, per, size, width)
    return plant.build(18)


def birch_a():
    return birch("birch_a", 61, 5.4, (1.5, 2.1), 0.8)


def birch_bark(seed):
    """White bark, warm shadows, black and cracked at the foot, dark thin branches."""
    white, warm, dark = col("#fffdf6"), col("#e6d6c6"), col("#3d3534")

    def paint_bark(p, n, s, angle, radius, index):
        c = lerp(white, warm, np.clip(0.28 + 0.4 * noise3(p * (1.4, 1.4, 0.7), seed), 0, 1)[..., None])
        thin = smooth(0.13, 0.05, radius)
        foot = smooth(2.3, 0.2, p[..., 2] + 1.3 * noise3(p * (1.6, 1.6, 0.8), seed + 2))
        return lerp(c, dark, np.clip(foot * 0.9 + thin * 0.8, 0, 0.92)[..., None])

    return paint_bark


# ------------------------------------------------------------------------------------ willows

WILLOW = [(0.0, (0.045, 0.13, 0.22)), (0.3, (0.14, 0.32, 0.32)), (0.6, (0.38, 0.62, 0.34)), (0.85, (0.72, 0.86, 0.38)), (1.0, (0.92, 0.96, 0.44))]


def strand_path(base, radius, height, azimuth, start, low, sway=0.0, drift=0.0):
    """A hanging twig: it follows the dome of its tuft from the angle `start` and falls down from the rim."""
    t = np.linspace(math.radians(start), math.radians(86), 14)
    flat, z = np.sin(t) * radius, np.cos(t) * height + base[2]
    down = np.linspace(0, 1, 14)[1:]
    flat = np.concatenate([flat, flat[-1] + (0.22 * np.sin(down * 2.4) + drift * down)])
    z = np.concatenate([z, z[-1] + (min(low, z[-1] - 0.6) - z[-1]) * down])
    a = math.radians(azimuth) + np.radians(sway) * np.linspace(0, 1, len(z)) ** 2
    return np.stack([base[0] + flat * np.cos(a), base[1] + flat * np.sin(a), z], -1)


def hang(plant, crown, strands, stretch=1.2):
    """Chains of willow cards along lines: (line, foot of the tuft, width, clump, yaw, tone, hue, narrow)."""
    rng = plant.rng
    groups = {1: [], 2: [], 3: []}
    for line, foot, width, k, yaw, tone, hue, narrow in strands:
        total = lengths(line)[-1]
        long = width * stretch * (2 if narrow else 1)
        n = max(int(round(total / (long * 0.88))), 1)
        half, flip, turn = rng.integers(2) * 0.5, rng.uniform() < 0.5, rng.uniform(-60, 60)
        low = line[-1, 2]
        for i in range(n):
            a, b = max(i * total / n - 0.12 * long, 0), (i + 1) * total / n
            d = resample(line, np.array([a, a + 0.05, b - 0.05, b]) / total)
            bend = math.degrees(math.acos(min(unit(d[1] - d[0]) @ unit(d[3] - d[2]), 1)))
            rows = 1 if bend < 9 else 2 if bend < 34 else 3
            left, top, right, bottom = [CELLS["willow2" if i == n - 1 else "willow"]["tight"][q] for q in (0, 3, 2, 1)]
            if narrow:
                left, right = left + (right - left) * half, left + (right - left) * (half + 0.5)
            u = (right, left) if flip else (left, right)
            at = np.linspace(a, b, rows + 1) / total
            groups[rows].append((resample(line, at), foot, width, k, yaw + turn * (at - 0.5), tone, hue, *u, top, bottom, low))
    for rows, items in groups.items():
        if not items:
            continue
        line, foot, width, k, yaw, tone, hue, u0, u1, v0, v1, low = (np.array(v) for v in zip(*items))
        k = k.astype(int)
        tangent = unit(np.gradient(line, axis=1))
        out = (line - foot[:, None]) * np.stack([np.ones(line.shape[:2]), np.ones(line.shape[:2]), (line[..., 2] > foot[:, None, 2]) * 1.0], -1)
        out = unit(out - tangent * (out * tangent).sum(-1, keepdims=True))
        y = np.radians(yaw)[..., None]
        out = out * np.cos(y) + np.cross(tangent, out) * np.sin(y)
        side = np.cross(tangent, out)
        a = np.array([-0.5, 0.5])[None, None, :, None]
        points = line[:, :, None] + side[:, :, None] * a * width[:, None, None, None]
        b = np.broadcast_to(np.linspace(0, 1, rows + 1)[None, :, None], points.shape[:3])
        u = np.where(a[..., 0] < 0, u0[:, None, None], u1[:, None, None])
        uv = np.stack(np.broadcast_arrays(u, v0[:, None, None] + (v1 - v0)[:, None, None] * b), -1)
        kk = np.broadcast_to(k[:, None, None], points.shape[:3])
        normals = crown.normal(points, kk)
        tips = 0.12 * smooth(3.0, 0.0, points[..., 2] - low[:, None, None])
        colors = crown.color(points, normals, kk, tone[:, None, None] + tips) * (1 + hue[:, None, None, None] * np.array([1.0, 0.1, -1.0]))
        n, r = points.shape[0], rows + 1
        i = np.arange(n * r * 2).reshape(n, r, 2)
        faces = np.stack([i[:, :-1, 0], i[:, :-1, 1], i[:, 1:, 1], i[:, 1:, 0]], -1).reshape(-1, 4)
        plant.add("leaf", points, normals.reshape(-1, 3), colors.reshape(-1, 3), uv.reshape(-1, 2), faces)


def willow(name, seed, trunk, radii, tufts, corridor, dense=1.0, wide=1.0, far=False, wood_seed=None):
    """Cascades of hanging twigs. tufts: (azimuth, distance, top, radius, height of the dome, lower end, spread).

    `corridor` = (from x, to x): below z = 9 nothing hangs there, so the bat can fly through along Y.
    """
    plant = Plant(name, seed)
    rng = plant.rng
    clumps = [(*polar(a, d, (top + low) / 2), r * 0.95, r * 0.95, (top - low) / 2) for a, d, top, r, h, low, spread in tufts]
    crown = Crown(plant, clumps, WILLOW, density=0.13, hue=0.06, contrast=1.25)
    wood = Wood(plant, bark_painter("#bcab8a", "#786753", "#8fac54", wood_seed or seed, (-0.6, 0.6)), crown)
    line = np.asarray(trunk, float)
    at = np.array([0, 0.06, 0.12, 0.18, 0.25, 0.32, 0.4, 0.48, 0.57, 0.68, 0.82, 1])
    wood.limb(trunk, radii, 6 if far else 14, 6 if far else 12, at=at[[0, 2, 4, 6, 8, 11]] if far else at, reach=1.5)
    if not far:
        roots(wood, (10, 80, 150, 215, 290), 0.88)
        wood.knot(line[2] + polar(-60, radii[2] * 0.95), 0.42, 0.8)
        wood.knot(line[3] + polar(-120, radii[3] * 0.9), 0.36, 0.7)
    for i, (a, d, top, r, h, low, spread) in enumerate(tufts):
        if i == 0 or (far and i > 4):
            continue
        end = polar(a, d, top - 1.1)
        start = resample(line, [0.5 + 0.055 * (i % 5) + (0.12 if i < 5 else 0)])[0]
        peak = lerp(start, end, 0.62) + UP * (1.0 if i < 5 else 0.9)
        t = np.linspace(0, 1, 6)[:, None]
        curve = (1 - t) ** 2 * start + 2 * t * (1 - t) * (2 * peak - (start + end) / 2) + t * t * end
        curve[1:-1] += rng.normal(0, 0.16, (4, 3))
        wood.limb(curve, np.linspace(0.46 if i < 5 else 0.34, 0.09, 6), 3 if far else 6 if i < 5 else 5, 3 if far else 6, reach=1.6)
    wood.mesh()
    strands = []
    for k, (a, d, top, r, h, low, spread) in enumerate(tufts):
        base = polar(a, d, top - h)
        n = max(int(round(dense * r * spread / 180 * 6.6)), 3)
        tone, hue = rng.normal() * 0.03, 0.0
        for j in range(n):
            f = ((j + rng.uniform(0.15, 0.85)) / n) * 2 - 1
            layer = j % (2 if far else 3)
            begin = [rng.uniform(3, 18), rng.uniform(20, 42), rng.uniform(38, 60)][layer]
            out = [0.22, 0.0, -0.4][layer] + rng.uniform(-0.18, 0.18) + 0.5 * far
            narrow = layer == 0 and not far
            end = low + 3.4 * rng.uniform(0, 1) ** 1.7 + 1.6 * abs(f) ** 2
            b = a + spread * f
            foot = base + polar(b, r + out)
            if corridor:  # an arch: high in the middle, lower towards its sides
                x = abs(foot[0] - (corridor[0] + corridor[1]) / 2) / ((corridor[1] - corridor[0]) / 2)
                if x < 1.2:
                    end = max(end, 9.0 + 3.4 * math.sqrt(max(1 - (x / 1.2) ** 2, 0)) * rng.uniform(0.35, 1.0))
            strands.append((
                strand_path(base, r + out, h + out * 0.6, b, begin, end, rng.uniform(-5, 5), rng.uniform(-0.1, 0.5)), base,
                (rng.uniform(1.0, 1.35) if narrow else rng.uniform(1.8, 2.4)) * wide, k, rng.uniform(-36, 36),
                tone + rng.normal() * 0.05 + (0.05, 0.0, -0.12)[layer] - 0.06 * far, hue + rng.normal() * 0.05, narrow,
            ))
    hang(plant, crown, strands, 1.75 if far else 1.2)
    return plant.build(20)


WILLOW_A = (
    (0, 0.3, 20.0, 4.0, 4.2, 9.6, 180), (28, 4.5, 17.4, 3.5, 3.6, 6.4, 130), (106, 4.4, 18.3, 3.6, 3.8, 6.8, 130), (190, 4.7, 17.0, 3.7, 3.6, 5.6, 130), (266, 4.3, 17.9, 3.5, 3.7, 7.0, 130),
    (-6, 7.6, 14.8, 3.2, 3.2, 3.0, 118), (60, 7.0, 13.8, 3.0, 3.0, 3.4, 112), (116, 7.5, 14.6, 3.2, 3.2, 3.0, 116), (170, 8.1, 13.4, 3.3, 3.1, 3.2, 116), (226, 7.7, 14.8, 3.2, 3.2, 3.0, 116), (286, 7.2, 13.7, 3.0, 3.0, 3.4, 112),
)
WILLOW_B = (
    (90, 0.3, 20.0, 3.7, 4.2, 9.0, 180), (150, 4.0, 17.7, 3.3, 3.5, 6.2, 130), (222, 4.2, 16.7, 3.4, 3.5, 5.8, 130), (318, 4.0, 18.0, 3.3, 3.6, 6.8, 130), (50, 4.2, 16.9, 3.3, 3.5, 6.4, 130),
    (186, 7.0, 14.4, 3.1, 3.2, 3.1, 118), (246, 6.6, 13.2, 2.9, 2.9, 3.5, 112), (300, 6.9, 14.6, 3.0, 3.1, 3.0, 116), (0, 7.2, 13.4, 3.1, 3.0, 3.2, 116), (62, 6.9, 14.4, 3.0, 3.1, 3.0, 116), (122, 6.6, 13.4, 2.9, 2.9, 3.4, 112),
)
WILLOW_A_TRUNK = [(0, 0, -0.6), (0.1, 0, 1.2), (-0.35, 0, 3.2), (-1.1, 0.1, 5.3), (-1.3, 0.2, 7.4), (-0.7, 0.2, 9.6), (0, 0.1, 12.0), (0.3, 0, 16.5)]


def willow_a():
    """The weeping willow of the pond: bent trunk, cascades of twigs, a passage beside the trunk."""
    return willow("willow_a", 83, WILLOW_A_TRUNK, [1.5, 1.2, 1.08, 1.05, 1.08, 0.8, 0.5, 0.2], WILLOW_A, (1.4, 7.0), 1.34)


def willow_b():
    trunk = [(0, 0, -0.6), (-0.1, 0, 1.1), (0.45, 0.1, 2.8), (1.3, 0.1, 4.6), (1.2, 0, 6.8), (0.3, -0.1, 8.8), (-0.3, 0, 11.6), (-0.2, 0, 16.2)]
    return willow("willow_b", 97, trunk, [1.35, 1.1, 0.96, 0.95, 1.0, 0.75, 0.48, 0.2], WILLOW_B, (-6.6, -1.2), 1.4)


# ------------------------------------------------------------------------------------ spruces

SPRUCE = [(0.0, (0.05, 0.13, 0.20)), (0.35, (0.13, 0.31, 0.29)), (0.65, (0.31, 0.57, 0.38)), (1.0, (0.74, 0.92, 0.48))]


def boughs(plant, items, rows, fold=0.15, cell="spruce", stops=None, warp=0.0):
    """Arched spruce boughs or fern fronds: (start, azimuth, first and last slope, length, width, roll, tone, hue, height share)."""
    start, azimuth, first, last, length, width, roll, tone, hue, t = (np.array(v, float) for v in zip(*items))
    a = np.radians(azimuth)
    d = np.stack([np.cos(a), np.sin(a), np.zeros(len(a))], -1)
    fine = np.linspace(0, 1, 6 * rows + 1)
    slope = np.radians(first[:, None] + (last - first)[:, None] * fine**1.15)
    step = np.diff(fine)
    flat = np.concatenate([np.zeros((len(a), 1)), np.cumsum((np.cos(slope[:, 1:]) + np.cos(slope[:, :-1])) / 2 * step, 1)], 1)[:, ::6]
    rise = np.concatenate([np.zeros((len(a), 1)), np.cumsum((np.sin(slope[:, 1:]) + np.sin(slope[:, :-1])) / 2 * step, 1)], 1)[:, ::6]
    slope, b = slope[:, ::6], fine[::6]
    line = start[:, None] + (d[:, None] * flat[..., None] + UP * rise[..., None]) * length[:, None, None]
    tangent = d[:, None] * np.cos(slope)[..., None] + UP * np.sin(slope)[..., None]
    side = np.broadcast_to(np.cross(d, UP)[:, None], tangent.shape)
    up = np.cross(side, tangent)
    r = np.radians(roll)[:, None, None]
    side, up = side * np.cos(r) + up * np.sin(r), up * np.cos(r) - side * np.sin(r)
    x = np.array([-0.5, 0.5] if warp else [-0.5, 0.0, 0.5])[None, None, :, None]
    w = width[:, None, None, None]
    points = line[:, :, None] + side[:, :, None] * x * w - up[:, :, None] * np.abs(x) * 2 * fold * w
    if warp:  # two columns only: the quads fold along their diagonals
        points = points + up[:, :, None] * warp * w * 2 * x * (1 - 2 * (np.arange(rows + 1) % 2))[None, :, None, None]
    left, bottom, right, top = CELLS[cell]["tight"]
    flip = plant.rng.choice([-1.0, 1.0], len(a))[:, None, None]
    u = (left + right) / 2 + (right - left) * x[..., 0] * flip
    uv = np.stack(np.broadcast_arrays(u, bottom + (top - bottom) * b[None, :, None]), -1)
    middle = line[:, rows // 2 if rows > 1 else 0] + (0 if rows > 1 else tangent[:, 0] * length[:, None] * 0.45)
    center = middle - UP * (0.42 * width + 0.16 * length)[:, None]
    axis = points * (0, 0, 1) - UP * 2.0
    normals = unit(0.8 * unit(points - center[:, None, None]) + 0.2 * unit(points - axis))
    light = 0.06 + 0.54 * smooth(0.12, 1.0, b)[None, :, None] + 0.2 * (normals[..., 2] * 0.5 + 0.5) + 0.12 * t[:, None, None] + tone[:, None, None]
    colors = ramp(stops or SPRUCE, np.clip(light, 0, 1)) * (1 + hue[:, None, None, None] * np.array([1.0, 0.1, -1.0]))
    n, m = len(a), rows + 1
    i = np.arange(points[..., 0].size).reshape(n, m, -1)
    faces = np.stack([i[:, :-1, :-1], i[:, :-1, 1:], i[:, 1:, 1:], i[:, 1:, :-1]], -1).reshape(-1, 4)
    plant.add("leaf", points, normals.reshape(-1, 3), colors.reshape(-1, 3), uv.reshape(-1, 2), faces)
    return line, d


def combs(plant, line, d, length, tone, share=0.36):
    """Twigs hanging from boughs like a comb: vertical sheets below the lines."""
    left, bottom, right, top = CELLS["spruce2"]["tight"]
    n, m = line.shape[:2]
    drop = (length * share)[:, None, None] * UP
    points = np.stack([line + UP * 0.06, line - drop], 2)
    b = np.linspace(0, 1, m)
    u = np.broadcast_to((left + (right - left) * b)[None, :, None], (n, m, 2))
    v = np.broadcast_to(np.array([top, bottom])[None, None], (n, m, 2))
    normals = np.broadcast_to(unit(d + UP * 0.12)[:, None, None], points.shape)
    light = 0.04 + 0.46 * smooth(0.1, 1.0, b)[None, :, None] + np.array([0.06, 0.0])[None, None] + tone[:, None, None]
    colors = ramp(SPRUCE, np.clip(np.broadcast_to(light, (n, m, 2)), 0, 1))
    i = np.arange(n * m * 2).reshape(n, m, 2)
    faces = np.stack([i[:, :-1, 0], i[:, :-1, 1], i[:, 1:, 1], i[:, 1:, 0]], -1).reshape(-1, 4)
    plant.add("leaf", points, normals.reshape(-1, 3), colors.reshape(-1, 3), np.stack([u, v], -1).reshape(-1, 2), faces)


def spruce(name, seed, height, radius, foot, gap=(1.7, 0.78), around=(13, 6), far=False):
    """Tiers of drooping boughs around the trunk, a dark skirt inside that closes the gaps."""
    plant = Plant(name, seed)
    rng = plant.rng
    wood = Wood(plant, bark_painter("#b3947f", "#745b4f", "#7f9c50", seed))
    lean = np.random.default_rng(seed).normal(0, 0.12, (3, 2))
    trunk = [(0, 0, -0.5), (0, 0, 0.7), (*lean[0], height * 0.3), (*lean[1], height * 0.6), (*lean[2] * 0.6, height * 0.95)]
    thick = height * 0.024
    rings = 5 if far else 9
    wood.limb(trunk, [thick * 1.75, thick * 1.12, thick * 0.85, thick * 0.5, 0.03], 5 if far else 8, rings, at=np.linspace(0, 1, rings) ** 1.5, reach=1.8)
    for a in () if far else (25, 145, 260):
        wood.limb([polar(a, 0.1, thick * 1.6), polar(a, thick * 0.9, thick * 0.8), polar(a + 8, thick * 1.9, 0.1), polar(a, thick * 3.1, -0.4)], [thick * 0.5, thick * 0.55, thick * 0.4, thick * 0.12], 5, 4, at=(0.2, 0.5, 0.75, 1), blend=thick * 0.6)
    wood.mesh()
    line = np.asarray(trunk, float)
    groups, inside, z, k = {1: [], 2: [], 3: []}, [], foot + 0.03 * height, 0
    while z < height * 0.925:
        t = (z - foot) / (height - foot)
        full = radius * (1 - t) ** 0.9 + 0.3
        step = lerp(gap[0], gap[1], t)
        middle = np.array([np.interp(z, line[:, 2], line[:, 0]), np.interp(z, line[:, 2], line[:, 1]), z])
        n = max(int(round(lerp(around[0], around[1], t))), 3)
        for i in range(n):
            a = 360 * (i + 0.5 * (k % 2)) / n + rng.uniform(-8, 8) + 17 * k
            long = full * 1.1 * (1.0, 0.84)[i % 2] * rng.uniform(0.9, 1.1)
            wide = long * 0.78 * (1 + 0.3 * t) * rng.uniform(0.9, 1.1)
            rows = (2 if t < 0.42 else 1) if far else 3 if t < 0.55 else 2
            groups[rows].append((middle + UP * rng.uniform(-0.16, 0.16) * step, a, lerp(8, 44, t**1.4) - 4 * far + rng.normal() * 5, lerp(-52, -4, t) - 8 * far + rng.normal() * 6, long * (1.06 if far else 1), wide * (1.3 if far else 1), rng.normal() * 9, rng.normal() * 0.05 - 0.05 * far, rng.normal() * 0.05, t))
        n = max(int(round(n * 0.5)), 3)
        for i in range(n):
            a = 360 * (i + 0.5 * ((k + 1) % 2)) / n + rng.uniform(-12, 12) + 40 * k
            long = min(full * 0.72, step * 1.9)
            inside.append((middle + UP * (0.55 if far else 0.35) * step, a, -28, -66, long, long * (1.25 if far else 1.05), 0, -0.2, rng.normal() * 0.05, t))
        z += step
        k += 1
    for rows, items in groups.items():
        if items:
            path, d = boughs(plant, items, rows, warp=0.12 if far else 0)
            if not far and rows > 1:
                t = np.array([i[9] for i in items])
                pick = np.nonzero(t < 0.78)[0][::1 if rows == 3 else 2]
                combs(plant, path[pick], d[pick], np.array([items[q][4] for q in pick]), np.array([items[q][7] - 0.06 for q in pick]))
    boughs(plant, inside, 1, 0.1, warp=0.12)
    # The leading shoot: crossed upright twigs.
    n = 3
    top = np.array([[line[-1][0], line[-1][1], height * 0.855]] * n)
    turn = [polar(180 * i / n + 10, 1.0) for i in range(n)]
    cards(plant, top, np.tile(UP, (n, 1)), turn, height * 0.15, "spruce", lambda q: unit(unit(q * (1, 1, 0) + 1e-6) + UP * 0.7),
          lambda q, m: ramp(SPRUCE, np.clip(0.5 + 0.45 * smooth(height * 0.86, height, q[..., 2]), 0, 1)), width=0.5)
    return plant.build(height)


def spruce_a():
    return spruce("spruce_a", 101, 26, 6.6, 4.9)


def spruce_b():
    return spruce("spruce_b", 107, 17, 4.8, 3.4, (1.3, 0.66), (12, 6))


# ------------------------------------------------------------------- distant versions of the trees


def simple_tree(name, seed, height, clumps, stops, cells, count, size, trunk, radii, bark, density=0.26, contrast=1.3, limbs=4, grow=(0.5, 0.8, 0.25), calm=False, **options):
    """The same clumps with few big cards."""
    plant = Plant(name, seed)
    crown = Crown(plant, clumps, stops, density=density, contrast=contrast)
    wood = Wood(plant, bark, crown, calm)
    wood.limb(trunk, radii, 6, 5, reach=1.6)
    line = np.asarray(trunk, float)
    for k in range(limbs):
        c = crown.c[k]
        start = resample(line, [0.36])[0]
        wood.limb([start, lerp(start, c, 0.5) - UP * 0.5, c], [radii[1] * 0.45, radii[1] * 0.3, 0.1], 3, 3)
    wood.mesh()
    crown.dress(crown.share(count), cells, size, (0.7, 0.98), *grow, 0.4, upright=0.6, **options)
    return plant.build(height)


def oak_lod():
    trunk = [(0, 0, -0.6), (-0.1, 0, 1.4), (-0.3, 0.1, 5.0), (0.3, 0, 9.0), (0.6, 0.4, 16.5)]
    return simple_tree("oak_lod", 12, 22, oak_a_clumps(), OAK, ["oak"], 196, (3.7, 4.8), trunk, [2.5, 1.5, 1.35, 0.85, 0.2], bark_painter("#c2aa8f", "#7d6655", "#86a452", 4))


def linden_lod():
    trunk = [(0, 0, -0.5), (0, 0, 1.0), (0, 0, 4.0), (0.1, 0, 7.5), (0, 0, 12.0)]
    return simple_tree("linden_lod", 42, 16, linden_clumps(), LINDEN, ["linden"], 200, (3.05, 3.8), trunk, [1.2, 0.76, 0.66, 0.45, 0.14], bark_painter("#bbab99", "#7c6c60", "#86a452", 51), shift=0.05)


def birch_lod():
    return birch("birch_lod", 62, 1.75, (2.1, 2.7), 1.0, True)


def willow_lod():
    return willow("willow_lod", 84, WILLOW_A_TRUNK, [2.0, 1.25, 1.1, 1.05, 1.08, 0.8, 0.5, 0.2], WILLOW_A, (1.4, 7.0), 0.29, 2.2, True, 83)


def spruce_lod():
    return spruce("spruce_lod", 101, 26, 6.6, 5.3, (1.7, 0.95), (10, 5), True)


def solid(name, seed, rings, sides, dark, light, trunk, height, squash=None):
    """A closed low-poly silhouette with soft normals."""
    plant = Plant(name, seed)
    rng = plant.rng
    dark, light = col(dark), col(light)
    points, normals = [], []
    for k, (r, z, up) in enumerate(rings):
        a = 2 * PI * (np.arange(sides + 1) % sides + 0.5 * (k % 2)) / sides
        wobble = 1 + rng.uniform(-0.12, 0.12, sides)[np.arange(sides + 1) % sides]
        lift = rng.uniform(-0.14, 0.14, sides)[np.arange(sides + 1) % sides] * (r > 0.1)
        p = np.stack([np.cos(a) * r * wobble, np.sin(a) * r * wobble, np.full(sides + 1, z) + lift], -1)
        points.append(p)
        normals.append(unit(np.stack([np.cos(a), np.sin(a), np.full(sides + 1, up)], -1)))
    points, normals = np.array(points), np.array(normals)
    tone = np.clip(0.12 + 0.55 * points[..., 2] / height + 0.4 * normals[..., 2], 0, 1)
    faces = []
    for k in range(len(rings) - 1):
        for i in range(sides):
            a, b, c, d = k * (sides + 1) + i, k * (sides + 1) + i + 1, (k + 1) * (sides + 1) + i + 1, (k + 1) * (sides + 1) + i
            if rings[k][0] > 0.01:
                faces.append((a, b, c))
            if rings[k + 1][0] > 0.01:
                faces.append((a, c, d))
    plant.add("skin", points, normals.reshape(-1, 3), lerp(dark, light, tone[..., None]).reshape(-1, 3), np.zeros((points[..., 0].size, 2)), faces)
    if trunk:
        r, top = trunk
        a = 2 * PI * np.arange(4) / 3
        ring = np.stack([np.cos(a), np.sin(a)], -1)
        p = np.concatenate([np.concatenate([ring * r * 1.3, np.full((4, 1), -0.5)], 1), np.concatenate([ring * r, np.full((4, 1), top)], 1)])
        nn = np.concatenate([ring, np.zeros((4, 1))], 1)
        plant.add("skin", p, np.concatenate([nn, nn]), col("#5d4c42"), np.zeros((8, 2)), [q for i in range(3) for q in ((i, i + 1, i + 5), (i, i + 5, i + 4))])
    return plant.build(height)


def spruce_far():
    rings = [(5.6, 1.9, -0.3), (2.7, 8.6, 0.6), (4.3, 7.4, 0.1), (1.8, 14.6, 0.6), (3.0, 13.4, 0.2), (0.0, 22.0, 1.2)]
    return solid("spruce_far", 5, rings, 6, "#23494a", "#6d9a6c", (0.5, 2.6), 22)


def round_far():
    rings = [(0.0, 4.4, -2.0), (4.9, 5.2, -0.5), (6.6, 8.6, 0.05), (5.4, 12.6, 0.7), (0.0, 16.0, 3.0)]
    return solid("round_far", 9, rings, 7, "#2a5a4c", "#85ae68", (0.7, 5.0), 16)


# -------------------------------------------------------------------------- bushes, fern, grass


def bush(name, seed, height, clumps, count, cells, size, stops, stems):
    plant = Plant(name, seed)
    crown = Crown(plant, clumps, stops, density=0.55, contrast=1.35)
    wood = Wood(plant, bark_painter("#ab9280", "#725c50", "#86a452", seed), crown)
    for i, c in enumerate(crown.c[:stems]):
        foot = polar(360 * i / stems + 20, 0.22, -0.3)
        wood.limb([foot, lerp(foot, c, 0.4) + UP * 0.25, c], [0.11, 0.08, 0.03], 4, 3)
    wood.mesh()
    sprigs = count // 5
    crown.dress(crown.share(count - sprigs), cells, size, (0.7, 1.0), 0.45, 0.8, 0.3, 0.4, start=0.45)
    crown.dress(crown.share(sprigs), cells, (size[0] * 0.8, size[1] * 0.95), (0.95, 1.12), 0.9, 0.3, 0.9, 0.5, shift=0.06, start=0.35)
    return plant.build(height)


def bush_a():
    clumps = [(-0.2, 0.1, 1.75, 1.2, 1.15, 1.0), (1.35, 0.3, 1.2, 1.0, 0.95, 0.85), (-1.5, -0.25, 1.0, 0.95, 0.9, 0.75), (0.45, -1.15, 0.85, 0.9, 0.85, 0.7), (-0.5, 1.2, 1.0, 0.95, 0.9, 0.8), (2.15, -0.35, 0.65, 0.6, 0.6, 0.5)]
    return bush("bush_a", 131, 3, clumps, 308, ["bush"], (0.95, 1.45), BUSH, 5)


def bush_b():
    clumps = [(0.25, 0, 3.0, 0.95, 0.9, 0.95), (0.95, 0.35, 1.95, 1.0, 0.95, 0.95), (-0.95, 0.15, 2.2, 0.95, 0.95, 0.95), (-0.25, -0.95, 1.4, 0.95, 0.95, 0.85), (0.15, 1.05, 1.4, 0.95, 0.9, 0.85), (-1.35, -0.6, 0.95, 0.75, 0.7, 0.65), (1.35, -0.55, 0.95, 0.75, 0.7, 0.65)]
    return bush("bush_b", 139, 4, clumps, 308, ["linden", "bush"], (1.1, 1.6), BUSH, 5)


def tuft(name, seed, height, count, cells, size, lean, bend, rows, fold, spread, stops, up=0.8, width=1.0):
    """Cards that start together at the ground and bend outwards."""
    plant = Plant(name, seed)
    rng = plant.rng
    a = 360 * (np.arange(count) + rng.uniform(-0.25, 0.25, count)) / count * (2 if count > 6 else 1) + 15
    out = np.array([polar(v, 1.0) for v in a])
    tilt = np.linspace(lean[0], lean[1], count)[rng.permutation(count)][:, None]
    grow = unit(UP + out * tilt)
    face = unit(np.cross(np.cross(grow, -out), grow))
    twist = np.radians(rng.uniform(-18, 18, count))[:, None]
    face = face * np.cos(twist) + np.cross(grow, face) * np.sin(twist)
    scale = rng.uniform(size[0], size[1], count)
    names = [cells[i % len(cells)] for i in range(count)]
    hue = rng.normal(0, 0.06, count)[:, None, None, None] * np.array([1.0, 0.1, -1.0])

    def normal(p):
        return unit(UP * up + unit(p * (1, 1, 0) + 1e-6) * (1 - up) + unit(p - UP * height * 0.2) * 0.35)

    cards(plant, out * spread - UP * 0.06, grow, face, scale, names, normal,
          lambda p, n: ramp(stops, np.clip(0.12 + 0.95 * smooth(0, height, p[..., 2]), 0, 1)) * (1 + hue), fold, bend, rows, width=width)
    return plant.build(height)


GRASS = [(0.0, (0.07, 0.19, 0.17)), (0.4, (0.20, 0.42, 0.23)), (1.0, (0.56, 0.74, 0.32))]
FERN = [(0.0, (0.06, 0.18, 0.18)), (0.4, (0.17, 0.42, 0.25)), (0.75, (0.36, 0.64, 0.32)), (1.0, (0.62, 0.86, 0.40))]
BUSH = [(0.0, (0.03, 0.10, 0.17)), (0.35, (0.10, 0.28, 0.23)), (0.7, (0.29, 0.54, 0.30)), (1.0, (0.62, 0.82, 0.40))]


def fern_a():
    """A shuttlecock of arching fronds, younger upright ones in the middle."""
    plant = Plant("fern_a", 151)
    rng = plant.rng
    items = []
    for i in range(12):
        inner = i >= 8
        n = 4 if inner else 8
        a = 360 * (i + 0.4 * inner) / n + rng.uniform(-13, 13)
        long = rng.uniform(1.9, 2.3) if inner else rng.uniform(2.3, 3.0)
        first, last = (86, 30) if inner else (76, -38)
        items.append((polar(a, 0.08, -0.12), a, first + rng.normal() * 4, last + rng.normal() * 10, long, long * 0.4, rng.normal() * 12, 0.08 * inner, rng.normal() * 0.06, 0.3))
    boughs(plant, items, 4, 0.12, "fern", FERN)
    return plant.build(2.2)


def grass_a():
    return tuft("grass_a", 157, 1.2, 12, ["grass"], (1.4, 1.8), (0.06, 0.5), 0.2, 2, 0.0, 0.16, GRASS)


def grass_b():
    return tuft("grass_b", 163, 2, 12, ["reed", "grass"], (2.2, 2.7), (0.04, 0.32), 0.17, 2, 0.0, 0.22, GRASS)


# ----------------------------------------------------------------------------------- pictures
#
# Night pictures use the light of the game (src/view/surface.ts, sky.ts, post.ts), rebuilt with shader
# nodes: a sun lamp gives the part with shadows, everything else is emission without bounces.

NIGHT = dict(top="#33479a", bottom="#141537", moon="#a9c2ff", power=1.15, haze_low="#243a86", haze_high="#0c1440", haze_moon="#5d78c4", haze=0.0021, mist=0.012, fall=0.045)
FOG = dict(NIGHT, haze=0.0034, mist=0.02, fall=0.07)
FINISH = {  # gloss, shine, through, rim as in src/view/finishes.ts
    "leaf": (16, 0.1, 1.0, 0.12), "bark": (20, 0.1, 0.0, 0.3), "skin": (30, 0.4, 0.15, 0.4), "ground": (14, 0.05, 0.0, 0.0),
}


class Graph:
    """Short notation for shader nodes; arguments are sockets or constants."""

    def __init__(self, tree):
        self.nodes, self.links = tree.nodes, tree.links
        self.nodes.clear()

    def new(self, kind, **settings):
        node = self.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.links.new(value, socket)
        elif hasattr(socket.default_value, "__len__"):
            n = len(socket.default_value)
            value = [float(v) for v in value] if hasattr(value, "__len__") else [float(value)] * 3
            socket.default_value = (value + [1.0])[:n]
        else:
            socket.default_value = float(value)

    def math(self, op, *values):
        node = self.new("ShaderNodeMath", operation=op)
        for socket, value in zip(node.inputs, values):
            self.put(socket, value)
        return node.outputs[0]

    def vec(self, op, a, b=None):
        node = self.new("ShaderNodeVectorMath", operation=op)
        self.put(node.inputs[0], a)
        if b is not None:
            self.put(node.inputs["Scale"] if op == "SCALE" else node.inputs[1], b)
        return node.outputs["Value" if op in ("DOT_PRODUCT", "LENGTH") else "Vector"]

    def add(self, *values):
        out = values[0]
        for v in values[1:]:
            out = self.vec("ADD", out, v)
        return out

    def step(self, a, b, x):
        node = self.new("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        for i, v in enumerate((x, a, b, 0.0, 1.0)):
            self.put(node.inputs[i], v)
        return node.outputs[0]

    def mix(self, a, b, t):
        return self.add(self.vec("SCALE", a, self.math("SUBTRACT", 1.0, t)), self.vec("SCALE", b, t))

    def up(self, v):
        node = self.new("ShaderNodeSeparateXYZ")
        self.links.new(v, node.inputs[0])
        return node.outputs["Z"]

    def image(self, file, vector=None, color=True, extension="REPEAT"):
        node = self.new("ShaderNodeTexImage", extension=extension)
        node.image = bpy.data.images.load(os.path.join(SOURCE if file == "leaves.png" else TEXTURES, file), check_existing=True)
        node.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
        if vector is not None:
            self.links.new(vector, node.inputs["Vector"])
        return node

    def haze(self, direction, toward, mood):
        """Colour of the air in a direction."""
        near = self.math("MAXIMUM", self.vec("DOT_PRODUCT", direction, toward), 0.0)
        glow = self.math("ADD", self.math("MULTIPLY", self.math("POWER", near, 5.0), 0.55), self.math("MULTIPLY", self.math("POWER", near, 24.0), 0.45))
        base = self.mix(srgb(mood["haze_low"]), srgb(mood["haze_high"]), self.step(-0.1, 0.55, self.up(direction)))
        return self.add(base, self.vec("SCALE", srgb(mood["haze_moon"]), glow))


def night_surface(g, name, color, normal, ao, toward, mood, eye):
    """lightSurface() and atmosphere() of the game. Returns the closure."""
    gloss, shine, through, rim = FINISH[name]
    moon, top = np.array(srgb(mood["moon"])) * mood["power"], np.array(srgb(mood["top"]))
    view = g.new("ShaderNodeNewGeometry").outputs["Incoming"]
    facing = g.vec("DOT_PRODUCT", normal, toward)
    soft = through * 0.35
    direct = g.math("MAXIMUM", g.math("DIVIDE", g.math("ADD", facing, soft), 1 + soft), 0.0)
    half = g.vec("NORMALIZE", g.vec("ADD", view, toward))
    spark = g.math("MULTIPLY", g.math("POWER", g.math("MAXIMUM", g.vec("DOT_PRODUCT", normal, half), 0.0), gloss), shine)
    spark = g.math("MULTIPLY", spark, g.math("GREATER_THAN", facing, -0.1))
    edge = g.math("POWER", g.math("SUBTRACT", 1.0, g.math("MAXIMUM", g.vec("DOT_PRODUCT", normal, view), 0.0)), 3.5)
    edge = g.math("MULTIPLY", g.math("MULTIPLY", edge, rim), ao)
    shine_through = g.math("MULTIPLY", g.math("POWER", g.math("MAXIMUM", g.math("MULTIPLY", g.vec("DOT_PRODUCT", view, toward), -1.0), 0.0), 3.0), 1.2)
    shine_through = g.math("MULTIPLY", g.math("ADD", shine_through, g.math("MULTIPLY", g.math("MAXIMUM", g.math("MULTIPLY", facing, -1.0), 0.0), 0.55)), through * 1.35)
    juicy = g.vec("MULTIPLY", color, g.vec("ADD", color, (0.35, 0.35, 0.35)))
    white = g.math("ADD", spark, g.math("MULTIPLY", edge, 0.385))
    sun = g.add(g.vec("SCALE", color, g.math("MULTIPLY", direct, 1.5)), g.vec("SCALE", (1, 1, 1), white), g.vec("SCALE", juicy, g.math("MULTIPLY", shine_through, 0.65)))
    ambient = g.mix(srgb(mood["bottom"]), tuple(top), g.math("ADD", g.math("MULTIPLY", g.up(normal), 0.5), 0.5))
    own = g.add(
        g.vec("MULTIPLY", color, g.vec("SCALE", ambient, g.math("MULTIPLY", ao, 1.55))),
        g.vec("SCALE", tuple(moon * 0.165 + top * 0.4), edge),
        g.vec("MULTIPLY", juicy, g.vec("SCALE", tuple(moon), g.math("MULTIPLY", shine_through, 0.35))),
    )
    away = g.vec("SCALE", view, -1.0)
    far = g.new("ShaderNodeCameraData").outputs["View Distance"]
    slope = g.math("ADD", g.math("MULTIPLY", g.up(away), mood["fall"]), 1e-6)
    slab = g.math("DIVIDE", g.math("SUBTRACT", 1.0, g.math("EXPONENT", g.math("MULTIPLY", g.math("MULTIPLY", far, slope), -1.0))), slope)
    thick = g.math("ADD", g.math("MULTIPLY", far, mood["haze"]), g.math("MULTIPLY", slab, mood["mist"] * math.exp(-max(float(eye[2]), -20) * mood["fall"])))
    clear = g.math("EXPONENT", g.math("MULTIPLY", thick, -1.0))
    own = g.add(g.vec("SCALE", own, clear), g.vec("SCALE", g.haze(away, toward, mood), g.math("SUBTRACT", 1.0, clear)))
    body, glow, both = g.new("ShaderNodeBsdfDiffuse"), g.new("ShaderNodeEmission"), g.new("ShaderNodeAddShader")
    g.put(body.inputs["Color"], g.vec("SCALE", sun, clear))
    g.put(body.inputs["Normal"], toward)  # answers to the lamp with the plain shadow, the cosine is in the colour
    g.put(glow.inputs["Color"], own)
    g.links.new(body.outputs[0], both.inputs[0])
    g.links.new(glow.outputs[0], both.inputs[1])
    return both.outputs[0]


def day_surface(g, name, color, normal, ao):
    front = g.new("ShaderNodeBsdfDiffuse")
    g.put(front.inputs["Color"], g.vec("SCALE", color, ao))
    g.put(front.inputs["Normal"], normal)
    if name != "leaf":
        return front.outputs[0]
    back, both = g.new("ShaderNodeBsdfTranslucent"), g.new("ShaderNodeMixShader")
    g.put(back.inputs["Color"], color)
    g.put(back.inputs["Normal"], normal)
    both.inputs[0].default_value = 0.3
    g.links.new(front.outputs[0], both.inputs[1])
    g.links.new(back.outputs[0], both.inputs[2])
    return both.outputs[0]


def dress_materials(surface):
    """Gives `bark`, `leaf`, `skin` and the ground their textures. `surface` turns colour and normal into a closure."""
    for name in ("leaf", "bark", "skin", "ground"):
        mat = material(name)
        mat.use_nodes = True
        mat.cycles.emission_sampling = "NONE"
        g = Graph(mat.node_tree)
        out = g.new("ShaderNodeOutputMaterial")
        geo = g.new("ShaderNodeNewGeometry")
        paint_ = g.new("ShaderNodeVertexColor", layer_name=COLOR).outputs["Color"]
        normal, ao, alpha = geo.outputs["Normal"], 1.0, None
        if name == "leaf":
            tex = g.image("leaves.png")
            color = g.vec("MULTIPLY", paint_, g.vec("SCALE", tex.outputs["Color"], 2.1))
            # Cycles turns the normals of back faces around; the game keeps those of leaves.
            normal = g.vec("SCALE", normal, g.math("MULTIPLY_ADD", geo.outputs["Backfacing"], -2.0, 1.0))
            alpha = g.math("GREATER_THAN", tex.outputs["Alpha"], 0.45)
        elif name == "bark":
            uv = g.vec("SCALE", g.new("ShaderNodeUVMap").outputs[0], 1 / BARK_TILE)
            color = g.vec("MULTIPLY", paint_, g.vec("SCALE", g.image("bark_c.webp", uv).outputs["Color"], 2.0))
            relief = g.new("ShaderNodeNormalMap")
            relief.inputs["Strength"].default_value = 1.2
            g.put(relief.inputs["Color"], g.image("bark_n.webp", uv, False).outputs["Color"])
            normal = relief.outputs[0]
            split = g.new("ShaderNodeSeparateXYZ")
            g.links.new(g.image("bark_m.webp", uv, False).outputs["Color"], split.inputs[0])
            ao = g.math("MULTIPLY_ADD", split.outputs["X"], 0.55, 0.45)
        elif name == "ground":
            place = g.vec("SCALE", geo.outputs["Position"], 1 / 6)
            spots = g.new("ShaderNodeTexNoise")
            g.put(spots.inputs["Vector"], geo.outputs["Position"])
            spots.inputs["Scale"].default_value = 0.09
            tone = g.mix(srgb("#3f7a4a"), srgb("#6d9a4e"), spots.outputs[0])
            color = g.vec("MULTIPLY", tone, g.vec("SCALE", g.image("moss_c.webp", place).outputs["Color"], 2.0))
        else:
            color = paint_
        closure = surface(g, name, color, normal, ao)
        if alpha is not None:
            cut = g.new("ShaderNodeMixShader")
            g.links.new(alpha, cut.inputs[0])
            g.links.new(g.new("ShaderNodeBsdfTransparent").outputs[0], cut.inputs[1])
            g.links.new(closure, cut.inputs[2])
            closure = cut.outputs[0]
        g.links.new(closure, out.inputs["Surface"])


def night_sky(world, toward, radius, mood):
    g = Graph(world.node_tree)
    out, glow = g.new("ShaderNodeOutputWorld"), g.new("ShaderNodeBackground")
    d = g.vec("NORMALIZE", g.new("ShaderNodeTexCoord").outputs["Generated"])
    up = g.up(d)
    color = g.mix(srgb("#33479c"), srgb("#141d5c"), g.step(-0.02, 0.28, up))
    color = g.mix(color, srgb("#070a26"), g.step(0.2, 0.85, up))
    color = g.mix(color, tuple(1.1 * c for c in srgb(mood["haze_low"])), g.step(0.05, -0.12, up))
    stars = g.new("ShaderNodeTexVoronoi")
    g.put(stars.inputs["Vector"], d)
    stars.inputs["Scale"].default_value = 85
    bright = g.math("POWER", g.up(stars.outputs["Color"]), 6.0)
    spot = g.math("MULTIPLY", g.step(0.13, 0.0, stars.outputs["Distance"]), g.math("MULTIPLY", bright, 1.6))
    color = g.add(color, g.vec("SCALE", (0.8, 0.88, 1.2), g.math("MULTIPLY", spot, g.step(0.0, 0.2, up))))
    right = unit(np.cross(toward, UP))
    top = np.cross(right, toward)
    x, y = (g.math("DIVIDE", g.vec("DOT_PRODUCT", d, tuple(v)), math.sin(radius)) for v in (right, top))
    r = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", x, x), g.math("MULTIPLY", y, y)))
    front = g.math("GREATER_THAN", g.vec("DOT_PRODUCT", d, tuple(toward)), 0.0)
    out_ = g.math("MAXIMUM", g.math("SUBTRACT", r, 1.0), 0.0)
    halo = g.math("ADD", g.math("MULTIPLY", g.math("EXPONENT", g.math("MULTIPLY", out_, -1.15)), 0.75), g.math("MULTIPLY", g.math("EXPONENT", g.math("MULTIPLY", out_, -0.28)), 0.5))
    color = g.add(color, g.vec("SCALE", srgb(mood["haze_moon"]), g.math("MULTIPLY", halo, front)))
    place = g.new("ShaderNodeCombineXYZ")
    g.put(place.inputs[0], g.math("MULTIPLY_ADD", x, 0.497, 0.5))
    g.put(place.inputs[1], g.math("MULTIPLY_ADD", y, 0.497, 0.5))
    tone = g.vec("DOT_PRODUCT", g.image("moon.webp", place.outputs[0], extension="CLIP").outputs["Color"], (0.333, 0.333, 0.333))
    light = g.mix((0.7, 0.78, 1.05), (1.28, 1.16, 0.9), g.step(0.35, 0.9, tone))
    color = g.mix(color, g.vec("SCALE", light, g.math("MULTIPLY_ADD", tone, 1.9, 0.45)), g.math("MULTIPLY", g.step(1.0, 0.98, r), front))
    g.put(glow.inputs["Color"], g.vec("SCALE", color, g.new("ShaderNodeLightPath").outputs["Is Camera Ray"]))
    g.links.new(glow.outputs[0], out.inputs["Surface"])


def develop(file, out, exposure=1.08, bloom=0.75):
    """The post processing of the game: bloom, film curve, grading, vignette."""
    import OpenImageIO as oiio

    image = oiio.ImageInput.open(file)
    x = np.asarray(image.read_image("float"), dtype=np.float64)[..., :3]
    image.close()
    peak = x.max(-1, keepdims=True)
    part = np.maximum(np.clip(peak - 0.35, 0, 1) ** 2 * 0.5, peak - 0.85) / np.maximum(peak, 1e-4)
    level, levels = np.minimum(x, 24) * np.clip(part, 0, 1), []
    for _ in range(6):
        h, w = level.shape[0] // 2, level.shape[1] // 2
        level = level.reshape(h, 2, w, 2, 3).mean((1, 3))
        soft = np.pad(level, ((1, 1), (1, 1), (0, 0)), mode="edge")
        soft = (soft[:-2] + 2 * soft[1:-1] + soft[2:]) / 4
        level = (soft[:, :-2] + 2 * soft[:, 1:-1] + soft[:, 2:]) / 4
        levels.append(level)
    glow = levels[5]
    for i in range(5, 0, -1):
        glow = enlarge(glow) * (0.85 if i > 3 else 0.75) + levels[i - 1]
    x = (x + enlarge(glow) * bloom) * exposure + (0, 0, 0.012)
    v = x @ np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]]).T
    v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)
    x = np.clip(v @ np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]]).T, 0, 1)
    grey = (x @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    x = 0.18 + (grey + (x - grey) * 1.12 - 0.18) * 1.04
    h, w = x.shape[:2]
    cy, cx = np.meshgrid((np.arange(h) + 0.5) / h - 0.5, (np.arange(w) + 0.5) / w - 0.5, indexing="ij")
    x = x * (1 - 0.32 * smooth(0.12, 0.72, (cx**2 + cy**2) * 1.35))[..., None]
    write_png(out, np.round(to_srgb(x) * 255).astype(np.uint8))


def look_at(obj, eye, target):
    obj.location = Vector(eye)
    obj.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()


def shot(name, objs, eye, target, fov=50, size=(1024, 1024), mood=NIGHT, moon=(8, 24, 9), samples=48, ground=True, ortho=None):
    """A picture of the objects. `moon`: azimuth from the view direction, elevation, radius in degrees; mood None = day."""
    scene = bpy.context.scene
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    hidden = [o for o in scene.objects if o not in objs and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    made = []

    def new(data_name, data):
        obj = link(bpy.data.objects.new(data_name, data))
        made.append(obj)
        return obj

    cam = bpy.data.cameras.new("Shot")
    cam.clip_end = 3000
    if ortho:
        cam.type, cam.ortho_scale = "ORTHO", ortho
    else:
        cam.sensor_fit, cam.angle = "VERTICAL", math.radians(fov)
    scene.camera = new("Shot", cam)
    look_at(scene.camera, eye, target)

    def sun(color, strength, toward, angle):
        light = bpy.data.lights.new("Sun", "SUN")
        light.color, light.energy, light.angle = [float(c) for c in color], strength, math.radians(angle)
        look_at(new("Sun", light), toward, (0, 0, 0))

    view = unit((target - eye) * (1, 1, 0))
    right = np.cross(view, UP)
    old_world, scene.world = scene.world, bpy.data.worlds.new("Shot")
    scene.world.use_nodes = True
    render_setup(size, samples)
    if mood:
        az, el, radius = (math.radians(v) for v in moon)
        toward = unit((view * math.cos(az) + right * math.sin(az)) * math.cos(el) + UP * math.sin(el))
        dress_materials(lambda g, n, c, normal, ao: night_surface(g, n, c, normal, ao, tuple(toward), mood, eye))
        night_sky(scene.world, toward, radius, mood)
        sun(np.array(srgb(mood["moon"])) * mood["power"], PI, toward, 0.6)
        scene.cycles.max_bounces = 0
        scene.render.image_settings.file_format, scene.render.image_settings.color_depth = "OPEN_EXR", "32"
    else:
        dress_materials(day_surface)
        background = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
        background.inputs["Color"].default_value = (*srgb("#9fb6d6"), 1)
        sun((1.0, 0.95, 0.86), 3.0, -view * 0.7 - right * 0.8 + UP * 1.1, 2)
        scene.render.image_settings.file_format, scene.render.image_settings.color_depth = "PNG", "8"
    if ground:
        mesh = bpy.data.meshes.new("Ground")
        mesh.from_pydata([(-900, -900, 0), (900, -900, 0), (900, 900, 0), (-900, 900, 0)], [], [(0, 1, 2, 3)])
        mesh.materials.append(material("ground"))
        new("Ground", mesh)
    out = os.path.join(CAPTURES, f"{name}.png")
    raw = os.path.join(CAPTURES, f"_{name}.exr") if mood else out
    scene.render.filepath = raw
    bpy.ops.render.render(write_still=True)
    if mood:
        develop(raw, out)
        os.remove(raw)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    for o in hidden:
        o.hide_render = False
    scene.world = old_world
    print("PICTURE", os.path.relpath(out, ROOT))
    return out


def render_setup(size, samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.cycles.use_light_tree = False
    scene.cycles.transparent_max_bounces = 128
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces = 5, 3
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU"
    except Exception as error:  # noqa: BLE001 - the CPU works too
        print("Cycles on CPU:", error)
    scene.view_settings.view_transform = "AgX"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.image_settings.color_mode = "RGB"


def portrait(obj, views=("night", "day", "close")):
    """The whole plant at night and by day, and what the bat sees from 8 units away."""
    lo, hi = (np.array(v) for v in bounds([obj]))
    height, wide = hi[2], max(hi[0] - lo[0], hi[1] - lo[1])
    reach = max(height, wide) / (2 * math.tan(math.radians(22))) * 1.12
    middle = np.array([0, 0, height * 0.5])
    direction = unit(np.array([0.35, -1.0, 0.0]))
    if "night" in views:
        shot(f"trees-{obj.name}-night", [obj], middle + direction * reach + UP * height * -0.28, middle + UP * height * 0.04, 48, moon=(-5, 21, 11))
    if "day" in views:
        shot(f"trees-{obj.name}-day", [obj], middle + unit(np.array([-0.5, -1.0, 0.0])) * reach + UP * height * 0.1, middle, 48, mood=None)
    if "trunk" in views:
        shot(f"trees-{obj.name}-trunk", [obj], polar(-90, 9.5, 5.5), (0, 0, 4.2), 55, (1024, 1024), None)
    if "close" in views:
        shot(f"trees-{obj.name}-close", [obj], direction * (wide / 2 + 8) + UP * height * 0.52, UP * height * 0.6, 60, (1152, 768), moon=(26, 24, 8))


def contact_sheet(name, objs, columns=5, cell=240):
    """All assets side by side, scaled to the same size, by day (above) and at night (below)."""
    rows = math.ceil(len(objs) / columns)
    pictures = []
    copies = []
    for i, o in enumerate(objs):
        lo, hi = (np.array(v) for v in bounds([o]))
        k = 0.86 / max(hi[2], (hi[0] - lo[0]) * 0.98)
        copy = o.copy()
        link(copy)
        copy.scale = (k,) * 3
        copy.location = (i % columns - (columns - 1) / 2 - (lo[0] + hi[0]) / 2 * k, 0, (rows - 1) / 2 - i // columns - 0.45)
        copies.append(copy)
    size = (columns * cell, rows * cell)
    for mood, tag in ((None, "day"), (NIGHT, "night")):
        file = shot(f"_{name}-{tag}", copies, (0, -60, 4.0), (0, 0, 0), size=(size[0] // 64 * 64, size[1] // 64 * 64), mood=mood, moon=(38, 32, 0.1), ground=False, ortho=max(columns, rows), samples=64)
        pictures.append(file)
    for c in copies:
        bpy.data.objects.remove(c, do_unlink=True)
    import OpenImageIO as oiio

    parts = []
    for file in pictures:
        image = oiio.ImageInput.open(file)
        parts.append(np.asarray(image.read_image("uint8"))[..., :3])
        image.close()
        os.remove(file)
    write_png(os.path.join(CAPTURES, f"{name}.png"), np.concatenate(parts, 0))
    print("PICTURE", os.path.join(".captures", "models", f"{name}.png"))


def forest(objs):
    """About 25 trees on a slope, the moon behind them and light fog: how the wood looks as a whole."""
    rng = np.random.default_rng(5)
    made = []

    def height(x, y):
        return 0.2 * y + 2.6 * np.sin(x * 0.045 + 1.0) + 1.6 * np.sin(y * 0.07 + x * 0.03)

    n = 90
    xs, ys = np.meshgrid(np.linspace(-200, 200, n), np.linspace(-45, 260, n))
    i = np.arange(n * n).reshape(n, n)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    slope = from_data("Slope", np.stack([xs, ys, height(xs, ys)], -1).reshape(-1, 3), faces, "ground")
    made.append(slope)

    def place(name, x, y, scale=1.0):
        copy = objs[name].copy()
        link(copy)
        copy.location = (x, y, float(height(x, y)) - 0.1)
        copy.rotation_euler = (0, 0, rng.uniform(0, 6.28))
        copy.scale = (scale * rng.uniform(0.93, 1.07),) * 3
        made.append(copy)

    for name, x, y in (
        ("oak_a", -21, 22), ("willow_a", 21, 18), ("birch_a", -4, 36), ("spruce_b", 40, 34), ("linden_a", -44, 36), ("birch_a", 7, 44),
        ("spruce_a", 50, 50), ("oak_b", 27, 54), ("spruce_a", -30, 54), ("spruce_b", -15, 52), ("willow_b", -62, 54), ("birch_a", 40, 64),
        ("oak_lod", -3, 78), ("spruce_a", 13, 74), ("spruce_a", -48, 74), ("linden_lod", 66, 70), ("spruce_lod", 34, 88), ("birch_lod", -22, 84),
        ("spruce_lod", -36, 96), ("oak_lod", 55, 96), ("willow_lod", -70, 84), ("spruce_lod", 4, 102), ("spruce_lod", 18, 108), ("birch_lod", -54, 102), ("spruce_lod", 78, 92),
    ):
        place(name, x, y)
    for k in range(40):
        place("spruce_far" if k % 3 else "round_far", -170 + 8.7 * k + rng.uniform(-3, 3), rng.uniform(125, 215), 1.15)
    for k in range(18):
        place(["bush_a", "bush_b", "fern_a", "fern_a"][k % 4], rng.uniform(-36, 36), rng.uniform(2, 26))
    for k in range(110):
        place(["grass_a", "grass_b"][k % 3 == 0], rng.uniform(-26, 26), rng.uniform(-8, 20))
    shot("trees-forest", made, (0, -27, 10), (0, 40, 15), 52, (1152, 768), FOG, (9, 21, 7), 96, False)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)


# --------------------------------------------------------------------------------------- main

ASSETS = {f.__name__: f for f in (
    oak_a, oak_b, willow_a, willow_b, birch_a, linden_a, spruce_a, spruce_b, oak_lod, willow_lod, birch_lod, linden_lod, spruce_lod,
    spruce_far, round_far, bush_a, bush_b, fern_a, grass_a, grass_b,
)}


BUDGET = {  # height and triangles, docs/art-bible.md
    "oak_a": (22, 4500), "oak_b": (22, 4500), "willow_a": (20, 4500), "willow_b": (20, 4500), "birch_a": (18, 2500), "linden_a": (16, 3500), "spruce_a": (26, 3000), "spruce_b": (17, 3000),
    "oak_lod": (22, 500), "willow_lod": (20, 500), "birch_lod": (18, 500), "linden_lod": (16, 500), "spruce_lod": (26, 500), "spruce_far": (22, 60), "round_far": (16, 60),
    "bush_a": (3, 700), "bush_b": (4, 700), "fern_a": (2.2, 200), "grass_a": (1.2, 60), "grass_b": (2, 60),
}


def check(path):
    """Reads the finished file: names, sizes, budgets, materials, colours, and its normals against the wanted ones."""
    from mathutils.kdtree import KDTree

    with open(path, "rb") as f:
        data = f.read()
    n = int.from_bytes(data[12:16], "little")
    doc, body = json.loads(data[20 : 20 + n]), data[28 + n :]

    def accessor(index):
        a = doc["accessors"][index]
        view = doc["bufferViews"][a["bufferView"]]
        kind = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a["componentType"]]
        m = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        return np.frombuffer(body, kind, a["count"] * m, view.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, m)

    problems = []
    if doc.get("images") or doc.get("textures"):
        problems.append("the file contains images")
    nodes = {doc["nodes"][i]["name"]: doc["nodes"][i] for i in doc["scenes"][0]["nodes"]}
    if set(nodes) != set(BUDGET):
        problems.append(f"names: {sorted(set(nodes) ^ set(BUDGET))}")
    for name, node in nodes.items():
        parts, height = INTENT[name]
        points = np.concatenate([p[1] for p in parts])
        scale = height / points[:, 2].max()
        worst, free, leaves = 1.0, 0, 0
        for primitive in doc["meshes"][node["mesh"]]["primitives"]:
            mat = doc["materials"][primitive["material"]]["name"]
            at = primitive["attributes"]
            if mat not in Plant.MATERIALS or not {"POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"} <= set(at):
                problems.append(f"{name}: {mat} {sorted(at)}")
                continue
            own = [p for p in parts if Plant.MATERIALS[p[0]] == mat]
            p0, n0 = np.concatenate([p[1] for p in own]) * scale, np.concatenate([p[2] for p in own])
            tree = KDTree(len(p0))
            for i, q in enumerate(p0):
                tree.insert(q, i)
            tree.balance()
            p, m = (accessor(at[key]).astype(float)[:, [0, 2, 1]] * (1, -1, 1) for key in ("POSITION", "NORMAL"))
            for q, v in zip(p, m):
                worst = min(worst, max((float(n0[i] @ v) for _, i, _ in tree.find_range(q, 2e-3)), default=-1.0))
            if mat == "leaf":  # how far are the normals from those of the bare quads?
                t = accessor(primitive["indices"]).reshape(-1, 3)
                flat = unit(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]))
                free += int((np.abs((flat[:, None] * m[t]).sum(-1)) < math.cos(math.radians(10))).sum())
                leaves += t.size
        angle = math.degrees(math.acos(min(worst, 1.0)))
        if angle > 0.2:
            problems.append(f"{name}: a normal is off by {angle:.1f} degrees")
        print(f"NORMALS {name}: at most {angle:.3f} degrees from the wanted ones" + (f", {free / leaves:.0%} of the leaf corners differ from their quad by more than 10 degrees" if leaves else ""))
    reset()
    bpy.ops.import_scene.gltf(filepath=path)
    for obj in [o for o in bpy.context.scene.objects if o.parent is None]:
        lo, hi = bounds([obj])
        height, limit = BUDGET.get(obj.name, (0, 0))
        count = triangles(obj)
        names = sorted(m.name for m in obj.data.materials)
        bad = abs(hi.z - height) > 0.02 * height or count > limit or not obj.data.color_attributes or obj.location.length > 1e-4
        if bad:
            problems.append(f"{obj.name}: height {hi.z:.2f} of {height}, {count} of {limit} triangles")
        print(f"CHECK {obj.name}: {hi.x - lo.x:.1f} x {hi.y - lo.y:.1f} x {hi.z:.1f}, {count} / {limit} triangles, {', '.join(names)}")
    print("CHECK", "FAILED: " + "; ".join(problems) if problems else f"passed, {len(nodes)} assets, {os.path.getsize(path) / 1024:.0f} KB")
    return not problems


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []

    def option(name):
        if name not in args:
            return None
        value = args[args.index(name) + 1]
        return list(ASSETS) if value == "all" else value.split(",")

    only, preview_ = option("--only"), option("--preview")
    reset()
    objs = {}
    for name, make in ASSETS.items():
        if only and name not in only:
            continue
        objs[name] = make()
        lo, hi = bounds([objs[name]])
        size = hi - lo
        print(f"ASSET {name}: {size.x:.1f} x {size.y:.1f} x {hi.z:.1f} (from {lo.z:.1f}), {triangles(objs[name])} triangles {MADE[name]}")
    if not only:
        temporary = export("_trees.tmp.glb", list(objs.values()))
        replace_file(temporary, os.path.join(MODELS, "trees.glb"))
        print("WROTE", os.path.join("public", "models", "trees.glb"))
    views = next((a.split("=")[1].split(",") for a in args if a.startswith("--views=")), ("night", "day", "close"))
    if preview_:
        for name in preview_:
            portrait(objs[name], views)
    if "--sheet" in args:
        contact_sheet("sheet-trees", list(objs.values()))
    if "--forest" in args:
        forest(objs)
    if not only and not check(os.path.join(MODELS, "trees.glb")):
        sys.exit(1)


if __name__ == "__main__":
    main()

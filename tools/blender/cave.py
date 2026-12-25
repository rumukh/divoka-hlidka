"""Cave kit: dripstone, crystals, mushrooms, bat houses, lanterns -> public/models/cave.glb

    blender.exe --background --factory-startup --python tools/blender/cave.py
    ... --python tools/blender/cave.py -- --only crystal_a,rock_b     previews of some assets only

The first half of the file is a small sculpting kit on top of lib.py; pond.py imports it as well:

* `Clay` melts distance shapes (`ball`, `cone`, `path`, `block` ...) together and turns them into a
  dense mesh (`Body`), which is painted at full resolution.
* `Body.reduce` brings it down to the triangle budget and refits positions, normals and colours by
  least squares, so that a few hundred triangles still shade like the dense sculpture.
* `Part` holds triangles with normals, colours and UVs per corner. `lattice`, `sweep`, `box`, `slab`
  build crisp parts directly. An asset is a merged list of parts.

UV convention: metres; on `wood` and `bark` V runs along the grain, on `rock` and `stone` box mapping.
"""

import math
import os
import shutil
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import lib  # noqa: E402
from lib import *  # noqa: E402,F403
from lib import BVHTree, Euler, Matrix, Vector, bpy, np, srgb  # noqa: E402

import openvdb  # noqa: E402  (bundled with Blender)

MATS = (
    "rock stone plaster roof wood bark leaf skin cap petal crystal metal gold cloth window glow eye"
).split()
TAU = 2 * math.pi


# --------------------------------------------------------------------------------- numbers


def lin(color):
    """Hex colour (or a linear triple) as a linear numpy triple."""
    return np.array(srgb(color) if isinstance(color, str) else color, float)


def step(a, b, x):
    """Smoothstep for arrays; a > b gives a falling edge."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blend(a, b, t):
    """Mixes colours (triples or arrays of triples) by an array of weights."""
    t = np.clip(np.asarray(t, float), 0, 1)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def ramp(t, *stops):
    """Colour gradient through (position, colour) stops."""
    xs = [s[0] for s in stops]
    cs = np.array([lin(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1)


_rng = np.random.default_rng(11)
_GRAD = _rng.normal(size=(256, 3))
_GRAD = (_GRAD / np.linalg.norm(_GRAD, axis=1, keepdims=True)).astype(np.float32)
_PERM = np.tile(_rng.permutation(256), 3)


def noise3(p):
    """Gradient noise in about [-1, 1] at an array of points (n, 3)."""
    p = np.asarray(p, float)
    i = np.floor(p).astype(np.int64)
    f = (p - i).astype(np.float32)
    u = f * f * f * (f * (f * 6 - 15) + 10)
    i &= 255
    out = np.zeros(len(p), np.float32)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _PERM[_PERM[_PERM[(i[:, 0] + dx) & 255] + ((i[:, 1] + dy) & 255)] + ((i[:, 2] + dz) & 255)]
                d = ((f - np.array((dx, dy, dz), np.float32)) * _GRAD[h]).sum(1)
                wx = u[:, 0] if dx else 1 - u[:, 0]
                wy = u[:, 1] if dy else 1 - u[:, 1]
                wz = u[:, 2] if dz else 1 - u[:, 2]
                out += wx * wy * wz * d
    return out * 1.7


def fnoise(p, scale=1.0, octaves=3, seed=0.0):
    """Fractal noise in about [-1, 1] at an array of points."""
    q = np.asarray(p, float) * scale + np.array((seed * 17.13 + 3.7, seed * 5.71 + 8.1, seed * 11.37 + 5.3))
    out, amp, total = 0.0, 1.0, 0.0
    for _ in range(octaves):
        out = out + amp * noise3(q)
        total += amp
        amp *= 0.5
        q = q * 2.03 + np.array((3.1, 1.7, 9.2))
    return out / total * 1.3


def around(angle, turns, seed=0.0, extra=0.0):
    """Noise that closes around a circle: `turns` is about the number of bumps."""
    r = turns / TAU * 1.6
    angle, extra = np.broadcast_arrays(angle, extra)
    p = np.stack([np.cos(angle).ravel() * r + seed * 3.3, np.sin(angle).ravel() * r - seed * 7.7, extra.ravel() + seed], -1)
    return noise3(p).reshape(angle.shape)


# ----------------------------------------------------------------- soft shapes (distance fields)


def smin(a, b, k):
    """Soft union: melts two fields together over a distance of about k."""
    h = np.clip(0.5 + (b - a) * (0.5 / k), 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    """Soft intersection; smax(a, -b, k) cuts b out of a."""
    return -smin(-a, -b, k)


class Shape:
    """A distance function `fn((x, y, z))` with the box that contains its surface."""

    def __init__(self, lo, hi, fn):
        self.lo, self.hi, self.fn = np.array(lo, float), np.array(hi, float), fn

    def at(self, points):
        """Distances at an array of points (n, 3): handy for painting."""
        return self.fn((points[:, 0], points[:, 1], points[:, 2]))


def _turned(p, centre, m):
    q = [a - c for a, c in zip(p, centre)]
    if m is None:
        return q
    return [m[i][0] * q[0] + m[i][1] * q[1] + m[i][2] * q[2] for i in range(3)]


def _frame(rotation):
    return None if rotation is None or not any(rotation) else [[float(c) for c in row] for row in np.array(Euler(rotation).to_matrix()).T]


def ball(centre, radii, rotation=None):
    """Sphere or ellipsoid."""
    c = [float(v) for v in centre]
    if not hasattr(radii, "__len__"):
        r = float(radii)

        def round_(p):
            x, y, z = (a - b for a, b in zip(p, c))
            return np.sqrt(x * x + y * y + z * z) - r

        return Shape([v - r for v in c], [v + r for v in c], round_)
    a, b, h = (float(v) for v in radii)
    m = _frame(rotation)

    def oval(p):
        x, y, z = _turned(p, c, m)
        xx, yy, zz = (x / a) ** 2, (y / b) ** 2, (z / h) ** 2
        k0 = np.sqrt(xx + yy + zz)
        return k0 * (k0 - 1) / (np.sqrt(xx / (a * a) + yy / (b * b) + zz / (h * h)) + 1e-6)

    r = max(a, b, h) if m else None
    reach = [r, r, r] if m else [a, b, h]
    return Shape([v - e for v, e in zip(c, reach)], [v + e for v, e in zip(c, reach)], oval)


def cone(a, b, ra, rb):
    """A limb from a to b with round ends of radius ra and rb."""
    a, b = [float(v) for v in a], [float(v) for v in b]
    d = [v - u for u, v in zip(a, b)]
    long, dr = max(sum(c * c for c in d), 1e-9), float(rb - ra)

    def limb(p):
        x, y, z = p[0] - a[0], p[1] - a[1], p[2] - a[2]
        t = np.clip((x * d[0] + y * d[1] + z * d[2]) * (1 / long), 0, 1)
        x, y, z = x - t * d[0], y - t * d[1], z - t * d[2]
        return np.sqrt(x * x + y * y + z * z) - (float(ra) + dr * t)

    lo = [min(u - ra, v - rb) for u, v in zip(a, b)]
    return Shape(lo, [max(u + ra, v + rb) for u, v in zip(a, b)], limb)


def path(points, radii):
    """A limb along several points."""
    parts = [cone(points[i], points[i + 1], radii[i], radii[i + 1]) for i in range(len(points) - 1)]

    def limb(p):
        out = parts[0].fn(p)
        for q in parts[1:]:
            out = np.minimum(out, q.fn(p))
        return out

    return Shape(np.min([q.lo for q in parts], 0), np.max([q.hi for q in parts], 0), limb)


def block(centre, size, rounding=0.05, rotation=None):
    """Box with rounded edges; `size` are the full lengths."""
    c, m = [float(v) for v in centre], _frame(rotation)
    half = [float(s) / 2 - rounding for s in size]

    def brick(p):
        q = [np.abs(v) - h for v, h in zip(_turned(p, c, m), half)]
        out = np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q))
        return out + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - rounding

    r = np.linalg.norm(size) / 2 if m else None
    reach = [r] * 3 if m else [s / 2 for s in size]
    return Shape([v - e for v, e in zip(c, reach)], [v + e for v, e in zip(c, reach)], brick)


class Clay:
    """A block of space in which shapes are melted together, cut away and finally meshed."""

    def __init__(self, lo, hi, cell):
        self.lo, self.cell = np.array(lo, np.float32), float(cell)
        self.axes = [np.arange(a, b + cell, cell, dtype=np.float32) for a, b in zip(lo, hi)]
        self.d = np.full([len(a) for a in self.axes], 4.0, np.float32)

    def region(self, shape, margin):
        """Index box around a shape and the coordinates inside (broadcastable)."""
        part = []
        for axis, lo, hi in zip(self.axes, shape.lo, shape.hi):
            i, j = np.searchsorted(axis, (lo - margin, hi + margin))
            part.append(slice(i, j))
        x, y, z = (a[s] for a, s in zip(self.axes, part))
        return tuple(part), (x[:, None, None], y[None, :, None], z[None, None, :])

    def add(self, shape, k=0.05):
        """Melts a shape in."""
        box, p = self.region(shape, k + 3 * self.cell)
        if all(s.stop > s.start for s in box):
            self.d[box] = smin(self.d[box], shape.fn(p).astype(np.float32), k)
        return self

    def cut(self, shape, k=0.05):
        """Carves a shape out."""
        box, p = self.region(shape, k + 3 * self.cell)
        if all(s.stop > s.start for s in box):
            self.d[box] = smax(self.d[box], -shape.fn(p).astype(np.float32), k)
        return self

    def keep(self, low=None, high=None, k=0.05):
        """Cuts everything below `low` and above `high`."""
        z = self.axes[2][None, None, :]
        if low is not None:
            self.d = smax(self.d, low - z, k)
        if high is not None:
            self.d = smax(self.d, z - high, k)
        return self

    def body(self, smooth=2):
        """The surface as a dense mesh."""
        vdb = openvdb.FloatGrid(1.0)
        vdb.copyFromArray(np.ascontiguousarray(self.d, np.float32))
        points, quads = vdb.convertToQuads(0.0)
        return Body(points.astype(float) * self.cell + self.lo, quads.astype(np.int64)).smooth(smooth)

# ------------------------------------------------------------------------------ dense meshes


class Body:
    """A dense mesh of quads or triangles with one colour per vertex."""

    def __init__(self, v, f, c=None):
        self.v, self.f = v, f
        self.c = np.full((len(v), 3), 0.8) if c is None else c
        self._edges = None

    @property
    def edges(self):
        if self._edges is None:
            e = np.concatenate([self.f[:, [i, (i + 1) % self.f.shape[1]]] for i in range(self.f.shape[1])])
            self._edges = np.unique(np.sort(e, 1), axis=0)
        return self._edges

    def triangles(self):
        return self.f if self.f.shape[1] == 3 else np.concatenate([self.f[:, [0, 1, 2]], self.f[:, [0, 2, 3]]])

    def normals(self):
        t = self.triangles()
        a, b, c = self.v[t[:, 0]], self.v[t[:, 1]], self.v[t[:, 2]]
        fn = np.cross(b - a, c - a)
        n = np.stack([sum(np.bincount(t[:, k], fn[:, j], len(self.v)) for k in range(3)) for j in range(3)], -1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

    def average(self, values, iterations=1, factor=0.6):
        """Values smoothed over the neighbours."""
        e, n = self.edges, len(self.v)
        count = np.maximum(np.bincount(e[:, 0], minlength=n) + np.bincount(e[:, 1], minlength=n), 1)
        flat = values.ndim == 1
        x = values[:, None] if flat else values.copy()
        for _ in range(iterations):
            total = np.stack(
                [np.bincount(e[:, 0], x[e[:, 1], j], n) + np.bincount(e[:, 1], x[e[:, 0], j], n) for j in range(x.shape[1])], -1
            )
            x = x + factor * (total / count[:, None] - x)
        return x[:, 0] if flat else x

    def smooth(self, iterations=3, factor=0.5):
        self.v = self.average(self.v, iterations, factor)
        return self

    def push(self, amount):
        """Moves the vertices along their normals by an array of distances."""
        self.v = self.v + self.normals() * np.asarray(amount)[..., None]
        return self

    def ridges(self, iterations=24):
        """-1 in hollows to +1 on worn edges, at a scale of about sqrt(iterations) cells."""
        d = ((self.v - self.average(self.v, iterations)) * self.normals()).sum(1)
        return np.clip(d / max(np.percentile(np.abs(d), 93), 1e-9), -1, 1)

    def paint(self, color):
        """`color` is a function of (points, normals) giving colours, or an array."""
        self.c = np.clip(color(self.v, self.normals()) if callable(color) else color, 0, 1)
        return self

    def reduce(self, count, mat, focus=None, focus_strength=0.3, symmetric=False, relax=0.05, ignore=None):
        """A `Part` with about `count` triangles that looks like this body.

        `focus` (0-1 per vertex) keeps more triangles where it is high. Vertices marked in `ignore`
        (a cut face that is removed later) do not influence the shape, normals and colours.
        """
        low_v, low_f = _decimate(self, count, focus, focus_strength, symmetric)
        rng = np.random.default_rng(5)
        pick = np.arange(len(self.v)) if ignore is None else np.nonzero(~ignore)[0]
        if len(pick) > 70000:
            pick = np.sort(rng.choice(pick, 70000, replace=False))
        points, normals = self.v[pick], self.normals()[pick]
        e = np.unique(np.sort(np.concatenate([low_f[:, [0, 1]], low_f[:, [1, 2]], low_f[:, [2, 0]]]), 1), axis=0)
        weight = len(pick) / len(low_v)
        for _ in range(2):
            idx, w = _nearest(low_v, low_f, points)
            low_v = _solve(idx, w, points, e, weight * 0.01, weight * relax, low_v)
        idx, w = _nearest(low_v, low_f, points)
        part = Part(low_v, low_f, mat).smooth()
        start = np.zeros_like(low_v)
        start[low_f.ravel()] = part.n.reshape(-1, 3)
        n = _solve(idx, w, normals, e, weight * 0.01, weight * 0.08, start)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        c = _solve(idx, w, self.c[pick], e, weight * 0.01, weight * 0.002, np.full_like(low_v, 0.5))
        part.n, part.c = n[low_f], np.clip(c, 0, 1)[low_f]
        return part


def _object_from(v, f, name="tmp"):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(v))
    mesh.vertices.foreach_set("co", np.asarray(v, np.float32).ravel())
    mesh.loops.add(f.size)
    mesh.loops.foreach_set("vertex_index", f.astype(np.int32).ravel())
    mesh.polygons.add(len(f))
    mesh.polygons.foreach_set("loop_start", np.arange(0, f.size, f.shape[1], dtype=np.int32))
    mesh.update(calc_edges=True)
    return lib.link(bpy.data.objects.new(name, mesh))


def _arrays(mesh):
    v = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", v)
    mesh.calc_loop_triangles()
    t = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get("vertices", t)
    return v.reshape(-1, 3).astype(float), t.reshape(-1, 3).astype(np.int64)


def _decimate(body, count, focus, strength, symmetric):
    obj = _object_from(body.v, body.f)
    settings = dict(ratio=min(1.0, count / len(body.triangles())), use_collapse_triangulate=True)
    if symmetric:
        settings.update(use_symmetry=True, symmetry_axis="X")
    if focus is not None:
        group = obj.vertex_groups.new(name="focus")
        level = np.round(np.clip(focus, 0, 0.9) * 10).astype(int)  # at 1.0 Blender would not touch them at all
        for k in range(1, 11):
            ids = np.nonzero(level == k)[0]
            if len(ids):
                group.add(ids.tolist(), k / 10, "REPLACE")
        settings.update(vertex_group="focus", vertex_group_factor=strength, invert_vertex_group=True)
    lib.apply(obj, "DECIMATE", **settings)
    v, f = _arrays(obj.data)
    bpy.data.meshes.remove(obj.data)
    good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])
    f = f[good]
    _, first = np.unique(np.sort(f, 1), axis=0, return_index=True)
    return v, f[np.sort(first)]


def _nearest(v, f, points):
    """For each point the closest triangle: its corner indices and barycentric weights."""
    tree = BVHTree.FromPolygons(v.tolist(), f.tolist())
    face, spot = np.empty(len(points), np.int64), np.empty((len(points), 3))
    for i, q in enumerate(points.tolist()):
        loc, _, index, _ = tree.find_nearest(q)
        face[i], spot[i] = index, loc
    idx = f[face]
    a, b, c = v[idx[:, 0]], v[idx[:, 1]], v[idx[:, 2]]
    e0, e1, e2 = b - a, c - a, spot - a
    d00, d01, d11 = (e0 * e0).sum(1), (e0 * e1).sum(1), (e1 * e1).sum(1)
    d20, d21 = (e2 * e0).sum(1), (e2 * e1).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-14)
    wb, wc = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
    w = np.clip(np.stack([1 - wb - wc, wb, wc], -1), 0, 1)
    return idx, w / w.sum(1, keepdims=True)


def _solve(idx, w, target, edges, stiff, anchor, start, iterations=60):
    """Vertex values whose interpolation comes closest to `target` (conjugate gradients)."""
    n, k = len(start), target.shape[1]

    def spread(y):
        return np.stack([sum(np.bincount(idx[:, c], w[:, c] * y[:, j], n) for c in range(3)) for j in range(k)], -1)

    def system(x):
        d = x[edges[:, 0]] - x[edges[:, 1]]
        lap = np.stack([np.bincount(edges[:, 0], d[:, j], n) - np.bincount(edges[:, 1], d[:, j], n) for j in range(k)], -1)
        return spread((x[idx] * w[..., None]).sum(1)) + stiff * lap + anchor * x

    x = start.copy()
    r = spread(target) + anchor * start - system(x)
    p, rr = r.copy(), (r * r).sum(0)
    for _ in range(iterations):
        q = system(p)
        alpha = rr / np.maximum((p * q).sum(0), 1e-20)
        x, r = x + alpha * p, r - alpha * q
        new = (r * r).sum(0)
        if new.max() < 1e-12:
            break
        p, rr = r + new / np.maximum(rr, 1e-20) * p, new
    return x


# ---------------------------------------------------------------------------- finished parts


def pupil_uv(angle, pupil, iris):
    """UVs of an eye for angles from the line of sight (all in radians).

    The shader of the game reads u = angle / pi and v = size of the pupil / pi and puts an iris of 0.42
    around it. Here v is always 0.5, which means the same whether V points up or down, and u is
    stretched so that pupil and iris get the wanted sizes. The iris never ends in a white of the eye.
    """
    u = np.interp(angle, (0, pupil, iris), (0, np.pi / 2, np.pi / 2 + 0.40)) / np.pi
    return np.stack([u, np.full_like(u, 0.5)], -1)


class Part:
    """Triangles with a material each and normals, colours and UVs per corner."""

    def __init__(self, v, f, mat, n=None, c=None, uv=None):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.f = np.asarray(f, np.int64).reshape(-1, 3)
        k = len(self.f)
        self.m = np.full(k, MATS.index(mat)) if isinstance(mat, str) else np.asarray(mat)
        self.c = np.full((k, 3, 3), 0.8) if c is None else np.asarray(c, float)
        self.uv = np.zeros((k, 3, 2)) if uv is None else np.asarray(uv, float)
        if n is None:
            u = np.cross(self.p[:, 1] - self.p[:, 0], self.p[:, 2] - self.p[:, 0])
            n = (u / np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-12))[:, None].repeat(3, 1)
        self.n = np.asarray(n, float)

    @property
    def p(self):
        return self.v[self.f]

    @property
    def tris(self):
        return len(self.f)

    @property
    def lo(self):
        return self.p.reshape(-1, 3).min(0)

    @property
    def hi(self):
        return self.p.reshape(-1, 3).max(0)

    def copy(self):
        return Part(self.v.copy(), self.f.copy(), self.m.copy(), self.n.copy(), self.c.copy(), self.uv.copy())

    def smooth(self, angle=180.0):
        """Normals averaged over the faces around a vertex that differ by less than `angle` degrees."""
        key = np.round(self.v[self.f.ravel()] * 2e4).astype(np.int64)
        _, vid = np.unique(key, axis=0, return_inverse=True)
        vid = vid.ravel()
        p = self.p
        cross = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        size = np.linalg.norm(cross, axis=1)
        unit = cross / np.maximum(size, 1e-14)[:, None]
        weight = np.empty((len(p), 3))
        for i in range(3):
            a, b = p[:, (i + 1) % 3] - p[:, i], p[:, (i + 2) % 3] - p[:, i]
            weight[:, i] = np.arctan2(np.linalg.norm(np.cross(a, b), axis=1), (a * b).sum(1))
        weight = (weight * (size[:, None] > 1e-12)).ravel()
        face = np.repeat(np.arange(len(p)), 3)
        order = np.argsort(vid, kind="stable")
        _, first, counts = np.unique(vid[order], return_index=True, return_counts=True)
        count, begin = np.repeat(counts, counts), np.repeat(first, counts)
        i = np.repeat(np.arange(len(order)), count)
        j = np.arange(len(i)) - np.repeat(np.cumsum(count) - count, count) + begin[i]
        ci, cj = order[i], order[j]
        near = (unit[face[ci]] * unit[face[cj]]).sum(1) >= math.cos(math.radians(min(angle, 180))) - 1e-6
        ci, cj = ci[near], cj[near]
        n = np.stack([np.bincount(ci, weight[cj] * unit[face[cj], k], len(vid)) for k in range(3)], -1)
        length = np.linalg.norm(n, axis=1, keepdims=True)
        n = np.where(length > 1e-9, n / np.maximum(length, 1e-9), unit[face])
        self.n = n.reshape(-1, 3, 3)
        return self

    def paint(self, color, only=None):
        """A hex colour, a linear triple, or a function of (points, normals) giving colours."""
        pick = slice(None) if only is None else self.m == MATS.index(only)
        p, n = self.p[pick], self.n[pick]
        if callable(color):
            value = np.asarray(color(p.reshape(-1, 3), n.reshape(-1, 3)), float)
            value = np.broadcast_to(value, (p.shape[0] * 3, 3)).reshape(-1, 3, 3)
        else:
            value = np.broadcast_to(lin(color), p.shape)
        self.c[pick] = np.clip(value, 0, 1)
        return self

    def shade(self, factor, only=None):
        """Multiplies the colours by a number, a triple or f(points, normals)."""
        pick = slice(None) if only is None else self.m == MATS.index(only)
        if callable(factor):
            p, n = self.p[pick].reshape(-1, 3), self.n[pick].reshape(-1, 3)
            value = np.asarray(factor(p, n), float)
            factor = (value[:, None] if value.ndim == 1 else value).reshape(-1, 3, value.shape[-1] if value.ndim > 1 else 1)
        self.c[pick] = np.clip(self.c[pick] * factor, 0, 1)
        return self

    def mat(self, name):
        self.m[:] = MATS.index(name)
        return self

    def facing(self, direction):
        """Turns an open surface so that it looks along `direction` on the whole."""
        p = self.p
        area = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]).sum(0)
        return self if area @ np.asarray(direction, float) >= 0 else self.flipped()

    def outward(self, centre=None):
        """Turns a shell so that it looks away from `centre` (default: its middle)."""
        p = self.p
        c = p.reshape(-1, 3).mean(0) if centre is None else np.asarray(centre, float)
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        return self if (n * (p.mean(1) - c)).sum() >= 0 else self.flipped()

    def flipped(self):
        """A copy turned inside out."""
        return Part(self.v.copy(), self.f[:, ::-1].copy(), self.m.copy(), -self.n[:, ::-1], self.c[:, ::-1].copy(), self.uv[:, ::-1].copy())

    def moved(self, location=(0, 0, 0), rotation=(0, 0, 0), scale=1.0, matrix=None):
        """A transformed copy."""
        if matrix is None:
            s = Vector((scale,) * 3) if not hasattr(scale, "__len__") else Vector(scale)
            matrix = Matrix.LocRotScale(Vector(location), Euler(rotation), s)
        m = np.array(matrix)
        out = self.copy()
        out.v = out.v @ m[:3, :3].T + m[:3, 3]
        n = out.n @ np.linalg.inv(m[:3, :3])
        out.n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)
        if np.linalg.det(m[:3, :3]) < 0:
            for name in ("f", "n", "c", "uv"):
                setattr(out, name, getattr(out, name)[:, ::-1].copy())
        return out

    def warped(self, fn):
        """A copy bent by fn(points) -> points; the normals follow."""
        out = self.copy()
        out.v = np.asarray(fn(self.v), float)
        p, n = self.p.reshape(-1, 3), self.n.reshape(-1, 3)
        axis = np.where(np.abs(n[:, :1]) < 0.6, np.array([[1.0, 0, 0]]), np.array([[0, 1.0, 0]]))
        a = np.cross(n, axis)
        a /= np.linalg.norm(a, axis=1, keepdims=True)
        b, h = np.cross(n, a), 1e-3
        ta, tb = fn(p + a * h) - fn(p - a * h), fn(p + b * h) - fn(p - b * h)
        m = np.cross(ta, tb)
        out.n = (m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12)).reshape(-1, 3, 3)
        return out

    def sliced(self, axis, positions):
        """Extra edge loops across an axis, so that a shader can bend the part smoothly."""
        out = self
        for at in positions:
            side = out.p[..., axis] - at
            cross = (side.min(1) < -1e-4) & (side.max(1) > 1e-4)
            ids = np.nonzero(cross)[0]
            if not len(ids):
                continue
            v, f, m, n, c, uv = [], [], [], [], [], []
            for t in ids:
                d = side[t]
                k = int(np.argmax(np.sign(d) != np.sign(np.sort(d)[1]) if (np.sign(d) == np.sign(np.sort(d)[1])).sum() == 2 else np.abs(d) == np.abs(d).max()))
                i, j = (k + 1) % 3, (k + 2) % 3
                a, b = (d[k] / (d[k] - d[q]) if d[k] != d[q] else 0.0 for q in (i, j))
                a, b = min(max(a, 0.0), 1.0), min(max(b, 0.0), 1.0)
                w = np.zeros((5, 3))
                w[0, k] = w[1, i] = w[2, j] = 1
                w[3, k], w[3, i] = 1 - a, a
                w[4, k], w[4, j] = 1 - b, b
                pos, nor, col, tex = w @ out.p[t], w @ out.n[t], w @ out.c[t], w @ out.uv[t]
                base = len(out.v) + len(v)
                v.extend(pos)
                for tri in ((0, 3, 4), (3, 1, 2), (3, 2, 4)):
                    if np.linalg.norm(np.cross(pos[tri[1]] - pos[tri[0]], pos[tri[2]] - pos[tri[0]])) < 1e-9:
                        continue
                    f.append([base + q for q in tri])
                    m.append(out.m[t])
                    n.append(nor[list(tri)])
                    c.append(col[list(tri)])
                    uv.append(tex[list(tri)])
            keep = ~cross
            n = np.array(n)
            n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
            out = Part(
                np.concatenate([out.v, v]), np.concatenate([out.f[keep], f]), np.concatenate([out.m[keep], m]),
                np.concatenate([out.n[keep], n]), np.concatenate([out.c[keep], c]), np.concatenate([out.uv[keep], uv]),
            )  # fmt: skip
        return out.welded()

    def welded(self):
        """A copy in which vertices at the same place are shared."""
        _, first, back = np.unique(np.round(self.v * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        return Part(self.v[first], back.ravel()[self.f], self.m, self.n, self.c, self.uv)

    def box_mapped(self, only=None, scale=1.0):
        """UVs in metres along the dominant axis of each face."""
        pick = np.ones(self.tris, bool) if only is None else self.m == MATS.index(only)
        p = self.p
        n = np.abs(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]))
        top = (n[:, 2] >= n[:, 0]) & (n[:, 2] >= n[:, 1])
        side = ~top & (n[:, 0] >= n[:, 1])
        uv = np.where(top[:, None, None], p[..., [0, 1]], np.where(side[:, None, None], p[..., [1, 2]], p[..., [0, 2]]))
        self.uv[pick] = uv[pick] * scale
        return self

    def cleaned(self):
        """A copy with shared vertices and without empty or doubled triangles."""
        out = self.welded()
        f = out.f
        good = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])
        a, b, c = (out.v[f[:, k]] for k in range(3))
        good &= np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-9
        turned = np.take_along_axis(f, (np.argmin(f, 1)[:, None] + np.arange(3)) % 3, 1)
        # Two layers that touch: one is enough where the game draws both sides.
        both = np.isin(out.m, [MATS.index(s) for s in ("petal", "leaf", "cap", "wood", "cloth", "roof")])
        turned[both] = np.sort(turned[both], 1)
        first = np.zeros(len(f), bool)
        first[np.unique(turned, axis=0, return_index=True)[1]] = True
        pick = good & first
        return Part(out.v, f[pick], out.m[pick], out.n[pick], out.c[pick], out.uv[pick])

    def object(self, name, origin=(0, 0, 0)):
        """A Blender object with its origin at `origin`."""
        self = self.cleaned()  # noqa: PLW0642
        used = [i for i in range(len(MATS)) if (self.m == i).any()]
        keep, index = np.unique(self.f.ravel(), return_inverse=True)
        obj = _object_from(self.v[keep] - np.array(origin, float), index.reshape(-1, 3), name)
        mesh = obj.data
        for i in used:
            mesh.materials.append(lib.material(MATS[i]))
        mesh.polygons.foreach_set("material_index", np.searchsorted(used, self.m).astype(np.int32))
        mesh.polygons.foreach_set("use_smooth", np.ones(self.tris, bool))
        layer = mesh.color_attributes.new(lib.COLOR, "FLOAT_COLOR", "CORNER")
        rgba = np.concatenate([self.c.reshape(-1, 3), np.ones((self.tris * 3, 1))], 1)
        layer.data.foreach_set("color", rgba.astype(np.float32).ravel())
        mesh.color_attributes.active_color = layer
        # The game draws iris and pupil on the material `eye` from the UVs (see `pupil_uv`); everything
        # else of that material (water, beads) gets the spot that shows the plain vertex colour.
        coords = self.uv.copy()
        plain = (self.m == MATS.index("eye")) & (np.abs(coords[..., 1] - 0.5).max(1) > 1e-6)
        coords[plain] = (0.532, 0.5)
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", coords.astype(np.float32).ravel())
        mesh.normals_split_custom_set(self.n.reshape(-1, 3).tolist())
        mesh.update()
        obj.location = origin
        return obj


def merge(*parts):
    """One part out of many (nested lists are fine)."""
    flat = []
    for p in parts:
        flat.extend([merge(*p)] if isinstance(p, (list, tuple)) and p else [p] if isinstance(p, Part) else [])
    offsets = np.cumsum([0] + [len(p.v) for p in flat])
    return Part(
        np.concatenate([p.v for p in flat]),
        np.concatenate([p.f + o for p, o in zip(flat, offsets)]),
        np.concatenate([p.m for p in flat]),
        np.concatenate([p.n for p in flat]),
        np.concatenate([p.c for p in flat]),
        np.concatenate([p.uv for p in flat]),
    )


def lattice(points, mat, around=False, angle=180.0, color=None, flip=False, uv=None):
    """Skins a grid of points (rows, columns, 3); `around` closes the columns into a ring.

    `color` may be an array (rows, columns, 3). UVs: U across the columns, V along the rows, metres.
    """
    q = np.asarray(points, float)
    rows, cols = q.shape[:2]
    wide = cols if around else cols - 1
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(wide), indexing="ij")
    i, j = i.ravel(), j.ravel()
    corner = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
    ids = [a * cols + b % cols for a, b in corner]
    flat = q.reshape(-1, 3)
    short = np.linalg.norm(flat[ids[0]] - flat[ids[2]], axis=1) <= np.linalg.norm(flat[ids[1]] - flat[ids[3]], axis=1)
    if uv is None:
        ring = np.concatenate([q, q[:, :1]], 1) if around else q
        across = np.linalg.norm(np.diff(ring, axis=1), axis=-1).mean(0)
        along = np.linalg.norm(np.diff(q, axis=0), axis=-1).mean(1)
        us, vs = np.concatenate([[0], np.cumsum(across)]), np.concatenate([[0], np.cumsum(along)])
        uv = np.stack(np.broadcast_arrays(us[None, :], vs[:, None]), -1)
    first = np.where(short[:, None], [0, 1, 2], [0, 1, 3])
    second = np.where(short[:, None], [0, 2, 3], [1, 2, 3])
    pick = np.concatenate([first, second])
    who = np.tile(np.arange(len(i)), 2)
    if flip:
        pick = pick[:, ::-1]
    stack = np.stack(ids, 1)
    f = stack[who[:, None], pick]
    ci = np.stack([c[0] for c in corner], 1)[who[:, None], pick]
    cj = np.stack([c[1] for c in corner], 1)[who[:, None], pick]
    tuv = uv[ci, cj]
    tc = None
    if color is not None:
        color = np.broadcast_to(np.asarray(color, float), (rows, cols, 3))
        tc = color[ci, cj % cols]
    a, b, c = flat[f[:, 0]], flat[f[:, 1]], flat[f[:, 2]]
    good = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10
    return Part(flat, f[good], mat, None, None if tc is None else tc[good], tuv[good]).smooth(angle)


def frames(points):
    """Tangent, side and up vectors along a polyline without twist."""
    p = np.asarray(points, float)
    t = np.gradient(p, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    side = np.empty_like(t)
    s = np.array(Vector(t[0]).orthogonal().normalized())
    for i in range(len(p)):
        s = s - t[i] * s.dot(t[i])
        s /= np.linalg.norm(s)
        side[i] = s
    return t, side, np.cross(t, side)


def curve(points, count):
    """`count` points on a smooth curve through the given ones (Catmull-Rom)."""
    p = np.asarray(points, float)
    if p.ndim == 1:
        return curve(p[:, None], count)[:, 0]
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    s = np.linspace(0, len(p) - 1, count)
    i = np.minimum(s.astype(int), len(p) - 2)
    t = (s - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)


def sweep(points, radius, sides, mat, color=None, caps=(True, True), angle=180.0, squash=1.0, turn=0.0, section=None, up=None):
    """A tube along `points`. `radius` is a number or one per point; caps close the ends.

    `section` (sides, 2) replaces the circle; `up` fixes the direction of its second axis.
    """
    p = np.asarray(points, float)
    n = len(p)
    r = np.broadcast_to(np.asarray(radius, float), (n,))
    t, side, high = frames(p)
    if up is not None:
        side = np.cross(t, np.broadcast_to(np.asarray(up, float), t.shape))
        side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
        high = np.cross(side, t)
        side, high = -side, high
        side, high = side, np.cross(t, side)
    if section is None:
        a = np.arange(sides) / sides * TAU + turn
        section = np.stack([np.cos(a), np.sin(a) * squash], -1)
    section = np.asarray(section, float)
    ring = p[:, None] + (side[:, None] * section[None, :, :1] + high[:, None] * section[None, :, 1:]) * r[:, None, None]
    rows, value = [ring], None if color is None else np.broadcast_to(np.asarray(color, float), (n, len(section), 3))
    out = [lattice(ring, mat, True, angle, value)]
    for end, wanted in zip((0, n - 1), caps):
        if wanted and r[end] > 1e-6:
            tint = None if value is None else value[end]
            out.append(fan(ring[end], mat, flip=end == 0, color=tint))
    if angle >= 180:
        return merge(out)
    return merge(out)


def fan(ring, mat, centre=None, flip=False, color=None, angle=180.0):
    """Closes a ring of points with a flat or pointed cap."""
    ring = np.asarray(ring, float)
    n = len(ring)
    j = np.arange(n)
    c = None
    if centre is None:
        f = np.stack([np.zeros(n - 2, int), j[1:-1], j[2:]], -1)
        v = ring
        if color is not None:
            c = np.broadcast_to(np.asarray(color, float), (n, 3))
    else:
        v = np.concatenate([ring, [centre]])
        f = np.stack([j, (j + 1) % n, np.full(n, n)], -1)
        if color is not None:
            c = np.broadcast_to(np.asarray(color, float), (n, 3))
            c = np.concatenate([c, c.mean(0, keepdims=True)])
    if flip:
        f = f[:, ::-1]
    return Part(v, f, mat, None, None if c is None else c[f]).box_mapped().smooth(angle)


def box(size, mat, bevel=0.0, location=(0, 0, 0), rotation=(0, 0, 0), grain=None, bottom=True):
    """A box with chamfered edges, centred at `location`. V runs along the longest side (`grain`)."""
    s = np.array(size, float) / 2
    if bevel <= 0:
        v = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * s
        quads = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        f = [t for q in quads for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))]
    else:
        b = min(bevel, s.min() * 0.98)
        v, ids = [], {}
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    for k in range(3):
                        q = np.array((x, y, z)) * (s - b)
                        q[k] = (x, y, z)[k] * s[k]
                        ids[x, y, z, k] = len(v)
                        v.append(q)
        v, f = np.array(v), []

        def face(loop):
            c = v[loop].mean(0)
            a = np.cross(v[loop[1]] - v[loop[0]], v[loop[2]] - v[loop[0]])
            loop = loop if a.dot(c) > 0 else loop[::-1]
            f.extend((loop[0], loop[i], loop[i + 1]) for i in range(1, len(loop) - 1))

        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3
            for d in (-1, 1):
                loop = []
                for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    key = [0, 0, 0]
                    key[k], key[i], key[j] = d, a, c
                    loop.append(ids[(*key, k)])
                face(loop)
            for a in (-1, 1):
                for c in (-1, 1):
                    lo, hi = [0, 0, 0], [0, 0, 0]
                    lo[k], hi[k] = -1, 1
                    lo[i] = hi[i] = a
                    lo[j] = hi[j] = c
                    face([ids[(*lo, i)], ids[(*hi, i)], ids[(*hi, j)], ids[(*lo, j)]])
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    face([ids[x, y, z, 0], ids[x, y, z, 1], ids[x, y, z, 2]])
    part = Part(v, f, mat)
    if not bottom:
        keep = ~((part.n[:, 0, 2] < -0.9))
        part = Part(part.v, part.f[keep], part.m[keep])
    part.smooth(50 if bevel > 0 else 1)
    long = int(np.argmax(size)) if grain is None else grain
    n = np.abs(part.n.mean(1))
    p = part.p
    for t in range(part.tris):
        k = int(np.argmax(n[t]))
        others = [a for a in range(3) if a != k]
        if long in others:
            others = [a for a in others if a != long] + [long]
        part.uv[t] = p[t][:, others]
    return part.moved(location, rotation)


def slab(outline, thickness, mat, bevel=0.0, angle=30.0, back=True):
    """A flat shape in the XZ plane (counter-clockwise seen from -Y), front at y = -thickness, back at y = 0."""
    o = np.asarray(outline, float)
    n = len(o)
    at = lambda q, y: np.stack([q[:, 0], np.full(n, y), q[:, 1]], -1)  # noqa: E731
    rings = [at(o, 0.0)]
    if bevel > 0:
        e = np.roll(o, -1, 0) - o
        nrm = np.stack([e[:, 1], -e[:, 0]], -1)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
        mid = nrm + np.roll(nrm, 1, 0)
        mid /= np.maximum((mid * nrm).sum(1, keepdims=True), 0.3)
        rings += [at(o, -thickness + bevel), at(o - mid * bevel, -thickness)]
    else:
        rings += [at(o, -thickness)]
    parts = [lattice(np.stack(rings), mat, True, angle)]
    centre = lambda r: r.mean(0)  # noqa: E731
    parts.append(fan(rings[-1], mat, centre(rings[-1])))
    if back:
        parts.append(fan(rings[0], mat, centre(rings[0]), flip=True))
    out = merge(parts)
    out.uv = out.p[..., [0, 2]].copy()
    return out.smooth(angle)


# ------------------------------------------------------------------------ light and finishing


def occlude(part, strength=0.8, distance=1.5, samples=28, ground=None, others=(), skip=("glow", "window", "eye"), bias=0.015):
    """Multiplies the colours by ray-cast ambient occlusion with a violet tint.

    Like lib.bake_ao, but sampled slightly inside each face, so that corners hidden in a neighbouring
    part do not turn black, and averaged over smooth corners. `ground` is the height of the floor.
    """
    trees = [BVHTree.FromPolygons(q.v.tolist(), q.f.tolist()) for q in (part, *others)]
    p = part.p
    spot = (p + (p.mean(1, keepdims=True) - p) * 0.14 + part.n * bias).reshape(-1, 3)
    normal = part.n.reshape(-1, 3)
    key = np.concatenate([part.f.ravel()[:, None], np.round(normal * 5).astype(np.int64)], 1)
    _, group = np.unique(key, axis=0, return_inverse=True)
    group = group.ravel()
    order = np.argsort(group, kind="stable")
    rank = np.empty(len(order), int)
    start = np.concatenate([[0], np.nonzero(np.diff(group[order]))[0] + 1])
    rank[order] = np.arange(len(order)) - np.repeat(start, np.diff(np.concatenate([start, [len(order)]])))
    ignore = np.isin(part.m, [MATS.index(s) for s in skip]).repeat(3)
    use = np.nonzero((rank < 4) & ~ignore)[0]
    k = np.arange(samples)
    rad, a = np.sqrt((k + 0.5) / samples), k * 2.399963
    local = np.stack([rad * np.cos(a), rad * np.sin(a), np.sqrt(1 - rad**2)], -1)
    hit = np.zeros(len(use))
    for i, c in enumerate(use):
        n = normal[c]
        axis = np.array((0.0, 1.0, 0.0)) if abs(n[0]) > 0.7 else np.array((1.0, 0.0, 0.0))
        s = np.cross(n, axis)
        s /= max(np.linalg.norm(s), 1e-9)
        rays = (local @ np.stack([s, np.cross(n, s), n])).tolist()
        origin = Vector(spot[c])
        total = 0.0
        for d in rays:
            best = distance
            for tree in trees:
                h = tree.ray_cast(origin, d, best)
                if h[0] is not None:
                    best = h[3]
            if ground is not None and d[2] < -1e-3 and origin.z > ground:
                best = min(best, (ground - origin.z) / d[2])
            total += 1 - best / distance
        hit[i] = total / samples
    size = int(group.max()) + 1
    count = np.bincount(group[use], minlength=size)
    mean = np.bincount(group[use], hit, size) / np.maximum(count, 1)
    open_ = (1 - strength * mean[group]).reshape(-1, 3)
    open_[ignore.reshape(-1, 3)] = 1
    part.c = np.clip(part.c * np.stack([open_**1.1, open_**1.15, open_**0.9], -1), 0, 1)
    return part


def _preview_materials():
    """Preview looks that come closer to the shaders of the game than the defaults of lib.py."""
    lib._PREVIEW.update(
        cap=dict(emission=0.55, roughness=0.45),
        petal=dict(emission=0.10, roughness=0.5),
        crystal=dict(emission=0.35, roughness=0.12),
        rock=dict(roughness=0.62),
        skin=dict(roughness=0.33),
    )


def leaf_look(textured):
    """Shows the leaf atlas in previews; the exported material stays plain."""
    old = bpy.data.materials.get("leaf")
    if old is None:
        return
    nodes, links = old.node_tree.nodes, old.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    attr = next(n for n in nodes if n.type == "VERTEX_COLOR")
    for n in [n for n in nodes if n.label == "atlas"]:
        nodes.remove(n)
    bsdf.inputs["Alpha"].default_value = 1.0
    links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    atlas = os.path.join(lib.ROOT, "public", "textures", "leaves.webp")
    if not textured or not os.path.exists(atlas):
        return
    image, tint, bright = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeVectorMath"), nodes.new("ShaderNodeVectorMath")
    image.image = bpy.data.images.load(atlas, check_existing=True)
    tint.operation = bright.operation = "MULTIPLY"
    bright.inputs[1].default_value = (2.1, 2.1, 2.1)
    for n in (image, tint, bright):
        n.label = "atlas"
    links.new(image.outputs["Color"], tint.inputs[0])
    links.new(attr.outputs["Color"], tint.inputs[1])
    links.new(tint.outputs[0], bright.inputs[0])
    links.new(bright.outputs[0], bsdf.inputs["Base Color"])
    links.new(image.outputs["Alpha"], bsdf.inputs["Alpha"])


def _check_faces():
    """Paints the back sides of all faces red: nothing red may be visible (option --faces)."""
    for mat in bpy.data.materials:
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        nodes.clear()
        out, mix_, geo = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeMixShader"), nodes.new("ShaderNodeNewGeometry")
        good, bad = nodes.new("ShaderNodeBsdfDiffuse"), nodes.new("ShaderNodeEmission")
        good.inputs["Color"].default_value = (0.5, 0.6, 0.55, 1)
        bad.inputs["Color"].default_value = (1, 0, 0, 1)
        links.new(geo.outputs["Backfacing"], mix_.inputs[0])
        links.new(good.outputs[0], mix_.inputs[1])
        links.new(bad.outputs[0], mix_.inputs[2])
        links.new(mix_.outputs[0], out.inputs[0])


def tiles(name, shots, columns=2):
    """Puts several pictures from .captures/models into one."""
    images = []
    for s in shots:
        img = bpy.data.images.load(os.path.join(lib.CAPTURES, f"{s}.png"))
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        images.append(px.reshape(h, w, 4))
        bpy.data.images.remove(img)
        os.remove(os.path.join(lib.CAPTURES, f"{s}.png"))
    while len(images) % columns:
        images.append(np.zeros_like(images[0]))
    rows = [np.concatenate(images[i : i + columns], 1) for i in range(0, len(images), columns)]
    px = np.concatenate(rows[::-1], 0)
    out = bpy.data.images.new("tiles", px.shape[1], px.shape[0], alpha=True)
    out.pixels.foreach_set(px.ravel())
    out.filepath_raw = os.path.join(lib.CAPTURES, f"{name}.png")
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)
    print("TILES", name)


VIEWS = (
    dict(night=True, yaw=35, pitch=12),
    dict(night=False, yaw=-30, pitch=14),
    dict(night=False, yaw=150, pitch=30),
    dict(night=False, yaw=20, pitch=-28, ground=False),
)


def look(group, obj, views=VIEWS, size=(640, 560), samples=32, **extra):
    """Renders an asset from several sides into .captures/models/<group>-<asset>.png."""
    names = []
    for i, view in enumerate(views):
        names.append(f"_{group}-{obj.name}-{i}")
        lib.preview(names[-1], [obj], **{"size": size, "samples": samples, **view, **extra})
    tiles(f"{group}-{obj.name}", names)


ASSETS = {}


def asset(budget, registry=ASSETS, **preview):
    """Registers a builder function; its name is the name of the asset."""

    def wrap(fn):
        registry[fn.__name__] = (fn, budget, preview)
        return fn

    return wrap


def publish(group, objs):
    """Exports next to the previews first and then moves the file, so that nobody reads half a GLB."""
    leaf_look(False)
    draft = lib.export(os.path.join(lib.CAPTURES, f"_{group}.glb"), objs)
    os.makedirs(lib.MODELS, exist_ok=True)
    final = os.path.join(lib.MODELS, f"{group}.glb")
    os.replace(draft, final)
    print("PUBLISHED", os.path.relpath(final, lib.ROOT), os.path.getsize(final) // 1024, "KB", flush=True)
    return final


def run(group, registry, sheet_columns=6, sheet=None):
    """Builds, previews and exports a group. Options after `--` on the command line:

    --only a,b   build these assets only, render four views of each, no export
    --draft      with --only: one small picture with all of them (night above, day below)
    --faces      with --draft: paints the back sides of faces red to find inverted parts
    --previews   build everything and also render the four views
    --no-sheet   skip the contact sheet
    --out=file   export the built assets to this file instead (for looking at them in the engine)
    """
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    option = {a.split("=")[0]: a.split("=")[1] if "=" in a else "yes" for a in args if a.startswith("--")}
    if "--only" in args:
        option["--only"] = args[args.index("--only") + 1]
    only = [n for n in option.get("--only", "").split(",") if n]
    lib.reset()
    _preview_materials()
    made = []
    for name, (fn, budget, preview) in registry.items():
        if only and name not in only:
            continue
        began = time.time()
        obj = fn()
        obj.name = name
        obj.data.name = name
        total = lib.triangles(obj) + sum(lib.triangles(c) for c in obj.children)
        bpy.context.view_layer.update()
        lo, hi = lib.bounds([obj])
        size = " x ".join(f"{b - a:.2f}" for a, b in zip(lo, hi))
        flag = "" if total <= budget else "  <-- OVER BUDGET"
        print(f"ASSET {name}: {total}/{budget} tris, {size}, z {lo.z:.2f}..{hi.z:.2f}, {time.time() - began:.1f}s{flag}", flush=True)
        made.append(obj)
        if (only and "--draft" not in option and "--out" not in option) or "--previews" in option:
            leaf_look(True)
            look(group, obj, **preview)
    leaf_look("--out" not in option and "--faces" not in option)
    if "--out" in option:
        draft = lib.export(os.path.join(lib.CAPTURES, f"_{group}-draft.glb"), made)
        shutil.move(draft, os.path.abspath(option["--out"]))
    elif "--draft" in option:
        if "--faces" in option:
            _check_faces()
        shots, size = [], (int(option.get("--width", 420)), int(option.get("--height", 520)))
        rows = ((False, 200, 25), (False, -25, -35)) if "--faces" in option else ((True, 30, 10), (False, -25, 14))
        for night, yaw, pitch in rows:
            for obj in made:
                extra = {k: v for k, v in registry[obj.name][2].items() if k != "views"}
                shots.append(f"_{group}-{obj.name}-{int(night)}{pitch}")
                lib.preview(shots[-1], [obj], size=size, samples=20, **{"night": night, "yaw": yaw, "pitch": pitch, "ground": pitch > 0, **extra})
        tiles(f"_{group}", shots, len(made))
    elif not only:
        publish(group, made)
        leaf_look(True)
        if "--no-sheet" not in option:
            lib.sheet(f"sheet-{group}", made, **{"columns": sheet_columns, "samples": 48, "size": (1000, 760), **(sheet or {})})
    return made


# ================================================================================ dripstone


def stone_paint(ridge, top, bottom, seed=0.0, wet=0.0, dirt=0.0, base=0.0, streaks=0.0, rings=1.0):
    """Cave stone: violet with mineral bands, pale worn edges, dusty upper sides.

    `wet` is the height below which the pale wet tip starts (hanging stones), `dirt` the height of
    the dark dirt at the base (standing stones), `streaks` the strength of the calcite runs that
    follow the water down a dripstone.
    """

    def color(p, n):
        z = np.clip((p[:, 2] - bottom) / max(top - bottom, 1e-6), 0, 1)
        q = p + 0.35 * np.stack([fnoise(p, 0.5, 2, seed + k) for k in range(3)], -1)
        c = ramp(z, (0, "#5f5290"), (0.45, "#6d5d9e"), (1, "#8371b0"))
        c = blend(c, lin("#454a92"), 0.8 * step(0.0, 0.6, fnoise(q, 0.45, 3, seed + 4)))
        c = blend(c, lin("#a26ba3"), 0.75 * step(0.05, 0.6, fnoise(q, 0.6, 3, seed + 9)))
        band = np.sin(q[:, 2] * 4.2 + 2.5 * fnoise(q, 0.5, 2, seed + 2))
        c = blend(c, lin("#bd95c4"), 0.35 * rings * step(0.35, 0.95, band))
        c = blend(c, lin("#39336f"), 0.40 * rings * step(0.4, 0.95, -band))
        if streaks:
            run = fnoise(p * np.array((1, 1, 0.10)), 1.9, 3, seed + 21)
            c = blend(c, lin("#d8bfe0"), 0.75 * streaks * step(0.08, 0.55, run))
            c = blend(c, lin("#3c5f9c"), 0.70 * streaks * step(0.10, 0.6, -run))
        c = blend(c, lin("#a99bd2"), 0.45 * step(0.3, 0.95, n[:, 2]))
        c = blend(c, lin("#e0d4f4"), 0.70 * step(0.10, 0.9, ridge))
        c = blend(c, lin("#2a2560"), 0.88 * step(0.06, 0.9, -ridge))
        if wet:
            w = step(wet, bottom + 0.05 * (top - bottom), p[:, 2] + 0.4 * fnoise(p, 1.1, 2, seed + 6))
            c = blend(c, lin("#9fe0f8"), 0.85 * w)
        if dirt:
            d = step(dirt, base, p[:, 2] + 0.35 * dirt * fnoise(p, 1.3, 2, seed + 3))
            c = blend(c, lin("#43345a"), 0.65 * d)
        return c

    return color

def _hanging(x0, y0, z0, length, root, seed, flutes, lips, bend=(0.0, 0.0), tip=0.09, flute=0.18, flare=0.42, fork=None):
    """One dripstone hanging from (x0, y0, z0): fluted, with lobed drip rings, slightly bent."""
    rng = np.random.default_rng(seed)
    t = np.linspace(0, 1, 420)[:, None]
    a = np.linspace(0, TAU, 160, endpoint=False)[None, :]
    outline = root * (flare * np.exp(-t * length / (root * 0.42)) + 0.62 * (1 - t) ** 1.05 * (1 - 0.18 * np.sin(np.pi * t))) + tip
    fade = step(0.0, 0.05, t) * step(1.0, 0.72, t)
    lobes = np.abs(np.sin(a * flutes / 2 + 0.5 * around(a, 3, seed, t * 2.0) + rng.uniform(0, 3))) - 0.62
    each = 0.75 + 0.5 * around(a, flutes * 0.6, seed + 5)
    r = outline * (1 + flute * lobes * each * (0.45 + 0.55 * fade))
    for k, at in enumerate(lips):
        at += rng.uniform(-0.015, 0.015)
        local = np.interp(at, t[:, 0], outline[:, 0])
        shift = (0.21 * around(a, flutes * 0.9, seed + 11 + k) + 0.16 * lobes) * (1.1 - 0.4 * at)
        s = (t - at) * length - shift
        above, below = 0.62 * local + 0.12, 0.10
        r = r + local * rng.uniform(0.24, 0.36) * np.where(s < 0, np.exp(-((s / above) ** 2)), np.exp(-((s / below) ** 2)))
    r = (r + outline * 0.05 * around(a, 5, seed + 3, t * length * 0.8)).astype(np.float32)

    def spike(p):
        x, y, z = p
        s = np.clip((z0 - z) / length, 0, 1)
        ax = x0 + bend[0] * s**1.8 + 0.06 * root * np.sin(s * 7 + seed)
        ay = y0 + bend[1] * s**1.8 + 0.06 * root * np.cos(s * 6 + seed * 2)
        if fork:
            split = np.maximum(s - fork[0], 0) / (1 - fork[0])
            ax, ay = ax + fork[1] * split**0.8, ay + fork[2] * split**0.8
        dx, dy = (x - ax).astype(np.float32), (y - ay).astype(np.float32)
        rho = np.sqrt(dx * dx + dy * dy)
        ia = (np.arctan2(dy, dx) * (160 / TAU)).astype(np.int32) % 160
        it = np.minimum((s * 419).astype(np.int32), 419)
        under = np.maximum((z0 - length) - z, 0)
        return np.where(under > 0, np.sqrt(rho**2 + under**2) - tip * 1.15, (rho - r[it, ia]) * 0.86)

    wide = float(r.max()) + 0.06 * root
    side = [[0.0, bend[i] + (fork[1 + i] if fork else 0)] for i in range(2)]
    lo = (x0 + min(side[0]) - wide, y0 + min(side[1]) - wide, z0 - length - tip)
    return Shape(lo, (x0 + max(side[0]) + wide, y0 + max(side[1]) + wide, z0 + 1.0), spike)


def _dripstone(name, seed, spikes, length, tris, cell, up=0.35):
    """Several hanging spikes melted together at the root and reduced to the budget."""
    shapes = []
    for k, s in enumerate(spikes):
        s = dict(s)
        (x, y), long = s.pop("at"), s.pop("length")
        shapes.append(_hanging(x, y, 0.0, long, seed=seed + k * 7, tip=0.055 + 0.006 * long, **s))
    lo, hi = np.min([s.lo for s in shapes], 0) - 0.3, np.max([s.hi for s in shapes], 0) + 0.3
    clay = Clay(lo, (hi[0], hi[1], up + 0.3), cell)
    for s in shapes:
        clay.add(s, 0.28)
    body = clay.keep(high=up, k=0.1).body()
    body.push(0.05 * fnoise(body.v, 1.4, 3, seed))
    body.paint(stone_paint(body.ridges(30), 0.0, -length, seed, wet=-length * 0.76, streaks=0.8))
    part = body.reduce(tris, "rock")
    limbs, t = [], np.linspace(0, 1, 8)
    for s in spikes:
        bend, fork = s.get("bend", (0, 0)), s.get("fork", (0.5, 0, 0))
        split = (np.maximum(t - fork[0], 0) / (1 - fork[0])) ** 0.8
        axis = [s["at"][k] + bend[k] * t**1.8 + fork[1 + k] * split for k in range(2)]
        limbs.append((np.stack([*axis, up - t * (s["length"] + up)], -1), 0.4 * s["root"]))
    dripstone_mapped(part, limbs)
    occlude(part, 0.75, 1.6)
    return part.object(name)


@asset(700, zoom=1.15)
def stalactite_a():
    spikes = [
        dict(at=(0, 0), length=7.0, root=1.35, flutes=8, lips=(0.22, 0.42, 0.64), bend=(0.45, -0.1)),
        dict(at=(1.2, 0.3), length=3.4, root=0.62, flutes=6, lips=(0.38,), bend=(0.15, 0.05)),
        dict(at=(-1.0, -0.5), length=2.3, root=0.55, flutes=5, lips=(0.45,)),
        dict(at=(-0.5, 1.1), length=1.6, root=0.5, flutes=5, lips=()),
    ]
    return _dripstone("stalactite_a", 3, spikes, 7.0, 690, 0.055)


@asset(700, zoom=1.15)
def stalactite_b():
    spikes = [
        dict(at=(0, 0), length=11.0, root=1.95, flutes=9, lips=(0.15, 0.30, 0.46, 0.68), bend=(-0.7, 0.2)),
        dict(at=(0.25, -0.1), length=8.3, root=1.35, flutes=7, lips=(0.55, 0.78), bend=(0.2, -0.1), fork=(0.42, 1.05, -0.25)),
        dict(at=(-1.6, -0.5), length=3.9, root=0.75, flutes=6, lips=(0.38,), bend=(-0.2, 0.05)),
        dict(at=(1.3, 1.2), length=2.7, root=0.65, flutes=5, lips=(0.45,)),
    ]
    return _dripstone("stalactite_b", 21, spikes, 11.0, 695, 0.07)


@asset(700, zoom=1.15)
def stalactite_c():
    spikes = [
        dict(at=(0, 0), length=16.0, root=2.5, flutes=10, lips=(0.10, 0.20, 0.32, 0.47, 0.66), bend=(1.3, 0.2)),
        dict(at=(-1.95, 0.5), length=6.4, root=1.0, flutes=7, lips=(0.28, 0.55), bend=(-0.3, 0.0)),
        dict(at=(1.6, -1.2), length=4.2, root=0.85, flutes=6, lips=(0.38,), bend=(0.2, -0.1)),
        dict(at=(1.1, 1.7), length=2.8, root=0.7, flutes=5, lips=(0.45,)),
    ]
    return _dripstone("stalactite_c", 40, spikes, 16.0, 695, 0.09)


def _candle(clay, tiers, rng, drips=6, k=0.16):
    """Melts round-topped tiers [(x, y, height, radius)] with wax-like runs into the clay."""
    for x, y, h, r in tiers:
        clay.add(cone((x, y, -1.0), (x, y, h - r * 0.94), r * 1.22, r), k * 0.8)
    for x, y, h, r in tiers:
        turn = rng.uniform(0, TAU)
        for i in range(drips):
            a = turn + (i + rng.uniform(-0.28, 0.28)) / drips * TAU
            long = min(rng.uniform(0.55, 1.75) * r + 0.12 * h, h - r * 0.3)
            size = r * rng.uniform(0.13, 0.21)
            cs, sn = math.cos(a), math.sin(a)
            top = (x + cs * r * 0.66, y + sn * r * 0.66, h - r * 0.28)
            mid = (x + cs * r * 0.99, y + sn * r * 0.99, h - r * 0.72 - long * 0.35)
            low = (x + cs * r * 1.05, y + sn * r * 1.05, h - r * 0.72 - long)
            clay.add(path((top, mid, low), (size * 0.8, size * 0.85, size * 1.35)), k * 0.6)
    return clay


def _puddle(r, seed, height, z0=0.0, side=1):
    """The lobed foot that melts a stone into the floor (side 1) or the ceiling (side -1)."""
    edge = (r * (1 + 0.16 * around(np.linspace(0, TAU, 180, endpoint=False), 6, seed))).astype(np.float32)

    def foot(p):
        x, y, z = p
        rho = np.sqrt(x * x + y * y)
        reach = edge[(np.arctan2(y, x) * (180 / TAU)).astype(np.int32) % 180]
        out = rho / reach
        return ((z - z0) * side - 1.6 * height * np.clip(1 - out, 0, 1) ** 1.6 + 2.2 * np.maximum(out - 0.93, 0)) * 0.6

    a, b = z0 - 1.0 * side, z0 + 1.6 * height * side
    return Shape((-r * 1.3, -r * 1.3, min(a, b)), (r * 1.3, r * 1.3, max(a, b)), foot)


def _stalagmite(name, seed, tiers, foot, tris, cell, drips=6):
    rng = np.random.default_rng(seed)
    high = max(t[2] for t in tiers)
    x, y, h, r = tiers[-1]
    clay = _candle(Clay((-foot, -foot, -0.6), (foot, foot, high + 0.3), cell), tiers, rng, drips)
    clay.add(ball((x, y, h - r * 0.62), (r * 0.92, r * 0.92, r * 0.62)), r * 0.25)
    clay.add(_puddle(foot * 0.9, seed, 0.09 * high + 0.15), 0.5)
    body = clay.keep(low=-0.3).body()
    body.push(0.035 * fnoise(body.v, 1.5, 3, seed))
    paint = stone_paint(body.ridges(30), high, 0.0, seed, dirt=high * 0.22, streaks=0.8)

    def color(p, n):
        wet = step(h - r * 1.5, h - r * 0.1, p[:, 2] + 0.25 * r * fnoise(p, 2.0 / r, 2, seed + 5))
        return blend(paint(p, n), lin("#a9e2f8"), 0.8 * wet)

    body.paint(color)
    part = body.reduce(tris, "rock", focus=0.6 * step(h - 2.2 * r, h - 0.6 * r, body.v[:, 2]))
    middle = [t for t in tiers if math.hypot(t[0], t[1]) < 0.6]
    limbs = [([(middle[0][0], middle[0][1], -0.4), *[(t[0], t[1], t[2]) for t in middle]], middle[0][3])]
    limbs += [([(t[0], t[1], -0.4), (t[0], t[1], t[2])], t[3]) for t in tiers if t not in middle]
    dripstone_mapped(part, limbs)
    occlude(part, 0.75, 1.6, ground=0.0)
    return part.object(name)

@asset(700)
def stalagmite_a():
    return _stalagmite("stalagmite_a", 5, [(-0.35, 0.1, 1.5, 1.05), (0.15, 0.0, 2.8, 0.8), (0.1, 0.05, 4.0, 0.5)], 2.2, 690, 0.045)


@asset(700)
def stalagmite_b():
    tiers = [(1.15, -0.55, 2.4, 0.62), (-0.35, 0.1, 2.3, 1.45), (0.1, 0.1, 4.2, 1.05), (0.0, 0.0, 5.8, 0.74), (0.12, -0.05, 7.0, 0.46)]
    return _stalagmite("stalagmite_b", 9, tiers, 2.8, 695, 0.06)


@asset(700)
def stalagmite_c():
    tiers = [
        (-1.7, 0.35, 3.6, 0.72),
        (1.45, -0.8, 2.2, 0.8),
        (0.0, 0.1, 3.3, 1.75),
        (0.15, 0.1, 5.9, 1.3),
        (-0.05, 0.05, 8.1, 0.98),
        (0.1, 0.0, 9.8, 0.7),
        (0.22, 0.0, 11.0, 0.46),
    ]
    return _stalagmite("stalagmite_c", 14, tiers, 3.6, 695, 0.08, drips=5)


def _column(points, radii, flutes, high, seed, rng):
    """A fluted shaft from floor to ceiling with drip rings; `points` are its (x, y) from bottom to top."""
    a = np.linspace(0, TAU, 160, endpoint=False)[None, :]
    zs = np.linspace(-0.6, high + 0.6, 500)
    knots = np.linspace(0, high, 60)
    cx = np.interp(zs, knots, curve([q[0] for q in points], 60)).astype(np.float32)
    cy = np.interp(zs, knots, curve([q[1] for q in points], 60)).astype(np.float32)
    cr = np.interp(zs, knots, curve(radii, 60))
    lobes = np.abs(np.sin(a * flutes / 2 + 0.6 * around(a, 3, seed, zs[:, None] * 0.12))) - 0.62
    r = cr[:, None] * (1 + 0.20 * lobes * (0.8 + 0.5 * around(a, flutes * 0.6, seed + 5)))
    for at in np.arange(3.0, high - 1.0, 2.6):
        at += rng.uniform(-0.8, 0.8)
        s = (at - zs[:, None]) - 0.35 * around(a, flutes, seed + at) - 0.25 * lobes
        local = np.interp(at, zs, cr)
        r = r + local * rng.uniform(0.10, 0.22) * np.where(s < 0, np.exp(-((s / (0.6 * local + 0.2)) ** 2)), np.exp(-((s / 0.13) ** 2)))
    r = r.astype(np.float32)

    def shaft(p):
        x, y, z = p
        iz = np.clip(((z + 0.6) / (high + 1.2) * 499).astype(np.int32), 0, 499)
        dx, dy = x - cx[iz], y - cy[iz]
        ia = (np.arctan2(dy, dx) * (160 / TAU)).astype(np.int32) % 160
        return (np.sqrt(dx * dx + dy * dy) - r[iz, ia]) * 0.86

    wide = float(r.max())
    return Shape((cx.min() - wide, cy.min() - wide, -0.6), (cx.max() + wide, cy.max() + wide, high + 0.6), shaft)


def _pillar(name, seed, columns, pipes, tiers, foot, tris, cell):
    """Floor to ceiling: fluted shafts, organ pipes hanging around them, melted tiers at the foot."""
    rng = np.random.default_rng(seed)
    high, reach = 28.0, foot + 0.2
    clay = Clay((-reach, -reach, -0.6), (reach, reach, high + 0.6), cell)
    for k, (points, radii, flutes) in enumerate(columns):
        clay.add(_column(points, radii, flutes, high, seed + k * 3, rng), 0.35)
    for a, out, end, size in pipes:
        cs, sn = math.cos(a), math.sin(a)
        top = (cs * out * 1.12, sn * out * 1.12, high + 0.5)
        mid = (cs * out, sn * out, high - (high - end) * 0.35)
        low = (cs * out * 0.80, sn * out * 0.80, end)
        clay.add(path((top, mid, low), (size * 1.25, size * 0.9, size * 0.16)), 0.22)
    _candle(clay, tiers, rng, 6, 0.3)
    clay.add(_puddle(foot * 0.85, seed, 0.9), 0.6)
    clay.add(_puddle(foot * 0.85, seed + 8, 0.9, high, -1), 0.6)
    body = clay.keep(-0.3, high + 0.3).body()
    body.push(0.05 * fnoise(body.v, 1.2, 3, seed))
    body.paint(stone_paint(body.ridges(30), high, 0.0, seed, dirt=3.0, streaks=0.8))
    part = body.reduce(tris, "rock")
    limbs = [(np.stack([curve([q[k] for q in points], 9) for k in range(2)] + [np.linspace(-0.4, high + 0.4, 9)], -1), max(radii) * 0.6) for points, radii, _ in columns]
    for a, out, end, size in pipes:
        d = np.array((math.cos(a), math.sin(a)))
        limbs.append(([(*d * out * 1.12, high + 0.5), (*d * out, high - (high - end) * 0.35), (*d * out * 0.8, end)], size * 0.7))
    dripstone_mapped(part, limbs)
    occlude(part, 0.75, 2.2, ground=0.0)
    return part.object(name)


@asset(1500, zoom=1.2)
def pillar_a():
    column = [([(0, 0), (0.2, 0.1), (-0.1, 0.0), (0.1, 0.1), (0, 0)], [2.3, 1.55, 1.05, 1.5, 2.6], 11)]
    pipes = [
        (0.2, 2.5, 16.5, 0.62),
        (0.95, 2.6, 21.0, 0.55),
        (1.7, 2.45, 18.4, 0.60),
        (2.5, 2.6, 22.4, 0.52),
        (3.2, 2.5, 15.2, 0.64),
        (4.0, 2.65, 20.5, 0.55),
        (4.75, 2.5, 17.6, 0.62),
        (5.55, 2.6, 22.0, 0.52),
        (0.55, 3.3, 24.4, 0.42),
        (2.1, 3.3, 24.8, 0.40),
        (3.65, 3.3, 24.2, 0.42),
        (5.15, 3.3, 24.9, 0.40),
    ]
    tiers = [(1.75, 0.7, 4.6, 0.85), (-1.6, 1.1, 3.4, 0.95), (-0.9, -1.9, 5.8, 0.8), (1.2, -1.7, 2.8, 0.9), (0.1, 0.1, 6.8, 1.75)]
    return _pillar("pillar_a", 4, column, pipes, tiers, 4.2, 1490, 0.1)


@asset(1500, zoom=1.2)
def pillar_b():
    column = [
        ([(-0.4, 0), (-1.0, 0.1), (-1.25, 0.0), (-0.6, 0.0), (-0.3, 0)], [1.9, 1.1, 0.72, 1.1, 2.1], 9),
        ([(0.6, 0), (1.1, -0.1), (1.35, 0.1), (0.9, 0.1), (0.4, 0)], [1.5, 0.75, 0.5, 0.8, 1.7], 7),
    ]
    pipes = [
        (0.1, 2.6, 19.5, 0.58),
        (0.9, 2.4, 22.5, 0.52),
        (1.8, 2.3, 17.8, 0.58),
        (2.7, 2.6, 21.0, 0.55),
        (3.4, 2.7, 16.4, 0.60),
        (4.3, 2.4, 22.0, 0.50),
        (5.0, 2.4, 19.0, 0.56),
        (5.7, 2.6, 23.0, 0.50),
    ]
    tiers = [(2.0, 0.5, 5.2, 0.8), (-1.9, 0.9, 6.6, 0.9), (-0.8, -1.7, 3.6, 0.95), (1.2, -1.3, 2.6, 0.85)]
    return _pillar("pillar_b", 12, column, pipes, tiers, 4.0, 1490, 0.1)


# ==================================================================================== rocks


def _boulder(clay, centre, radii, rng, planes=9, soft=0.14, k=0.12):
    """Melts in an ellipsoid with softly chiselled flat sides."""
    egg, size = ball(centre, radii), min(radii)
    cuts = []
    for _ in range(planes):
        n = rng.normal(size=3)
        n[2] *= 0.75
        n /= np.linalg.norm(n)
        cuts.append((*(float(c) / r for c, r in zip(n, radii)), float(rng.uniform(0.62, 0.86))))

    def stone(p):
        d = egg.fn(p)
        x, y, z = (a - float(c) for a, c in zip(p, centre))
        for a, b, c, off in cuts:
            d = smax(d, (x * a + y * b + z * c - off) * size, soft)
        return d

    return clay.add(Shape(egg.lo, egg.hi, stone), k)


def _finish_rock(name, clay, tris, seed):
    body = clay.keep(low=-0.12, k=0.06).body(3)
    size = (body.v.max(0) - body.v.min(0)).max()
    body.push(size * 0.022 * fnoise(body.v, 2.2 / size, 4, seed))
    top = body.v[:, 2].max()
    body.paint(stone_paint(body.ridges(40), top, 0.0, seed, dirt=top * 0.45))
    part = body.reduce(tris, "rock")
    part.box_mapped()
    occlude(part, 0.7, size * 0.35, ground=0.0)
    return part.object(name)


@asset(350)
def rock_a():
    clay = Clay((-1.3, -1.2, -0.3), (1.3, 1.2, 1.3), 0.03)
    rng = np.random.default_rng(1)
    _boulder(clay, (-0.1, 0, 0.30), (0.85, 0.75, 0.68), rng)
    _boulder(clay, (0.62, -0.28, 0.05), (0.42, 0.40, 0.36), rng, soft=0.08, k=0.05)
    return _finish_rock("rock_a", clay, 340, 1)


@asset(350)
def rock_b():
    clay = Clay((-1.7, -1.5, -0.3), (1.8, 1.5, 1.8), 0.035)
    rng = np.random.default_rng(8)
    _boulder(clay, (0, 0, 0.25), (1.30, 1.00, 0.62), rng, 10, 0.12)
    _boulder(clay, (-0.25, 0.1, 0.95), (0.95, 0.80, 0.42), rng, 10, 0.10, 0.05)
    _boulder(clay, (1.15, -0.45, 0.05), (0.45, 0.42, 0.42), rng, 8, 0.08, 0.05)
    return _finish_rock("rock_b", clay, 345, 2)


@asset(350)
def rock_c():
    clay = Clay((-2.3, -2.0, -0.3), (2.3, 2.0, 3.4), 0.05)
    rng = np.random.default_rng(19)
    _boulder(clay, (-0.2, 0.1, 0.9), (1.45, 1.25, 1.95), rng, 12, 0.18)
    _boulder(clay, (0.95, -0.25, 0.5), (0.95, 0.95, 1.15), rng, 10, 0.14, 0.08)
    _boulder(clay, (-1.25, -0.75, 0.1), (0.62, 0.55, 0.55), rng, 8, 0.10, 0.06)
    clay.cut(cone((0.35, -1.6, 0.2), (0.15, 0.2, 3.2), 0.05, 0.16), 0.10)
    return _finish_rock("rock_c", clay, 345, 3)


@asset(350)
def rock_d():
    clay = Clay((-3.1, -2.6, -0.3), (3.1, 2.6, 3.8), 0.07)
    rng = np.random.default_rng(33)
    _boulder(clay, (0.35, 0.3, 0.9), (1.95, 1.65, 2.25), rng, 13, 0.22)
    _boulder(clay, (-1.35, -0.1, 0.6), (1.25, 1.2, 1.35), rng, 10, 0.18, 0.10)
    _boulder(clay, (1.55, -1.05, 0.2), (0.95, 0.85, 0.85), rng, 9, 0.14, 0.08)
    _boulder(clay, (-0.65, -1.55, 0.05), (0.6, 0.5, 0.5), rng, 8, 0.10, 0.06)
    return _finish_rock("rock_d", clay, 345, 4)


# ================================================================================= crystals


def _clip(planes, size=60.0):
    """The convex solid inside all planes (normal, offset): [(plane index, polygon)]."""
    s = size
    polys = []
    for k in range(3):
        for d in (-1, 1):
            i, j = (k + 1) % 3, (k + 2) % 3
            ring = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = np.zeros(3)
                q[k], q[i], q[j] = d * s, a * s, b * s
                ring.append(q)
            polys.append((-1, ring if d > 0 else ring[::-1]))
    for index, (n, off) in enumerate(planes):
        n = np.asarray(n, float)
        n = n / np.linalg.norm(n)
        kept, rim = [], []
        for who, ring in polys:
            side = [float(q @ n) - off for q in ring]
            out = []
            for i in range(len(ring)):
                a, b, da, db = ring[i], ring[(i + 1) % len(ring)], side[i], side[(i + 1) % len(ring)]
                if da <= 0:
                    out.append(a)
                if (da < -1e-9 and db > 1e-9) or (da > 1e-9 and db < -1e-9):
                    q = a + (b - a) * (da / (da - db))
                    out.append(q)
                    rim.append(q)
            if len(out) >= 3:
                kept.append((who, out))
        if len(rim) >= 3:
            rim = np.array(rim)
            c = rim.mean(0)
            u = np.cross(n, (0, 0, 1) if abs(n[2]) < 0.9 else (1, 0, 0))
            u /= np.linalg.norm(u)
            order = np.argsort(np.arctan2((rim - c) @ np.cross(n, u), (rim - c) @ u))
            ring = []
            for q in rim[order]:
                if not ring or np.linalg.norm(q - ring[-1]) > 1e-6:
                    ring.append(q)
            if len(ring) > 1 and np.linalg.norm(ring[0] - ring[-1]) < 1e-6:
                ring.pop()
            if len(ring) >= 3:
                kept.append((index, ring))
        polys = kept
    return polys


def crystal(foot, direction, length, radius, rng, detail=2, bright=1.0, root=0.018, floor=-0.1):
    """A six-sided prism with a cut, slightly crooked tip, painted in greys (dark root, bright tip).

    `detail` 2 bevels all long edges, 1 only those of the shaft, 0 none. Nothing goes below z = `floor`.
    """
    d = Vector(direction).normalized()
    turn = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
    planes, start = [], rng.uniform(0, 1)
    tip = np.array((rng.uniform(-0.3, 0.3) * radius, rng.uniform(-0.3, 0.3) * radius, length))
    sides = []
    for i in range(6):
        a = (i + start + rng.uniform(-0.09, 0.09)) / 6 * TAU
        r = radius * (0.92 + (0.10 if i % 2 else -0.06) + rng.uniform(-0.05, 0.05))
        lean = 0.035 + rng.uniform(0, 0.02)
        sides.append((np.array((math.cos(a), math.sin(a), lean)), r))
    for n, r in sides:
        planes.append((n / np.linalg.norm(n), r / np.linalg.norm(n)))
    for i, (n, r) in enumerate(sides):
        steep = 0.62 + (0.16 if i % 2 else -0.02) + rng.uniform(-0.05, 0.05)
        t = np.array((n[0], n[1], steep))
        t /= np.linalg.norm(t)
        planes.append((t, float(t @ tip) - (0.0 if i % 2 else 0.04 * radius)))
    planes.append((np.array(turn.transposed() @ Vector((0, 0, -1))), float(foot[2]) - floor))
    solid = _clip(planes)
    facets = len(planes)
    if detail:
        edges = {}
        for who, ring in solid:
            for a, b in zip(ring, ring[1:] + ring[:1]):
                key = tuple(sorted((tuple(np.round(a, 5)), tuple(np.round(b, 5)))))
                edges.setdefault(key, []).append(who)
        width = radius * (0.075 if detail > 1 else 0.09)
        extra = {}
        for (a, b), who in edges.items():
            if len(who) != 2 or facets - 1 in who or np.linalg.norm(np.subtract(a, b)) < 0.45 * radius:
                continue
            if detail == 1 and not all(w < 6 for w in who):
                continue
            m = planes[who[0]][0] + planes[who[1]][0]
            m = m / np.linalg.norm(m)
            extra[tuple(sorted(who))] = (m, float(m @ np.array(a)) - width * 0.5)
        solid = _clip(planes + list(extra.values()))
    parts = []
    for who, ring in solid:
        if who == facets - 1:
            continue
        ring = [q for i, q in enumerate(ring) if np.linalg.norm(q - ring[i - 1]) > 0.02 * radius]
        if len(ring) < 3:
            continue
        part = Part(np.array(ring), [(0, i, i + 1) for i in range(1, len(ring) - 1)], "crystal")
        shine = 1.30 if who >= facets else (0.72 + 0.42 * rng.random()) * (1.12 if who >= 6 else 0.92)

        def grey(p, n, shine=shine):
            t = np.clip(p[:, 2] / length, 0, 1)
            v = (root + (0.95 - root) * t**2.1) * shine * bright
            return np.stack([v, v, v], -1)

        parts.append(part.paint(grey))
    return merge(parts).moved(matrix=Matrix.Translation(Vector(foot)) @ turn.to_4x4())

def _cluster(name, seed, gems, base, base_tris, cell):
    """Crystals [(x, y, lean x, lean y, length, radius, detail)] growing from a small rock."""
    rng = np.random.default_rng(seed)
    lo = [min(x - r[0] for x, _, _, r in base) - 0.2, min(y - r[1] for _, y, _, r in base) - 0.2, -0.3]
    hi = [max(x + r[0] for x, _, _, r in base) + 0.2, max(y + r[1] for _, y, _, r in base) + 0.2]
    clay = Clay(lo, (*hi, max(z + r[2] for _, _, z, r in base) + 0.2), cell)
    for x, y, z, r in base:
        _boulder(clay, (x, y, z), r, rng, 8, 0.12 * min(r), 0.10 * min(r))
    body = clay.keep(low=-0.12, k=0.05).body(2)
    top = body.v[:, 2].max()
    body.push(0.03 * top * fnoise(body.v, 2.5 / top, 3, seed))
    body.paint(stone_paint(body.ridges(24), top, 0.0, seed, dirt=top * 0.4))
    parts = [body.reduce(base_tris, "rock").box_mapped()]
    for x, y, lx, ly, long, r, detail in gems:
        z = 0.35 * top * (1 - min(math.hypot(x, y) / (base[0][3][0] + 0.01), 1))
        parts.append(crystal((x, y, z), (lx, ly, 1), long - z, r, rng, detail))
    part = occlude(merge(parts), 0.7, 0.35 * max(g[4] for g in gems), ground=0.0)
    return part.object(name)


@asset(400)
def crystal_a():
    gems = [
        (0.0, 0.08, 0.05, 0.02, 3.05, 0.50, 2),
        (-0.46, -0.12, -0.40, -0.12, 2.25, 0.36, 1),
        (0.52, -0.05, 0.44, -0.05, 1.95, 0.33, 0),
        (0.08, -0.48, 0.10, -0.58, 1.50, 0.28, 0),
        (-0.15, 0.50, -0.12, 0.55, 1.70, 0.30, 0),
        (0.66, 0.42, 0.75, 0.45, 1.05, 0.19, 0),
        (-0.78, 0.30, -0.95, 0.30, 0.95, 0.18, 0),
    ]
    base = [(0, 0, 0.08, (1.0, 0.9, 0.42)), (0.66, -0.42, 0.0, (0.42, 0.38, 0.30)), (-0.74, -0.30, 0.0, (0.36, 0.36, 0.26))]
    return _cluster("crystal_a", 3, gems, base, 86, 0.035)


@asset(400)
def crystal_b():
    gems = [
        (-0.15, 0.15, -0.06, 0.02, 5.55, 0.80, 2),
        (0.80, 0.0, 0.21, -0.02, 4.35, 0.62, 1),
        (-1.00, -0.15, -0.38, -0.10, 3.30, 0.52, 0),
        (0.15, -0.85, 0.08, -0.40, 2.60, 0.44, 0),
        (1.30, -0.60, 0.64, -0.38, 1.80, 0.32, 0),
        (-0.45, 1.00, -0.22, 0.50, 2.70, 0.42, 0),
        (-1.45, 0.55, -0.85, 0.35, 1.40, 0.27, 0),
    ]
    base = [(0, 0, 0.1, (1.75, 1.45, 0.72)), (1.2, -0.8, 0.0, (0.70, 0.62, 0.50)), (-1.3, -0.65, 0.0, (0.60, 0.55, 0.42))]
    return _cluster("crystal_b", 7, gems, base, 90, 0.055)


@asset(400)
def crystal_c():
    gems = [
        (0.0, 0.0, 0.34, -0.06, 9.5, 1.32, 2),
        (-1.25, 0.05, -0.17, 0.02, 5.2, 0.85, 1),
        (1.25, -1.0, 0.52, -0.42, 3.5, 0.62, 0),
        (-0.55, -1.35, -0.20, -0.52, 2.8, 0.54, 0),
        (0.25, 1.45, 0.12, 0.42, 4.0, 0.66, 0),
        (-2.15, -0.55, -0.70, -0.28, 2.0, 0.40, 0),
        (2.15, 0.35, 0.95, 0.15, 1.8, 0.35, 0),
    ]
    base = [(0, 0, 0.15, (2.6, 2.2, 1.05)), (1.85, -0.9, 0.0, (1.0, 0.9, 0.7)), (-1.9, -0.7, 0.0, (0.95, 0.85, 0.62))]
    return _cluster("crystal_c", 12, gems, base, 84, 0.08)


@asset(400)
def crystal_d():
    gems = [
        (0.0, 0.02, 0.10, 0.02, 1.32, 0.20, 2),
        (-0.18, -0.05, -0.42, -0.12, 0.88, 0.145, 1),
        (0.20, -0.08, 0.60, -0.28, 0.68, 0.12, 0),
        (0.02, 0.21, 0.05, 0.62, 0.62, 0.11, 0),
    ]
    base = [(0, 0, 0.03, (0.42, 0.38, 0.20)), (0.27, -0.18, 0.0, (0.18, 0.17, 0.13))]
    return _cluster("crystal_d", 21, gems, base, 90, 0.016)


# ================================================================================ mushrooms


def _dome(profile, columns, rows, tilt=(0.0, 0.0), at=(0.0, 0.0), wave=(0.0, 3), seed=0):
    """Points (rows, columns, 3) of a cap: a smooth profile [(radius, z)] with a wavy brim."""
    prof = curve(profile, 160)
    long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    s = np.linspace(0, long[-1], rows)
    r, z = np.interp(s, long, prof[:, 0]), np.interp(s, long, prof[:, 1])
    a = np.arange(columns) / columns * TAU
    brim = (r / r.max()) ** 3
    lift = wave[0] * (np.sin(a * wave[1] + seed) + 0.7 * around(a, wave[1] * 2.2, seed + 1))
    radius = r[:, None] * (1 + 0.05 * brim[:, None] * around(a, 5, seed + 4)[None])
    x, y = radius * np.cos(a), radius * np.sin(a)
    h = z[:, None] + brim[:, None] * lift[None] + x * math.tan(tilt[0]) + y * math.tan(tilt[1])
    return np.stack([x + at[0], y + at[1], h], -1)


def _spots(top, places, color="#eafff4", sides=8, mat="glow"):
    """Raised round spots on a cap surface. `places` are (row 0-1, turn 0-1, radius)."""
    parts, rows, count = [], len(top), top.shape[1]
    for s, turn, radius in places:
        i, j = s * (rows - 1), turn * count
        i0, j0, i1, j1 = int(i), int(j) % count, min(int(i) + 1, rows - 1), (int(j) + 1) % count
        a, b, c, d = top[i0, j0], top[i1, j0], top[i0, j1], top[i1, j1]
        u, v = i - int(i), j - int(j)
        centre = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
        down, side = (b - a) + (d - c), (c - a) + (d - b)
        side = side / np.linalg.norm(side)
        n = np.cross(down, side)
        n /= np.linalg.norm(n) * (1 if n[2] >= 0 else -1)
        down = np.cross(side, n)
        k = np.arange(sides) / sides * TAU
        long = 1.0 + 0.16 * math.sin(turn * 40)
        disc = np.cos(k)[:, None] * side * long + np.sin(k)[:, None] * down / long
        rings = np.stack([centre + disc * radius - n * 0.03, centre + disc * radius * 0.66 + n * radius * 0.2])
        part = merge(lattice(rings, mat, True), fan(rings[1], mat, rings[1].mean(0) + n * radius * 0.07))
        if part.n.reshape(-1, 3).mean(0) @ n < 0:
            part = part.flipped()
        part.smooth()
        parts.append(part.paint(lambda p, q, c0=centre, r0=radius: blend(lin(color) * 0.6, lin(color), step(r0, 0.3 * r0, np.linalg.norm(p - c0, axis=1)))))
    return merge(parts)


def _ring_of(points):
    """A closed ring of points as a function of the angle."""
    closed = np.concatenate([points, points[:1]])
    n = len(points)
    return lambda a: np.stack([np.interp(a / TAU * n, np.arange(n + 1), closed[:, k]) for k in range(3)], -1)


def _gills(outer, inner, depth, count, ridge, valley, core):
    """Radial pleats under a cap. `outer` and `inner` are functions of the angle giving points."""
    a = np.arange(count * 2) / (count * 2) * TAU
    low = (np.arange(count * 2) % 2 == 0)[:, None]
    drop = np.array((0, 0, -depth)) * low
    o, i = outer(a), inner(a)
    rows = np.stack([o + drop * 0.25, o * 0.45 + i * 0.55 + drop, i + drop * 0.55])
    c = np.where(low, lin(ridge), lin(valley))
    colors = np.stack([c, c, blend(c, lin(core), np.full(len(a), 0.45))])
    return lattice(rows, "cap", True, 55, colors).facing((0, 0, -1))


def _toadstool(profile, line, radii, caps, stem, *, columns=28, rows=9, gills=24, sides=10, stem_rows=9, tilt=(0.0, 0.0), wave=(0.06, 3), spots=(), seed=0, skirt=None, depth=0.24, spot_sides=8):
    """One mushroom: soft stem, optional skirt, bell or dome cap with a rolled rim, gills and spots.

    `caps` are the colours (apex, middle, brim, rim, gill ridge, gill valley, gill core), `stem` those
    of the stem (foot, middle, top).
    """
    line = np.asarray(line, float)
    at, high = line[-1, :2], line[-1, 2]
    top = _dome(profile, columns, rows, tilt, at, wave, seed)
    s, a = np.linspace(0, 1, rows), np.arange(columns) / columns * TAU
    shade = np.repeat(ramp(s, (0, caps[0]), (0.45, caps[1]), (0.82, caps[2]), (1, caps[3]))[:, None], columns, 1)
    fibre = np.where(np.arange(columns) % 2, 1.0, -1.0)[None] * (s[:, None] ** 2) * 0.13
    cloud = 0.2 * around(a, 6, seed + 3)[None] * np.sin(s * np.pi)[:, None]
    parts = [lattice(top, "cap", True, 180, np.clip(shade * (1 + fibre + cloud)[..., None], 0, 1)).facing((0, 0, 1))]
    brim, wide = top[-1], profile[-1][0]
    centre = np.array((*at, 0))
    inward = (centre - brim) * np.array((1, 1, 0)) / wide
    lip1 = brim + np.array((0, 0, -0.04 * wide)) + inward * 0.01 * wide
    lip2 = brim + np.array((0, 0, -0.028 * wide)) + inward * 0.075 * wide
    rim = np.stack([np.tile(lin(c), (columns, 1)) for c in (caps[3], caps[4], caps[3])])
    parts.append(lattice(np.stack([brim, lip1, lip2]), "cap", True, 180, rim).facing((0, 0, -1)))
    neck = float(np.asarray(radii)[-1])
    slope = lambda a, r: r * (np.cos(a) * math.tan(tilt[0]) + np.sin(a) * math.tan(tilt[1]))  # noqa: E731
    inner = lambda a: np.stack([at[0] + neck * np.cos(a), at[1] + neck * np.sin(a), high - 0.04 + slope(a, neck)], -1)  # noqa: E731
    parts.append(_gills(_ring_of(lip2 + np.array((0, 0, 0.012 * wide))), inner, depth, gills, *caps[4:7]))

    path_, r = curve(line, stem_rows), curve(radii, stem_rows)
    body = sweep(path_, r, sides, "skin", caps=(False, False))

    def color(p, n):
        z = np.clip((p[:, 2] - line[0, 2]) / (high - line[0, 2]), 0, 1)
        c = ramp(z, (0, stem[0]), (0.25, stem[1]), (0.92, stem[2]))
        streak = fnoise(p * np.array((1, 1, 0.12)), 2.2 / max(radii), 2, seed)
        c = c * (1 - 0.32 * step(0.0, 0.55, streak))[:, None]
        return blend(c, lin("#4a6a55"), 0.6 * step(0.17, 0.02, z + 0.06 * fnoise(p, 2.5, 2, seed + 2)))

    parts.append(body.paint(color))
    if skirt:
        z0, size = skirt
        k = int(np.argmin(np.abs(path_[:, 2] - z0)))
        a, x, y, own = np.arange(14) / 14 * TAU, path_[k, 0], path_[k, 1], r[k]
        rings = [(own * 0.95, 0.12 * size, 0), (own + 0.45 * size, 0.0, 0.03 * size), (own + 0.85 * size, -0.42 * size, 0.12 * size), (own + 0.40 * size, -0.06 * size, 0.03 * size)]
        points = np.stack([np.stack([x + q * np.cos(a), y + q * np.sin(a), z0 + z + w * np.sin(a * 4 + seed)], -1) for q, z, w in rings])
        tones = np.stack([np.tile(lin(c), (14, 1)) for c in (stem[2], stem[2], "#ffffff", stem[1])])
        parts.append(lattice(points, "skin", True, 95, tones, flip=True))
    if spots:
        parts.append(_spots(top, spots, sides=spot_sides))
    return merge(parts)


def _mound(lumps, tris, seed, low="#5a6f8f", high="#8fd0a4", mat="cloth", cell=0.05):
    """A soft mossy cushion out of (x, y, radius, height) lumps, for the feet of plants."""
    r = max(math.hypot(x, y) + w for x, y, w, _ in lumps) + 0.15
    clay = Clay((-r, -r, -0.3), (r, r, max(h for *_, h in lumps) + 0.2), cell)
    for x, y, w, h in lumps:
        clay.add(ball((x, y, -0.02), (w, w * 0.92, h)), 0.12)
    body = clay.keep(low=-0.15, k=0.04).body(2)
    body.push(0.05 * fnoise(body.v, 2.6, 3, seed))
    top = body.v[:, 2].max()
    ridge = body.ridges(20)

    def color(p, n):
        c = blend(lin(low), lin(high), step(0.0, top, p[:, 2]) * (0.55 + 0.45 * n[:, 2]))
        c = blend(c, lin("#c9f0bb"), 0.6 * step(0.1, 0.8, ridge) * step(0.1, 0.9, n[:, 2]))
        return c * (1 + 0.3 * fnoise(p, 5.0, 2, seed + 1))[:, None]

    return body.paint(color).reduce(tris, mat)


TEAL = ("#0660a8", "#0a9fb4", "#22d3bb", "#8dfcdc", "#c4fff0", "#0a7a8c", "#fff0b0")
PINK = ("#86159a", "#d42fa4", "#ff62b4", "#ffb4cc", "#ffd9d6", "#b0247f", "#ffe9a0")


@asset(1200)
def mushroom_a():
    profile = [(0, 5.5), (0.22, 5.47), (0.58, 5.27), (0.92, 4.88), (1.22, 4.40), (1.60, 3.98), (2.05, 3.70), (2.42, 3.58), (2.56, 3.50)]
    line = [(0.36, 0, -0.15), (0.26, 0.02, 0.35), (0.02, 0.05, 1.2), (-0.14, 0, 2.4), (-0.02, 0, 3.6), (0.12, 0, 4.5)]
    spots = [(0.22, 0.05, 0.19), (0.25, 0.42, 0.22), (0.24, 0.73, 0.17), (0.46, 0.20, 0.23), (0.50, 0.58, 0.26), (0.47, 0.90, 0.20), (0.72, 0.04, 0.17), (0.74, 0.36, 0.20), (0.73, 0.75, 0.18)]
    part = _toadstool(profile, line, [0.66, 0.50, 0.31, 0.24, 0.23, 0.33], TEAL, ("#5c7f8e", "#a3cfca", "#f4ffe9"), columns=28, rows=8, gills=20, sides=10, stem_rows=8, tilt=(0.10, -0.05), wave=(0.09, 3), spots=spots, spot_sides=7, seed=2, skirt=(3.35, 0.42))
    baby = _toadstool([(0, 1.05), (0.20, 1.02), (0.36, 0.84), (0.42, 0.62)], [(0.72, -0.34, -0.1), (0.98, -0.50, 0.3), (1.02, -0.52, 0.74)], [0.17, 0.12, 0.10], TEAL, ("#5c7f8e", "#a3cfca", "#f4ffe9"), columns=9, rows=4, gills=5, sides=5, stem_rows=3, tilt=(-0.16, 0.14), wave=(0.0, 2), seed=4, depth=0.05)
    return occlude(merge(part, baby), 0.7, 1.3, ground=0.0).object("mushroom_a")


@asset(1200)
def mushroom_b():
    stem = ("#8a6a92", "#e0bcd0", "#fff4e4")
    mother = _toadstool(
        [(0, 3.5), (0.35, 3.46), (0.78, 3.27), (1.12, 2.92), (1.32, 2.50), (1.36, 2.22), (1.30, 2.10)],
        [(0.15, 0.10, -0.12), (0.05, 0.05, 0.6), (-0.10, 0.0, 1.5), (-0.05, 0.0, 2.55)],
        [0.42, 0.34, 0.24, 0.27], PINK, stem, columns=21, rows=6, gills=14, sides=8, stem_rows=5, tilt=(-0.10, 0.06), wave=(0.05, 3), seed=5, depth=0.18, spot_sides=7,
        spots=[(0.10, 0.4, 0.22), (0.42, 0.28, 0.19), (0.45, 0.68, 0.22), (0.42, 0.98, 0.17), (0.74, 0.50, 0.17)],
    )  # fmt: skip
    second = _toadstool(
        [(0, 2.35), (0.30, 2.33), (0.70, 2.20), (0.98, 1.98), (1.12, 1.76), (1.12, 1.68)],
        [(0.55, -0.10, -0.12), (0.95, -0.20, 0.5), (1.18, -0.28, 1.1), (1.22, -0.30, 1.78)],
        [0.32, 0.25, 0.17, 0.20], PINK, stem, columns=17, rows=5, gills=11, sides=6, stem_rows=4, tilt=(0.16, -0.10), wave=(0.05, 2), seed=9, depth=0.13, spot_sides=6,
        spots=[(0.30, 0.10, 0.15), (0.34, 0.62, 0.17), (0.66, 0.85, 0.15)],
    )  # fmt: skip
    child = _toadstool(
        [(0, 1.32), (0.24, 1.29), (0.45, 1.14), (0.52, 0.94), (0.47, 0.82)],
        [(-0.42, -0.35, -0.12), (-0.62, -0.48, 0.3), (-0.70, -0.55, 0.98)],
        [0.22, 0.17, 0.15], PINK, stem, columns=12, rows=4, gills=6, sides=6, stem_rows=3, tilt=(-0.18, -0.12), wave=(0.02, 2), seed=13, depth=0.07, spot_sides=6,
        spots=[(0.12, 0.3, 0.10), (0.55, 0.75, 0.09)],
    )  # fmt: skip
    return occlude(merge(mother, second, child), 0.7, 1.0, ground=0.0).object("mushroom_b")


AMBER = ("#6e2468", "#c84a40", "#ff8f3a", "#ffd97a", "#fff0b8", "#ff9c4a")


def shelf(x, z, wide, deep, thick, count, seed, tones=AMBER, spots=3, fine=True, spot="#fff3c4"):
    """A half-round shelf mushroom growing from the wall y = 0 towards -Y."""
    a = np.linspace(0, np.pi, count)
    edge = 1 + 0.07 * np.sin(a * 3 + seed) + 0.05 * around(a, 7, seed)
    out = np.stack([np.cos(a) * wide * edge, -np.sin(a) ** 0.82 * deep * edge], -1)
    fold = np.where(np.arange(count) % 2, 1.0, 0.0)
    profile = [
        (0.0, 0.55, 0, 0), (0.34, 0.62, 0, 0), (0.62, 0.50, 1, 0), (0.86, 0.26, 2, 0), (0.98, 0.02, 3, 0),
        (1.0, -0.16, 4, 0), (0.93, -0.30, 3, 0.06), (0.50, -0.46, 4, 0.24), (0.0, -0.95, 5, 0.18),
    ]  # fmt: skip
    if not fine:
        profile = [profile[i] for i in (0, 2, 4, 5, 8)]
    rows, colors = [], []
    for s, h, c, pleat in profile:
        wave = 0.05 * wide * s**3 * np.sin(a * 4 + seed * 2)
        y = np.where(s == 0, 0.22, out[:, 1] * s + 0.04)
        rows.append(np.stack([x + out[:, 0] * max(s, 0.42), y, z + h * thick + wave - 0.10 * s * deep * np.sin(a) - pleat * thick * fold], -1))
        tone = np.tile(lin(tones[c]), (count, 1)) * (1 + 0.16 * around(a, 6, seed + s * 5))[:, None]
        colors.append(blend(tone, lin(tones[1]) * 0.8, (1 - fold) * min(pleat * 3.8, 0.8)))
    parts = [lattice(np.stack(rows), "cap", False, 70, np.clip(np.stack(colors), 0, 1))]
    parts[0] = parts[0].outward((x, 0.1, z))
    if spots:
        top = np.stack(rows[1:5] if fine else rows[:3])
        places = [(0.35 + 0.35 * ((k * 0.37 + seed * 0.21) % 1), (0.12 + 0.76 * (k + 0.5) / spots) * (count - 1) / count, 0.075 * wide * (0.8 + 0.5 * ((k * 0.61 + seed * 0.3) % 1))) for k in range(spots)]
        parts.append(_spots(top, places, color=spot, sides=7 if fine else 6))
    return merge(parts)


@asset(1200, views=(dict(night=True, yaw=35, pitch=12), dict(night=False, yaw=-30, pitch=14), dict(night=False, yaw=60, pitch=-20, ground=False), dict(night=True, yaw=-20, pitch=-30, ground=False)))
def mushroom_c():
    """Shelves growing from a wall: the wall is the plane y = 0, the shelves reach towards -Y."""
    parts = []
    shelves = [
        (0.10, 0.42, 1.36, 1.22, 0.30, 16, 1),
        (-0.42, 1.10, 1.02, 0.96, 0.25, 15, 2),
        (0.52, 1.52, 0.86, 0.80, 0.21, 14, 3),
        (-0.12, 1.98, 0.62, 0.60, 0.17, 11, 4),
        (0.40, 2.34, 0.36, 0.38, 0.12, 8, 5),
    ]
    for x, z, wide, deep, thick, count, seed in shelves:
        parts.append(shelf(x, z, wide, deep, thick, count, seed, spots=3 if count > 9 else 0))
    return occlude(merge(parts), 0.65, 0.8, others=[_wall()]).object("mushroom_c")

def decals(part, places, color, sides=7, lift=0.006, mat="skin", rim=1.0, bulge=1.3):
    """Crisp flat spots that hug a surface: `places` are (x, y, z, radius[, stretch, turn])."""
    vn = np.zeros_like(part.v)
    vn[part.f.ravel()] = part.n.reshape(-1, 3)

    def snap(q):
        idx, w = _nearest(part.v, part.f, np.atleast_2d(q))
        n = (vn[idx] * w[..., None]).sum(1)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        return (part.v[idx] * w[..., None]).sum(1), n

    out = []
    for place in places:
        (x, y, z, r), (stretch, turn) = place[:4], (*place[4:], 1.0, 0.0)[:2]
        c, n = snap(np.array((x, y, z)))
        u = np.cross(n[0], (0, 0, 1.0)) if abs(n[0][2]) < 0.95 else np.array((1.0, 0, 0))
        u /= np.linalg.norm(u)
        a = np.arange(sides) / sides * TAU
        e, h = np.cos(a) * r * stretch, np.sin(a) * r / stretch
        e, h = e * math.cos(turn) - h * math.sin(turn), e * math.sin(turn) + h * math.cos(turn)
        ring, rn = snap(c + e[:, None] * u + h[:, None] * np.cross(n[0], u))
        spot = fan(ring + rn * lift, mat, c[0] + n[0] * lift * bulge)
        normals = np.concatenate([rn, n])
        spot = spot if spot.n.reshape(-1, 3).mean(0) @ n[0] > 0 else spot.flipped()
        spot.n = normals[spot.f]
        tone = lin(color)
        spot.c = np.concatenate([np.tile(np.clip(tone * rim, 0, 1), (sides, 1)), [tone]])[spot.f]
        out.append(spot)
    return merge(out)


def open_end(part, axis, at, side=1):
    """Removes the flat cap at a cut plane. Returns the part and the loop of points around the hole."""
    p = part.p
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    cap = (np.abs(p[..., axis] - at).max(1) < 0.12) & (n[:, axis] * side > 0.8)
    keep = ~cap
    out = Part(part.v, part.f[keep], part.m[keep], part.n[keep], part.c[keep], part.uv[keep])
    edges = {}
    for t in out.f:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            edges[(int(a), int(b))] = edges.get((int(a), int(b)), 0) + 1
    follow = {b: a for (a, b) in edges if (b, a) not in edges}
    loops = []
    while follow:
        start, walk = next(iter(follow)), []
        q = start
        while q in follow:
            walk.append(q)
            q = follow.pop(q)
        loops.append(walk)
    loop = max(loops, key=len)
    return out, out.v[loop]


def bridge(a, b, mat, axis=1):
    """Joins two loops around the same axis that have different numbers of points."""
    i, j = [k for k in range(3) if k != axis]

    def ordered(q):
        c = q.mean(0)
        t = np.arctan2(q[:, j] - c[j], q[:, i] - c[i])
        order = np.argsort(t)
        return q[order], t[order]

    (a, ta), (b, tb) = ordered(np.asarray(a, float)), ordered(np.asarray(b, float))
    na, nb = len(a), len(b)
    v, f, x, y = np.concatenate([a, b]), [], 0, 0
    y0 = int(np.argmin(np.abs(np.angle(np.exp(1j * (tb - ta[0]))))))
    tb = np.unwrap(np.roll(tb, -y0))
    tb += TAU * np.round((ta[0] - tb[0]) / TAU)
    while x < na or y < nb:
        nx = ta[(x + 1) % na] + (TAU if x + 1 >= na else 0)
        ny = tb[(y + 1) % nb] + (TAU if y + 1 >= nb else 0)
        if y >= nb or (x < na and nx <= ny):
            f.append((x % na, (x + 1) % na, na + (y + y0) % nb))
            x += 1
        else:
            f.append((x % na, na + (y + 1 + y0) % nb, na + (y + y0) % nb))
            y += 1
    return Part(v, f, mat).outward()


def fin(root, edge, rows, mat, inner, outer, thick=0.12, ragged=0.0, seed=0, bend=None, ray=0.80):
    """A fin between a root line and its outer edge (same number of points each); both sides, closed."""
    a, b = np.asarray(root, float), np.asarray(edge, float)
    n = len(a)
    rng = np.random.default_rng(seed)
    odd = np.arange(n) % 2
    reach = 1 - ragged * (odd * 0.7 + rng.uniform(0, 0.6, n)) * (np.arange(n) > 0) * (np.arange(n) < n - 1)
    b = a + (b - a) * reach[:, None]
    v = np.linspace(0, 1, rows)[:, None, None]
    p = a[None] + (b - a)[None] * v
    if bend is not None:
        p = p + np.asarray(bend, float) * (v**2)
    across = np.cross(np.gradient(p, axis=1), (b - a)[None])
    across /= np.maximum(np.linalg.norm(across, axis=-1, keepdims=True), 1e-9)
    size = thick * (1 - v * 0.96) * np.sin(np.linspace(0, np.pi, n))[None, :, None] ** 0.35 / 2
    shell = np.concatenate([p + across * size, (p - across * size)[::-1]])
    c = blend(lin(inner), lin(outer), np.repeat(v[:, 0], n, 1)) * np.where(odd, 1.0, ray)[None, :, None]
    part = lattice(shell, mat, False, 120, np.concatenate([c, c[::-1]]))
    return part.outward()


def _wall(size=3.0):
    """A stand-in for the wall behind an asset, for the ambient occlusion only."""
    return lattice([[(-size, 0.1, -1), (size, 0.1, -1)], [(-size, 0.1, 2 * size), (size, 0.1, 2 * size)]], "rock")

# ======================================================================= building blocks


def orb(centre, radius, mat, color, sides=8, rows=5, squash=1.0):
    """A small ball."""
    t = np.linspace(-np.pi / 2, np.pi / 2, rows)[:, None]
    a = np.arange(sides)[None, :] / sides * TAU
    c = np.asarray(centre, float)
    p = np.stack(np.broadcast_arrays(np.cos(t) * np.cos(a) * radius, np.cos(t) * np.sin(a) * radius, np.sin(t) * radius * squash), -1) + c
    return lattice(p, mat, True).paint(color)


def turned_shape(profile, sides, mat, colors, angle=40.0, centre=(0, 0), turn=0.0):
    """Turned around Z: [(radius, z)] from the bottom up, one colour per profile point."""
    a = np.arange(sides) / sides * TAU + turn
    p = np.stack([np.stack([centre[0] + r * np.cos(a), centre[1] + r * np.sin(a), np.full(sides, z)], -1) for r, z in profile])
    tones = np.stack([np.tile(lin(c), (sides, 1)) for c in colors])
    return lattice(p, mat, True, angle, tones)


def dial(profile, sides, mat, colors, angle=40.0, turn=0.0):
    """Turned around Y and seen from -Y: [(radius, y)] from the outside inwards."""
    a = np.arange(sides) / sides * TAU + turn
    p = np.stack([np.stack([r * np.cos(a), np.full(sides, y), r * np.sin(a)], -1) for r, y in profile])
    tones = np.stack([np.tile(lin(c), (sides, 1)) for c in colors])
    return lattice(p, mat, True, angle, tones).facing((0, -1, 0))


def batten(a, b, width, depth, mat, color, y=0.0, ends=False, chamfer=0.0):
    """A slat on a wall facing -Y from (x, z) a to b: front and sides, on request also the ends."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / max(np.linalg.norm(b - a), 1e-9)
    n, c = np.array((-d[1], d[0])), chamfer
    half = width / 2
    section = [(half, 0.0), (half, depth - c), (half - c, depth), (c - half, depth), (-half, depth - c), (-half, 0.0)]
    if not c:
        section = [section[0], section[2], section[3], section[5]]
    rows = np.stack([[(q[0] + n[0] * s, y - h, q[1] + n[1] * s) for s, h in section] for q in (a, b)])
    across = np.array([s for s, _ in section]) + half
    uv = np.stack(np.meshgrid(across, [0, np.linalg.norm(b - a)]), -1) + (a[0] * 0.37 + b[1] * 0.61)
    parts = [lattice(rows, mat, False, 30, uv=uv).facing((0, -1, 0))]
    if ends:
        for r, side in zip(rows, (-1, 1)):
            parts.append(fan(r, mat).facing((d[0] * side, 0, d[1] * side)))
    return merge(parts).paint(color)


def post(foot, head, r0, r1, tone, sides=6, mat="wood", crook=0.05, dome=0.35, seed=0, rows=4, low=0.55):
    """A crooked round post with a lighter domed end grain on top."""
    rng = np.random.default_rng(seed)
    foot, head = np.asarray(foot, float), np.asarray(head, float)
    mid = (foot + head) / 2 + rng.uniform(-1, 1, 3) * np.array((1, 1, 0)) * crook * np.linalg.norm(head - foot)
    line = curve([foot, mid, head], rows)
    body = sweep(line, np.linspace(r0, r1, rows), sides, mat, caps=(False, False), turn=rng.uniform(0, 1))
    c, z0, z1 = lin(tone), foot[2], head[2]
    body.paint(lambda p, n: c * (low + (1.12 - low) * step(z0, z1, p[:, 2]) ** 0.7)[:, None] * (1 + 0.16 * fnoise(p * np.array((3, 3, 0.4)), 1.0, 2, seed))[:, None])
    t, u, v = frames(line)
    ring = body.p.reshape(-1, 3)
    ring = ring[np.linalg.norm((ring - line[-1]) @ t[-1][:, None], axis=1) < 1e-4]
    _, first = np.unique(np.round(ring, 4), axis=0, return_index=True)
    ring = ring[first]
    order = np.argsort(np.arctan2((ring - line[-1]) @ v[-1], (ring - line[-1]) @ u[-1]))
    crown = fan(ring[order], "wood", head + t[-1] * r1 * dome, color=np.tile(np.clip(c * 1.35, 0, 1), (sides, 1)))
    return merge(body, crown.facing(t[-1]))


def bark_mapped(part, limbs, repeat=None):
    """UVs for trunks: V along the limb, U around it, metres. `limbs` are (points, radius).

    With `repeat` (size of the texture) one turn is a whole number of repeats, so there is no seam.
    """
    centre = part.p.mean(1)
    best, uv = np.full(part.tris, np.inf), part.uv.copy()
    for points, radius in limbs:
        q = np.asarray(points, float)
        _, side, up = frames(q)
        long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])

        def locate(x):
            d = q[1:] - q[:-1]
            t = np.clip(((x[:, None] - q[None, :-1]) * d[None]).sum(-1) / (d * d).sum(-1)[None], 0, 1)
            off = x[:, None] - (q[None, :-1] + t[..., None] * d[None])
            k = np.argmin((off**2).sum(-1), 1)
            i = np.arange(len(x))
            return off[i, k], k, long[k] + t[i, k] * (long[k + 1] - long[k])

        away = np.linalg.norm(locate(centre)[0], axis=1) - radius
        mine = away < best
        best = np.minimum(best, away)
        off, k, v = locate(part.p[mine].reshape(-1, 3))
        u = np.arctan2((off * up[k]).sum(1), (off * side[k]).sum(1)).reshape(-1, 3)
        size = radius if repeat is None else max(1, round(TAU * radius / repeat)) * repeat / TAU
        u = np.where(u.max(1, keepdims=True) - u > np.pi, u + TAU, u) * size
        uv[mine] = np.stack([u, v.reshape(-1, 3)], -1)
    part.uv = uv
    return part

ROCK_TILE = 9.0  # units per repeat of the rock texture, its layers run along U


def dripstone_mapped(part, limbs):
    """Rock layers as rings around the stone; flat upper sides get a plain projection."""
    bark_mapped(part, limbs, ROCK_TILE)
    p = part.p
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    flat = np.abs(n[:, 2]) > 0.8 * np.linalg.norm(n, axis=1)
    part.uv[flat] = p[flat][..., :2]
    return part


def on_wall(part, angle, radius, z, lean=0.0):
    """Puts a part that faces -Y onto a round wall; `angle` 0 is the front, 90 degrees the +X side."""
    m = Matrix.Translation((0, 0, z)) @ Matrix.Rotation(angle, 4, "Z") @ Matrix.Translation((0, -radius, 0)) @ Matrix.Rotation(lean, 4, "X")
    return part.moved(matrix=m)


class Wall:
    """The outline [(radius, z)] of a round house, from the bottom up."""

    def __init__(self, profile, count=60):
        q = curve(profile, count)
        self.r, self.z = q[:, 0], q[:, 1]

    def radius(self, z):
        return float(np.interp(z, self.z, self.r))

    def put(self, part, angle, z, sink=0.0):
        """Places a part facing -Y flush on the wall, following its slope."""
        slope = (self.radius(z + 0.08) - self.radius(z - 0.08)) / 0.16
        return on_wall(part, math.radians(angle), self.radius(z) - sink, z, math.atan(slope))

    def shell(self, columns, rows, mat, color=None, groove=0.0, turn=0.0):
        """The wall itself. With `groove` every second column is a joint between boards."""
        z = np.interp(np.linspace(0, 1, rows), np.linspace(0, 1, len(self.z)), self.z)
        r = np.interp(z, self.z, self.r)
        a = np.arange(columns) / columns * TAU - np.pi / 2 + turn
        joint = (np.arange(columns) % 2 == 0) * groove
        rr = r[:, None] - joint[None] * np.minimum(1, r[:, None] / r.max() * 1.5)
        p = np.stack(np.broadcast_arrays(rr * np.cos(a), rr * np.sin(a), z[:, None]), -1)
        return lattice(p, mat, True, 180, color)


def board_tones(count, rows, tones, joint, seed, dark=0.55):
    """Colours for Wall.shell(groove=...): one tone per board, dark joints, dirt below."""
    rng = np.random.default_rng(seed)
    pick = np.array([lin(tones[i]) for i in rng.integers(0, len(tones), count)]) * rng.uniform(0.82, 1.15, count)[:, None]
    c = np.empty((rows, count * 2, 3))
    c[:, 1::2] = pick
    c[:, 0::2] = lin(joint)
    c *= np.linspace(dark, 1.08, rows)[:, None, None]
    return np.clip(c, 0, 1)


def shingles(surface, counts, tones, seed, *, mat="wood", lift=0.055, thick=0.04, long=1.5, wide=0.95, tip=(0.30, 0.0), jitter=0.05, closed=True, moss=0.0):
    """Rows of overlapping shingles, from the eaves up.

    `surface(u, v)` gives points for u 0-1 along the eaves and v in rows. `counts` is the number of
    shingles per row. `tip` shapes the lower end: (corner, belly) for round shingles, a single
    number for pointed ones, None for crooked straight ones (4 triangles each).
    """
    rng = np.random.default_rng(seed)
    if hasattr(tip, "__len__"):
        shape = [(-0.5, long), (-0.5, tip[0]), (-0.2, tip[1]), (0.2, tip[1]), (0.5, tip[0]), (0.5, long)]
    elif tip is None:
        shape = [(-0.5, long), (-0.5, 0.0), (0.5, 0.0), (0.5, long)]
    else:
        shape = [(-0.5, long), (-0.5, tip), (0.0, 0.0), (0.5, tip), (0.5, long)]
    shape = np.array(shape)
    u0, v0, width = [], [], []
    for i, count in enumerate(counts):
        k = np.arange(count) + (0.5 if closed and i % 2 else 0.0)
        if not closed:
            k = k + 0.5 if i % 2 == 0 else np.arange(count + 1)
        n = len(k)
        u0.append((k + jitter * rng.uniform(-1, 1, n)) / count)
        v0.append(i + 0.07 * rng.uniform(-1, 1, n))
        width.append(np.full(n, 1 / count) * rng.uniform(wide - 0.05, wide + 0.02, n))
    u0, v0, width = np.concatenate(u0), np.concatenate(v0), np.concatenate(width)
    u = u0[:, None] + shape[None, :, 0] * width[:, None]
    v = v0[:, None] + shape[None, :, 1]
    if tip is None:
        v[:, 1:-1] += rng.uniform(-0.13, 0.13, (len(v), 2))
    if not closed:
        u = np.clip(u, -0.004, 1.004)
    e = 1e-3
    flat = lambda a, b: np.asarray(surface(a.ravel(), b.ravel()), float)  # noqa: E731
    p = flat(u, v)
    n = np.cross(flat(u + e, v) - flat(u - e, v), flat(u, v + e) - flat(u, v - e))
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    inside_out = n[:, 2].mean() < 0  # the surface runs the other way round
    n = -n if inside_out else n
    m, k = len(u0), len(shape)
    wobble = rng.uniform(0.75, 1.35, m)[:, None]
    high = (lift * wobble * (1 - 1.45 * shape[None, :, 1] / long)).ravel()[:, None]
    top, low = p + n * high, p + n * (high - thick)
    verts = np.concatenate([top, low])
    faces, own = [], []
    base = np.arange(m)[:, None] * k
    for i in range(1, k - 1):
        faces.append(np.concatenate([base, base + i, base + i + 1], 1))
        own.append(np.arange(m))
    for i in range(1, k - 2):
        a, b, off = base + i, base + i + 1, m * k
        faces.append(np.concatenate([a, a + off, b + off], 1))
        faces.append(np.concatenate([a, b + off, b], 1))
        own.extend([np.arange(m)] * 2)
    f, own = np.concatenate(faces), np.concatenate(own)
    f = f[:, ::-1] if inside_out else f
    if m:
        good = np.linalg.norm(np.cross(verts[f[:, 1]] - verts[f[:, 0]], verts[f[:, 2]] - verts[f[:, 0]]), axis=1) > 1e-8
        f, own = f[good], own[good]
    part = Part(verts, f, mat).smooth(50)
    tone = np.array([lin(c) for c in tones])[rng.integers(0, len(tones), m)] * rng.uniform(0.80, 1.18, m)[:, None]
    if moss:
        green = rng.random(m) < moss
        tone[green] = blend(tone[green], lin("#6f9a58"), np.full(green.sum(), 0.6))
    y = np.tile(shape[:, 1] / long, m * 2)[f]
    part.c = np.clip(tone[own][:, None] * (1.12 - 0.62 * y)[..., None], 0, 1)
    across, up = np.tile(np.repeat(np.arange(m), k), 2)[f] * 0.37, np.tile(shape[:, 1], m * 2)[f] * 0.45
    side = np.tile(shape[:, 0], m * 2)[f] * 0.5
    part.uv = np.stack([across + side, up], -1)
    return part


def round_roof(profile, counts, tones, seed, wall=None, bend=None, soffit="#6b4a35", **settings):
    """A shingle roof turned around Z: `profile` [(radius, z)] from the eaves to the top."""
    q = curve(profile, 80)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    s = s / s[-1] * len(counts)

    def surface(u, v, sink=0.0):
        r, z = np.interp(v, s, q[:, 0]) - sink, np.interp(v, s, q[:, 1])
        a = u * TAU - np.pi / 2
        p = np.stack([r * np.cos(a), r * np.sin(a), z], -1)
        return p if bend is None else bend(p)

    parts = [shingles(surface, counts, tones, seed, **settings)]
    rows = np.linspace(0, len(counts), max(3, len(counts) - 1))
    a = np.arange(10) / 10
    under = np.stack([surface(a, np.full(10, v), 0.03) for v in rows])
    parts.append(lattice(under, "wood", True).paint("#4a3226"))
    if wall is not None:
        a = np.arange(18) / 18
        edge = surface(a, np.zeros(18), 0.05) - np.array((0, 0, 0.015))
        z = q[0, 1] + 0.10
        t = a * TAU - np.pi / 2
        inner = np.stack([wall.radius(z) * 0.96 * np.cos(t), wall.radius(z) * 0.96 * np.sin(t), np.full(18, z)], -1)
        tones_ = np.where((np.arange(18) % 2)[:, None], lin(soffit), lin(soffit) * 0.6)
        parts.append(lattice(np.stack([edge, inner]), "wood", True, 180, np.stack([tones_, tones_ * 0.8])).facing((0, 0, -1)))
    return merge(parts)


FRAME = ("#b98a52", "#e8c78f", "#f6dfb2", "#cfa768", "#6f4e32")


def round_window(radius, sides=10, lit=1.0, frame=FRAME, deep=0.12, cross=True, plain=False, pane=0.07):
    """A lit porthole with a wooden frame and muntins, facing -Y. `plain` saves triangles.

    The glass lies `pane` in front of y = 0, so that a round wall behind it does not poke through.
    """
    r = radius
    rim = [(1.30 * r, 0.10), (1.30 * r, -deep * 0.75), (1.18 * r, -deep), (1.0 * r, -deep * 0.85), (0.97 * r, -pane)]
    if plain:
        rim, frame, sides = [rim[0], (1.26 * r, -deep * 0.9), rim[4]], (frame[0], frame[2], frame[4]), min(sides, 9)
    parts = [dial(rim, sides, "wood", frame, 50)]
    a = np.arange(sides) / sides * TAU
    ring = np.stack([r * np.cos(a), np.full(sides, -pane), r * np.sin(a)], -1)
    heart = np.array((0, -pane, -0.12 * r))
    glow = np.stack([lin("#ff9d38") * (0.85 - 0.25 * math.sin(t)) for t in a]) * lit
    glass = fan(ring, "window", heart, color=np.clip(glow, 0, 1)).facing((0, -1, 0))
    glass.c[np.linalg.norm(glass.p - heart, axis=-1) < 1e-6] = lin("#fff0ae") * lit
    parts.append(glass)
    if cross:
        parts.append(batten((0, -r), (0, r), 0.16 * r, 0.035, "wood", frame[0], -pane))
        parts.append(batten((-r, 0), (r, 0), 0.16 * r, 0.035, "wood", frame[0], -pane))
    return merge(parts)


def _peephole(kind, size, y):
    """A little lit window in a door: "heart", "moon" or "round"."""
    if kind == "heart":
        ring = [(0, -1.0), (0.62, -0.30), (0.95, 0.25), (0.80, 0.72), (0.40, 0.80), (0, 0.42), (-0.40, 0.80), (-0.80, 0.72), (-0.95, 0.25), (-0.62, -0.30)]
    elif kind == "moon":
        ring = [(math.cos(t) * 0.95, math.sin(t) * 0.95) for t in np.linspace(0.9, TAU - 0.9, 7)] + [(0.12, -0.42), (-0.12, 0.0), (0.12, 0.42)]
    else:
        ring = [(math.cos(t), math.sin(t)) for t in np.arange(8) / 8 * TAU]
    ring = np.array([(x * size, y, z * size) for x, z in ring])
    middle = (-0.45 * size, y, 0) if kind == "moon" else (0, y, 0.05 * size)
    return fan(ring, "window", middle, color=np.tile(lin("#ffc55a"), (len(ring), 1))).facing((0, -1, 0))


def round_door(radius, tones, sides=14, boards=4, frame=FRAME, seed=1, front=0.08, peep="round"):
    """A round door of planks with brass straps, a knob and a lit peephole, facing -Y."""
    r = radius
    rng = np.random.default_rng(seed)
    parts = [dial([(1.26 * r, 0.12), (1.26 * r, -front - 0.05), (1.17 * r, -front - 0.09), (1.02 * r, -front - 0.07), (0.98 * r, -front + 0.02)], sides, "wood", frame, 50)]
    xs = np.linspace(-r, r, boards + 1)
    for i in range(boards):
        a, b = xs[i] + 0.012 * r, xs[i + 1] - 0.012 * r
        m = (a + b) / 2
        h = [math.sqrt(max(r * r - q * q, 0)) for q in (a, m, b)]
        ring = [(a, -h[0]), (m, -h[1]), (b, -h[2]), (b, h[2]), (m, h[1]), (a, h[0])]
        ring = np.array([(x, -front, z) for x, z in ring])
        board = Part(ring, [(0, 1, 2), (0, 2, 3), (0, 3, 5), (3, 4, 5)], "wood").facing((0, -1, 0))
        tone = lin(tones[i % len(tones)]) * rng.uniform(0.85, 1.12)
        board.paint(lambda p, n, tone=tone: tone * (0.85 + 0.25 * (p[:, 2:3] / r * 0.5 + 0.5)))
        board.uv = board.p[..., [0, 2]].copy()
        parts.append(board)
    for z in (-0.46 * r, 0.62 * r):
        w = math.sqrt(r * r - z * z) * 0.93
        parts.append(batten((-w, z), (0.55 * w, z), 0.12 * r, 0.02, "metal", "#c9964a", -front, True))
    parts.append(orb((0.62 * r, -front - 0.045, -0.06 * r), 0.085 * r, "gold", "#ffd36b", 6, 4))
    if peep:
        parts.append(_peephole(peep, 0.20 * r, -front - 0.012).moved((0, 0, 0.20 * r)))
    return merge(parts)

def lamp(scale=1.0, sides=6, frame="metal", tone="#6b5a66", trim="#e0a94a", bars=True, hoop=True, glass=("#ff9a36", "#fff3bd", "#ffc05a")):
    """A hanging lantern with glowing panes. The origin is its ring, the height 1.2 at scale 1."""
    turn = np.pi / sides
    parts = []
    roof = [(0.37, -0.415), (0.385, -0.385), (0.20, -0.255), (0.13, -0.215), (0.075, -0.195), (0.05, -0.13)]
    parts.append(turned_shape(roof, sides, frame, (tone, trim, tone, tone, trim, trim), 35, turn=turn))
    under = turned_shape([(0.24, -0.39), (0.37, -0.415)], sides, frame, (tone, tone), 35, turn=turn).facing((0, 0, -1))
    parts.append(under)
    panes = turned_shape([(0.235, -1.02), (0.315, -0.72), (0.265, -0.40)], sides, "window", (glass[2], glass[1], glass[0]), 30, turn=turn)
    parts.append(panes)
    foot = [(0.10, -1.17), (0.25, -1.10), (0.30, -1.055), (0.30, -1.015), (0.22, -1.0)]
    parts.append(turned_shape(foot, sides, frame, (trim, tone, trim, tone, tone), 35, turn=turn))
    parts.append(orb((0, 0, -1.165), 0.05, "gold" if frame == "metal" else frame, trim, 5, 3))
    if bars:
        for i in range(sides):
            a = (i / sides) * TAU + turn
            line = [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.25, -1.02), (0.335, -0.72), (0.28, -0.40))]
            parts.append(sweep(line, 0.026, 3, frame, caps=(False, False), up=None).paint(tone))
    if hoop:
        a = np.linspace(0, TAU, 7 if scale < 0.8 else 9)
        ring = np.stack([np.cos(a) * 0.065, np.zeros(len(a)), np.sin(a) * 0.065 - 0.075], -1)
        parts.append(sweep(ring, 0.017, 3 if scale < 0.8 else 4, frame, caps=(False, False)).paint(trim))
    return merge(parts).moved(scale=scale)


def rope(points, radius, sides=6, tone="#d9b98c", pitch=0.5, caps=(False, False), mat="cloth"):
    """A twisted rope along points."""
    p = np.asarray(points, float)
    i, j = np.meshgrid(np.arange(len(p)), np.arange(sides), indexing="ij")
    wave = 0.80 + 0.30 * np.cos(TAU * (j / sides * 2 - i * pitch))
    return sweep(p, radius, sides, mat, lin(tone)[None, None] * wave[..., None], caps)


def garment(kind, color, size=1.0, accent=None):
    """A piece of laundry hanging from the origin, seen from both sides (about 0.55 tall)."""
    outline = {
        "shirt": [(-0.15, 0), (-0.34, -0.10), (-0.28, -0.26), (-0.17, -0.19), (-0.19, -0.55), (0.19, -0.55), (0.17, -0.19), (0.28, -0.26), (0.34, -0.10), (0.15, 0), (0, -0.05)],
        "sock": [(-0.07, 0), (-0.075, -0.26), (-0.05, -0.38), (0.17, -0.38), (0.19, -0.30), (0.08, -0.25), (0.07, 0)],
        "trousers": [(-0.17, 0), (-0.20, -0.50), (-0.05, -0.52), (0, -0.22), (0.05, -0.52), (0.20, -0.50), (0.17, 0)],
        "towel": [(-0.20, 0), (-0.21, -0.30), (-0.19, -0.58), (0.19, -0.57), (0.21, -0.28), (0.20, 0)],
        "cape": [(-0.30, 0), (-0.42, -0.42), (-0.26, -0.33), (-0.13, -0.52), (0, -0.36), (0.13, -0.52), (0.26, -0.33), (0.42, -0.42), (0.30, 0)],
    }[kind]
    middle = {"shirt": (0, -0.22), "sock": (0, -0.31), "trousers": (0, -0.12), "towel": (0, -0.28), "cape": (0, -0.2)}[kind]
    ring = np.array([(x, 0.02 * math.sin(x * 9 + z * 5), z) for x, z in outline])
    tone, second = lin(color), lin(accent or color)
    colors = np.array([second if z < -0.3 else tone for _, z in outline])
    front = fan(ring, "cloth", (middle[0], -0.05, middle[1]), color=colors).facing((0, -1, 0))
    back = fan(ring + np.array((0, 0.012, 0)), "cloth", (middle[0], -0.02, middle[1]), color=colors * 0.85).facing((0, 1, 0))
    return merge(front, back).moved(scale=size)


def _balcony(wall, z, reach, spread, posts, tones, seed, rail="#d8b57d"):
    """Radial floor boards, struts, crooked posts and a rail in front of a round house."""
    rng = np.random.default_rng(seed)
    parts, inner, outer = [], wall.radius(z) - 0.12, wall.radius(z) + reach
    spread = math.radians(spread)
    count = 9
    for k in range(count):
        a0, a1 = -spread + 2 * spread * (k + 0.06) / count, -spread + 2 * spread * (k + 0.94) / count
        o = outer + rng.uniform(-0.05, 0.06)
        dz = rng.uniform(-0.012, 0.012)
        corners = [(inner, a0), (o, a0), (o, a1), (inner, a1)]
        top = [(r * math.sin(a), -r * math.cos(a), z + dz) for r, a in corners]
        low = [(x, y, q - 0.075) for x, y, q in top]
        v = np.array(top + low)
        f = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6)]
        for i, j in ((0, 1), (1, 2), (2, 3)):
            f += [(i, i + 4, j + 4), (i, j + 4, j)]
        board = Part(v, f, "wood").outward()
        board.paint(lin(tones[int(rng.integers(len(tones)))]) * rng.uniform(0.82, 1.15))
        board.uv = np.stack([np.arctan2(board.p[..., 0], -board.p[..., 1]) * outer, np.hypot(board.p[..., 0], board.p[..., 1])], -1)
        parts.append(board)
    for s in (-0.62, 0.62):
        a = s * spread
        d = np.array((math.sin(a), -math.cos(a), 0))
        low = z - 0.72
        line = [d * (wall.radius(low) - 0.05) + (0, 0, low), d * (wall.radius(low) * 0.45 + outer * 0.5) + (0, 0, z - 0.42), d * (outer - 0.16) + (0, 0, z - 0.06)]
        parts.append(sweep(curve(line, 4), [0.05, 0.055, 0.05, 0.05], 4, "wood", caps=(False, False)).paint(tones[0]))
    heads = []
    for k in range(posts):
        a = -spread * 0.95 + 1.9 * spread * k / (posts - 1)
        foot = np.array((math.sin(a) * (outer - 0.09), -math.cos(a) * (outer - 0.09), z - 0.02))
        head = foot * np.array((1.03, 1.03, 1)) + np.array((rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03), 0.43 + rng.uniform(-0.02, 0.02)))
        heads.append(head)
        parts.append(sweep([foot, head], [0.042, 0.034], 4, "wood", caps=(False, False), turn=0.5).paint(tones[k % len(tones)]))
    line = curve(np.array(heads), 9)
    parts.append(sweep(line, 0.05, 5, "wood", caps=(True, True), squash=0.8).paint(rail))
    return merge(parts), np.array(heads)


def _hanger(length, knot=True, tone="#d9b98c"):
    """The rope from the origin down to -length, with a knot."""
    line = [(0, 0, 0.02), (0.015, 0, -length * 0.35), (-0.01, 0.01, -length * 0.7), (0, 0, -length)]
    parts = [rope(curve(line, 6), 0.062, 6, tone)]
    if knot:
        parts.append(orb((0, 0, -0.10), 0.115, "cloth", tone, 7, 4, 1.15))
        parts.append(orb((0, 0, -length + 0.05), 0.12, "cloth", tone, 7, 4, 0.9))
    return merge(parts)


@asset(2500)
def bathouse_a():
    """The acorn: a barrel of honey-coloured boards under a scaly cap."""
    wall = Wall([(0.05, -5.60), (0.30, -5.42), (0.68, -5.10), (1.08, -4.60), (1.32, -4.02), (1.39, -3.5), (1.34, -3.0), (1.20, -2.55)])
    honey = ("#d99a55", "#c98545", "#e8b06c", "#b9743c")
    parts = [wall.shell(28, 8, "wood", board_tones(14, 8, honey, "#6d3f22", 4), 0.045)]
    parts.append(round_roof([(1.80, -2.98), (1.76, -2.58), (1.56, -2.05), (1.20, -1.58), (0.74, -1.24), (0.24, -1.06)], [17, 16, 14, 11, 7], ("#c08a50", "#a87544", "#d6a562", "#a5834a"), 7, wall, lift=0.075, thick=0.055, moss=0.16))
    parts.append(sweep(curve([(0.0, 0, -1.2), (0.07, 0.02, -0.98), (0.0, 0.0, -0.72)], 4), [0.24, 0.13, 0.11, 0.14], 7, "bark", caps=(False, True)).paint(lambda p, n: ramp(p[:, 2], (-1.2, "#5c4028"), (-0.7, "#a57b4e"))))
    parts.append(_hanger(0.76))
    parts.append(wall.put(round_door(0.52, ("#2f9c97", "#278883", "#3bb0a6"), seed=3), 0, -3.72, 0.04))
    parts.append(wall.put(round_window(0.31), 68, -3.45, 0.03))
    parts.append(wall.put(round_window(0.27, lit=0.8), -72, -3.62, 0.03))
    parts.append(wall.put(round_window(0.29, lit=0.9), 178, -3.5, 0.03))
    deck, heads = _balcony(wall, -4.33, 0.72, 52, 7, ("#b98350", "#a87043", "#c99560"), 5)
    parts.append(deck)
    hook = curve([heads[-1] + (0, 0, -0.35), heads[-1] + (0.02, -0.02, 0.35), heads[-1] + (0.10, -0.16, 0.62), heads[-1] + (0.16, -0.32, 0.52)], 6)
    parts.append(sweep(hook, [0.045, 0.04, 0.035, 0.03, 0.028, 0.026], 4, "metal", caps=(False, True)).paint("#5a4a58"))
    parts.append(lamp(0.52, bars=False).moved(hook[-1] + (0, 0, 0.02)))
    pipe = curve([(0.62, 0.92, -1.75), (0.66, 1.0, -1.35), (0.78, 1.08, -1.05), (0.74, 1.06, -0.78)], 5)
    parts.append(sweep(pipe, [0.15, 0.13, 0.13, 0.12, 0.13], 7, "metal", caps=(False, False)).paint(lambda p, n: ramp(p[:, 2], (-1.7, "#4c4152"), (-0.8, "#8d7c86"))))
    parts.append(turned_shape([(0.02, -0.55), (0.21, -0.70), (0.20, -0.74), (0.02, -0.71)][::-1], 7, "metal", ("#5a4c5c", "#5a4c5c", "#a8959c", "#c9b6b2"), 40, (0.74, 1.06)))
    parts.append(turned_shape([(0.0, -5.78), (0.10, -5.70), (0.13, -5.60), (0.09, -5.50)], 7, "gold", ("#c98a35", "#ffd36b", "#e0a94a", "#a87436"), 60))
    return occlude(merge(parts), 0.8, 1.0, 24).object("bathouse_a")

def _ribs(wall, angles, z0, z1, width, tone, rows=5):
    """Timbers that follow the wall from z0 up to z1."""
    parts = []
    for k, deg in enumerate(angles):
        a = math.radians(deg) - np.pi / 2
        z = np.linspace(z0, z1, rows)
        r = np.array([wall.radius(q) for q in z])
        out, side = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
        line = out * r[:, None] + np.array((0, 0, 1)) * z[:, None]
        w = width * np.minimum(1, r / r.max() * 1.25)[:, None] / 2
        rows_ = np.stack([line - side * w, line - side * w + out * 0.055, line + side * w + out * 0.055, line + side * w], 1)
        parts.append(lattice(rows_, "wood", False, 40).paint(lin(tone) * (0.9 + 0.2 * (k % 2))))
    return merge(parts).outward((0, 0, (z0 + z1) / 2))


def _plaster(wall, columns, rows, low, high, seed):
    """Soft plaster paint: darker and damp below, patches of a second tone."""
    part = wall.shell(columns, rows, "plaster")
    z0, z1 = wall.z[0], wall.z[-1]

    def color(p, n):
        t = (p[:, 2] - z0) / (z1 - z0)
        c = blend(lin(low), lin(high), step(0.0, 0.55, t))
        return c * (1 + 0.22 * fnoise(p, 1.6, 3, seed))[:, None]

    return part.paint(color)


def _pots(points, seed, colors=("#ff6d9e", "#ffd166", "#c08bff")):
    """Tiny flower pots with a tuft of flowers."""
    parts, rng = [], np.random.default_rng(seed)
    for i, q in enumerate(points):
        x, y, z = q
        parts.append(turned_shape([(0.055, 0), (0.09, 0.13)], 6, "stone", ("#a8583c", "#d9744f"), 40).moved((x, y, z)))
        parts.append(orb((x, y, z + 0.17), 0.105, "skin", "#6f9f57", 6, 4, 0.8))
        for _ in range(3):
            d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.5, 1))).normalized() * 0.105
            parts.append(orb((x + d.x, y + d.y, z + 0.18 + d.z * 0.8), 0.036, "petal", colors[int(rng.integers(len(colors)))], 4, 3))
    return merge(parts)


@asset(2500)
def bathouse_b():
    """The pear: rosy plaster with timbers under a crooked witch's hat, washing on the line."""
    wall = Wall([(0.05, -5.55), (0.42, -5.44), (0.98, -5.12), (1.36, -4.62), (1.42, -4.08), (1.20, -3.50), (0.96, -3.0), (0.86, -2.55)])
    parts = [_plaster(wall, 18, 9, "#b06f7c", "#f0b9ab", 3)]
    parts.append(_ribs(wall, (-128, -86, -44, 44, 86, 128, 180), -5.35, -2.75, 0.15, "#7b4f35"))

    def crooked(p):
        t = np.clip((p[:, 2] + 2.75) / 2.0, 0, 1)
        return p + np.stack([0.24 * np.sin(t * np.pi) ** 1.5, -0.10 * np.sin(t * np.pi), np.zeros(len(p))], -1)

    hat = [(1.52, -2.86), (1.30, -2.60), (0.98, -2.24), (0.68, -1.80), (0.42, -1.32), (0.20, -0.92), (0.09, -0.74)]
    parts.append(round_roof(hat, [15, 14, 12, 10, 8, 7, 5], ("#5b6fb5", "#4a5a9f", "#7384c4", "#6a5aa8", "#4f7fb0"), 11, wall, crooked, "#7b5a48", lift=0.065, thick=0.045, tip=0.34, moss=0.0))
    parts.append(orb((0, 0, -0.72), 0.13, "gold", "#ffd36b", 8, 5))
    parts.append(_hanger(0.70, False))
    parts.append(orb((0, 0, -0.10), 0.115, "cloth", "#d9b98c", 7, 4, 1.15))
    parts.append(wall.put(round_door(0.50, ("#d8563f", "#c84a3a", "#e36a4c"), seed=8, peep="heart"), 0, -3.98, 0.06))
    parts.append(wall.put(round_window(0.27), 65, -3.78, 0.05))
    parts.append(wall.put(round_window(0.27, lit=0.85), -65, -3.78, 0.05))
    parts.append(wall.put(round_window(0.25, lit=0.7), 155, -3.9, 0.05))
    deck, heads = _balcony(wall, -4.58, 0.68, 56, 7, ("#c99560", "#b98350", "#d8a870"), 9, "#f0d8a8")
    parts.append(deck)
    parts.append(lamp(0.48, bars=False).moved(heads[0] + (-0.13, -0.16, 0.12)))
    parts.append(sweep([heads[0] + (0, 0, -0.1), heads[0] + (0, 0, 0.18), heads[0] + (-0.13, -0.16, 0.12)], 0.03, 4, "metal", caps=(False, True)).paint("#5a4a58"))
    ends = [heads[0] * np.array((1.10, 1.10, 1)) - (0, 0, 0.50), heads[-1] * np.array((1.10, 1.10, 1)) - (0, 0, 0.50)]
    for q, h in zip(ends, (heads[0], heads[-1])):
        parts.append(sweep([q * np.array((0.8, 0.8, 1)), q * np.array((1.04, 1.04, 1)) + (0, 0, 0.05)], 0.032, 4, "wood", caps=(False, True)).paint("#9a6a42"))
    t = np.linspace(0, 1, 9)
    turn0, turn1 = (math.atan2(q[0], -q[1]) for q in ends)
    reach = math.hypot(*ends[0][:2]) * 1.02
    angle = turn0 + (turn1 - turn0) * t
    line = np.stack([np.sin(angle) * reach, -np.cos(angle) * reach, ends[0][2] - 0.16 * np.sin(np.pi * t)], -1)
    parts.append(sweep(line, 0.014, 3, "cloth", caps=(False, False)).paint("#f0e2c4"))
    wash = [(0.10, "sock", "#ffd166", "#ff8a5c", 0.85), (0.18, "sock", "#ffd166", "#ff8a5c", 0.85), (0.33, "shirt", "#fff4e2", "#8fd0e8", 0.95), (0.52, "cape", "#7b5ad0", "#a98bf0", 0.90), (0.71, "towel", "#ff9fc4", "#ffe3ee", 0.85), (0.86, "trousers", "#5fb7b0", "#3f8f96", 0.90)]
    for at, kind, tone, accent, size in wash:
        q = np.array([np.interp(at, t, line[:, k]) for k in range(3)])
        a = turn0 + (turn1 - turn0) * at
        parts.append(garment(kind, tone, size, accent).moved(q + (0, 0, 0.01), (0, 0.06 * math.sin(at * 30), a)))
    parts.append(turned_shape([(0.0, -5.74), (0.09, -5.67), (0.12, -5.57), (0.07, -5.47)], 7, "gold", ("#c98a35", "#ffd36b", "#e0a94a", "#a87436"), 60))
    return occlude(merge(parts), 0.8, 1.0, 24).object("bathouse_b")


@asset(2500)
def bathouse_c():
    """Two storeys like a gourd, with a skirt roof, a bell roof and a little lookout above the door."""
    wall = Wall([(0.05, -5.85), (0.46, -5.72), (1.04, -5.38), (1.40, -4.86), (1.42, -4.36), (1.12, -3.84), (0.88, -3.48), (0.98, -3.06), (1.00, -2.72), (0.88, -2.38)])
    parts = [_plaster(wall, 16, 9, "#5f8f98", "#c2e0dc", 6)]
    parts.append(_ribs(wall, (-140, -95, -50, 50, 95, 140), -5.62, -4.15, 0.15, "#6a4a3c", 4))
    parts.append(_ribs(wall, (-120, -60, 60, 120, 180), -3.35, -2.5, 0.12, "#6a4a3c", 3))
    red = ("#c2573d", "#b0483a", "#d9744f", "#a84a48", "#cc6a45")
    parts.append(round_roof([(1.74, -4.10), (1.42, -3.86), (1.12, -3.62), (0.90, -3.36)], [14, 12, 10], red, 5, wall, None, "#7b5a48", lift=0.065, thick=0.045, tip=0.34))
    parts.append(round_roof([(1.40, -2.66), (1.24, -2.34), (0.94, -1.98), (0.60, -1.62), (0.36, -1.22), (0.20, -0.86), (0.10, -0.70)], [12, 11, 9, 7, 5], red, 15, wall, None, "#7b5a48", lift=0.065, thick=0.045, tip=0.34))
    parts.append(orb((0, 0, -0.70), 0.13, "gold", "#ffd36b", 8, 5))
    parts.append(_hanger(0.68, False))
    parts.append(orb((0, 0, -0.10), 0.115, "cloth", "#d9b98c", 7, 4, 1.15))
    parts.append(wall.put(round_door(0.47, ("#f0b13f", "#e39c33", "#f7c25a"), seed=4, peep="moon"), -14, -4.66, 0.06))
    parts.append(wall.put(round_window(0.26, plain=True), 40, -4.62, 0.05))
    parts.append(wall.put(round_window(0.31), 0, -2.98, 0.05))
    parts.append(wall.put(round_window(0.25, lit=0.8, plain=True), -78, -4.62, 0.05))
    parts.append(wall.put(round_window(0.25, lit=0.85, plain=True), 150, -4.6, 0.05))
    deck, heads = _balcony(wall, -5.20, 0.72, 52, 6, ("#b98350", "#a87043", "#c99560"), 15)
    parts.append(deck)
    parts.append(_pots([(0.80, -1.80, -5.20)], 3))
    hook = curve([heads[0] + (0, 0, -0.35), heads[0] + (-0.02, -0.02, 0.38), heads[0] + (-0.10, -0.16, 0.62), heads[0] + (-0.16, -0.32, 0.52)], 5)
    parts.append(sweep(hook, [0.045, 0.04, 0.035, 0.03, 0.026], 4, "metal", caps=(False, True)).paint("#5a4a58"))
    parts.append(lamp(0.50, bars=False).moved(hook[-1] + (0, 0, 0.02)))
    sill = np.array([(math.sin(math.radians(d)) * 1.16, -math.cos(math.radians(d)) * 1.16) for d in np.linspace(-32, 32, 5)])
    box_ = np.stack([np.stack([sill[:, 0] * k, sill[:, 1] * k, np.full(5, z)], -1) for k, z in ((0.86, -3.52), (1.0, -3.52), (1.06, -3.36), (0.92, -3.36))])
    parts.append(lattice(box_, "wood", False, 40).outward((0, -0.6, -3.44)).paint("#8a5a3c"))
    rng = np.random.default_rng(2)
    for d in np.linspace(-28, 28, 6):
        a = math.radians(d)
        parts.append(orb((math.sin(a) * 1.15, -math.cos(a) * 1.15, -3.33), 0.085, "skin", "#6f9f57", 5, 3))
        tone = ("#ff6d9e", "#ffd166", "#ffffff")[int(rng.integers(3))]
        parts.append(orb((math.sin(a) * 1.20, -math.cos(a) * 1.20, -3.27), 0.045, "petal", tone, 4, 3))
    parts.append(turned_shape([(0.0, -6.02), (0.09, -5.95), (0.12, -5.85), (0.07, -5.75)], 7, "gold", ("#c98a35", "#ffd36b", "#e0a94a", "#a87436"), 60))
    return occlude(merge(parts), 0.8, 1.0, 24).object("bathouse_c")


# ================================================================= lanterns, bridge, cart


@asset(500)
def lantern_a():
    """Brass lantern with eight glowing panes and a two-storey hat."""
    n, turn = 8, np.pi / 8
    brass, dark, bright = "#d9a441", "#8f6428", "#ffdf8a"
    parts = []
    hat = [(0.33, -0.455), (0.36, -0.42), (0.23, -0.315), (0.165, -0.285), (0.165, -0.245), (0.20, -0.225), (0.10, -0.155), (0.045, -0.12), (0.0, -0.115)]
    parts.append(turned_shape(hat, n, "gold", (dark, bright, brass, dark, brass, bright, brass, bright, bright), 32, turn=turn))
    parts.append(turned_shape([(0.20, -0.43), (0.33, -0.455)], n, "gold", (dark, dark), 30, turn=turn).facing((0, 0, -1)))
    parts.append(turned_shape([(0.215, -1.02), (0.285, -0.75), (0.235, -0.43)], n, "window", ("#ff9a36", "#fff3bd", "#ffb24a"), 25, turn=turn))
    foot = [(0.05, -1.19), (0.13, -1.13), (0.17, -1.115), (0.26, -1.08), (0.275, -1.03), (0.20, -1.015)]
    parts.append(turned_shape(foot, n, "gold", (bright, brass, dark, bright, brass, dark), 32, turn=turn))
    parts.append(orb((0, 0, -1.175), 0.055, "gold", bright, 6, 4))
    for i in range(n):
        a = i / n * TAU + turn
        line = [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.225, -1.03), (0.300, -0.75), (0.245, -0.42))]
        parts.append(sweep(line, 0.021, 3, "gold", caps=(False, False)).paint(lambda p, q: ramp(p[:, 2], (-1.03, brass), (-0.75, bright), (-0.4, brass))))
    a = np.linspace(0, TAU, 11)
    hoop = np.stack([np.cos(a) * 0.07, np.zeros(11), np.sin(a) * 0.07 - 0.07], -1)
    parts.append(sweep(hoop, 0.017, 4, "gold", caps=(False, False)).paint(bright))
    return occlude(merge(parts), 0.6, 0.35, 28).object("lantern_a")


@asset(500)
def lantern_b():
    """Paper lampion with pleats and a tassel."""
    rows, columns = 11, 12
    t = np.linspace(0.07, 0.93, rows)
    r = 0.375 * np.sin(t * np.pi) ** 0.62 * np.where(np.arange(rows) % 2, 1.0, 0.90)
    z = -0.20 - 0.72 * t
    a = np.arange(columns) / columns * TAU
    p = np.stack(np.broadcast_arrays(r[:, None] * np.cos(a), r[:, None] * np.sin(a), z[:, None]), -1)
    glow = ramp(t, (0, "#c43a4e"), (0.25, "#ff7a4a"), (0.6, "#ffc766"), (0.85, "#ff8a4e"), (1, "#c43a4e")) * np.where(np.arange(rows) % 2, 1.0, 0.74)[:, None]
    paper = lattice(p, "cap", True, 180, np.repeat(glow[:, None], columns, 1)).outward()
    parts = [paper]
    for z0, side in ((-0.20, 1), (-0.92, -1)):
        ring = [(0.17, -0.06 * side), (0.19, -0.02 * side), (0.17, 0.025 * side), (0.03, 0.045 * side)]
        ring = [(q, z0 + h) for q, h in ring]
        parts.append(turned_shape(ring, 8, "gold", ("#8f6428", "#ffdf8a", "#d9a441", "#d9a441"), 40).outward())
    parts.append(turned_shape([(0.0, -1.18), (0.060, -1.20), (0.042, -1.035), (0.028, -1.01), (0.042, -0.985), (0.0, -0.95)], 6, "cloth", ("#a83a5a", "#ff8fae", "#e0567a", "#ffd36b", "#ff7fa0", "#ff7fa0"), 50).outward())
    parts.append(sweep([(0, 0, 0.0), (0.012, 0, -0.08), (0, 0, -0.17)], 0.014, 4, "cloth", caps=(False, False)).paint("#e0567a"))
    a = np.linspace(0, TAU, 9)
    parts.append(sweep(np.stack([np.cos(a) * 0.045, np.zeros(9), np.sin(a) * 0.045 - 0.045], -1), 0.013, 3, "gold", caps=(False, False)).paint("#ffdf8a"))
    return occlude(merge(parts), 0.5, 0.25, 24).object("lantern_b")


def plank(length, width, thick, mat, tone, rng, edge=0.022, sag=0.0, worn=0.35):
    """A board along Y with chamfered upper edges and slightly crooked ends; its top is z = 0."""
    w, y = width / 2, length / 2
    section = [(-w, -thick), (-w, -edge), (-w + edge, 0), (w - edge, 0), (w, -edge), (w, -thick)]
    skew = rng.uniform(-0.05, 0.05, 2)
    rows = np.stack([[(x, s * y + k * x, z - sag * (abs(s) - 0.5)) for x, z in section] for s, k in ((-1, skew[0]), (1, skew[1]))])
    tone = lin(tone)
    colors = np.array([tone * 0.62, tone * 0.9, tone * 1.18, tone * 1.05, tone * 0.95, tone * 0.62])
    parts = [lattice(rows, mat, True, 35, np.broadcast_to(np.clip(colors, 0, 1), (2, 6, 3)))]
    for r, d in zip(rows, (-1, 1)):
        parts.append(fan(r, mat, color=np.clip(np.tile(tone * (1.0 + worn), (6, 1)), 0, 1)).facing((0, d, 0)))
    out = merge(parts)
    out.uv[..., 0] += rng.uniform(0, 3)
    out.uv[..., 1] += rng.uniform(0, 3)
    return out


@asset(1800, zoom=1.3)
def ropebridge():
    """Sagging rope bridge along X between two pairs of crooked posts."""
    rng = np.random.default_rng(17)
    half, dip = 9.0, 1.55
    deck = lambda x: -dip * (1 - (x / half) ** 2)  # noqa: E731
    tones = ("#a87648", "#8f6240", "#bd8a58", "#7d5a42", "#b07c50", "#94704e")
    parts, x, k = [], -half + 0.32, 0
    while x < half - 0.1:
        width = rng.uniform(0.44, 0.60)
        if k not in (9, 19):
            long = 2.12 + rng.uniform(-0.18, 0.22)
            slope = math.atan(2 * dip * x / half**2)
            board = plank(long, width, 0.085, "wood", tones[int(rng.integers(len(tones)))], rng)
            twist = (rng.uniform(-0.045, 0.045), -slope + rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05))
            if k == 14:
                twist = (0.12, -slope - 0.18, 0.16)
            parts.append(board.moved((x, rng.uniform(-0.05, 0.05), deck(x) + 0.05 + rng.uniform(-0.015, 0.02)), twist))
        x += width + rng.uniform(0.09, 0.17)
        k += 1
    xs = np.linspace(-half, half, 17)
    for side in (-1, 1):
        low = np.stack([xs, np.full(17, side * 0.80), deck(xs) - 0.075], -1)
        parts.append(rope(low, 0.055, 4, "#c9a878", 0.5))
        xr = np.linspace(-half, half, 17)
        lift = 1.28 - 0.30 * np.sin(np.linspace(0, np.pi, 17)) + 0.03 * np.sin(xr * 2.6)
        rail = np.stack([xr, side * (1.13 + 0.03 * np.sin(xr * 1.7)), deck(xr) + lift], -1)
        rail[0, 2], rail[-1, 2] = 1.22, 1.22
        parts.append(rope(rail, 0.062, 5, "#e0c090", 0.5))
        for q in np.linspace(-half + 1.1, half - 1.1, 9):
            q += rng.uniform(-0.2, 0.2)
            top = np.array([q] + [np.interp(q, xr, rail[:, j]) for j in (1, 2)])
            foot = np.array((q + rng.uniform(-0.12, 0.12), side * 0.84, deck(q) - 0.10))
            parts.append(sweep([foot, top], 0.028, 3, "cloth", caps=(False, False)).paint("#cfae7e"))
            parts.append(orb(top, 0.092, "cloth", "#e8cb9c", 5, 3))
        for end in (-1, 1):
            foot = np.array((end * (half + 0.05), side * 1.16, -0.55))
            head = foot + np.array((end * 0.16, side * 0.06, 2.10 + rng.uniform(-0.08, 0.1)))
            line = curve([foot, (foot + head) / 2 + np.array((end * -0.04, 0, 0)), head], 4)
            post = sweep(line, [0.21, 0.185, 0.17, 0.155], 6, "bark", caps=(False, False), turn=rng.uniform(0, 1))
            parts.append(post.paint(lambda p, n: ramp(p[:, 2], (-0.5, "#5a4236"), (0.4, "#8a6444"), (1.5, "#a87c54"))))
            t, u, v = frames(line)
            a = np.arange(6) / 6 * TAU
            crown = head + (u[-1] * np.cos(a)[:, None] + v[-1] * np.sin(a)[:, None]) * 0.155
            parts.append(fan(crown, "wood", head + np.array((0, 0, 0.05)), color=np.tile(lin("#d8b07c"), (6, 1))).facing((0, 0, 1)))
            for h in (1.12, 1.24):
                c = foot + (head - foot) * ((h + 0.55) / (head[2] + 0.55))
                a = np.linspace(0, TAU, 6)
                coil = np.stack([c[0] + np.cos(a) * 0.21, c[1] + np.sin(a) * 0.21, np.full(6, h) + 0.03 * np.sin(a)], -1)
                parts.append(sweep(coil, 0.055, 3, "cloth", caps=(False, False)).paint("#dcbc8c"))
    return occlude(merge(parts), 0.75, 0.9, 24).object("ropebridge")


@asset(900)
def minecart():
    """Old ore cart along X, heaped with crystals, a lantern on its corner."""
    rng = np.random.default_rng(6)
    iron, rust = "#6a5f72", "#9c6248"
    parts = []
    z0, z1 = 0.72, 1.62
    lo, hi = np.array((1.02, 0.55)), np.array((1.38, 0.80))
    tones = ("#8f6240", "#a87648", "#7d5a42", "#9a6c48")
    for side in range(4):
        along_x = side % 2 == 0
        for k in range(3):
            t0, t1 = k / 3 + 0.02, (k + 1) / 3 - 0.02
            w0, w1 = lo + (hi - lo) * t0, lo + (hi - lo) * t1
            a0, a1 = (w0[0], w1[0]) if along_x else (w0[1], w1[1])
            d0, d1 = (w0[1], w1[1]) if along_x else (w0[0], w1[0])
            a0, a1 = a0 + 0.05, a1 + 0.05
            h0, h1 = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
            j = rng.uniform(-0.012, 0.012)
            ring = np.array([[(-a0, -d0 + 0.05, h0), (a0, -d0 + 0.05, h0)], [(-a0, -d0 - j, h0), (a0, -d0 - j, h0)], [(-a1, -d1 - j, h1), (a1, -d1 - j, h1)], [(-a1, -d1 + 0.06, h1), (a1, -d1 + 0.06, h1)]])
            board = lattice(ring, "wood", False, 30).outward((0, 0, (h0 + h1) / 2))
            board.uv = board.uv[..., ::-1].copy()
            tone = lin(tones[int(rng.integers(4))]) * rng.uniform(0.85, 1.15)
            parts.append(board.paint(tone).moved(rotation=(0, 0, side * np.pi / 2)))
    corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    liner = np.array([[(x * (w[0] - 0.02), y * (w[1] - 0.02), z) for x, y in corners] for w, z in ((lo, z0), (hi, z1))])
    parts.append(lattice(liner, "wood", True, 30).outward().paint("#4a3428"))
    rim = np.array([(x * (hi[0] + 0.03), y * (hi[1] + 0.03), z1) for x, y in corners])
    for i in range(4):
        a, b = rim[i], rim[(i + 1) % 4]
        parts.append(box((np.linalg.norm(b - a) + 0.10, 0.11, 0.09), "metal", 0.0, (a + b) / 2, (0, 0, math.atan2(*(b - a)[[1, 0]]))).paint(iron))
        x, y = corners[i]
        foot, head = np.array((x * (lo[0] + 0.01), y * (lo[1] + 0.01), z0 - 0.02)), np.array((x * (hi[0] + 0.02), y * (hi[1] + 0.02), z1))
        parts.append(sweep([foot, head], 0.075, 4, "metal", caps=(False, False), turn=math.atan2(y, x)).paint(rust))
    parts.append(box((2.16, 1.18, 0.10), "metal", 0.0, (0, 0, z0 - 0.03)).paint("#4c4352"))
    for y in (-0.40, 0.40):
        parts.append(box((2.86, 0.16, 0.17), "wood", 0.0, (0, y, 0.58)).paint(lambda p, n: ramp(np.abs(p[:, 0]), (0, "#5f4030"), (1.43, "#a87c54"))))
    for x in (-0.68, 0.68):
        parts.append(sweep([(x, -0.72, 0.42), (x, 0.72, 0.42)], 0.05, 5, "metal", caps=(False, False)).paint(iron))
        for y in (-1, 1):
            spin = rng.uniform(0, 1)
            wheel = dial([(0.42, 0.09), (0.43, -0.02), (0.31, -0.05), (0.27, 0.0), (0.0, -0.08)], 10, "metal", ("#7d7288", "#d0c6d8", rust, "#5a4d62", "#e0a878"), 35, spin)
            hub = np.linalg.norm(wheel.p[..., [0, 2]], axis=-1)
            spoke = np.sin(np.arctan2(wheel.p[..., 2], wheel.p[..., 0]) * 5 - spin * 5 + np.pi / 2) > 0
            wheel.c[(np.abs(hub - 0.27) < 0.02) & spoke] = lin("#c48a62")
            back = np.array([(math.cos(q) * 0.42, 0.09, math.sin(q) * 0.42) for q in np.arange(10) / 10 * TAU])
            wheel = merge(wheel, fan(back, "metal").facing((0, 1, 0)).paint("#4c4352"))
            parts.append(wheel.moved((x, y * 0.66, 0.42), (0, 0, 0 if y < 0 else np.pi)))
    heap = np.array([[(x * hi[0] * 0.98 * s, y * hi[1] * 0.98 * s, z1 - 0.06 + h) for x, y in ((1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1))] for s, h in ((1.0, 0.0), (0.55, 0.16), (0.0, 0.24))])
    parts.append(lattice(heap, "rock", True, 180).facing((0, 0, 1)).paint(lambda p, n: ramp(0.5 + fnoise(p, 2.5, 2, 3), (0, "#5a4c80"), (1, "#8f7fb4"))))
    gems = [(0.02, 0.12, 0.10, 0.05, 1.22, 0.23), (-0.52, -0.08, -0.42, -0.12, 1.02, 0.20), (0.56, -0.05, 0.48, -0.12, 0.98, 0.19), (-0.10, -0.40, -0.10, -0.55, 0.78, 0.16), (0.32, 0.38, 0.28, 0.45, 0.80, 0.16)]
    for x, y, lx, ly, long, r in gems:
        parts.append(crystal((x, y, z1 + 0.02), (lx, ly, 1), long, r, rng, 0, root=0.05, floor=z1 - 0.6))
    hook = curve([(-1.44, -0.62, z1 - 0.35), (-1.50, -0.66, z1 + 0.40), (-1.64, -0.74, z1 + 0.56), (-1.76, -0.80, z1 + 0.44)], 5)
    parts.append(sweep(hook, 0.03, 3, "metal", caps=(False, False)).paint(iron))
    parts.append(lamp(0.56, 5, bars=False, hoop=False).moved(hook[-1] + (0, 0, 0.06)))
    return occlude(merge(parts), 0.8, 0.8, 26, ground=0.0).object("minecart")

if __name__ == "__main__":
    run("cave", ASSETS, 6, dict(zoom=1.2))

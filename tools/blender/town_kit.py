"""Building kit for town.glb: a mesh builder and parametric walls, windows, roofs, gables, chimneys.

Every part is built facing -Y with x to the right and z up, in "straight" design space. `Mesh.at`
places it. `Mesh.build` bends the finished building with a storybook warp, so that windows, beams
and tiles stay attached to walls that lean, bulge and twist.
"""

import math
import random
from contextlib import contextmanager

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise
from mathutils.geometry import delaunay_2d_cdt

from lib import COLOR, apply, bake_ao, fbm, link, material, mix, shade_smooth, smoothstep, srgb
from town_check import PARTS

PI = math.pi

# The wood texture has its grain along V, so beams carry V along their length.


# ----------------------------------------------------------------------------------- colours


def tint(c, k):
    return (c[0] * k, c[1] * k, c[2] * k)


def vary(c, rng, amount=0.12, hue=0.4):
    """The same colour, a little lighter or darker, warmer or colder."""
    k = 1 + rng.uniform(-amount, amount)
    h = rng.uniform(-amount, amount) * hue
    return (c[0] * k * (1 + h), c[1] * k, c[2] * k * (1 - h))


def plaster_paint(base, seed=0, dirt="#6f6b58", damp=2.6, strength=0.6):
    """Old lime wash: soft pale and deep patches, damp and mossy at the ground."""
    base = srgb(base) if isinstance(base, str) else base
    pale = mix(base, (1.0, 0.93, 0.8), 0.3)
    deep = mix(tuple(c**1.18 for c in base), srgb("#a8604a"), 0.16)
    dirt = srgb(dirt)

    def f(p):
        a = fbm(p, 3, 0.19, seed)
        c = mix(base, pale, a * 1.6) if a > 0 else mix(base, deep, -a * 1.8)
        k = smoothstep(max(damp + 1.3 * fbm(p, 2, 0.45, seed + 5), 0.0), -0.01, p.z) if damp else 0.0
        return mix(c, dirt, k * strength)

    return f


def tile_paint(base, seed=0, low=8.0, high=18.0, moss=0.5):
    """Clay tiles: soft patches of paler and burnt tiles, moss near the eaves, a pale ridge."""
    base = srgb(base) if isinstance(base, str) else base
    base = mix(base, srgb("#f0c0a4"), 0.3)
    pale = mix(base, srgb("#f8cda6"), 0.5)
    burnt = mix(tint(base, 0.62), srgb("#7a5470"), 0.4)
    green = srgb("#93a06a")

    def f(p):
        a = fbm(p, 3, 0.26, seed)
        c = mix(base, pale, a * 1.7) if a > 0 else mix(base, burnt, -a * 1.9)
        k = (p.z - low) / max(high - low, 0.1)
        g = smoothstep(0.05, 0.5, fbm(p, 2, 0.42, seed + 9)) * smoothstep(0.75, 0.0, k)
        c = mix(c, green, g * moss)
        return tint(c, 0.9 + 0.22 * max(0.0, min(1.0, k)))

    return f


def stone_paint(base="#a79f97", seed=0, damp=3.0, moss=0.5, top="#c9c2bb"):
    """Weathered stone: cool and warm patches, moss below, rain-washed above."""
    base, top = srgb(base), srgb(top)
    warm = mix(base, srgb("#b89878"), 0.5)
    cool = mix(tint(base, 0.72), srgb("#6c6a8c"), 0.35)
    green = srgb("#66704a")

    def f(p):
        a = fbm(p, 3, 0.21, seed)
        c = mix(base, warm, a * 1.6) if a > 0 else mix(base, cool, -a * 1.7)
        k = smoothstep(max(damp + 2.0 * fbm(p, 2, 0.4, seed + 3), 0.0), -0.01, p.z) if damp else 0.0
        c = mix(c, green, k * moss)
        return mix(c, top, 0.35 * max(0.0, fbm(p, 2, 0.5, seed + 7)))

    return f


def wood_paint(base="#7a5236", seed=0, k=0.3):
    base = srgb(base) if isinstance(base, str) else base
    grey = mix(base, srgb("#8d8378"), 0.45)

    def f(p):
        a = fbm(p, 2, 0.6, seed)
        return tint(mix(base, grey, 0.5 + a), 1 + k * a)

    return f


# ------------------------------------------------------------------------------ mesh builder


class Mesh:
    """Collects faces with material, colours and UVs per corner; `build` makes the object."""

    def __init__(self, seed=1):
        self.co, self.faces, self.fmat, self.fcol, self.fuv, self.fpart = [], [], [], [], [], []
        self.m = Matrix.Identity(4)
        self.rng = random.Random(seed)
        self.part, self.tally = "misc", {}

    @contextmanager
    def at(self, x=0.0, y=0.0, z=0.0, rz=0.0, rx=0.0, ry=0.0, scale=None, m=None):
        """Local coordinates for everything built inside the with-block."""
        old = self.m
        if m is None:
            m = Matrix.LocRotScale(Vector((x, y, z)), Euler((rx, ry, rz)), Vector(scale) if scale else None)
        self.m = old @ m
        try:
            yield self
        finally:
            self.m = old

    @contextmanager
    def label(self, part):
        """Books the triangles of the with-block under `part` (see `report`)."""
        old, self.part = self.part, part
        try:
            yield self
        finally:
            self.part = old

    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)

    def report(self):
        return ", ".join(f"{k} {v}" for k, v in sorted(self.tally.items(), key=lambda kv: -kv[1]))

    def add(self, verts, faces, mat, col=(0.8, 0.8, 0.8), fcol=None, uv=None, fuv=None, uvo=(0.0, 0.0)):
        """Adds faces (counter-clockwise from outside).

        `col`: a colour, f(point) or a list per vertex; `fcol`: a colour (or a list of corner
        colours) per face. `uv`: per vertex; `fuv`: per corner; neither: projection in metres.
        """
        local = [Vector(v) for v in verts]
        world = [self.m @ v for v in local]
        flip = self.m.determinant() < 0
        base = len(self.co)
        self.co.extend(world)
        if fcol is None:
            if callable(col):
                vcol = [col(p) for p in world]
            elif isinstance(col, list):
                vcol = col
            else:
                vcol = [col] * len(world)
        for i, f in enumerate(faces):
            keep = [k for k in range(len(f)) if (local[f[k]] - local[f[k - 1]]).length_squared > 1e-10]
            if len(keep) < 3:
                continue
            if fuv is not None:
                w = [fuv[i][k] for k in keep]
            elif uv is not None:
                w = [uv[f[k]] for k in keep]
            else:
                w = _project([local[f[k]] for k in keep])
            w = [(a + uvo[0], b + uvo[1]) for a, b in w]
            if fcol is not None:
                c = fcol[i]
                c = [c[k] for k in keep] if isinstance(c, list) else [c] * len(keep)
            else:
                c = [vcol[f[k]] for k in keep]
            ids = [base + f[k] for k in keep]
            if flip:
                ids, w, c = ids[::-1], w[::-1], c[::-1]
            self.faces.append(tuple(ids))
            self.fmat.append(mat)
            self.fpart.append(self.part)
            self.fcol.append(c)
            self.fuv.append(w)
            self.tally[self.part] = self.tally.get(self.part, 0) + len(ids) - 2

    # -- skins ---------------------------------------------------------------------------

    def loops(self, rings, mat, col, closed=True, cap0=False, cap1=False, strips=None, grain=False):
        """Skin over rings with the same number of points.

        Rings that run counter-clockwise around the direction of travel give outward faces.
        `strips` holds one colour per strip. `grain` puts V along the travel (default) or U.
        """
        n = len(rings[0])
        rings = [[Vector(p) for p in r] for r in rings]
        lengths = []
        for r in rings:
            acc = [0.0]
            for j in range(1, n + (1 if closed else 0)):
                acc.append(acc[-1] + (r[j % n] - r[j - 1]).length)
            lengths.append(acc)
        u = max(lengths, key=lambda acc: acc[-1])
        v = [0.0]
        for a, b in zip(rings, rings[1:]):
            v.append(v[-1] + sum((q - p).length for p, q in zip(a, b)) / n)
        verts = [p for r in rings for p in r]
        faces, fuv, fcol = [], [], []
        for i in range(len(rings) - 1):
            for j in range(n if closed else n - 1):
                k = (j + 1) % n
                faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
                w = [(u[j], v[i]), (u[j + 1], v[i]), (u[j + 1], v[i + 1]), (u[j], v[i + 1])]
                fuv.append([(b, a) for a, b in w] if grain else w)
                if strips:
                    fcol.append(strips[i])
        for cap, ids in ((cap0, range(n - 1, -1, -1)), (cap1, range((len(rings) - 1) * n, len(rings) * n))):
            if cap:
                ids = tuple(ids)
                faces.append(ids)
                fuv.append(_project([verts[k] for k in ids]))
                if strips:
                    fcol.append(strips[0] if ids[0] == n - 1 else strips[-1])
        if strips and callable(strips[0]):
            strips = None
        self.add(verts, faces, mat, col, fcol=fcol if strips else None, fuv=fuv)

    def fan(self, tip, ring, mat, col, tip_col=None, closed=True):
        """Triangles from a tip to a ring (counter-clockwise from outside)."""
        n = len(ring)
        faces = [(j, (j + 1) % n, n) for j in range(n if closed else n - 1)]
        if tip_col is not None:
            base = [self.m @ Vector(p) for p in ring]
            col = [col(p) if callable(col) else col for p in base] if not isinstance(col, list) else list(col)
            col = col + [tip_col]
        acc = [0.0]
        for j in range(1, n + 1):
            acc.append(acc[-1] + (Vector(ring[j % n]) - Vector(ring[j - 1])).length)
        fuv = []
        for j in range(len(faces)):
            h = (Vector(tip) - (Vector(ring[j]) + Vector(ring[(j + 1) % n])) / 2).length
            fuv.append([(acc[j], 0), (acc[j + 1], 0), ((acc[j] + acc[j + 1]) / 2, h)])
        self.add([*ring, tip], faces, mat, col, fuv=fuv)

    def sweep(self, path, profile, mat, col, normal=(0, 0, 1), closed=False, caps=True, shut=False):
        """A moulding: `profile` [(out, up)] along a flat path; `up` is `normal`, out = travel x up.

        The profile runs counter-clockwise (upwards on its outer side); `shut` closes it.
        """
        up = Vector(normal).normalized()
        path = [Vector(p) for p in path]
        n, k = len(path), len(profile)
        rings = []
        for i, p in enumerate(path):
            a = path[i - 1] if i > 0 or closed else None
            b = path[(i + 1) % n] if i < n - 1 or closed else None
            outs = []
            if a is not None:
                outs.append((p - a).normalized().cross(up))
            if b is not None:
                outs.append((b - p).normalized().cross(up))
            if len(outs) == 2:
                d = max(1 + outs[0].dot(outs[1]), 0.35)
                out = (outs[0] + outs[1]) / d
            else:
                out = outs[0]
            rings.append([p + out * q[0] + up * q[1] for q in profile])
        u = [0.0]
        for i in range(1, n + 1):
            u.append(u[-1] + (path[i % n] - path[i - 1]).length)
        v = [0.0]
        for j in range(1, k + 1):
            a, b = profile[j - 1], profile[j % k]
            v.append(v[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        faces, fuv = [], []
        for i in range(n if closed else n - 1):
            i1 = (i + 1) % n
            for j in range(k if shut else k - 1):
                j1 = (j + 1) % k
                faces.append((i * k + j, i1 * k + j, i1 * k + j1, i * k + j1))
                fuv.append([(u[i], v[j]), (u[i + 1], v[j]), (u[i + 1], v[j + 1]), (u[i], v[j + 1])])
        verts = [p for r in rings for p in r]
        if caps and not closed:
            for ids in (tuple(range(k)), tuple(range(n * k - 1, (n - 1) * k - 1, -1))):
                faces.append(ids)
                fuv.append(_project([verts[q] for q in ids]))
        self.add(verts, faces, mat, col, fuv=fuv)

    # -- solids --------------------------------------------------------------------------

    def box(self, size, at=(0, 0, 0), mat="wood", col=(0.8, 0.8, 0.8), skip=""):
        """A plain box; `skip` drops faces: f b l r u d (front, back, left, right, up, down)."""
        x, y, z = (s / 2 for s in size)
        cx, cy, cz = at
        v = [(cx + a * x, cy + b * y, cz + c * z) for c in (-1, 1) for b in (-1, 1) for a in (-1, 1)]
        sides = dict(f=(0, 1, 5, 4), b=(3, 2, 6, 7), l=(2, 0, 4, 6), r=(1, 3, 7, 5), u=(4, 5, 7, 6), d=(2, 3, 1, 0))
        self.add(v, [f for k, f in sides.items() if k not in skip], mat, col)

    def panel(self, x0, x1, z0, z1, depth, bevel, mat, col, y=0.0, side=True, back=False):
        """A slab on a wall: front face at y - depth with a bevel all around (18 triangles)."""
        a = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
        b = [(x0 + bevel, z0 + bevel), (x1 - bevel, z0 + bevel), (x1 - bevel, z1 - bevel), (x0 + bevel, z1 - bevel)]
        rings = [[(p, y, q) for p, q in a]] if side else []
        rings += [[(p, y - depth + bevel, q) for p, q in a], [(p, y - depth, q) for p, q in b]]
        self.loops(rings, mat, col, cap1=True, cap0=back)

    def beam(self, p0, p1, w, d, mat, col, up=(0, 0, 1), chamfer=0.2, bow=0.0, segs=1, caps=True, taper=1.0, half=False):
        """A beam with chamfered edges, `w` across and `d` along `up`; `bow` bends it towards `up`.

        `half` leaves the lower side open (beams lying on a wall).
        """
        p0, p1 = Vector(p0), Vector(p1)
        t = (p1 - p0).normalized()
        s = Vector(up).cross(t).normalized()
        u = t.cross(s)
        c = min(w, d) * chamfer
        a, b = w / 2, d / 2
        if half:
            shape = [(a, -b), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b)]
        else:
            shape = [(a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c), (-a + c, -b)]
        rings = []
        for i in range(segs + 1):
            q = i / segs
            k = 1 + (taper - 1) * q
            c0 = p0.lerp(p1, q) + u * (bow * math.sin(PI * q))
            rings.append([c0 + s * (x * k) + u * (y * k) for x, y in shape])
        self.loops(rings, mat, col, closed=not half, cap0=caps, cap1=caps)

    def lathe(self, profile, segments, mat, col, x=0.0, y=0.0, phase=0.0, squash=1.0, wobble=0.0, cap0=False, cap1=False):
        """Rotates [(radius, z), ...] (upwards) around a vertical axis; zero radii close to a tip."""
        rings, tips = [], {}
        for i, (r, z) in enumerate(profile):
            if r < 1e-4 and i in (0, len(profile) - 1):
                tips[i] = (x, y, z)
                continue
            ring = []
            for j in range(segments):
                a = phase + 2 * PI * j / segments
                k = r * (1 + (wobble * fbm((math.cos(a), math.sin(a), z), 2, 1.1, segments) if wobble else 0))
                ring.append((x + math.cos(a) * k, y + math.sin(a) * k * squash, z))
            rings.append(ring)
        # One skin, tips included, so that normals stay smooth over the poles.
        n = segments
        verts = [p for r in rings for p in r]
        big = max(r for r, _ in profile)
        faces, fuv = [], []
        z = [Vector(r[0]) for r in rings]
        v = [0.0]
        for a, b in zip(z, z[1:]):
            v.append(v[-1] + (b - a).length)
        step = 2 * PI * big / n
        for i in range(len(rings) - 1):
            for j in range(n):
                k = (j + 1) % n
                faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
                fuv.append([(j * step, v[i]), ((j + 1) * step, v[i]), ((j + 1) * step, v[i + 1]), (j * step, v[i + 1])])
        last = (len(rings) - 1) * n
        if 0 in tips:
            verts.append(tips[0])
            h = (Vector(tips[0]) - Vector(rings[0][0])).length
            for j in range(n):
                faces.append(((j + 1) % n, j, len(verts) - 1))
                fuv.append([((j + 1) * step, v[0]), (j * step, v[0]), ((j + 0.5) * step, v[0] - h)])
        if len(profile) - 1 in tips:
            verts.append(tips[len(profile) - 1])
            h = (Vector(tips[len(profile) - 1]) - Vector(rings[-1][0])).length
            for j in range(n):
                faces.append((last + j, last + (j + 1) % n, len(verts) - 1))
                fuv.append([(j * step, v[-1]), ((j + 1) * step, v[-1]), ((j + 0.5) * step, v[-1] + h)])
        if cap0:
            ids = tuple(range(n - 1, -1, -1))
            faces.append(ids)
            fuv.append(_project([Vector(verts[k]) for k in ids]))
        if cap1:
            ids = tuple(range(last, last + n))
            faces.append(ids)
            fuv.append(_project([Vector(verts[k]) for k in ids]))
        self.add(verts, faces, mat, col, fuv=fuv)

    def tube(self, points, radius, segments, mat, col, caps=False, closed=False):
        """A round rod along points; `radius` may be a list."""
        points = [Vector(p) for p in points]
        n = len(points)
        side, rings = None, []
        for i, p in enumerate(points):
            a = points[i - 1] if i > 0 or closed else p
            b = points[(i + 1) % n] if i < n - 1 or closed else p
            t = (b - a).normalized()
            side = t.orthogonal() if side is None else side
            side = (side - t * side.dot(t)).normalized()
            up = t.cross(side)
            r = radius[i] if hasattr(radius, "__len__") else radius
            rings.append([p + (side * math.cos(2 * PI * j / segments) + up * math.sin(2 * PI * j / segments)) * r for j in range(segments)])
        if closed:
            rings.append(rings[0])
        self.loops(rings, mat, col, cap0=caps, cap1=caps)

    def lathe_between(self, a, b, r0, r1, segments, mat, col, cap=False):
        """A cone or a rod from a to b."""
        a, b = Vector(a), Vector(b)
        self.tube([a, b], [r0, r1], segments, mat, col, caps=cap)

    def ball(self, at, r, mat, col, segments=8, rings=5, scale=(1, 1, 1)):
        x, y, z = at
        profile = [(r * math.sin(PI * i / rings), -r * math.cos(PI * i / rings) * scale[2]) for i in range(rings + 1)]
        profile[0], profile[-1] = (0, profile[0][1]), (0, profile[-1][1])
        with self.at(x, y, z, scale=(scale[0], scale[1], 1)):
            self.lathe(profile, segments, mat, col)

    # -- result --------------------------------------------------------------------------

    def build(self, name, warp=None, smooth=40, ao=0.72, reach=1.6, samples=40, ground=True, weighted=True, far=0.0, others=()):
        """Turns everything into one object: warp, hard edges, weighted normals, baked occlusion.

        `far` adds a second, wide occlusion pass for large shapes.
        """
        mesh = bpy.data.meshes.new(name)
        co = [warp(p) for p in self.co] if warp else self.co
        mesh.from_pydata([tuple(p) for p in co], [], self.faces)
        PARTS[name] = self.fpart
        names = sorted(set(self.fmat))
        for n in names:
            mesh.materials.append(material(n))
        slot = {n: i for i, n in enumerate(names)}
        mesh.polygons.foreach_set("material_index", [slot[n] for n in self.fmat])
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.array([c for f in self.fuv for w in f for c in w], dtype=np.float32))
        layer = mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
        rgba = np.array([(*c, 1.0) for f in self.fcol for c in f], dtype=np.float32)
        layer.data.foreach_set("color", np.clip(rgba, 0, 1).ravel())
        mesh.color_attributes.active_color = layer
        if mesh.validate(verbose=False):
            print(f"WARNING {name}: invalid faces were removed")
        mesh.update()
        obj = link(bpy.data.objects.new(name, mesh))
        shade_smooth(obj, smooth)
        skip = ("glow", "window", "eye", "leaf", "petal")
        if ao:
            bake_ao(obj, ao, reach, samples, ground, skip, others)
        if far:
            bake_ao(obj, 0.55, far, samples, ground, skip, others)
        if weighted:
            apply(obj, "WEIGHTED_NORMAL", mode="FACE_AREA", weight=50, keep_sharp=True)
        return obj


def _project(points):
    """UVs in metres on the dominant plane of a face."""
    n = Vector((0, 0, 0))
    for i in range(len(points)):
        a, b = points[i - 1], points[i]
        n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
    if az >= ax and az >= ay:
        return [(p.x, p.y) for p in points]
    if ax >= ay:
        return [(p.y, p.z) for p in points]
    return [(p.x, p.z) for p in points]


def drift(p):
    """A smooth random vector. (`noise.noise_vector` changes with every start of Blender.)"""
    return Vector((noise.noise(p + Vector((9.3, -1.5, -7.9))), noise.noise(p), noise.noise(p + Vector((-3.7, 5.1, 2.6)))))


def storybook(seed, height, lean=(0.0, 0.0), flare=0.05, twist=1.0, wobble=0.12, belly=0.0):
    """The warp of a building: leans, widens upwards, twists and wobbles; the base stays put."""
    shift = Vector((seed * 7.3, seed * 3.1, seed * 5.7))

    def f(p):
        k = p.z / height
        s = 1 + flare * k + belly * math.sin(PI * min(max(k, 0), 1))
        a = math.radians(twist) * k
        x, y = p.x * s, p.y * (1 + flare * 0.5 * k)
        x, y = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)
        w = wobble * smoothstep(0.0, 4.0, p.z)
        n = drift(p * 0.2 + shift) + drift(p * 0.47 + shift) * 0.35
        return Vector((x + lean[0] * p.z + n.x * w, y + lean[1] * p.z + n.y * w, p.z + n.z * w))

    return f


# ----------------------------------------------------------------------------- flat outlines


def opening(w, h, shape="rect", n=6, rise=None):
    """Outline of an opening, counter-clockwise from the front, bottom centre at the origin."""
    a = w / 2
    if shape == "rect":
        return [(-a, 0), (a, 0), (a, h), (-a, h)]
    if shape == "round":
        return [(a * math.cos(t), h / 2 + h / 2 * math.sin(t)) for t in (2 * PI * i / (2 * n) - PI / 2 for i in range(2 * n))]
    rise = a if shape == "arch" else (rise or 0.16 * w)
    spring = h - rise
    if shape == "arch" or shape == "basket":
        arc = [(a * math.cos(PI * i / n), spring + rise * math.sin(PI * i / n)) for i in range(n + 1)]
    else:  # segmental arch
        r = (a * a + rise * rise) / (2 * rise)
        t = math.asin(min(1.0, a / r))
        arc = [(r * math.sin(t - 2 * t * i / n), h - r + r * math.cos(t - 2 * t * i / n)) for i in range(n + 1)]
    return [(-a, 0), (a, 0)] + arc


def offset(points, d, closed=True):
    """Moves an outline outwards (counter-clockwise outlines grow)."""
    out, n = [], len(points)
    for i, p in enumerate(points):
        ns = []
        for a, b, ok in ((points[i - 1], p, closed or i > 0), (p, points[(i + 1) % n], closed or i < n - 1)):
            if ok:
                dx, dz = b[0] - a[0], b[1] - a[1]
                k = math.hypot(dx, dz) or 1.0
                ns.append((dz / k, -dx / k))
        if len(ns) == 2:
            q = max(1 + ns[0][0] * ns[1][0] + ns[0][1] * ns[1][1], 0.4)
            nx, nz = (ns[0][0] + ns[1][0]) / q, (ns[0][1] + ns[1][1]) / q
        else:
            nx, nz = ns[0]
        out.append((p[0] + nx * d, p[1] + nz * d))
    return out


def inside(p, poly):
    x, z = p
    hit = False
    for i in range(len(poly)):
        (x0, z0), (x1, z1) = poly[i - 1], poly[i]
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0:
            hit = not hit
    return hit


def edge_distance(p, poly):
    best = 1e9
    for i in range(len(poly)):
        a, b = Vector(poly[i - 1]), Vector(poly[i])
        d = b - a
        t = max(0.0, min(1.0, (Vector(p) - a).dot(d) / max(d.length_squared, 1e-12)))
        best = min(best, (a + d * t - Vector(p)).length)
    return best


def smooth_path(points, n):
    """Catmull-Rom curve through 2D or 3D points, n samples per span."""
    pts = [Vector(p) for p in points]
    pts = [pts[0] * 2 - pts[1], *pts, pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(pts) - 2):
        a, b, c, d = pts[i - 1 : i + 3]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    out.append(pts[-2])
    return out


# ------------------------------------------------------------------------------------- walls


def wall(m, outline, holes=(), mat="plaster", col=(0.8, 0.8, 0.8), grid=2.4, y=0.0, back=False):
    """A flat wall in the plane y, facing -Y, with holes. Inner points carry the painted patches."""
    rng = random.Random(len(outline) * 31 + len(holes))
    pts, edges = [], []
    for poly in (outline, *holes):
        k = len(pts)
        pts += [Vector(p) for p in poly]
        edges += [(k + i, k + (i + 1) % len(poly)) for i in range(len(poly))]
    if grid:
        x0, x1 = min(p[0] for p in outline), max(p[0] for p in outline)
        z0, z1 = min(p[1] for p in outline), max(p[1] for p in outline)
        nx, nz = max(1, round((x1 - x0) / grid)), max(1, round((z1 - z0) / grid))
        for i in range(nx):
            for j in range(nz):
                p = (x0 + (i + 0.5 + rng.uniform(-0.15, 0.15)) * (x1 - x0) / nx, z0 + (j + 0.5 + rng.uniform(-0.15, 0.15)) * (z1 - z0) / nz)
                near = min(edge_distance(p, poly) for poly in (outline, *holes))
                if inside(p, outline) and near > grid * 0.22 and not any(inside(p, h) for h in holes):
                    pts.append(Vector(p))
    out, _, tris, *_ = delaunay_2d_cdt(pts, edges, [], 0, 1e-5)
    faces = []
    for t in tris:
        a, b, c = (out[i] for i in t)
        mid = tuple((a + b + c) / 3)
        area = (b - a).cross(c - a)
        if abs(area) < 1e-6 or not inside(mid, outline) or any(inside(mid, h) for h in holes):
            continue
        t = tuple(t) if area > 0 else tuple(reversed(t))
        faces.append(tuple(reversed(t)) if back else t)
    m.add([(p.x, y, p.y) for p in out], faces, mat, col)


def body(m, w, d, levels, paint, radius=0.22, mat="plaster", cols=3, sides="lrb", back_holes=()):
    """Side and back walls and the rounded corners of a w x d block; the front is a `wall`."""
    r = radius
    zs = list(levels)
    ys = [-d / 2 + r + (d - 2 * r) * i / cols for i in range(cols + 1)]
    for key, rz in (("r", PI / 2), ("l", -PI / 2)):
        if key in sides:
            with m.at(rz=rz):
                verts = [(y, -w / 2, z) for z in zs for y in ys]
                n = cols + 1
                faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(zs) - 1) for j in range(cols)]
                m.add(verts, faces, mat, paint)
    if "b" in sides:
        with m.at(rz=PI):
            outline = [(-w / 2 + r, zs[0]), (w / 2 - r, zs[0])] + [(w / 2 - r, z) for z in zs[1:]] + [(-w / 2 + r, z) for z in reversed(zs[1:])]
            wall(m, outline, back_holes, mat, paint, grid=3.2, y=-d / 2)
    for cx, cy, a0 in ((w / 2 - r, -d / 2 + r, -PI / 2), (w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, PI / 2), (-w / 2 + r, -d / 2 + r, PI)):
        rings = [[(cx + r * math.cos(a0 + PI / 4 * i), cy + r * math.sin(a0 + PI / 4 * i), z) for i in range(3)] for z in zs]
        m.loops(rings, mat, paint, closed=False)


def front_outline(w, levels, gable=(), radius=0.22):
    """Outline of a front wall: vertical sides with points at `levels`, then the gable points."""
    a = w / 2 - radius
    right = [(a, z) for z in levels]
    left = [(-a, z) for z in reversed(levels)]
    return right + list(gable) + left


CORNICE = [(0, 0), (0.1, 0.03), (0.13, 0.2), (0.3, 0.33), (0.36, 0.38), (0.36, 0.52), (0, 0.6)]
BAND = [(0, 0), (0.1, 0.04), (0.14, 0.26), (0, 0.34)]


def cornice(m, w, z, profile=CORNICE, scale=1.0, mat="plaster", col=(0.8, 0.8, 0.8), depth=0.6, y=0.0):
    """A moulding across a front wall that returns around both corners."""
    a, n = w / 2, max(1, round(w / 3.6))
    path = [(-a, y + depth, z), *((-a + w * i / n, y, z) for i in range(n + 1)), (a, y + depth, z)]
    m.sweep(path, [(p * scale, q * scale) for p, q in profile], mat, col)


# ----------------------------------------------------------------------------------- windows

# Colours of a pane: centre of the light, lower edge, upper edge.
LIGHT = dict(
    lit=("#ffd27a", "#ffa63e", "#cf5418"),
    warm=("#ffb24a", "#ee7f26", "#93360f"),
    amber=("#f28a2c", "#c9551a", "#66220d"),
    dim=("#8f4a1e", "#6a3018", "#331418"),
    dark=("#18214a", "#0c1026", "#26346a"),
)
SOOT = srgb("#1c0d0a")


def pane(m, outline, y, light, rng, glow_at=None):
    """The glass: brighter below, as if a lamp stood on the table inside."""
    mid, low, high = (srgb(c) for c in LIGHT[light])
    k = rng.uniform(0.86, 1.08)
    zs = [p[1] for p in outline]
    z0, z1 = min(zs), max(zs)
    ring = []
    for i, p in enumerate(outline):
        q = outline[(i + 1) % len(outline)]
        ring.append(p)
        if len(outline) < 6:
            ring.append(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2))
    cols = [tint(mix(low, high, ((z - z0) / (z1 - z0)) ** 1.2), k) for _, z in ring]
    cx = sum(p[0] for p in ring) / len(ring) + rng.uniform(-0.12, 0.12) * (z1 - z0)
    tip = glow_at or (cx, z0 + (z1 - z0) * rng.uniform(0.3, 0.42))
    m.fan((tip[0], y, tip[1]), [(x, y, z) for x, z in ring], "window", cols, tip_col=tint(mid, k))


def bar(m, x0, z0, x1, z1, y, half, thick, mat, col):
    """A glazing bar with a triangular section (4 triangles)."""
    dx, dz = x1 - x0, z1 - z0
    k = half / (math.hypot(dx, dz) or 1)
    nx, nz = dz * k, -dx * k
    v = [(x0 + nx, y, z0 + nz), (x1 + nx, y, z1 + nz), (x0, y - thick, z0), (x1, y - thick, z1), (x0 - nx, y, z0 - nz), (x1 - nx, y, z1 - nz)]
    m.add(v, [(0, 1, 3, 2), (2, 3, 5, 4)], mat, col)


def silhouette(m, kind, x, z, s, y):
    """A dark paper-cut shape behind the glass."""
    if kind == "cat":
        pts = [(-0.3, 0), (0.34, 0), (0.42, 0.1), (0.62, 0.12), (0.7, 0.3), (0.62, 0.34), (0.55, 0.2), (0.38, 0.22), (0.3, 0.5), (0.16, 0.68), (0.2, 0.86), (0.17, 1.06), (0.07, 0.95), (-0.07, 0.95), (-0.17, 1.06), (-0.22, 0.86), (-0.18, 0.68), (-0.3, 0.4)]
    elif kind == "pot":
        pts = [(-0.17, 0), (0.17, 0), (0.24, 0.34), (0.06, 0.36), (0.3, 0.62), (0.2, 0.74), (0.06, 0.6), (0.1, 0.96), (0, 1.1), (-0.1, 0.96), (-0.05, 0.6), (-0.24, 0.8), (-0.34, 0.68), (-0.05, 0.36), (-0.24, 0.34)]
    elif kind == "candle":
        pts = [(-0.16, 0), (0.16, 0), (0.16, 0.06), (0.05, 0.08), (0.05, 0.5), (-0.05, 0.5), (-0.05, 0.08), (-0.16, 0.06)]
    else:
        raise ValueError(kind)
    wall(m, [(x + a * s, z + b * s) for a, b in pts], (), "window", SOOT, grid=0, y=y)


def curtains(m, w, h, y, col, open_=0.55):
    """Two curtains gathered to the sides, light shining through."""
    edge, fold = col, tint(col, 0.62)
    for s in (-1, 1):
        a, b, c = s * w / 2, s * w / 2 * (1 - open_), s * w / 2 * 0.72
        v = [(a, y, 0), (c, y, 0), (a, y, h * 0.42), (c * 1.05, y, h * 0.42), (a, y, h), (b, y, h)]
        f = [(0, 1, 3, 2), (2, 3, 5, 4)]
        if s > 0:
            f = [tuple(reversed(q)) for q in f]
        m.add(v, f, "window", [fold, edge, edge, fold, fold, edge])


def shutter(m, side, w, h, col, angle, heart=True):
    """An open shutter, hinged at the origin; planks, two battens and a cut-out."""
    rng = m.rng
    with m.at(rz=-side * angle):
        t = 0.09
        x = [0.02 + (w - 0.02) * i / 3 for i in range(4)]
        planks = [vary(col, rng, 0.13) for _ in range(3)]
        lo, hi = [-rng.uniform(0, 0.05) for _ in range(4)], [rng.uniform(0, 0.05) for _ in range(4)]
        verts, faces, fcol = [], [], []
        for i in range(3):
            k = len(verts)
            a, b = side * x[i], side * x[i + 1]
            verts += [(a, -t, lo[i]), (b, -t, lo[i + 1]), (b, -t, h + hi[i + 1]), (a, -t, h + hi[i])]
            faces.append((k, k + 1, k + 2, k + 3) if side > 0 else (k + 3, k + 2, k + 1, k))
            fcol.append(planks[i])
        k = len(verts)
        a, b = side * x[0], side * x[3]
        verts += [(a, 0, 0), (b, 0, 0), (b, 0, h), (a, 0, h), (a, -t, 0), (b, -t, 0), (b, -t, h), (a, -t, h)]
        rim = [(k + 1, k + 2, k + 6, k + 5), (k + 2, k + 3, k + 7, k + 6), (k, k + 1, k + 5, k + 4), (k + 3, k, k + 4, k + 7)]
        faces += rim if side > 0 else [tuple(reversed(f)) for f in rim]
        faces.append((k + 3, k + 2, k + 1, k) if side > 0 else (k, k + 1, k + 2, k + 3))
        fcol += [tint(col, 0.8), tint(col, 1.15), tint(col, 0.6), tint(col, 0.7), tint(col, 0.6)]
        m.add(verts, faces, "wood", fcol=fcol)
        for z in (h * 0.17, h * 0.83):
            x0, x1 = min(a, b) + 0.05, max(a, b) - 0.05
            v = [(x0, -t, z - 0.1), (x1, -t, z - 0.1), (x1, -t - 0.07, z), (x0, -t - 0.07, z), (x1, -t, z + 0.1), (x0, -t, z + 0.1)]
            m.add(v, [(0, 1, 2, 3), (3, 2, 4, 5)], "wood", tint(col, 1.12))
        if heart:
            c, s = side * w * 0.5, w * 0.19
            pts = [(0, -1.1), (0.95, 0.1), (0.85, 0.75), (0.4, 0.95), (0, 0.5), (-0.4, 0.95), (-0.85, 0.75), (-0.95, 0.1)]
            m.add([(c + p * s, -t - 0.012, h * 0.62 + q * s) for p, q in pts], [(0, 1, 2, 3, 4), (0, 4, 5, 6, 7)], "wood", tint(col, 0.16))


def window(m, x, z, w=1.6, h=2.3, shape="rect", light=None, frame="#efe2c8", sash="#f3ead6", bars=(1, (0.66,)), sill=True,
           shutters=None, leaf=0.46, hood=None, deep=True, extra=None, fw=0.24, fd=0.13, frame_mat="plaster", n=6, rise=None, jitter=0.035, simple=False):
    """A framed window on the wall plane y = 0. Returns the hole to cut (None when `deep` is off)."""
    rng = m.rng
    light = light or rng.choices(("lit", "warm", "amber", "dim", "dark"), (4, 3, 2, 2, 3))[0]
    glow = dict(lit=0.55, warm=0.42, amber=0.3, dim=0.12, dark=0.0)[light]
    frame, sash = (srgb(c) if isinstance(c, str) else c for c in (frame, sash))
    warm = srgb("#ff9a45")
    out = opening(w, h, shape, n, rise)
    if jitter and shape == "rect":
        out = [(a + rng.uniform(-jitter, jitter), b + rng.uniform(-jitter, jitter)) for a, b in out]
    depth = 0.34 if deep else -0.09
    fd = fd if deep else max(fd, 0.2)
    with m.at(x, 0, z), m.label("windows"):
        front, inner = vary(frame, rng, 0.07), mix(tint(frame, 0.8), warm, glow)
        rings = [[(a, y, b) for a, b in o] for o, y in ((offset(out, fw + 0.05), 0.0), (offset(out, fw), -fd), (out, -fd * 0.9), (out, depth))]
        if simple:
            rings = [rings[0], rings[1], [(a, depth, b) for a, b in out]]
        m.loops(rings, frame_mat, None, strips=[tint(front, 0.92), front, inner][: len(rings) - 1] if not simple else [front, inner])
        sw = 0.0
        if not simple:
            sw = min(w, h) * 0.075
            ring = [[(a, depth - (0.1 if deep else 0.05), b) for a, b in out], [(a, depth - 0.03, b) for a, b in offset(out, -sw)]]
            m.loops(ring, "wood", mix(sash, warm, glow * 0.5))
        pane(m, out, depth, light, rng)
        wood = mix(tint(sash, 0.9), warm, glow * 0.4)
        nx, zs = bars
        top = (lambda q: h - w / 2 + math.sqrt(max(0, (w / 2) ** 2 - q * q))) if shape == "arch" else (lambda q: h)
        for i in range(nx):
            q = -w / 2 + w * (i + 1) / (nx + 1)
            bar(m, q, 0, q, top(q), depth - 0.01, 0.055, 0.09, "wood", wood)
        for q in zs:
            half = w / 2
            if shape == "round":
                half = math.sqrt(max(0, (w / 2) ** 2 - (q * h - h / 2) ** 2))
            bar(m, -half, h * q, half, h * q, depth - 0.01, 0.055, 0.09, "wood", wood)
        if extra == "curtain":
            curtains(m, w - 0.08, h if shape == "rect" else h - w * 0.2, depth - 0.02, srgb("#d4622a" if light != "dark" else "#39406f"), 0.6)
        elif extra:
            silhouette(m, extra, rng.uniform(-0.12, 0.12) * w, 0.02, min(w * 0.62, h * 0.5), depth - 0.025)
        if sill:
            a = w / 2 + fw + 0.12
            prof = [(0, -0.3), (0.2, -0.26), (0.34, -0.14), (0.36, -0.04), (0, 0.05)]
            m.sweep([(-a, 0, 0), (a, 0, 0)], prof, frame_mat, mix(front, warm, glow * 0.3))
        if hood == "flat":
            a = w / 2 + fw + 0.1
            m.sweep([(-a, 0, h + fw - 0.02), (a, 0, h + fw - 0.02)], [(0, 0), (0.12, 0.02), (0.3, 0.2), (0.3, 0.3), (0, 0.4)], frame_mat, tint(front, 1.04))
        elif hood == "gable":
            a, b = w / 2 + fw + 0.16, h + fw - 0.02
            path = [(-a, 0, b), (0, 0, b + a * 0.52), (a, 0, b)]
            wall(m, [(-a, b), (a, b), (0, b + a * 0.5)], (), frame_mat, tint(front, 0.86), grid=0, y=-0.06)
            m.sweep(list(reversed(path)), [(0.16, 0.0), (0.16, 0.26), (-0.02, 0.24), (-0.05, 0.05)], frame_mat, front, normal=(0, -1, 0))
            m.sweep([(-a, 0, b), (a, 0, b)], [(0, -0.02), (0.2, 0.0), (0.26, 0.12), (0, 0.14)], frame_mat, front)
        elif hood == "arc":
            a, b = w / 2 + fw + 0.14, h + fw
            arc = opening(2 * a, b + a * 0.42, "segment", 5, a * 0.42)[2:]
            m.sweep([(p, 0, q) for p, q in arc], [(0.16, 0.0), (0.12, 0.3), (-0.02, 0.3), (-0.18, 0.0)], frame_mat, front, normal=(0, -1, 0))
        if shutters:
            col = srgb(shutters) if isinstance(shutters, str) else shutters
            for s in (-1, 1):
                with m.at(s * (w / 2 + fw * 0.75), -fd * 0.85, 0.0), m.label("shutters"):
                    shutter(m, s, w * leaf, h, col, rng.uniform(0.06, 0.4))
    return [(x + a, z + b) for a, b in offset(out, 0.04)] if deep else None


# Rectangles of the leaf atlas (tools/source/leaves.json, "tight"): u0, v0, u1, v1.
LEAVES = dict(
    ivy=(0.75391, 0.25391, 0.99609, 0.49609),
    bush=(0.00439, 0.00391, 0.24609, 0.24609),
    fern=(0.04004, 0.25391, 0.20996, 0.49609),
    grass=(0.25537, 0.27002, 0.49365, 0.47998),
    clover=(0.50391, 0.00391, 0.74609, 0.24609),
    linden=(0.75439, 0.75391, 0.99609, 0.99561),
    willow=(0.2583, 0.50439, 0.4917, 0.74609),
)


def leaf_card(m, kind, foot, up, normal, w, h, col=(0.9, 1.0, 0.8), bend=0.0, low=None):
    """One card of the leaf atlas growing from `foot`; `bend` lets the tip lean along the normal, `low` is the ground."""
    u, n = Vector(up).normalized(), Vector(normal)
    n = (n - u * n.dot(u)).normalized()
    r = u.cross(n) * (w / 2)
    foot = Vector(foot)
    u0, v0, u1, v1 = LEAVES[kind]
    if m.rng.random() < 0.5:
        u0, u1 = u1, u0
    tip = foot + u * h + n * bend
    if low is not None:
        tip.z = max(tip.z, low + abs(r.z))
    dark = tint(col, 0.7)
    m.add([foot - r, foot + r, tip + r, tip - r], [(0, 1, 2, 3)], "leaf", [dark, dark, col, col], uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def ivy(m, x0, x1, z0, z1, count, size=1.7, y=-0.05, holes=(), col=(0.78, 0.95, 0.72), seed=1, lean=0.0):
    """Ivy climbing on the wall plane: dense below, thinning out upwards; avoids `holes` (x0, x1, z0, z1)."""
    rng = random.Random(seed)
    with m.label("ivy"):
        done = tries = 0
        while done < count and tries < count * 12:
            tries += 1
            q = rng.random() ** 1.5
            z = z0 + (z1 - z0) * q
            mid, half = (x0 + x1) / 2 + lean * q, (x1 - x0) / 2 * (1 - 0.62 * q)
            x = mid + rng.uniform(-half, half)
            s = size * rng.uniform(0.7, 1.15) * (1 - 0.3 * q)
            if any(a - s * 0.3 < x < b + s * 0.3 and c - s * 0.85 < z < d for a, b, c, d in holes):
                continue
            a = rng.uniform(-0.6, 0.6) + (x - mid) / max(half, 0.1) * 0.35
            z = max(z, 0.55 * s * abs(math.sin(a)) + 0.03)  # the lower corner stays above the ground
            k = rng.uniform(0.75, 1.15)
            leaf_card(m, "ivy", (x, y - rng.uniform(0.0, 0.16), z), (math.sin(a), rng.uniform(-0.12, 0.02), math.cos(a)), (0, -1, 0.15), s, s, tint(col, k), bend=rng.uniform(0.05, 0.3))
            done += 1


def plant(m, x, y, z, w, h, kind="bush", cards=3, col=(0.9, 1.0, 0.8)):
    """A potted plant from crossed cards."""
    a0 = m.rng.random() * PI
    for i in range(cards):
        a = a0 + PI * i / cards
        leaf_card(m, kind, (x, y, z), (0, 0, 1), (math.cos(a), math.sin(a), 0), w, h, tint(col, m.rng.uniform(0.85, 1.1)))


def blossom(m, at, r, col, normal=(0, -1, 0.6), fine=False):
    """A small flower: five round petals around a bright eye (15 triangles, `fine=False`: 10)."""
    n = Vector(normal).normalized()
    a = n.orthogonal().normalized()
    b = n.cross(a)
    c = Vector(at)
    phase = m.rng.random() * 6
    shape = ((-0.27, 1.0), (0.27, 1.0), (0.5, 0.52)) if fine else ((0.0, 1.05), (0.5, 0.62))
    ring, cols = [], []
    for i in range(5):
        for q, k in shape:
            w = phase + 2 * PI * (i + q) / 5
            ring.append(c + (a * math.cos(w) + b * math.sin(w)) * r * k + n * (r * 0.22 * (k > 0.9)))
            cols.append(col if k > 0.9 else tint(col, 0.62))
    m.fan(c + n * r * 0.08, ring, "petal", cols, tip_col=mix(col, (1, 0.85, 0.4), 0.6))


def flower_box(m, x, z, w, y=-0.3, box="#8a5a3a", blooms=("#ff4f6d", "#ff7b8a", "#ffd0dc"), count=6, seed=0):
    """A window box full of geraniums; the top of the box is at z."""
    rng = m.rng
    with m.at(x, y, z), m.label("flowers"):
        m.box((w, 0.6, 0.42), (0, 0, -0.21), "wood", srgb(box), skip="b")
        n = max(3, round(w / 0.5))
        for i in range(n):
            q = (i + 0.5) / n - 0.5
            s = rng.uniform(0.85, 1.1)
            leaf_card(m, "bush", (q * w, -0.2, -0.12), (q * 0.5, -0.45, 1), (0, -1, 0.4), 0.95 * s, 0.85 * s, (0.8, 1.0, 0.75))
            if i % 2:
                leaf_card(m, "ivy", (q * w, -0.32, -0.02), (q * 0.4, -0.3, -1), (0, -1, 0), 0.6 * s, 0.7 * s, (0.75, 0.95, 0.7))
        for i in range(count):
            q = (i + 0.5 + rng.uniform(-0.3, 0.3)) / count
            blossom(m, ((q - 0.5) * w, rng.uniform(-0.62, -0.4), rng.uniform(0.08, 0.5)), rng.uniform(0.16, 0.23), srgb(rng.choice(blooms)))


# ------------------------------------------------------------------------------------- doors


def arch_trim(m, path, width, depth, col, inner=None, mat="stone", tone=0.13, inner_col=None, key=0.0):
    """Stones around an open arch; `path` runs from the right foot over the top to the left foot.

    `inner` continues the skin to that depth (the soffit of the arch), `key` adds a keystone.
    """
    rng = m.rng
    ring = lambda o, y: [(a, y, max(b, 0.0)) for a, b in o]
    loops = [ring(offset(path, width + 0.06, False), 0.0), ring(offset(path, width, False), -depth), ring(path, -depth * 0.9)]
    shades = [0.9, 1.0]
    if inner is not None:
        loops.append(ring(path, inner))
        shades.append(0.72)
    n = len(path)
    faces, fcol = [], []
    for j in range(n - 1):
        k = vary(col, rng, tone)  # one tone per stone
        for i, shade in enumerate(shades):
            faces.append((i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j))
            fcol.append(tint(inner_col or k, 0.9) if i == 2 and inner_col else tint(k, shade))
    m.add([p for r in loops for p in r], faces, mat, fcol=fcol, uvo=(rng.random() * 3, 0))
    if key:
        top = max(b for _, b in path)
        a, b = key * 0.5, key * 0.8
        pts = [(-a, top), (a, top), (b, top + width + key * 0.4), (-b, top + width + key * 0.4)]
        m.loops([[(p, -depth * 0.5, q) for p, q in pts], [(p * 0.86, -depth - key * 0.4, q) for p, q in pts]], mat, tint(col, 1.12), cap1=True)


def portal(m, x, w=2.0, h=3.6, stone="#c4b6a2", door="#7c3f2c", shape="arch", light="warm", steps=1, depth=0.5, rise=None, knob="gold", mat="plaster"):
    """A door in a stone frame with keystone, planks, hinges and a lit fanlight. Returns the hole."""
    rng = m.rng
    stone, door = srgb(stone), srgb(door)
    out = opening(w, h, shape, 8, rise)
    out = [(a, b + 0.12) for a, b in out]
    fw = 0.42
    with m.at(x), m.label("door"):
        jamb = out[1:] + [out[0]]
        arch_trim(m, jamb, fw, 0.2, stone, depth, key=0.4, mat=mat)
        top = h + 0.12
        # Planks up to the transom, a lit fanlight above it.
        spring = (h - w / 2 if shape == "arch" else h * 0.76) + 0.12
        planks = 5
        for i in range(planks):
            a, b = -w / 2 + w * i / planks, -w / 2 + w * (i + 1) / planks
            c = vary(door, rng, 0.2)
            y = depth
            m.add([(a, y, 0.05), (b, y, 0.05), (b, y, spring), (a, y, spring)], [(0, 1, 2, 3)], "wood", [tint(c, 0.7), tint(c, 0.7), c, c])
        for q in (0.24, 0.74):
            bar(m, -w / 2, spring * q, w / 2, spring * q, depth - 0.04, 0.1, 0.07, "wood", srgb("#453c4c"))
        with m.at(w * 0.3, depth - 0.02, spring * 0.47, rx=PI / 2):
            m.lathe([(0.1, 0), (0.1, 0.12), (0, 0.17)], 5, knob, srgb("#f0ba54"))
        bar(m, -w / 2, spring, w / 2, spring, depth - 0.02, 0.12, 0.16, "wood", tint(door, 1.2))
        fan = [p for p in out if p[1] >= spring - 1e-4]
        if len(fan) > 2 and top - spring > 0.2:
            pane(m, fan, depth - 0.01, light, rng, glow_at=(0, spring + 0.1))
            for a in (-0.5, 0, 0.5):
                q = math.sin(a) * w / 2
                bar(m, 0, spring, q, spring + math.cos(a) * (top - spring) * 0.99, depth - 0.03, 0.04, 0.06, "wood", tint(door, 1.2))
        for i in range(steps):
            k = steps - i
            c = vary(stone, rng, 0.1)
            a, dd, zz = w / 2 + fw + 0.1 + 0.28 * k, 0.3 + 0.45 * k, 0.17 * (steps - k + 1)
            m.sweep([(-a, 0, 0), (-a, -dd, 0), (a, -dd, 0), (a, 0, 0)], [(0, 0), (0, zz - 0.06), (-0.06, zz)], mat, c, caps=False)
            m.add([(-a + 0.06, 0, zz), (-a + 0.06, -dd + 0.06, zz), (a - 0.06, -dd + 0.06, zz), (a - 0.06, 0, zz)], [(0, 1, 2, 3)], mat, tint(c, 1.08))
    return [(x + a, b) for a, b in offset(jamb, 0.06, False)]


# ------------------------------------------------------------------------------------- roofs


class Saddle:
    """A sagging saddle roof. The ridge runs along Y; `side` = 1 falls towards +X, -1 towards -X."""

    def __init__(self, half, y0, y1, eave, ridge, sag=0.6, kick=0.07, bend=0.16, lump=0.07, seed=0):
        self.half, self.y0, self.y1, self.eave, self.ridge = half, y0, y1, eave, ridge
        self.sag, self.kick, self.bend, self.lump, self.seed = sag, kick, bend, lump, seed

    def at(self, side, y, t):
        """Point on the tiles; t = 0 at the eaves, 1 at the ridge."""
        q = (y - self.y0) / (self.y1 - self.y0)
        sag = self.sag * (1 - (2 * q - 1) ** 2) * max(t, 0) ** 1.3
        g = t - self.kick * math.sin(PI * max(0, min(1, t)))
        x = side * self.half * (1 - t) + self.bend * math.sin(q * 4.2 + self.seed) * max(t, 0)
        z = self.eave + (self.ridge - self.eave) * g - sag
        z += self.lump * fbm((side * 4.0 + self.seed, y, t * 6.0), 2, 0.45, self.seed)
        return Vector((x, y, z))

    def frame(self, side, y, t):
        """Point and axes: right along the eaves, up the slope, outwards."""
        e = 0.02
        p = self.at(side, y, t)
        r = Vector((0, side, 0))
        q = (self.at(side, y, t + e) - self.at(side, y, t - e)).normalized()
        n = r.cross(q).normalized()
        return p, r, q, n

    def z(self, x, y):
        side = 1 if x >= 0 else -1
        t = 1 - abs(x) / self.half
        for _ in range(4):
            p = self.at(side, y, t)
            t -= (p.x - x) * side / -self.half
        return self.at(side, y, t).z

    def slope(self):
        return math.atan2(self.ridge - self.eave, self.half)


def saddle_roof(m, r, paint, thick=0.26, ny=None, ts=(0, 0.12, 0.32, 0.54, 0.77, 1.0), soffit=0.7, front=0.0, back=0.5, under="#6b4a35", sides=(1, -1), verge="#8a5a3c"):
    """The tiled skin with edges and visible undersides. `front`/`back`: how far it hangs over the gables."""
    ny = ny or max(4, round((r.y1 - r.y0) / 1.7))
    ys = [r.y0 + (r.y1 - r.y0) * i / ny for i in range(ny + 1)]
    under, verge = srgb(under), srgb(verge)
    n = ny + 1
    with m.label("roof"):
        for s in sides:
            order = ys if s > 0 else ys[::-1]
            rows = [[r.at(s, y, t) for y in order] for t in ts]
            v = [0.0]
            mid = n // 2
            for a, b in zip(rows, rows[1:]):
                v.append(v[-1] + (b[mid] - a[mid]).length)
            verts = [p for row in rows for p in row]
            uv = [(y * s, v[i]) for i in range(len(ts)) for y in order]
            faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ts) - 1) for j in range(ny)]
            m.add(verts, faces, "roof", paint, uv=uv)
            drop = Vector((0, 0, -thick))
            # Eaves: fascia board and soffit.
            edge = rows[0]
            low = [p + drop for p in edge]
            inner = [r.at(s, p.y, soffit / r.half) + drop for p in edge]
            m.add([*low, *edge], [(j, j + 1, n + j + 1, n + j) for j in range(ny)], "wood", tint(under, 0.95))
            m.add([*inner, *low], [(j, j + 1, n + j + 1, n + j) for j in range(ny)], "wood", tint(under, 0.8))
            for y, hang, sign in ((r.y0, front, -1), (r.y1, back, 1)):
                if hang is not None:
                    verge_board(m, r, s, y, sign, hang, ts, thick, verge, under)


def verge_board(m, r, side, y, sign, hang, ts, thick, verge, under):
    """The cut edge of a roof at a gable and the underside of the overhang; `sign` = -1 at the front."""
    k, drop = len(ts), Vector((0, 0, -thick))
    line = [r.at(side, y, t) for t in ts]
    low = [p + drop for p in line]
    f = [(j, j + 1, k + j + 1, k + j) for j in range(k - 1)]
    if side * sign < 0:
        f = [tuple(reversed(q)) for q in f]
    m.add([*low, *line], f, "wood", verge)
    if hang > 0:
        inner = [p - Vector((0, sign * (hang + 0.1), 0)) for p in low]
        m.add([*inner, *low], f, "wood", tint(under, 0.75))


def slope_patch(m, r, side, ya, yb, ts, paint, ny=None, eaves=True, thick=0.26, soffit=0.7, under="#6b4a35"):
    """A piece of one slope of a `Saddle` between ya and yb at the heights `ts`, for roofs with terraces."""
    under = srgb(under)
    ny = ny or max(2, round((yb - ya) / 1.7))
    ys = [ya + (yb - ya) * i / ny for i in range(ny + 1)]
    ys = ys if side > 0 else ys[::-1]
    nt, n = len(ts) - 1, ny + 1
    with m.label("roof"):
        rows = [[r.at(side, y, t) for y in ys] for t in ts]
        v = [t * math.hypot(r.half, r.ridge - r.eave) for t in ts]
        faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(nt) for j in range(ny)]
        m.add([p for row in rows for p in row], faces, "roof", paint, uv=[(y * side, v[i]) for i in range(nt + 1) for y in ys])
        drop = Vector((0, 0, -thick))
        low = [p + drop for p in rows[0]]
        m.add([*low, *rows[0]], [(j, j + 1, n + j + 1, n + j) for j in range(ny)], "wood", under)
        inner = [r.at(side, y, ts[0] + soffit / r.half) + drop for y in ys]
        if eaves:
            m.add([*inner, *low], [(j, j + 1, n + j + 1, n + j) for j in range(ny)], "wood", tint(under, 0.8))


def clay(rng, w=0.4, h=0.27):
    """UV rectangle inside one tile of the roof texture (10 columns and 12 rows on 5 m)."""
    row, col = rng.randrange(12), rng.randrange(10)
    return 0.5 * col + (0.25 if row % 2 == 0 else 0.0) - w / 2, 5.0 - row * 5.0 / 12 - 0.02 - h, w, h


def tile(m, p, r, q, n, w, length, over, lift, thick, col, fine=False):
    """One plain tile with a rounded end: `r` right, `q` up the slope, `n` outwards (12 or 20 triangles)."""
    a = w / 2
    if fine:
        end = [(-a, a * 0.9), (-a * 0.8, a * 0.32), (-a * 0.36, 0.0), (a * 0.36, 0.0), (a * 0.8, a * 0.32), (a, a * 0.9)]
    else:
        end = [(-a, a * 0.72), (-a * 0.44, 0.0), (a * 0.44, 0.0), (a, a * 0.72)]
    shape = [(-a, length, 0.0), *((x, y - over, 1.0) for x, y in end), (a, length, 0.0)]
    k = len(shape)
    top = [p + r * x + q * y + n * (lift * s + thick * (0.4 + 0.6 * s)) for x, y, s in shape]
    low = [v - n * thick for v in top]
    faces = [tuple(range(k))] + [(k + i, k + i + 1, i + 1, i) for i in range(1, k - 2)] + [tuple(range(2 * k - 2, k, -1))]
    fcol = [[tint(col, 1.06)] + [col] * (k - 2) + [tint(col, 1.06)]] + [tint(col, 0.8)] * (k - 3) + [tint(col, 0.55)]
    u, v, du, dv = clay(m.rng)
    uv = [(u + (x / w + 0.5) * du, v + (y + over) / (length + over) * dv) for x, y, _ in shape]
    m.add([*top, *low], faces, "roof", fcol=fcol, uv=[*uv, *uv])


def tile_row(m, line, up, count, paint, over=0.26, length=0.5, lift=0.05, thick=0.11, gap=0.97, tone=0.15, fine=False):
    """A visible row of tiles, each a little different. `line(s)` runs to the right, `up(s)` up the slope."""
    rng = m.rng
    with m.label("eaves"):
        for i in range(count):
            s = (i + 0.5) / count
            e = 0.5 / count
            a, b = line(s - e), line(s + e)
            right = (b - a).normalized()
            q = up(s)
            q = (q - right * q.dot(right)).normalized()
            n = right.cross(q)
            t = rng.uniform(-0.05, 0.05)
            r1, q1 = right * math.cos(t) + q * math.sin(t), q * math.cos(t) - right * math.sin(t)
            p = (a + b) / 2
            col = vary(paint(m.m @ p), rng, tone, 0.5)
            tile(m, p, r1, q1, n, (b - a).length * gap, length, over + rng.uniform(-0.05, 0.06), lift + rng.uniform(-0.03, 0.02), thick, col, fine)


def eave_tiles(m, r, side, y0, y1, paint, width=0.62, over=0.26, length=0.5, fine=False):
    """The row of tiles along the eaves of a saddle roof."""
    a, b = (y0, y1) if side > 0 else (y1, y0)
    tile_row(m, lambda s: r.at(side, a + (b - a) * s, 0.0), lambda s: r.frame(side, a + (b - a) * s, 0.0)[2],
             max(1, round((y1 - y0) / width)), paint, over, length, fine=fine)


def verge_tiles(m, r, side, y, paint, facing=-1, step=0.85, width=0.55, over=0.14, t_end=1.0):
    """Overlapping tiles along a free gable edge, seen from the front as little steps."""
    rng = m.rng
    a, b = r.at(side, y, 0.0), r.at(side, y, t_end)
    count = max(2, round((b - a).length / step))
    with m.label("verge"):
        for i in range(count):
            t0, t1 = t_end * i / count - 0.012, t_end * (i + 1.12) / count
            p, _, _, out = r.frame(side, y, max(t0, 0))
            e, _, _, out1 = r.frame(side, y, min(t1, t_end))
            f = Vector((0, facing, 0))
            c = vary(paint(m.m @ p), rng, 0.2, 0.5)
            h0, h1 = rng.uniform(0.17, 0.22), 0.07
            outer, inner = f * over, -f * width
            v = [p - out * 0.14, p + inner - out * 0.2, p + outer + out * h0, p + inner + out * 0.03, e - out1 * 0.14, e + inner - out1 * 0.2, e + outer + out1 * h1, e + inner + out1 * 0.01]
            faces = [(2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 2, 0), (5, 7, 3, 1)]
            u0, v0, du, dv = clay(rng)
            uv = [(u0, v0), (u0 + du, v0), (u0, v0), (u0 + du, v0), (u0, v0 + dv), (u0 + du, v0 + dv), (u0, v0 + dv), (u0 + du, v0 + dv)]
            if side * facing > 0:
                faces = [tuple(reversed(q)) for q in faces]
            m.add(v, faces, "roof", fcol=[tint(c, 1.05), tint(c, 0.85), tint(c, 0.7), tint(c, 0.5)], uv=uv)


def ridge_tiles(m, points, paint, radius=0.3, length=0.95, up=(0, 0, 1), fall=1.35, mat="roof", tone=0.2):
    """Half-round tiles along a ridge or a hip, each lying over the next one.

    `fall`: how steeply the roof drops to both sides; the tiles reach down to it.
    """
    rng = m.rng
    pts = [Vector(p) for p in points]
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + (b - a).length)

    def on(s):
        s = max(0.0, min(acc[-1], s))
        for i in range(1, len(acc)):
            if s <= acc[i] + 1e-9:
                return pts[i - 1].lerp(pts[i], (s - acc[i - 1]) / max(acc[i] - acc[i - 1], 1e-9))
        return pts[-1]

    count = max(1, round(acc[-1] / length))
    step = acc[-1] / count
    with m.label("ridge"):
        for i in range(count):
            a, b = on(i * step - 0.02), on((i + 1) * step + 0.12)
            t = (b - a).normalized()
            s = Vector(up).cross(t).normalized()
            u = t.cross(s)
            roll = rng.uniform(-0.12, 0.12)
            s, u = s * math.cos(roll) + u * math.sin(roll), u * math.cos(roll) - s * math.sin(roll)
            r0, r1 = radius * rng.uniform(1.08, 1.2), radius * 0.92
            dz = rng.uniform(-0.02, 0.03)
            rings = []
            for c, r in ((a, r0), (b, r1)):
                shape = ((1.0, -fall * 1.02), (0.74, -0.1), (0.0, 0.42), (-0.74, -0.1), (-1.0, -fall * 1.02))
                rings.append([c + s * (x * r) + u * (y * r + dz) for x, y in shape])
            c = vary(paint(m.m @ a), rng, tone, 0.5)
            segs = 4
            k = segs + 1
            faces = [(j, j + 1, k + j + 1, k + j) for j in range(segs)] + [tuple(range(segs, -1, -1))]
            u0, v0, du, dv = clay(rng)
            uv = [(u0 + du * j / segs, v0) for j in range(k)] + [(u0 + du * j / segs, v0 + dv) for j in range(k)]
            m.add([*rings[0], *rings[1]], faces, mat, fcol=[tint(c, 1.1)] * segs + [tint(c, 0.6)], uv=uv)


class Tent:
    """A roof with four slopes over a rectangle (tower roofs, hipped roofs).

    `profile` lists (kx, ky, z) from the eaves to the top: scale of the half sizes and height.
    `bend(z)` moves the axis sideways, for crooked tips.
    """

    def __init__(self, hx, hy, profile, bend=None):
        self.hx, self.hy, self.profile = hx, hy, profile
        self.bend = bend or (lambda z: (0.0, 0.0))
        self.acc = [0.0]
        for a, b in zip(profile, profile[1:]):
            self.acc.append(self.acc[-1] + math.hypot((a[1] - b[1]) * hy, b[2] - a[2]))

    def at(self, side, s, t):
        """Side 0 front, 1 right, 2 back, 3 left; s in [-1, 1] to the right, t in [0, 1] along the slope."""
        d = t * self.acc[-1]
        i = 0
        while i < len(self.profile) - 2 and d > self.acc[i + 1]:
            i += 1
        q = (d - self.acc[i]) / max(self.acc[i + 1] - self.acc[i], 1e-9)
        a, b = self.profile[i], self.profile[i + 1]
        kx, ky, z = (a[j] + (b[j] - a[j]) * q for j in range(3))
        x, y = self.hx * kx, self.hy * ky
        p = [(s * x, -y), (x, s * y), (-s * x, y), (-x, -s * y)][side]
        dx, dy = self.bend(z)
        return Vector((p[0] + dx, p[1] + dy, z))

    def z(self, x, y):
        """Height of the roof above a point."""
        lo, hi = 0.0, 1.0
        for _ in range(20):
            t = (lo + hi) / 2
            a, b = self.at(0, -1, t), self.at(2, -1, t)  # two opposite corners at this height
            if a.x < x < b.x and a.y < y < b.y:
                lo = t
            else:
                hi = t
        return self.at(0, 0, lo).z

    def up(self, side, s, t):
        return (self.at(side, s, min(1, t + 0.02)) - self.at(side, s, max(0, t - 0.02))).normalized()

    def corner(self, side, n=8):
        """The hip to the right of a side, from the eaves to the top."""
        return [self.at(side, 1, i / n) for i in range(n + 1)]


def tent_roof(m, r, paint, cols=2, thick=0.3, soffit=0.9, width=(0.62,) * 4, hips=0.28, hip_step=0.95, under="#6b4a35", steps=None, over=0.26):
    """Skin, eaves, hip tiles and the visible tile row of a `Tent`."""
    under = srgb(under)
    ts = steps or [a / r.acc[-1] for a in r.acc]
    n = cols + 1
    for side in range(4):
        with m.label("roof"):
            grid = [[r.at(side, -1 + 2 * j / cols, t) for j in range(n)] for t in ts]
            half = [(row[-1] - row[0]).length / 2 for row in grid]
            uv = [((-1 + 2 * j / cols) * half[i], ts[i] * r.acc[-1]) for i in range(len(ts)) for j in range(n)]
            faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(ts) - 1) for j in range(cols)]
            m.add([p for row in grid for p in row], faces, "roof", paint, uv=uv)
            edge = grid[0]
            drop = Vector((0, 0, -thick))
            low = [p + drop for p in edge]
            k = 1 - soffit / min(r.hx, r.hy)
            inner = [Vector((p.x * k, p.y * k, p.z + drop.z * 0.6)) for p in edge]
            m.add([*low, *edge], [(j, j + 1, n + j + 1, n + j) for j in range(cols)], "wood", under)
            m.add([*inner, *low], [(j, j + 1, n + j + 1, n + j) for j in range(cols)], "wood", tint(under, 0.8))
        if width and width[side]:
            length = (r.at(side, 1, 0) - r.at(side, -1, 0)).length
            tile_row(m, lambda s: r.at(side, 2 * s - 1, 0), lambda s: r.up(side, 0, 0.02), max(2, round(length / width[side])), paint, over)
        if hips:
            c = r.corner(side)
            out = Vector((1, -1, 0)) if side == 0 else Vector((1, 1, 0)) if side == 1 else Vector((-1, 1, 0)) if side == 2 else Vector((-1, -1, 0))
            ridge_tiles(m, c, paint, hips, hip_step, up=out.normalized() + Vector((0, 0, 0.6)), fall=0.8)


def copper_paint(seed=0, base="#4c9682", pale="#a5dec4", rust="#6f6a4e"):
    """Green copper with pale streaks and brown spots."""
    base, pale, rust = srgb(base), srgb(pale), srgb(rust)

    def f(p):
        a = fbm((p.x * 1.4, p.y * 1.4, p.z * 0.35), 3, 0.6, seed)
        return mix(mix(base, pale, 0.45 + 0.9 * a), rust, 0.5 * max(0.0, fbm(p, 2, 0.9, seed + 4)))

    return f


def copper_hat(m, profile, seams, paint, x=0.0, y=0.0, bend=None, thick=0.2, phase=0.0, hollow=0.93, sides=2):
    """A roof of copper sheets: raised seams run from the eaves [(radius, z), ...] to the tip."""
    bend = bend or (lambda z: (0.0, 0.0))
    n = seams * sides
    rows = profile[:-1] if profile[-1][0] < 1e-3 else profile

    def point(r, z, j):
        dx, dy = bend(z)
        a = phase + 2 * PI * j / n
        k = r * (1.0 if j % sides == 0 else hollow)
        return Vector((x + dx + math.cos(a) * k, y + dy + math.sin(a) * k, z))

    with m.label("roof"):
        verts = [point(r, z, j) for r, z in rows for j in range(n)]
        base = [paint(m.m @ v) for v in verts]
        faces, fcol = [], []
        for i in range(len(rows) - 1):
            for j in range(n):
                k = (j + 1) % n
                f = (i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j)
                tone = random.Random(i * 31 + j // sides * 7).uniform(0.84, 1.12)  # one tone per sheet
                faces.append(f)
                fcol.append([tint(base[v], tone * (1.12 if v % n % sides == 0 else 0.92)) for v in f])
        if len(rows) < len(profile):
            verts.append(point(0, profile[-1][1], 0))
            i = len(rows) - 1
            for j in range(n):
                f = (i * n + j, i * n + (j + 1) % n)
                faces.append((*f, len(verts) - 1))
                fcol.append([base[f[0]], base[f[1]], tint(base[f[0]], 1.15)])
        m.add(verts, faces, "metal", fcol=fcol)
        r, z = profile[0]
        dark = tint(paint(m.m @ Vector((x, y, z))), 0.5)
        edge = [point(r, z, j) for j in range(n)]
        inner = [Vector((x + (p.x - x) * 0.72, y + (p.y - y) * 0.72, z - thick * 0.5)) for p in edge]
        m.loops([inner, [p - Vector((0, 0, thick)) for p in edge], edge], "metal", None, strips=[tint(dark, 0.6), dark])

def cone_roof(m, profile, segments, paint, x=0.0, y=0.0, tiles=0, bend=None, thick=0.22, under="#6b4a35", mat="roof", phase=0.0):
    """A round roof from [(radius, z), ...], eaves first, tip last; `bend(z)` crooks the tip."""
    bend = bend or (lambda z: (0.0, 0.0))
    under = srgb(under)

    def point(r, z, a):
        dx, dy = bend(z)
        return Vector((x + dx + math.cos(a) * r, y + dy + math.sin(a) * r, z))

    big = profile[0][0]
    acc = [0.0]
    for a, b in zip(profile, profile[1:]):
        acc.append(acc[-1] + math.hypot(a[0] - b[0], a[1] - b[1]))
    ang = [phase + 2 * PI * j / segments for j in range(segments)]
    with m.label("roof"):
        verts, faces, fuv = [], [], []
        rows = profile[:-1] if profile[-1][0] < 1e-3 else profile
        for r, z in rows:
            verts += [point(r, z, a) for a in ang]
        step = 2 * PI * big / segments
        n = segments
        for i in range(len(rows) - 1):
            for j in range(n):
                k = (j + 1) % n
                faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
                fuv.append([(j * step, acc[i]), ((j + 1) * step, acc[i]), ((j + 1) * step, acc[i + 1]), (j * step, acc[i + 1])])
        if len(rows) < len(profile):
            verts.append(point(0, profile[-1][1], 0))
            i = len(rows) - 1
            for j in range(n):
                faces.append((i * n + j, i * n + (j + 1) % n, len(verts) - 1))
                fuv.append([(j * step, acc[i]), ((j + 1) * step, acc[i]), ((j + 0.5) * step, acc[-1])])
        m.add(verts, faces, mat, paint, fuv=fuv)
        r, z = profile[0]
        rings = [[point(r - 0.75, z - thick * 0.7, a) for a in ang], [point(r, z - thick, a) for a in ang], [point(r, z, a) for a in ang]]
        m.loops(rings, "wood", None, strips=[tint(under, 0.75), under])
    if tiles:
        r1, z1 = profile[1]
        slope = lambda s: (point(r1, z1, phase + 2 * PI * s) - point(r, z, phase + 2 * PI * s)).normalized()
        tile_row(m, lambda s: point(r, z, phase + 2 * PI * s), slope, tiles, paint, over=0.22, length=0.45)

def ridge_line(r, y0=None, y1=None, n=8, lift=0.02):
    y0, y1 = r.y0 if y0 is None else y0, r.y1 if y1 is None else y1
    return [r.at(1, y0 + (y1 - y0) * i / n, 1.0) + Vector((0, 0, lift)) for i in range(n + 1)]


# ----------------------------------------------------------------------------------- dormers


def _dormer_place(r, side, y, t):
    """Where a dormer stands, which way it looks and how steep the roof is behind it."""
    p = r.at(side, y, t)
    q = r.at(side, y, min(1.0, t + 0.3))
    slope = math.atan2(q.z - p.z, math.hypot(q.x - p.x, q.y - p.y))
    return p, side * PI / 2, slope


def dormer(m, r, side, y, t, w=1.9, h=1.7, paint=None, plaster=(0.8, 0.7, 0.6), style="gable", light="lit", frame="#efe2c8", sash="#f3ead6",
           rise=None, shape="rect", extra=None, finial="ball", trim="#efe2c8", bars=(1, (0.62,)), sink=0.35):
    """A dormer window standing on the slope at (y, t), facing away from the ridge."""
    rise = w * 0.52 if rise is None else rise
    p, rz, slope = _dormer_place(r, side, y, t)
    trim_c = srgb(trim)
    over = 0.24
    deep = (h + rise) / math.tan(slope * 0.94) + 0.5
    with m.at(p.x, p.y, p.z, rz=rz), m.label("dormers"):
        a = w / 2
        if style == "gable":
            outline = [(-a, -sink), (a, -sink), (a, h), (0, h + rise), (-a, h)]
        else:
            arc = opening(w + 2 * over, h + rise + 0.2, "segment", 6, rise)[2:]
            top = [(max(-a, min(a, x)), z) for x, z in offset(arc, -0.1, False)]
            outline = [(-a, -sink), (a, -sink), *top]
        hole = window(m, 0, 0.26, w * 0.58, h * 0.86, shape, light, frame, sash, bars, extra=extra, fw=0.16, fd=0.1, jitter=0.02)
        wall(m, outline, [hole], "plaster", plaster, grid=0)
        for s in (-1, 1):
            q = [(s * a, 0, -sink), (s * a, deep * 0.8, -sink), (s * a, deep * 0.8, h), (s * a, 0, h)]
            m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "plaster", plaster)
        small = random.Random(int(abs(p.x * 91 + p.y * 37)))
        if style == "gable":
            ridge = h + rise + 0.16
            e = a + over
            ez = h - over * rise / a + 0.04
            for s in (-1, 1):
                rows = []
                for q in (0.0, 0.45, 1.0):
                    x = s * e * (1 - q)
                    z = ez + (ridge - ez) * (q - 0.07 * math.sin(PI * q))
                    rows.append([(x, yy, z - (0.07 * q if k == 1 else 0) + small.uniform(-0.02, 0.02)) for k, yy in enumerate((-over, deep * 0.45, deep))])
                verts = [v for row in rows for v in row]
                length = math.hypot(e, ridge - ez)
                uv = [(yy * s, q * length) for q in (0.0, 0.45, 1.0) for yy in (0, deep * 0.45, deep)]
                faces = [(i * 3 + j, i * 3 + j + 1, (i + 1) * 3 + j + 1, (i + 1) * 3 + j) for i in range(2) for j in range(2)]
                if s < 0:
                    faces = [tuple(reversed(f)) for f in faces]
                m.add(verts, faces, "roof", paint, uv=uv)
                th = 0.15
                line = [rows[0][0], rows[1][0], rows[2][0]]
                v = [(x, yy, z - th) for x, yy, z in line] + line + [(x, 0.05, z - th) for x, yy, z in line]
                f = [(0, 1, 4, 3), (1, 2, 5, 4), (6, 7, 1, 0), (7, 8, 2, 1)]
                m.add(v, f if s < 0 else [tuple(reversed(q)) for q in f], "wood", fcol=[trim_c, trim_c, tint(trim_c, 0.5), tint(trim_c, 0.5)])
                ev = [(x, yy, z - th) for x, yy, z in rows[0]] + rows[0] + [(x - s * over, yy, z - th + over * (ridge - ez) / e * 0.86) for x, yy, z in rows[0]]
                f = [(0, 1, 4, 3), (1, 2, 5, 4), (6, 7, 1, 0), (7, 8, 2, 1)]
                m.add(ev, f if s > 0 else [tuple(reversed(q)) for q in f], "wood", tint(trim_c, 0.62))
            ridge_tiles(m, [(0, -over - 0.05, ridge), (0, deep * 0.45, ridge - 0.07), (0, deep * 0.86, ridge)], paint, 0.17, 0.8, fall=1.1)
            if finial == "ball":
                m.lathe([(0.07, ridge), (0.05, ridge + 0.22), (0.13, ridge + 0.36), (0.0, ridge + 0.62)], 5, "gold", srgb("#ffc552"), y=-over + 0.1)
        else:
            rows = [[(x, yy, z) for x, z in arc] for yy in (-over, deep * 0.5, deep)]
            n = len(arc)
            verts = [v for row in rows for v in row]
            acc = [0.0]
            for q0, q1 in zip(arc, arc[1:]):
                acc.append(acc[-1] + math.hypot(q1[0] - q0[0], q1[1] - q0[1]))
            # On a barrel the tiles run from the crown down to both sides.
            uv = [(yy, abs(k - acc[-1] / 2)) for yy in (0, deep * 0.5, deep) for k in acc]
            faces = [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(2) for j in range(n - 1)]
            m.add(verts, faces, "roof", paint, uv=uv)
            low = offset(arc, -0.16, False)
            v = [(x, -over, z) for x, z in low] + [(x, -over, z) for x, z in arc] + [(x, 0.05, z) for x, z in low]
            f = [(j, n + j, n + j + 1, j + 1) for j in range(n - 1)] + [(2 * n + j, j, j + 1, 2 * n + j + 1) for j in range(n - 1)]
            m.add(v, f, "wood", fcol=[trim_c] * (n - 1) + [tint(trim_c, 0.5)] * (n - 1))
            for (x, z), (x1, z1), s in ((arc[0], low[0], 1), (arc[-1], low[-1], -1)):  # under the eaves
                q = [(p, yy, r_) for p, r_ in ((x, z), (x1, z1), (s * a * 0.96, z1)) for yy in (-over, deep)]
                f = [(0, 2, 3, 1), (2, 4, 5, 3)]
                m.add(q, f if s > 0 else [tuple(reversed(c)) for c in f], "wood", tint(trim_c, 0.6))


def eyebrow(m, r, side, y, t, w=4.2, h=1.1, paint=None, light="lit", bars=4, frame="#8a5a3c"):
    """An eyebrow dormer: the roof lifts like a sleepy eyelid over a half-moon window."""
    p, rz, slope = _dormer_place(r, side, y, t)
    slope *= 0.96
    n = 10
    xs = [-w / 2 + w * i / n for i in range(n + 1)]
    lid = lambda x: h * (0.5 + 0.5 * math.cos(2 * PI * x / w)) ** 0.9
    skin = lambda x: lid(x) + 0.02 + 0.1 * lid(x) / h
    frame = srgb(frame)
    with m.at(p.x, p.y, p.z, rz=rz), m.label("dormers"):
        over = 0.32
        rows = []
        for q in (0.0, 0.5, 1.0):
            row = []
            for x in xs:
                front = -over * lid(x) / h
                back = skin(x) / math.tan(slope) + 0.3
                row.append((x, front + (back - front) * q, skin(x) + 0.3 * q * (1 - q) * lid(x) / h))
            rows.append(row)
        k = n + 1
        faces = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(2) for j in range(n)]
        uv = [(x, v[1] / math.cos(slope)) for row in rows for x, v in zip(xs, row)]
        m.add([v for row in rows for v in row], faces, "roof", paint, uv=uv)
        # The lid ends in a thick rounded lip of clay; below it lies the shadow of the eaves.
        clay_ = [tint(paint(m.m @ Vector(v)), 1.25) for v in rows[0]]
        lip = [rows[0], [(x, yy - 0.09, z - 0.02) for x, yy, z in rows[0]], [(x, yy - 0.1, z - 0.13) for x, yy, z in rows[0]], [(x, yy, z - 0.2) for x, yy, z in rows[0]], [(x, 0.3, z - 0.2) for x, yy, z in rows[0]]]
        shades = (1.0, 1.15, 0.9, 0.5, 0.3)
        cols = [tint(c, s) for s in shades for c in clay_]
        u0, v0, du, dv = clay(m.rng)
        uv = [(u0 + du * (j % 3) / 3, v0 + dv * i / 4) for i in range(5) for j in range(k)]
        m.add([v for row in lip for v in row], [((i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1, i * k + j) for i in range(4) for j in range(n)], "roof", cols, uv=uv)
        glass = [(x, lid(x) - 0.1) for x in xs if lid(x) > 0.16]
        outline = [(glass[0][0], -0.05), (glass[-1][0], -0.05), *reversed(glass)]
        pane(m, outline, 0.24, light, m.rng, glow_at=(0, h * 0.2))
        for i in range(bars):
            x = glass[0][0] + (glass[-1][0] - glass[0][0]) * (i + 1) / (bars + 1)
            bar(m, x, -0.05, x, lid(x), 0.22, 0.05, 0.08, "wood", frame)
        a = w * 0.4
        m.sweep([(-a, 0.24, -0.08), (a, 0.24, -0.08)], [(0, -0.22), (0.3, -0.14), (0.32, -0.02), (0, 0.06)], "wood", tint(frame, 1.2))

# ---------------------------------------------------------------------------------- chimneys


def _square(w, d, c, z, x=0.0, y=0.0, a=0.0):
    """A square ring with cut corners, counter-clockwise from above."""
    p, q = w / 2, d / 2
    pts = [(-p + c, -q), (p - c, -q), (p, -q + c), (p, q - c), (p - c, q), (-p + c, q), (-p, q - c), (-p, -q + c)]
    ca, sa = math.cos(a), math.sin(a)
    return [(x + u * ca - v * sa, y + u * sa + v * ca, z) for u, v in pts]


def chimney(m, x, y, z0, h, w=1.1, d=1.1, style="pots", body="#c98f6e", cap="#d8cbb8", mat="plaster", paint=None, lean=(0.08, 0.05), twist=0.12, roof=None, bent=0.1):
    """A crooked chimney from z0 up by h. Styles: pots, roofed (a little roof on arches), hood."""
    rng = m.rng
    body_c, cap_c = srgb(body), srgb(cap)
    c = min(w, d) * 0.12
    soot = srgb("#2b2230")

    def wall_col(p):
        q = (p.z - (m.m @ Vector((0, 0, z0))).z) / h
        k = fbm(p, 2, 0.8, 3)
        return mix(tint(body_c, 0.95 + 0.25 * k), soot, 0.35 * smoothstep(0.75, 1.05, q))

    def ring(q, k=1.0, extra=0.0):
        px = x + lean[0] * h * q + bent * math.sin(q * 5.0)
        py = y + lean[1] * h * q
        return _square(w * k + extra, d * k + extra, c, z0 + h * q, px, py, twist * q)

    with m.label("chimneys"):
        top = 0.8 if style != "roofed" else 0.62
        rings = [ring(0.0, 1.12), ring(0.4, 0.98), ring(top - 0.08, 0.94), ring(top, 0.94, 0.26)]
        m.loops(rings, mat, paint or wall_col)
        slab = [ring(top, 0.94, 0.26), ring(top + 0.03, 0.94, 0.44), ring(top + 0.09, 0.94, 0.3)]
        m.loops(slab, "plaster", lambda p: vary(cap_c, rng, 0.06), cap1=True)
        centre = Vector((0, 0, 0))
        for p in ring(top + 0.09):
            centre += Vector(p) / 8
        if style == "pots":
            count = 2 if w > 0.9 or d > 0.9 else 1
            for i in range(count):
                o = (i - (count - 1) / 2) * max(w, d) * 0.46
                dx, dy = (o, 0) if w >= d else (0, o)
                k = h * 0.17 * rng.uniform(0.85, 1.2)
                r = min(w, d) * 0.2
                clay = vary(srgb("#c4623f"), rng, 0.15)
                with m.at(centre.x + dx, centre.y + dy, centre.z - 0.03, rx=rng.uniform(-0.1, 0.1), ry=rng.uniform(-0.1, 0.1)):
                    m.lathe([(r * 1.1, 0), (r * 0.86, k * 0.7), (r * 1.15, k * 0.9), (r * 0.95, k)], 6, "plaster", clay)
                    m.lathe([(r * 0.95, k), (0, k * 0.72)], 6, "plaster", soot)
        elif style == "roofed":
            a, b = w * 0.5, d * 0.5
            hh = h * 0.2
            with m.at(centre.x, centre.y, centre.z - 0.02, rz=twist):
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        m.box((w * 0.2, d * 0.2, hh), (sx * a * 0.78, sy * b * 0.78, hh / 2), mat, wall_col, skip="d")
                m.box((w * 0.5, d * 0.5, hh), (0, 0, hh / 2), mat, soot, skip="d")
                rt = roof or tile_paint("#c9603f", 3, 0, 1)
                e, top_z = a + 0.24, hh + w * 0.55
                for s in (-1, 1):
                    v = [(s * e, -b - 0.2, hh - 0.04), (s * e, b + 0.2, hh - 0.04), (0, b + 0.2, top_z), (0, -b - 0.2, top_z)]
                    lo = [(px, py, pz - 0.12) for px, py, pz in v]
                    f = [(0, 1, 2, 3), (4, 5, 1, 0), (4, 0, 3, 7), (5, 6, 2, 1), (7, 6, 5, 4)]
                    m.add([*v, *lo], f if s > 0 else [tuple(reversed(q)) for q in f], "roof", rt)
                m.beam((0, -b - 0.26, top_z - 0.06), (0, b + 0.26, top_z - 0.06), 0.26, 0.36, "roof", tint(rt(m.m @ Vector((0, 0, top_z))), 1.2), chamfer=0.45, half=True)
        elif style == "hood":
            r = min(w, d) * 0.42
            with m.at(centre.x, centre.y, centre.z - 0.03):
                iron = srgb("#5d5a6e")
                m.lathe([(r * 0.8, 0), (r * 0.72, h * 0.12)], 8, "metal", iron)
                m.lathe([(r * 1.35, h * 0.12), (r * 0.6, h * 0.19), (0, h * 0.24)], 8, "metal", tint(iron, 1.3))
                m.lathe([(0, h * 0.125), (r * 1.35, h * 0.12)], 8, "metal", tint(iron, 0.4))
    return centre


def lantern(m, x, y, z, s=0.5, chain=0.4, light="#ffc163", iron="#3c3a4c"):
    """A little square lantern hanging from (x, y, z) on a chain."""
    iron = srgb(iron)
    with m.at(x, y, z), m.label("lanterns"):
        if chain:
            m.tube([(0, 0, 0), (0, 0, -chain)], 0.03, 3, "metal", iron)
        ring = lambda k, zz: [(-s * k, -s * k, zz), (s * k, -s * k, zz), (s * k, s * k, zz), (-s * k, s * k, zz)]
        z0 = -chain
        m.loops([ring(0.62, z0 - s * 0.62), ring(0.1, z0)], "metal", tint(iron, 1.4), cap0=True, cap1=True)
        m.loops([ring(0.34, z0 - s * 1.9), ring(0.48, z0 - s * 0.62)], "glow", [srgb("#ff9a3c")] * 4 + [srgb(light)] * 4)
        m.loops([ring(0.2, z0 - s * 2.1), ring(0.42, z0 - s * 1.9)], "metal", iron, cap0=True, cap1=True)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            e, o = s * 0.16, s * 0.03
            lo, hi, zl, zh = s * 0.34 + o, s * 0.48 + o, z0 - s * 1.9, z0 - s * 0.6
            v = [(a * (lo - e), b * lo, zl), (a * lo, b * lo, zl), (a * lo, b * (lo - e), zl), (a * (hi - e), b * hi, zh), (a * hi, b * hi, zh), (a * hi, b * (hi - e), zh)]
            f = [(0, 1, 4, 3), (1, 2, 5, 4)]
            m.add(v, f if a * b < 0 else [tuple(reversed(q)) for q in f], "metal", iron)


def chimney_on(m, r, x, y, top, w=1.1, d=1.1, **kwargs):
    """A chimney standing in a roof; `top` is its height above the tiles."""
    a = max(w, d) * 0.62
    low = min(r.z(x + i * a, y + j * a) for i in (-1, 0, 1) for j in (-1, 0, 1)) - 0.25
    return chimney(m, x, y, low, r.z(x, y) + top - low, w, d, **kwargs)


# ------------------------------------------------------------------------------------ gables


def mirror(right):
    """Completes a half outline (from the right eave to the middle) with its mirror image."""
    left = [(-x, z) for x, z in reversed(right) if abs(x) > 1e-6]
    return list(right) + left


def coping(m, outline, thick, col, mat="plaster", out=0.16, lip=0.1, closed=False):
    """The moulding that covers the top of a gable wall of depth `thick` (front plane y = 0)."""
    prof = [(-0.1, -thick), (out * 0.7, -thick - lip), (out, -thick * 0.5), (out * 0.7, lip), (-0.1, 0.0)]
    with m.label("gable"):
        m.sweep([(x, 0, z) for x, z in outline], prof, mat, col, normal=(0, -1, 0), closed=closed)


def scroll(m, x, z, r, thick, col, side=1, mat="plaster", turns=1.4, y=-0.14, steps=6):
    """The curl of a volute: a drum with a raised spiral and a button."""
    n = 10
    with m.at(x, 0, z), m.label("gable"):
        ring = lambda k, yy: [(math.cos(2 * PI * i / n) * r * k, yy, math.sin(2 * PI * i / n) * r * k) for i in range(n)]
        m.loops([ring(1.0, thick + 0.08), ring(1.0, y), ring(0.84, y - 0.09)], mat, None, strips=[col, tint(col, 1.08)], cap0=True)
        m.fan((0, y - 0.02, 0), ring(0.84, y - 0.09), mat, tint(col, 0.8), tip_col=tint(col, 0.6))
        pts = []
        for i in range(steps + 1):
            q = i / steps
            a = side * (q * turns * 2 * PI) + PI / 2
            pts.append((math.cos(a) * r * (0.8 - 0.62 * q), math.sin(a) * r * (0.8 - 0.62 * q)))
        for a, b in zip(pts, pts[1:]):
            bar(m, a[0], a[1], b[0], b[1], y - 0.03, r * 0.1, 0.12, mat, tint(col, 1.12))
        with m.at(0, y - 0.02, 0, rx=PI / 2):
            m.lathe([(r * 0.26, 0), (0, 0.16)], 5, mat, tint(col, 1.15))

def finial(m, x, y, z, h, kind="ball", col="#eadcc2", mat="plaster", sides=7):
    """Ornaments for gable tops: ball, obelisk, urn, gold star."""
    c = srgb(col)
    with m.at(x, y, z), m.label("gable"):
        if kind == "ball":
            r = h * 0.3
            m.lathe([(r * 0.9, 0), (r * 0.42, h * 0.28), (r, h * 0.52), (r * 0.86, h * 0.82), (0, h)], sides, mat, c)
        elif kind == "obelisk":
            a = h * 0.17
            ring = lambda k, zz: [(-a * k, -a * k, zz), (a * k, -a * k, zz), (a * k, a * k, zz), (-a * k, a * k, zz)]
            m.loops([ring(1.3, 0), ring(1.15, h * 0.2), ring(0.85, h * 0.22), ring(0.3, h * 0.86)], mat, c)
            m.lathe([(0, h * 0.8), (h * 0.1, h * 0.91), (0, h * 1.02)], 4, "gold", srgb("#f0b84a"))
        elif kind == "urn":
            r = h * 0.27
            m.lathe([(r * 0.85, 0), (r * 0.36, h * 0.2), (r, h * 0.56), (r * 1.05, h * 0.66), (r * 0.6, h * 0.76), (0, h)], 8, mat, c)
        elif kind == "star":
            gold = srgb("#ffc552")
            m.lathe([(0.05, 0), (0.04, h * 0.45)], 5, "gold", gold)
            star(m, 0, 0, h * 0.68, h * 0.34, 0.12, gold)


def star(m, x, y, z, r, thick, col, points=5, mat="gold", inner=0.45, phase=PI / 2, back=True):
    """A raised star facing -Y and, with `back`, +Y."""
    n = points * 2
    ring = [(x + math.cos(phase + PI * i / points) * r * (1 if i % 2 == 0 else inner), y, z + math.sin(phase + PI * i / points) * r * (1 if i % 2 == 0 else inner)) for i in range(n)]
    m.fan((x, y - thick, z), ring, mat, col)
    if back:
        m.fan((x, y + thick, z), ring[::-1], mat, col)

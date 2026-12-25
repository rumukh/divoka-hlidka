"""Level 4, the Storm Palace: public/models/storm.glb.

    blender.exe --background --factory-startup --python tools/blender/storm.py -- [names] [--draft] [--no-render] [--hero]

Without names all assets are built, rendered and exported. With names only those are rendered and
nothing is exported.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

TAU = 2 * math.pi

# Palette, sRGB
GLASS_HOT = srgb("#ff4a24")
GLASS_RED = srgb("#cc1022")
GLASS_DEEP = srgb("#850a20")
GLASS_WINE = srgb("#520a26")
IRON = srgb("#544a68")
IRON_LIGHT = srgb("#8c80a8")
BRASS = srgb("#eebb55")
BRASS_LIGHT = srgb("#ffe49a")
BRASS_DARK = srgb("#c08838")
WINE = srgb("#8a1a40")
WINE_LIGHT = srgb("#c22f5c")
WINE_DARK = srgb("#4d0f28")
PINK = srgb("#e3b3ae")
PINK_LIGHT = srgb("#f5d9c8")
CREAM = srgb("#f4e3c4")
PLUM = srgb("#7d3350")
PLUM_LIGHT = srgb("#a54a66")
WOOD = srgb("#8a5a3e")
WOOD_DARK = srgb("#5f3a2c")
WARM = srgb("#ffd58a")
EMBER = srgb("#ff9a3c")


# --------------------------------------------------------------------------------- mesh kit


def T(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def R(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 4, axis)


def S(x, y=None, z=None):
    return Matrix.Diagonal((x, x if y is None else y, x if z is None else z, 1))


def wobble(p, amount=0.12, scale=0.35, seed=0.0):
    return 1 + amount * fbm(p, 3, scale, seed)


def shade(color, amount=0.12, scale=0.35, seed=0.0):
    """A colour function: `color` with soft irregular light and dark."""
    return lambda p, n, q: tuple(c * wobble(p, amount, scale, seed) for c in color)


def brass(p, n, q):
    """Brass: bright on top, brown below, a little tarnished."""
    k = 0.5 + 0.5 * n.z
    c = mix(BRASS_DARK, BRASS, smoothstep(0.0, 0.55, k))
    c = mix(c, BRASS_LIGHT, 0.6 * smoothstep(0.6, 1.0, k))
    return tuple(x * wobble(p, 0.16, 0.9, 3) for x in c)


def iron(p, n, q):
    c = mix(IRON, IRON_LIGHT, smoothstep(-0.2, 1.0, n.z))
    return tuple(x * wobble(p, 0.15, 0.6, 4) for x in c)


class Round(tuple):
    """A part that is round by nature: edges up to 75 degrees are shaded smooth."""


class Kit:
    """Collects parts with material, colour and UV per corner and makes one mesh of them."""

    def __init__(self):
        self.v, self.f, self.m, self.c, self.u, self.s = [], [], [], [], [], []

    def add(self, part, mat, color, at=None, uv=None, sheet=False, tone=None, angle=None):
        """`part` = (verts, faces). `color`: RGB or f(world position, normal, local position).

        Solids and bulging shells are turned so that their faces look outwards (the game culls back
        faces); a flat `sheet` keeps its winding: anticlockwise seen from the front.
        """
        verts, faces = part
        local = [Vector(v) for v in verts]
        world = [at @ v for v in local] if at else local
        flip = False
        if not sheet:
            middle = sum(world, Vector()) / len(world)
            volume = 0.0
            for f in faces:
                a = world[f[0]] - middle
                for i in range(1, len(f) - 1):
                    volume += a.dot((world[f[i]] - middle).cross(world[f[i + 1]] - middle))
            flip = volume < 0
        elif at and at.determinant() < 0:
            flip = True
        base = len(self.v)
        self.v.extend(world)
        angle = angle or (76 if isinstance(part, Round) else 60 if sheet else 42)
        self.s.extend([math.cos(math.radians(angle))] * len(faces))
        normals = [Vector() for _ in world]
        flats = []
        for f in faces:
            n = Vector()
            for i in range(len(f)):
                a, b = world[f[i]], world[f[(i + 1) % len(f)]]
                n += a.cross(b)
            if flip:
                n = -n
            n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
            flats.append(n)
            for i in f:
                normals[i] += n
        normals = [n.normalized() if n.length > 1e-9 else Vector((0, 0, 1)) for n in normals]
        for fi, f in enumerate(faces):
            n = flats[fi]
            order = list(range(len(f)))
            if flip:
                order.reverse()
            self.f.append([base + f[i] for i in order])
            self.m.append(mat)
            ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
            for i in order:
                p = world[f[i]]
                c = color(p, normals[f[i]] if len(f) < 6 else n, local[f[i]]) if callable(color) else color
                self.c.append(tuple(x * tone(fi) for x in c) if tone else c)
                if callable(uv):
                    self.u.append(uv(local[f[i]], n))
                elif uv and fi < len(uv):
                    self.u.append(uv[fi][i])
                elif az >= ax and az >= ay:
                    self.u.append((p.x, p.y))
                elif ax >= ay:
                    self.u.append((p.y, p.z))
                else:
                    self.u.append((p.x, p.z))
        return self

    def merge(self, other, at=None):
        base = len(self.v)
        self.v.extend([at @ v for v in other.v] if at else other.v)
        self.f.extend([[i + base for i in f] for f in other.f])
        self.m.extend(other.m)
        self.c.extend(other.c)
        self.u.extend(other.u)
        self.s.extend(other.s)
        return self

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def build(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in self.v], [], self.f)
        order = sorted(set(self.m))
        for m in order:
            mesh.materials.append(material(m))
        mesh.polygons.foreach_set("material_index", [order.index(m) for m in self.m])
        mesh.polygons.foreach_set("use_smooth", [True] * len(self.f))
        layer = mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
        layer.data.foreach_set("color", [x for c in self.c for x in (c[0], c[1], c[2], 1.0)])
        mesh.color_attributes.active_color = layer
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", [x for c in self.u for x in c])
        mesh.update(calc_edges=True)
        # Hard edges where the angle is larger than the parts allow.
        sides = {}
        for poly in mesh.polygons:
            for key in poly.edge_keys:
                sides.setdefault(key, []).append(poly.index)
        sharp = []
        for edge in mesh.edges:
            faces = sides.get(edge.key, ())
            sharp.append(len(faces) == 2 and mesh.polygons[faces[0]].normal.dot(mesh.polygons[faces[1]].normal) < max(self.s[faces[0]], self.s[faces[1]]))
        mesh.edges.foreach_set("use_edge_sharp", sharp)
        mesh.update()
        return link(bpy.data.objects.new(name, mesh))


# ------------------------------------------------------------------------------ part shapes


def loft(rings, cap0=True, cap1=True, closed=True):
    """Skins rings of equal length; a ring with one point becomes a tip."""
    verts, faces, starts = [], [], []
    for ring in rings:
        starts.append(len(verts))
        verts.extend(ring)
    for i in range(len(rings) - 1):
        a, b, na, nb = starts[i], starts[i + 1], len(rings[i]), len(rings[i + 1])
        n = max(na, nb)
        for s in range(n if closed else n - 1):
            t = (s + 1) % n
            if na == 1:
                faces.append((a, b + t, b + s))
            elif nb == 1:
                faces.append((a + s, a + t, b))
            else:
                faces.append((a + s, a + t, b + t, b + s))
    if closed and cap0 and len(rings[0]) > 2:
        faces.append(tuple(reversed(range(starts[0], starts[0] + len(rings[0])))))
    if closed and cap1 and len(rings[-1]) > 2:
        faces.append(tuple(range(starts[-1], starts[-1] + len(rings[-1]))))
    return verts, faces


def spin(profile, n=12, sx=1.0, sy=1.0, cap0=True, cap1=True, bend=None, turn=0.0):
    """Lathe around Z; [(radius, z), ...]. `bend(p)` may move points."""
    rings = []
    for r, z in profile:
        if r < 1e-4:
            ring = [Vector((0, 0, z))]
        else:
            ring = [
                Vector((r * sx * math.cos(TAU * (s + turn) / n), r * sy * math.sin(TAU * (s + turn) / n), z)) for s in range(n)
            ]
        rings.append([bend(p) for p in ring] if bend else ring)
    return Round(loft(rings, cap0, cap1))


def spin_uv(profile, n, around, up=1.0):
    """UVs for `spin` without caps: U around (total width `around`), V along the profile."""
    uv, v = [], 0.0
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        w = v + math.hypot(r1 - r0, z1 - z0) * up
        for s in range(n):
            u0, u1 = around * s / n, around * (s + 1) / n
            if r0 < 1e-4:
                uv.append([((u0 + u1) / 2, v), (u1, w), (u0, w)])
            elif r1 < 1e-4:
                uv.append([(u0, v), (u1, v), ((u0 + u1) / 2, w)])
            else:
                uv.append([(u0, v), (u1, v), (u1, w), (u0, w)])
        v = w
    return uv


def pipe(points, radii, n=6, cap=True, flat=1.0, closed=False):
    """Tube along points. `closed`: a ring."""
    points = [Vector(p) for p in points]
    count = len(points)
    get = (lambda i: radii[i]) if hasattr(radii, "__len__") else (lambda i: radii)
    tangents = []
    for i in range(count):
        a = points[(i - 1) % count] if closed or i else points[i]
        b = points[(i + 1) % count] if closed or i < count - 1 else points[i]
        tangents.append((b - a).normalized())
    side = tangents[0].orthogonal().normalized()
    if closed:  # planar rings: start with the plane normal, so that the ends meet
        normal = Vector()
        for i in range(count):
            normal += points[i].cross(points[(i + 1) % count])
        side = normal.normalized()
    fixed = side.copy() if closed else None
    rings = []
    for p, t, i in zip(points, tangents, range(count)):
        side = fixed.copy() if closed else side
        side = (side - t * side.dot(t)).normalized()
        up = t.cross(side)
        r = get(i)
        if r < 1e-4:
            rings.append([p])
        else:
            rings.append([p + (side * math.cos(TAU * s / n) * flat + up * math.sin(TAU * s / n)) * r for s in range(n)])
    if not closed:
        return Round(loft(rings, cap, cap))
    verts, faces = loft(rings, False, False)
    last = (count - 1) * n
    for s in range(n):
        t = (s + 1) % n
        faces.append((last + s, last + t, t, s))
    return Round((verts, faces))


def box(x, y, z, bevel=0.0, taper=1.0):
    """Centred box; `taper` scales the top."""
    if not bevel:
        verts = [
            (sx * x / 2 * (taper if sz > 0 else 1), sy * y / 2 * (taper if sz > 0 else 1), sz * z / 2)
            for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)
        ]
        faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
        return verts, faces
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * x * k, v.co.y * y * k, v.co.z * z))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES")
    bm.verts.index_update()
    part = [v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return part


def ball(r=1.0, n=8, m=5, sx=1.0, sy=1.0, sz=1.0):
    profile = [(r * math.sin(math.pi * i / m), -r * math.cos(math.pi * i / m) * sz) for i in range(m + 1)]
    profile[0], profile[-1] = (0, profile[0][1]), (0, profile[-1][1])
    return spin(profile, n, sx, sy)


def slab(outline, depth, bevel=0.0, back=True):
    """Extrudes an outline [(x, z), ...] (anticlockwise seen from -Y) from y = 0 to y = -depth."""
    n = len(outline)
    rings = [[Vector((x, 0, z)) for x, z in outline]]
    if bevel:
        inner = inset(outline, bevel)
        rings.append([Vector((x, -(depth - bevel), z)) for x, z in outline])
        rings.append([Vector((x, -depth, z)) for x, z in inner])
    else:
        rings.append([Vector((x, -depth, z)) for x, z in outline])
    return loft(rings, back, True) if n > 2 else None


def inset(outline, d):
    """Moves every edge of a closed outline inwards by d."""
    n = len(outline)
    area = sum(outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1] for i in range(n))
    sign = 1 if area > 0 else -1
    out = []
    for i in range(n):
        p, a, b = Vector(outline[i]), Vector(outline[i - 1]), Vector(outline[(i + 1) % n])
        e, f = (p - a).normalized(), (b - p).normalized()
        n1, n2 = Vector((-e.y, e.x)) * sign, Vector((-f.y, f.x)) * sign
        m = n1 + n2
        m = m.normalized() if m.length > 1e-6 else n1
        k = min(1 / max(m.dot(n1), 0.35), 2.2)
        q = p + m * d * k
        out.append((q.x, q.y))
    return out


def arch(w, h, steps=5):
    """Outline of a round-arched opening, base centre at the origin."""
    r = w / 2
    pts = [(-r, 0), (r, 0)]
    pts += [(r * math.cos(math.pi * i / steps), h - r + r * math.sin(math.pi * i / steps)) for i in range(steps + 1)]
    return pts


def oval(rx, rz, n=14):
    return [(rx * math.cos(TAU * i / n), rz * math.sin(TAU * i / n)) for i in range(n)]


def smooth_table(table, u):
    """Monotone-looking interpolation of [(u, value), ...] (Catmull-Rom)."""
    for i in range(len(table) - 1):
        (a, va), (b, vb) = table[i], table[i + 1]
        if u <= b or i == len(table) - 2:
            t = max(0.0, min(1.0, (u - a) / (b - a)))
            pa = table[i - 1] if i else (2 * a - b, 2 * va - vb)
            nb = table[i + 2] if i + 2 < len(table) else (2 * b - a, 2 * vb - va)
            ma, mb = (vb - pa[1]) / (b - pa[0]) * (b - a), (nb[1] - va) / (nb[0] - a) * (b - a)
            t2, t3 = t * t, t * t * t
            return (2 * t3 - 3 * t2 + 1) * va + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * vb + (t3 - t2) * mb


# ------------------------------------------------------------------------------- ornaments
# Everything here looks towards -Y, its back at y = 0.


def boss(outline, depth, back=False):
    """A chased relief: the outline rises to a ridge point in the middle. `back` closes it behind."""
    n = len(outline)
    cx, cz = sum(p[0] for p in outline) / n, sum(p[1] for p in outline) / n
    verts = [(x, 0, z) for x, z in outline] + [(cx, -depth, cz)]
    return verts, [(i, (i + 1) % n, n) for i in range(n)] + ([tuple(reversed(range(n)))] if back else [])


def crest(kit, at, size=1.0, rich=True, mat="gold", color=brass, back=False, legs=False):
    """Heraldic mosquito with a crown, about 3 x 3 units at size 1, needle up."""
    at = at @ S(size)

    def put(outline, depth, m=mat, c=color):
        if sum(outline[i - 1][0] * outline[i][1] - outline[i][0] * outline[i - 1][1] for i in range(len(outline))) < 0:
            outline = outline[::-1]
        kit.add(boss(outline, depth, back), m, c, at)

    for s in (-1, 1):
        wing = [(0.14, 0.12), (0.62, 0.0), (1.2, 0.3), (1.52, 0.78), (1.38, 1.02), (0.85, 0.92), (0.3, 0.52)]
        put([(s * x, z) for x, z in wing], 0.16)
        if rich:
            for (x1, z1), (x2, z2), (x3, z3) in (
                ((0.2, 0.1), (0.85, -0.18), (1.05, -0.75)),
                ((0.2, -0.02), (0.62, -0.5), (0.72, -1.2)),
            ):
                kit.add(pipe([(s * x1, -0.12, z1), (s * x2, -0.16, z2), (s * x3, -0.04, z3)], 0.055, 3, False), mat, color, at)
        if legs:
            for hip, knee, foot in (((0.12, 0.2), (1.0, 0.02), (1.42, -0.5)), ((0.12, 0.08), (0.84, -0.28), (1.08, -1.0)), ((0.12, -0.04), (0.6, -0.62), (0.68, -1.42))):
                for (x1, z1), (x2, z2), w in ((hip, knee, 0.085), (knee, foot, 0.075)):
                    verts = [(s * x1, -0.09, z1 - w), (s * x2, -0.09, z2), (s * x1, -0.09, z1 + w)]
                    front = (0, 1, 2) if s > 0 else (2, 1, 0)
                    kit.add((verts, [front, front[::-1]] if back else [front]), mat, color, at, sheet=True)
    body = [(0.30 * math.sin(TAU * i / 10) * (1 - 0.25 * (i in (4, 6))), -0.62 + 0.72 * math.cos(TAU * i / 10)) for i in range(10)]
    put(body, 0.34, "crystal" if rich else mat, (lambda p, n, q: mix(GLASS_DEEP, GLASS_HOT, (q.z + 1.3) / 1.3)) if rich else color)
    put([(0.31 * math.cos(TAU * i / 7), 0.17 + 0.3 * math.sin(TAU * i / 7)) for i in range(7)], 0.42)
    put([(0.2 * math.cos(TAU * i / 6), 0.6 + 0.2 * math.sin(TAU * i / 6)) for i in range(6)], 0.36)
    kit.add(([(-0.06, 0, 0.75), (0.06, 0, 0.75), (0, -0.05, 1.95), (0, -0.2, 0.78)], [(0, 3, 2), (3, 1, 2)]), mat, color, at, sheet=True)
    crown = [(-0.24, 0.86), (0.24, 0.86), (0.36, 1.2), (0.17, 1.02), (0, 1.3), (-0.17, 1.02), (-0.36, 1.2)]
    put(crown, 0.2)
    if rich:
        for s in (-1, 1):
            m = at @ T(s * 0.15, -0.22, 0.64)
            kit.add(ball(0.12, 5, 3), "crystal", GLASS_HOT, m)


def window(kit, at, w, h, light=1.0, trim=CREAM, sill=True, steps=4, round_=False, frame=0.28, bars=True, mat="plaster"):
    """A lit window with a moulded frame. `round_`: oval instead of arched."""
    inner = [(x, z + h / 2) for x, z in oval(w / 2, h / 2, 8)] if round_ else arch(w, h, steps)
    outer = inset(inner, -frame)
    n = len(inner)
    d0, d1 = 0.32, 0.5
    verts = [(x, d1, z) for x, z in outer] + [(x, -d0 * 0.8, z) for x, z in outer]
    verts += [(x, -d0, z) for x, z in inner] + [(x, 0.0, z) for x, z in inner]
    faces = [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)]
    kit.add((verts, faces), mat, lambda p, nn, q: tuple(c * (0.85 + 0.25 * nn.z) for c in trim), at)
    top = max(z for _, z in inner)

    def lit(p, nn, q):
        c = mix(EMBER, WARM, 0.35 + 0.75 * (1 - q.z / top))
        return tuple(x * light for x in c)

    kit.add(([(x, -0.14, z) for x, z in inner], [tuple(range(n))]), "window", lit, at, sheet=True)
    if bars:
        b = min(w, h) * 0.055

        def bar(a, c, across):
            sx, sz = (b, 0) if across else (0, b)
            v = [(a[0] - sx, -0.12, a[1] - sz), (c[0] - sx, -0.12, c[1] - sz), (a[0], -0.28, a[1]), (c[0], -0.28, c[1]),
                 (a[0] + sx, -0.12, a[1] + sz), (c[0] + sx, -0.12, c[1] + sz)]
            f = [(0, 2, 3, 1), (2, 4, 5, 3)] if across else [(0, 1, 3, 2), (2, 3, 5, 4)]
            kit.add((v, f), "gold", BRASS, at, sheet=True)

        bar((0, 0), (0, top), True)
        z = h * (0.5 if round_ else 0.55)
        bar((-w / 2, z), (w / 2, z), False)
    if sill:
        kit.add(box(w + 3.2 * frame, 0.7, 0.32, 0, 1.06), "plaster", tuple(c * 1.02 for c in trim), at @ T(0, -0.22, -frame - 0.05))


def mirror(kit, at, rx, rz, n=14, crown=True):
    """A vain oval mirror in a fat gilded frame."""
    f = 0.24 * min(rx, rz) + 0.08
    ring = oval(rx + f * 0.6, rz + f * 0.6, n)
    kit.add(pipe([(x, -f * 0.3, z) for x, z in ring], [f * (1.25 if i % 2 == 0 else 0.9) for i in range(n)], 4, closed=True), "gold", brass, at)

    # The glass is cut into diagonal bands: moonlight with a bright streak across it. It glows a
    # little (window), because a true reflection of the night would look like a hole in the wall.
    bands = ((-1.0, 0.16), (-0.8, 0.2), (-0.42, 0.3), (-0.2, 0.36), (-0.17, 1.0), (0.12, 1.0), (0.15, 0.42), (0.3, 0.46), (0.33, 0.85), (0.42, 0.85), (0.45, 0.5), (0.8, 0.62), (1.0, 0.7))
    verts, light = [], []
    for a, k in bands:
        b = math.sqrt(max(0.0, 1 - a * a)) + 0.02
        for t in (-b, b):
            verts.append(((a - t) * 0.7071 * rx, -f * 0.25, (a + t) * 0.7071 * rz))
            light.append(k)
    faces = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(bands) - 1)]

    def silver(p, nn, q):
        k = min(zip(verts, light), key=lambda e: (e[0][0] - q.x) ** 2 + (e[0][2] - q.z) ** 2)[1]
        return tuple(k * c for c in (0.30, 0.43, 0.72))

    kit.add((verts, faces), "window", silver, at, sheet=True)
    if crown:
        k = rx * 0.55
        top = rz + f * 1.2
        shape = [(-k, top - 0.1), (k, top - 0.1), (k * 1.25, top + k * 0.9), (k * 0.5, top + k * 0.45), (0, top + k * 1.3), (-k * 0.5, top + k * 0.45), (-k * 1.25, top + k * 0.9)]
        kit.add(boss(shape, f), "gold", brass, at)


def horn(kit, at, length=6.0, bell=1.0, n=10, rich=False):
    """Brass trumpet along Y, bell towards -Y, mouthpiece at y = 0."""
    r = 0.075 * length
    profile = [(0.45 * r, 0), (0.55 * r, 0.05 * length), (0.24 * r, 0.09 * length), (0.3 * r, 0.5 * length), (0.52 * r, 0.76 * length),
               (1.15 * r, 0.91 * length), (2.35 * r * bell, length), (2.4 * r * bell, 1.012 * length), (1.0 * r, 0.93 * length), (0, 0.76 * length)]
    if not rich:
        profile = [profile[i] for i in (0, 3, 4, 5, 6, 8, 9)]

    def color(p, nn, q):
        around_axis = math.hypot(q.x, q.y)
        inside = around_axis < 1e-6 or (around_axis < 1.05 * r and 0.9 * length < q.z < 0.97 * length)
        return tuple(c * (0.55 if inside else 1) for c in brass(p, nn, q))

    kit.add(spin(profile, n, cap1=False), "gold", color, at @ R("X", 90))


def swag(kit, at, w, drop, n=8, rows=3, tails=True, fringe=True):
    """A festoon of heavy wine-red cloth hanging between two points (at x = -w/2 and w/2, z = 0)."""
    verts = []
    for j in range(rows + 1):
        v = j / rows
        for i in range(n + 1):
            u = i / n * 2 - 1
            sag = 1 - abs(u) ** 2.2
            z = -(0.12 + 0.88 * v) * drop * sag - 0.12 * v
            y = -0.12 - (0.16 + 0.34 * math.sin(v * math.pi)) * sag * (1.25 if j % 2 else 0.7) * min(1.4, drop * 0.5)
            verts.append((u * w / 2, y, z))
    k = n + 1
    faces = [(j * k + i, (j + 1) * k + i, (j + 1) * k + i + 1, j * k + i + 1) for j in range(rows) for i in range(n)]
    if not fringe:
        hem = [(x, y - 0.06, z - 0.42) for x, y, z in verts[-k:]]
        part = verts[-k:] + hem, [(i, k + i, k + i + 1, i + 1) for i in range(n)]
        kit.add(part, "cloth", BRASS_LIGHT, at, sheet=True)
    kit.add((verts, faces), "cloth", lambda p, nn, q: tuple(c * wobble(p, 0.12, 0.8) for c in mix(WINE_DARK, WINE_LIGHT, 0.5 + 0.75 * nn.z - 0.1 * q.y)), at, sheet=True)
    if fringe:
        low = verts[rows * k :]
        kit.add(pipe([(x, y, z) for x, y, z in low], 0.13 * min(1.3, drop * 0.5 + 0.4), 3, False), "gold", brass, at)
    if tails:
        for s in (-1, 1):
            a = 0.09 * w + 0.12
            v = [(s * w / 2 + dx, dy, dz) for dx, dy, dz in ((-a, -0.1, 0.25), (0, -0.4, 0.3), (a, -0.1, 0.25), (-a * 1.3, -0.1, -drop * 0.9), (0, -0.5, -drop * 1.15), (a * 1.3, -0.1, -drop * 0.75))]
            kit.add((v, [(0, 3, 4, 1), (1, 4, 5, 2)]), "cloth", lambda p, nn, q: mix(WINE_DARK, WINE_LIGHT, 0.75 + q.z / drop * 0.5), at, sheet=True)


def chain_links(kit, a, b, length, thick, sag=0.0, n=8, sides=4, color=iron, mat="metal", turn=0.0):
    """A chain of interlocked links from a to b."""
    a, b = Vector(a), Vector(b)
    pitch = length - 3.1 * thick
    span = (b - a).length
    arc = span + 8 / 3 * sag * sag / span
    count = max(1, round((arc - length) / pitch) + 1)
    real = arc / ((count - 1) * pitch + length)
    half = (length / 2 - thick, 0.36 * length - thick * 0.4)

    def path(t):
        return a.lerp(b, t) + Vector((0, 0, -sag * 4 * t * (1 - t)))

    for i in range(count):
        t = (length / 2 + i * pitch) * real / arc
        p = path(t)
        d = (path(min(1, t + 0.01)) - path(max(0, t - 0.01))).normalized()
        m = T(*p) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4() @ R("Z", turn + (90 if i % 2 else 0))
        points = []
        straight = half[0] - half[1]
        for s in range(n):
            w = TAU * (s + 0.5) / n
            points.append((half[1] * math.cos(w), 0, (half[1] * math.sin(w) + math.copysign(straight, math.sin(w))) * real))
        kit.add(pipe(points, thick, sides, closed=True), mat, color, m, angle=125)


# --------------------------------------------------------------------------------- islets


def limb(kit, points, r0, r1, sides, seed=0.0, knots=0.12):
    """A gnarled branch: thickness swells and shrinks a little, the end is a point if r1 is 0."""
    n = len(points)
    radii = []
    for i in range(n):
        t = i / (n - 1)
        radii.append((r0 + (r1 - r0) * t**0.8) * (1 + knots * math.sin(i * 2.3 + seed * 5)))
    if r1 == 0:
        radii[-1] = 0
    kit.add(pipe(points, radii, sides, False), "bark", bark_color)


def dead_tree(kit, base, height, lean, seed, arms=5, twigs=2):
    """A dead tree like a clawing hand: twisted trunk, flared foot, branches that bend back down."""
    rng = random.Random(seed)
    base = Vector(base)
    trunk = []
    for i in range(8):
        t = i / 7
        swirl = 0.055 * height * math.sin(t * 5.2 + seed)
        trunk.append(base + Vector((lean[0] * height * t**1.4 + swirl, lean[1] * height * t**1.4 + 0.6 * swirl * math.cos(t * 4), height * 0.62 * t - 0.04 * height)))
    r = 0.062 * height
    radii = [r * k for k in (2.3, 1.35, 1.05, 0.95, 0.98, 0.8, 0.62, 0.42)]
    kit.add(pipe(trunk, radii, 7, False), "bark", bark_color)
    for a in range(3):  # roots that grip the ground
        w = TAU * (a + 0.3 * rng.random()) / 3 + seed
        d = Vector((math.cos(w), math.sin(w), 0))
        limb(kit, [base + Vector((0, 0, 0.09 * height)), base + d * 0.13 * height + Vector((0, 0, 0.035 * height)), base + d * 0.27 * height + Vector((0, 0, -0.05 * height))], 0.8 * r, 0.25 * r, 4)
    for a in range(arms):
        k = 7 - (a % 4) if a else 7
        w = TAU * (a * 0.382 + 0.1 * rng.random()) + seed
        out = Vector((math.cos(w), 0.8 * math.sin(w), 0))
        length = height * rng.uniform(0.34, 0.5) * (1 if a else 0.8)
        start = trunk[k]
        path = [start]
        for i in range(1, 6):
            t = i / 5
            rise = 0.95 * math.sin(t * 2.2) if a else 1.0 * t
            kink = 0.07 * length * (1 if i % 2 else -1)
            path.append(start + out * length * t * (0.95 if a else 0.35) + Vector((kink, -kink, length * rise * 0.75 + kink)))
        limb(kit, path, radii[k] * 0.85, 0, 5 if a < 2 else 4, a)
        for b in range(twigs):
            q = path[2 + b]
            side = Vector((-out.y, out.x, 0)) * (1 if (a + b) % 2 else -1)
            size = length * rng.uniform(0.3, 0.45)
            limb(kit, [q, q + (side * 0.6 + out * 0.3) * size + Vector((0, 0, 0.35 * size)), q + (side * 0.9 + out * 0.8) * size + Vector((0, 0, 0.95 * size))], radii[k] * 0.42, 0, 3)


def bramble(kit, x, y, ground, size, turn, seed, arcs=2):
    """Thorny canes that arch over each other; both ends are rooted in the ground."""
    rng = random.Random(seed)
    for a in range(arcs):
        w = turn + a * 1.15
        reach, high = size * (1.0 - 0.18 * a), size * (0.72 + 0.2 * a)
        x0, y0 = x + rng.uniform(-0.3, 0.3) * size, y + rng.uniform(-0.3, 0.3) * size
        points = []
        for i in range(7):
            t = i / 6
            curl = 0.16 * size * math.sin(t * 6 + a * 2)
            along = (t - 0.5) * 1.7 * reach
            px, py = x0 + math.cos(w) * along - math.sin(w) * curl, y0 + math.sin(w) * along + math.cos(w) * curl
            points.append(Vector((px, py, ground(px, py) - 0.14 * size + (high + 0.14 * size) * math.sin(math.pi * t) ** 0.7)))
        limb(kit, points, 0.095 * size, 0, 4, a, 0.05)
        for i in range(1, 6):
            d = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.1, 1.0)))
            thorn(kit, points[i], d, size * 0.27)


def make_islet(name, radius, height, seed, squash, spikes, tree, brambles, lamp, roots):
    """A torn-off rock floating in the storm. The top is at about z = 0, origin in its centre."""
    kit = Kit()
    rng = random.Random(seed)
    n = 21

    def outline(a, z):
        """Ragged outline: big bays at the top, splinters below."""
        c, d = math.cos(a), math.sin(a)
        bays = 0.24 * fbm((c * 1.1, d * 1.1, seed), 2, 1.1, seed)
        depth = smoothstep(0, -0.3 * height, z)
        crag = fbm((c * 1.9, d * 1.9, z / radius * 0.8), 3, 1.25, seed + 3)
        return 1 + bays + depth * (0.34 * crag + 0.12 * (0.5 - abs(fbm((c * 3, d * 3, z / radius), 2, 1.0, seed + 8))))

    def ground(x, y):
        r = math.hypot(x / squash[0], y / squash[1]) / radius
        hump = 0.13 * radius * fbm((x / radius, y / radius, seed), 3, 1.3, seed + 1)
        return (hump + 0.07 * radius) * smoothstep(1.05, 0.35, r)

    # Ledges: hard layers stick out, soft ones are washed away.
    levels = [(0.0, 0.97), (0.03, 1.03), (0.10, 1.05), (0.15, 0.90), (0.25, 0.93), (0.31, 0.72), (0.43, 0.74), (0.50, 0.53), (0.66, 0.48), (0.76, 0.26)]
    rings = [[Vector((0, 0, ground(0, 0)))]]
    for k in (0.4, 0.74):
        ring = []
        for q in range(n):
            a = TAU * q / n
            r = radius * k * outline(a, 0)
            x, y = r * math.cos(a) * squash[0], r * math.sin(a) * squash[1]
            ring.append(Vector((x, y, ground(x, y))))
        rings.append(ring)
    lean = Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.15, 0.15), 0)) * radius
    cone = [(0.0, 0.97), (0.06, 1.04), (0.2, 0.92), (0.4, 0.70), (0.6, 0.48), (0.8, 0.26), (1.0, 0.0)]

    def flank(a, depth):
        """Radius of the side: ledges that come and go, split by clefts into a few big buttresses."""
        c, d = math.cos(a), math.sin(a)
        ledge = smoothstep(-0.3, 0.35, fbm((c * 1.4, d * 1.4, depth * 2.5), 2, 1.0, seed + 6))
        k = smooth_table(cone, depth) * (1 - ledge) + smooth_table(levels, depth) * ledge
        cleft = abs(math.sin(2.5 * a + seed + 0.9 * depth + 0.6 * fbm((c, d, depth * 2), 2, 1.0, seed + 7)))
        return radius * k * outline(a, -depth * height) * (1 + (0.34 * cleft**0.6 - 0.24) * smoothstep(0.04, 0.24, depth))

    for depth, _ in levels:
        ring = []
        for q in range(n):
            a = TAU * q / n
            c, d = math.cos(a), math.sin(a)
            r = flank(a, depth)
            x, y = r * c * squash[0], r * d * squash[1]
            uneven = 0.05 * math.sin(a + seed) * smoothstep(0, 0.2, depth) + 0.045 * fbm((c * 1.8, d * 1.8, depth * 4), 2, 1.0, seed + 5) * smoothstep(0, 0.12, depth)
            ring.append(Vector((x, y, ground(x, y) if depth == 0 else (uneven - depth) * height)) + lean * depth)
        rings.append(ring)
    rings.append([lean + Vector((0, 0, -height))])

    def color(p, nn, q):
        band = 0.5 + 0.5 * math.sin(p.z * 14 / radius + 1.8 * fbm(p, 2, 1.6 / radius, seed))
        c = mix(srgb("#6f6493"), srgb("#aca4c8"), 0.55 * band + 0.3 * max(0, nn.z))
        c = mix(c, srgb("#5c4c84"), 0.4 * smoothstep(-0.2 * height, -height, p.z))
        moss = smoothstep(0.35, 0.8, nn.z + 0.35 * fbm(p, 3, 4.0 / radius, seed + 2)) * smoothstep(-0.17 * height, -0.02 * height, p.z)
        c = mix(c, mix(srgb("#54785c"), srgb("#a3ac6c"), 0.5 + 0.7 * fbm(p, 3, 3.4 / radius, 9)), 0.9 * moss)
        path = smoothstep(0.35, 0.6, fbm(p, 2, 2.2 / radius, seed + 11)) * smoothstep(0.7, 0.95, nn.z)
        c = mix(c, srgb("#9a8a98"), 0.6 * path)
        return tuple(x * wobble(p, 0.16, 3.0 / radius, seed) for x in c)

    kit.add(loft(rings[::-1]), "rock", color, angle=34)
    for x, y, top, size, length in spikes:  # splinters hanging next to the main tip
        part = []
        for t, k in ((0.0, 1.0), (0.3, 0.86), (0.36, 0.66), (0.7, 0.4)):
            part.append([Vector((x + size * k * math.cos(TAU * q / 7) * (1 + 0.3 * fbm((q, t * 3, seed), 2, 0.9)), y + size * k * math.sin(TAU * q / 7), top - length * t)) for q in range(7)])
        part.append([Vector((x * 1.02, y, top - length))])
        kit.add(loft(part[::-1]), "rock", color, angle=34)
    for i in range(roots):
        a = TAU * (i + rng.uniform(-0.35, 0.35)) / roots
        depth = rng.choice((0.12, 0.2, 0.28))
        k = flank(a, depth)
        p = Vector((k * math.cos(a) * squash[0], k * math.sin(a) * squash[1], -depth * height)) + lean * depth
        inward = Vector((-math.cos(a), -math.sin(a), 0))
        length = rng.uniform(0.3, 0.72) * height
        thick = rng.uniform(0.022, 0.042) * radius
        points = [p + inward * 0.12 * radius + Vector((0, 0, 0.05 * height))]
        for q in range(6):
            t = q / 5
            sway = Vector((math.sin(t * 5.5 + i * 2), math.cos(t * 4.4 + i), 0)) * 0.075 * radius * t
            points.append(p - inward * 0.05 * radius * math.sin(t * 3) + inward * 0.12 * radius * t + sway + Vector((0, 0, -length * t)))
        limb(kit, points, thick, 0, 3, i, 0.18)
        if i % 2 == 0:
            q = points[3]
            limb(kit, [q, q - inward * 0.09 * radius + Vector((0, 0, -0.1 * height)), q - inward * 0.05 * radius + Vector((0.03 * radius, 0, -0.22 * height))], thick * 0.55, 0, 3)
    x, y, h, lx, ly, arms, twigs = tree
    dead_tree(kit, (x, y, ground(x, y)), h, (lx, ly), seed, arms, twigs)
    for x, y, size, turn, arcs in brambles:
        bramble(kit, x, y, ground, size, turn, seed + int(x * 7), arcs)
    for i in range(9):  # tufts of dry grass on the edge
        a = TAU * (i + rng.uniform(-0.4, 0.4)) / 9
        r = radius * outline(a, 0) * rng.uniform(0.74, 0.93)
        x, y = r * math.cos(a) * squash[0], r * math.sin(a) * squash[1]
        size = rng.uniform(0.09, 0.14) * radius
        verts, faces = [], []
        for b in range(4):
            w = a + (b - 1.5) * 0.75
            d = Vector((math.cos(w), math.sin(w), 0))
            e = Vector((-d.y, d.x, 0)) * 0.13 * size
            o = Vector((x, y, ground(x, y) - 0.05 * size))
            verts += [o - e, o + e, o + d * size * 0.75 + Vector((0, 0, size * (1.1 - 0.12 * abs(b - 1.5))))]
            faces.append((3 * b, 3 * b + 1, 3 * b + 2))
        kit.add((verts, faces), "cloth", lambda p, nn, q, z0=ground(x, y), size=size: mix(srgb("#6e7a50"), srgb("#d8c88a"), (p.z - z0) / size), sheet=True)
    if lamp:
        x, y, h, tilt = lamp
        m = T(x, y, ground(x, y) - 0.2) @ R("Y", tilt)
        kit.add(spin([(0.11 * h, 0), (0.12 * h, 0.03 * h), (0.055 * h, 0.09 * h), (0.045 * h, 0.13 * h)], 6), "metal", rust, m)
        kit.add(pipe([(0, 0, 0), (0, 0, h * 0.55), (0.02 * h, 0, h * 0.86), (0.13 * h, 0, h * 0.99), (0.3 * h, 0, h * 1.0), (0.41 * h, 0, h * 0.91)], [0.045 * h, 0.034 * h, 0.03 * h, 0.028 * h, 0.024 * h, 0.018 * h], 5, False), "metal", rust, m)
        cage = m @ T(0.41 * h, 0, h * 0.90) @ R("Y", -tilt * 0.6) @ R("X", 11)
        kit.add(spin([(0.17 * h, -0.085 * h), (0.07 * h, -0.02 * h), (0, 0.035 * h)], 6), "metal", rust, cage)
        kit.add(spin([(0.05 * h, -0.375 * h), (0.11 * h, -0.34 * h)], 6), "metal", rust, cage)
        for i in (0, 1, 2, 4):  # one bar is missing, one is bent
            a = TAU * i / 5
            c, d, bend = math.cos(a), math.sin(a), 1.7 if i == 1 else 1.12
            kit.add(pipe([(0.13 * h * c, 0.13 * h * d, -0.08 * h), (0.12 * bend * h * c, 0.12 * bend * h * d, -0.22 * h), (0.09 * h * c, 0.09 * h * d, -0.35 * h)], 0.014 * h, 3, False), "metal", rust, cage)
        kit.add(spin([(0.0, -0.345 * h), (0.05 * h, -0.32 * h), (0.066 * h, -0.27 * h), (0.034 * h, -0.19 * h), (0.0, -0.11 * h)], 6), "glow", lambda p, nn, q: mix(srgb("#fff0b8"), EMBER, (q.z / h + 0.33) * 5), cage)
    obj = kit.build(name)
    return bake_ao(obj, 0.75, 0.2 * radius, ground=False)


def make_islet_a():
    return make_islet("islet_a", 5.6, 8.6, 5, (1.0, 0.85), [(2.0, -0.8, -3.4, 1.5, 4.0)], (-1.0, 0.5, 9.5, 0.10, -0.04, 4, 2), [(2.9, -1.4, 2.6, 0.5, 1)], None, 5)


def make_islet_b():
    return make_islet("islet_b", 8.6, 11.0, 11, (1.0, 0.8), [(-3.6, 0.6, -4.6, 2.2, 5.6)], (3.4, 1.2, 9.0, 0.16, 0.0, 3, 1), [(-3.7, -1.2, 3.1, -0.4, 2)], (-0.8, -1.2, 7.6, -8), 5)


def make_islet_c():
    return make_islet("islet_c", 12.4, 16.0, 23, (1.0, 0.72), [(5.4, 0.4, -6.6, 3.0, 7.6)], (-4.4, 0.8, 14.5, 0.12, -0.02, 4, 1), [(1.2, -4.0, 4.2, 0.3, 2)], (5.6, -0.4, 9.0, 9), 4)


# --------------------------------------------------------------------------- smaller assets


def rust(p, n, q):
    c = mix(IRON, IRON_LIGHT, smoothstep(-0.3, 1.0, n.z))
    return tuple(x * wobble(p, 0.12, 0.8, 2) for x in mix(c, srgb("#9a5a3c"), 0.7 * smoothstep(0.1, 0.7, fbm(p, 3, 0.9, 8))))


def make_chain():
    kit = Kit()
    chain_links(kit, (0, 0, 0), (0, 0, -12), 2.9, 0.36, n=14, sides=4, color=rust)
    obj = kit.build("chain")
    return bake_ao(obj, 0.75, 1.0, ground=False)


def hemmed(kit, point, columns, rows, field, hem):
    """A cloth `point(u, v)` whose outer columns and last row are a hem in its own colour."""
    k = len(columns)
    verts = [point(u, v) for v in rows for u in columns]
    parts = {True: [], False: []}
    for j in range(len(rows) - 1):
        for i in range(k - 1):
            edge = i in (0, k - 2) or j == len(rows) - 2
            parts[edge].append((j * k + i, (j + 1) * k + i, (j + 1) * k + i + 1, j * k + i + 1))
    for edge, faces in parts.items():
        used = sorted({i for f in faces for i in f})
        index = {old: new for new, old in enumerate(used)}
        kit.add(([verts[i] for i in used], [tuple(index[i] for i in f) for f in faces]), "cloth", hem if edge else field, sheet=True, angle=80)
    return verts


def make_banner():
    kit = Kit()

    def cloth(u, v):
        # Soft folds at the sides; the heavy crest keeps the middle flat. The hem swings a little.
        fold = (0.05 + 0.34 * smoothstep(0.25, 1.0, abs(u))) * (0.45 + 0.55 * v) * math.sin(u * 7.4 + 0.7)
        swing = 0.5 * v * v * math.sin(1.9 * v + 1.1 * u)
        length = 7.95 - 1.7 * (1 - abs(u))  # swallow tail
        return Vector((u * (2.25 - 0.14 * math.sin(v * math.pi)) + 0.16 * v * v, fold + swing, -0.38 - v * length))

    def field(p, n, q):
        c = mix(WINE_LIGHT, WINE, smoothstep(-0.5, -7.0, q.z))
        return tuple(x * wobble(p, 0.12, 0.7) * (0.82 - 0.75 * max(-0.35, min(0.35, q.y - 0.03 * q.z * q.z * 0.12))) for x in c)

    columns, rows = (-1, -0.88, -0.66, -0.44, -0.22, 0, 0.22, 0.44, 0.66, 0.88, 1), (0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.83, 0.945, 1)
    verts = hemmed(kit, cloth, columns, rows, field, lambda p, n, q: tuple(c * wobble(p, 0.12, 0.9) for c in srgb("#e9b95c")))
    crest(kit, T(0.05, -0.14, -3.6), 1.14, rich=False, legs=True)
    kit.add(pipe([(-2.5, 0, -0.32), (2.5, 0, -0.32)], 0.17, 5), "gold", brass)
    for s in (-1, 1):
        kit.add(spin([(0.17, 0), (0.34, 0.2), (0, 0.5)], 5), "gold", brass, T(s * 2.48, 0, -0.32) @ R("Y", s * 90))
        kit.add(spin([(0, 0.2), (0.17, 0), (0.24, -0.75)], 4), "cloth", lambda p, n, q: mix(BRASS_DARK, BRASS_LIGHT, -q.z), T(*verts[-1 if s > 0 else -len(columns)]))
    obj = kit.build("banner")
    return bake_ao(obj, 0.55, 1.0, ground=False)


def make_trumpet():
    kit = Kit()
    horn(kit, Matrix.Identity(4), 5.92, 1.0, 16, rich=True)
    # One long loop of tubing under the horn, as on a herald's trumpet.
    loop = [(0, -0.98, -0.04), (0, -0.70, -0.18), (0, -0.58, -0.48), (0, -0.72, -0.78), (0, -1.1, -0.92), (0, -3.4, -0.92), (0, -3.82, -0.8), (0, -4.04, -0.52), (0, -4.0, -0.22), (0, -3.76, -0.05)]
    kit.add(pipe(loop, 0.115, 5, False), "gold", brass)
    for y, r in ((-1.62, 0.09), (-3.3, 0.12)):  # chased rings
        kit.add(spin([(r, -0.17), (r + 0.23, 0), (r, 0.17)], 8, cap0=False, cap1=False), "gold", brass, T(0, y, 0) @ R("X", 90))
    # A little wine-red pennant: every fanfare needs her crest.

    def pennant(u, v):
        return Vector((0.09 * math.sin(v * 5 + u * 5.6) * v, -1.35 - 2.1 * u, -0.98 - 2.0 * v * (1 - 0.28 * (1 - abs(2 * u - 1)))))

    hemmed(kit, pennant, (0, 0.09, 0.5, 0.91, 1), (0, 0.33, 0.66, 0.9, 1), lambda p, n, q: mix(WINE_LIGHT, WINE, -0.4 * q.z), srgb("#e9b95c"))
    for s in (-1, 1):
        body = [(0.0, 0.42), (-0.12, 0.1), (-0.62, 0.34), (-0.5, 0.08), (-0.1, -0.05), (0, -0.55), (0.1, -0.05), (0.5, 0.08), (0.62, 0.34), (0.12, 0.1)]
        kit.add(boss(body, 0.09), "gold", brass, T(s * 0.06, -2.4, -1.75) @ R("Z", 90 * s))
    obj = kit.build("trumpet")
    return bake_ao(obj, 0.6, 0.8, ground=False)


def make_lampcage():
    kit = Kit()
    kit.add(spin([(0, 0), (0.95, 0.16), (1.65, 0.2), (1.82, 0.42), (1.6, 0.6), (1.3, 0.68), (0, 0.72)], 16), "gold", brass)
    curve = [(1.4, 0.62), (1.78, 1.3), (1.98, 2.2), (1.86, 3.1), (1.4, 3.85), (0.95, 4.3), (0.75, 4.55)]
    for i in range(8):
        points = [(r * math.cos(TAU * (i + 0.5) / 8), r * math.sin(TAU * (i + 0.5) / 8), z) for r, z in curve]
        kit.add(pipe(points, [0.14, 0.12, 0.12, 0.12, 0.12, 0.12, 0.12], 3, False), "gold", brass)
    ring = [(2.02 * math.cos(TAU * i / 14), 2.02 * math.sin(TAU * i / 14), 2.2) for i in range(14)]
    kit.add(pipe(ring, 0.13, 3, closed=True), "gold", brass)
    kit.add(spin([(0.7, 4.3), (1.12, 4.42), (1.05, 4.62), (0.55, 4.86), (0.3, 5.1), (0.36, 5.22), (0, 5.36)], 12), "gold", brass)
    ring = [(0.36 * math.cos(TAU * i / 8), 0, 5.62 + 0.36 * math.sin(TAU * i / 8)) for i in range(8)]
    kit.add(pipe(ring, 0.1, 4, closed=True), "gold", brass)

    def moonlight(p, n, q):
        return mix(srgb("#f3e6bf"), srgb("#8aa0dc"), smoothstep(-0.25, 0.55, fbm(q, 3, 1.05, 5)))

    kit.add(ball(1.22, 16, 10), "glow", moonlight, T(0, 0, 2.3))
    crest(kit, T(0, -1.16, 4.62) @ R("X", -14), 0.5, rich=False, legs=True, back=True)
    # The padlock that keeps the moonlight in.
    kit.add(box(0.62, 0.34, 0.56, 0.08), "metal", iron, T(0, -1.86, 0.85))
    kit.add(pipe([(-0.2, -1.86, 1.1), (-0.17, -1.86, 1.42), (0.17, -1.86, 1.42), (0.2, -1.86, 1.1)], 0.08, 3, False), "metal", iron)
    kit.add(boss(arch(0.14, 0.26, 2), 0.02), "gold", BRASS_LIGHT, T(0, -2.035, 0.7))
    obj = kit.build("lampcage")
    return bake_ao(obj, 0.65, 1.2)


def bark_color(p, n, q):
    c = mix(srgb("#54465a"), srgb("#a08f9c"), 0.45 + 0.4 * n.z)
    return tuple(x * wobble(p, 0.22, 0.8, 6) for x in c)


def thorn(kit, base, direction, size):
    """A hooked thorn: red-brown foot, pale tip."""
    m = T(*base) @ Vector(direction).to_track_quat("Z", "Y").to_matrix().to_4x4()
    hook = lambda p: p + Vector((0.28 * size, 0, 0)) * (p.z / size) ** 2 if p.z > 0 else p  # noqa: E731
    kit.add(spin([(0.24 * size, -0.1 * size), (0.11 * size, 0.42 * size), (0, size)], 3, cap0=False, bend=hook), "bark",
            lambda p, n, q: mix(srgb("#8a4a5c"), srgb("#f0cdb4"), q.z / size), m)


def rose(kit, m, size, whorls=3):
    """Three whorls of petals around a bud."""
    m = m @ S(size)
    for r, h, count, turn in ((1.0, 0.42, 6, 0.0), (0.66, 0.74, 5, 0.4), (0.34, 0.92, 4, 0.9))[:whorls]:
        rings = [[Vector((0, 0, h * 0.1))]]
        for rr, z in ((r * 0.62, h * 0.42), (r, h)):
            ring = []
            for i in range(2 * count):
                a = TAU * i / (2 * count) + turn
                k = rr * (1.1 if i % 2 else 0.84)
                ring.append(Vector((k * math.cos(a), k * math.sin(a), z * (0.96 if i % 2 else 1.18))))
            rings.append(ring)
        kit.add(loft(rings, False, False), "petal", lambda p, n, q, r=r, h=h: mix(srgb("#7a0f34"), srgb("#ff5f80"), smoothstep(0.2 * h, 1.1 * h, q.z)), m, sheet=True, angle=80)


def make_thornring():
    kit = Kit()
    rng = random.Random(3)
    n = 26
    for k in range(3):
        points, radii = [], []
        for i in range(n):
            a = TAU * i / n
            w = 4 * a + TAU * k / 3
            c, d = math.cos(a), math.sin(a)
            r = 7.1 + (0.56, 0.62, 0.7)[k] * math.cos(w) + 0.32 * fbm((c, d, k * 4), 2, 1.6)
            points.append(Vector((r * c, 0.72 * math.sin(w) + 0.25 * fbm((c, d, k * 4 + 9), 2, 1.3), r * d)))
            radii.append((0.56, 0.4, 0.27)[k] * (1 + 0.28 * math.sin(3 * a + k * 2) + 0.12 * math.sin(11 * a)))
        kit.add(pipe(points, radii, 5, closed=True), "bark", bark_color)
        for i in range(k, n, 3):
            p = points[i]
            out = Vector((p.x, 0, p.z)).normalized()
            d = (out * rng.uniform(0.2, 1.0) + Vector((0, rng.choice((-1, 1)) * rng.uniform(0.25, 1.0), 0))).normalized()
            thorn(kit, p + d * radii[i] * 0.75, d, rng.uniform(1.0, 1.6))
    # Loose ends that curl away.
    for a, s in ((0.75, 1), (2.35, -1), (3.9, 1), (5.45, -1)):
        points = []
        for i in range(6):
            t = i / 5
            b = a + s * 0.5 * t
            r = 7.3 + 1.0 * math.sin(t * 2.7)
            points.append((r * math.cos(b), -0.8 * math.sin(t * 2.6), r * math.sin(b)))
        kit.add(pipe(points, [0.28, 0.26, 0.2, 0.15, 0.1, 0], 4, False), "bark", bark_color)
    # Roses in front: even her thorns are vain.
    for a, size, x, z in ((1.02, 1.25, 12, -14), (0.74, 0.8, -14, 20), (2.72, 1.05, 10, 16), (4.55, 1.15, -12, -10)):
        rose(kit, T(7.15 * math.cos(a), -0.95, 7.15 * math.sin(a)) @ R("Z", z) @ R("X", 90 + x), size, 3 if size > 1 else 2)
    obj = kit.build("thornring")
    return bake_ao(obj, 0.7, 1.2, ground=False)


# ---------------------------------------------------------------------------------- palace
# The balloon lies along X (head at +X, tail at -X), the palace hangs below its middle and shows its
# front to -Y. The origin is the centre of the balcony floor.

CY = 17.0  # the middle of the ship, behind the balcony
BALLOON_X = (28.0, -36.0)
BALLOON_Z = [(0, 69), (0.25, 66.5), (0.5, 65), (0.75, 63.5), (0.9, 64), (1.0, 66.5)]
BALLOON_R = [(0, 8.6), (0.1, 16.4), (0.25, 22.6), (0.42, 24.6), (0.58, 23.4), (0.72, 18.8), (0.84, 12.6), (0.94, 7.0), (1.0, 4.0)]
RIBS = [0.0, 0.105, 0.225, 0.36, 0.505, 0.645, 0.77, 0.88, 1.0]


def balloon_frame(u):
    """Centre, radius, tangent (towards the tail) and up vector of the balloon axis."""
    x0, x1 = BALLOON_X
    centre = lambda v: Vector((x0 + (x1 - x0) * v, CY, smooth_table(BALLOON_Z, v)))  # noqa: E731
    t = (centre(min(1, u + 0.02)) - centre(max(0, u - 0.02))).normalized()
    up = Vector((0, 1, 0)).cross(t).normalized()
    return centre(u), smooth_table(BALLOON_R, u), t, up if up.z > 0 else -up


def balloon_point(u, angle, along=0.0, out=0.0, scale=1.0):
    """Point of the frame. angle 0 = back (+Y), 90 = top, 180 = front (-Y), 270 = belly."""
    c, r, t, up = balloon_frame(u)
    d = Vector((0, 1, 0)) * math.cos(angle) + up * math.sin(angle)
    return c + t * along + d * (r * scale + out), d, t


def puff(u):
    """How far the glass bulges out between two ribs."""
    for a, b in zip(RIBS, RIBS[1:]):
        if u <= b:
            return 1 + 0.085 * math.sin(math.pi * max(0.0, min(1.0, (u - a) / (b - a)))) ** 0.7
    return 1.0


def around(r):
    """Facets for a ring of that radius (even, for the gores)."""
    return max(14, 2 * round(r * 0.57))


def build_balloon(kit):
    for i in range(len(RIBS) - 1):
        a, b = RIBS[i], RIBS[i + 1]
        n = around(smooth_table(BALLOON_R, (a + b) / 2))
        body = GLASS_RED if i % 2 == 0 else srgb("#c41230")
        rings = []
        for t in (0.0, 0.16, 0.45, 0.76, 1.0) if i < 5 else (0.0, 0.18, 0.58, 1.0):
            u = a + (b - a) * t
            gore = 0.018 * math.sin(math.pi * min(max(t, 0.06), 0.94)) ** 0.5
            rings.append([balloon_point(u, TAU * s / n, scale=puff(u) + (gore if s % 2 else -gore))[0] for s in range(n)])

        def glass(p, nn, q, a=a, b=b, body=body, i=i):
            u = (p.x - BALLOON_X[0]) / (BALLOON_X[1] - BALLOON_X[0])
            t = max(0.0, min(1.0, (u - a) / (b - a)))
            core = math.sin(math.pi * min(1.0, t * 1.08))
            # Lamps burn low inside the balloon: hot belly, wine-dark back.
            c = mix(GLASS_DEEP, body, 0.25 + 0.75 * core)
            c = mix(c, GLASS_HOT, 0.85 * smoothstep(0.45, -0.75, nn.z) * core)
            c = mix(c, GLASS_WINE, 0.62 * smoothstep(0.2, 1.0, nn.z))
            return tuple(x * wobble(p, 0.14, 0.09, i) for x in c)

        def pale(p, nn, q):
            c = mix(srgb("#c4685c"), srgb("#f0b896"), smoothstep(0.7, -0.6, nn.z))
            return tuple(x * 0.8 for x in c)

        kit.add(loft(rings[:2], False, False), "crystal", pale)
        kit.add(loft(rings[1:], False, False), "crystal", glass)
    # Iron ribs with brass rivets.
    for i, u in enumerate(RIBS[:-1]):
        r = smooth_table(BALLOON_R, u)
        k = 0.55 + 0.45 * r / 25
        n = around(r)
        rings = [
            [balloon_point(u, TAU * s / n, along * k, out * k)[0] for s in range(n)]
            for along, out in ((-1.3, -0.4), (-0.75, 1.0), (0.75, 1.0), (1.3, -0.4))
        ]
        kit.add(loft(rings, False, False), "metal", iron)
        count = max(8, 2 * round(r * 0.3))
        for s in range(count):
            p, d, t = balloon_point(u, TAU * (s + 0.5 * (i % 2)) / count, 0, 0.95 * k)
            m = Matrix((*[(v.x, v.y, v.z, 0) for v in (-t.cross(d), -d, t)], (0, 0, 0, 1))).transposed()
            m.translation = p
            kit.add(boss([(0.72 * k * math.cos(TAU * j / 4), 0.72 * k * math.sin(TAU * j / 4)) for j in range(4)], 0.55 * k), "gold", BRASS_LIGHT, m)
    # A crossed sticking plaster: somebody has pricked it already.
    for tilt in (38, -48):
        rows = []
        for i in range(7):
            v = (i / 6 - 0.5) * 11.5
            row = []
            for w in (1.35, 0, -1.35):
                dx = v * math.cos(math.radians(tilt)) - w * math.sin(math.radians(tilt))
                dz = v * math.sin(math.radians(tilt)) + w * math.cos(math.radians(tilt))
                u = 0.572 - dx / (BALLOON_X[0] - BALLOON_X[1])
                row.append(balloon_point(u, math.radians(196) - dz / 24, out=0.28 + (0.12 if tilt > 0 else 0), scale=puff(u) + 0.018)[0])
            rows.append(row)
        kit.add(loft(rows, closed=False), "cloth", lambda p, nn, q: tuple(c * wobble(p, 0.1, 0.6) for c in srgb("#f2d3ae")), sheet=True)


def build_tail(kit):
    c, _, t, _ = balloon_frame(1.0)
    m = T(*c) @ (t + Vector((0, 0, 0.25))).to_track_quat("Z", "Y").to_matrix().to_4x4()
    kit.add(spin([(4.8, -0.9), (5.2, 0.1), (4.2, 0.9), (2.2, 1.5)], 14, cap0=False), "gold", brass, m)
    kit.add(spin([(2.1, 1.3), (2.8, 2.8), (2.4, 4.5), (1.1, 5.7)], 10, cap0=False, cap1=False), "crystal",
            lambda p, n, q: mix(GLASS_RED, GLASS_HOT, 0.5 - 0.5 * n.z), m)
    kit.add(spin([(1.4, 5.4), (1.5, 6.0), (0.5, 6.7), (0.8, 7.4), (0.0, 10.6)], 7), "gold", brass, m)
    # A giant silk bow, as white as her ruff.
    def silk(p, n, q):
        return mix(srgb("#a78db4"), srgb("#fff3e4"), smoothstep(0.0, 1.0, 0.42 + 0.45 * abs(q.z) / 3.4 - 0.16 * q.y))

    top = balloon_point(0.965, math.radians(92))[0]
    slope = 38
    away = Vector((-math.sin(math.radians(slope)), 0, math.cos(math.radians(slope))))
    bow = T(*(top + away * 4.2)) @ R("Y", -slope) @ R("Z", -6) @ S(1.12)
    for s in (-1, 1):
        rows = []
        for k in range(7):
            w = TAU * k / 6
            x, y = 3.7 * (1 - math.cos(w)), -1.7 * math.sin(w)
            h, z = 0.8 + 2.7 * (x / 7.4) ** 0.8, 0.24 * x
            rows.append([Vector((s * x, y * (0.45 if e == 0 else 1), z + e * h)) for e in (-1, 0, 1)])
        kit.add(loft(rows, closed=False), "cloth", silk, bow, sheet=True, angle=80)
        rows = []
        for k in range(4):
            v = k / 3
            u, a = 0.955 + s * (0.004 + 0.021 * v), 98 + (128 if s < 0 else 100) * v
            rows.append([balloon_point(u + e * (0.006 + 0.007 * v), math.radians(a - (7 if k == 3 and e == 0 else 0)), out=0.85 + 0.25 * (e == 0), scale=puff(u))[0] for e in (-1, 0, 1)])
        kit.add(loft(rows, closed=False), "cloth", lambda p, n, q: mix(srgb("#a78db4"), srgb("#fff3e4"), 0.55 + 0.45 * n.z), sheet=True, angle=80)
    kit.add(ball(1.25, 6, 3, 1.0, 1.2, 1.1), "gold", brass, bow)


HEAD = Vector((43.5, 9.0, 73.0))
THORAX = Vector((32.5, 16.0, 69.0))


def build_figurehead(kit):
    """The bow: Komárula's own portrait, admiring itself."""
    kit.add(spin([(9.2, -1.2), (10.0, 0), (9.0, 1.3), (6.5, 1.8)], 20), "gold", brass, T(BALLOON_X[0] + 0.4, CY, 69.0) @ R("Y", 80))
    kit.add(ball(7.4, 12, 5, 1.0, 0.95, 0.92), "skin", lambda p, n, q: mix(srgb("#6a5594"), srgb("#b79ad0"), smoothstep(-0.6, 1, n.z)), T(*THORAX))
    head = T(*HEAD) @ R("Z", 30) @ R("X", -4) @ R("Y", 7)
    # Ruff: a pleated white collar around the neck, wider than the head.
    neck = HEAD - THORAX
    rings = []
    for r0, z in ((3.6, 0.5), (7.4, 0.7), (10.6, 0.0), (10.6, -0.5), (7.2, -0.3), (3.6, -0.4)):
        lift = (r0 / 10.6) ** 2
        rings.append([Vector((r0 * math.cos(TAU * s / 28), r0 * math.sin(TAU * s / 28), z + (0.95 if s % 2 else -0.95) * lift)) for s in range(28)])
    ruff = T(*(THORAX + neck * 0.5)) @ neck.to_track_quat("Z", "Y").to_matrix().to_4x4()
    edge = [Vector((p.x * 1.06, p.y * 1.06, p.z * 1.06)) for p in rings[2]]
    kit.add(loft(rings[:3], False, False), "cloth", lambda p, n, q: mix(srgb("#9f8fb0"), srgb("#fff4e6"), smoothstep(-0.8, 0.9, q.z / (0.2 + q.length / 10) - 0.1)), ruff, sheet=True)
    kit.add(loft([rings[2], edge], False, False), "cloth", BRASS_LIGHT, ruff, sheet=True)
    kit.add(ball(7.2, 16, 9, 1.0, 0.96, 0.95), "skin", lambda p, n, q: mix(srgb("#7f66ae"), srgb("#d3b8ea"), smoothstep(-0.8, 0.9, n.z)), head)
    for s in (-1, 1):
        eye = head @ T(s * 3.0, -4.7, 1.3) @ R("Z", s * 10)
        kit.add(ball(3.05, 11, 6), "window", lambda p, n, q: mix(srgb("#c9621e"), srgb("#ffd25c"), smoothstep(3.0, 0.4, math.hypot(q.x, q.z + 0.5)) * 0.8), eye)
        kit.add(boss([(1.15 * math.cos(TAU * i / 9), 1.25 * math.sin(TAU * i / 9)) for i in range(9)], 0.3), "skin", srgb("#2a1030"), eye @ T(-s * 0.15, -2.82, -0.75) @ R("X", 13))
        kit.add(boss([(0.34 * math.cos(TAU * i / 5), 0.34 * math.sin(TAU * i / 5)) for i in range(5)], 0.1), "glow", srgb("#fff3d0"), eye @ T(-s * 0.15 + 0.45, -3.12, -0.3))
        lid = eye @ R("Y", s * 9) @ R("X", 6)
        kit.add(spin([(3.32, -0.1), (3.2, 1.1), (2.3, 2.45), (0, 3.3)], 14, cap0=False), "skin", lambda p, n, q: mix(srgb("#d4508c"), srgb("#8a3f86"), q.z / 3.2), lid)
        for j in range(4):
            a = math.radians(-90 + s * (64 - j * 27))
            d = Vector((math.cos(a), math.sin(a), 0))
            kit.add(pipe([d * 3.1, d * 4.3 + Vector((0, 0, -0.25)), d * 5.3 + Vector((0, 0, 0.7))], [0.36, 0.28, 0], 3, False), "metal", srgb("#33264a"), lid)
        curl = [(s * 2.0, -0.6, 6.0), (s * 3.2, -2.4, 9.6), (s * 5.6, -4.0, 11.4), (s * 8.0, -4.2, 10.6), (s * 8.2, -4.0, 9.0)]
        kit.add(pipe(curl, [0.42, 0.36, 0.3, 0.28, 0.32], 4), "gold", brass, head)
        kit.add(ball(0.95, 6, 4), "crystal", GLASS_HOT, head @ T(s * 8.2, -4.0, 8.4))
        kit.add(ball(1.35, 10, 5, 1, 0.42, 0.8), "skin", srgb("#e8608c"), head @ T(s * 4.5, -5.5, -2.2) @ R("Z", s * 36))
    kit.add(boss([(0.55 * math.cos(TAU * i / 6), 0.55 * math.sin(TAU * i / 6)) for i in range(6)], 0.4), "skin", srgb("#2a1838"), head @ T(-2.9, -5.75, -3.4) @ R("Z", -26))
    lips = [(-1.9, 0.3), (-0.9, -0.75), (0, -1.0), (0.9, -0.75), (1.9, 0.3), (0.8, 0.45), (0, 0.15), (-0.8, 0.45)]
    kit.add(boss(lips, 0.9), "skin", srgb("#f0284c"), head @ T(0.4, -5.6, -4.1) @ R("X", 20))
    kit.add(spin([(2.1, -0.6), (1.7, 1.0), (1.05, 1.6)], 9), "gold", brass, head @ T(0, -6.2, -1.5) @ R("X", 97))
    horn(kit, head @ T(0, -7.0, -1.6) @ R("X", -8), 12.5, 0.8, 9, rich=True)
    # Tiara
    for j in range(5):
        hgt = (2.6, 3.8, 5.8, 3.8, 2.6)[j]
        spike = [(-1.3, 0), (1.3, 0), (1.0, hgt * 0.45), (0.0, hgt), (-1.0, hgt * 0.45)]
        m = head @ R("Z", (j - 2) * 26) @ T(0, -4.4, 5.2) @ R("X", 16)
        kit.add(slab(spike, 0.6), "gold", brass, m)
        kit.add(boss([(0.62 * math.cos(TAU * i / 5), hgt * 0.36 + 0.62 * math.sin(TAU * i / 5)) for i in range(5)], 0.55), "crystal", GLASS_RED, m @ T(0, -0.6, 0))
    build_legs(kit, head)


def leg(kit, points, thick=0.72):
    """A thin striped insect leg with brass knees."""
    points = [Vector(p) for p in points]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        k = thick * (1 - 0.14 * i)
        mid = a.lerp(b, 0.5) + (b - a).cross(Vector((0, 1, 0))).normalized() * (b - a).length * 0.05
        length = (b - a).length
        kit.add(pipe([a, a.lerp(mid, 0.55), mid, mid.lerp(b, 0.5), b], [k, k * 0.95, k * 0.85, k * 0.75, k * 0.7], 4, False), "metal",
                lambda p, n, q, a=a, length=length: srgb("#e9d8c8") if 0.30 < (q - a).length / length < 0.55 else iron(p, n, q), angle=100)
        if i:
            kit.add(ball(1.45 * k, 6, 3), "gold", brass, T(*a))


def build_legs(kit, head):
    # One leg holds the looking-glass, so that she never has to stop.
    glass = T(HEAD.x + 16.5, HEAD.y - 5.0, HEAD.z + 1.5) @ R("Y", 7)
    grip = glass @ Vector((0, 0, -5.6))
    leg(kit, [THORAX + Vector((4, -4.5, -5)), THORAX + Vector((16, -12, -15)), grip])
    kit.add(pipe([grip + Vector((0, 0, -1.6)), glass @ Vector((0, 0, -3.8))], [0.5, 0.36], 6), "gold", brass)
    mirror(kit, glass @ R("Z", -34), 3.0, 3.8, 14)
    kit.add(boss(oval(3.3, 4.1, 10), 0.7), "gold", brass, glass @ R("Z", 146))
    # Two legs carry the palace like a handbag.
    leg(kit, [THORAX + Vector((3, -4, -6)), (44.5, 7.0, 42.0), (21.4, 12.4, 3.2)])
    leg(kit, [THORAX + Vector((2, 4, -6.4)), (44.0, 25.0, 39.0), (20.4, 23.4, 3.2)])
    for x, y in ((21.4, 12.4), (20.4, 23.4)):  # in elegant little boots on two consoles
        kit.add(spin([(0.95, 1.5), (0.8, 0.6), (1.0, -0.6), (0.95, -1.4)], 7), "cloth", lambda p, n, q: mix(WINE, srgb("#ff5c7c"), 0.5 + 0.3 * n.z), T(x, y, 2.0))
        kit.add(spin([(0, -5.0), (0.7, -4.2), (2.6, -0.6), (2.5, 0.1)], 7), "gold", brass, T(x - 0.6, y, 0))
        kit.add(ball(1.0, 6, 4, 1.9, 0.95, 0.75), "cloth", lambda p, n, q: mix(WINE, srgb("#ff5c7c"), 0.5 + 0.5 * n.z), T(x - 1.0, y, 0.85))


def oriented(origin, along, normal):
    """Matrix whose X axis is `along` and whose Z axis is close to `normal`."""
    x = Vector(along).normalized()
    y = Vector(normal).cross(x).normalized()
    z = x.cross(y)
    m = Matrix((*[(v.x, v.y, v.z, 0) for v in (x, y, z)], (0, 0, 0, 1))).transposed()
    m.translation = Vector(origin)
    return m


def build_wings(kit):
    """Two brass-veined ornamental wings, far too small for the job."""
    shape = [(0.0, -0.5), (6, -2.6), (14, -4.2), (22, -4.2), (28, -2.0), (30.5, 1.6), (29, 4.8), (23, 6.8), (14, 6.0), (6, 3.0), (0, 0.7)]
    n = len(shape)
    for origin, along, normal in (
        ((32.0, 12.5, 74.3), (-0.66, -0.34, 0.60), (-0.10, -0.86, -0.36)),
        ((31.5, 19.0, 75.3), (-0.42, 0.24, 0.80), (-0.30, -0.92, 0.10)),
    ):
        m = oriented(origin, along, normal) @ S(0.9)
        verts = [(x, y, 0) for x, y in shape]
        mid = [(x * 0.94 + 0.6, y * 0.4 + 0.5, 0.35) for x, y in shape]
        for side in (1, -1):
            v = [Vector((x, y, z * side)) for x, y, z in verts + mid]
            f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n, 2 * n))]
            f = [g if side > 0 else g[::-1] for g in f]
            kit.add((v, f), "crystal", lambda p, nn, q: mix(srgb("#d8244a"), srgb("#f59aa0"), smoothstep(1, 26, q.x)), m, sheet=True)
        kit.add(pipe(verts, 0.42, 3, closed=True), "gold", brass, m)
        for a, b in (((1, 0), (29.5, 2.6)), ((7, 0.3), (27, -2.6)), ((9, 0.6), (22, 6.4))):
            kit.add(pipe([(*a, 0), (*b, 0)], 0.44, 4, False), "gold", brass, m)


def build_crown(kit):
    """A crown on top of the balloon, a little askew."""
    p = balloon_point(0.42, math.radians(95))[0]
    m = T(p.x, p.y, p.z + 0.4) @ R("Y", 9) @ R("X", 5) @ S(0.86)
    n = 10
    for side in (1, -1):
        k = 0 if side > 0 else 0.35
        rings = [[Vector(((r - k) * math.cos(TAU * s / n), (r - k) * math.sin(TAU * s / n), z)) for s in range(n)] for r, z in ((5.4, -1.0), (5.7, 1.6))]
        rings.append([Vector(((6.6 if s % 2 else 5.8) * math.cos(TAU * s / n), (6.6 if s % 2 else 5.8) * math.sin(TAU * s / n), 6.6 if s % 2 else 2.7)) for s in range(n)])
        verts, faces = loft(rings, False, False)
        kit.add((verts, faces if side > 0 else [f[::-1] for f in faces]), "gold", brass if side > 0 else BRASS_DARK, m, sheet=True)
    kit.add(spin([(5.3, 1.8), (4.4, 4.2), (2.4, 5.3), (0, 5.6)], 10, cap0=False), "cloth", lambda p, nn, q: mix(WINE_DARK, WINE_LIGHT, 0.5 + 0.5 * nn.z), m)
    for s in range(1, n, 2):
        kit.add(ball(1.0, 6, 3), "crystal", lambda p, nn, q: mix(GLASS_RED, GLASS_HOT, 0.5 + 0.5 * nn.z), m @ T(6.6 * math.cos(TAU * s / n), 6.6 * math.sin(TAU * s / n), 7.1))
    kit.add(pipe([(5.8 * math.cos(TAU * s / n), 5.8 * math.sin(TAU * s / n), -0.7) for s in range(n)], 0.7, 4, closed=True), "gold", brass, m)


# Pivots of the propellers: hub centres, turning around Y.
PROPS = {"palace_prop_a": Vector((-31.0, 8.0, -7.0)), "palace_prop_b": Vector((31.0, 8.0, -7.0))}
PROP_RADIUS = 8.5


def build_propeller(name, spin_way):
    kit = Kit()
    for i in range(3):
        turn = R("Y", 120 * i)
        rings = []
        for t, chord, twist, thick in ((0.0, 0.9, 52, 0.42), (0.22, 2.2, 46, 0.36), (0.5, 3.5, 36, 0.3), (0.78, 3.7, 27, 0.24), (0.94, 2.5, 22, 0.18), (1.0, 0.9, 20, 0.1)):
            z = 0.9 + t * (PROP_RADIUS - 0.9)
            a = math.radians(twist) * spin_way
            ring = []
            for x, y in ((-0.5, 0), (-0.08, -1), (0.5, 0), (-0.08, 1)):
                px, py = x * chord + 0.25 * chord * t * spin_way, y * thick
                ring.append(Vector((px * math.cos(a) - py * math.sin(a), px * math.sin(a) + py * math.cos(a), z)))
            rings.append(ring)
        kit.add(loft(rings[:4], True, False), "wood", lambda p, n, q: mix(WOOD_DARK, srgb("#b57a52"), 0.4 + 0.5 * n.z + 0.05 * q.z), turn)
        kit.add(loft(rings[3:], False, True), "gold", brass, turn)
    kit.add(spin([(1.75, -0.9), (1.8, 0.3), (1.45, 1.1), (0.8, 1.9), (0.0, 2.5)], 8), "gold", brass, R("X", 90))
    obj = kit.build(name)
    return bake_ao(obj, 0.5, 2.0, ground=False)


def rim(a, rx, ry, z, y=0.0):
    """Point of an ellipse around (0, y); a = degrees from the front (-Y) towards +X."""
    return Vector((rx * math.sin(math.radians(a)), y - ry * math.cos(math.radians(a)), z))


def wall_frame(p, n):
    """Matrix of a decoration on a wall: its -Y axis points along the normal n, Z up."""
    y = -Vector(n).normalized()
    z = (Vector((0, 0, 1)) - y * y.z).normalized()
    x = y.cross(z)
    m = Matrix((*[(v.x, v.y, v.z, 0) for v in (x, y, z)], (0, 0, 0, 1))).transposed()
    m.translation = Vector(p)
    return m


def plaster(low=PINK, high=PINK_LIGHT, z0=0.0, z1=20.0):
    """Painted wall: lighter towards the top, dirty at the foot, streaks below the eaves."""

    def color(p, n, q):
        c = mix(low, high, smoothstep(z0, z1, q.z))
        c = mix(c, srgb("#a87a86"), 0.45 * smoothstep(z0 + 3.0, z0, q.z))
        return tuple(x * wobble(p, 0.13, 0.22, 3) for x in c)

    return color


def slate(p, n, q):
    c = mix(PLUM, PLUM_LIGHT, 0.5 + 0.5 * n.z + 0.5 * fbm(p, 2, 0.35, 12))
    return tuple(x * wobble(p, 0.16, 0.7, 6) for x in c)


def cream(p, n, q):
    return tuple(x * (0.86 + 0.16 * n.z) * wobble(p, 0.08, 0.4) for x in CREAM)


# Hull: (share of the rim radius, z)
HULL = [(1.0, -1.2), (1.03, -3.3), (0.95, -6.3), (0.76, -9.4), (0.5, -12.1), (0.27, -14.3), (0.14, -15.6)]
HULL_RX, HULL_RY = 19.6, 14.2


def hull_point(a, v, out=0.0):
    """Point and normal of the hull; v = 0 at the rim, 1 at the bottom."""

    def at(aa, vv):
        t = max(0.0, min(0.999, vv)) * (len(HULL) - 1)
        i = int(t)
        k = HULL[i][0] + (HULL[i + 1][0] - HULL[i][0]) * (t - i)
        return rim(aa, HULL_RX * k, HULL_RY * k, HULL[i][1] + (HULL[i + 1][1] - HULL[i][1]) * (t - i), CY)

    n = (at(a + 2, v) - at(a - 2, v)).cross(at(a, v - 0.05) - at(a, v + 0.05)).normalized()
    return at(a, v) + n * out, n


def build_hull(kit):
    n = 20
    rng = random.Random(9)
    planks = [rng.uniform(0.78, 1.18) for _ in range(n)]
    rings = [[rim(360 * s / n, HULL_RX * k, HULL_RY * k, z, CY) for s in range(n)] for k, z in HULL]
    kit.add(loft(rings, False, True), "wood", lambda p, nn, q: mix(WOOD_DARK, srgb("#a8704c"), 0.55 + 0.4 * nn.z + 0.045 * (p.z + 8)),
            uv=spin_uv([(HULL_RX * k, z) for k, z in HULL], n, 96), tone=lambda i: planks[i % n])
    for a in (-126, -72, -27, 27, 72, 126):
        kit.add(pipe([hull_point(a, v, 0.12)[0] for v in (0.0, 0.17, 0.34, 0.52, 0.7, 0.86, 0.99)], [0.62, 0.62, 0.6, 0.56, 0.5, 0.44, 0.4], 3, False), "gold", brass)
    ring = [[rim(360 * s / n, HULL_RX + d, HULL_RY + d, z, CY) for s in range(n)] for d, z in ((0.1, -2.1), (1.3, -1.3), (1.5, -0.4), (0.7, 0.1))]
    kit.add(loft(ring, False, False), "plaster", cream)
    kit.add((ring[-1], [tuple(range(n))]), "wood", shade(WOOD))
    # The pendant below: a brass pineapple with a lamp.
    kit.add(spin([(2.9, 0.9), (3.4, 0.0), (2.2, -0.9), (1.2, -1.5), (1.5, -2.0)], 10, cap0=False), "gold", brass, T(0, CY, -15.3))
    kit.add(spin([(1.3, -1.9), (2.0, -3.2), (1.5, -4.6), (0, -5.6)], 8, cap0=False), "glow", lambda p, nn, q: mix(EMBER, WARM, smoothstep(-5.4, -2.2, q.z)), T(0, CY, -15.3))
    for a in (-37, 37):
        p, d = hull_point(a, 0.21)
        window(kit, wall_frame(p, d) @ T(0, -0.3, -1.2), 2.4, 2.4, rng.uniform(0.8, 1.05), BRASS_LIGHT, sill=False, round_=True, frame=0.42, bars=False, mat="gold")
    # Two long banners across the planks.
    for a in (-56, 56):
        rows = []
        for j in range(6):
            v = 0.03 + j * 0.125
            half = 8.6 / max(0.45, math.sin(math.acos(max(-1, min(1, math.cos(math.radians(a)))))))
            rows.append([hull_point(a + half * w * (1 + 0.5 * v), v + (0.05 * (abs(w) - 0.5) if j == 5 else 0), 0.75 + 0.22 * (1 if w else -1))[0] for w in (-1, -0.5, 0, 0.5, 1)])
        kit.add(loft(rows, closed=False), "cloth", lambda p, nn, q: mix(WINE_DARK, WINE_LIGHT, 0.62 + 0.6 * nn.z + 0.05 * (p.z + 8)), sheet=True)
        p, d = hull_point(a, 0.33, 1.15)
        crest(kit, wall_frame(p, d) @ R("X", 0), 1.5, rich=False)


def build_balcony(kit):
    arc = [-120 + 15 * i for i in range(17)]
    rx, ry = 10.6, 8.2
    # A scallop shell that grows out of the hull; its lower rings lie further back.
    fine = [-120 + 10 * i for i in range(25)]
    bowl = []
    for k, z, back, ripple in ((0.14, -7.6, 6.0, 0.2), (0.62, -5.4, 2.3, 1.0), (0.93, -2.0, 0.0, 1.0)):
        flute = [1 + (0.055 if i % 2 else -0.05) * ripple for i in range(25)]
        bowl.append([rim(a, rx * k * w, ry * k * w, z + (w - 1) * 5, back) for a, w in zip(fine, flute)])
    ridge = {tuple(round(c, 4) for c in ring[i]) for ring in bowl for i in range(1, 25, 2)}
    kit.add(loft(bowl, closed=False), "plaster", lambda p, nn, q: tuple(c * (1.06 if tuple(round(x, 4) for x in q) in ridge else 0.74) for c in mix(srgb("#d08a9c"), srgb("#ffeedd"), smoothstep(-7.6, -2.0, q.z))), angle=100)
    edge = [[rim(a, rx * k + d, ry * k + d, z) for a in arc] for k, d, z in ((0.9, 0, -2.3), (0.93, 0.3, -1.6), (1.0, 0.4, -1.2), (1.0, 0.4, -0.2), (1.0, 0.0, 0.0))]
    kit.add(loft(edge, closed=False), "plaster", cream)
    kit.add(boss([(0.9 * math.cos(TAU * i / 7), 0.9 * math.sin(TAU * i / 7)) for i in range(7)], 1.5), "gold", brass, T(0, 2.4, -7.0) @ R("X", 58))
    # A sunburst of cream and plum marble, centred on the countess.
    outer = [rim(a, rx, ry, 0.0) for a in arc]
    inner = [rim(a, 3.4, 2.7, 0.0) for a in arc]
    verts, faces = loft([outer, inner], closed=False)  # this order faces up
    kit.add((verts, faces), "plaster", srgb("#fff0dc"), tone=lambda i: 1.0 if i % 2 else 0.42, sheet=True)
    kit.add((inner + [Vector((0, 0, 0))], [(i, i + 1, len(inner)) for i in range(len(inner) - 1)]), "plaster", WINE_LIGHT, sheet=True)
    rest = [Vector((0, 9, 0)), Vector((-10.6, 9, 0)), outer[0], inner[0], Vector((0, 0, 0)), inner[-1], outer[-1], Vector((10.6, 9, 0))]
    kit.add((rest, [(0, i, i + 1) for i in range(1, 7)]), "plaster", srgb("#d9b8ae"), sheet=True)
    # Balustrade
    rail = [rim(a, rx - 0.35, ry - 0.35, 2.75) for a in arc]
    kit.add(pipe(rail, 0.42, 4), "plaster", cream)
    for i, a in enumerate(arc):
        p = rim(a, rx - 0.35, ry - 0.35, 0)
        if i in (0, 5, 11, 16):  # posts with lamps
            kit.add(box(1.25, 1.25, 3.4, 0, 1.12), "plaster", cream, T(p.x, p.y, 1.7) @ R("Z", a))
            kit.add(spin([(0.75, 0), (0.35, 0.35), (0.35, 0.7)], 5, cap0=False), "gold", BRASS, T(p.x, p.y, 3.4))
            kit.add(ball(0.82, 6, 4), "glow", lambda q_, nn, q: mix(EMBER, WARM, 0.6 + 0.5 * q.z), T(p.x, p.y, 4.6))
            kit.add(spin([(0.66, 0), (0.0, 0.95)], 5, cap0=False), "gold", BRASS, T(p.x, p.y, 5.08))
        else:
            kit.add(spin([(0.36, 0), (0.52, 0.8), (0.24, 2.5)], 4, cap0=False, cap1=False, turn=0.5), "plaster", cream, T(p.x, p.y, 0) @ R("Z", a))
    stops = [-105, -75, -45, -15, 15, 45, 75, 105]
    for a, b in zip(stops, stops[1:]):
        p, q_ = rim(a, rx + 0.35, ry + 0.35, 2.7), rim(b, rx + 0.35, ry + 0.35, 2.7)
        d = q_ - p
        swag(kit, T(*((p + q_) / 2)) @ R("Z", math.degrees(math.atan2(d.y, d.x))), d.length, 3.0, 6, 2, tails=False, fringe=False)
    for a in stops:
        p = rim(a, rx + 0.55, ry + 0.55, 2.5)
        kit.add(boss([(0.62 * math.cos(TAU * i / 5), 0.62 * math.sin(TAU * i / 5)) for i in range(5)], 0.35, True), "gold", BRASS_LIGHT, T(*p) @ R("Z", a))


def build_throne(kit):
    m = T(0, 4.4, 0)
    kit.add(spin([(4.3, 0), (4.3, 0.5), (3.6, 0.5), (3.6, 1.0)], 12, 1.0, 0.8), "plaster", lambda p, nn, q: mix(WINE, srgb("#ff9a9a"), 0.15 + 0.35 * nn.z), m)
    kit.add(box(4.7, 3.3, 1.2, 0, 1.05), "gold", brass, m @ T(0, 0, 2.2))
    kit.add(box(4.3, 3.2, 1.0, 0.3), "cloth", lambda p, nn, q: mix(WINE, srgb("#e0406c"), 0.5 + 0.5 * nn.z), m @ T(0, -0.1, 3.2))
    shape = [(-2.0, 0), (2.0, 0), (2.6, 4.6), (2.9, 6.6), (1.5, 6.9), (0.9, 8.2), (0, 8.9), (-0.9, 8.2), (-1.5, 6.9), (-2.9, 6.6), (-2.6, 4.6)]
    back = m @ T(0, 1.75, 2.7) @ R("X", -5)
    kit.add(slab(shape, 0.5), "gold", brass, back)
    kit.add(pipe([(x, -0.35, z) for x, z in shape], 0.34, 3, closed=True), "gold", brass, back)
    pad = inset(shape[:4] + [(0, 7.4)] + shape[9:], 0.55)
    kit.add(boss(pad, 0.55), "cloth", lambda p, nn, q: mix(WINE, srgb("#e0406c"), 0.25 + 0.1 * q.z), back @ T(0, -0.5, 0))
    crest(kit, back @ T(0, -0.35, 9.6), 1.55, back=True)
    for s in (-1, 1):
        kit.add(pipe([(s * 2.3, 1.4, 5.2), (s * 2.75, -0.6, 5.0), (s * 2.8, -1.7, 4.7), (s * 2.7, -1.5, 3.9)], [0.36, 0.42, 0.5, 0.3], 5), "gold", brass, m)
        kit.add(spin([(0.5, 0), (0.28, 0.7), (0.52, 1.5), (0.3, 3.0)], 5, cap0=False), "gold", brass, m @ T(s * 2.3, -1.4, 1.0))
        kit.add(ball(0.62, 5, 3), "crystal", GLASS_RED, back @ T(s * 2.95, -0.2, 7.3))


def rect(hx, hy, z, c=1.0, mid=None):
    """Rectangle with cut corners, anticlockwise from above."""
    front = [(-hx + c, -hy)] + ([(-mid, -hy), (mid, -hy)] if mid else []) + [(hx - c, -hy)]
    ring = [(hx, -hy + c), (hx, hy - c), (hx - c, hy), (-hx + c, hy), (-hx, hy - c), (-hx, -hy + c)] + front
    return [Vector((x, y, z)) for x, y in ring]


def rect_uv(rings):
    """Roof tiles: U along the eaves, V up the slope."""
    uv, v = [], 0.0
    for a, b in zip(rings, rings[1:]):
        n, u, w = len(a), 0.0, 0.0
        rows = []
        for i in range(n):
            p, q, r_, s_ = a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]
            e = (q - p).length
            t = (q - p) / max(e, 1e-6)
            rows.append([(u, v), (u + e, v), (u + (r_ - p).dot(t), v + ((r_ - p) - t * (r_ - p).dot(t)).length), (u + (s_ - p).dot(t), v + ((s_ - p) - t * (s_ - p).dot(t)).length)])
            w = max(w, rows[-1][2][1] - v)
            u += e
        uv += rows
        v += w
    return uv


FRONT = 7.0  # y of the middle part of the facade


def shadow_play(kit, at, dancing):
    """Her servants, seen as shadows on the curtain: a butler with a tray, or a trumpeter."""
    ink = tuple(0.22 * c for c in srgb("#b8441c"))

    def put(points):
        if sum(points[i - 1][0] * points[i][1] - points[i][0] * points[i - 1][1] for i in range(len(points))) < 0:
            points = points[::-1]
        kit.add(([(x, 0, z) for x, z in points], [tuple(range(len(points)))]), "window", ink, at, sheet=True)

    put([(0.10 + 0.42 * math.sin(TAU * i / 7), 1.15 - 0.78 * math.cos(TAU * i / 7)) for i in range(7)])  # belly
    put([(0.02 + 0.27 * math.cos(TAU * i / 6), 2.25 + 0.27 * math.sin(TAU * i / 6)) for i in range(6)])  # head
    put([(0.25, 1.75), (0.95, 1.3), (1.05, 2.0)])  # wing
    if dancing:
        put([(-0.2, 2.2), (-0.2, 2.1), (-0.85, 2.62), (-1.0, 3.05), (-0.62, 2.95)])  # trumpet
        put([(-0.22, 2.44), (0.24, 2.44), (0.1, 3.1)])  # pointed hat
    else:
        put([(-0.2, 2.28), (-0.95, 1.95), (-0.2, 2.14)])  # needle
        put([(-0.2, 2.46), (0.26, 2.42), (0.2, 2.95), (-0.18, 2.98)])  # top hat
        put([(-0.1, 1.72), (-0.72, 1.42), (-0.1, 1.55)])  # arm
        put([(-1.05, 1.40), (-0.4, 1.40), (-0.4, 1.47), (-1.05, 1.47)])  # tray


def build_house(kit):
    house = T(0, CY, 0) @ R("Y", 1.3)
    walls = plaster()
    for (hx0, hy0, z0), (hx1, hy1, z1) in (((12.3, 8.6, 1.6), (12.8, 8.9, 8.4)), ((12.8, 8.9, 9.4), (13.5, 9.4, 16.4))):
        kit.add(loft([rect(hx0, hy0, z0, 1.0, 7.6), rect(hx1, hy1, z1, 1.0, 7.6)], False, False), "plaster", walls, house)
    for rings in (((13.1, 9.3, -0.1), (13.1, 9.3, 1.3), (12.3, 8.6, 1.7)), ((12.8, 8.9, 8.3), (13.4, 9.5, 8.7), (13.3, 9.4, 9.2), (12.8, 8.9, 9.5)), ((13.5, 9.4, 16.3), (14.2, 10.1, 16.9), (14.8, 10.7, 17.6), (14.8, 10.7, 18.1))):
        kit.add(loft([rect(*k) for k in rings], False, False), "plaster", cream, house)
    # Mansard roof with a gilded edge.
    rings = [rect(15.2, 11.1, 17.9, 1.1), rect(13.1, 9.0, 20.0, 1.0), rect(11.7, 7.6, 23.4, 0.9), rect(11.0, 6.9, 26.4, 0.8)]
    kit.add(loft(rings, True, False), "roof", slate, house, uv=rect_uv(rings))
    kit.add(pipe([v + Vector((0, 0, 0.1)) for v in rings[-1]], 0.5, 4, closed=True), "gold", brass, house)
    top = [rect(10.8, 6.7, 26.4, 0.8), rect(4.0, 2.6, 29.6, 0.6)]
    kit.add(loft(top, False, True), "roof", slate, house, uv=rect_uv(top))
    for s in (-1, 1):
        window(kit, house @ T(s * 10.4, -9.4, 19.7) @ R("X", 8), 1.9, 2.3, 0.95, BRASS_LIGHT, sill=False, round_=True, frame=0.4, bars=False, mat="gold")
        kit.add(spin([(1.5, 0), (1.1, 1.2), (0, 2.3)], 6, cap0=False), "roof", slate, house @ T(s * 10.4, -8.4, 21.9) @ R("X", 60))
        window(kit, house @ T(s * 10.0, -8.72, 2.6) @ R("X", 2.5), 2.5, 4.9, 1.0)
        shadow_play(kit, house @ T(s * 10.0, -8.92, 2.6) @ R("X", 2.5) @ S(-s, 1, 1), s > 0)
        mirror(kit, house @ T(s * 10.4, -9.25, 13.0), 1.6, 2.2, 10)
    for x, z, light in ((-7.0, 10.9, 0.9), (0, 10.9, 0.7), (7.0, 10.9, 1.0)):
        window(kit, house @ T(x, 9.4, z) @ R("Z", 180), 2.3, 3.6, light, sill=False, bars=False, steps=3)

    # The middle part with a swinging gable.
    right = [(7.7, 0), (7.8, 16.6), (9.0, 17.0), (9.3, 18.3), (8.3, 19.5), (6.9, 19.3), (6.5, 20.9), (5.5, 22.9), (4.0, 24.1), (4.5, 25.1), (3.9, 26.1), (2.7, 26.2), (1.8, 27.6), (0.0, 28.4)]
    outline = right + [(-x, z) for x, z in reversed(right[:-1])]
    bay = T(0, FRONT + 2.2, 0)
    kit.add(slab(outline, 2.0, 0.3, back=False), "plaster", plaster(z1=28), bay)
    trim = [Vector((x, -1.9, z + 0.05)) for x, z in outline[2:-2]]
    kit.add(pipe(trim, 0.5, 3), "gold", brass, bay)
    face = T(0, FRONT + 0.2, 0)
    for s in (-1, 1):
        kit.add(box(1.5, 0.9, 15.0, 0, 1.08), "plaster", cream, face @ T(s * 6.8, -0.2, 7.5))
        kit.add(box(1.6, 1.2, 1.0, 0, 1.45), "gold", brass, face @ T(s * 6.85, -0.3, 15.0))
        kit.add(box(2.6, 1.9, 0.45, 0, 1.06), "plaster", cream, face @ T(s * 6.85, -0.3, 15.75))
        kit.add(box(2.1, 1.4, 1.0, 0, 0.85), "gold", brass, face @ T(s * 6.75, -0.3, 0.5))
    window(kit, face, 10.4, 13.2, 1.1, BRASS_LIGHT, sill=False, steps=8, frame=0.5, mat="gold")
    crest(kit, face @ T(0, -0.1, 16.3), 1.75)
    mirror(kit, face @ T(0, -0.05, 22.2), 1.9, 2.4, 12)
    kit.add(spin([(0.9, 0), (1.1, 0.7), (0.4, 1.5), (0, 3.6)], 6), "gold", brass, face @ T(0, 1.0, 28.3))
    # Drapes in the great door, tied back.
    for s in (-1, 1):
        rows = []
        for z, a, b in ((13.0, 0.0, 3.4), (11.7, 1.7, 4.7), (9.6, 3.3, 5.3), (6.8, 4.35, 5.5), (6.0, 4.4, 5.45), (3.2, 4.0, 5.8), (0.15, 3.7, 6.1)):
            rows.append([Vector((s * (a + (b - a) * i / 4), -0.62 - (0.42 if i % 2 else 0), z)) for i in range(5)])
        kit.add(loft(rows if s < 0 else [row[::-1] for row in rows], closed=False), "cloth", lambda p, nn, q: mix(WINE_DARK, WINE_LIGHT, 0.75 - 1.6 * (q.y + 0.85) + 0.02 * q.z), face, sheet=True)
        kit.add(pipe([(s * 4.3, -0.6, 6.1), (s * 4.6, -1.2, 6.2), (s * 5.2, -1.2, 6.4), (s * 5.55, -0.5, 6.6)], 0.22, 3), "gold", BRASS, face)
    # Fanfares on both shoulders of the gable.
    for s in (-1, 1):
        for turn, up, size in ((8, 38, 6.0), (38, 26, 7.0), (72, 34, 6.2)):
            horn(kit, face @ T(s * 7.6, 0.6, 19.3) @ R("Z", s * turn) @ R("X", -up), size, 1.0, 6)


def smooth_wall(profile, z):
    """Radius of a wall profile [(radius, z), ...] at height z."""
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        if z <= z1:
            break
    return r0 + (r1 - r0) * (z - z0) / (z1 - z0)


def tower(kit, x, y, h, r, roof, tilt=(0, 0), n=10, z0=0.0, base=False, windows=(), mirrors=(), bend=(0, 0), tone=1.0, finial=True):
    """A crooked tower that gets wider towards the top, with a witch's hat."""
    m = T(x, y, z0) @ R("X", tilt[0]) @ R("Y", tilt[1])
    profile = [(0.84 * r, 0), (0.86 * r, 0.45 * h), (1.0 * r, h - 0.9 * r)]
    pink = plaster(z1=h)
    kit.add(spin(profile, n, cap0=False, cap1=False), "plaster", lambda p, nn, q: tuple(c * tone for c in pink(p, nn, q)), m)
    kit.add(spin([(1.0 * r, h - 0.92 * r), (1.22 * r, h - 0.5 * r), (1.24 * r, h)], n, cap0=False, cap1=False), "plaster", cream, m)
    if base:
        kit.add(spin([(0.0, -2.9 * r), (0.5 * r, -1.6 * r), (0.98 * r, -0.3 * r), (0.84 * r, 0.3)], n, cap1=False), "plaster",
                lambda p, nn, q: mix(srgb("#a9748a"), CREAM, smoothstep(-2.6 * r, -0.3 * r, q.z)), m)
        kit.add(ball(0.36 * r, 5, 3), "gold", brass, m @ T(0, 0, -2.9 * r))
    hat = [(1.62 * r, h - 0.12 * r), (1.16 * r, h + 0.12 * roof), (0.7 * r, h + 0.36 * roof), (0.36 * r, h + 0.66 * roof), (0.09 * r, h + 0.97 * roof)]
    lean = lambda p: p + Vector((bend[0], bend[1], 0)) * max(0.0, (p.z - h) / roof) ** 2 * roof  # noqa: E731
    girth = round(TAU * 1.3 * r * 2) / 2
    kit.add(spin(hat, n, cap1=False, bend=lean), "roof", slate, m, uv=spin_uv(hat, n, girth))
    if finial:
        tip = lean(Vector((0, 0, h + 0.94 * roof)))
        kit.add(spin([(0.13 * r, 0), (0.3 * r, 0.3 * r), (0.1 * r, 0.62 * r), (0, 1.5 * r)], 5), "gold", brass, m @ T(*tip))
    for a, z, w, hh, light in windows:
        low, high = (smooth_wall(profile, zz) for zz in (z, z + hh))
        slope = math.degrees(math.atan2(high - low, hh))
        window(kit, m @ R("Z", a) @ T(0, -low - 0.06, z) @ R("X", slope), w, hh, light, sill=False, bars=False, steps=3, frame=0.3)
    for a, z, rx, rz in mirrors:
        mirror(kit, m @ R("Z", a) @ T(0, -smooth_wall(profile, z + rz) - 0.1, z), rx, rz, 10)


def build_towers(kit):
    tower(kit, -16.2, 12.0, 25.0, 3.6, 13.5, (2, -5), windows=((-6, 13.0, 1.9, 3.4, 1.0), (-68, 8.0, 1.6, 2.8, 0.75), (62, 17.0, 1.5, 2.6, 0.9)), mirrors=((-4, 6.6, 1.4, 1.95),), bend=(-0.16, 0))
    tower(kit, 16.2, 12.0, 16.5, 4.3, 13.5, (1, 6), windows=((8, 9.4, 2.1, 3.6, 0.9), (66, 4.0, 1.7, 3.0, 1.0)), mirrors=((4, 4.6, 1.5, 2.0),), bend=(0.2, 0), tone=0.94)
    tower(kit, -8.0, 27.5, 25.5, 3.2, 10.5, (-1, -2), 8, windows=((180, 12.0, 1.7, 3.0, 0.8),), bend=(0.05, 0), tone=0.9)
    tower(kit, 9.5, 26.5, 23.0, 3.0, 11.0, (-1, 3), 8, windows=((172, 8.0, 1.7, 3.0, 1.0),), bend=(-0.12, 0))
    tower(kit, -20.6, 19.8, 13.5, 2.5, 10.0, (0, -5), 8, base=True, windows=((-52, 6.5, 1.5, 2.8, 1.0),), bend=(-0.14, 0), tone=1.03)
    tower(kit, 20.0, 18.0, 29.0, 2.6, 12.5, (0, 4), 8, base=True, windows=((14, 23.0, 1.6, 3.0, 1.0), (95, 9.0, 1.5, 2.6, 0.75)), bend=(0.12, 0), tone=0.97)
    # A turret on a tower: there can never be too many.
    tower(kit, -20.8, 11.6, 5.8, 1.6, 6.6, (2, -8), 7, 13.0, True, windows=((-24, 1.6, 1.0, 2.0, 1.0),), bend=(-0.12, 0))
    # The cupola. Its needle nearly pricks the balloon, so it wears a cork.
    m = T(0.7, CY, 28.4) @ R("Y", 1.5) @ S(1, 1, 0.82)
    kit.add(spin([(3.4, 0), (3.2, 0.9), (2.5, 1.1), (2.6, 4.3), (3.4, 4.7), (3.4, 5.1)], 8, cap0=False), "plaster", cream, m)
    for a in (0, 90, -90):
        window(kit, m @ R("Z", a) @ T(0, -2.38, 1.3), 1.4, 2.7, 1.0, sill=False, bars=False, steps=3, frame=0.22)
    kit.add(spin([(3.4, 5.0), (4.0, 6.1), (3.5, 7.3), (1.7, 8.4), (0.7, 9.2), (0.3, 10.0), (0.2, 10.7)], 10, cap0=False), "gold", brass, m)
    kit.add(spin([(0.75, 10.3), (0.95, 11.9)], 7), "wood", lambda p, nn, q: tuple(c * wobble(p, 0.3, 1.6) for c in srgb("#d9a878")), m)


def build_engines(kit):
    for name, p in PROPS.items():
        s = 1 if p.x > 0 else -1
        m = T(*p) @ R("X", -90)
        kit.add(spin([(1.2, 0.2), (2.7, 0.9), (3.1, 1.7), (2.8, 2.3)], 10, cap1=False), "gold", brass, m)
        kit.add(spin([(2.7, 2.2), (3.5, 4.0), (3.3, 6.0), (2.6, 7.4)], 10, cap0=False, cap1=False), "crystal", lambda q_, nn, q: mix(GLASS_RED, GLASS_HOT, 0.5 - 0.6 * nn.z), m)
        kit.add(spin([(2.9, 7.2), (3.0, 8.0), (1.8, 9.8), (0.5, 11.4)], 8, cap0=False), "metal", iron, m)
        kit.add(pipe([m @ Vector((3.62 * math.cos(TAU * i / 10), 3.62 * math.sin(TAU * i / 10), 4.8)) for i in range(10)], 0.34, 3, closed=True), "gold", brass)
        horn(kit, T(p.x, p.y + 7.6, p.z + 2.0) @ R("Z", 180 - s * 30) @ R("X", -52), 5.6, 1.0, 6)
        kit.add(pipe([p + Vector((-s * 2.4, 4.8, 0.8)), Vector((s * 24.0, 13.5, -4.4)), Vector((s * 18.0, 14.5, -2.6))], [0.75, 0.6, 0.85], 5), "metal", iron)
        kit.add(pipe([p + Vector((-s * 2.2, 4.8, -1.2)), Vector((s * 22.0, 14.0, -10.4)), Vector((s * 14.8, 15.5, -9.6))], [0.6, 0.5, 0.75], 5), "metal", iron)


def build_rigging(kit):
    rope = lambda p, nn, q: tuple(c * wobble(p, 0.2, 1.0) for c in srgb("#c9a27a"))  # noqa: E731
    # In front heavy chains on brass consoles; ropes spread from them to two ribs each.
    for s, ribs in ((-1, (0.645, 0.77)), (1, (0.225, 0.105))):
        foot, joint = Vector((s * 23.4, 5.0, 0.7)), Vector((s * 23.0, 4.4, 26.5))
        out = Vector((s * 0.80, -0.60, 0))
        # A beam that sticks out of the deck, held by a gilded scroll.
        kit.add(pipe([foot - out * 12.5 + Vector((0, 0, -1.5)), foot + out * 1.5 + Vector((0, 0, -0.9))], [1.15, 0.95], 4), "wood", shade(srgb("#a8704c")))
        kit.add(spin([(1.2, 0), (1.35, 0.5), (0.7, 1.2), (0, 1.9)], 6), "gold", brass, T(*(foot + out * 1.4 + Vector((0, 0, -0.9)))) @ out.to_track_quat("Z", "Y").to_matrix().to_4x4())
        root = hull_point(s * 47, 0.46)[0]
        scroll = [root, root + out * 3.6 + Vector((0, 0, -0.8)), root + out * 8.0 + Vector((0, 0, 0.8)), foot - out * 0.2 + Vector((0, 0, -3.6)), foot + Vector((0, 0, -1.5))]
        kit.add(pipe(scroll, [0.95, 0.75, 0.62, 0.62, 0.8], 5), "gold", brass)
        chain_links(kit, foot + Vector((0, 0, -1.5)), joint, 7.4, 0.8, 0.0, 12, 3)
        kit.add(ball(1.15, 6, 4), "gold", brass, T(*joint))
        for u in ribs:
            kit.add(pipe([joint, balloon_point(u, math.radians(232), out=0.3)[0]], 0.4, 4), "cloth", rope)
    for u, a, side in ((0.36, 300, 125), (0.505, 306, 180), (0.645, 300, -125), (0.105, 285, 113), (0.77, 285, -118)):
        p, q_ = balloon_point(u, math.radians(a), out=0.3)[0], rim(side, HULL_RX + 0.2, HULL_RY + 0.2, 0.0, CY)
        kit.add(pipe([p, q_], 0.34, 3), "cloth", rope)
    # Garlands of little lamps from the cornice to the chains.
    for s in (-1, 1):
        a, b = Vector((s * 9.4, 4.6, 18.2)), Vector((s * 22.6, 4.2, 26.0))
        points = [a.lerp(b, t) + Vector((0, -1.0, -30.0)) * t * (1 - t) for t in (0, 0.19, 0.4, 0.61, 0.81, 1)]
        kit.add(pipe(points, 0.13, 3, False), "cloth", rope)
        for q_ in points[1:-1]:
            kit.add(spin([(0, -1.5), (0.55, -1.1), (0.62, -0.4), (0.2, 0)], 4), "glow", lambda p, nn, q: mix(EMBER, WARM, 0.75 + 0.6 * q.z), T(*q_))


def build_ship(kit):
    for part in (build_hull, build_balcony, build_throne, build_house, build_towers, build_engines, build_rigging):
        before = kit.tris()
        part(kit)
        print(f"  {part.__name__}: {kit.tris() - before}")


def make_palace():
    kit = Kit()
    build_balloon(kit)
    build_tail(kit)
    build_figurehead(kit)
    build_wings(kit)
    build_crown(kit)
    build_ship(kit)
    palace = kit.build("palace")
    children = []
    for name, p in PROPS.items():
        prop = build_propeller(name, 1 if name.endswith("a") else -1)
        prop.location = p
        prop.parent = palace
        children.append(prop)
    bpy.context.view_layer.update()
    return bake_ao(palace, 0.7, 5.0, samples=24, ground=False, skip=("glow", "window", "eye", "crystal"))


# ----------------------------------------------------------------------------------- main

BUILDERS = {
    "palace": make_palace,
    "lampcage": make_lampcage,
    "islet_a": make_islet_a,
    "islet_b": make_islet_b,
    "islet_c": make_islet_c,
    "thornring": make_thornring,
    "chain": make_chain,
    "banner": make_banner,
    "trumpet": make_trumpet,
}
VIEWS = {
    "palace": (0, -6), "banner": (22, 4), "trumpet": (52, 12), "thornring": (20, 6),
    "islet_a": (20, 6), "islet_b": (15, 8), "islet_c": (15, 8),
}


def contact_sheet(objs, columns=3, shrink=3):
    """All previews in one picture, row by row in the order of BUILDERS: left by night, right by day."""
    page = None
    rows = -(-len(objs) // columns)
    for i, obj in enumerate(objs):
        for j, light in enumerate(("night", "day")):
            image = bpy.data.images.load(os.path.join(CAPTURES, f"storm-{obj.name}-{light}.png"), check_existing=False)
            w, h = image.size
            pixels = np.empty(w * h * 4, np.float32)
            image.pixels.foreach_get(pixels)
            bpy.data.images.remove(image)
            tw, th = w // shrink, h // shrink
            tile = pixels.reshape(h, w, 4)[: th * shrink, : tw * shrink].reshape(th, shrink, tw, shrink, 4).mean(axis=(1, 3))
            if page is None:
                page = np.ones((rows * th, columns * 2 * tw, 4), np.float32)
            top, left = (rows - 1 - i // columns) * th, (i % columns * 2 + j) * tw  # images start at the bottom
            page[top : top + th, left : left + tw] = tile
    image = bpy.data.images.new("Sheet", page.shape[1], page.shape[0])
    image.pixels.foreach_set(page.ravel())
    image.filepath_raw, image.file_format = os.path.join(CAPTURES, "sheet-storm.png"), "PNG"
    image.save()
    print("SHEET", image.filepath_raw)


def publish(name, objs):
    """Exports next to the captures first, so that the game never reads a half-written file."""
    draft = export(os.path.join(ROOT, ".captures", f"{name}.tmp.glb"), objs)
    os.makedirs(MODELS, exist_ok=True)
    os.replace(draft, os.path.join(MODELS, name))
    print("PUBLISHED", os.path.join("public", "models", name))


def hero(palace):
    """The palace against a thunderstorm, from slightly below: .captures/models/palace-hero.png"""
    scene = bpy.context.scene
    made = []
    for o in scene.objects:
        o.hide_render = o is not palace and o.parent is not palace

    def add(data, location, look=None):
        obj = link(bpy.data.objects.new(data.name, data))
        obj.location = location
        if look is not None:
            obj.rotation_euler = (Vector(look) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        made.append(obj)
        return obj

    target = Vector((8, 12, 37))
    a, b = math.radians(-13), math.radians(-9)
    eye = target + Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))) * 212
    cam = bpy.data.cameras.new("HeroCam")
    cam.lens, cam.clip_end = 50, 3000
    scene.camera = add(cam, eye, target)
    forward = (target - eye).normalized()

    # Clouds: noise along the view direction, lit by the hidden moon.
    world = bpy.data.worlds.new("Storm")
    world.use_nodes = True
    nt = world.node_tree
    nodes, links = nt.nodes, nt.links
    background = next(n for n in nodes if n.type == "BACKGROUND")

    def node(kind, inputs=None, **settings):
        n = nodes.new(kind)
        for key, value in settings.items():
            setattr(n, key, value)
        for key, value in (inputs or {}).items():
            if hasattr(value, "bl_idname") and value.bl_idname.startswith("NodeSocket"):
                links.new(value, n.inputs[key])
            else:
                n.inputs[key].default_value = value
        return n

    direction = node("ShaderNodeTexCoord").outputs["Generated"]
    stretched = node("ShaderNodeVectorMath", {0: direction, 1: (1.0, 1.0, 1.9)}, operation="MULTIPLY").outputs[0]
    clouds = node("ShaderNodeTexNoise", {"Vector": stretched, "Scale": 5.2, "Detail": 8.0, "Roughness": 0.56, "Distortion": 0.55}).outputs[0]
    moon = (forward + Vector((-0.10, 0, 0.17))).normalized()
    facing = node("ShaderNodeVectorMath", {0: direction, 1: moon}, operation="DOT_PRODUCT").outputs["Value"]
    halo = node("ShaderNodeMapRange", {"Value": facing, "From Min": 0.945, "From Max": 0.9998}, interpolation_type="SMOOTHERSTEP").outputs[0]
    ramp = node("ShaderNodeValToRGB", {"Fac": clouds})
    stops = ((0.30, "#080818"), (0.46, "#151236"), (0.58, "#2c2160"), (0.72, "#574596"))
    for i, (at, color) in enumerate(stops):
        e = ramp.color_ramp.elements[i] if i < 2 else ramp.color_ramp.elements.new(at)
        e.position, e.color = at, (*srgb(color), 1)
    thin = node("ShaderNodeMapRange", {"Value": clouds, "From Min": 0.36, "From Max": 0.70}).outputs[0]
    shine = node("ShaderNodeMath", {0: halo, 1: thin}, operation="MULTIPLY").outputs[0]
    glow = node("ShaderNodeVectorMath", {0: (*srgb("#cfd4ff"),), "Scale": shine}, operation="SCALE").outputs[0]
    glow = node("ShaderNodeVectorMath", {0: glow, "Scale": 1.35}, operation="SCALE").outputs[0]
    links.new(node("ShaderNodeVectorMath", {0: ramp.outputs[0], 1: glow}, operation="ADD").outputs[0], background.inputs["Color"])
    background.inputs["Strength"].default_value = 0.85
    old_world, scene.world = scene.world, world

    def light(kind, color, energy, location, look=(0, 14, 30), size=20.0):
        data = bpy.data.lights.new("Hero", kind)
        data.color, data.energy = srgb(color), energy
        if kind == "SUN":
            data.angle = math.radians(size)
        elif kind == "AREA":
            data.size = size
        else:
            data.shadow_soft_size = size
        return add(data, location, look)

    light("SUN", "#c9d2ff", 8.5, (-60, 150, 130), size=3)
    light("SUN", "#a884ff", 3.0, (150, 90, 10), size=8)
    light("SUN", "#7f8cff", 0.7, (-90, -160, 60), size=40)
    light("AREA", "#ffd9a8", 90000, (-70, -150, 130), (5, 15, 55), 90)
    light("AREA", "#ff5a4a", 7000, (0, 10, 40), (0, 14, 0), 26)
    light("AREA", "#ffb765", 3200, (0, -16, 6), (0, 8, 12), 12)
    for x, y, z in ((-9, 2, 5), (9, 2, 5), (0, 5.5, 13)):
        light("POINT", "#ffb347", 420, (x, y, z), size=1.0)

    # Lightning far behind.
    rng = random.Random(12)

    def bolt(start, end, width, forks):
        points = [Vector(start), Vector(end)]
        for _ in range(5):
            finer = [points[0]]
            for p, q in zip(points, points[1:]):
                side = Vector((rng.gauss(0, 1), 0, rng.gauss(0, 0.5))) * (q - p).length * 0.13
                finer += [(p + q) / 2 + side, q]
            points = finer
        obj = tube("Bolt", points, [width * (1 - 0.8 * i / len(points)) for i in range(len(points))], 5)
        made.append(obj)
        mat = bpy.data.materials.new("Bolt")
        mat.use_nodes = True
        bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Emission Color"].default_value = (*srgb("#dcd6ff"), 1)
        bsdf.inputs["Emission Strength"].default_value = 26
        obj.data.materials.append(mat)
        for _ in range(forks):
            p = points[rng.randrange(6, len(points) - 6)]
            bolt(p, p + Vector((rng.uniform(-60, 60), 0, rng.uniform(-90, -45))), width * 0.5, 0)

    bolt((150, 320, 205), (96, 320, -95), 1.5, 3)
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 48, True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.resolution_x = scene.render.resolution_y = 1200
    scene.render.image_settings.file_format = "PNG"
    out = os.path.join(CAPTURES, "palace-hero.png")
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    scene.view_settings.look = "None"
    soften(out)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    for o in scene.objects:
        o.hide_render = False
    scene.world = old_world
    print("PREVIEW", os.path.relpath(out, ROOT))


def soften(path):
    """A camera-like glow around the lights of a finished picture."""
    image = bpy.data.images.load(path, check_existing=False)
    w, h = image.size
    pixels = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    bright = np.clip(pixels[..., :3] - 0.62, 0, 1) * 1.6
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None, :]
    glow = np.zeros_like(bright)
    for sigma, amount in ((5, 0.30), (18, 0.26), (60, 0.22)):
        blur = np.exp(-2 * (math.pi * sigma) ** 2 * (fx * fx + fy * fy))
        for c in range(3):
            glow[..., c] += amount * np.fft.irfft2(np.fft.rfft2(bright[..., c]) * blur, (h, w))
    pixels[..., :3] = 1 - (1 - np.clip(pixels[..., :3], 0, 1)) * (1 - np.clip(glow, 0, 1))
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw, image.file_format = path, "PNG"
    image.save()
    bpy.data.images.remove(image)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    names = [a for a in args if not a.startswith("-")]
    if "--hero" in args:
        names = names or ["palace"]
    reset()
    objs = []
    for name, build in BUILDERS.items():
        if names and name not in names:
            continue
        obj = build()
        objs.append(obj)
        lo, hi = bounds([obj])
        total = triangles(obj) + sum(triangles(c) for c in obj.children)
        print(f"BUILT {name}: {total} triangles, x {lo.x:.1f}..{hi.x:.1f}, y {lo.y:.1f}..{hi.y:.1f}, z {lo.z:.1f}..{hi.z:.1f}")
    render = "--no-render" not in args
    samples = 20 if "--draft" in args else 48
    if render:
        for obj in objs:
            yaw, pitch = VIEWS.get(obj.name, (25, 10))
            for night in (True, False):
                preview(f"storm-{obj.name}-{'night' if night else 'day'}", [obj], yaw=yaw, pitch=pitch, night=night,
                        samples=samples, ground=obj.name == "lampcage", size=(800, 720), zoom=0.85 if obj.name == "chain" else 1.15)
    if "--hero" in args or (render and not names):
        hero(bpy.data.objects["palace"])
    if not names:
        publish("storm.glb", objs)
        if render:
            contact_sheet(objs)


if __name__ == "__main__":
    main()

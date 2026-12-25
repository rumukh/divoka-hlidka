"""Living and movable things of town.glb: the cat, laundry, chimneys, market and square furniture."""

from lib import decimate, join, paint, sphere, tube, voxel_union
from town_ironwork import GOLD, child, plate
from town_kit import *  # noqa: F403
from town_kit import _square

# --------------------------------------------------------------------------------------- cat

FUR = srgb("#3b3659")
FUR_LIGHT = srgb("#7d76a8")
FUR_DARK = srgb("#211d38")


def _oval(center, radii, rot=(0, 0, 0), seg=20, rings=14):
    return sphere("part", 1.0, center, radii, seg, rings, rotation=rot)


def _fur(p, n=None, _=None):
    """Blue-black fur: moonlight on top, a pale bib, dark below."""
    c = mix(FUR_DARK, FUR, smoothstep(0.0, 0.9, p.z))
    c = mix(c, FUR_LIGHT, 0.35 * smoothstep(1.2, 2.3, p.z))
    if n is not None:
        c = mix(c, FUR_LIGHT, 0.3 * max(0.0, n.z))
    bib = smoothstep(0.3, 0.05, abs(p.x)) * smoothstep(0.8, 1.05, p.z) * smoothstep(1.5, 1.25, p.z) * smoothstep(-0.2, -0.36, p.y)
    return mix(c, srgb("#e6e0f6"), 0.85 * bib)


def eyeball(m, at, r, gaze, iris, pupil=0.3, slit=(0.2, 0.62), seg=10):
    """Half an eyeball whose iris fills the whole eye around a slit pupil.

    The game's eye shader draws from the UVs: u = angle from the gaze / pi, v = pupil / pi; the iris
    ends 0.42 behind the pupil. So the angle is not the real one: it is `pupil` on the edge of the
    slit and stays below pupil + 0.42 everywhere else.
    """
    g = Vector(gaze).normalized()
    s = Vector((0, 0, 1)).cross(g).normalized()
    t = g.cross(s)
    c = Vector(at)
    verts, uv, cols = [c + g * r], [(0.0, pupil / PI)], [iris]
    steps = ((0.0, 0.0), (0.16, 0.12), (0.5, 0.26), (1.0, 0.38))
    for q, past in steps:
        for j in range(seg):
            b = 2 * PI * j / seg
            edge = 1 / math.hypot(math.cos(b) / slit[0], math.sin(b) / slit[1])
            a = edge + (1.55 - edge) * q
            verts.append(c + (g * math.cos(a) + (s * math.cos(b) + t * math.sin(b)) * math.sin(a)) * r)
            uv.append(((pupil + past) / PI, pupil / PI))
            cols.append(mix(iris, srgb("#9be04a"), 0.5 * q))
    faces = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)]
    for i in range(len(steps) - 1):
        for j in range(seg):
            k = (j + 1) % seg
            faces.append((1 + i * seg + j, 1 + (i + 1) * seg + j, 1 + (i + 1) * seg + k, 1 + i * seg + k))
    m.add(verts, faces, "eye", cols, uv=uv)


def eyelid(m, at, r, gaze, close, tilt, col, seg=8):
    """The upper lid: a fur-coloured shell that covers the top of the eye down to `close` (-1 to 1)."""
    g = Vector(gaze).normalized()
    side_ = Vector((0, 0, 1)).cross(g).normalized()
    up = g.cross(side_)
    up, side_ = up * math.cos(tilt) + side_ * math.sin(tilt), side_ * math.cos(tilt) - up * math.sin(tilt)
    c = Vector(at)
    rows = []
    for q in (0.0, 0.5, 1.0):
        e0 = math.asin(max(-1, min(1, close)))
        el = e0 + (PI / 2 - e0) * q
        row = []
        for i in range(seg + 1):
            b = -PI / 2 + PI * i / seg
            d = (g * math.cos(b) + side_ * math.sin(b)) * math.cos(el) + up * math.sin(el)
            row.append(c + d * (r * (1.09 if q else 1.14)))
        rows.append(row)
    k = seg + 1
    faces = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(2) for j in range(seg)]
    m.add([p for row in rows for p in row], faces, "skin", [tint(col, 0.7)] * k + [tint(col, 1.2)] * (2 * k))


def cat():
    """Sitting black cat, half-closed eyes, red collar with a golden bell. Child: the tail."""
    parts = [
        _oval((0, 0.24, 0.5), (0.56, 0.62, 0.52)),
        _oval((0, 0.06, 0.98), (0.4, 0.4, 0.66), (0.22, 0, 0)),
        _oval((0, -0.14, 1.2), (0.3, 0.27, 0.42), (0.1, 0, 0)),
        _oval((0, -0.1, 1.56), (0.24, 0.24, 0.3)),
        _oval((0, -0.24, 1.86), (0.45, 0.37, 0.35)),
        _oval((0, -0.5, 1.755), (0.19, 0.16, 0.115)),
    ]
    for s in (-1, 1):
        parts += [
            _oval((s * 0.42, 0.14, 0.4), (0.25, 0.46, 0.4), (0.15, 0, 0)),
            _oval((s * 0.45, -0.36, 0.1), (0.14, 0.27, 0.105)),
            _oval((s * 0.21, -0.46, 1.76), (0.17, 0.15, 0.12)),
            tube("leg", [(s * 0.17, -0.12, 1.15), (s * 0.19, -0.34, 0.75), (s * 0.165, -0.42, 0.35), (s * 0.165, -0.44, 0.08)], [0.17, 0.135, 0.1, 0.105], 12),
            _oval((s * 0.165, -0.53, 0.085), (0.125, 0.19, 0.09)),
        ]
    body = voxel_union(parts, "body", 0.034, smooth=5, factor=0.5, mat="skin")
    decimate(body, 798)
    for v in body.data.vertices:
        v.co.z = max(v.co.z, 0.0)  # sits flat
    paint(body, lambda p, n, _: _fur(p, n))

    m = Mesh(54)
    with m.label("ears"):
        for s in (-1, 1):
            base, tip = Vector((s * 0.265, -0.19, 2.0)), Vector((s * 0.4, -0.16, 2.5))
            rings, cols = [], []
            pink = srgb("#e790ae")
            for q in (0.0, 0.3, 0.68, 1.0):
                w = 0.225 * (1 - q) ** 0.75 + 0.012
                c = base.lerp(tip, q) + Vector((s * 0.035 * math.sin(PI * q), 0, 0))
                # Left edge, back, right edge, then the hollow inside of the ear.
                shape = ((-1.0, 0.0), (0.0, 0.5), (1.0, 0.0), (0.72, -0.02), (0.0, 0.3), (-0.72, -0.02))
                rings.append([c + Vector((x * w, y * w * 1.1 - 0.02 * abs(x), -0.12 * x * w * s)) for x, y in shape][::-1] if q < 1 else [tip + Vector((0, 0, 0.001 * i)) for i in range(6)])
                fur = tint(_fur(c), 1.15)
                cols += [mix(pink, fur, 0.35 * q), tint(pink, 0.62), mix(pink, fur, 0.35 * q), fur, fur, fur]
            m.loops(rings, "skin", cols)
    with m.label("face"):
        for s in (-1, 1):
            at, gaze = (s * 0.182, -0.475, 1.905), (s * 0.16, -1, 0.05)
            eyeball(m, at, 0.142, gaze, srgb("#ffc22e"))
            eyelid(m, at, 0.142, gaze, 0.3, s * 0.2, mix(FUR, FUR_LIGHT, 0.35))
        with m.at(0, -0.652, 1.79, rx=PI / 2 - 0.35):
            m.lathe([(0.052, -0.02), (0.05, 0.02), (0, 0.05)], 6, "skin", srgb("#f08aa0"))
        dark = srgb("#17132a")

        def line(points, half):
            """A thin dark line on the muzzle: points (x, z) are pressed onto the head."""
            from mathutils.bvhtree import BVHTree

            tree = BVHTree.FromPolygons([v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
            pts = []
            for x, z in points:
                loc = tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))[0]
                pts.append((loc or Vector((x, -0.5, z))) + Vector((0, -0.012, 0)))
            r = [p + Vector((0, 0, half)) for p in pts]
            q = [p - Vector((0, 0, half)) for p in pts]
            n = len(pts)
            m.add(q + r, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], "skin", dark)

        # A crooked, very pleased smile.
        line([(-0.2, 1.735), (-0.13, 1.695), (-0.05, 1.7), (0.0, 1.735), (0.06, 1.7), (0.15, 1.7), (0.235, 1.765)], 0.011)
        pale = srgb("#e9e4ff")
        for s in (-1, 1):
            for dz, dx in ((0.03, 0.62), (-0.03, 0.66), (-0.1, 0.58)):
                a = Vector((s * 0.16, -0.6, 1.755 + dz * 0.5))
                b = Vector((s * dx, -0.5 + abs(dz), 1.76 + dz * 2.6))
                up = Vector((0, 0, 0.012))
                v = [a - up, b, a + up]
                m.add(v + [p + Vector((0, 0.004, 0)) for p in v], [(0, 1, 2), (5, 4, 3)] if s > 0 else [(2, 1, 0), (3, 4, 5)], "skin", pale)
    with m.label("collar"):
        ring = [Vector((math.cos(2 * PI * j / 14) * 0.268, -0.12 + math.sin(2 * PI * j / 14) * 0.262, 1.52 + math.sin(2 * PI * j / 14) * 0.05)) for j in range(14)]
        m.tube(ring, 0.052, 4, "skin", srgb("#e0354a"), closed=True)
        m.ball((0, -0.42, 1.42), 0.088, "gold", GOLD, 8, 5)
    with m.label("paws"):
        for x, y in ((-0.165, -0.71), (0.165, -0.71), (-0.45, -0.625), (0.45, -0.625)):
            for dx in (-0.04, 0.04):
                q = [Vector((x + dx - 0.008, y + 0.02, 0.05)), Vector((x + dx + 0.008, y + 0.02, 0.05)), Vector((x + dx + 0.006, y + 0.04, 0.14)), Vector((x + dx - 0.006, y + 0.04, 0.14))]
                m.add(q, [(0, 1, 2, 3)], "skin", dark)
    extra = m.build("extra", smooth=60, ao=0)
    obj = join([body, extra], "cat")
    shade_smooth(obj, 62)
    bake_ao(obj, 0.55, 0.7, 32, True, ("eye", "glow", "gold"))

    t = Mesh(55)
    path = smooth_path([(0, 0, 0), (0.22, 0.3, -0.02), (0.62, 0.42, 0.12), (0.92, 0.3, 0.52), (0.88, 0.2, 0.98), (0.66, 0.16, 1.28), (0.72, 0.14, 1.56), (0.94, 0.12, 1.6), (1.0, 0.11, 1.44)], 2)
    n = len(path)
    radii = [0.13 * (0.86 + 0.3 * math.sin(PI * min(1, 1.15 * i / n))) * (1 - 0.35 * (i / n) ** 2) for i in range(n)]
    radii[-1] = 0.03
    t.tube(path, radii, 6, "skin", lambda p: mix(FUR, FUR_LIGHT, 0.1 + 0.4 * smoothstep(0.6, 1.6, p.z)), caps=True)
    child(obj, t, "cat_tail", (0, 0.72, 0.2), smooth=60, ao=0.3, reach=0.5)
    total = sum(len(p.vertices) - 2 for p in obj.data.polygons) + t.triangles()
    print(f"cat: {total} triangles ({m.report()})")
    return obj


# ----------------------------------------------------------------------------------- laundry


class Line:
    """A washing line from the origin along x; things hang from it with pegs."""

    def __init__(self, m, length=14.0, sag=1.1):
        self.m, self.length, self.sag = m, length, sag
        rope = srgb("#cdb48a")
        m.tube([(x, 0, self.z(x)) for x in (length * i / 18 for i in range(19))], 0.035, 3, "cloth", rope)
        for x in (0.0, length):
            m.ball((x, 0, 0), 0.1, "cloth", rope, 5, 3)

    def z(self, x):
        q = x / self.length
        return -4 * self.sag * q * (1 - q)

    def peg(self, x):
        z = self.z(x)
        self.m.box((0.1, 0.17, 0.32), (x, 0, z - 0.06), "cloth", vary(srgb("#e0b67c"), self.m.rng, 0.15), skip="b")

    def cloth(self, x, rows, color, wave=0.12, folds=2.2, cols=4, pegs=(), shift=0.0):
        """A hanging piece: rows [(depth, left, right)] relative to x; colour f(u, v) per face."""
        m, rng = self.m, self.m.rng
        ph = rng.random() * 6
        verts, faces, fcol = [], [], []
        z0 = self.z(x)
        for j, (d, a, b) in enumerate(rows):
            for i in range(cols + 1):
                u = i / cols
                px = a + (b - a) * u
                amp = wave * min(1.0, 0.25 + d / 1.2)
                y = amp * math.sin(folds * px * 2 + ph + d * 0.6) + shift * d
                top = self.z(x + px) - z0 if j == 0 else 0.0
                verts.append((x + px, y, z0 + top - d))
        k = cols + 1
        for j in range(len(rows) - 1):
            for i in range(cols):
                c = color((i + 0.5) / cols, (j + 0.5) / (len(rows) - 1))
                faces.append((j * k + k + i, j * k + k + i + 1, j * k + i + 1, j * k + i))
                shade = [1 + 1.1 * verts[v][1] / max(wave, 0.05) * 0.14 for v in faces[-1]]
                fcol.append([tint(c, 1.0 - s + 1.0) for s in shade])
        m.add(verts, faces, "cloth", fcol=fcol)
        for p in pegs:
            self.peg(x + p)

    def shirt(self, x, col, stripe=None, s=1.0, long=True):
        base, other = srgb(col), srgb(stripe) if stripe else None
        color = (lambda u, v: other if other and int(v * 7) % 2 else base)
        rows = [(0.0, -0.34, 0.34), (0.12, -0.62, 0.62), (0.4, -0.58, 0.58), (0.7, -0.55, 0.55), (1.0, -0.57, 0.57), (1.3, -0.6, 0.6), (1.62, -0.64, 0.64), (1.95, -0.68, 0.68)]
        self.cloth(x, [(d * s, a * s, b * s) for d, a, b in rows], color, 0.1, 2.0, 4, (-0.3 * s, 0.3 * s))
        z0 = self.z(x)
        for k in (-1, 1):  # sleeves
            pts = [(0.52, 0.06), (0.95, 0.5), (1.12, 1.0), (1.1, 1.45)] if long else [(0.52, 0.06), (0.85, 0.36), (1.0, 0.6)]
            v, f, c = [], [], []
            for i, (a, d) in enumerate(pts):
                w = 0.22 - 0.02 * i
                nx, nz = (0.7, 0.7) if i < 2 else (0.98, 0.15)
                y = 0.1 * math.sin(i * 1.7 + x)
                v += [(x + k * (a - w * nx * 0.9) * s, y, z0 - (d + w * nz) * s), (x + k * (a + w * nx * 0.9) * s, y + 0.05, z0 - (d - w * nz) * s)]
            for i in range(len(pts) - 1):
                f.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
                c.append(other if other and i % 2 else tint(base, 0.94))
            self.m.add(v, f, "cloth", fcol=c)

    def sock(self, x, col, stripe=None, s=1.0, flip=1):
        base, other = srgb(col), srgb(stripe) if stripe else tint(srgb(col), 0.8)
        z0 = self.z(x)
        spine = [((0.0, 0.0), 0.15), ((0.0, 0.18), 0.15), ((0.01, 0.4), 0.15), ((0.0, 0.62), 0.155), ((0.03, 0.82), 0.17), ((0.16, 0.98), 0.16), ((0.34, 1.03), 0.14), ((0.46, 1.03), 0.07)]
        v, f, c = [], [], []
        for i, ((a, d), w) in enumerate(spine):
            (a0, d0), (a1, d1) = spine[max(i - 1, 0)][0], spine[min(i + 1, len(spine) - 1)][0]
            t = Vector((a1 - a0, d1 - d0)).normalized()
            y = 0.05 * math.sin(i * 0.9 + x)
            for q in (-1, 1):
                v.append((x + flip * (a + q * t.y * w) * s, y, z0 - (d - q * t.x * w) * s))
        for i in range(len(spine) - 1):
            f.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            c.append(other if i % 2 == 0 else base)
        self.m.add(v, f, "cloth", fcol=c)
        self.peg(x)

    def trousers(self, x, col, s=1.0):
        c = srgb(col)
        plain = lambda u, v: tint(c, 1.0 - 0.12 * (int(v * 6) % 2))
        self.cloth(x, [(0.0, -0.5 * s, 0.5 * s), (0.14 * s, -0.5 * s, 0.5 * s), (0.7 * s, -0.56 * s, 0.56 * s)], plain, 0.07, 2.0, 4, (-0.42 * s, 0.42 * s))
        z = self.z(x) - 0.7 * s
        for k in (-1, 1):
            v, f = [], []
            for i, (d, a, b) in enumerate(((0.0, 0.0, 0.56), (0.55, 0.06, 0.58), (1.1, 0.12, 0.56), (1.5, 0.14, 0.52))):
                y = 0.09 * math.sin(i * 1.3 + k + x)
                v += [(x + k * a * s, y, z - d * s), (x + k * (a + b) / 2 * s, y - 0.06, z - d * s), (x + k * b * s, y, z - d * s)]
            for i in range(3):
                f += [(3 * i, 3 * i + 3, 3 * i + 4, 3 * i + 1), (3 * i + 1, 3 * i + 4, 3 * i + 5, 3 * i + 2)]
            self.m.add(v, f, "cloth", fcol=[tint(c, 0.92 + 0.12 * (i % 2)) for i in range(6)])


def laundry_a():
    """Line with a sheet, striped shirt, socks and a small shirt. Origin at the left end."""
    m = Mesh(52)
    line = Line(m)
    white = srgb("#f4f0ff")
    line.shirt(1.5, "#f6f2ff", "#4a78d0", 1.15)
    for x, c, d, f in ((3.05, "#ff6f5e", "#ffe3b8", 1), (3.75, "#ff6f5e", "#ffe3b8", 1)):
        line.sock(x, c, d, 1.25, f)
    sheet = lambda u, v: srgb("#b9a6e8") if v > 0.86 else white
    line.cloth(6.35, [(d, -1.75 - 0.03 * d, 1.75 + 0.05 * d) for d in (0, 0.45, 0.95, 1.45, 1.95, 2.35, 2.75)], sheet, 0.2, 1.7, 8, (-1.7, 0.0, 1.7))
    line.trousers(9.35, "#5f7fc4", 1.2)
    line.shirt(11.35, "#ffc24a", None, 0.85, False)
    for x, c, d in ((12.45, "#5fc9a8", "#f4f0ff"), (12.98, "#5fc9a8", "#f4f0ff")):
        line.sock(x, c, d, 0.9)
    obj = m.build("laundry_a", ground=False, ao=0.25, reach=0.5, smooth=70)
    print(f"laundry_a: {m.triangles()} triangles")
    return obj


def laundry_b():
    """Line with a patchwork quilt, a nightgown, long stockings and a red spotted cloth."""
    m = Mesh(53)
    line = Line(m, sag=1.25)
    for x, c, d in ((0.95, "#8f6fe0", "#ffd76a"), (1.55, "#8f6fe0", "#ffd76a")):
        line.sock(x, c, d, 1.45)
    gown = srgb("#ffd9e6")
    line.cloth(3.35, [(0.0, -0.32, 0.32), (0.2, -0.5, 0.5), (0.7, -0.5, 0.5), (1.2, -0.68, 0.68), (1.8, -0.86, 0.86), (2.35, -1.0, 1.0), (2.6, -1.04, 1.04)], lambda u, v: srgb("#ff8fb4") if v > 0.86 or 0.2 < v < 0.3 else gown, 0.13, 2.4, 6, (-0.28, 0.28))
    patches = [srgb(c) for c in ("#e8605a", "#f2b04a", "#5fa8d8", "#7cc48a", "#c58ae0", "#f7e6c4", "#3f6fb8")]
    rng = random.Random(5)
    table = [[rng.choice(patches) for _ in range(7)] for _ in range(6)]
    line.cloth(6.8, [(0.45 * j, -1.7, 1.7) for j in range(7)], lambda u, v: table[min(5, int(v * 6))][min(6, int(u * 7))], 0.17, 1.6, 7, (-1.65, -0.5, 0.6, 1.65))
    line.shirt(9.75, "#7cc4a0", "#f6f2ff", 1.1)
    red = srgb("#d8404e")
    line.cloth(11.7, [(0.0, -0.62, 0.62), (0.35, -0.62, 0.62), (0.7, -0.62, 0.62), (1.05, -0.62, 0.62), (1.4, -0.62, 0.62)], lambda u, v: srgb("#fff3e6") if (int(u * 6) + int(v * 4)) % 2 else red, 0.1, 2.3, 6, (-0.56, 0.56))
    line.sock(12.95, "#ff9a5c", "#fff0d8", 1.0)
    obj = m.build("laundry_b", ground=False, ao=0.25, reach=0.5, smooth=70)
    print(f"laundry_b: {m.triangles()} triangles")
    return obj


# ---------------------------------------------------------------------------------- chimneys


def _brick_patch(m, x, y, z, w, h, rz, col="#c4674a"):
    """A place where the plaster has fallen off: a few rows of bricks standing proud."""
    rng = m.rng
    with m.at(x, y, z, rz=rz), m.label("bricks"):
        rows = max(2, round(h / 0.26))
        for j in range(rows):
            k = 1 - abs(2 * (j + 0.5) / rows - 1) * 0.55
            half = w / 2 * k
            shift = 0.17 if j % 2 else 0.0
            u = -half + shift
            while u < half - 0.12:
                b = min(half, u + 0.36)
                m.panel(u + 0.02, b - 0.02, j * 0.26 + 0.02, j * 0.26 + 0.24, 0.07, 0.03, "plaster", vary(srgb(col), rng, 0.2), side=False)
                u += 0.36


def chimney_a():
    """Tall crooked chimney with two pots, bare bricks and climbing irons."""
    m = Mesh(31)
    chimney(m, 0, 0, 0, 5.4, 1.7, 1.35, style="pots", body="#dba27c", lean=(0.07, 0.01), bent=0.16, twist=0.2)
    _brick_patch(m, 0.2, -0.75, 1.0, 1.0, 0.9, 0.05)
    with m.label("irons"):
        for k in range(4):
            z = 1.0 + 0.72 * k
            x = 0.87 + 0.07 * z + 0.02 * k
            m.tube([(x, -0.2, z), (x + 0.22, -0.2, z), (x + 0.22, 0.2, z), (x, 0.2, z)], 0.035, 3, "metal", srgb("#5a5770"))
    obj = m.build("chimney_a", storybook(31, 6.0, (0.01, 0), 0.05, 4.0, 0.06), reach=1.2)
    print(f"chimney_a: {m.triangles()} triangles ({m.report()})")
    return obj


def chimney_b():
    """Big chimney with its own tiled roof, a glow inside and a star on top."""
    m = Mesh(32)
    c = chimney(m, 0, 0, 0, 5.4, 1.8, 1.8, style="roofed", body="#efd0a4", lean=(-0.04, 0.02), bent=0.1, twist=0.16, roof=tile_paint("#c9603f", 5, 4, 7))
    with m.label("glow"):
        for i in range(4):
            with m.at(c.x, c.y, c.z, rz=0.16 + i * PI / 2):
                m.add([(-0.3, -0.47, 0.06), (0.3, -0.47, 0.06), (0.3, -0.47, 0.8), (-0.3, -0.47, 0.8)], [(0, 1, 2, 3)], "glow", [srgb("#ff9a3c"), srgb("#ff9a3c"), srgb("#5a1c10"), srgb("#5a1c10")])
        z = c.z + 1.08 + 1.8 * 0.55
        m.lathe_between((c.x, c.y, z - 0.1), (c.x, c.y, z + 0.4), 0.04, 0.03, 4, "gold", srgb("#a87a3a"))
        star(m, c.x, c.y, z + 0.6, 0.3, 0.07, GOLD, 5)
    _brick_patch(m, -0.1, -0.98, 0.9, 1.1, 1.0, 0.03)
    obj = m.build("chimney_b", storybook(32, 6.0, (0.0, 0.01), 0.05, -4.0, 0.06), reach=1.2)
    print(f"chimney_b: {m.triangles()} triangles ({m.report()})")
    return obj


def chimney_c():
    """Low, wide chimney with three pots of different height, one with a turning cowl."""
    m = Mesh(33)
    rng = m.rng
    w, d, h = 2.3, 1.2, 2.3
    body = plaster_paint("#c98f78", 33, damp=0)
    ring = lambda k, z, e=0.0: _square(w * k + e, d * k + e, 0.14, z)
    with m.label("body"):
        m.loops([ring(1.1, 0), ring(1.0, 0.8), ring(0.96, h - 0.3), ring(0.96, h, 0.28)], "plaster", body)
        m.loops([ring(0.96, h, 0.28), ring(0.96, h + 0.08, 0.46), ring(0.96, h + 0.26, 0.4), ring(0.96, h + 0.34, 0.2)], "plaster", srgb("#e3d5c0"), cap1=True)
    clay_, soot = srgb("#c96a45"), srgb("#2b2230")
    with m.label("pots"):
        for i, (x, k) in enumerate(((-0.72, 0.9), (0.0, 1.35), (0.74, 0.7))):
            with m.at(x, 0, h + 0.3, rx=rng.uniform(-0.08, 0.08), ry=rng.uniform(-0.1, 0.1)):
                c = vary(clay_, rng, 0.18)
                m.lathe([(0.3, 0), (0.22, k * 0.75), (0.3, k * 0.88), (0.26, k)] + ([(0.18, k)] if i == 1 else []), 7, "plaster", c)
                if i == 1:
                    iron = srgb("#6d6a84")
                    m.lathe([(0.2, k - 0.05), (0.2, k + 0.3)], 8, "metal", iron)
                    m.tube([(0.0, -0.3, k + 0.42), (0.0, 0.05, k + 0.42), (0.0, 0.34, k + 0.36)], [0.27, 0.24, 0.05], 8, "metal", tint(iron, 1.2))
                    m.fan((0, -0.1, k + 0.42), [(math.cos(2 * PI * j / 8) * 0.27, -0.3, k + 0.42 + math.sin(2 * PI * j / 8) * 0.27) for j in range(8)], "metal", soot)
                    fin = [(0.0, 0.2, k + 0.45), (0.0, 0.62, k + 0.4), (0.0, 0.7, k + 0.85), (0.0, 0.25, k + 0.7)]
                    m.add(fin + [(x - 0.01, y, z) for x, y, z in fin], [(0, 1, 2, 3), (7, 6, 5, 4)], "metal", iron)
                else:
                    m.lathe([(0.26, k), (0, k * 0.7)], 7, "plaster", soot)
    _brick_patch(m, 0.45, -0.62, 0.7, 1.2, 0.8, 0.0)
    obj = m.build("chimney_c", storybook(33, 4.0, (0.03, 0), 0.04, 3.0, 0.06), reach=1.2)
    print(f"chimney_c: {m.triangles()} triangles ({m.report()})")
    return obj


# ----------------------------------------------------------------------------- market, square


def flowerbox():
    """Window box, 3 wide, full of geraniums. The back stands on the plane y = 0, base at z = 0."""
    m = Mesh(57)
    rng = m.rng
    box = srgb("#a8653f")
    with m.label("box"):
        d, h = 0.72, 0.62
        m.add([(-1.5, -d + 0.02, 0), (1.5, -d + 0.02, 0), (1.5, -d + 0.02, h), (-1.5, -d + 0.02, h)], [(0, 1, 2, 3)], "wood", tint(box, 0.3))
        for i in range(3):  # three boards in front, each its own colour
            z0, z1 = h * i / 3, h * (i + 1) / 3 - 0.015
            m.add([(-1.5, -d, z0), (1.5, -d, z0), (1.5, -d - 0.03, z1), (-1.5, -d - 0.03, z1)], [(0, 1, 2, 3)], "wood", vary(box, rng, 0.16))
        for s in (-1, 1):
            x = s * 1.5
            q = [(x, -d, 0), (x, 0, 0), (x, 0, h), (x, -d, h)]
            m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "wood", tint(box, 0.8))
            m.box((0.12, 0.1, h + 0.08), (s * 1.47, -d - 0.02, h / 2 + 0.04), "wood", tint(box, 1.25), skip="b")
        m.add([(-1.5, -d, 0), (1.5, -d, 0), (1.5, 0, 0), (-1.5, 0, 0)], [(3, 2, 1, 0)], "wood", tint(box, 0.4))
        m.add([(-1.5, -d, h - 0.004), (1.5, -d, h - 0.004), (1.5, 0, h - 0.004), (-1.5, 0, h - 0.004)], [(0, 1, 2, 3)], "wood", srgb("#4a3428"))
        m.add([(-1.5, 0, 0), (1.5, 0, 0), (1.5, 0, h), (-1.5, 0, h)], [(3, 2, 1, 0)], "wood", tint(box, 0.7))
        m.box((3.0, 0.12, 0.07), (0, -d - 0.02, h), "wood", tint(box, 1.2), skip="lr")
        for x in (-0.8, 0.0, 0.8):
            pts = [(0, -1.1), (0.95, 0.1), (0.85, 0.75), (0.4, 0.95), (0, 0.5), (-0.4, 0.95), (-0.85, 0.75), (-0.95, 0.1)]
            m.add([(x + p * 0.14, -d - 0.04, h * 0.52 + q * 0.14) for p, q in pts], [(0, 1, 2, 3, 4), (0, 4, 5, 6, 7)], "wood", srgb("#ffe6c4"))
    with m.label("leaves"):
        for i in range(9):
            q = (i + 0.5) / 9 - 0.5
            s = rng.uniform(0.95, 1.3)
            leaf_card(m, "bush", (q * 2.8, -0.42 + rng.uniform(-0.1, 0.1), h - 0.15), (q * 0.9, -0.5 + 0.35 * (i % 2), 1), (0, -1, 0.4), 1.15 * s, 1.05 * s, (0.82, 1.0, 0.76), 0.1)
        for i, q in enumerate((-0.47, -0.36, -0.14, 0.13, 0.4, 0.49)):
            s = rng.uniform(0.65, 0.95)
            leaf_card(m, "ivy", (q * 2.9, -d + 0.05, h - 0.02), (q * 0.2, -0.3, -1), (0, -1, 0.1), 0.55 * s, 0.52 * s, (0.78, 0.98, 0.72), 0.08, low=0.03)
    with m.label("flowers"):
        reds = ("#ff4f6d", "#ff7b8a", "#ff3f5a", "#ffc2d4")
        n = 9
        for i in range(n):  # geranium heads: a ball of flowers on a stalk
            q = (i + 0.5 + rng.uniform(-0.2, 0.2)) / n - 0.5
            c = Vector((q * 2.9, rng.uniform(-0.95, -0.45), h + (0.35 if i % 2 else 0.8) + rng.uniform(-0.1, 0.18)))
            col = srgb(reds[i % 4])
            m.ball(tuple(c), 0.13, "petal", tint(col, 0.55), 5, 2)
            for j in range(5):
                a = 2 * PI * j / 4 + i
                d = Vector((math.cos(a), -0.75, math.sin(a) + 0.35)) if j else Vector((0.1, -1, 0.5))
                blossom(m, c + d.normalized() * 0.13, rng.uniform(0.12, 0.155), vary(col, rng, 0.12), d, True)
    obj = m.build("flowerbox", ao=0.5, reach=0.7)
    print(f"flowerbox: {m.triangles()} triangles ({m.report()})")
    return obj


def heart(m, x, y, z, s, thick, mat, col, icing=None):
    """A gingerbread heart, visible from both sides."""
    pts = [(0, -1.05), (0.7, -0.3), (1.0, 0.25), (0.88, 0.75), (0.45, 0.92), (0, 0.55), (-0.45, 0.92), (-0.88, 0.75), (-1.0, 0.25), (-0.7, -0.3)]
    out = [(x + p * s, z + q * s) for p, q in pts]
    wall(m, out, (), mat, col, 0, y=y - thick)
    wall(m, out, (), mat, col, 0, y=y + thick, back=True)
    m.loops([[(p, y + thick, q) for p, q in out], [(p, y - thick, q) for p, q in out]], mat, tint(col, 0.7))
    if icing:
        inner = [(x + p * s * 0.72, z + q * s * 0.72 + 0.03 * s) for p, q in pts]
        a, b = offset(inner, 0.07 * s), offset(inner, -0.07 * s)
        n = len(pts)
        m.add([(p, y - thick - 0.012, q) for p, q in a + b], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat, icing)


def stall():
    """Market stall with a striped awning, apples, pumpkins and gingerbread hearts."""
    m = Mesh(58)
    rng = m.rng
    wood = srgb("#96663f")
    with m.label("table"):
        for i in range(9):  # front boards
            a, b = -2.3 + 4.6 * i / 9, -2.3 + 4.6 * (i + 1) / 9
            m.add([(a + 0.015, -1.05, 0.0), (b - 0.015, -1.05, 0.0), (b - 0.015, -1.05, 1.32), (a + 0.015, -1.05, 1.32)], [(0, 1, 2, 3)], "wood", vary(wood, rng, 0.2))
        for s in (-1, 1):
            q = [(s * 2.3, -1.05, 0), (s * 2.3, 0.7, 0), (s * 2.3, 0.7, 1.32), (s * 2.3, -1.05, 1.32)]
            m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "wood", tint(wood, 0.8))
        m.add([(-2.3, -1.0, 0.0), (2.3, -1.0, 0.0), (2.3, -1.0, 1.32), (-2.3, -1.0, 1.32)], [(0, 1, 2, 3)], "wood", tint(wood, 0.25))
        m.add([(-2.3, 0.7, 0.0), (2.3, 0.7, 0.0), (2.3, 0.7, 1.32), (-2.3, 0.7, 1.32)], [(3, 2, 1, 0)], "wood", tint(wood, 0.6))
        m.box((4.9, 2.1, 0.14), (0, -0.2, 1.39), "wood", tint(wood, 1.25))
        for sx in (-1, 1):
            for y, h in ((-1.15, 3.42), (0.75, 4.1)):
                m.box((0.17, 0.17, h), (sx * 2.32, y, h / 2), "wood", vary(wood, rng, 0.12), skip="ud")
    with m.label("awning"):
        red, cream = srgb("#d9443c"), srgb("#fff0d2")
        n = 10
        for i in range(n):
            a, b = -2.7 + 5.4 * i / n, -2.7 + 5.4 * (i + 1) / n
            c = red if i % 2 else cream
            sag = lambda x, q: -0.22 * math.sin(PI * q) - 0.05 * math.cos(x * 2)
            rows = [(-1.95, 3.3, 0.0), (-0.6, 3.92, 0.5), (0.95, 4.45, 1.0)]
            v = [(x, y, z + sag(x, q)) for y, z, q in rows for x in (a, b)]
            m.add(v, [(0, 1, 3, 2), (2, 3, 5, 4)], "cloth", [c, c, tint(c, 0.92), tint(c, 0.92), c, c])
            za, zb = v[0][2], v[1][2]
            mid = (a + b) / 2
            m.add([(a, -1.95, za), (a, -2.0, za - 0.3), (mid, -2.02, (za + zb) / 2 - 0.5), (b, -2.0, zb - 0.3), (b, -1.95, zb)], [(0, 1, 2, 3, 4)], "cloth", tint(c, 0.95))
    with m.label("goods"):
        for x, kind in ((-1.55, "apple"), (0.05, "pumpkin"), (1.6, "apple")):
            with m.at(x, -0.55, 1.46, rx=0.22):
                m.box((1.3, 0.9, 0.3), (0, 0, 0.15), "wood", vary(srgb("#c4935e"), rng, 0.12), skip="ud")
                p = [(-0.65, -0.45), (0.65, -0.45), (0.65, 0.45), (-0.65, 0.45)]
                m.loops([[(u, v, 0.3) for u, v in p], [(u * 0.92, v * 0.9, 0.3) for u, v in p], [(u * 0.92, v * 0.9, 0.18) for u, v in p]], "wood", srgb("#a87a4e"))
                m.add([(-0.62, -0.42, 0.2), (0.62, -0.42, 0.2), (0.62, 0.42, 0.2), (-0.62, 0.42, 0.2)], [(0, 1, 2, 3)], "wood", srgb("#5a3f2c"))
                if kind == "apple":
                    cols = ("#e8433c", "#f06a3c", "#d6323f") if x < 0 else ("#a9cf4e", "#c8d84f", "#8fbf4a")
                    for j in range(5):
                        m.ball((-0.42 + 0.42 * (j % 3) + 0.2 * (j // 3), -0.2 + 0.38 * (j // 3), 0.33 + 0.03 * (j // 3)), 0.21, "skin", vary(srgb(cols[j % 3]), rng, 0.1), 6, 3)
                else:
                    for px, r in ((-0.32, 0.36), (0.36, 0.3)):
                        ring = lambda k, z, r=r, px=px: [(px + math.cos(2 * PI * j / 10) * r * k * (1.0 if j % 2 else 0.88), math.sin(2 * PI * j / 10) * r * k * (1.0 if j % 2 else 0.88), z) for j in range(10)]
                        z = 0.2
                        m.loops([ring(0.6, z), ring(1.0, z + r * 0.55), ring(0.72, z + r * 1.15)], "skin", [tint(srgb("#f58a2c"), 1.1 if j % 2 else 0.75) for _ in range(3) for j in range(10)])
                        m.fan((px, 0, z + r * 1.05), ring(0.72, z + r * 1.15), "skin", srgb("#e0761f"))
                        m.lathe_between((px, 0, z + r), (px + 0.06, 0, z + r * 1.6), 0.05, 0.035, 4, "skin", srgb("#6f8a45"))
        for i, x in enumerate((-1.7, -1.05, 1.05, 1.7)):
            z = 2.62 - 0.12 * (i % 2)
            m.lathe_between((x, -1.45, z + 0.2), (x, -1.5, 3.4), 0.015, 0.015, 3, "cloth", srgb("#e8505a"))
            heart(m, x, -1.45, z, 0.27, 0.04, "skin", srgb("#a3592c"), srgb(("#fff4ec", "#ffb8cc")[i % 2]))
    with m.at(0, -1.45, 0):
        lantern(m, 0, 0, 3.3, 0.38, 0.25)
    obj = m.build("stall", ao=0.6, reach=1.2)
    print(f"stall: {m.triangles()} triangles ({m.report()})")
    return obj


def golden_bat(m, x, y, z, s):
    """A small gilded bat with spread wings: the guardian of the town."""
    gold = srgb("#f5b84e")
    half = [(0.0, -0.62), (0.15, -0.36), (0.34, -0.1), (0.62, -0.3), (0.86, 0.04), (1.2, -0.12), (1.4, 0.26), (1.76, 0.2), (1.95, 0.86), (1.5, 0.74), (1.16, 0.98), (0.7, 0.5), (0.3, 0.34)]
    outline = half + [(-p, q) for p, q in reversed(half[1:])]
    with m.at(x, y, z, scale=(s, s, s)), m.label("bat"):
        start = len(m.co)
        plate(m, outline, 0.12, 0.04, "gold", gold, sharp=True)
        inv = m.m.inverted()
        for i in range(start, len(m.co)):  # wings swing back
            p = inv @ m.co[i]
            m.co[i] = m.m @ Vector((p.x, p.y + 0.22 * abs(p.x) ** 1.4, p.z))
        for sx in (-1, 1):  # finger bones
            for tip in ((0.62, -0.28), (1.2, -0.1)):
                a, b = Vector((sx * 1.12, 0, 0.9)), Vector((sx * tip[0], 0, tip[1]))
                bow = lambda p: (p.x, 0.22 * abs(p.x) ** 1.4 - 0.05, p.z)
                m.tube([bow(a), bow(a.lerp(b, 0.5)), bow(b)], 0.032, 3, "gold", tint(gold, 1.2))
        m.ball((0, -0.06, 0.08), 0.27, "gold", tint(gold, 1.05), 7, 4, (0.9, 0.9, 1.35))
        m.ball((0, -0.12, 0.58), 0.27, "gold", tint(gold, 1.12), 7, 4, (1.05, 0.95, 0.9))
        for sx in (-1, 1):
            m.lathe_between((sx * 0.16, -0.08, 0.72), (sx * 0.3, -0.06, 1.18), 0.13, 0.015, 4, "gold", gold)
            m.ball((sx * 0.1, -0.35, 0.62), 0.055, "metal", srgb("#2c2440"), 4, 2)


def fountain():
    """Town fountain: eight-sided basin, shining water, a column with a golden bat."""
    m = Mesh(59)
    stone, pale = stone_paint("#b9ad9e", 59, damp=0.6, moss=0.6), srgb("#d9cdba")
    n, ph = 8, PI / 8
    with m.label("basin"):
        m.lathe([(4.1, 0), (4.1, 0.24), (3.3, 0.3)], n, "stone", stone, phase=ph)
        m.lathe([(3.4, 0.26), (3.25, 0.5), (3.2, 1.05), (3.5, 1.2), (3.5, 1.4), (3.4, 1.46), (2.98, 1.46), (2.9, 1.0)], n, "plaster", lambda p: mix(pale, srgb("#7d8a6a"), 0.5 * smoothstep(0.7, 0.2, p.z) + 0.25 * max(0, fbm(p, 2, 0.8, 4))), phase=ph)
        water = lambda p: mix(srgb("#1d5f8f"), srgb("#8fe6f2"), 0.35 + 0.5 * math.sin(math.hypot(p.x, p.y) * 4.5) * 0.5 + 0.25 * fbm(p, 2, 1.2, 2))
        ring = lambda r, z, k=12: [(math.cos(2 * PI * j / k) * r, math.sin(2 * PI * j / k) * r, z) for j in range(k)]
        m.loops([ring(3.05, 1.16), ring(2.2, 1.18), ring(1.3, 1.16), ring(0.5, 1.18)], "crystal", water)
    with m.label("column"):
        m.lathe([(0.95, 1.0), (0.85, 1.5), (0.45, 1.75), (0.36, 2.4), (0.5, 2.9), (1.45, 3.2), (1.55, 3.42), (1.36, 3.42), (1.2, 3.3)], 9, "plaster", pale)
        m.loops([ring(1.38, 3.36, 9), ring(0.4, 3.38, 9)], "crystal", water)
        m.lathe([(0.42, 3.2), (0.2, 3.85), (0.3, 4.25), (0.1, 4.5)], 8, "plaster", pale, cap1=True)
        golden_bat(m, 0, 0, 4.95, 0.78)
    with m.label("jets"):
        for k in range(4):
            a = PI / 2 * k + PI / 4
            c, s = math.cos(a), math.sin(a)
            pts = [(c * r, s * r, z) for r, z in ((1.42, 3.4), (1.75, 3.3), (2.0, 2.75), (2.16, 1.95), (2.24, 1.15))]
            m.tube(pts, [0.08, 0.075, 0.07, 0.08, 0.12], 4, "crystal", srgb("#bff4ff"))
            splash = [(c * 2.24 + math.cos(2 * PI * j / 6) * 0.3, s * 2.24 + math.sin(2 * PI * j / 6) * 0.3, 1.19) for j in range(6)]
            m.fan((c * 2.24, s * 2.24, 1.34), splash, "crystal", srgb("#9fe6f5"), tip_col=srgb("#f0ffff"))
    obj = m.build("fountain", ao=0.6, reach=1.2)
    print(f"fountain: {m.triangles()} triangles ({m.report()})")
    return obj


def well():
    """Old well: a ring of field stones, a crooked shingle roof, a bucket on the rope."""
    m = Mesh(60)
    rng = m.rng
    wood = srgb("#8a5c3c")
    with m.label("ring"):
        n, rows = 9, 3
        m.lathe([(1.4, 0), (1.4, 1.5)], n, "plaster", srgb("#4a4450"))
        for j in range(rows):
            z0, z1 = 0.48 * j, 0.48 * (j + 1)
            for i in range(n):
                a0, a1 = 2 * PI * (i + 0.5 * (j % 2)) / n, 2 * PI * (i + 1 + 0.5 * (j % 2)) / n
                r = 1.5 + rng.uniform(-0.05, 0.07)
                g = 0.035
                pts = lambda rr, e: [(math.cos(a) * rr, math.sin(a) * rr, z) for a, z in ((a0 + e, z0 + e), (a1 - e, z0 + e), (a1 - e, z1 - e), (a0 + e, z1 - e))]
                col = vary(mix(srgb("#b7aa9c"), srgb("#7d8a62"), 0.55 if j == 0 else 0.1), rng, 0.2)
                m.loops([pts(1.4, 0.0), pts(r, g)], "plaster", [tint(col, 0.5)] * 4 + [col] * 4, cap1=True)
        m.lathe([(1.4, 1.4), (1.64, 1.44), (1.62, 1.6), (1.14, 1.66), (1.08, 0.4)], n, "plaster", lambda p: vary(srgb("#cfc2b0"), rng, 0.12))
        m.fan((0, 0, 0.5), [(math.cos(2 * PI * i / n) * 1.12, math.sin(2 * PI * i / n) * 1.12, 0.5) for i in range(n)], "crystal", srgb("#1c3a6a"), tip_col=srgb("#5f9ae0"))
    with m.label("frame"):
        for s in (-1, 1):
            m.beam((s * 1.42, 0, 1.3), (s * 1.36, 0, 4.0), 0.26, 0.3, "wood", vary(wood, rng, 0.1), up=(0, 1, 0), caps=False)
            m.beam((s * 1.4, 0, 3.0), (s * 1.2, -0.85, 3.75), 0.15, 0.15, "wood", tint(wood, 0.9), up=(1, 0, 0), caps=False)
        m.lathe_between((-1.6, 0, 2.55), (1.75, 0, 2.55), 0.13, 0.13, 6, "wood", tint(wood, 1.15), cap=True)
        m.lathe_between((-0.4, 0, 2.55), (0.4, 0, 2.55), 0.2, 0.2, 6, "cloth", srgb("#cdb48a"), cap=True)
        m.tube([(1.75, 0, 2.55), (1.8, 0, 2.55), (1.82, -0.35, 2.3), (2.1, -0.35, 2.3)], 0.045, 4, "metal", srgb("#5a5770"), caps=True)
        m.lathe_between((0.2, -0.2, 2.5), (0.2, -0.24, 1.95), 0.03, 0.03, 3, "cloth", srgb("#cdb48a"))
        with m.at(0.2, -0.24, 1.42, ry=0.12):
            m.lathe([(0.24, 0), (0.33, 0.46), (0.27, 0.46), (0.25, 0.3)], 8, "wood", tint(wood, 1.3), cap0=True)
            m.lathe([(0.29, 0.12), (0.31, 0.2)], 8, "metal", srgb("#6d6a84"))
            m.fan((0, 0, 0.38), [(math.cos(2 * PI * i / 8) * 0.31, math.sin(2 * PI * i / 8) * 0.31, 0.38) for i in range(8)], "crystal", srgb("#2f6aa0"), tip_col=srgb("#8fd0f0"))
    r = Saddle(1.95, -2.05, 2.05, 3.55, 5.15, sag=0.22, kick=0.06, bend=0.08, lump=0.05, seed=6)
    moss = tile_paint("#b8593f", 60, 3.5, 5.2, 0.8)
    with m.at(rz=PI / 2):
        saddle_roof(m, r, moss, thick=0.14, ny=3, ts=(0, 0.5, 1.0), soffit=0.8, front=0.5, back=0.5)
        for s in (-1, 1):
            eave_tiles(m, r, s, r.y0, r.y1, moss, 1.02, over=0.16, length=0.4, fine=True)
            under = [r.at(s, r.y0 + 0.1 + (r.y1 - r.y0 - 0.2) * j / 3, t) + Vector((0, 0, -0.13)) for t in (0.02, 0.5, 0.97) for j in range(4)]
            faces = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(2) for j in range(3)]
            m.add(under, [tuple(reversed(f)) for f in faces] if s > 0 else faces, "wood", tint(wood, 0.6))
        ridge_tiles(m, ridge_line(r), moss, 0.15, 1.05)
        for y in (-1.3, 1.3):  # closed gables
            pts = [(-1.45, 3.72), (1.45, 3.72), (0, 4.85)]
            wall(m, pts, (), "wood", tint(wood, 1.05), 0, y=y, back=y > 0)
            wall(m, pts, (), "wood", tint(wood, 0.6), 0, y=y * 0.97, back=y < 0)
    obj = m.build("well", storybook(60, 5.0, (0.01, 0.0), 0.02, 2.0, 0.05), ao=0.65, reach=1.1)
    print(f"well: {m.triangles()} triangles ({m.report()})")
    return obj


def lampion():
    """Paper sky lantern, 1.8 tall; the opening is at z = 0, the flame just inside."""
    m = Mesh(61)
    n = 12
    prof = [(0.46, 0.0), (0.6, 0.28), (0.74, 0.68), (0.8, 1.08), (0.7, 1.44), (0.42, 1.7)]
    hot, warm, top = srgb("#ffe9a8"), srgb("#ff9a4a"), srgb("#e0503f")
    rings, cols = [], []
    for r, z in prof:
        ring = []
        for j in range(n):
            a = 2 * PI * j / n
            k = r * (1.0 if j % 2 else 0.94) * (1 + 0.04 * math.sin(3 * a + z * 4))
            ring.append((math.cos(a) * k, math.sin(a) * k, z + 0.02 * math.sin(5 * a)))
            c = mix(hot, warm, z / 0.8) if z < 0.8 else mix(warm, top, (z - 0.8) / 0.9)
            cols.append(tint(c, 1.0 if j % 2 else 0.8))
        rings.append(ring)
    m.loops(rings, "cap", cols)
    m.fan((0, 0, 1.8), rings[-1], "cap", cols[-n:], tip_col=tint(top, 0.85))
    shrink = lambda ring, k: [(x * k, y * k, z) for x, y, z in ring]
    m.loops([shrink(rings[0], 0.97)[::-1], shrink(rings[2], 0.8)[::-1]], "cap", [hot] * n + [srgb("#ffd27a")] * n)
    m.loops([shrink(rings[0], 0.96), [(x * 1.04, y * 1.04, z - 0.01) for x, y, z in rings[0]], [(x * 1.03, y * 1.03, 0.06) for x, y, z in rings[0]]], "cap", srgb("#a8683a"))
    m.lathe([(0, 0.02), (0.13, 0.14), (0.1, 0.3), (0, 0.52)], 6, "glow", [srgb("#ff9a3c")] * 6 + [srgb("#ffe27a")] * 8)
    obj = m.build("lampion", ground=False, ao=0)
    print(f"lampion: {m.triangles()} triangles")
    return obj


MARKET = (chimney_a, chimney_b, chimney_c, laundry_a, laundry_b, cat, flowerbox, stall, fountain, well, lampion)

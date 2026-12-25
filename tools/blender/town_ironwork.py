"""Clockwork and iron things of town.glb: clock face, cogwheels, bell, pendulum, lamps, weathercock."""

from town_kit import *  # noqa: F403
from town_landmarks import crescent

GOLD = srgb("#ffc552")
IRON = srgb("#5a5770")
DARK = srgb("#2c2944")


def child(parent, m, name, at, **kwargs):
    """A moving part with its own pivot, built around the origin of `m`."""
    obj = m.build(name, **{"ground": False, "reach": 0.8, "ao": 0.5, **kwargs})
    obj.parent = parent
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.location = at
    return obj


def brass_paint(seed=0, base="#e6a544", bright="#ffd684", dull="#8a6638", patina=0.35):
    """Old brass: polished patches, brown corners, a breath of verdigris."""
    base, bright, dull, green = srgb(base), srgb(bright), srgb(dull), srgb("#6fae92")

    def f(p):
        a = fbm(p, 3, 0.55, seed)
        c = mix(base, bright, a * 1.5) if a > 0 else mix(base, dull, -a * 1.5)
        return mix(c, green, patina * smoothstep(0.1, 0.6, fbm(p, 2, 0.8, seed + 7)))

    return f


def revolve(m, profile, n, mat, col, phase=0.0):
    """A closed ring around z; `profile` [(radius, z)] runs up the inside and down the outside."""
    rings = []
    for j in range(n):
        a = phase + 2 * PI * j / n
        rings.append([(math.cos(a) * r, math.sin(a) * r, z) for r, z in profile])
    m.loops(rings + rings[:1], mat, col)


def stroke(m, points, half, y, height, mat, col, closed=False, both=False, ends=True):
    """A raised ribbon with a ridge along a line of (x, z) points, facing -Y (and +Y with `both`)."""
    right, left = offset(points, half, closed), offset(points, -half, closed)
    n = len(points)
    v = [(x, y, z) for x, z in right] + [(x, y - height, z) for x, z in points] + [(x, y, z) for x, z in left]
    f = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        f += [(i, j, n + j, n + i), (n + i, n + j, 2 * n + j, 2 * n + i)]
    if ends and not closed:
        f += [(2 * n, 0, n), (n - 1, 3 * n - 1, 2 * n - 1)]
    m.add(v, f, mat, col)
    if both:
        w = [(x, 2 * y - yy, z) for x, yy, z in v]
        m.add(w, [tuple(reversed(q)) for q in f], mat, col)


def plate(m, outline, thick, bevel, mat, col, back_col=None, sharp=False):
    """A cut-out metal shape with bevelled edges, visible from both sides (centred on y = 0)."""
    t = thick / 2
    inner = offset(outline, -bevel)
    wall(m, inner, (), mat, col, grid=0, y=-t)
    wall(m, inner, (), mat, back_col or col, grid=0, y=t, back=True)
    ring = lambda pts, y: [(x, y, z) for x, z in pts]
    edge = t - bevel * 0.7
    m.loops([ring(inner, t), *([ring(outline, 0)] if sharp else [ring(outline, edge), ring(outline, -edge)]), ring(inner, -t)], mat, col)


# ------------------------------------------------------------------------------------- clock

DIGITS = {
    "0": [[(0.3 + 0.27 * math.sin(2 * PI * i / 10), 0.5 + 0.5 * math.cos(2 * PI * i / 10)) for i in range(10)]],
    "1": [[(0.06, 0.74), (0.34, 1.0), (0.34, 0.0)]],
    "2": [[(0.03, 0.76), (0.12, 0.93), (0.31, 1.0), (0.52, 0.9), (0.55, 0.68), (0.38, 0.42), (0.03, 0.03), (0.6, 0.03)]],
    "3": [[(0.04, 0.9), (0.28, 1.0), (0.52, 0.88), (0.5, 0.64), (0.25, 0.54), (0.54, 0.42), (0.57, 0.17), (0.32, 0.0), (0.02, 0.1)]],
    "4": [[(0.45, 0.0), (0.45, 1.0), (0.02, 0.3), (0.64, 0.3)]],
    "5": [[(0.55, 0.98), (0.13, 0.98), (0.08, 0.54), (0.34, 0.62), (0.57, 0.46), (0.56, 0.17), (0.32, 0.0), (0.03, 0.09)]],
    "6": [[(0.5, 0.98), (0.22, 0.82), (0.05, 0.46), (0.09, 0.15), (0.31, 0.0), (0.55, 0.13), (0.55, 0.4), (0.34, 0.54), (0.08, 0.38)]],
    "7": [[(0.02, 0.98), (0.58, 0.98), (0.22, 0.0)]],
    "8": [[(0.3 + 0.21 * math.sin(2 * PI * i / 7), 0.77 + 0.22 * math.cos(2 * PI * i / 7)) for i in range(7)], [(0.3 + 0.27 * math.sin(2 * PI * i / 8), 0.27 + 0.27 * math.cos(2 * PI * i / 8)) for i in range(8)]],
}
DIGITS["9"] = [[(0.6 - x, 1.0 - z) for x, z in line] for line in DIGITS["6"]]
CLOSED = {"0", "8"}


def numeral(m, text, x, z, h, y, mat, col, half=0.075):
    """A number from raised strokes, centred at (x, z)."""
    widths = [0.42 if d == "1" else 0.6 for d in text]
    total = sum(widths) + 0.22 * (len(text) - 1)
    u = -total / 2
    for d, w in zip(text, widths):
        for line in DIGITS[d]:
            stroke(m, [(x + (u + a) * h, z + (b - 0.5) * h) for a, b in line], half * h, y, 0.05 * h + 0.03, mat, col, d in CLOSED)
        u += w + 0.22


def clock_face():
    """Glowing dial, 1 to 12, minute marks. Hands point to 12 at rest and turn around Y."""
    m = Mesh(42)
    n = 32
    ring = lambda r, y: [(math.cos(2 * PI * i / n) * r, y, math.sin(2 * PI * i / n) * r) for i in range(n)]
    with m.label("dial"):
        glow = [srgb(c) for c in ("#fff0c4", "#ffd98a", "#ffb95a", "#f59a3c")]
        rings = [ring(5.35, 0.0), ring(4.3, -0.02), ring(2.4, -0.04)]
        cols = [glow[3]] * n + [glow[2]] * n + [glow[1]] * n
        m.loops(rings, "window", cols)
        m.fan((0, -0.05, 0), rings[-1], "window", [glow[1]] * n, tip_col=glow[0])
    with m.label("frame"):
        brass = brass_paint(3, patina=0.15)
        m.loops([ring(5.9, 0.45), ring(6.0, 0.15), ring(5.9, -0.36), ring(5.55, -0.42), ring(5.3, -0.12), ring(5.3, 0.02)], "gold", brass)
        m.fan((0, 0.45, 0), ring(5.9, 0.45)[::-1], "metal", srgb("#6a6480"))
        for i in range(12):  # studs on the frame
            a = PI / 6 * (i + 0.5)
            with m.at(math.cos(a) * 5.72, -0.37, math.sin(a) * 5.72, rx=PI / 2):
                m.lathe([(0.14, 0), (0, 0.13)], 5, "gold", srgb("#ffe0a0"))
    ink = srgb("#4a2a20")
    with m.label("marks"):
        for i in range(60):
            a = PI / 2 - PI / 30 * i
            c, s = math.cos(a), math.sin(a)
            if i % 5:
                stroke(m, [(c * 4.82, s * 4.82), (c * 5.12, s * 5.12)], 0.055, -0.04, 0.06, "metal", ink, ends=False)
            else:
                r0, r1, w = 4.52, 5.16, 0.15
                pts = [(c * r0, s * r0), (c * 4.84 + s * w, s * 4.84 - c * w), (c * r1, s * r1), (c * 4.84 - s * w, s * 4.84 + c * w)]
                m.fan((c * 4.84, -0.16, s * 4.84), [(x, -0.03, z) for x, z in pts], "gold", srgb("#c98524"), tip_col=GOLD)
        for i in range(1, 13):
            a = PI / 2 - PI / 6 * i
            numeral(m, str(i), math.cos(a) * 3.72, math.sin(a) * 3.72, 1.12, -0.05, "metal", ink, 0.085)
    obj = m.build("clock_face", ground=False, ao=0.35, reach=0.6, samples=24)

    hour = Mesh(43)
    with hour.label("hands"):
        pts = [(-0.14, -0.55), (0.14, -0.55), (0.17, 0.0), (0.13, 1.55), (0.52, 1.95), (0.42, 2.35), (0.0, 3.05), (-0.42, 2.35), (-0.52, 1.95), (-0.13, 1.55), (-0.17, 0.0)]
        plate(hour, pts, 0.14, 0.045, "metal", DARK)
        hour.fan((0, -0.13, 2.15), [(0.0, -0.075, 1.8), (0.22, -0.075, 2.12), (0.0, -0.075, 2.6), (-0.22, -0.075, 2.12)], "gold", srgb("#c98524"), tip_col=GOLD)
    minute = Mesh(44)
    with minute.label("hands"):
        pts = [(-0.11, -0.95), (0.11, -0.95), (0.13, 0.0), (0.08, 3.55), (0.3, 3.75), (0.0, 4.75), (-0.3, 3.75), (-0.08, 3.55), (-0.13, 0.0)]
        plate(minute, pts, 0.12, 0.04, "metal", DARK)
        star(minute, 0, -0.06, 3.86, 0.17, 0.05, GOLD, 4, back=False)
        minute.ball((0, 0, -1.02), 0.2, "metal", DARK, 7, 4)
        with minute.at(0, -0.05, 0, rx=PI / 2):
            minute.lathe([(0.4, 0), (0.42, 0.08), (0.24, 0.2), (0, 0.25)], 10, "gold", GOLD)
    child(obj, hour, "clock_hour", (0, -0.32, 0), ao=0)
    child(obj, minute, "clock_minute", (0, -0.52, 0), ao=0)
    print(f"clock_face: {m.triangles() + hour.triangles() + minute.triangles()} triangles ({m.report()})")
    return obj


# --------------------------------------------------------------------------------- cogwheels


def _cog(m, r, teeth, w, b, rim, mat, col, tip_col, n):
    """Rim and chunky teeth around z. The pitch radius is `r`, so r and teeth fit together."""
    pitch, root, tip = 2 * PI / teeth, r - 0.4, r + 0.36
    inner = root - rim
    with m.label("rim"):
        revolve(m, [(inner, -w + b), (inner, w - b), (inner + b, w), (root, w), (root, -w), (inner + b, -w)], n, mat, col, pitch * 0.5)
    with m.label("teeth"):
        for k in range(teeth):
            a = pitch * k
            shade = m.rng.uniform(0.88, 1.1)
            p = []
            for q, rr, zz in ((0.3, root - 0.12, w), (0.17, tip, w * 0.86)):
                for s in (-1, 1):
                    c, d = math.cos(a + s * q * pitch), math.sin(a + s * q * pitch)
                    p += [(c * rr, d * rr, -zz), (c * rr, d * rr, zz)]
            # p: root right (back, front), root left, tip right, tip left
            f = [(1, 5, 7, 3), (0, 2, 6, 4), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6)]
            c0, c1 = tint(tip_col, 0.6 * shade), tint(tip_col, 1.1 * shade)
            m.add(p, f, mat, [c0, c0, c0, c0, c1, c1, c1, c1])
    return inner


def _hub(m, r, w, mat, col, axle=0.35):
    with m.label("hub"):
        n = 12
        m.lathe([(axle, -w * 1.5), (axle, -w * 1.15), (r * 0.8, -w * 1.1), (r, -w * 0.75), (r, w * 0.75), (r * 0.8, w * 1.1), (axle, w * 1.15), (axle, w * 1.5)], n, mat, col, cap0=True, cap1=True)


def gear_a():
    """Large brass wheel, 28 teeth, six swinging spokes on an iron hub."""
    m = Mesh(61)
    brass = brass_paint(11)
    with m.at(rx=PI / 2):
        w = 0.62
        inner = _cog(m, 7.0, 28, w, 0.14, 0.85, "gold", brass, srgb("#f0b452"), 28)
        with m.label("spokes"):
            for k in range(6):
                a = PI / 3 * k
                rings = []
                for q, half in ((0.0, 0.62), (0.35, 0.4), (0.7, 0.36), (1.0, 0.58)):
                    rr = 1.25 + (inner + 0.1 - 1.25) * q
                    t = a + 0.34 * math.sin(PI * q)
                    c, d = math.cos(t), math.sin(t)
                    z = w * 0.52
                    rings.append([(c * rr + d * half, d * rr - c * half, 0), (c * rr, d * rr, -z), (c * rr - d * half, d * rr + c * half, 0), (c * rr, d * rr, z)])
                m.loops(rings, "gold", brass)
        _hub(m, 1.5, w, "metal", IRON, 0.5)
        with m.label("bolts"):
            for k in range(6):
                a = PI / 3 * (k + 0.5)
                for s in (-1, 1):
                    with m.at(math.cos(a) * 1.02, math.sin(a) * 1.02, s * w * 1.08, rx=0 if s > 0 else PI):
                        m.lathe([(0.17, 0), (0.14, 0.12), (0, 0.15)], 5, "gold", GOLD)
            for k in range(7):
                a = 2 * PI / 7 * (k + 0.5)
                rr = inner + 0.44
                for s in (-1, 1):
                    with m.at(math.cos(a) * rr, math.sin(a) * rr, s * w, rx=0 if s > 0 else PI):
                        m.lathe([(0.15, 0), (0, 0.1)], 5, "metal", IRON)
    obj = m.build("gear_a", ground=False, ao=0.6, reach=1.4)
    print(f"gear_a: {m.triangles()} triangles ({m.report()})")
    return obj


def gear_b():
    """Iron wheel, 18 teeth, a plate with moon-shaped windows and a brass star."""
    m = Mesh(62)
    iron = brass_paint(21, "#6d6a86", "#a9a7c4", "#4d3f48", 0.0)
    brass = brass_paint(22)
    with m.at(rx=PI / 2):
        w = 0.55
        inner = _cog(m, 4.5, 18, w, 0.12, 0.6, "metal", iron, srgb("#8a87a6"), 18)
    # The plate: five round windows, each with a crescent of metal left inside.
    t = 0.24
    with m.label("plate"):
        n = 18
        outline = [(math.cos(2 * PI * (i + 0.5) / n) * (inner + 0.12), math.sin(2 * PI * (i + 0.5) / n) * (inner + 0.12)) for i in range(n)]
        holes = []
        for k in range(5):
            a = 2 * PI * k / 5 + PI / 2
            cx, cz = math.cos(a) * 2.1, math.sin(a) * 2.1
            holes.append([(cx + math.cos(2 * PI * i / 10) * 0.82, cz + math.sin(2 * PI * i / 10) * 0.82) for i in range(10)])
        wall(m, outline, holes, "metal", iron, 0, y=-t)
        wall(m, outline, holes, "metal", iron, 0, y=t, back=True)
        for h in holes:
            m.loops([[(x, -t, z) for x, z in h], [(x, t, z) for x, z in h]], "gold", brass)
    with m.at(rx=PI / 2):
        _hub(m, 0.95, w, "gold", brass, 0.4)
    star(m, 0, 0, 0, 1.5, 0.52, srgb("#f0b452"), 5, "gold", 0.55)
    obj = m.build("gear_b", ground=False, ao=0.6, reach=1.1)
    print(f"gear_b: {m.triangles()} triangles ({m.report()})")
    return obj


def gear_c():
    """Small copper pinion, 10 teeth, five stout spokes."""
    m = Mesh(63)
    copper = brass_paint(31, "#d07a4a", "#ffb48a", "#7a3f30", 0.5)
    with m.at(rx=PI / 2):
        w = 0.5
        inner = _cog(m, 2.5, 10, w, 0.1, 0.42, "gold", copper, srgb("#e08c58"), 20)
        with m.label("spokes"):
            for k in range(5):
                a = 2 * PI * k / 5
                c, d = math.cos(a), math.sin(a)
                rings = []
                for rr, half in ((0.45, 0.3), (inner + 0.06, 0.2)):
                    z = w * 0.6
                    rings.append([(c * rr - d * half, d * rr + c * half, 0), (c * rr, d * rr, -z), (c * rr + d * half, d * rr - c * half, 0), (c * rr, d * rr, z)][::-1])
                m.loops(rings, "gold", copper)
        _hub(m, 0.68, w, "metal", IRON, 0.28)
    obj = m.build("gear_c", ground=False, ao=0.6, reach=0.7)
    print(f"gear_c: {m.triangles()} triangles ({m.report()})")
    return obj


# ----------------------------------------------------------------------------- bell, pendulum


def bell():
    """Bronze bell on an oak headstock (along x). The origin is the axle; the clapper hangs inside."""
    m = Mesh(44)
    bronze = brass_paint(41, "#cf9142", "#ffcf80", "#7a5334", 0.75)

    def metal(p):
        r = math.hypot(p.x, p.y)
        c = bronze(p)
        k = smoothstep(-5.3, -5.9, p.z)  # polished sound bow
        return mix(c, srgb("#ffd37c"), 0.6 * k if r > 2.6 else 0.0)

    outer = [(2.95, -6.0), (3.0, -5.8), (2.76, -5.3), (2.84, -5.18), (2.62, -5.0), (2.2, -4.1), (1.93, -2.8), (2.0, -2.68), (1.84, -2.5), (1.66, -1.9), (1.2, -1.52), (0, -1.42)]
    inner = [(0, -1.8), (1.4, -2.1), (1.8, -3.6), (2.72, -5.9)]
    n = 18
    with m.label("bell"):
        m.lathe(outer, n, "gold", metal)
        dark = srgb("#6b4a32")
        rows = [[(math.cos(2 * PI * j / n) * r, math.sin(2 * PI * j / n) * r, z) for j in range(n)] for r, z in (outer[0], *reversed(inner[1:]))]
        m.loops([r[::-1] for r in rows], "gold", dark)
        m.fan((0, 0, inner[0][1]), rows[-1][::-1], "gold", tint(dark, 0.7))
        for k in range(6):
            a = PI / 3 * k + PI / 6
            with m.at(math.cos(a) * 2.02, math.sin(a) * 2.02, -3.45, rz=a + PI / 2, rx=-0.2):
                star(m, 0, 0, 0, 0.32, 0.1, srgb("#ffdf98"), 5, back=False)
    with m.label("headstock"):
        oak = wood_paint("#8a5a3a", 4)
        m.beam((-2.3, 0, 0.12), (2.3, 0, 0.12), 0.85, 0.95, "wood", oak, bow=0.28, segs=3, chamfer=0.22)
        for s in (-1, 1):
            m.lathe_between((s * 2.2, 0, 0), (s * 2.75, 0, 0), 0.17, 0.17, 7, "metal", IRON, cap=True)
            m.sweep([(s * 1.3, -0.47, 0), (s * 1.3, 0.47, 0)], [(-0.16, -0.5), (0.16, -0.5), (0.16, 0.86), (-0.16, 0.86)], "metal", IRON, shut=True)
            for y in (-0.3, 0.3):  # iron straps from the crown over the beam
                m.tube([(s * 0.25, y, -1.5), (s * 0.55, y * 1.6, -1.0), (s * 0.5, y * 1.5, 0.1)], 0.12, 5, "gold", bronze)
        m.lathe([(0.5, -1.5), (0.34, -1.1), (0.34, 0.1)], 7, "gold", bronze)
    obj = m.build("bell", ground=False, ao=0.6, reach=1.4)
    c = Mesh(45)
    c.tube([(0, 0, 0.1), (0, 0, -3.6)], [0.13, 0.17], 5, "metal", IRON)
    c.lathe([(0, -4.55), (0.3, -4.45), (0.55, -4.05), (0.46, -3.65), (0.17, -3.3)], 8, "metal", tint(IRON, 1.15))
    child(obj, c, "bell_clapper", (0, 0, -1.85))
    print(f"bell: {m.triangles() + c.triangles()} triangles ({m.report()})")
    return obj


def pendulum():
    """Gridiron pendulum with a brass moon; hangs from the origin, 14 long."""
    m = Mesh(46)
    brass = brass_paint(51)
    with m.label("rods"):
        for x, mat, col in ((-0.26, "metal", IRON), (0.0, "gold", srgb("#e0a245")), (0.26, "metal", IRON)):
            m.lathe_between((x, 0, -11.0), (x, 0, -0.9), 0.075, 0.075, 5, mat, col)
        for z in (-1.0, -4.3, -7.6, -10.6):
            m.box((0.86, 0.3, 0.26), (0, 0, z), "gold", brass)
        m.lathe([(0.1, -0.95), (0.16, -0.55), (0.3, -0.35), (0.3, -0.12), (0.0, 0.0)], 7, "gold", brass)
    with m.at(0, 0, -12.1), m.label("bob"):
        r, n = 1.62, 20
        ring = lambda k, y: [(math.cos(2 * PI * i / n) * r * k, y, math.sin(2 * PI * i / n) * r * k) for i in range(n)]
        m.loops([ring(0.9, 0.3), ring(1.0, 0.0), ring(0.9, -0.3), ring(0.82, -0.24)], "gold", brass)
        m.fan((0, -0.34, 0), ring(0.82, -0.24), "metal", srgb("#4a5aa8"), tip_col=srgb("#6a7cc8"))
        m.fan((0, 0.42, 0), ring(0.9, 0.3)[::-1], "gold", brass)
        crescent(m, -0.05, 0.0, 0.92, -0.26, 0.2, srgb("#ffe0a0"), turn=0.35, n=8)
        for x, z, s in ((0.62, 0.72, 0.2), (0.92, 0.1, 0.27), (0.6, -0.5, 0.17)):
            star(m, x, -0.3, z, s, 0.1, GOLD, 4, back=False)
    with m.label("bob"):
        m.lathe([(0.0, -14.0), (0.14, -13.85), (0.2, -13.7), (0.1, -13.6)], 6, "gold", brass)
    obj = m.build("pendulum", ground=False, ao=0.5, reach=0.9)
    print(f"pendulum: {m.triangles()} triangles ({m.report()})")
    return obj


# ------------------------------------------------------------------------------------- lamps


def curl(m, x, z, r, turns, start, rad, mat, col, side_=1, n=10, y=0.0):
    """A wrought-iron spiral in the xz plane, starting at (x, z) and rolling up."""
    pts = []
    c0 = Vector((x - math.cos(start) * r, 0, z - math.sin(start) * r))
    for i in range(n + 1):
        q = i / n
        a, k = start + side_ * turns * 2 * PI * q, r * (1 - 0.78 * q)
        pts.append((c0.x + math.cos(a) * k, y, c0.z + math.sin(a) * k))
    m.tube(pts, [rad * (1 - 0.35 * i / n) for i in range(n + 1)], 4, mat, col, caps=True)


def street_lantern(m, z, s, iron, sides=6):
    """A six-sided lantern standing on z: warm glass, ribs, a crown of a roof."""
    ph = PI / sides
    ring = lambda r, zz: [(math.cos(ph + 2 * PI * j / sides) * r * s, math.sin(ph + 2 * PI * j / sides) * r * s, z + zz * s) for j in range(sides)]
    n = sides
    with m.label("lantern"):
        m.loops([ring(0.16, -0.05), ring(0.42, 0.12), ring(0.42, 0.2), ring(0.36, 0.21)], "metal", iron, cap0=True)
        low, mid, high = srgb("#ffa845"), srgb("#ffe2a0"), srgb("#f08a35")
        m.loops([ring(0.38, 0.2), ring(0.5, 0.62), ring(0.62, 1.12)], "glow", [low] * n + [mid] * n + [high] * n)
        for j in range(n):
            a = ph + 2 * PI * j / n
            c, d = math.cos(a), math.sin(a)
            m.lathe_between((c * 0.4 * s, d * 0.4 * s, z + 0.18 * s), (c * 0.645 * s, d * 0.645 * s, z + 1.14 * s), 0.035 * s, 0.035 * s, 3, "metal", iron)
        m.loops([ring(0.5, 1.08), ring(0.8, 1.1), ring(0.8, 1.18), ring(0.46, 1.42), ring(0.3, 1.66)], "metal", tint(iron, 1.25))
        m.loops([ring(0.3, 1.66), ring(0.4, 1.72), ring(0.12, 1.95)], "metal", tint(iron, 1.4), cap1=True)
        m.lathe([(0.05 * s, z + 1.9 * s), (0.11 * s, z + 2.02 * s), (0.0, z + 2.3 * s)], 5, "metal", GOLD)


def lamp_post():
    """Street lamp, 6 tall."""
    m = Mesh(50)
    iron = srgb("#4d4b68")
    with m.label("post"):
        m.lathe([(0.55, 0), (0.55, 0.16), (0.4, 0.26), (0.34, 0.66), (0.22, 0.86), (0.13, 1.05), (0.095, 2.5), (0.15, 2.58), (0.09, 2.68), (0.08, 4.1), (0.17, 4.2), (0.1, 4.32)], 6, "metal", iron)
        m.lathe_between((-0.55, 0, 3.72), (0.55, 0, 3.72), 0.045, 0.045, 4, "metal", iron)
        for s in (-1, 1):
            m.ball((s * 0.58, 0, 3.72), 0.095, "metal", GOLD, 5, 3)
            curl(m, s * 0.1, 3.75, 0.3, 0.9, PI if s > 0 else 0, 0.045, "metal", iron, side_=-s, n=7)
    street_lantern(m, 4.32, 0.78, iron)
    obj = m.build("lamp_post", ao=0.45, reach=0.8)
    print(f"lamp_post: {m.triangles()} triangles ({m.report()})")
    return obj


def lamp_wall():
    """Wall lamp: the origin is the point on the wall, the lantern hangs 1.05 in front of it."""
    m = Mesh(51)
    iron = srgb("#4d4b68")
    with m.label("arm"):
        m.panel(-0.14, 0.14, -0.42, 0.42, 0.07, 0.03, "metal", iron, back=True)
        with m.at(rz=-PI / 2):  # local x points away from the wall
            m.tube([(0.0, 0, 0.12), (0.35, 0, 0.3), (0.75, 0, 0.34), (1.05, 0, 0.22)], [0.05, 0.05, 0.045, 0.04], 4, "metal", iron)
            m.tube([(0.0, 0, -0.3), (0.28, 0, -0.18), (0.52, 0, 0.08), (0.62, 0, 0.3)], [0.045, 0.045, 0.04, 0.035], 4, "metal", iron)
            curl(m, 0.36, -0.1, 0.17, 1.1, PI * 0.9, 0.035, "metal", iron, side_=1, n=9)
            curl(m, 1.05, 0.22, 0.13, 0.9, PI * 1.1, 0.035, "metal", iron, side_=-1, n=7)
        m.lathe_between((0, -1.05, 0.22), (0, -1.05, -0.02), 0.02, 0.02, 3, "metal", iron)
    with m.at(0, -1.05, 0):
        street_lantern(m, -1.06, 0.48, iron)
    obj = m.build("lamp_wall", ground=False, ao=0.45, reach=0.5)
    print(f"lamp_wall: {m.triangles()} triangles ({m.report()})")
    return obj


# ------------------------------------------------------------------------------- weathercock

LETTERS = {  # sever, jih, vychod, zapad
    "S": [(0.52, 0.84), (0.3, 1.0), (0.06, 0.84), (0.1, 0.6), (0.48, 0.42), (0.54, 0.16), (0.3, 0.0), (0.02, 0.14)],
    "J": [(0.44, 1.0), (0.44, 0.24), (0.26, 0.0), (0.04, 0.16)],
    "V": [(0.02, 1.0), (0.29, 0.0), (0.56, 1.0)],
    "Z": [(0.04, 1.0), (0.54, 1.0), (0.04, 0.0), (0.56, 0.0)],
}


def weathercock():
    """A golden cock on an arrow above the four winds (S, J, V, Z as on Czech compasses)."""
    m = Mesh(56)
    iron = srgb("#55526e")
    brass = brass_paint(56, "#f0b04a", "#ffe09a", "#a87432", 0.12)
    with m.label("rod"):
        m.lathe([(0.3, 0), (0.12, 0.22), (0.065, 0.4), (0.06, 2.3)], 6, "metal", iron)
        m.lathe([(0.06, 0.66), (0.17, 0.78), (0.17, 0.9), (0.06, 1.02)], 7, "gold", brass)
        for k, letter in enumerate("SVJZ"):
            with m.at(0, 0, 1.3, rz=-PI / 2 * k + PI / 2):
                m.lathe_between((0, 0, 0), (0.72, 0, 0), 0.04, 0.035, 4, "metal", iron, cap=True)
                stroke(m, [(0.76 + 0.44 * a, -0.2 + 0.44 * b) for a, b in LETTERS[letter]], 0.048, -0.015, 0.035, "gold", GOLD, both=True)
    with m.at(0, 0, 1.78), m.label("arrow"):
        m.lathe_between((-1.25, 0, 0), (1.2, 0, 0), 0.045, 0.045, 5, "gold", brass)
        plate(m, [(-1.72, 0.0), (-1.2, -0.2), (-1.28, 0.0), (-1.2, 0.2)], 0.09, 0.03, "gold", brass)
        plate(m, [(1.0, 0.0), (1.12, -0.24), (1.6, -0.24), (1.45, 0.0), (1.6, 0.24), (1.12, 0.24)], 0.08, 0.03, "gold", brass)
    with m.at(0, 0, 1.86), m.label("cock"):
        body = [(-0.96, 1.4), (-0.7, 1.3), (-0.72, 1.12), (-0.62, 1.1), (-0.58, 1.18), (-0.64, 0.86), (-0.52, 0.5), (-0.2, 0.2), (-0.04, 0.0), (0.12, 0.0), (0.16, 0.16), (0.45, 0.3), (0.72, 0.58), (0.86, 0.86), (0.6, 1.04), (0.3, 0.96), (0.0, 1.14), (-0.18, 1.5), (-0.3, 1.66), (-0.5, 1.7), (-0.7, 1.58)]
        plate(m, body, 0.2, 0.05, "gold", brass)
        comb = [(-0.7, 1.58), (-0.3, 1.62), (-0.16, 1.86), (-0.34, 1.78), (-0.42, 2.0), (-0.54, 1.8), (-0.7, 1.94), (-0.72, 1.74)]
        plate(m, comb, 0.1, 0.03, "gold", srgb("#e8553a"))
        plate(m, [(-0.7, 1.28), (-0.72, 1.0), (-0.58, 0.96), (-0.56, 1.2)], 0.1, 0.02, "gold", srgb("#e8553a"))
        for pts, k in (([(0.62, 0.72), (1.02, 0.78), (1.36, 0.56), (1.3, 0.92), (0.96, 1.12), (0.64, 0.98)], 0.85), ([(0.56, 0.84), (0.96, 1.06), (1.42, 1.06), (1.22, 1.4), (0.82, 1.36), (0.5, 1.04)], 1.0), ([(0.42, 0.94), (0.72, 1.3), (1.16, 1.56), (0.82, 1.78), (0.46, 1.56), (0.3, 1.0)], 1.12)):
            plate(m, pts, 0.12, 0.035, "gold", tint(srgb("#f5bb56"), k))
        for s in (-1, 1):
            stroke_ = [(-0.3, 0.86), (0.05, 0.62), (0.42, 0.62)]
            with m.at(rz=0 if s < 0 else PI):
                pts = stroke_ if s < 0 else [(-x, z) for x, z in reversed(stroke_)]
                stroke(m, pts, 0.13, -0.09, 0.07, "gold", srgb("#ffd98a"))
                m.fan((-0.52 if s < 0 else 0.52, -0.13, 1.46), [((-0.52 if s < 0 else 0.52) + math.cos(PI / 3 * i) * 0.055, -0.1, 1.46 + math.sin(PI / 3 * i) * 0.055) for i in range(6)], "metal", DARK)
    obj = m.build("weathercock", ao=0.4, reach=0.6)
    print(f"weathercock: {m.triangles()} triangles ({m.report()})")
    return obj


IRONWORK = (clock_face, gear_a, gear_b, gear_c, bell, pendulum, lamp_post, lamp_wall, weathercock)

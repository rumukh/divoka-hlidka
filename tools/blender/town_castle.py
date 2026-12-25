"""The castle of town.glb: a skyline piece on two crags, seen from 100 units and more."""

from town_kit import *  # noqa: F403
from town_landmarks import GOLD, ring_path, side


def far_window(m, x, z, w=1.1, h=1.9, light=None, frame=None, arch=True):
    """A window that is only seen from afar: a warm pane in a pale frame on the plane y = 0."""
    rng = m.rng
    light = light or rng.choices(("lit", "warm", "amber", "dim", "dark"), (10, 8, 6, 2, 1))[0]
    mid, low, high = (srgb(c) for c in LIGHT[light])
    a, k = w / 2, rng.uniform(0.9, 1.15)
    with m.label("windows"):
        f = 0.2
        m.add([(x - a - f, -0.08, z - f), (x + a + f, -0.08, z - f), (x + a + f, -0.08, z + h + f), (x - a - f, -0.08, z + h + f)], [(0, 1, 2, 3)], "plaster", frame or srgb("#efe2cc"))
        if arch:
            pts = [(x - a, -0.18, z), (x + a, -0.18, z), (x + a, -0.18, z + h * 0.72), (x, -0.18, z + h), (x - a, -0.18, z + h * 0.72)]
        else:
            pts = [(x - a, -0.18, z), (x + a, -0.18, z), (x + a, -0.18, z + h), (x - a, -0.18, z + h)]
        cols = [mix(low, mid, 0.5), mix(low, mid, 0.5), tint(high, 1.1), tint(high, 0.9), tint(high, 1.1)][: len(pts)]
        m.add(pts, [tuple(range(len(pts)))], "window", [tint(c, k) for c in cols])


def far_round(m, x, y, r, z0, z1, tip, paint_, hat, n=12, rows=(), trim=None, gallery=False, copper=False, lean=0.0, over=0.8, mat="plaster"):
    """A round castle tower. `rows`: (height, count, first angle) of windows; `gallery`: arcade under the roof."""
    trim = trim or srgb("#efe3cd")
    with m.at(x, y), m.label("towers"):
        ph = PI / n
        m.lathe([(r * 1.12, z0), (r, z0 + (z1 - z0) * 0.5), (r, z1)], n, mat, paint_, phase=ph)
        top = z1
        if gallery:
            g = r * 1.22
            m.lathe([(r, z1 - 1.6), (g, z1 - 0.2), (g, z1 + 1.2), (r * 0.8, z1 + 1.3)], n, "plaster", trim, phase=ph)
            m.lathe([(r * 0.86, z1 + 1.0), (r * 0.86, z1 + 4.6)], n, "window", [srgb("#ff9f3c")] * n + [srgb("#a8481a")] * n, phase=ph)
            for j in range(n):
                a = ph + 2 * PI * j / n
                c, s = math.cos(a), math.sin(a)
                m.beam((c * r * 1.08, s * r * 1.08, z1 + 1.2), (c * r * 1.08, s * r * 1.08, z1 + 4.6), 0.62, 0.5, "plaster", trim, up=(c, s, 0), chamfer=0.2, half=True, caps=False)
            m.lathe([(r * 0.8, z1 + 4.0), (r * 1.18, z1 + 4.1), (r * 1.22, z1 + 5.0), (r * 0.9, z1 + 5.05)], n, "plaster", trim, phase=ph)
            top = z1 + 5.0
        else:
            m.lathe([(r, z1 - 0.9), (r * 1.14, z1 - 0.3), (r * 1.14, z1), (r * 0.9, z1 + 0.05)], n, "plaster", trim, phase=ph)
        for z, count, first in rows:
            for j in range(count):
                a = math.radians(first + 360 / n * j)
                k = r * math.cos(PI / n) * 1.03
                with m.at(math.cos(a) * k, math.sin(a) * k, 0, rz=a + PI / 2):
                    far_window(m, 0, z, min(1.1, r * 0.42), 1.9)

        def bend(z):
            return lean * max(0, z - top) ** 1.5, 0.0

        e, h = (r * 1.22 if gallery else r * 1.12) + over, tip - top
        profile = [(e, top - 0.1), (e * 0.72, top + h * 0.22), (e * 0.36, top + h * 0.6), (0.06, tip)]
        if copper:
            copper_hat(m, profile, n, hat, bend=bend, phase=ph, sides=1)
        else:
            cone_roof(m, profile, n, hat, bend=bend, phase=ph)
        dx, _ = bend(tip)
        m.lathe([(0.06, tip - 0.3), (0.34, tip + 0.3), (0.08, tip + 0.8), (0.0, tip + 2.4)], 5, "gold", GOLD, x=dx)


def _wing_roof(m, w, b, eave, ridge, inset, stepped, clay_, sag):
    """Saddle roof along x with eaves, underside and a rounded crest."""
    e, a, n, k = 0.7, w / 2, max(3, round(w / 4)), max(3, round(w / 4)) + 1
    ts = [0, 0.4, 1.0]
    for s in (-1, 1):
        grid = []
        for t in ts:
            row = []
            for i in range(n + 1):
                q = i / n
                z = eave - 0.25 + (ridge - eave + 0.25) * (t - 0.07 * math.sin(PI * t)) - sag * math.sin(PI * q) * t
                row.append((-a + inset + (w - 2 * inset) * q, s * (b + e) * (1 - t), z))
            grid.append(row if s < 0 else row[::-1])
        length = math.hypot(b, ridge - eave)
        uv = [(p[0] * -s, t * length) for t, row in zip(ts, grid) for p in row]
        m.add([p for row in grid for p in row], [(j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i) for j in range(2) for i in range(n)], "roof", clay_, uv=uv)
        low = [(px, py, pz - 0.35) for px, py, pz in grid[0]]
        inner = [(px, py * (b / (b + e)), pz - 0.1) for px, py, pz in grid[0]]
        faces = [(i, i + 1, k + i + 1, k + i) for i in range(n)] + [(2 * k + i, 2 * k + i + 1, i + 1, i) for i in range(n)]
        m.add([*low, *grid[0], *inner], faces, "wood", srgb("#6b4a35"))
        if not stepped:
            for end in (0, n):
                line = [row[end] for row in grid]
                f = [(i, i + 1, 4 + i, 3 + i) for i in range(2)]
                m.add([*((px, py, pz - 0.35) for px, py, pz in line), *line], f if end else [tuple(reversed(q)) for q in f], "wood", srgb("#8a5f42"))
    crest = [((-a + inset) + (w - 2 * inset) * i / n, 0, ridge - sag * math.sin(PI * i / n) + 0.02) for i in range(n + 1)]
    m.sweep(crest, [(0.42, -0.3), (0.3, 0.1), (0.0, 0.28), (-0.3, 0.1), (-0.42, -0.3)], "roof", lambda p: tint(clay_(p), 1.2))


def far_house(m, x, y, rz, w, d, z0, eave, ridge, paint_, clay_, floors=(), gable_rows=(), columns=None, chimneys=2, dormers=0, stepped=False, sag=0.4):
    """A castle wing: width w along local x (the ridge), windows in rows, plain or stepped gables."""
    rng = m.rng
    a, b = w / 2, d / 2
    columns = columns or max(1, round(w / 2.7))
    with m.at(x, y, 0, rz=rz):
        with m.label("wings"):
            zs = [z0, (z0 + eave) / 2, eave]
            nx = max(1, round(w / 6))
            for s in (-1, 1):
                pts = [(-a + w * i / nx, s * b, z) for z in zs for i in range(nx + 1)]
                f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(2) for i in range(nx)]
                m.add(pts, f if s < 0 else [tuple(reversed(q)) for q in f], "plaster", paint_)
            for s in (-1, 1):
                with m.at(rz=s * PI / 2), m.at(0, -a):
                    if stepped:
                        steps = []
                        for i in range(4):
                            u, z = b * (1 - i / 4) + 0.15, eave + (ridge - eave) * (i + 0.9) / 4 + 0.5
                            steps += [(u, steps[-1][1] if steps else eave), (u, z)]
                        line = steps + [(-u, z) for u, z in reversed(steps)]
                    else:
                        line = [(b, eave), (0, ridge - 0.2), (-b, eave)]
                    wall(m, [(-b, z0), (b, z0), *line], (), "plaster", paint_, 0)
                    if stepped:
                        wall(m, [(b, eave - 0.1), *line, (-b, eave - 0.1)], (), "plaster", paint_, 0, y=0.8, back=True)
                        m.sweep([(p, 0, q) for p, q in line], [(-0.02, -0.8), (0.16, -0.7), (0.16, 0.15), (-0.02, 0.0)], "plaster", srgb("#f3e8d4"), normal=(0, -1, 0))
                    for z, count in gable_rows:
                        for i in range(count):
                            far_window(m, (i - (count - 1) / 2) * 2.4, z)
        with m.label("roofs"):
            _wing_roof(m, w, b, eave, ridge, 0.5 if stepped else -0.4, stepped, clay_, sag)
        for z in floors:
            with m.at(0, -b):
                for i in range(columns):
                    far_window(m, -a + w * (i + 0.5) / columns + rng.uniform(-0.12, 0.12), z)
        for i in range(dormers):
            t = 0.3
            with m.at(-a + w * (i + 0.5) / dormers, -(b + 0.7) * (1 - t), eave + (ridge - eave) * (t - 0.07)), m.label("dormers"):
                m.add([(-0.7, 0, -0.3), (0.7, 0, -0.3), (0.7, 0, 1.3), (0, 0, 2.2), (-0.7, 0, 1.3)], [(0, 1, 2, 3, 4)], "plaster", paint_)
                far_window(m, 0, 0.2, 0.7, 1.1)
                for s in (-1, 1):
                    q = [(s * 1.0, -0.3, 1.0), (s * 1.0, 3.0, 1.0), (0, 3.0, 2.45), (0, -0.3, 2.45)]
                    m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "roof", clay_)
                    q = [(s * 0.7, 0, -0.3), (s * 0.7, 2.6, -0.3), (s * 0.7, 2.6, 1.3), (s * 0.7, 0, 1.3)]
                    m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "plaster", paint_)
        for i in range(chimneys):
            px, py = -a + w * (i + 0.7) / chimneys * 0.9, rng.choice((-1, 1)) * b * 0.3
            with m.label("chimneys"):
                m.beam((px, py, eave + (ridge - eave) * 0.5), (px + 0.1, py, ridge + 1.6), 0.9, 0.8, "plaster", paint_, up=(0, 1, 0), chamfer=0.1, caps=False)
                m.box((1.25, 1.15, 0.35), (px + 0.1, py, ridge + 1.7), "plaster", srgb("#e6d6bd"))


def far_keep(m, x, y, half, z0, z1, tip, paint_, clay_, rows=(), turrets=True, mat="plaster"):
    """A square tower with a steep roof and four little corner turrets."""
    trim = srgb("#f1e5cf")
    with m.at(x, y), m.label("towers"):
        for i in range(4):
            with side(m, i):
                mid = (z0 + z1) / 2
                m.add([(-half, -half, z0), (half, -half, z0), (half, -half, mid), (-half, -half, mid), (half, -half, z1), (-half, -half, z1)], [(0, 1, 2, 3), (3, 2, 4, 5)], mat, paint_)
                if i != 2:
                    with m.at(0, -half):
                        for z, count in rows:
                            for j in range(count):
                                far_window(m, (j - (count - 1) / 2) * 2.3, z)
        m.sweep(ring_path(half), [(0, z1 - 1.4), (0.2, z1 - 1.2), (0.6, z1 - 0.3), (0.6, z1), (0, z1 + 0.1)], "plaster", trim, closed=True)
        h = tip - z1

        def bend(z):
            return 0.02 * max(0, z - z1) ** 1.4

        square = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        rings = [[(sx * (half + 0.9) * k + bend(z1 + h * q), sy * (half + 0.9) * k, z1 + h * q) for sx, sy in square] for k, q in ((1, 0), (0.74, 0.18), (0.4, 0.56), (0.02, 1.0))]
        m.loops([[(p[0] * 0.8, p[1] * 0.8, z1 - 0.1) for p in rings[0]], *rings], "roof", clay_)
        m.lathe([(0.1, tip - 0.4), (0.42, tip + 0.3), (0.1, tip + 0.9), (0, tip + 3.0)], 5, "gold", GOLD, x=bend(tip))
        if turrets:
            for sx, sy in square:
                m.lathe([(0.1, z1 - 4.2), (0.95, z1 - 2.6), (0.95, z1 + 1.8)], 7, "plaster", paint_, x=sx * half, y=sy * half)
                m.lathe([(1.35, z1 + 1.7), (0.55, z1 + 4.2), (0.0, z1 + 7.0)], 7, "roof", clay_, x=sx * half, y=sy * half, cap0=True)


def crag(m, x, y, rx, ry, rings, seed, n=30, front=1.0):
    """A rock: rings [(height, scale)] from the ground to the top, with gullies and ledges."""
    dark, mid, pale, moss = srgb("#5d5478"), srgb("#8278a0"), srgb("#b3a8c4"), srgb("#5f7a58")

    def col(p):
        a = fbm((p.x, p.y, p.z * 2.2), 3, 0.09, seed)
        c = mix(mid, pale, a * 1.4) if a > 0 else mix(mid, dark, -a * 1.6)
        return mix(c, moss, 0.75 * smoothstep(0.05, 0.4, fbm(p, 2, 0.12, seed + 3)))

    loops = []
    for z, k in rings:
        ring = []
        for j in range(n):
            a = 2 * PI * j / n
            c, s = math.cos(a), math.sin(a)
            q = 1 + 0.16 * fbm((c * 3, s * 3, z * 0.03), 3, 1.0, seed) + 0.05 * fbm((c * 9, s * 9, z * 0.2), 2, 1.0, seed + 5)
            q += 0.1 * math.sin(a * 7 + seed + z * 0.05) * abs(math.sin(a * 3 + seed))
            dz = 0 if z <= 0 else 1.3 * fbm((c * 6, s * 6, z), 2, 1.0, seed + 8)
            ring.append((x + c * rx * k * q, y + s * ry * k * q * (front if s < 0 else 1.0), z + dz))
        loops.append(ring)
    with m.label("rock"):
        m.loops(loops, "rock", col, cap1=True)


def tree(m, x, y, z, r, h, col="#4c7a52"):
    """A round tree of the castle garden, seen from afar."""
    c, rng = srgb(col), m.rng
    with m.at(x, y, z), m.label("trees"):
        m.lathe_between((0, 0, max(-1, -z)), (0, 0, h * 0.45), r * 0.16, r * 0.12, 4, "skin", srgb("#5a4030"))
        rings = []
        n = 9
        for k, q in ((0.55, 0.3), (1.0, 0.48), (0.86, 0.74)):
            ring = []
            for i in range(n):
                a, s = 2 * PI * i / n, r * k * rng.uniform(0.9, 1.1)
                ring.append((math.cos(a) * s, math.sin(a) * s, h * q))
            rings.append(ring)
        cols = [tint(c, k * rng.uniform(0.85, 1.15)) for k in (0.6, 0.95, 1.3) for _ in range(n)]
        m.loops(rings, "skin", cols, cap0=True)
        m.fan((0, 0, h), rings[-1], "skin", cols[-n:], tip_col=tint(c, 1.5))


def great_tower(m, x, y, white, green):
    """The landmark of the skyline: painted bands, a lit gallery, a copper helmet with spires."""
    r, n = 5.0, 16
    ph = PI / n
    fields = [srgb(c) for c in ("#e8927e", "#f7dca8", "#6fae98", "#f7dca8")]
    with m.at(x, y), m.label("great tower"):
        # Painted fields, a harlequin coat of pink, cream and green.
        levels = [14, 20.0, 23.2, 26.5, 29.7, 33.0, 36.2, 39.5, 43.2]
        verts = [(math.cos(ph + 2 * PI * j / n) * r * (1.1 if i == 0 else 1), math.sin(ph + 2 * PI * j / n) * r * (1.1 if i == 0 else 1), z) for i, z in enumerate(levels) for j in range(n)]
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(levels) - 1) for j in range(n)]
        fcol = [vary(fields[(i + j) % 4], m.rng, 0.08) for i in range(len(levels) - 1) for j in range(n)]
        m.add(verts, faces, "plaster", fcol=fcol)
        for z in (19.5, 26.0, 32.5, 39.0):
            m.lathe([(r, z), (r + 0.3, z + 0.2), (r + 0.3, z + 0.7), (r, z + 0.9)], n, "plaster", srgb("#fbf0dc"), phase=ph)
        for z, first in ((22.0, -135), (28.6, -112.5), (35.0, -157.5)):
            for j in range(5):
                a = math.radians(first + 45 * j)
                with m.at(math.cos(a) * r * 0.99, math.sin(a) * r * 0.99, 0, rz=a + PI / 2):
                    far_window(m, 0, z, 1.25, 2.5)
    far_round(m, x, y, r, 42.0, 43.0, 57.0, white, green, n=n, gallery=True, copper=True, over=0.9)
    with m.at(x, y), m.label("great tower"):
        m.lathe([(1.15, 54.6), (1.15, 57.6)], 8, "window", [srgb("#ffb04a")] * 8 + [srgb("#c25a1e")] * 8, phase=PI / 8)
        m.lathe([(1.3, 57.4), (1.75, 57.6), (1.3, 58.6), (1.5, 59.4), (0.9, 60.8), (0.2, 62.4), (0.0, 64.6)], 8, "metal", green, phase=PI / 8)
        m.ball((0, 0, 63.0), 0.42, "gold", GOLD, 6, 4)
        for a in (0.25, 0.75, 1.25, 1.75):
            px, py = math.cos(PI * a) * 5.4, math.sin(PI * a) * 5.4
            m.lathe([(0.9, 47.4), (0.9, 49.8)], 7, "plaster", white, x=px, y=py)
            m.lathe([(1.25, 49.7), (0.5, 52.0), (0.0, 54.8)], 7, "metal", green, x=px, y=py, cap0=True)


def curtain_wall(m, points, grey, clay_):
    """Walls between towers [(x, y, height)] with a tiled wall walk and small lit loopholes."""
    up = Vector((0, 0, 1))
    with m.label("walls"):
        for (x0, y0, z0), (x1, y1, z1) in zip(points, points[1:]):
            d = Vector((x1 - x0, y1 - y0, 0))
            out = Vector((d.y, -d.x, 0)).normalized()
            n = max(2, round(d.length / 3.6))
            foot = Vector((x0, y0, 0))
            for k in range(n):
                p, q = foot + d * (k / n), foot + d * ((k + 1) / n)
                za, zb = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n
                m.add([p + up * 4, q + up * 4, q + up * zb, p + up * za], [(0, 1, 2, 3)], "stone", grey)
            a, b = Vector((x0, y0, z0)), Vector((x1, y1, z1))
            top = [a + up * 2.6 - out, b + up * 2.6 - out]
            eave = [a + out * 0.6 + up * 0.9, b + out * 0.6 + up * 0.9]
            m.add([*eave, top[1], top[0]], [(0, 1, 2, 3)], "roof", clay_)
            m.add([a - up * 0.1, b - up * 0.1, eave[1], eave[0]], [(0, 1, 2, 3)], "wood", srgb("#5e4232"))
            m.add([top[1] - up * 3.0, top[0] - up * 3.0, top[0], top[1]], [(0, 1, 2, 3)], "stone", grey)
            with m.at(a.x, a.y, 0, rz=math.atan2(d.y, d.x)):
                for k in range(1, n):
                    far_window(m, d.length * k / n, z0 + (z1 - z0) * k / n - 3.4, 0.7, 1.2)


def tiered_bridge(m, x0, x1, y, grey, white, clay_):
    """Three tiers of arches across the gorge with a covered passage on top (Krumlov's cloak bridge)."""
    with m.label("bridge"):
        for z0, z1, wide, n in ((0.0, 9.0, 3.6, 4), (9.0, 15.5, 3.0, 4), (15.5, 20.5, 2.6, 5)):
            step = (x1 - x0) / n
            holes = [[(x0 + step * (k + 0.5) + p, z0 + 0.35 + q) for p, q in opening(step * 0.62, (z1 - z0) * 0.8, "arch", 5)] for k in range(n)]
            rect = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
            wall(m, rect, holes, "stone", grey, 0, y=y - wide / 2)
            wall(m, rect, holes, "stone", grey, 0, y=y + wide / 2, back=True)
            for h in holes:
                m.loops([[(p, y - wide / 2, q) for p, q in h], [(p, y + wide / 2, q) for p, q in h]], "stone", tint(srgb("#8d8492"), 0.7))
            m.box((x1 - x0, wide + 0.5, 0.5), ((x0 + x1) / 2, y, z1), "stone", srgb("#cfc4c0"), skip="lr")
    far_house(m, (x0 + x1) / 2, y, 0.0, x1 - x0 + 0.5, 2.8, 20.5, 24.6, 27.4, white, clay_, floors=(21.6,), columns=6, chimneys=0, sag=0.2)


def castle():
    """Skyline: a painted round tower, palaces, keeps and a tiered bridge on two crags."""
    m = Mesh(47)
    clay_ = tile_paint("#c25a3f", 47, 20, 60, moss=0.2)
    clay2 = tile_paint("#a84a3c", 48, 20, 60, moss=0.2)
    green = copper_paint(47, base="#4fa08a", pale="#b2ead0")
    pink, cream, white, ochre = (plaster_paint(c, 47 + i, damp=0) for i, c in enumerate(("#f5b09c", "#fbdfa8", "#f7ecd8", "#f5bf6c")))
    grey = stone_paint("#b0a4a4", 50, damp=0, top="#d2c6be")

    crag(m, 9, 3, 36, 17, [(0, 1.06), (3, 0.98), (7, 0.95), (11, 0.88), (14.5, 0.85), (16, 0.76), (22, 0.66), (25, 0.55)], 3, 40, 1.28)
    crag(m, -33, 1, 12, 12, [(0, 1.05), (4, 0.95), (9, 0.88), (14, 0.74), (17.5, 0.6)], 6, 24, 1.1)
    crag(m, 34, -4, 11.5, 11, [(0, 1.05), (4, 0.95), (8, 0.88), (12.5, 0.8), (14, 0.6)], 11, 20, 1.15)

    great_tower(m, -13.5, -4.0, white, green)

    # Palaces along the ridge of the rock, two keeps behind them.
    far_house(m, 3.5, -5.5, 0.02, 24, 10, 20, 34.5, 42.5, cream, clay_, floors=(23.0, 26.7, 30.4), gable_rows=((23, 2), (27, 2), (31, 2), (35.5, 1)), chimneys=4, dormers=4, stepped=True)
    far_house(m, 20.5, -4.5, PI / 2 + 0.05, 17, 10.5, 18, 32.0, 42.0, ochre, clay2, floors=(21.5, 25.5, 29.0), gable_rows=((21.5, 3), (25.4, 3), (29.2, 3), (33.6, 2), (37.0, 1)), chimneys=2, stepped=True)
    far_house(m, 8, 8, -0.04, 26, 9, 20, 38.0, 46.0, white, clay2, floors=(34.6,), gable_rows=((30, 2), (34, 2), (39, 1)), chimneys=3, dormers=5)
    far_keep(m, 12.5, 5.5, 4.4, 24, 50.5, 62.0, cream, clay_, rows=((39.5, 2), (43.2, 2), (46.6, 2)))
    far_keep(m, -4.0, 7.5, 3.0, 24, 44.0, 53.5, ochre, clay2, rows=((36.4, 1), (40.4, 1)))

    # Chapel with a needle spire.
    far_house(m, 30.0, 2.5, 0.1, 9, 6.5, 14, 28.0, 34.5, white, clay_, floors=(22.6,), gable_rows=((23, 1),), columns=3, chimneys=0)
    far_round(m, 33.5, -1.0, 2.0, 14, 32.0, 46.0, white, green, n=8, rows=((25, 3, -135), (29, 3, -135)), copper=True, over=0.5, lean=0.01)

    # Outer walls and towers, lower on the rock.
    for x, y, r, z0, z1, tip, roof_, lean in ((37.5, -7.0, 3.0, 4, 22.5, 33.0, clay_, -0.012), (26.0, -13.0, 2.7, 6, 22.0, 31.5, clay2, 0.01), (8.0, -14.5, 2.4, 8, 22.5, 31.0, clay_, -0.01), (-5.5, -13.5, 2.1, 9, 22.0, 29.5, clay2, 0.012)):
        far_round(m, x, y, r, z0, z1, tip, grey, roof_, n=10, rows=((z1 - 4.0, 4, -144), (z1 - 9.5, 2, -108)), lean=lean, mat="stone")
    curtain_wall(m, [(-20.5, -8.5, 14), (-5.5, -13.5, 19.0), (8.0, -14.5, 19.5), (26.0, -13.0, 18.5), (37.5, -7.0, 18.0), (41.0, 2.0, 15.0)], grey, clay_)

    # Left crag: an old keep, a watch tower and the gate house of the bridge.
    far_keep(m, -34.5, 0.5, 3.6, 12, 30.0, 40.5, grey, clay_, rows=((22.6, 2), (26.0, 2)), mat="stone")
    far_round(m, -39.0, -4.0, 2.4, 6, 23.0, 32.5, grey, clay2, n=10, rows=((18.6, 4, -144),), lean=-0.012, mat="stone")
    far_house(m, -29.0, -3.0, PI / 2, 9, 6.5, 12, 22.5, 28.5, cream, clay_, floors=(19.0,), gable_rows=((18.5, 2), (23.2, 1)), chimneys=1)
    tiered_bridge(m, -28.0, -15.0, -2.0, grey, white, clay2)

    # Cottages at the foot and trees on the ledges.
    for x, y, rz, w, d, e, rg, wl in ((-23.0, -17.0, 0.25, 6.5, 5, 4.6, 8.2, cream), (-14.0, -21.0, -0.1, 6, 5, 5.0, 8.8, pink), (0.5, -22.5, 0.12, 7, 5, 4.4, 8.2, white), (17.0, -22.0, -0.2, 6.5, 5, 5.2, 9.0, ochre), (31.5, -19.5, 0.3, 6, 5, 4.6, 8.4, pink), (-41.5, -14.0, 0.35, 5.5, 4.5, 4.4, 7.8, ochre)):
        far_house(m, x, y, rz, w, d, 0, e, rg, wl, clay_ if x < 0 else clay2, floors=(1.6,), gable_rows=((1.6, 1), (e - 0.2, 1)), columns=2, chimneys=1, sag=0.25)
    greens = ("#4c7a52", "#5b8a55", "#6d8f4e", "#3f6b56")
    for x, y, z, r, h in ((-28.0, -15.5, 0, 2.4, 6.5), (-18.2, -18.5, 0, 2.2, 6.0), (-8.5, -20.5, 0, 2.6, 7.0), (6.5, -21.5, 0, 2.3, 6.4), (11.5, -20.8, 0, 2.7, 7.2), (23.5, -21.0, 0, 2.5, 6.8), (37.5, -17.5, 0, 2.6, 7.0), (44.0, -9.0, 0, 2.4, 6.6), (-36.5, -11.5, 4, 2.0, 5.4), (-45.0, -6.0, 0, 2.3, 6.0), (31.0, -14.0, 7, 2.0, 5.6), (17.0, -16.8, 8, 1.9, 5.2), (1.0, -16.6, 9, 1.8, 5.0), (-29.0, -10.8, 5, 1.8, 5.0), (-11.5, -15.5, 7, 1.7, 4.8)):
        tree(m, x, y, z, r, h, m.rng.choice(greens))
    obj = m.build("castle", storybook(47, 65.0, (0.004, -0.004), 0.02, 0.6, 0.2), ao=0.75, reach=4.0, smooth=48)
    print(f"castle: {m.triangles()} triangles ({m.report()})")
    return obj

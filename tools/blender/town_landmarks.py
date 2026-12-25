"""The large buildings of town.glb: clock tower, church, gatehouse, bridge."""

from town_kit import *  # noqa: F403
from town_statues import angel, lion, pedestal, saint, star_column

GOLD = srgb("#ffc552")
OAK = "#83583a"


def arch_path(w, base, spring, n=12, jamb=2.4, rise=None):
    """An open arch from its right foot over the top to the left foot, w wide."""
    a, rise = w / 2, w / 2 if rise is None else rise
    k = max(1, round((spring - base) / jamb))
    foot = [(a, base + (spring - base) * i / k) for i in range(k)]
    arc = [(a * math.cos(PI * i / n), spring + rise * math.sin(PI * i / n)) for i in range(n + 1)]
    return foot + arc + [(-x, z) for x, z in reversed(foot)]


def around(path, half, top, base=None):
    """Outline of a wall that stands around an arch and reaches up to the levels `top`."""
    base = path[0][1] if base is None else base
    return [(-half, base), *reversed(path), (half, base), *((half, z) for z in top), *((-half, z) for z in reversed(top))]


def side(m, i):
    """Local frame of side i of a square tower: 0 front, 1 right, 2 back, 3 left."""
    return m.at(rz=i * PI / 2)


def ring_path(half, half_y=None):
    y = half if half_y is None else half_y
    return [(-half, -y, 0), (half, -y, 0), (half, y, 0), (-half, y, 0)]


def dial(m, r, bands, mat_of, n=24, y=0.0):
    """Concentric painted rings facing -Y: bands [(radius, height, colour)], from the rim to the centre."""
    with m.at(0, y, 0, rx=PI / 2):
        for (r0, h0, _), (r1, h1, col) in zip(bands, bands[1:]):
            mat = mat_of(col)
            if r1 < 1e-3:
                m.fan((0, 0, h1), [(math.cos(2 * PI * i / n) * r0 * r, math.sin(2 * PI * i / n) * r0 * r, h0) for i in range(n)], mat, srgb(col))
            else:
                m.lathe([(r0 * r, h0), (r1 * r, h1)], n, mat, srgb(col))


def crescent(m, x, z, r, y, thick, col, turn=0.0, n=8, mat="gold"):
    """A crescent moon facing -Y."""
    outer = [(math.cos(a) * r, math.sin(a) * r) for a in (turn + math.radians(50 + 260 * i / n) for i in range(n + 1))]
    c, s = math.cos(turn) * r * 0.36, math.sin(turn) * r * 0.36
    inner = [(c + math.cos(a) * r * 0.8, s + math.sin(a) * r * 0.8) for a in (turn + math.radians(287 - 214 * i / (n - 2)) for i in range(n - 1))]
    pts = [(x + p, z + q) for p, q in outer + inner]
    wall(m, pts, (), mat, col, grid=0, y=y - thick)
    m.loops([[(p, y, q) for p, q in pts], [(p, y - thick, q) for p, q in pts]], mat, tint(col, 0.7))


def turret(m, x, y, r, z0, z1, tip, paint, trim, hat, n=8, corbel=4.0, lights=(), copper=True, lean=(0.0, 0.0), over=0.55, mat="plaster"):
    """A little corner tower growing out of the wall on a corbel, with a pointed hat."""
    with m.at(x, y), m.label("turrets"):
        ph = PI / n  # flat sides look along the axes and the diagonals
        if corbel:
            m.lathe([(0.15, z0 - corbel), (r * 0.62, z0 - corbel * 0.58), (r * 1.12, z0), (r * 1.12, z0 + 0.45), (r, z0 + 0.55)], n, "plaster", trim, phase=ph)
        m.lathe([(r, z0 + (0.55 if corbel else 0)), (r * 1.05, z1)], n, mat, paint, phase=ph)
        m.lathe([(r * 1.05, z1 - 0.7), (r * 1.1 + 0.3, z1), (r, z1 + 0.05)], n, "plaster", trim, phase=ph)
        for deg, z, w, h, light in lights:
            a = math.radians(deg)
            k = r * math.cos(PI / n) * 1.02
            with m.at(math.cos(a) * k, math.sin(a) * k, z, rz=a + PI / 2):
                window(m, 0, 0, w, h, "arch", light=light, deep=False, simple=True, sill=False, bars=(1, ()), fw=0.16, n=4)
        bend = lambda z: (lean[0] * max(0, z - z1) ** 1.6, lean[1] * max(0, z - z1) ** 1.6)
        h = tip - z1
        profile = [(r * 1.1 + over, z1), (r * 0.86, z1 + h * 0.24), (r * 0.4, z1 + h * 0.62), (0.07, tip)]
        if copper:
            copper_hat(m, profile, n, hat, bend=bend, phase=ph, sides=1)
        else:
            cone_roof(m, profile, n, hat, bend=bend, phase=ph)
        dx, dy = bend(tip)
        b = max(0.16, r * 0.15)
        m.lathe([(b * 0.3, tip - b), (b, tip + b), (b * 0.3, tip + 2 * b), (0, tip + 5 * b)], 5, "gold", GOLD, x=dx, y=dy)


def lamp_light(col, lamps, reach=7.0, power=0.9, color="#ffb45e"):
    """Paints the warm light of lanterns onto a surface; `lamps` are points in design space."""
    warm = srgb(color)

    def f(p):
        c = col(p) if callable(col) else col
        k = sum(1 / (1 + ((p - q).length / reach * 2.4) ** 2) for q in lamps) * power
        return tuple(min(1.0, a * (1 + 1.6 * k * w) + 0.05 * k * w) for a, w in zip(c, warm))

    return f


def clocktower():
    """The town tower. Two open passages, z 24 to 44 along Y and the belfry z 50 to 70 on all sides."""
    m = Mesh(41)
    rng = m.rng
    stone = stone_paint("#b9ab99", 41, damp=5.0, top="#ddd2c0")
    cream = plaster_paint("#f3cd92", 41, damp=7.0)
    trim = plaster_paint("#f8ead0", 42, damp=3.0)
    night = plaster_paint("#3a4a9c", 44, damp=0)
    pale = srgb("#d6c7ae")
    oak = wood_paint(OAK, 41)
    H, B = 13.4, 13.6  # half widths of shaft and belfry

    # -- foot and lower shaft
    with m.label("foot"):
        m.loops([_sq(2 * a, 1.3, z) for a, z in ((15, 0), (14.7, 2.3), (14.1, 3.2), (13.7, 3.5))], "stone", stone)
    lower = [3.3, 9.5, 16.0, 22.4]
    stairs = {0: ((-8.9, 13.2, "lit"), (8.9, 13.2, "warm")), 1: ((-5.4, 8.2, "warm"), (4.8, 14.6, "lit")), 2: ((0.0, 11.6, "lit"),), 3: ((-4.8, 14.6, "lit"), (5.4, 8.2, "amber"))}
    for i in range(4):
        with side(m, i), m.at(0, -H):
            holes = [window(m, x, z, 1.7, 3.3, "arch", light=light, frame="#eadcc0", bars=(1, (0.4,)), fw=0.34, fd=0.2, n=4, simple=i > 0) for x, z, light in stairs[i]]
            with m.label("shaft"):
                wall(m, [(-12.8, 3.3), (12.8, 3.3), *((12.8, z) for z in lower[1:]), *((-12.8, z) for z in reversed(lower[1:]))], holes, "plaster", cream, 5.6)
    with m.label("shaft"):
        _corners(m, H, 0.6, lower, "plaster", cream)
        for k in range(6):
            z, wide = 3.9 + k * 3.05, k % 2 == 0
            for i in range(4):
                with side(m, i):
                    a, b = (3.3, 2.0) if wide else (2.0, 3.3)
                    p, c = 0.24, 0.34
                    path = [(H - a, -H), (H - a, -H - p), (H + p - c, -H - p), (H + p, -H - p + c), (H + p, -H + b), (H, -H + b)]
                    q = [(x - 0.12 if x > H else x, y + 0.12 if y < -H else y) for x, y in path]
                    col = vary(pale, rng, 0.12)
                    m.loops([[(x, y, z) for x, y in path], [(x, y, z + 2.2) for x, y in path], [(x, y, z + 2.42) for x, y in q]], "stone", col, closed=False)
                    m.add([(x, y, z + 2.42) for x, y in q], [(0, 1, 2, 3, 4, 5)], "stone", tint(col, 1.1))

    # -- porch with the door
    with m.label("porch"):
        with m.at(0, -15.7):
            with m.at(scale=(1.75, 1.75, 1.75)):
                hole = portal(m, 0, 2.3, 4.2, door="#7a3140", stone="#cbbca4", steps=1, light="lit")
            hole = [(x * 1.75, z * 1.75) for x, z in hole]
            wall(m, [(-3.9, 0), (3.9, 0), (3.9, 8.6), (0, 12.2), (-3.9, 8.6)], [hole], "stone", stone, 0)
            for s in (-1, 1):
                v = [(s * 3.9, 0, 0), (s * 3.9, 2.4, 0), (s * 3.9, 2.4, 8.6), (s * 3.9, 0, 8.6)]
                m.add(v, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "stone", stone)
                w = [(s * 4.6, -0.7, 8.15), (s * 4.6, 2.6, 8.15), (0, 2.6, 12.75), (0, -0.7, 12.75)]
                lo = [(x, y, z - 0.35) for x, y, z in w]
                f = [(0, 1, 2, 3), (4, 5, 1, 0), (4, 0, 3, 7), (7, 6, 5, 4)]
                m.add([*w, *lo], f if s > 0 else [tuple(reversed(q)) for q in f], "roof", tile_paint("#c9603f", 41, 8, 12))
            ridge_tiles(m, [(0, -0.75, 12.75), (0, 2.5, 12.75)], tile_paint("#c9603f", 41, 8, 12), 0.3, 1.1, fall=0.95)
            lantern(m, 0, -0.45, 9.9, 0.6, 0.3)

    # -- the astronomical dial
    with m.at(0, -H, 17.0), m.label("dial"):
        mat_of = lambda c: "gold" if c == "#e9b04a" else "plaster"
        dial(m, 4.1, [(1.0, 0.0, None), (0.97, 0.55, "#e9b04a"), (0.87, 0.3, "#e9b04a"), (0.66, 0.24, "#26337f"), (0.61, 0.34, "#e9b04a"), (0.4, 0.26, "#f3e2b8"), (0.0, 0.2, "#4a86c8")], mat_of, 16)
        for k in range(12):
            a = PI / 6 * k
            star(m, math.sin(a) * 3.12, -0.27, math.cos(a) * 3.12, 0.34 if k % 3 == 0 else 0.22, 0.1, GOLD, 4, inner=0.4, back=False)
        star(m, 0.75, -0.24, 0.45, 0.62, 0.16, GOLD, 8, inner=0.55, back=False)
        bar(m, 0, 0, 2.1, 1.35, -0.3, 0.1, 0.12, "gold", GOLD)
        bar(m, 0, 0, -1.9, -1.5, -0.3, 0.1, 0.12, "gold", GOLD)

    # -- ledge of the first passage
    path1 = ring_path(H)
    with m.label("cornices"):
        m.sweep(path1, [(-0.1, 21.9), (0.3, 22.05), (0.45, 22.6), (1.15, 23.0), (1.35, 23.1), (1.35, 23.6), (1.2, 23.74), (-3.2, 23.74)], "stone", stone, closed=True)

    # -- first passage: walls, arches, room
    arch = arch_path(21.0, 23.7, 33.9, 10, 3.4)
    lamps1 = [Vector((sx * 9.4, sy * 6.0, 37.0)) for sx in (-1, 1) for sy in (-1, 1)]
    room = lamp_light(plaster_paint("#e2b582", 46, damp=0), lamps1)
    glow_oak = lamp_light(oak, lamps1, power=0.7)
    top = [30.0, 38.0, 46.2]
    for i in (0, 2):
        with side(m, i), m.at(0, -H):
            with m.label("arches"):
                arch_trim(m, arch, 1.1, 0.4, pale, 2.5, tone=0.12, key=1.5)
            with m.label("passage"):
                wall(m, around(arch, 12.8, top), (), "plaster", cream, 0)
                wall(m, around(arch, 10.95, [35.0, 47.2]), (), "plaster", room, 0, y=2.5, back=True)
    for i in (1, 3):
        with side(m, i), m.at(0, -H):
            holes = [window(m, x, 28.6, 2.4, 7.2, "arch", light=light, frame="#eadcc0", bars=(1, (0.3, 0.6)), fw=0.4, fd=0.26, n=4, simple=True) for x, light in ((-3.4, "warm"), (3.4, "lit"))]
            with m.label("passage"):
                wall(m, [(-12.8, 23.7), (12.8, 23.7), *((12.8, z) for z in top), *((-12.8, z) for z in reversed(top))], holes, "plaster", cream, 0)
        # Inside of the side walls: moonlit round windows between the posts.
        with side(m, i), m.at(0, -10.9, rz=PI):
            holes = [window(m, 0, 30.4, 3.0, 3.0, "round", light="dark", frame="#8a6040", frame_mat="wood", sill=False, bars=(1, (0.5,)), fw=0.34, n=5, simple=True)]
            with m.label("passage"):
                levels = [23.6, 31, 39, 47.2]
                wall(m, [(-10.9, 23.6), (10.9, 23.6), *((10.9, z) for z in levels[1:]), *((-10.9, z) for z in reversed(levels[1:]))], holes, "plaster", room, 5.2)
    with m.label("passage"):
        _corners(m, H, 0.6, [23.7, 30.0, 38.0, 46.2], "plaster", cream)
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.loops([_sq(3.0, 0.35, z, sx * 12.15, sy * 12.15) for z in (23.7, 35.0, 46.2)], "stone", stone)
        planks = 11
        for k in range(planks):
            a, b = -10.95 + 21.9 * k / planks, -10.95 + 21.9 * (k + 1) / planks
            c = vary(srgb("#94694a"), rng, 0.2)
            y = 10.95
            m.add([(a, yy, 23.86) for yy in (-y, 0, y)] + [(b, yy, 23.86) for yy in (-y, 0, y)], [(0, 3, 4, 1), (1, 4, 5, 2)], "wood", lamp_light(c, lamps1, power=0.6))
        for s in (-1, 1):  # front edge of the floor boards
            q = [(-10.95, s * 10.95, 23.6), (10.95, s * 10.95, 23.6), (10.95, s * 10.95, 23.86), (-10.95, s * 10.95, 23.86)]
            m.add(q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], "wood", tint(srgb("#94694a"), 0.7))
        m.add([(-10.95, -10.95, 47.2), (10.95, -10.95, 47.2), (10.95, 10.95, 47.2), (-10.95, 10.95, 47.2)], [(3, 2, 1, 0)], "wood", tint(srgb(OAK), 0.5))
    # Beams lie on walls and ceilings, so their hidden side stays open.
    lay = dict(mat="wood", col=glow_oak, half=True, caps=False)
    with m.label("beams"):
        for y in (-9.6, -3.2, 3.2, 9.6):
            m.beam((-10.9, y, 46.2), (10.9, y, 46.2), 1.0, 1.4, up=(0, 0, -1), chamfer=0.16, segs=2, bow=0.12, **lay)
            for sx in (-1, 1):
                m.beam((sx * 10.45, y, 23.7), (sx * 10.45, y, 45.6), 0.9, 0.95, up=(-sx, 0, 0), chamfer=0.16, **lay)
                m.beam((sx * 10.3, y, 40.6), (sx * 6.4, y, 45.6), 0.62, 0.8, up=(-sx, 0, -1), chamfer=0.18, bow=-0.35, segs=2, **lay)
        for x in (-7.3, -2.45, 2.45, 7.3):
            m.beam((x, -10.9, 46.95), (x, 10.9, 46.95), 0.6, 0.7, up=(0, 0, -1), chamfer=0.14, **lay)
        for sx in (-1, 1):
            for z in (27.2, 36.2):
                m.beam((sx * 10.65, -10.9, z), (sx * 10.65, 10.9, z), 0.6, 0.6, up=(-sx, 0, 0), chamfer=0.18, **lay)
            for y0, y1 in ((-9.3, -3.5), (9.3, 3.5)):
                m.beam((sx * 10.65, y0, 36.4), (sx * 10.65, y1, 44.6), 0.5, 0.5, up=(-sx, 0, 0), chamfer=0.18, **lay)
    for q in lamps1:
        m.tube([(q.x * 1.1, q.y, q.z + 1.6), (q.x, q.y, q.z + 1.5)], 0.08, 4, "metal", srgb("#3c3a4c"))
        lantern(m, q.x, q.y, q.z + 1.5, 0.62, 0.35)
    with m.label("props"):  # barrels and a ladder against the walls, outside the flight box
        for x, y, r, h in ((9.4, -0.6, 0.8, 1.9), (9.3, 0.95, 0.62, 1.5)):
            m.lathe([(r * 0.8, 23.8), (r, 24 + h * 0.35), (r * 0.8, 24 + h)], 8, "wood", lamp_light(srgb("#9a6a42"), lamps1), x=x, y=y, cap1=True)
            m.lathe([(r * 1.03, 24 + h * 0.31), (r * 1.03, 24 + h * 0.42)], 8, "metal", srgb("#55516a"), x=x, y=y)
        for y in (-1.9, -0.9):
            m.lathe_between((-9.0, y, 23.8), (-10.2, y, 35.2), 0.1, 0.09, 4, "wood", srgb("#b98a5a"))
        for k in range(8):
            q = (k + 0.7) / 8.6
            m.lathe_between((-9.0 - 1.2 * q, -1.95, 24 + 11.2 * q), (-9.0 - 1.2 * q, -0.85, 24 + 11.2 * q), 0.06, 0.06, 3, "wood", srgb("#b98a5a"))

    # -- starry frieze and floor of the belfry
    with m.label("cornices"):
        m.sweep(path1, [(-0.1, 45.6), (0.35, 45.75), (0.45, 46.3), (0.95, 46.75), (0.95, 47.25), (0.28, 47.4)], "stone", stone, closed=True)
        m.sweep(path1, [(0.28, 47.3), (0.3, 49.1)], "plaster", night, closed=True)
        m.sweep(path1, [(0.3, 48.95), (0.85, 49.15), (1.45, 49.3), (1.45, 49.6), (1.3, 49.74), (-3.6, 49.74)], "stone", stone, closed=True)
        for i in range(4):
            with side(m, i):
                for x in (-10.4, -5.2, 0.0, 5.2, 10.4):
                    star(m, x, -H - 0.3, 48.15, 0.7, 0.16, GOLD, 4, inner=0.36, back=False)

    # -- belfry
    arch2 = arch_path(21.0, 49.7, 59.9, 10, 3.4)
    lamps2 = [Vector((sx * 9.2, sy * 9.2, 62.5)) for sx in (-1, 1) for sy in (-1, 1)]
    lit_stone = lamp_light(stone, lamps2, power=0.8)
    inner = lamp_light(plaster_paint("#e6bf8e", 47, damp=0), lamps2)
    for i in range(4):
        with side(m, i), m.at(0, -B):
            with m.label("arches"):
                arch_trim(m, arch2, 1.1, 0.4, pale, 3.1, tone=0.12, key=1.5, inner_col=srgb("#dcb88c"))
            with m.label("belfry"):
                wall(m, around(arch2, 13.0, [55.0, 62.0, 71.4]), (), "stone", lit_stone, 0)
                arc = [p for p in reversed(arch2) if p[1] >= 59.9 - 1e-6]
                wall(m, [*arc, (10.5, 71.2), (-10.5, 71.2)], (), "plaster", inner, 0, y=3.1, back=True)
                for x in (-12.22, 12.22):
                    m.panel(x - 0.7, x + 0.7, 49.7, 66.4, 0.35, 0.14, "plaster", trim)
                    m.box((1.62, 0.6, 1.0), (x, -0.3, 66.8), "plaster", trim, skip="b")
    with m.label("belfry"):
        _corners(m, B, 0.6, [49.7, 55.0, 62.0, 71.4], "stone", lit_stone)
        for k in range(11):
            a, b = -10.6 + 21.2 * k / 11, -10.6 + 21.2 * (k + 1) / 11
            c = vary(srgb("#a07450"), rng, 0.2)
            m.add([(a, -10.6, 49.86), (b, -10.6, 49.86), (b, 10.6, 49.86), (a, 10.6, 49.86)], [(0, 1, 2, 3)], "wood", lamp_light(c, lamps2, power=0.5))
        for i in range(4):
            with side(m, i):
                m.add([(-10.6, -10.6, 49.6), (10.6, -10.6, 49.6), (10.6, -10.6, 49.86), (-10.6, -10.6, 49.86)], [(0, 1, 2, 3)], "wood", tint(srgb("#a07450"), 0.7))
        m.add([(-10.5, -10.5, 71.2), (10.5, -10.5, 71.2), (10.5, 10.5, 71.2), (-10.5, 10.5, 71.2)], [(3, 2, 1, 0)], "wood", tint(srgb(OAK), 0.55))
    with m.label("beams"):
        glow2 = lamp_light(oak, lamps2, power=0.7)
        lay["col"] = glow2
        for x in (-4.2, 4.2):
            m.beam((x, -10, 70.6), (x, 10, 70.6), 1.0, 1.4, up=(0, 0, -1), chamfer=0.16, **lay)
        for y in (-7.5, -2.5, 2.5, 7.5):
            m.beam((-10, y, 70.95), (10, y, 70.95), 0.7, 0.7, up=(0, 0, -1), chamfer=0.14, **lay)
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.beam((sx * 9.75, sy * 9.75, 64.8), (sx * 6.6, sy * 9.75, 70.7), 0.55, 0.7, up=(-sx, 0, -1), chamfer=0.18, **lay)
                m.beam((sx * 9.75, sy * 9.75, 64.8), (sx * 9.75, sy * 6.6, 70.7), 0.55, 0.7, up=(0, -sy, -1), chamfer=0.18, **lay)
    for q in lamps2:
        lantern(m, q.x, q.y, 65.6, 0.62, 1.7)

    # -- main cornice on brackets
    path2 = ring_path(B)
    with m.label("cornices"):
        m.sweep(path2, [(-0.1, 70.6), (0.3, 70.75), (0.45, 71.2), (1.45, 72.0), (1.7, 72.1), (1.7, 72.6), (0.2, 72.8)], "plaster", trim, closed=True)
        for i in range(4):
            with side(m, i):
                for x in (-8.8, -4.4, 0.0, 4.4, 8.8):
                    m.beam((x, -B + 0.1, 70.2), (x, -B - 1.3, 71.9), 0.8, 0.7, "plaster", trim, up=(0, -1, -1), chamfer=0.2, half=True, caps=False)

    # -- spire, clock gables, corner turrets
    clay_ = tile_paint("#c95d3c", 41, 72, 92, moss=0.25)
    tip = lambda z: (0.004 * max(0, z - 74) ** 2, -0.0015 * max(0, z - 74) ** 2)
    spire = Tent(15.0, 15.0, [(k, k, z) for k, z in ((1, 72.55), (0.88, 74.2), (0.7, 79.4), (0.47, 85.8), (0.23, 92.4), (0.022, 98.6))], bend=tip)
    tent_roof(m, spire, clay_, cols=2, width=None, hips=0.42, hip_step=3.6, soffit=1.4)
    dx, dy = tip(98.6)
    with m.label("gold"):
        m.lathe([(0.5, 98.0), (0.3, 98.8), (0.95, 99.7), (0.9, 100.4), (0.2, 101.1), (0.09, 102.4)], 7, "gold", GOLD, x=dx, y=dy)
        star(m, dx, dy, 102.8, 1.0, 0.16, GOLD, 8, inner=0.42)
    for i in range(4):
        with side(m, i), m.at(0, -14.2):
            clock_gable(m, 78.4, 6.0, cream, trim, copper_paint(41), night, spire)
        for x, s in ((-9.4, 1), (9.4, 1)):
            with side(m, i), m.label("eaves"):
                tile_row(m, lambda t, x=x: spire.at(0, (x - 1.7 + 3.4 * t) / 15.0, 0), lambda t: spire.up(0, 0, 0.02), 3, clay_, over=0.3, length=0.7)
    for sx in (-1, 1):
        for sy in (-1, 1):
            out = math.degrees(math.atan2(sy, sx))
            lights = ((out - 45, 73.6, 0.85, 2.5, "lit"), (out + 45, 73.6, 0.85, 2.5, "warm"))
            turret(m, sx * 13.0, sy * 13.0, 2.2, 67.6, 78.2, 87.2 + sx, cream, trim, clay_, corbel=5.0, lights=lights, copper=False, lean=(sx * 0.008, sy * 0.008))

    with side(m, 3), m.at(0, -H):
        ivy(m, -13.4, -4.5, 0.6, 19.0, 26, 3.2, holes=[(-7.6, -4.8, 15.8, 20.5)], seed=4, y=-0.35)
    with side(m, 0), m.at(0, -H):
        ivy(m, 6.5, 13.6, 0.4, 13.0, 17, 3.0, holes=[(7.4, 10.4, 12.6, 17.0)], seed=9, y=-0.4)
    warp = storybook(41, 72.0, (0.005, -0.004), 0.03, 0.9, 0.15, 0.0)
    obj = m.build("clocktower", warp, ao=0.7, reach=3.0)
    for i, name in enumerate(("front", "right", "back", "left")):
        p = warp(Matrix.Rotation(i * PI / 2, 4, "Z") @ Vector((0, -14.85, 78.4)))
        print(f"clock mount {name}: Blender ({p.x:.2f}, {p.y:.2f}, {p.z:.2f}), glTF ({p.x:.2f}, {p.z:.2f}, {-p.y:.2f})")
    print(f"clocktower: {m.triangles()} triangles ({m.report()})")
    return obj


def clock_gable(m, z, r, wall_paint, trim, copper, night, roof):
    """A round-topped gable for a clock of radius `r` centred at height z on the plane y = 0.

    A moon medallion fills the frame, so that it looks finished without a clock.
    """
    w, base = r + 1.35, 72.6
    with m.label("clock gables"):
        n = 10
        arc = [(w * math.cos(PI * i / n), z + w * math.sin(PI * i / n)) for i in range(n + 1)]
        wall(m, [(-w, base), (w, base), *arc], (), "plaster", wall_paint, 0)

        def depth(x, q):
            """How far the barrel roof must reach back to meet the spire."""
            lo, hi = 0.0, 1.0
            for _ in range(16):
                t = (lo + hi) / 2
                lo, hi = (t, hi) if roof.at(0, 0, t).z < q else (lo, t)
            return 14.2 - max(abs(roof.at(0, 0, lo).y), abs(x) * 0.9) + 1.0

        back = depth(w, z)
        seam = lambda j: 1.05 if j % 2 == 0 else 1.0
        rows = [[(x * seam(j), y if y < 0 else depth(x, q), z + (q - z) * seam(j)) for j, (x, q) in enumerate(arc)] for y in (-0.55, 1)]
        k = n + 1
        faces = [(j, k + j, k + j + 1, j + 1) for j in range(n)]
        cols = [copper(m.m @ Vector(p)) for row in rows for p in row]
        fcol = [[tint(cols[v], 0.86 if j % 2 else 1.1) for v in f] for j, f in enumerate(faces)]
        m.add([p for row in rows for p in row], faces, "metal", fcol=fcol)
        for s in (-1, 1):
            q = [(s * w, 0, base), (s * w, back, base), (s * w, back, z), (s * w, 0, z)]
            m.add(q, [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], "plaster", wall_paint)
        lip = [(w, base), *arc, (-w, base)]
        m.sweep([(x, 0, q) for x, q in lip], [(-0.05, -0.45), (0.45, -0.35), (0.45, 0.5), (-0.55, 0.12)], "plaster", trim, normal=(0, -1, 0))
        m.sweep([(-w - 0.6, 0, base), (w + 0.6, 0, base)], [(0, -0.5), (0.7, -0.2), (0.85, 0.2), (0.0, 0.45)], "plaster", trim)
        with m.at(0, 0, z):
            mat_of = lambda c: "gold" if c == "#e9b04a" else "plaster"
            dial(m, r, [(1.1, 0.0, None), (1.05, 0.6, "#e9b04a"), (0.97, 0.34, "#e9b04a")], mat_of, 16)
            m.fan((0, -0.34, 0), [(math.cos(2 * PI * i / 16) * r * 0.98, -0.34, math.sin(2 * PI * i / 16) * r * 0.98) for i in range(16)], "plaster", night)
            crescent(m, 0.0, 0.1, r * 0.5, -0.3, 0.3, tint(srgb("#ffdf9a"), 0.55), turn=0.5, n=10, mat="glow")
            for x, q, s in ((2.7, 2.7, 0.75), (3.5, -1.3, 0.5), (-3.7, 2.8, 0.5)):
                star(m, x * r / 6, -0.33, q * r / 6, s, 0.14, GOLD, 5, back=False)
        finial(m, 0, 0.1, z + w + 0.35, 2.2, "ball", sides=6)


def _sq(w, c, z, x=0.0, y=0.0):
    a = w / 2
    return [(x + p, y + q, z) for p, q in ((-a + c, -a), (a - c, -a), (a, -a + c), (a, a - c), (a - c, a), (-a + c, a), (-a, a - c), (-a, -a + c))]


def _corners(m, half, c, levels, mat, paint):
    """Bevelled corners of a square tower whose walls end `c` before the corner."""
    for i in range(4):
        with side(m, i):
            m.loops([[(half - c, -half, z), (half, -half + c, z)] for z in levels], mat, paint, closed=False)


def quoins(m, x, y, z0, z1, count, big, small, paint_, rng, sx=1, sy=-1, p=0.2, mat="stone"):
    """Alternating corner stones on the vertical edge (x, y); sx, sy point away from the building."""
    step = (z1 - z0) / count
    for i in range(count):
        a, b = (big, small) if i % 2 else (small, big)
        z, h = z0 + i * step + 0.04, step - 0.08
        c = min(0.3, small * 0.3)
        path = [(-a, 0), (-a, -p), (p - c, -p), (p, -p + c), (p, b), (0, b)]
        top = [(-a, 0), (-a, 0), (-c, 0), (0, c), (0, b), (0, b)]
        col = vary(paint_, rng, 0.13)
        ring = lambda pts, zz: [(x + u * sx, y - v * sy, zz) for u, v in pts]
        rings = [ring(path, z), ring(path, z + h - 0.12), ring(top, z + h)]
        if sx * sy > 0:
            rings = [r[::-1] for r in rings]
        m.loops(rings, mat, col, closed=False)


def tall_window(m, x, z, w, h, colors, seed=0, frame="#efe0c6", depth=0.5, fw=0.42):
    """A tall church window with leaded panes: warm glass with coloured lozenges. Returns the hole."""
    rng = random.Random(seed)
    n = 6
    a, spring = w / 2, h - w / 2
    out = opening(w, h, "arch", n)
    with m.at(x, 0, z), m.label("windows"):
        rings = [[(p, y, q) for p, q in o] for o, y in ((offset(out, fw + 0.06), 0.0), (offset(out, fw), -0.2), (out, -0.16), (out, depth))]
        c = srgb(frame)
        m.loops(rings, "plaster", None, strips=[tint(c, 0.9), c, mix(c, srgb("#ff9a45"), 0.4)])
        # Glass: columns of panes, each with its own colour.
        cols, rows = 2, max(3, round(spring / (w * 0.42)))
        y = depth
        verts, faces, fcol = [], [], []
        glow = [srgb(v) for v in ("#ffb84a", "#ff9a35", "#ffcf78")]
        for i in range(cols):
            for j in range(rows):
                x0, x1 = -a + w * i / cols, -a + w * (i + 1) / cols
                z0, z1 = spring * j / rows, spring * (j + 1) / rows
                k = len(verts)
                verts += [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), ((x0 + x1) / 2, y, (z0 + z1) / 2)]
                centre = srgb(rng.choice(colors))
                edge = rng.choice(glow)
                for e in range(4):
                    faces.append((k + e, k + (e + 1) % 4, k + 4))
                    fcol.append([edge, edge, centre])
        k = len(verts)
        arc = [p for p in out if p[1] >= spring - 1e-6]
        verts += [(p, y, q) for p, q in arc] + [(0, y, spring + a * 0.42)]
        for e in range(len(arc) - 1):
            faces.append((k + e, k + e + 1, k + len(arc)))
            fcol.append([srgb(colors[e % len(colors)])] * 2 + [glow[2]])
        faces.append((k + len(arc) - 1, k, k + len(arc)))
        fcol.append([glow[1], glow[1], glow[2]])
        m.add(verts, faces, "window", fcol=fcol)
        lead = srgb("#3a3346")
        bar(m, 0, 0, 0, h, y - 0.02, 0.09, 0.14, "metal", lead)
        for j in range(1, rows + 1):
            bar(m, -a, spring * j / rows, a, spring * j / rows, y - 0.02, 0.07, 0.1, "metal", lead)
        b = a + fw + 0.2
        m.sweep([(-b, 0, 0), (b, 0, 0)], [(0, -0.5), (0.34, -0.42), (0.5, -0.12), (0, 0.06)], "plaster", c)
    return [(x + p, z + q) for p, q in offset(out, 0.05)]


def onion(m, z, r, h, seams, paint_, x=0.0, y=0.0, bend=None, hollow=0.93):
    """An onion dome from its eaves (radius r at height z) to a slender neck, h tall."""
    profile = [(1.0, 0.0), (0.93, 0.045), (0.74, 0.1), (0.72, 0.16), (0.94, 0.26), (1.08, 0.36), (1.06, 0.46), (0.86, 0.58), (0.54, 0.69), (0.28, 0.8), (0.17, 0.9), (0.15, 1.0)]
    copper_hat(m, [(r * k, z + h * q) for k, q in profile], seams, paint_, x, y, bend, sides=2, hollow=hollow)
    return z + h


def church():
    """Baroque church: a steep nave, a round choir and a tower with an onion dome above a lantern."""
    m = Mesh(42)
    rng = m.rng
    wall_c = plaster_paint("#ffd68e", 51, damp=5.0)
    trim = plaster_paint("#fff6e6", 52, damp=4.0)
    stone = stone_paint("#b7aa9a", 53, damp=4.0)
    pale = srgb("#e6d8c0")
    green = copper_paint(42)
    glass = ("#ff5a4a", "#3fb8d8", "#ffd84a", "#7a5ae0", "#48c890")
    X, Y0, Y1, EAVE, RIDGE = 8.6, -9.0, 18.0, 14.6, 28.6
    roof = Saddle(X + 1.0, Y0 - 0.3, Y1 + 0.4, EAVE - 0.2, RIDGE, sag=0.9, kick=0.08, bend=0.25, lump=0.1, seed=42)
    clay_ = tile_paint("#bf573b", 42, EAVE, RIDGE, moss=0.6)

    # Nave: long walls with tall windows between buttresses.
    span = (Y1 - Y0) / 4
    for s in (1, -1):
        with m.at(rz=s * PI / 2), m.at(0, -X):
            u = lambda y: y * s  # along the wall
            holes = [tall_window(m, u(Y0 + span * (i + 0.5)), 4.4, 2.5, 8.2, glass, seed=i + (3 if s > 0 else 9)) for i in range(4)]
            a, b = sorted((u(Y0), u(Y1)))
            with m.label("nave"):
                zs = [1.4, 5.0, 10.0, EAVE - 0.3]
                wall(m, [(a, zs[0]), (b, zs[0]), *((b, z) for z in zs[1:]), *((a, z) for z in reversed(zs[1:]))], holes, "plaster", wall_c, 4.4)
                m.sweep([(a, 0, 0), (b, 0, 0)], [(0.5, 0), (0.5, 1.1), (0.2, 1.5), (0, 1.55)], "stone", stone)
                m.sweep([(a, 0, EAVE - 1.5), (b, 0, EAVE - 1.5)], [(0, 0), (0.16, 0.1), (0.2, 0.4), (0.55, 0.75), (0.6, 1.1), (0, 1.2)], "plaster", trim)
            with m.label("buttresses"):
                for i in range(5):
                    c = u(Y0 + span * i) + (0.55 if i == 0 else -0.55 if i == 4 else 0) * s
                    prof = [(0, 0), (-2.2, 0), (-2.2, 5.6), (-1.35, 7.0), (-1.35, 10.0), (0, 12.2)]
                    left, right = [(c - 0.55, y, z) for y, z in prof], [(c + 0.55, y, z) for y, z in prof]
                    k = len(prof)
                    faces = [(j, k + j, k + j + 1, j + 1) for j in range(1, k - 1)]
                    m.add(left + right, faces, "plaster", fcol=[tint(srgb("#f3e2c2"), q) for q in (1.0, 1.15, 1.0, 1.15)])
                    m.add(left + right, [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))], "plaster", wall_c)
    saddle_roof(m, roof, clay_, thick=0.34, ny=12, front=0.3, back=0.4, soffit=1.0)
    for s in (-1, 1):
        eave_tiles(m, roof, s, roof.y0, roof.y1, clay_, 1.0, over=0.32, length=0.7)
        for y, z, light in ((-1.0, 0.3, "lit"), (6.0, 0.3, "warm"), (13.0, 0.3, "amber")):
            eyebrow(m, roof, s, y, z, 3.6, 1.1, clay_, light, bars=2)
    ridge_tiles(m, ridge_line(roof, roof.y0 + 2.0, roof.y1, 10), clay_, 0.4, 1.35)
    with m.label("nave"):  # front gable behind the tower and rear gable
        for y, back in ((Y0, False), (Y1, True)):
            pts = [(X * k / 4, roof.z(X * k / 4, y) - 0.15) for k in range(4, -5, -1)]
            wall(m, [(-X, 0), (X, 0), *pts], (), "plaster", wall_c, 0, y=y, back=back)

    # Round choir with a conical roof.
    with m.at(0, Y1), m.label("choir"):
        n, r = 10, 6.6
        ang = [PI * i / n for i in range(n + 1)]
        ring = lambda k, z: [(math.cos(a) * k, math.sin(a) * k, z) for a in ang]
        m.loops([ring(r + 0.5, 0), ring(r + 0.5, 1.1), ring(r, 1.5)], "stone", stone, closed=False)
        m.loops([ring(r, 1.5), ring(r, 6.0), ring(r, 10.2)], "plaster", wall_c, closed=False)
        m.loops([ring(r, 9.9), ring(r + 0.5, 10.6), ring(r + 0.55, 11.0), ring(r, 11.1)], "plaster", trim, closed=False)
        rows = [ring(k, z) for k, z in ((r + 1.0, 10.9), (r * 0.8, 13.0), (r * 0.42, 16.4))] + [[(0.0, 0.0, 20.0)] * (n + 1)]
        m.loops(rows, "roof", clay_, closed=False)
        m.loops([ring(r + 0.2, 10.75), ring(r + 1.0, 10.65), ring(r + 1.0, 10.9)], "wood", tint(srgb("#6b4a35"), 0.8), closed=False)
        for i, a in enumerate((PI * 0.25, PI * 0.5, PI * 0.75)):
            with m.at(math.cos(a) * r * 0.985, math.sin(a) * r * 0.985, 3.6, rz=a + PI / 2):
                window(m, 0, 0, 1.7, 4.8, "arch", light=("warm", "lit", "warm")[i], deep=False, simple=True, frame="#fdf3df", bars=(1, (0.3, 0.6)), fw=0.3, n=6)
        m.ball((0, 0, 20.3), 0.4, "gold", GOLD, 6, 4)

    # The tower.
    ty, half = -12.6, 5.2
    with m.at(0, ty):
        with m.label("tower"):
            m.loops([_sq(2 * a, 0.5, z) for a, z in ((half + 0.8, 0), (half + 0.7, 1.5), (half + 0.2, 2.1), (half, 2.2))], "stone", stone)
        lights = {0: ((0, 21.6, 2.0, 4.6, "lit"),), 1: ((0, 13.0, 1.7, 3.6, "warm"), (0, 21.6, 2.0, 4.6, "amber")), 3: ((0, 13.0, 1.7, 3.6, "lit"), (0, 21.6, 2.0, 4.6, "warm")), 2: ()}
        belfry = arch_path(3.6, 30.5, 36.0, 8, 2.8)
        for i in range(4):
            with side(m, i), m.at(0, -half):
                holes = []
                if i == 0:
                    with m.at(scale=(1.5, 1.5, 1.5)):
                        hole = portal(m, 0, 2.4, 4.4, door="#6e2f3c", stone="#d8c8ae", steps=2, light="lit")
                    holes.append([(x * 1.5, z * 1.5) for x, z in hole])
                    holes.append(window(m, 0, 11.2, 3.4, 3.4, "round", light="lit", frame="#fdf3df", sill=False, bars=(3, (0.5,)), fw=0.5, fd=0.3, n=8))
                    star(m, 0, -0.1, 12.9, 1.1, 0.25, GOLD, 8, inner=0.4, back=False)
                for x, z, w, h, light in lights[i]:
                    holes.append(window(m, x, z, w, h, "arch", light=light, frame="#fdf3df", bars=(1, (0.36, 0.68)), fw=0.42, fd=0.24, n=6, hood=None))
                with m.label("tower"):
                    e = half - 0.45
                    zs = [2.2, 9.0, 17.0, 28.6]
                    wall(m, [(-e, zs[0]), (e, zs[0]), *((e, z) for z in zs[1:]), *((-e, z) for z in reversed(zs[1:]))], holes, "plaster", wall_c, 4.6)
                    # Belfry with louvres of light between pilasters.
                    wall(m, around(belfry, e, [36.0, 41.0]), (), "plaster", wall_c, 0)
                    arch_trim(m, belfry, 0.5, 0.25, pale, 1.0, mat="plaster", key=0.8)
                    m.add([(-1.9, 1.0, 30.9), (1.9, 1.0, 30.9), (1.9, 1.0, 38.0), (-1.9, 1.0, 38.0)], [(0, 1, 2, 3)], "window", [srgb("#c4641e"), srgb("#c4641e"), srgb("#7a2c10"), srgb("#7a2c10")])
                    m.box((3.7, 1.3, 0.7), (0, 0.45, 30.6), "plaster", trim, skip="bdlr")
                    for j in range(5):
                        z = 31.4 + j * 1.15
                        m.add([(-1.8, 0.35, z), (1.8, 0.35, z), (1.8, 0.95, z + 0.75), (-1.8, 0.95, z + 0.75)], [(0, 1, 2, 3), (3, 2, 1, 0)][:1], "wood", vary(srgb("#8a5f42"), rng, 0.15))
                    for x in (-3.9, 3.9):
                        m.panel(x - 0.55, x + 0.55, 3.0, 19.0, 0.2, 0.1, "plaster", trim)
                        m.panel(x - 0.55, x + 0.55, 31.0, 39.2, 0.25, 0.1, "plaster", trim)
        with m.label("tower"):
            _corners(m, half, 0.45, [2.2, 9.0, 17.0, 28.6], "plaster", wall_c)
            _corners(m, half, 0.45, [30.6, 36.0, 41.0], "plaster", wall_c)
            p = ring_path(half)
            m.sweep(p, [(0, 19.0), (0.18, 19.1), (0.24, 19.6), (0.6, 20.0), (0.6, 20.4), (0, 20.6)], "plaster", trim, closed=True)
            m.sweep(p, [(0, 28.0), (0.25, 28.15), (0.32, 28.9), (0.95, 29.5), (1.05, 30.2), (0.9, 30.4), (-0.4, 30.75)], "plaster", trim, closed=True)
            # The cornice under the dome swings up over each clock-like medallion.
            for i in range(4):
                with side(m, i):
                    arc = [(-half - 1.0, 39.6)] + [(-2.3 * math.cos(PI * k / 8), 39.6 + 1.7 * math.sin(PI * k / 8)) for k in range(9)] + [(half + 1.0, 39.6)]
                    prof = [(1.1, -1.0), (1.1, 0.6), (1.0, 1.05), (0.5, 0.95), (0.0, 0.35), (0.0, 0.0)]
                    m.sweep([(x, -half, z) for x, z in reversed(arc)], prof, "plaster", trim, normal=(0, -1, 0))
                    fan = [(x, -half - 0.02, z) for x, z in arc[1:-1]]
                    m.fan((0, -half - 0.02, 40.2), fan[::-1], "plaster", trim, closed=False)
                    star(m, 0, -half - 0.1, 40.15, 0.62, 0.2, GOLD, 6, inner=0.45, back=False)
                    finial(m, half - 0.2, -half + 0.2, 40.6, 2.6, "urn")
        # Onion dome, lantern, small onion, star.
        lean = lambda z: (0.0016 * max(0, z - 41) ** 2, 0.0)
        ph = PI / 8
        with m.label("dome"):
            m.lathe([(5.0, 40.2), (4.7, 41.6)], 16, "plaster", trim, phase=ph)
            top = onion(m, 41.4, 5.6, 9.6, 8, green, bend=lean)
            dx, dy = lean(top)
            m.lathe([(1.7, top - 1.3), (1.75, top - 0.9), (1.5, top - 0.7)], 8, "plaster", trim, x=dx, y=dy, phase=ph)
            for j in range(8):
                a = 2 * PI * j / 8 + ph
                m.beam((dx + math.cos(a) * 1.35, dy + math.sin(a) * 1.35, top - 0.8), (dx + math.cos(a) * 1.35, dy + math.sin(a) * 1.35, top + 1.7), 0.32, 0.32, "plaster", trim, up=(math.cos(a), math.sin(a), 0), chamfer=0.25, caps=False, half=True)
            m.lathe([(1.12, top - 0.8), (1.12, top + 1.7)], 8, "window", [srgb("#ffab45")] * 8 + [srgb("#d8661f")] * 8, x=dx, y=dy, phase=ph)
            m.lathe([(1.4, top + 1.6), (1.9, top + 1.95), (1.9, top + 2.2)], 8, "plaster", trim, x=dx, y=dy, phase=ph)
            tip = onion(m, top + 2.15, 2.0, 5.0, 8, green, dx, dy, bend=lambda z: tuple(p - q for p, q in zip(lean(z), lean(top))))
            dx, dy = lean(tip)
            m.lathe([(0.3, tip - 0.4), (0.26, tip + 0.1), (0.62, tip + 0.6), (0.6, tip + 1.0), (0.12, tip + 1.45), (0.07, tip + 2.5)], 7, "gold", GOLD, x=dx, y=dy)
            star(m, dx, dy, tip + 3.0, 0.75, 0.12, GOLD, 8, inner=0.4)
    with m.label("ivy"):
        with side(m, 1), m.at(0, -X):
            ivy(m, 6.8, 10.6, 0.8, 11.0, 26, 2.2, seed=14, y=-0.2)
    obj = m.build("church", storybook(42, 60.0, (0.008, -0.004), 0.03, 1.5, 0.2), ao=0.7, reach=2.6)
    print(f"church: {m.triangles()} triangles ({m.report()})")
    return obj


def bevels(m, hx, hy, c, levels, mat, paint_):
    """Bevelled corners of a rectangular block whose walls end `c` before the corners."""
    pts = [((hx - c, -hy), (hx, -hy + c)), ((hx, hy - c), (hx - c, hy)), ((-hx + c, hy), (-hx, hy - c)), ((-hx, -hy + c), (-hx + c, -hy))]
    for a, b in pts:
        m.loops([[(*a, z), (*b, z)] for z in levels], mat, paint_, closed=False)


def banner(m, x, z, w, h, col, y=-0.35, emblem=True, seed=0):
    """A long banner with a swallow tail on a pole, facing -Y; x, z: middle of the pole."""
    col = srgb(col)
    rng = random.Random(seed)
    rows, cols = 6, 4
    with m.at(x, y, z), m.label("banners"):
        m.lathe_between((-w * 0.62, 0, 0), (w * 0.62, 0, 0), 0.07, 0.07, 5, "wood", srgb("#a87a50"))
        for s in (-1, 1):
            m.lathe_between((s * w * 0.6, 0, 0), (s * w * 0.6, -y, 0.25), 0.05, 0.05, 3, "metal", srgb("#4a4658"))
            m.ball((s * w * 0.65, 0, 0), 0.13, "gold", GOLD, 5, 4)
        ph = rng.random() * 6
        fold = lambda i, j: 0.13 * math.sin(i * 2.1 + ph + j * 0.35) * (0.3 + j / rows)
        verts, cols_ = [], []
        for j in range(rows + 1):
            for i in range(cols + 1):
                q = i / cols - 0.5
                zz = -h * j / rows
                if j == rows:
                    zz += h * 0.16 * (1 - abs(q) * 2)
                f = fold(i, j)
                verts.append((q * w * (1 - 0.05 * math.sin(PI * j / rows)), f, zz))
                edge = i in (0, cols) or j == 0
                cols_.append(tint(GOLD if edge else col, 1.0 - 2.2 * f))
        n = cols + 1
        m.add(verts, [((j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1, j * n + i) for j in range(rows) for i in range(cols)], "cloth", cols_)
        if emblem:
            crescent(m, -0.05 * w, -h * 0.4, w * 0.24, -0.2, 0.06, GOLD, 0.4, 6)
            star(m, w * 0.12, -0.24, -h * 0.4, w * 0.1, 0.05, GOLD, 5, back=False)


def shield(m, x, z, s, y=0.0):
    """The arms of the town: a golden moon over a tower on blue, with a crown."""
    out = [(-1, 1), (-1.0, -0.1), (-0.72, -0.75), (0, -1.25), (0.72, -0.75), (1.0, -0.1), (1, 1), (0, 0.86)]
    with m.at(x, y, z, scale=(s, s, s)), m.label("arms"):
        big, small = offset(out, 0.12), out
        rings = [[(p, 0.0, q) for p, q in big], [(p, -0.26, q) for p, q in big], [(p, -0.2, q) for p, q in small]]
        m.loops(rings, "gold", GOLD)
        wall(m, small, (), "plaster", srgb("#3450b4"), grid=0, y=-0.2)
        tower = [(-0.34, -0.85), (0.34, -0.85), (0.34, -0.1), (0.46, -0.1), (0.46, 0.14), (0.24, 0.14), (0.24, 0.02), (0.1, 0.02), (0.1, 0.14), (-0.1, 0.14), (-0.1, 0.02), (-0.24, 0.02), (-0.24, 0.14), (-0.46, 0.14), (-0.46, -0.1), (-0.34, -0.1)]
        wall(m, tower, (), "plaster", srgb("#f6ead0"), grid=0, y=-0.24)
        m.fan((0, -0.26, -0.7), [(-0.14, -0.26, -0.85), (0.14, -0.26, -0.85), (0.14, -0.26, -0.5), (0, -0.26, -0.36), (-0.14, -0.26, -0.5)], "window", srgb("#ffb347"))
        crescent(m, 0, 0.5, 0.27, -0.2, 0.08, GOLD, PI / 2 + 0.5, 6)
        crown = [(-0.62, 1.2), (0.62, 1.2), (0.8, 1.85), (0.4, 1.5), (0, 1.95), (-0.4, 1.5), (-0.8, 1.85)]
        wall(m, crown, (), "gold", GOLD, grid=0, y=-0.26)
        m.loops([[(p, 0.0, q) for p, q in crown], [(p, -0.26, q) for p, q in crown]], "gold", tint(GOLD, 0.8))


def gatehouse():
    """Town gate with a raised portcullis, corner turrets, banners and the arms of the town."""
    m = Mesh(43)
    rng = m.rng
    lamps = [Vector((0, 0, 16.0)), Vector((-10.4, -7.0, 8.4)), Vector((10.4, -7.0, 8.4))]
    stone = lamp_light(stone_paint("#b8aa98", 61, damp=5.0, top="#d8cbb8"), lamps, 6.0, 0.8)
    plast = plaster_paint("#f8b093", 61, damp=0)
    trim = plaster_paint("#fdf2de", 62, damp=0)
    pale = srgb("#d8c9b0")
    W, D, MID, TOP = 13.0, 5.5, 18.6, 24.4
    arch = arch_path(16.8, 0.0, 12.6, 12, 3.2, rise=5.2)
    for i in (0, 2):
        with side(m, i), m.at(0, -D):
            holes = []
            if i == 0:
                holes.append(portal(m, 10.9, 1.7, 3.3, door="#7c4a2c", stone="#cbbca4", steps=1, light="lit"))
                holes.append(window(m, -10.9, 2.2, 1.3, 2.4, "arch", light="warm", frame="#cbbca4", frame_mat="stone", bars=(1, (0.45,)), n=5))
            with m.label("gate"):
                wall(m, around(arch, W - 0.5, [6.0, 12.0, MID]), holes, "stone", stone, 4.6)
                arch_trim(m, arch, 1.0, 0.4, pale, 2 * D if i == 0 else 0.0, tone=0.13, key=1.3)
            up = []
            row = ((-8.2, "lit", None), (-4.3, "warm", "curtain"), (4.3, "lit", "cat"), (8.2, "amber", None)) if i == 0 else ((-6.6, "warm", None), (0, "lit", None), (6.6, "dim", None))
            for x, light, extra in row:
                up.append(window(m, x, 20.0, 1.5, 2.6, "segment", light=light, extra=extra, frame="#fdf2de", hood="arc" if i == 0 else None, bars=(1, (0.6,)), n=4, simple=i > 0))
            with m.label("gate"):
                wall(m, [(-W + 0.5, MID), (W - 0.5, MID), (W - 0.5, TOP), (-W + 0.5, TOP)], up, "plaster", plast, 3.6)
    for i in (1, 3):
        with side(m, i), m.at(0, -W):
            holes = [window(m, 0, 8.0, 1.3, 3.0, "arch", light="lit", frame="#cbbca4", frame_mat="stone", bars=(1, (0.45,)), n=4, simple=True), window(m, 0, 20.0, 1.6, 2.6, "arch", light="warm", frame="#fdf2de", bars=(1, (0.6,)), n=4, simple=True)]
            e = D - 0.5
            with m.label("gate"):
                wall(m, [(-e, 0), (e, 0), (e, 6), (e, 12), (e, MID), (-e, MID), (-e, 12), (-e, 6)], holes[:1], "stone", stone, 4.6)
                wall(m, [(-e, MID), (e, MID), (e, TOP), (-e, TOP)], holes[1:], "plaster", plast, 0)
    with m.label("gate"):
        bevels(m, W, D, 0.5, [0, 6, 12, MID], "stone", stone)
        bevels(m, W, D, 0.5, [MID, TOP], "plaster", plast)
    p = ring_path(W, D)
    with m.label("cornices"):
        m.sweep(p, [(0, MID - 0.6), (0.25, MID - 0.45), (0.3, MID), (0.62, MID + 0.3), (0.62, MID + 0.62), (0, MID + 0.75)], "plaster", trim, closed=True)
        m.sweep(p, [(0, TOP - 1.1), (0.14, TOP - 1.0), (0.2, TOP - 0.6), (0.7, TOP - 0.1), (0.75, TOP + 0.3), (0, TOP + 0.4)], "plaster", trim, closed=True)
        for s in (-1, 1):  # plinth
            path = [(s * 8.5, -D, 0), (s * W, -D, 0), (s * W, D, 0), (s * 8.5, D, 0)]
            m.sweep(path if s > 0 else path[::-1], [(0.55, 0), (0.5, 1.1), (0.15, 1.6), (0, 1.65)], "stone", stone)
        for s in (-1, 1):
            quoins(m, s * W, -D, 1.8, 12.0, 4, 2.6, 1.6, pale, rng, s, -1)
    # Ribs of the vault and the raised portcullis, all above the free opening.
    with m.label("vault"):
        for y in (-0.6, 3.4):
            rib = [(x, z) for x, z in arch if z > 11.5]
            prof = [(-0.05, -0.5), (-0.22, -0.34), (-0.22, 0.34), (-0.05, 0.5)]
            m.sweep([(x, y, z) for x, z in rib], prof[::-1], "stone", lamp_light(pale, lamps, 6.0), normal=(0, -1, 0))
    with m.label("portcullis"):
        y = -3.6
        for k in range(9):
            x = -6.4 + 1.6 * k
            hi = 12.6 + 5.2 * math.sqrt(1 - (x / 8.4) ** 2) + 0.2
            lo = 14.9 + 0.12 * math.sin(k * 2.0)
            c = vary(srgb("#7a5236"), rng, 0.16)
            m.box((0.34, 0.3, hi - lo), (x, y, (hi + lo) / 2), "wood", c, skip="ud")
            m.fan((x, y, lo - 0.5), [(x - 0.17, y - 0.15, lo), (x - 0.17, y + 0.15, lo), (x + 0.17, y + 0.15, lo), (x + 0.17, y - 0.15, lo)], "metal", srgb("#6a677c"))
        for z in (15.3, 16.5):
            a = 8.4 * math.sqrt(1 - ((z - 12.6) / 5.2) ** 2) + 0.1
            m.box((2 * a, 0.42, 0.34), (0, y, z), "wood", srgb("#6a4630"), skip="lr")
    lantern(m, 0, 0.9, 17.5, 0.62, 0.5)
    for s in (-1, 1):
        m.tube([(s * 10.4, -D, 9.2), (s * 10.4, -D - 0.9, 9.6), (s * 10.4, -D - 1.5, 9.3)], 0.08, 4, "metal", srgb("#3c3a4c"))
        lantern(m, s * 10.4, -D - 1.5, 9.3, 0.62, 0.2)
    with m.at(0, -D):
        shield(m, 0, 21.1, 1.35, -0.05)
    # Roof with dormers; the turrets stand on the front corners.
    clay_ = tile_paint("#c85f3f", 43, TOP, 33, moss=0.5)
    tent = Tent(W + 1.0, D + 1.1, [(1, 1, TOP), (0.92, 0.84, TOP + 1.3), (0.72, 0.42, TOP + 5.4), (0.54, 0.0, 33.4)], bend=lambda z: (0.0, 0.1 * math.sin(z)))
    tent_roof(m, tent, clay_, cols=5, width=(1.1, 1.5, None, 1.5), hips=0.36, hip_step=2.1, soffit=1.0, steps=[0, 0.14, 0.38, 0.66, 1.0])
    ridge_tiles(m, [tent.at(0, s, 1.0) + Vector((0, 0, 0.04 - 0.3 * (1 - s * s))) for s in (-1, -0.5, 0, 0.5, 1)], clay_, 0.38, 1.9)
    for s, light in ((-0.3, "lit"), (0.3, "warm")):
        dormer(m, tent, 0, s, 0.2, 2.2, 1.9, clay_, plast, light=light, trim="#fdf2de")
    chimney_on(m, tent, 3.6, 1.6, 3.2, 1.3, 1.3, style="roofed", body="#d9a884", roof=clay_)
    for s in (-1, 1):
        q = tent.at(0, s, 1.0)
        m.lathe([(0.34, q.z - 0.2), (0.16, q.z + 0.3), (0.42, q.z + 0.8), (0.4, q.z + 1.1), (0.0, q.z + 2.4)], 6, "gold", GOLD, x=q.x, y=q.y)
        lights = ((-90, 20.6, 1.0, 2.6, "lit"), (-90 + s * 45, 20.6, 1.0, 2.6, "warm"), (-90, 15.5, 0.85, 1.9, "amber"))
        turret(m, s * 12.2, -4.9, 2.5, 14.6, 25.4, 35.0 + s * 0.6, plast, trim, copper_paint(43), n=8, corbel=4.4, lights=lights, lean=(s * 0.012, -0.01))
    with m.at(0, -D):
        ivy(m, -13.0, -8.8, 0.3, 11.0, 18, 2.3, holes=[(-11.8, -10.0, 1.6, 5.0)], seed=6, y=-0.3)
    obj = m.build("gatehouse", storybook(43, 34.0, (0.006, -0.006), 0.03, 0.8, 0.14), ao=0.7, reach=2.4)
    print(f"gatehouse: {m.triangles()} triangles ({m.report()})")
    return obj


def bridge_lamp(m, x, y, z, h=4.0, s=0.52):
    """A wrought-iron lamp standing on a parapet."""
    iron = srgb("#47465c")
    with m.at(x, y, z), m.label("lamps"):
        m.lathe([(0.3, 0), (0.26, 0.3), (0.1, 0.55), (0.075, h - 0.2), (0.16, h)], 5, "metal", iron)
        for a in (0, PI / 2):
            m.lathe_between((-math.cos(a) * 0.42, -math.sin(a) * 0.42, h - 0.35), (math.cos(a) * 0.42, math.sin(a) * 0.42, h - 0.35), 0.04, 0.04, 3, "metal", iron)
        with m.at(0, 0, h + s * 2.1):
            lantern(m, 0, 0, 0, s, 0)
        m.ball((0, 0, h + s * 2.15), 0.1, "gold", GOLD, 5, 2)


def bridge():
    """Stone bridge along X with statues, lamps, cutwaters and three wide arches, one of them at x = 0."""
    m = Mesh(44)
    rng = m.rng
    H, L, DECK = 4.5, 32.0, 14.0
    spots = [(x, s) for s in (-1, 1) for x in (-21.0, 0.0, 21.0)]
    lamps = [Vector((x, s * 4.2, 19.6)) for x, s in spots]
    stone = stone_paint("#b3a696", 71, damp=6.0, moss=0.7, top="#d4c8b6")
    lit = lamp_light(stone, lamps, 7.0, 0.8)
    pale = srgb("#cfc1aa")
    paths = [[(x + cx, z) for x, z in arch_path(16.6, 0.0, 4.2, 14, 2.2, 8.1)] for cx in (-21.0, 0.0, 21.0)]
    top = [(L - 64 * k / 16, DECK) for k in range(17)]
    outline = [(-L, 0)] + [p for path in paths for p in reversed(path)] + [(L, 0), (L, 5), (L, 10), *top, (-L, 10), (-L, 5)]
    for i in (0, 2):
        with side(m, i), m.at(0, -H), m.label("walls"):
            wall(m, outline, (), "stone", stone, 2.6)
            for path in paths:
                arch_trim(m, path, 0.95, 0.28, pale, 2 * H if i == 0 else 0.0, tone=0.15, key=1.0)
    with m.label("walls"):
        for s in (-1, 1):
            v = [(s * L, y, z) for z in (0, 5, 10, DECK) for y in (-H, 0, H)]
            f = [(j * 3 + k, j * 3 + k + 1, j * 3 + k + 4, j * 3 + k + 3) for j in range(3) for k in range(2)]
            m.add(v, f if s > 0 else [tuple(reversed(q)) for q in f], "stone", stone)
    # Deck, string course and parapet.
    with m.label("deck"):
        nx, ny = 14, 4
        verts = [(-L + 2 * L * i / nx, -H + 2 * H * j / ny, DECK + (0.05 if 0 < j < ny else 0.0)) for j in range(ny + 1) for i in range(nx + 1)]
        worn = lamp_light(lambda p: mix(srgb("#8d827c"), srgb("#b3a692"), 0.5 + 0.5 * math.cos(p.y * 0.6) + 0.5 * fbm(p, 2, 0.5, 3)), lamps, 7.0, 0.8)
        m.add(verts, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], "stone", worn)
    with m.label("parapet"):
        n = 11
        for i in (0, 2):
            with side(m, i):
                path = [(-L + 2 * L * k / n, -H, 0) for k in range(n + 1)]
                m.sweep(path, [(0, 13.2), (0.34, 13.45), (0.4, 13.8), (0.1, 13.95)], "stone", tint(pale, 0.95), caps=False)
                m.sweep(path, [(0.1, 13.9), (0.1, 15.0), (0.24, 15.1), (0.2, 15.4), (-0.7, 15.4), (-0.74, 15.1), (-0.6, 15.0), (-0.6, 13.9)], "stone", lit)
    # Piers: pointed cutwaters below, bays for the statues above.
    with m.label("piers"):
        for x, w in ((-10.5, 4.3), (10.5, 4.3), (-30.6, 2.6), (30.6, 2.6)):
            a = w / 2
            for i in (0, 2):
                with side(m, i), m.at(x if i == 0 else -x, -H):
                    out = 1.0 + a
                    ring = lambda k, z: [(-a * k, 0.0, z), (-a * k, -0.35 * k, z), (0, -out * k, z), (a * k, -0.35 * k, z), (a * k, 0.0, z)]
                    m.loops([ring(1.12, 0), ring(1.08, 1.0), ring(1.0, 1.3), ring(1.0, 7.0), ring(1.1, 7.15), ring(1.1, 7.6)], "stone", stone, closed=False)
                    tip = [(-a * 1.1, 0.0, 7.6), (-a * 1.1, -0.38, 7.6), (0, -out * 1.1, 7.6), (a * 1.1, -0.38, 7.6), (a * 1.1, 0.0, 7.6)]
                    m.fan((0, 0.02, 10.6), tip, "stone", tint(pale, 0.9), closed=False)
        statues = {(-10.5, 0): saint, (10.5, 0): lion, (-10.5, 2): angel, (10.5, 2): saint}
        for x in (-10.5, 10.5, -30.4, 30.4):
            a = 1.75 if abs(x) < 20 else 1.3
            for i in (0, 2):
                with side(m, i), m.at(x if i == 0 else -x, -H):
                    ring = lambda k, z: [(-a * k, 0.0, z), (-a * 0.62 * k, -1.15 * k, z), (a * 0.62 * k, -1.15 * k, z), (a * k, 0.0, z)]
                    m.loops([ring(0.25, 11.6), ring(0.75, 13.0), ring(0.86, 13.1), ring(1.02, 13.7), ring(1.12, 13.8), ring(1.12, 14.3), ring(1.0, 14.4), ring(1.0, 15.1), ring(1.12, 15.2), ring(1.12, 15.5)], "stone", lit, closed=False)
                    m.add([*ring(1.12, 15.5), (a * 1.12, 0.75, 15.5), (-a * 1.12, 0.75, 15.5)], [(0, 1, 2, 3, 4, 5)], "stone", lit)
                    m.box((2.24 * a, 0.2, 1.6), (0, 0.72, 14.75), "stone", lit, skip="fud")
                    kind = statues.get((x, i), star_column)
                    with m.at(0, -0.15, 15.45, rz=rng.uniform(-0.15, 0.15)):
                        pedestal(m, 0.78, 1.1, lamp_light(srgb("#cfc3b0"), lamps, 7.0, 0.8))
                        with m.at(0, 0, 1.08, scale=(1.15, 1.15, 1.15)):
                            kind(m, seed=int(abs(x)) + i)
    for x, s in spots:
        bridge_lamp(m, x, s * 4.18, 15.4)
    with m.at(0, -H):
        for x0, x1, z0, z1, n, seed, size in ((-12.6, -8.6, 6.0, 13.4, 12, 3, 2.0), (30.3, 31.2, 0.3, 12.0, 14, 5, 1.35), (8.8, 12.2, 9.0, 13.2, 8, 8, 2.0)):
            ivy(m, x0, x1, z0, z1, n, size, seed=seed, y=-0.3)
    obj = m.build("bridge", storybook(44, 16.0, (0.0, 0.0), 0.0, 0.0, 0.14), ao=0.72, reach=2.2, far=0)
    print(f"bridge: {m.triangles()} triangles ({m.report()})")
    return obj


LANDMARKS = (clocktower, church, gatehouse, bridge)

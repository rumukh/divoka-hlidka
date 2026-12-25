"""The eight houses of town.glb. Width along X, plain side walls, so that they stand in rows."""

from town_kit import *  # noqa: F403

STONE = "#b9ab98"


class House:
    """Shared frame of a house: walls, holes, colours and the usual roof furniture."""

    def __init__(self, name, seed, w, d, eave, plaster, roof, trim="#f3e6cd", damp=2.4):
        self.name, self.seed, self.w, self.d, self.eave = name, seed, w, d, eave
        self.m = Mesh(seed)
        self.trim = trim
        self.plaster = plaster_paint(plaster, seed, damp=damp)
        self.trim_paint = plaster_paint(trim, seed + 20, damp=damp * 0.7)
        self.roof_color = roof
        self.holes, self.roof, self.tiles = [], None, None
        self.knob = "gold"  # material of door knobs: one the house uses anyway
        self.levels = [0.0, 1.5, eave * 0.45, eave * 0.75, eave]

    def front(self):
        return self.m.at(0, -self.d / 2)

    def back(self):
        return self.m.at(0, self.d / 2, rz=PI)

    def window(self, x, z, *args, **kwargs):
        kwargs.setdefault("frame", self.trim)
        with self.front():
            self.holes.append(window(self.m, x, z, *args, **kwargs))

    def door(self, x, *args, **kwargs):
        kwargs.setdefault("knob", self.knob)
        with self.front():
            self.holes.append(portal(self.m, x, *args, **kwargs))

    def front_wall(self, gable=(), grid=2.6):
        with self.front(), self.m.label("walls"):
            wall(self.m, front_outline(self.w, self.levels, gable), [h for h in self.holes if h], "plaster", self.plaster, grid)

    def side_walls(self, sides="lr"):
        with self.m.label("walls"):
            body(self.m, self.w, self.d, self.levels, self.plaster, sides=sides)

    def cornice(self, z, profile=CORNICE, scale=1.0, col=None, depth=0.6):
        with self.front(), self.m.label("cornices"):
            cornice(self.m, self.w, z, profile, scale, "plaster", col or self.trim_paint, depth)

    def set_roof(self, roof, moss=0.5, low=None, high=None):
        self.roof = roof
        low = roof.eave if low is None else low
        high = roof.ridge if high is None else high
        self.tiles = tile_paint(self.roof_color, self.seed, low, high, moss)
        return roof

    def gable_end(self, grid=3.0, top=0.15):
        """The back wall up to the underside of a saddle roof whose ridge runs along Y."""
        r, a = self.roof, self.w / 2 - 0.22
        line = [(-x, r.z(x, self.d / 2) - top) for x in (a * k / 4 for k in range(-4, 5))]
        with self.back(), self.m.label("walls"):
            wall(self.m, front_outline(self.w, self.levels, line), (), "plaster", self.plaster, grid)

    def side_gables(self, top=0.15, grid=3.4):
        """Side walls up to a roof whose ridge runs along X (built with `rz` = -90 degrees)."""
        r, a = self.roof, self.d / 2 - 0.22
        for s in (1, -1):
            line = [(v, r.z(-v * s, s * self.w / 2) - top) for v in (a - a * k / 4 for k in range(9))]
            with self.m.at(rz=s * PI / 2), self.m.label("walls"), self.m.at(0, -self.w / 2):
                wall(self.m, front_outline(self.d, self.levels, line), (), "plaster", self.plaster, grid)
        with self.m.label("walls"):
            body(self.m, self.w, self.d, self.levels, self.plaster, sides="b")

    def back_windows(self, spots, w=1.3, h=1.8, **kwargs):
        with self.back():
            for x, z in spots:
                window(self.m, x, z, w, h, deep=False, simple=True, frame=self.trim, **kwargs)

    def parapet(self, gable, thick=0.7, coping_col=None, out=0.16):
        """A gable wall that stands above the roof: moulding on top and a back side."""
        with self.front(), self.m.label("gable"):
            a = self.w / 2 - 0.22
            outline = [(a, self.eave - 0.4), *gable, (-a, self.eave - 0.4)]
            wall(self.m, outline, (), "plaster", self.plaster, grid=0, y=thick, back=True)
            coping(self.m, outline, thick, coping_col or self.trim_paint, out=out)
            for s in (-1, 1):  # stones that carry the foot of the gable
                self.m.box((1.0, thick + 0.4, 0.75), (s * (self.w / 2 - 0.02), thick / 2, self.eave - 0.02), "plaster", self.trim_paint)

    def saddle(self, r, width=0.8, front=None, verge_step=1.1):
        """Skin, eaves, ridge and rear verge of a roof behind a parapet."""
        m = self.m
        saddle_roof(m, r, self.tiles, front=front, back=0.4)
        for s in (-1, 1):
            eave_tiles(m, r, s, r.y0 + 0.4, r.y1, self.tiles, width)
            verge_tiles(m, r, s, r.y1, self.tiles, facing=1, step=verge_step)
        ridge_tiles(m, ridge_line(r, r.y0 + 0.3), self.tiles)

    def finish(self, height, lean=(0.0, 0.0), flare=0.08, twist=2.0, wobble=0.2, belly=0.015):
        obj = self.m.build(self.name, storybook(self.seed, height, lean, flare, twist, wobble, belly))
        print(f"{self.name}: {self.m.triangles()} triangles ({self.m.report()})")
        return obj


def house_a():
    """Renaissance house with a stepped gable; obelisks on the steps, a cat behind the round window."""
    h = House("house_a", 1, 11.0, 12.0, 9.6, "#f0bd80", "#c4603f")
    m = h.m
    teal = "#3f8a84"
    r = h.set_roof(Saddle(5.85, -5.5, 6.4, 9.5, 16.9, sag=0.75, seed=1.0))
    steps = [(5.28, 11.7), (4.05, 13.7), (2.85, 15.6), (1.55, 17.5)]
    right = [(steps[0][0], steps[0][1])]
    for (_, below), (a, z) in zip(steps, steps[1:]):
        right += [(a, below), (a, z)]
    right += [(1.55 * math.cos(PI * k / 12), 17.5 + 1.5 * math.sin(PI * k / 12)) for k in range(1, 6)] + [(0, 19.0)]
    gable = mirror(right)

    h.door(-2.9, 2.1, 3.5, door="#2f6b6a")
    for x, light, extra in ((0.6, "lit", "pot"), (3.5, "dim", None)):
        h.window(x, 1.5, 1.7, 2.0, light=light, extra=extra, bars=(1, (0.62,)))
    for x, light, extra in ((-3.45, "warm", "curtain"), (0.0, "lit", None), (3.45, "dark", None)):
        h.window(x, 5.5, 1.5, 2.5, light=light, extra=extra, shutters=teal)
    for x, light in ((-2.6, "dim"), (0.0, "warm"), (2.6, "lit")):
        h.window(x, 10.3, 1.35, 1.95, light=light, bars=(1, (0.6,)))
    h.window(0, 13.75, 1.7, 1.7, "round", light="lit", extra="cat", sill=False, bars=(0, ()), n=6)
    h.front_wall(gable)
    h.side_walls()
    h.gable_end()
    h.back_windows([(1.6, 10.4)])
    h.parapet(gable)
    h.cornice(4.35, BAND)
    h.cornice(9.05, scale=0.9)
    with h.front():
        for a, z in steps[:3]:
            for s in (-1, 1):
                finial(m, s * (a - 0.42), 0.35, z + 0.1, 1.5, "obelisk")
        finial(m, 0, 0.35, 19.05, 1.5, "star")
        star(m, 0, -0.02, 17.4, 0.62, 0.14, srgb("#f3b94c"), 8, inner=0.55, back=False)

    h.saddle(r, width=0.88)
    dormer(m, r, 1, 0.6, 0.26, paint=h.tiles, plaster=h.plaster, light="lit")
    eyebrow(m, r, -1, 0.6, 0.3, paint=h.tiles, light="warm")
    chimney_on(m, r, 1.7, 4.0, 3.6, style="roofed", body="#d9b48e", roof=h.tiles)
    chimney_on(m, r, -2.2, -3.0, 3.0, 1.3, 0.9, style="pots")
    return h.finish(19.0, lean=(0.03, -0.015), flare=0.1, twist=2.6)


def house_b():
    """Baroque house: volutes, pilasters, a golden sun over an oval window."""
    h = House("house_b", 2, 12.0, 13.0, 9.8, "#f7ab98", "#bb543c", trim="#fbf0dc")
    m = h.m
    white = h.trim_paint
    r = h.set_roof(Saddle(6.35, -6.0, 6.9, 9.7, 17.3, sag=0.8, seed=2.0, bend=-0.2))
    lower = [(5.72, 10.7), (5.35, 11.5), (4.75, 11.75), (4.15, 12.4), (3.8, 13.3), (3.72, 14.2)]
    upper = [(3.45, 14.45), (3.5, 15.1), (3.1, 15.6), (2.6, 15.95), (2.25, 16.7), (2.2, 17.4)]
    crown = [(2.15 * math.cos(PI * k / 10), 17.5 + 1.75 * math.sin(PI * k / 10)) for k in range(5)]
    gable = mirror(lower + upper + crown + [(0, 19.25)])

    h.door(0, 2.3, 3.7, door="#7a3140", stone="#cbbba6")
    for x, light, extra in ((-3.7, "warm", "curtain"), (3.7, "lit", "candle")):
        h.window(x, 1.4, 1.75, 2.2, "segment", light=light, extra=extra, bars=(1, (0.6,)), n=3, simple=True)
    for x, light, extra in ((-3.8, "lit", None), (0.0, "warm", "curtain"), (3.8, "amber", "pot")):
        h.window(x, 5.55, 1.6, 2.45, "segment", light=light, extra=extra, hood="arc", bars=(1, (0.6,)), n=3)
    for x, light in ((-2.1, "dim"), (2.1, "lit")):
        h.window(x, 10.7, 1.45, 2.0, "segment", light=light, bars=(1, (0.6,)), n=2)
    h.window(0, 14.9, 1.9, 1.35, "round", light="lit", sill=False, bars=(1, ()), n=6)
    h.front_wall(gable)
    h.side_walls()
    h.gable_end()
    h.back_windows([(2, 10.4)])
    h.parapet(gable, out=0.18)
    h.cornice(4.5, BAND)
    h.cornice(9.2, scale=1.1)
    with h.front(), m.label("gable"):
        for x in (-5.55, -1.9, 1.9, 5.55):
            m.box((0.72, 0.16, 3.9), (x, -0.08, 6.8), "plaster", white, skip="bud")
            m.box((0.96, 0.26, 0.5), (x, -0.13, 8.96), "plaster", white, skip="bu")
        for z, a, k in ((14.2, 3.95, 0.8), (17.35, 2.5, 0.7)):
            path = [(-a, 0.6, z), (-a, 0, z), (a, 0, z), (a, 0.6, z)]
            m.sweep(path, [(p * k, q * k) for p, q in ((0, 0), (0.13, 0.16), (0.34, 0.36), (0.36, 0.52), (0, 0.6))], "plaster", white)
        for s in (-1, 1):
            scroll(m, s * 5.1, 10.72, 0.82, 0.7, srgb("#fbf0dc"), s)
            scroll(m, s * 2.95, 15.05, 0.56, 0.7, srgb("#fbf0dc"), s, turns=1.0, steps=3)
        star(m, 0, -0.05, 18.35, 0.72, 0.2, srgb("#ffc24a"), 8, inner=0.6, back=False)
        finial(m, 0, 0.35, 19.3, 1.5, "urn")

    h.saddle(r, width=1.0, verge_step=1.3)
    dormer(m, r, 1, 1.0, 0.24, 2.0, 1.6, h.tiles, h.plaster, "barrel", light="warm")
    dormer(m, r, -1, -0.6, 0.24, 2.0, 1.6, h.tiles, h.plaster, "barrel", light="lit", extra="cat")
    chimney_on(m, r, -1.9, 4.2, 3.7, 1.5, 1.0, style="pots", body="#e6b6a0")
    return h.finish(19.3, lean=(-0.02, -0.02), flare=0.07, twist=-2.2)


def stork(m, x, y, z, s=1.0, rz=0.0):
    """A stork asleep on one leg in its nest, bill on the breast."""
    rng = m.rng
    with m.at(x, y, z, rz=rz, scale=(s, s, s)), m.label("stork"):
        twig = srgb("#8f6d48")
        for i in range(12):  # loose sticks
            a = i * 2.4
            p = Vector((math.cos(a), math.sin(a), 0)) * 0.7 + Vector((0, 0, 0.12 + 0.03 * i))
            q = p + Vector((math.cos(a + 1.2), math.sin(a + 1.2), rng.uniform(-0.15, 0.35))) * rng.uniform(0.7, 1.0)
            m.lathe_between(p, q, 0.05, 0.03, 3, "wood", vary(twig, rng, 0.3))
        rings = []
        for r, zz in ((0.6, 0.0), (1.0, 0.2), (1.1, 0.55), (0.82, 0.62), (0.5, 0.42)):
            rings.append([(math.cos(a) * r * rng.uniform(0.9, 1.12), math.sin(a) * r * rng.uniform(0.9, 1.12), zz + rng.uniform(-0.05, 0.05)) for a in (2 * PI * i / 9 for i in range(9))])
        m.loops(rings, "wood", lambda p: vary(tint(twig, 1.35), rng, 0.3), cap1=True)
        white, black, red = srgb("#f6f1e8"), srgb("#2c2a3a"), srgb("#e8543a")
        m.tube([(0, 0, 0.3), (0, 0, 1.25)], 0.055, 4, "plaster", red)
        body = lambda p: black if (m.m.inverted() @ p).y > 0.38 else white
        with m.at(0, 0, 1.6, rx=-0.35):
            m.ball((0, 0.05, 0), 0.42, "plaster", body, 8, 6, scale=(0.82, 1.5, 0.95))
        m.tube([(0, -0.45, 1.75), (0, -0.62, 2.05), (0, -0.5, 2.4), (0, -0.42, 2.5)], [0.17, 0.12, 0.1, 0.08], 6, "plaster", white)
        m.ball((0, -0.47, 2.52), 0.18, "plaster", white, 7, 4)
        m.lathe_between((0, -0.6, 2.5), (0, -0.78, 1.8), 0.075, 0.015, 5, "plaster", red)
        for e in (-1, 1):
            m.ball((e * 0.14, -0.55, 2.56), 0.04, "plaster", black, 4, 3)


def house_c():
    """Half-timbered house: jettied, steep, with geraniums, hearts in the shutters and a stork's nest."""
    h = House("house_c", 3, 10.0, 12.0, 8.8, "#f3dfb4", "#cf7048", trim="#8a5a3c")
    m = h.m
    oak, light_oak = wood_paint("#6d4630", 3), wood_paint("#9a6a45", 5)
    jet = 0.55
    front = -6.0 - jet
    r = h.set_roof(Saddle(5.75, front - 0.95, 6.5, 8.5, 17.6, sag=0.7, seed=3.0, bend=0.28, kick=0.09))
    stone = stone_paint("#b3a593", 3)
    # Ground floor of field stone, set back.
    with h.front():
        hole = portal(m, 2.5, 2.0, 3.2, door="#8c4a2e", stone="#a4968a", rise=1.0, knob="metal", mat="stone")
        holes = [hole]
        for x, light in ((-2.9, "warm"), (-0.4, "lit")):
            holes.append(window(m, x, 1.4, 1.5, 1.7, light=light, frame="#8a5a3c", sash="#e9dcc0", frame_mat="wood", bars=(1, (0.6,)), extra="candle" if x < -1 else None))
        with m.label("walls"):
            wall(m, front_outline(9.8, [0, 1.5, 4.3]), holes, "stone", stone, 2.6)
    with m.label("walls"):
        body(m, 9.8, 12.0, [0, 1.5, 4.3], stone, mat="stone", sides="lrb", cols=2)
    # Upper floors: plaster between beams.
    y_wall = lambda x: r.z(x, front) - 0.2
    with m.at(0, front):
        holes = []
        for x, light, extra in ((-3.0, "lit", None), (0.0, "warm", "curtain"), (3.0, "amber", None)):
            holes.append(window(m, x, 5.65, 1.35, 1.9, light=light, extra=extra, frame="#8a5a3c", sash="#f0e2c4", frame_mat="wood", shutters="#b8483a", leaf=0.42, sill=False))
            if extra is None:
                flower_box(m, x, 5.62, 1.75, count=5, seed=int(x) + 5)
        for x, light in ((-1.25, "dim"), (1.25, "lit")):
            holes.append(window(m, x, 9.95, 1.2, 1.7, light=light, frame="#8a5a3c", sash="#f0e2c4", frame_mat="wood", bars=(1, (0.6,))))
        holes.append(window(m, 0, 13.55, 1.0, 1.35, "arch", light="lit", frame="#8a5a3c", sash="#f0e2c4", frame_mat="wood", bars=(1, ()), n=6))
        a = 4.78
        with m.label("walls"):
            line = [(x, y_wall(x)) for x in (a * k / 4 for k in range(4, -5, -1))]
            wall(m, [(a, 4.3), *line, (-a, 4.3)], holes, "plaster", h.plaster, 2.4)
        with m.label("beams"):
            def beam(x0, z0, x1, z1, w=0.42, d=0.2, bow=0.0, segs=1):
                m.beam((x0, -d / 2 + 0.02, z0), (x1, -d / 2 + 0.02, z1), w, d, "wood", oak, up=(0, -1, 0), chamfer=0.3, half=True)

            for z in (4.62, 8.7):
                beam(-a - 0.1, z, 0, z + 0.05, 0.5, 0.26)
                beam(0, z + 0.05, a + 0.1, z - 0.04, 0.5, 0.26)
            for z in (12.55, 15.6):
                half = (r.ridge - z) / (r.ridge - r.eave) * r.half * 0.92
                beam(-half, z, half, z, 0.4, 0.24)
            for x in (-4.62, -1.55, 1.55, 4.62):
                beam(x, 4.8, x * 0.985, 8.5, 0.42)
            for x in (-2.45, 0.0, 2.45):
                beam(x, 8.9, x * 0.96, 12.4, 0.38)
            for s in (-1, 1):
                beam(s * 4.5, 8.9, s * 2.6, 12.35, 0.36, 0.16)
                beam(s * 2.35, 12.7, s * 1.0, 15.5, 0.34, 0.16)
                beam(s * 4.5, 5.0, s * 3.95, 5.6, 0.3, 0.14)
            beam(0, 15.7, 0, 17.2, 0.34)
            # Ends of the floor beams under the jetty.
            for x in (-4.4, -2.65, -0.9, 0.9, 2.65, 4.4):
                m.box((0.4, 0.95, 0.42), (x, 0.32, 4.28), "wood", light_oak, skip="bu")
    with m.label("walls"):
        # Underside of the jetty and the upper side walls.
        m.add([(-5, front, 4.3), (5, front, 4.3), (5, -5.8, 4.3), (-5, -5.8, 4.3)], [(3, 2, 1, 0)], "wood", tint(srgb("#6d4630"), 0.5))
        ys = [front, -3, 1.5, 6.0]
        zs = [4.3, 6.6, 8.8]
        for s in (-1, 1):
            verts = [(s * 5.0, y, z) for z in zs for y in ys]
            f = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(2) for j in range(3)]
            m.add(verts, f if s > 0 else [tuple(reversed(q)) for q in f], "plaster", h.plaster)
            x0, x1 = sorted((s * 4.7, s * 5.0))
            m.add([(x0, front, 4.3), (x1, front, 4.3), (x1, front, 8.8), (x0, front, 8.8)], [(0, 1, 2, 3)], "plaster", h.plaster)
            x0, x1 = sorted((s * 4.7, s * 5.0))
            m.add([(x0, -6, 4.3), (x1, -6, 4.3), (x1, 6, 4.3), (x0, 6, 4.3)], [(3, 2, 1, 0)], "wood", tint(srgb("#6d4630"), 0.5))
        line = [(-x, r.z(x, 6.0) - 0.2) for x in (5 * k / 4 for k in range(-4, 5))]
        with h.back():
            wall(m, [(5, 4.3), (5, 6.6), (5, 8.8), *line, (-5, 8.8), (-5, 6.6), (-5, 4.3)], (), "plaster", h.plaster, 3.0)
    h.back_windows([(-2.4, 5.6), (2.4, 5.6), (0, 10.5)])

    saddle_roof(m, r, h.tiles, front=0.95, back=0.4, verge="#b98a5c", thick=0.34, soffit=1.1)
    for s in (-1, 1):
        eave_tiles(m, r, s, r.y0, r.y1, h.tiles, 0.86)
        verge_tiles(m, r, s, r.y0, h.tiles, facing=-1, step=0.95)
    ridge_tiles(m, ridge_line(r), h.tiles)
    dormer(m, r, 1, 0.2, 0.3, 1.8, 1.6, h.tiles, h.plaster, light="warm", frame="#a87a50", trim="#a87a50", finial=None)
    with m.label("beams"):
        # Hoist beam with a lantern under the peak.
        m.beam((0, front - 1.75, 16.35), (0, front + 0.3, 16.25), 0.3, 0.34, "wood", light_oak)
        lantern(m, 0, front - 1.5, 16.2, 0.42, 0.35)
    top = chimney_on(m, r, -1.5, 2.6, 3.4, 1.5, 1.5, style="plain", body="#c9a78a")
    stork(m, top.x, top.y, top.z - 0.05, 1.3, rz=0.9)
    return h.finish(17.6, lean=(-0.035, -0.012), flare=0.06, twist=3.0, wobble=0.24)


def house_sign(m, x, z):
    """A golden moon on a wrought-iron arm, seen from along the street."""
    iron, gold = srgb("#4a4658"), srgb("#ffc552")
    with m.at(x, 0, z, rz=PI / 2):  # local x runs back into the wall, local -y looks along the street
        m.tube([(0.0, 0, 0), (-0.9, 0, 0.12), (-1.75, 0, 0.0)], 0.055, 4, "metal", iron)
        m.tube([(0.0, 0, -0.7), (-0.35, 0, -0.55), (-0.75, 0, -0.1), (-0.95, 0, 0.1)], 0.045, 4, "metal", iron)
        for q in (-1.5, -0.95):
            m.tube([(q, 0, 0.05), (q, 0, -0.35)], 0.03, 3, "metal", iron)
        outer = [(math.cos(a) * 0.62, math.sin(a) * 0.62) for a in (math.radians(50 + 260 * i / 9) for i in range(10))]
        inner = [(0.2 + math.cos(a) * 0.5, math.sin(a) * 0.5) for a in (math.radians(300 - 240 * i / 7) for i in range(1, 7))]
        moon = [(p - 1.25, q - 0.9) for p, q in outer + inner]
        wall(m, moon, (), "gold", gold, grid=0, y=-0.09)
        wall(m, moon, (), "gold", gold, grid=0, y=0.09, back=True)
        m.loops([[(p, 0.09, q) for p, q in moon], [(p, -0.09, q) for p, q in moon]], "gold", tint(gold, 0.75))


def house_d():
    """Tall and narrow, with a bell gable and an oriel under its own copper hat; the sign of the golden moon."""
    h = House("house_d", 4, 9.0, 11.0, 12.6, "#8cc3cb", "#c25a3e", trim="#f6ecd6")
    m = h.m
    wine = "#a83e4a"
    r = h.set_roof(Saddle(4.85, -5.0, 5.9, 12.5, 19.3, sag=0.6, seed=4.0, bend=0.2))
    bell = [(4.28, 13.1), (4.02, 14.0), (3.3, 14.9), (2.55, 15.8), (2.12, 16.9), (1.95, 18.2)]
    crown = [(1.95 * math.cos(PI * k / 12), 18.4 + 1.9 * math.sin(PI * k / 12)) for k in range(6)]
    gable = mirror(bell + crown + [(0, 20.3)])
    h.door(1.9, 1.9, 3.4, door="#7c2f38")
    h.window(-2.0, 1.4, 2.0, 2.0, "segment", light="lit", extra="pot", bars=(2, (0.62,)), n=4)
    for z, lights in ((5.5, ("warm", "dark")), (9.1, ("lit", "amber"))):
        for s, light in zip((-1, 1), lights):
            h.window(s * 3.15, z, 1.05, 2.1, light=light, shutters=wine, leaf=0.42, bars=(1, (0.62,)), fw=0.18)
    h.window(0, 15.4, 1.7, 2.3, "arch", light="lit", extra="cat", bars=(1, (0.62,)), n=8)
    h.front_wall(gable)
    h.side_walls()
    h.gable_end()
    h.back_windows([(-2.2, 6), (2.2, 9.6), (0, 14.2)])
    h.parapet(gable, out=0.2)
    h.cornice(4.35, BAND)
    h.cornice(12.1, scale=0.9)
    copper = lambda p: mix(srgb("#4f9a83"), srgb("#9ad8bd"), 0.5 + 0.9 * fbm(p, 2, 0.7, 4))
    plan = [(-1.75, 0.1), (-1.1, -1.35), (1.1, -1.35), (1.75, 0.1)]
    ring = lambda k, z, dy=0.0: [(x * k, y * k + dy, z) for x, y in plan]
    with h.front(), m.label("oriel"):
        m.loops([ring(0.12, 3.9), ring(0.5, 4.35), ring(0.62, 4.45), ring(0.95, 5.1), ring(1.06, 5.2), ring(1.06, 5.42), ring(1.0, 5.5)], "plaster", h.trim_paint, closed=False)
        m.loops([ring(1.0, 5.5), ring(1.0, 8.3), ring(1.0, 11.3)], "plaster", h.plaster, closed=False)
        m.sweep([(x, y, 8.35) for x, y in plan], BAND, "plaster", h.trim_paint, caps=False)
        m.sweep([(x, y, 11.2) for x, y in plan], CORNICE, "plaster", h.trim_paint, caps=False)
        for z, lights in ((5.95, ("lit", "warm", "lit")), (9.0, ("warm", "lit", "dim"))):
            window_ = lambda w, light: window(m, 0, 0, w, 1.95, light=light, deep=False, sill=False, bars=(1, (0.62,)), fw=0.15, fd=0.16, frame=h.trim, jitter=0.02)
            with m.at(0, -1.35, z):
                window_(1.35, lights[1])
            for s, light in ((-1, lights[0]), (1, lights[2])):
                with m.at(s * 1.425, -0.625, z, rz=s * math.radians(65.9)):
                    window_(0.8, light)
        hat = [ring(1.32, 11.75), ring(1.12, 12.35), ring(0.72, 13.1), ring(0.36, 14.0), ring(0.1, 15.0)]
        m.loops(hat, "metal", copper, closed=False)
        m.loops([ring(1.0, 11.75), ring(1.32, 11.75)], "metal", tint(srgb("#4f9a83"), 0.5), closed=False)
        m.lathe([(0.1, 14.8), (0.3, 15.05), (0, 15.35)], 6, "gold", srgb("#f5bd4e"), y=-0.12)
    with h.front(), m.label("sign"):
        house_sign(m, -3.95, 4.75)
        finial(m, 0, 0.35, 20.3, 1.5, "ball")
    h.saddle(r, width=0.95)
    dormer(m, r, 1, 0.4, 0.28, 1.7, 1.5, h.tiles, h.plaster, light="amber")
    chimney_on(m, r, -1.7, 2.4, 3.5, 1.1, 1.3, style="roofed", body="#a9c4c4", roof=h.tiles)
    return h.finish(20.3, lean=(0.022, -0.02), flare=0.1, twist=-2.0, wobble=0.22)


def house_e():
    """Arcades on the ground floor and three sleepy eyes in the roof; the ridge runs along the street."""
    h = House("house_e", 5, 13.0, 14.0, 9.4, "#fbc873", "#d06a45", trim="#fdf3de")
    m = h.m
    r = h.set_roof(Saddle(7.75, -6.95, 6.95, 9.2, 16.6, sag=0.7, seed=5.0, bend=0.3))
    # Arcade: three arches on stout pillars, a lit room behind them.
    arches = []
    for x in (-4.25, 0.0, 4.25):
        out = [(a + x, b) for a, b in opening(3.2, 4.0, "arch", 8)]
        arches.append(out)
        with h.front(), m.label("arcade"):
            jamb = out[1:] + [out[0]]
            arch_trim(m, jamb, 0.34, 0.16, srgb("#cdbfa9"), 1.0, inner_col=srgb("#d8b98a"), key=0.42)
    h.holes += arches
    warm_room = lambda p: mix(srgb("#e8a45c"), srgb("#7c4a34"), smoothstep(3.2, 0.3, p.z) * 0.6)
    with h.front(), m.label("arcade"):
        m.add([(-6.2, 1.0, 4.25), (6.2, 1.0, 4.25), (6.2, 3.4, 4.25), (-6.2, 3.4, 4.25)], [(3, 2, 1, 0)], "plaster", srgb("#c98a50"))
        m.add([(-6.3, 0.0, 0.12), (6.3, 0.0, 0.12), (6.3, 3.4, 0.12), (-6.3, 3.4, 0.12)], [(0, 1, 2, 3)], "stone", srgb("#a08c78"))
        for s in (-1, 1):
            q = [(s * 6.2, 0.9, 0), (s * 6.2, 3.4, 0), (s * 6.2, 3.4, 4.3), (s * 6.2, 0.9, 4.3)]
            m.add(q, [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], "plaster", warm_room)
        with m.at(0, 3.4):
            door = portal(m, 0, 1.9, 3.1, door="#5c3a5e", stone="#c4b6a2", steps=0, light="lit", knob="metal")
            holes = [door] + [window(m, x, 1.2, 1.7, 1.9, light=light, frame="#e8d3a8", extra=extra) for x, light, extra in ((-3.7, "lit", "pot"), (3.7, "warm", "curtain"))]
            wall(m, [(-6.2, 0), (6.2, 0), (6.2, 4.3), (-6.2, 4.3)], holes, "plaster", warm_room, 0)
        for x in (-2.12, 2.12):
            lantern(m, x, -0.45, 3.9, 0.42, 0.25)
            m.tube([(x, 0.0, 3.55), (x, -0.15, 3.95), (x, -0.5, 3.95)], 0.045, 4, "metal", srgb("#3c3a4c"))
    for x, light, extra in ((-4.6, "lit", None), (-1.55, "warm", "curtain"), (1.55, "dark", None), (4.6, "lit", "cat")):
        h.window(x, 5.75, 1.45, 2.2, light=light, extra=extra, hood="gable", bars=(1, (0.62,)))
    h.front_wall()
    h.side_gables()
    h.back_windows([(-3.6, 5.6), (0, 5.6), (3.6, 5.6)])
    h.cornice(4.75, BAND)
    h.cornice(8.75, scale=1.15)
    with m.at(rz=-PI / 2):
        saddle_roof(m, r, h.tiles, front=0.45, back=0.45, soffit=1.1)
        eave_tiles(m, r, 1, r.y0, r.y1, h.tiles, 0.6)
        eave_tiles(m, r, -1, r.y0, r.y1, h.tiles, 1.1)
        for y, f in ((r.y0, -1), (r.y1, 1)):
            verge_tiles(m, r, 1, y, h.tiles, facing=f, step=1.3)
        ridge_tiles(m, ridge_line(r), h.tiles)
        for y, light in ((-4.1, "warm"), (0.1, "lit"), (4.2, "amber")):
            eyebrow(m, r, 1, y, 0.36, 3.7, 1.05, h.tiles, light, bars=3)
        chimney_on(m, r, 1.2, -5.0, 3.2, 1.2, 1.5, style="roofed", body="#e0b87c", roof=h.tiles)
        chimney_on(m, r, -1.6, 2.6, 2.7, 1.0, 1.0, style="hood", body="#d9a878")
    return h.finish(16.6, lean=(0.012, -0.02), flare=0.05, twist=1.6, wobble=0.24)


def house_f():
    """Corner house: a round turret with a crooked copper hat, a hipped roof."""
    h = House("house_f", 6, 12.0, 12.0, 9.6, "#c3a6df", "#cc6242", trim="#fbf0dc")
    m = h.m
    h.set_roof(Saddle(1, 0, 1, 9.5, 17.2))
    tent = Tent(6.45, 6.45, [(1, 1, 9.45), (0.9, 0.86, 10.5), (0.66, 0.5, 13.3), (0.36, 0.0, 17.2)], bend=lambda z: (0.03 * (z - 9.5), 0.12 * math.sin(z)))
    cx, cy, rad = -4.75, -4.75, 2.35

    h.door(3.2, 2.1, 3.5, door="#3f4f8a")
    for x, light, extra in ((-0.2, "lit", "candle"),):
        h.window(x, 1.45, 1.8, 2.1, "segment", light=light, extra=extra, bars=(1, (0.62,)), n=4)
    for x, light, extra in ((0.1, "warm", None), (3.7, "lit", "curtain")):
        h.window(x, 5.6, 1.6, 2.4, light=light, extra=extra, hood="gable")
    h.front_wall()
    h.side_walls("lrb")
    h.back_windows([(-2, 5.6)])
    h.cornice(4.5, BAND)
    h.cornice(9.0, scale=1.0)
    with m.label("cornices"):
        for i in range(7):  # corner stones on the open corner
            k = 0.95 if i % 2 else 0.7
            with m.at(5.98, -6.02, 0.1 + i * 0.64):
                m.box((k, 0.24, 0.56), (-k / 2 + 0.12, 0.02, 0.28), "plaster", vary(srgb("#cabda8"), m.rng, 0.12), skip="b")

    with m.at(cx, cy), m.label("turret"):
        n = 14
        m.lathe([(0.25, 2.3), (0.9, 2.8), (1.65, 3.6), (2.4, 4.4), (2.56, 4.5), (2.56, 4.85), (rad, 4.98)], n, "plaster", h.trim_paint)
        m.lathe([(rad, 4.98), (rad, 9.0), (rad * 1.02, 13.4)], n, "plaster", h.plaster)
        m.lathe([(rad, 8.95), (rad + 0.14, 9.05), (rad + 0.16, 9.3), (rad, 9.4)], n, "plaster", h.trim_paint)
        m.lathe([(rad, 13.0), (rad + 0.12, 13.1), (rad + 0.4, 13.5), (rad + 0.42, 13.75), (rad, 13.8)], n, "plaster", h.trim_paint)
        for z, spots in ((5.6, ((-90, "lit", "pot"), (-140, "warm", None))), (10.0, ((-78, "warm", None), (-126, "lit", "cat"), (-174, "amber", None), (-30, "lit", None)))):
            for deg, light, extra in spots:
                a = math.radians(deg)
                with m.at(math.cos(a) * (rad - 0.02), math.sin(a) * (rad - 0.02), z, rz=a + PI / 2):
                    window(m, 0, 0, 1.15, 2.15, "arch", light=light, extra=extra, deep=False, simple=True, frame=h.trim, bars=(1, (0.6,)), fw=0.2, n=6)
        lean = lambda z: (0.05 * (z - 13.6) ** 1.5 * 0.5, -0.02 * (z - 13.6) ** 1.4)
        copper_hat(m, [(3.05, 13.65), (2.35, 14.7), (1.5, 16.6), (0.75, 18.9), (0.1, 21.0)], 9, copper_paint(6), bend=lambda z: lean(max(z, 13.6)))
        dx, dy = lean(21.0)
        m.lathe([(0.12, 20.9), (0.34, 21.2), (0.3, 21.45), (0.06, 21.65), (0.05, 22.5)], 6, "gold", srgb("#f5bd4e"), x=dx, y=dy)
        flag = [(dx, dy, 21.85), (dx + 1.15, dy, 21.95), (dx + 0.85, dy, 22.15), (dx + 1.2, dy, 22.4), (dx, dy, 22.42)]
        m.add(flag * 2, [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)], "gold", srgb("#f5bd4e"))

    tent_roof(m, tent, h.tiles, width=(0.8, 1.3, None, 1.3), steps=[0, 0.14, 0.34, 0.6, 1.0], cols=3, hip_step=1.4)
    top = [tent.at(0, s, 1.0) + Vector((0, 0, 0.03)) for s in (-1, 0, 1)]
    ridge_tiles(m, top, h.tiles, 0.32)
    dormer(m, tent, 0, 0.32, 0.22, 2.2, 1.7, h.tiles, h.plaster, "barrel", light="lit")
    dormer(m, tent, 1, 0.05, 0.22, 1.8, 1.5, h.tiles, h.plaster, light="warm")
    chimney_on(m, tent, 2.4, 2.4, 3.6, 1.2, 1.2, style="pots", body="#d5b3c8")
    return h.finish(17.2, lean=(0.025, -0.012), flare=0.06, twist=2.0)


def house_g():
    """A terrace cut into the roof: a stargazer's telescope, plants, a string of lights."""
    h = House("house_g", 7, 11.0, 13.0, 9.0, "#a9dcb8", "#c65c40", trim="#fbf1dd")
    m = h.m
    blue = "#4a6fa8"
    r = h.set_roof(Saddle(7.2, -5.95, 5.95, 8.9, 16.2, sag=0.55, seed=7.0, bend=-0.25))
    h.door(-2.9, 2.0, 3.4, door="#3c5c94")
    for x, light, extra in ((0.6, "warm", "pot"), (3.5, "lit", None)):
        h.window(x, 1.45, 1.6, 2.0, light=light, extra=extra, shutters=None, hood="flat")
    for x, light, extra in ((-3.5, "lit", "cat"), (0.0, "amber", None), (3.5, "warm", "curtain")):
        h.window(x, 5.3, 1.5, 2.3, light=light, extra=extra, shutters=blue)
        if extra is None:
            with h.front():
                flower_box(m, x, 5.25, 1.9, count=6, seed=9, blooms=("#ffd34f", "#ffb03a", "#fff1b8"))
    h.front_wall()
    h.side_gables()
    h.back_windows([(-2.8, 5.4), (2.8, 5.4)])
    h.cornice(4.3, BAND)
    h.cornice(8.45, scale=1.0)

    ya, yb, tt = -3.4, 3.4, 0.66  # the cut in the front slope
    floor = 9.35  # height of the terrace
    with m.at(rz=-PI / 2):
        saddle_roof(m, r, h.tiles, front=0.45, back=0.45, soffit=1.0, sides=(-1,))
        ts = [0, 0.12, 0.32, 0.54, tt]
        slope_patch(m, r, 1, r.y0, ya, ts, h.tiles, ny=2)
        slope_patch(m, r, 1, yb, r.y1, ts, h.tiles, ny=2)
        slope_patch(m, r, 1, r.y0, r.y1, [tt, 0.78, 1.0], h.tiles)
        for a, b in ((r.y0, ya), (yb, r.y1)):
            eave_tiles(m, r, 1, a, b, h.tiles, 0.6, fine=True)
        tile_row(m, lambda s: r.at(1, ya + (yb - ya) * s, tt), lambda s: r.frame(1, 0, tt)[2], 11, h.tiles, fine=True)
        eave_tiles(m, r, -1, r.y0, r.y1, h.tiles, 0.9)
        for y, f in ((r.y0, -1), (r.y1, 1)):
            verge_tiles(m, r, 1, y, h.tiles, facing=f, step=1.1)
        ridge_tiles(m, ridge_line(r), h.tiles)
        chimney_on(m, r, -1.4, -3.6, 3.1, 1.3, 1.0, style="pots", body="#c9a27e")
        eyebrow(m, r, -1, 1.0, 0.36, 3.6, 1.0, h.tiles, "dim", bars=3)
        with m.label("roof"):
            for y, s in ((r.y0, -1), (r.y1, 1)):
                verge_board(m, r, 1, y, s, 0.45, [*ts, 0.78, 1.0], 0.26, srgb("#8a5a3c"), srgb("#6b4a35"))
        with m.label("terrace"):
            # Cheeks of the cut: plaster up to the tiles, seen from inside the terrace.
            for y, s in ((ya, 1), (yb, -1)):
                line = [r.at(1, y, 0.05 + (tt - 0.05) * k / 4) for k in range(5)] + [r.at(1, y, tt + 0.1)]
                x_back = line[-1].x
                v = [(line[0].x - 0.1, y, floor - 0.1), (x_back, y, floor - 0.1), *[(p.x, y, p.z + 0.03) for p in reversed(line)]]
                m.add(v, [tuple(range(len(v))) if s > 0 else tuple(reversed(range(len(v))))], "plaster", h.trim_paint)
    with m.label("terrace"):
        back = -r.at(1, 0, tt).x
        planks = 11
        for i in range(planks):
            a, b = ya + (yb - ya) * i / planks, ya + (yb - ya) * (i + 1) / planks
            c = vary(srgb("#b58a5e"), m.rng, 0.16)
            m.add([(a, -6.55, floor), (b, -6.55, floor), (b, back, floor), (a, back, floor)], [(0, 1, 2, 3)], "wood", c)
        m.box((yb - ya, 0.36, 0.62), (0, -6.4, floor - 0.3), "wood", srgb("#8a6040"), skip="b")
        with m.at(0, back, floor):
            top = r.at(1, 0, tt).z - floor - 0.1
            hole = [window(m, -1.75, 0.55, 1.5, 1.75, light="lit", extra="pot", frame=h.trim)]
            hole.append(window(m, 1.0, 0.05, 1.5, 2.5, light="warm", frame=h.trim, sill=False, bars=(1, (0.35, 0.68))))
            wall(m, [(ya, -0.3), (yb, -0.3), (yb, top), (0, top), (ya, top)], hole, "plaster", h.plaster, 0)
        rail = srgb("#f4e6cc")
        y = -6.35
        for i in range(8):
            x = ya + 0.15 + (yb - ya - 0.3) * i / 7
            m.box((0.16, 0.16, 1.25), (x, y, floor + 0.6), "wood", vary(rail, m.rng, 0.08), skip="ud")
        for z, d in ((1.25, 0.26), (0.62, 0.12)):
            m.beam((ya, y, floor + z), (yb, y, floor + z + 0.04), d, 0.13, "wood", rail)
        # The telescope on its tripod, pointing at the moon.
        px, py = 2.35, -4.9
        for a in (0.4, 2.5, 4.6):
            m.tube([(px, py, floor + 1.3), (px + math.cos(a) * 0.5, py + math.sin(a) * 0.5, floor)], 0.045, 4, "wood", srgb("#7a4c30"))
        aim = Vector((-0.45, -0.35, 0.78)).normalized()
        c = Vector((px, py, floor + 1.45))
        m.lathe_between(c - aim * 0.75, c + aim * 0.1, 0.11, 0.13, 7, "gold", srgb("#e9ae48"))
        m.lathe_between(c + aim * 0.1, c + aim * 1.15, 0.18, 0.22, 7, "gold", srgb("#d9953a"), cap=True)
        # Potted plants and a little table lamp.
        for x, y0, s in ((-2.85, -5.7, 1.0), (-2.7, -4.0, 1.35), (0.3, -5.85, 0.7)):
            m.lathe([(0.24 * s, floor), (0.36 * s, floor + 0.5 * s), (0.0, floor + 0.44 * s)], 7, "roof", srgb("#cf6f48"), x=x, y=y0)
            plant(m, x, y0, floor + 0.4 * s, 1.5 * s, 1.5 * s, "bush" if s > 0.9 else "fern", 3)
        # A string of lights from cheek to cheek.
        pts = [Vector((ya + (yb - ya) * i / 8, -6.0 + 0.4 * math.sin(i), floor + 2.9 - 0.75 * math.sin(PI * i / 8))) for i in range(9)]
        for x in (ya, yb):
            m.beam((x * 0.985, -5.95, floor - 0.2), (x * 0.985, -5.95, floor + 3.0), 0.14, 0.14, "wood", rail, up=(0, 1, 0))
        m.tube(pts, 0.025, 3, "wood", srgb("#3a3040"))
        for i, p in enumerate(pts[1:-1]):
            m.lathe([(0, p.z - 0.3), (0.12, p.z - 0.17), (0.05, p.z)], 5, "glow", srgb(("#ffd58a", "#ffb347", "#ff9a5c")[i % 3]), x=p.x, y=p.y)
    return h.finish(16.0, lean=(-0.025, -0.01), flare=0.07, twist=-2.4)


def house_h():
    """Sgraffito house: painted diamond stones, shells under the cornice, swallow-tail merlons."""
    h = House("house_h", 8, 12.0, 12.4, 10.2, "#f0dfb8", "#b9583d", trim="#f6e9cb")
    m = h.m
    rng = m.rng
    light, dark = srgb("#f7e8c4"), srgb("#80604e")
    h.set_roof(Saddle(1, 0, 1, 10.5, 17.6))
    dirt = plaster_paint("#ffffff", 8)
    cols, rows, cw, ch, z0 = 12, 12, 1.0, 0.76, 0.75
    a = 6.0

    def cell(i, j):
        """One sgraffito 'envelope': four triangles that look like a cut stone."""
        x0, z = -a + i * cw, z0 + j * ch
        v = [(x0, 0, z), (x0 + cw, 0, z), (x0 + cw, 0, z + ch), (x0, 0, z + ch), (x0 + cw / 2, 0, z + ch / 2)]
        k = rng.uniform(0.9, 1.08)
        tones = [mix(dark, light, t) for t in (0.0, 0.3, 1.0, 0.72)]  # bottom, right, top, left
        mid = m.m @ Vector(v[4])
        grime = dirt(mid)
        fcol = [tuple(c[q] * k * grime[q] for q in range(3)) for c in tones]
        m.add(v, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "plaster", fcol=fcol)

    # Windows take whole blocks of cells: (first column, columns, first row, rows).
    blocks = {}
    with h.front():
        def block(c, n, r0, k, make):
            for i in range(c, c + n):
                for j in range(r0, r0 + k):
                    blocks[i, j] = True
            x = -a + (c + n / 2) * cw
            hole = make(x, z0 + r0 * ch)
            # Points at every cell corner, so that no cracks open when the wall is bent.
            x0, zz = x - n * cw / 2, z0 + r0 * ch
            outline = [(x0 + i * cw, zz) for i in range(n)] + [(x0 + n * cw, zz + j * ch) for j in range(k)]
            outline += [(x0 + i * cw, zz + k * ch) for i in range(n, 0, -1)] + [(x0, zz + j * ch) for j in range(k, 0, -1)]
            wall(m, outline, [hole], "plaster", h.plaster, grid=0)

        frame = "#d9c7a4"
        block(1, 2, 1, 3, lambda x, z: window(m, x, z + 0.25, 1.35, 1.6, light="warm", extra="candle", frame=frame, sill=False, fw=0.2))
        block(8, 3, 1, 3, lambda x, z: window(m, x, z + 0.25, 2.1, 1.6, light="lit", frame=frame, bars=(2, (0.6,)), sill=False, fw=0.2, extra="cat"))
        for c, li, ex in ((1, "lit", None), (4, "dark", None), (6, "warm", "curtain"), (9, "amber", "pot")):
            block(c, 2, 6, 4, lambda x, z, li=li, ex=ex: window(m, x, z + 0.42, 1.25, 2.3, "arch", light=li, extra=ex, frame=frame, fw=0.22, bars=(1, (0.56,)), n=6))
        with m.label("sgraffito"):
            for i in range(cols):
                for j in range(rows):
                    if (i, j) not in blocks and not (4 <= i <= 6 and j < 5):
                        cell(i, j)
        # Door bay, plinth and the strip of shells under the cornice.
        door = portal(m, -0.5, 2.0, 3.5, door="#6a3b52", stone="#cbbca4", steps=1, knob="wood")
        with m.label("walls"):
            bay = [(-a, 0), (a, 0)] + [(a - i, z0) for i in range(6)] + [(1, z0 + j * ch) for j in range(1, 5)]
            bay += [(1 - i, z0 + 5 * ch) for i in range(4)] + [(-2, z0 + j * ch) for j in range(4, 0, -1)] + [(-2 - i, z0) for i in range(5)]
            wall(m, bay, [door], "plaster", plaster_paint("#c9b596", 8), grid=0)
        with m.label("sgraffito"):
            zs = z0 + rows * ch
            n, wide = 8, 1.5
            for i in range(n):
                cx = -a + (i + 0.5) * wide
                arc = [(cx + 0.7 * math.cos(PI * k / 6), 0, zs + 0.62 * math.sin(PI * k / 6)) for k in range(7)]
                fcol = [vary(light if k % 2 else dark, rng, 0.05) for k in range(6)]
                m.add([(cx, 0, zs), *arc], [(0, k + 1, k + 2) for k in range(6)], "plaster", fcol=fcol)
                top = zs + 0.72
                m.add([arc[0], (cx + wide / 2, 0, zs), (cx + wide / 2, 0, top), arc[1], arc[2], arc[3], (cx, 0, top)], [(0, 1, 2, 3), (3, 2, 4), (4, 2, 6, 5)], "plaster", light)
                m.add([arc[6], (cx - wide / 2, 0, zs), (cx - wide / 2, 0, top), arc[5], arc[4], arc[3], (cx, 0, top)], [(3, 2, 1, 0), (4, 2, 3), (5, 6, 2, 4)], "plaster", light)
    h.levels = [0.0, 1.5, 4.6, 7.6, 10.6]
    with m.label("walls"):
        body(m, h.w, h.d, h.levels, h.plaster, radius=0.02)
    h.back_windows([(-3, 5.8), (3, 5.8), (0, 5.8)])
    h.cornice(4.52, BAND)
    h.cornice(10.45, scale=1.15)

    # Attic: blind arches and swallow-tail merlons all along the front.
    zb = 11.1
    with h.front(), m.label("attic"):
        n, wide = 5, 2.36
        half = n * wide / 2
        right = []
        for i in range(n):
            x1 = half - i * wide
            c, s = x1 - wide / 2, wide * 0.36
            right += [(x1, zb + 0.75), (c + s, zb + 0.75), (c + s * 1.05, zb + 1.7), (c + s * 1.02, zb + 2.35), (c + s * 0.42, zb + 1.95), (c, zb + 1.45), (c - s * 0.42, zb + 1.95), (c - s * 1.02, zb + 2.35), (c - s * 1.05, zb + 1.7), (c - s, zb + 0.75)]
        right.append((-half, zb + 0.75))
        outline = [(half, zb - 0.1), *right, (-half, zb - 0.1)]
        wall(m, outline, (), "plaster", h.plaster, grid=0)
        wall(m, outline, (), "plaster", h.plaster, grid=0, y=0.75, back=True)
        prof = [(-0.08, -0.75), (0.12, -0.84), (0.12, 0.09), (-0.08, 0.0)]
        m.sweep([(x, 0, z) for x, z in outline], prof, "plaster", h.trim_paint, normal=(0, -1, 0))
        for i in range(n):
            c = half - (i + 0.5) * wide
            star(m, c, -0.03, zb + 0.95, 0.34, 0.08, tint(dark, 1.1), 4, "plaster", 0.4, back=False)
    tent = Tent(6.45, 6.2, [(1, 1, 10.55), (0.88, 0.9, 11.6), (0.5, 0.66, 14.3), (0.0, 0.4, 17.6)], bend=lambda z: (0.1 * math.sin(z * 0.8), 0.35))
    tent_roof(m, tent, h.tiles, width=(None, 1.15, None, 1.15), steps=[0, 0.14, 0.38, 0.68, 1.0], cols=3, hip_step=1.45)
    top = [tent.at(1, s, 1.0) + Vector((0, 0, 0.03 - 0.25 * (1 - s * s))) for s in (-1, -0.33, 0.33, 1)]
    ridge_tiles(m, top, h.tiles, 0.32)
    dormer(m, tent, 1, 0.05, 0.24, 1.9, 1.6, h.tiles, h.plaster, light="lit", finial=None)
    eyebrow(m, tent, 3, 0.0, 0.3, 3.7, 1.0, h.tiles, "warm", bars=3)
    chimney_on(m, tent, 1.8, 3.4, 3.9, 1.2, 1.2, style="roofed", body="#d8c09a", roof=h.tiles)
    return h.finish(17.6, lean=(0.015, -0.018), flare=0.06, twist=-1.6)


HOUSES = (house_a, house_b, house_c, house_d, house_e, house_f, house_g, house_h)

"""Moving and dangerous things of all chapters: barrels, carts, balloons, airships ... -> public/models/hazards.glb

    blender.exe --background --factory-startup --python tools/blender/hazards.py
    ... --python tools/blender/hazards.py -- --only barrel,crate     previews of some assets only

The sculpting kit (soft shapes, reduction to the triangle budget, parts) lives in cave.py.

The sizes are those of the shapes the bat collides with (src/game/obstacles.ts): radius 1 for balls, posts and
hubs, 10 x 2 for the arms of rotors. The game scales them. These things have to be seen in time in the
dark, so they are painted paler than the scenery, with light worn edges and here and there a warm light.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cave  # noqa: E402
from cave import *  # noqa: E402,F403
from cave import _boulder, np  # noqa: E402
from pond import _fish_shape, _little, _moss  # noqa: E402

ASSETS = {}


def asset(budget, **preview):
    return cave.asset(budget, ASSETS, **preview)


OAK = ("#ffd9a2", "#f3c286", "#ffe8bf", "#e9b476", "#fbcf95")
WEATHERED = ("#fff2de", "#ecdccb", "#fffaf0", "#dfd0c4", "#f6e6d2")
STEEL, SHINE, SHADE = "#d8d3ec", "#fdfcff", "#8d86a8"
BRASS, GILT, BRONZE = "#f2bb57", "#ffeab4", "#b8813f"
WINE, NIGHT = "#a3204c", "#2b1c3a"


# ----------------------------------------------------------------------------------- small helpers


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def across(d):
    """Two directions at right angles to d."""
    d = unit(d)
    u = unit(np.cross(d, (0, 0, 1.0) if abs(d[2]) < 0.9 else (1.0, 0, 0)))
    return u, np.cross(d, u)


def tones(*colors):
    """Several hex colours as an array."""
    return np.array([lin(c) for c in colors])


def flat(part):
    """The true normal of each triangle."""
    p = part.p
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def stud(at, out, radius, mat="metal", color=SHINE, sides=6, high=0.6):
    """The round head of a nail or a rivet."""
    out, (u, v) = unit(out), across(out)
    a = np.arange(sides) / sides * TAU
    ring = np.asarray(at, float) + (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v) * radius
    return fan(ring, mat, np.asarray(at, float) + out * radius * high).facing(out).paint(color)


def beam(size, mat, tone, bevel=0.04, location=(0, 0, 0), rotation=(0, 0, 0), edge=1.35, grain=None):
    """A box whose chamfers are worn and lighter."""
    part = box(size, mat, bevel, grain=grain).paint(tone)
    part.c[np.abs(flat(part)).max(1) < 0.97] = np.clip(lin(tone) * edge, 0, 1)
    return part.moved(location, rotation)


def ring_of(profile, sides, mat, colors, angle=40.0, axis="z", turn=0.0):
    """A closed ring: the cross-section [(radius, height), ...] turned around an axis."""
    a = np.arange(sides) / sides * TAU + turn
    rows = [*profile, profile[0]]
    p = np.stack([np.stack([r * np.cos(a), r * np.sin(a), np.full(sides, h)], -1) for r, h in rows])
    c = np.stack([np.tile(lin(k), (sides, 1)) for k in (*colors, colors[0])])
    part = lattice(p, mat, True, angle, c).outward()
    return part if axis == "z" else part.moved(rotation=(np.pi / 2, 0, 0) if axis == "y" else (0, np.pi / 2, 0))


def cells(points, mat, colors, around=True, angle=60.0):
    """A skin whose columns have one plain colour each, with crisp borders: stripes, gores, staves."""
    q = np.asarray(points, float)
    n = q.shape[1]
    parts = [lattice(q[:, [j, (j + 1) % n]], mat) for j in range(n if around else n - 1)]
    for part, c in zip(parts, colors):
        part.c[:] = c
    out = merge(parts)
    return out.smooth(angle)


def flag(points, mat, color, out=(0, -1, 0), centre=None):
    """A flat shape from its outline in space."""
    q = np.asarray(points, float)
    return fan(q, mat, q.mean(0) if centre is None else np.asarray(centre, float)).facing(out).paint(color)


def drawn(outline, at=(0, 0), y=0.0, size=1.0, mat="wood", color=WINE, centre=None):
    """A painted sign facing -Y: outline [(x, z), ...]."""
    q = np.array([(at[0] + x * size, y, at[1] + z * size) for x, z in outline])
    c = None if centre is None else (at[0] + centre[0] * size, y, at[1] + centre[1] * size)
    return flag(q, mat, color, centre=c)


CROWN = [(-0.42, -0.30), (0.42, -0.30), (0.60, 0.34), (0.24, 0.02), (0.0, 0.52), (-0.24, 0.02), (-0.60, 0.34)]


def crest(y, size, mat="wood", color=WINE, at=(0, 0)):
    """The stencil of the countess: a mosquito with spread wings under a crown, facing -Y."""
    x, z = at
    parts = [drawn(CROWN, (x, z + 0.60 * size), y, 0.62 * size, mat, color, (0, -0.12))]
    parts.append(drawn([(0.17 * math.sin(t) * (1.0 if math.cos(t) > 0 else 0.8), 0.40 * math.cos(t)) for t in np.arange(8) / 8 * TAU], (x, z - 0.18 * size), y, size, mat, color))
    for s in (-1, 1):
        parts.append(drawn([(s * a, b) for a, b in ((0.12, 0.10), (0.55, 0.30), (0.86, 0.22), (0.80, 0.0), (0.42, -0.06))], (x, z), y, size, mat, color))
        for a, b in (((0.14, -0.12), (0.62, -0.42)), ((0.12, -0.28), (0.40, -0.74))):
            d = np.array((b[1] - a[1], a[0] - b[0]))
            d = d / np.linalg.norm(d) * 0.045
            parts.append(drawn([(s * a[0] - d[0], a[1] - d[1]), (s * a[0] + d[0], a[1] + d[1]), (s * b[0], b[1])], (x, z), y, size, mat, color))
    parts.append(drawn([(-0.05, -0.52), (0.05, -0.52), (0.0, -1.0)], (x, z), y, size, mat, color))
    return merge(parts)


def eye(radius, iris="#ffb52e", pupil=20.0, size=44.0, columns=12, rows=7, turn=(0, 0, 0), at=(0, 0, 0), shine=True, whole=False):
    """A cartoon eye with a white, looking along -Y. `pupil` and `size` (of the iris) in degrees; `whole`: also its back."""
    p0, p1 = math.radians(pupil), math.radians(size)
    ring = np.concatenate([[0, p0 * 0.9, p0 * 1.1, (p0 + p1) / 2, p1 * 0.95, p1 * 1.08], np.linspace(p1 * 1.3, math.radians(120), max(rows - 6, 1)), [np.pi] * whole])
    a = np.arange(columns) / columns * TAU
    p = np.stack([np.stack([np.sin(t) * np.cos(a) * radius, np.full(columns, -math.cos(t) * radius), np.sin(t) * np.sin(a) * radius], -1) for t in ring])
    # The shader reads u = angle / pi, here with the pupil at pi / 2; the iris ends 0.42 behind it.
    u = np.interp(ring, (0, p0, p1, np.pi), (0, np.pi / 2, np.pi / 2 + 0.42, np.pi / 2 + 1.3)) / np.pi
    uv = np.repeat(np.stack([u, np.full_like(u, 0.5)], -1)[:, None], columns + 1, 1)
    part = lattice(p, "eye", True, 180, np.tile(lin(iris), (len(ring), columns, 1)), uv=uv).outward((0, 0, 0))
    if shine:
        d = unit((-0.34, -0.86, 0.40))
        s, t = across(d)
        b = np.arange(6) / 6 * TAU
        spot = d + (np.cos(b)[:, None] * s + np.sin(b)[:, None] * t) * 0.17
        spot = spot / np.linalg.norm(spot, axis=1, keepdims=True) * radius * 1.01
        part = merge(part, fan(spot, "glow", d * radius * 1.02, color=np.tile((0.6, 0.62, 0.7), (6, 1))).facing(d))
    return part.moved(at, turn)


def lid(radius, close=0.1, tilt=0.0, color="#7a2348", mat="skin", columns=9, rows=4, turn=(0, 0, 0), at=(0, 0, 0)):
    """An eyelid over an eye that looks along -Y: it covers everything above `close` (-1 to 1)."""
    b = np.linspace(-np.pi / 2, np.pi / 2, columns)[None]
    e = np.linspace(math.asin(close), np.pi / 2, rows)[:, None]
    p = np.stack(np.broadcast_arrays(np.sin(b) * np.cos(e), -np.cos(b) * np.cos(e), np.sin(e) * np.ones_like(b)), -1)
    p = np.concatenate([p[:1] * radius * 0.98, p[:1] * radius * 1.12, p[1:] * radius * 1.09])
    c = np.concatenate([np.tile(lin(color) * 0.5, (1, columns, 1)), np.tile(np.clip(lin(color) * 1.5, 0, 1), (1, columns, 1)), np.tile(lin(color), (rows - 1, columns, 1))])
    return lattice(p, mat, False, 70, c).outward((0, 0, 0)).moved(rotation=(0, tilt, 0)).moved(at, turn)


def looped(points, radius, sides, mat, color, normal=(0, 1, 0), turn=0.0):
    """A closed wire through points that lie about in one plane; the last one is joined to the first."""
    q, n = np.asarray(points, float), unit(normal)
    t = np.roll(q, -1, 0) - np.roll(q, 1, 0)
    side = np.cross(t, n)
    side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    a = np.arange(sides) / sides * TAU + turn
    ring = q[:, None] + (side[:, None] * np.cos(a)[None, :, None] + n * np.sin(a)[None, :, None]) * radius
    return lattice(np.concatenate([ring, ring[:1]]), mat, True).outward().paint(color)


def link(at, long, wide, thick, turn=0.0, points=6, sides=4, tone=STEEL, mat="metal"):
    """One link of a chain that hangs along Z; `turn` around Z."""
    a = np.arange(points) / points * TAU + np.pi / points
    x, z = np.cos(a) * (wide / 2 - thick) * 1.3, np.sin(a) * (long / 2 - thick) * 1.1
    x, z = np.clip(x, thick - wide / 2, wide / 2 - thick), np.clip(z, thick - long / 2, long / 2 - thick)
    c = lin(tone)
    shade = lambda p, n: c * (0.62 + 0.75 * np.clip(0.5 + 0.5 * n[:, 2:3] - 0.35 * n[:, 1:2], 0, 1.2))  # noqa: E731
    return looped(np.stack([x, 0 * x, z], -1), thick, sides, mat, shade, turn=np.pi / 4).moved(at, (0, 0, turn))


def chain(z0, z1, long, wide, thick, tone=STEEL, points=6, sides=4, turn=0.0):
    """Links from z0 up to z1."""
    count = max(1, round((z1 - z0 - long) / (long - 2.3 * thick)) + 1)
    pitch = (z1 - z0 - long) / max(count - 1, 1)
    return merge([link((0, 0, z0 + long / 2 + k * pitch), long, wide, thick, turn + (k % 2) * np.pi / 2, points, sides, tone) for k in range(count)])


def sparkle(at, size, color="#ffe08a", rays=6, seed=1):
    """The spark at the end of a fuse: a little star of thin spikes."""
    parts = []
    for k in range(rays):
        q = (k + 0.3 * math.sin(k * 5 + seed)) / rays * TAU
        out = unit((math.cos(q), 0.35 * math.cos(k * 2.4 + seed), math.sin(q)))
        parts.append(sweep([np.asarray(at), np.asarray(at) + out * size * (1.0 if k % 2 else 0.7)], [size * 0.2, 0.0], 3, "glow", caps=(False, False)).paint(color))
    return merge(parts)


def glint(points, thick=0.035, color=(0.30, 0.36, 0.56)):
    """Moonlight on the edge of a blade: a thin line that shines a little by itself."""
    q = np.asarray(points, float)
    return sweep(q, thick * np.sin(np.linspace(0.12, np.pi - 0.12, len(q))) ** 0.6, 3, "glow", caps=(False, False)).paint(color)


def moonlit(part, faces, mat="cap", color=(0.36, 0.42, 0.66)):
    """Some faces of a part, mostly narrow edges, shine a little: seen in time with the moon behind them."""
    part.m[faces], part.c[faces] = cave.MATS.index(mat), color
    return part


def as_material(part, mat, *old):
    """Moves parts of a model to another material: every material costs a draw call."""
    ids = [cave.MATS.index(name) for name in old]
    part.m[np.isin(part.m, ids)] = cave.MATS.index(mat)
    return part


def wear(base, light, dark, seed=0, scale=1.6):
    """Old paint or iron: patches of light and dark, pale on top."""

    def color(p, n):
        k = fnoise(p, scale, 3, seed)
        c = blend(lin(base), lin(light), np.clip(k * 1.3, 0, 1) * 0.7 + 0.25 * np.clip(n[:, 2], 0, 1))
        return blend(c, lin(dark), np.clip(-k * 1.4, 0, 1) * 0.75)

    return color


# ==================================================================================== rolling things


@asset(1350)
def barrel():
    """Lies across the way (axis X) and rolls towards the player: fifteen staves, four hoops, a cork."""
    rng = np.random.default_rng(3)
    count, half = 15, 1.15
    z = np.array((-1.15, -0.78, -0.38, 0.0, 0.38, 0.78, 1.15))
    size = lambda h: 1.0 - 0.215 * (np.asarray(h) / half) ** 2  # noqa: E731
    a = np.stack([(np.arange(count) + 0.045) / count, (np.arange(count) + 0.955) / count], -1).ravel() * TAU - np.pi / 2
    p = np.stack(np.broadcast_arrays(size(z)[:, None] * np.cos(a), size(z)[:, None] * np.sin(a), z[:, None]), -1)
    paint = []
    for k in range(count):
        paint += [lin(OAK[int(rng.integers(5))]) * rng.uniform(0.82, 1.14), lin("#4a2f22")]
    paint[4 * 2] = lin("#ffe2b0")  # a new stave among the old ones
    parts = [cells(p, "wood", np.clip(paint, 0, 1), angle=50)]
    for h, w in ((-1.0, 0.17), (-0.52, 0.13), (0.52, 0.13), (1.0, 0.17)):
        s, t = np.sign(h), 0.04
        r0, r1, z0, z1 = float(size(h - s * w / 2)), float(size(h + s * w / 2)), h + s * (w / 2 - 0.012), h + s * (w / 2 - 0.050)
        hoop = turned_shape([(r0 - 0.01, h - s * w / 2), (r0 + t, h - s * (w / 2 - 0.012)), (r1 + t, z1), (r1 + t, z0), (r1 - 0.01, h + s * w / 2)], 20, "metal", (SHADE, STEEL, SHINE, SHINE, SHADE), 35).outward((0, 0, h))
        mid = hoop.p.mean(1)[:, 2]
        parts.append(moonlit(hoop, (mid > min(z0, z1)) & (mid < max(z0, z1))))
        for q in (0.4, 0.4 + np.pi):
            d = np.array((math.cos(q), math.sin(q), 0))
            parts.append(stud(d * (float(size(h)) + t - 0.005) + (0, 0, h), d, 0.045, color="#ffffff"))
    for s in (-1, 1):
        rim = turned_shape([(size(half), s * half), (0.70, s * half), (0.685, s * 1.03)], 15, "wood", ("#ffe0ae", "#ffe0ae", "#8a5c3a"), 30, turn=-np.pi / 2).facing((0, 0, s))
        parts.append(rim)
        xs = np.linspace(-0.69, 0.69, 6)
        for i in range(5):
            u, v = xs[i] + 0.012, xs[i + 1] - 0.012
            m = (u + v) / 2
            h = [math.sqrt(max(0.69**2 - q * q, 0)) for q in (u, m, v)]
            board = flag([(u, -h[0], s * 1.035), (m, -h[1], s * 1.035), (v, -h[2], s * 1.035), (v, h[2], s * 1.035), (m, h[1], s * 1.035), (u, h[0], s * 1.035)], "wood", np.clip(lin(OAK[i]) * rng.uniform(0.75, 0.95), 0, 1), (0, 0, s))
            board.uv = board.p[..., [0, 1]].copy()
            parts.append(board)
    d = np.array((0.0, -1.0, 0.0))
    for r, h, mat, tone in ((0.15, 0.03, "metal", BRASS), (0.09, 0.12, "wood", "#f2c48c")):
        cork = turned_shape([(r, -0.05), (r, h * 0.7), (r * 0.8, h), (0.0, h)], 8, mat, (tone, tone, GILT, GILT), 50)
        parts.append(cork.moved(d * 0.99, (np.pi / 2, 0, 0)))
    return occlude(merge(parts), 0.6, 0.35, 24).moved(rotation=(0, np.pi / 2, 0)).object("barrel")


@asset(1300)
def trunk():
    """A tree trunk in the river, along Y; its broken end with the year rings looks at the player."""
    line = curve([(0.03, -2.95, 0.0), (-0.05, -1.2, 0.03), (0.05, 1.0, -0.03), (0.0, 2.95, 0.0)], 8)
    clay = Clay((-1.65, -3.35, -1.25), (1.65, 3.2, 1.6), 0.05)
    clay.add(path(line, [0.95, 0.92, 0.89, 0.91, 0.88, 0.86, 0.87, 0.85]), 0.1)
    rng = np.random.default_rng(5)
    for k in range(9):  # knots and flutes
        t, y = rng.uniform(0, TAU), rng.uniform(-2.6, 2.6)
        clay.add(ball((math.cos(t) * 0.80, y, math.sin(t) * 0.80), (0.24, 0.52, 0.24)), 0.18)
    x, y, z = clay.axes[0][:, None, None], clay.axes[1][None, :, None], clay.axes[2][None, None, :]
    turn = np.arctan2(z, x)
    clay.d = smax(clay.d, (-2.92 - 0.10 * np.sin(turn * 3 + 0.6) - 0.06 * np.sin(turn * 7) - y).astype(np.float32), 0.03)
    clay.d = smax(clay.d, (y - 2.9 - 0.1 * np.sin(turn * 5)).astype(np.float32), 0.05)
    moss = _moss(clay, lambda x, y: 0.42 + 0.12 * np.sin(y * 1.7) + 0.9 * step(-2.2, -2.9, y) + 0.5 * step(2.0, 2.8, y), 0.085, 200, 4, 0.7)
    snags = [  # stumps of branches: from, to, radii
        ((0.45, -1.35, 0.40), (0.98, -1.78, 0.74), 0.31, 0.19),
        ((-0.50, -0.45, 0.30), (-1.03, -0.76, 0.52), 0.28, 0.17),
        ((0.05, 0.90, 0.50), (0.22, 0.45, 1.05), 0.28, 0.17),
        ((0.55, 1.95, -0.10), (1.05, 1.62, -0.02), 0.27, 0.17),
    ]
    for foot, head, r0, r1 in snags:
        d = unit(np.subtract(head, foot))
        clay.add(cone(foot, np.add(head, d * 0.2), r0, r1), 0.16)
        euler = Vector((0, 0, 1)).rotation_difference(Vector(d)).to_euler()
        clay.cut(block(np.add(head, d * 0.45), (0.9, 0.9, 0.9), 0.02, euler), 0.02)
    body = clay.body(2)
    body.push(0.045 * fnoise(body.v * np.array((1, 0.22, 1)), 2.6, 3, 6))
    ridge = body.ridges(24)

    def color(p, n):
        run = fnoise(p * np.array((1.6, 0.25, 1.6)), 1.6, 3, 5)
        c = blend(lin("#a8826a"), lin("#dcb28a"), step(-0.2, 0.6, run))
        c = blend(c, lin("#9088b0"), 0.45 * step(0.05, 0.6, fnoise(p, 0.8, 3, 8)))
        c = blend(c, lin("#ffe0b4"), 0.75 * step(0.1, 0.9, ridge))
        c = blend(c, lin("#54394a"), 0.8 * step(0.05, 0.8, -ridge))
        c = blend(c, lin("#56698a"), 0.6 * step(-0.25, -0.75, p[:, 2]))  # wet
        for foot, head, _, r1 in snags:
            d = unit(np.subtract(head, foot))
            c = blend(c, lin("#fff0cf"), step(-0.10, -0.03, (p - head) @ d) * step(0.35, 0.8, n @ d) * step(2.4 * r1, 1.6 * r1, np.linalg.norm(p - head, axis=1)))
        return blend(c, lin("#ffe2b0"), step(-0.5, -0.8, n[:, 1]) * step(-2.7, -2.85, p[:, 1]))

    bark = body.paint(color).reduce(520, "bark", focus=0.35 * step(-2.3, -2.8, body.v[:, 1]))
    bark_mapped(bark, [(line, 0.95), *[(np.array((foot, head)), 0.2) for foot, head, *_ in snags]], 3.2)
    bark.m[(flat(bark)[:, 1] < -0.6) & (bark.p.mean(1)[:, 1] < -2.6)] = cave.MATS.index("wood")
    parts = [bark, moss]
    rings, paint = [], []
    for r, c, h in ((0.84, "#fff0cc", 0.0), (0.75, "#e0a266", -0.012), (0.66, "#fff0cc", 0.0), (0.52, "#e3a96c", -0.012), (0.42, "#ffecc4", 0.0), (0.24, "#d6955a", -0.01), (0.0, "#a8683e", -0.03)):
        a = np.arange(14) / 14 * TAU
        q = r * (1 + 0.07 * around(a, 4, 5))
        rings.append(np.stack([0.04 + np.cos(a) * q, np.full(14, -3.07 - h), np.sin(a) * q], -1))
        paint.append(np.tile(lin(c), (14, 1)))
    for k in range(len(rings) - 1):  # foxfire: rotten wood shines a little in the dark
        band = lattice(np.stack(rings[k : k + 2]), "wood" if k % 2 else "cap", True, 180, np.stack(paint[k : k + 2])).facing((0, -1, 0))
        parts.append(band if k % 2 else band.shade(0.60))
    parts.append(drawn([(0.0, 0.03), (0.42, 0.19), (0.76, 0.42), (0.36, 0.25)], (0.04, 0), -3.10, 1.0, "wood", "#6a4430"))
    toadstools = merge(_little(-0.62, -2.15, 0.60, 0.56, 0.32, 2, columns=8), _little(-0.22, -2.30, 0.78, 0.36, 0.21, 5, columns=7, spots=1))
    parts.append(as_material(toadstools, "cap", "skin", "glow"))
    return occlude(merge(parts), 0.6, 0.8, 24).object("trunk")


@asset(1400)
def millstone():
    """Stands on its edge, the grooved face towards the player, and rolls sideways (axis Y)."""
    harps, share = 8, np.array((0.0, 0.085, 0.42, 0.485, 0.55, 0.915))
    deep = np.array((1.0, 0.0, 0.0, 0.7, 0.0, 0.0))
    a = ((np.arange(harps)[:, None] + share[None]) / harps * TAU).ravel()
    groove = np.tile(deep, harps)
    second = np.tile(np.array((0, 0, 0, 1.0, 0, 0)), harps)
    chip = np.exp(-((np.angle(np.exp(1j * (a - 0.62))) / 0.17) ** 2)) + 0.8 * np.exp(-((np.angle(np.exp(1j * (a - 3.9))) / 0.11) ** 2))
    face, colors = [], []
    pale, low = lin("#fff4e2"), lin("#65587a")
    for r, y, k in ((1.0, -0.20, 0.0), (0.955, -0.275, 0.55), (0.80, -0.275, 1.0), (0.56, -0.275, 1.0), (0.36, -0.275, 1.0), (0.27, -0.275, 0.0), (0.24, -0.23, 0.0)):
        twist = 0.62 * (1 - r) ** 1.1
        dip = groove * k * (1 - second * (r < 0.5))
        rr = r * (1 - 0.10 * chip * (r > 0.9))
        face.append(np.stack([np.cos(a + twist) * rr, y + 0.075 * dip + 0.04 * chip * (r > 0.9), np.sin(a + twist) * rr], -1))
        mottle = 1 + 0.10 * around(a + twist, 9, r * 5)
        colors.append(blend(pale, low, dip) * mottle[:, None] * (0.8 if r < 0.3 else 1.0))
    parts = [lattice(np.stack(face[1:]), "rock", True, 32, np.clip(np.stack(colors[1:]), 0, 1)).facing((0, -1, 0))]
    parts.append(moonlit(lattice(np.stack(face[:2]), "rock", True, 32).facing((0, -1, 0)), slice(None), color=(0.40, 0.44, 0.62)))
    b = np.arange(24) / 24 * TAU
    side = np.stack([np.stack([np.cos(b) * r, np.full(24, y), np.sin(b) * r], -1) for r, y in ((0.80, -0.20), (0.985, -0.185), (1.0, 0.0), (1.0, 0.20), (0.94, 0.275), (0.24, 0.275), (0.24, -0.24))])
    tone = np.stack([np.tile(lin(c), (24, 1)) for c in ("#c8b8b0", "#f4e8d8", "#e0d2c6", "#e0d2c6", "#f4e8d8", "#b8aab4", "#4a4058")])
    parts.append(lattice(side, "rock", True, 35, tone).outward())
    for part in parts:  # finer grain than on a cliff
        part.uv = part.p[..., [0, 2]] * 2.2 + part.p[..., 1:2] * 2.2
    parts.append(ring_of([(0.99, 0.10), (1.035, 0.085), (1.035, -0.085), (0.99, -0.10)], 24, "metal", (SHADE, STEEL, SHINE, SHADE), axis="y"))
    for k in range(4):  # the iron cross that drives it
        arm = slab(np.array([(0.12, -0.075), (0.36, -0.085), (0.52, -0.17), (0.47, 0.0), (0.52, 0.17), (0.36, 0.085), (0.12, 0.075)]), 0.06, "metal", 0.022, 30, back=False).paint(SHINE)
        arm.c[np.abs(flat(arm)[:, 1]) < 0.9] = lin(STEEL)
        parts.append(arm.moved((0, -0.266, 0), (0, k * np.pi / 2 + 0.3, 0)))
    hole = ring_of([(0.235, 0.05), (0.235, -0.04), (0.20, -0.055), (0.15, -0.055), (0.12, 0.05)], 14, "metal", (SHADE, SHINE, SHINE, STEEL, NIGHT), axis="y")
    r = np.hypot(*hole.p[..., [0, 2]].mean(1).T)
    parts.append(moonlit(hole, (r > 0.20) & (hole.p[..., 1].max(1) < -0.03), color=(0.40, 0.44, 0.62)).moved((0, -0.27, 0)))
    return occlude(merge(parts), 0.55, 0.3, 24).object("millstone")


@asset(1200)
def crate():
    """A box of the mosquito army: planks, iron edges, and the countess's stencil on all four sides."""
    rng = np.random.default_rng(8)
    parts = [box((1.58, 1.58, 1.58), "wood", 0.0).paint("#3d2a26")]
    sides = [(0, 0, 0), (0, 0, np.pi / 2), (0, 0, np.pi), (0, 0, -np.pi / 2), (np.pi / 2, 0, 0), (-np.pi / 2, 0, 0)]
    for k, turn in enumerate(sides):
        face = []
        xs = np.linspace(-0.80, 0.80, 5)
        for i in range(4):
            tone = np.clip(lin(OAK[int(rng.integers(5))]) * rng.uniform(0.86, 1.12), 0, 1)
            m, j = (xs[i] + xs[i + 1]) / 2, rng.uniform(-0.008, 0.008)
            board = batten((m, -0.8), (m, 0.8), 0.375, 0.055 + j, "wood", tone, -0.79, False, 0.02)
            board.c[np.abs(flat(board)[:, 1]) < 0.9] = np.clip(tone * 1.3, 0, 1)
            face.append(board)
        if k < 4:
            face.append(crest(-0.857, 0.52, "cap", "#e8244e", (0, 0.03)).shade(0.62))
        face = merge(face)
        parts.append(face.moved(rotation=turn))
    for axis in range(3):
        for u in (-1, 1):
            for v in (-1, 1):
                section = np.array([(0.66, 0.845), (0.66, 0.875), (0.845, 0.875), (0.875, 0.845), (0.875, 0.66), (0.845, 0.66)])
                rows = []
                for t in (-0.84, 0.84):
                    q = np.zeros((6, 3))
                    q[:, axis], q[:, (axis + 1) % 3], q[:, (axis + 2) % 3] = t, section[:, 0] * u, section[:, 1] * v
                    rows.append(q)
                strip = lattice(np.stack(rows), "metal", False, 30, np.tile(tones(SHADE, STEEL, SHINE, SHINE, STEEL, SHADE), (2, 1, 1))).outward((0, 0, 0))
                parts.append(moonlit(strip, np.abs(flat(strip)).max(1) < 0.9))
                for t in (-0.36, 0.36):
                    at = np.zeros(3)
                    at[axis], at[(axis + 1) % 3], at[(axis + 2) % 3] = t, 0.755 * u, 0.875 * v
                    out = np.zeros(3)
                    out[(axis + 2) % 3] = v
                    parts.append(stud(at, out, 0.05, color="#ffffff", sides=5))
    for x in (-1, 1):
        for y in (-1, 1):
            for h in (-1, 1):
                parts.append(beam((0.30, 0.30, 0.30), "metal", STEEL, 0.07, (x * 0.737, y * 0.737, h * 0.737), edge=1.7))
    return occlude(merge(parts), 0.6, 0.35, 24).object("crate")


@asset(1100)
def sack():
    """A flour sack that falls from the hoist; stands on the origin."""
    n = 26
    prof = curve([(0.62, 0.0), (0.93, 0.10), (1.0, 0.42), (0.98, 0.85), (0.80, 1.30), (0.47, 1.68), (0.24, 1.88)], 11)
    a = np.arange(n) / n * TAU
    rows, colors = [], []
    pale, fold = lin("#fff0cf"), lin("#b8925f")
    for i, (r, z) in enumerate(prof):
        t = i / (len(prof) - 1)
        calm = 1 - 0.85 * np.exp(-((np.angle(np.exp(1j * (a + np.pi / 2))) / 0.75) ** 2)) * float(step(0.95, 0.6, t))
        lines = (np.cos(a * n / 2) * (0.02 + 0.12 * t**2.2) + 0.05 * around(a, 5, 3 + t) * (1 - t)) * calm
        rows.append(np.stack([np.cos(a) * r * (1 + lines), np.sin(a) * r * (1 + lines) * 0.96, z + 0.05 * around(a, 4, 7) * math.sin(np.pi * t)], -1))
        shade = 0.5 - 0.5 * np.cos(a * n / 2)
        c = blend(pale, fold, shade * (0.12 + 0.75 * t**1.6))
        c = blend(c, lin("#fffaf0"), 0.6 * step(0.35, 0.0, t) * (0.6 + 0.4 * around(a, 6, 9)))
        colors.append(c)
    parts = [lattice(np.stack(rows), "cloth", True, 180, np.clip(np.stack(colors), 0, 1)).outward((0, 0, 0.9))]
    parts.append(fan(rows[0], "cloth", (0, 0, 0.0)).facing((0, 0, -1)).paint("#c8a878"))
    top = []
    paint = []
    for r, z, c in ((0.24, 1.88, "#a87c4c"), (0.36, 2.06, "#ffeccb"), (0.56, 2.30, "#fff6e2"), (0.50, 2.36, "#ffffff"), (0.20, 2.12, "#8a6440")):
        wave = np.cos(a * n / 2)
        top.append(np.stack([np.cos(a) * r * (1 + 0.13 * wave), np.sin(a) * r * (1 + 0.13 * wave), z + 0.05 * wave * (r > 0.3) + 0.05 * around(a, 3, 5)], -1))
        paint.append(blend(lin(c), lin("#b8925f"), 0.45 * (0.5 - 0.5 * wave)))
    ruffle = lattice(np.stack(top), "cloth", True, 180, np.stack(paint)).outward((0, 0, 2.0))
    parts += [ruffle, fan(top[-1], "cloth", (0, 0, 2.02)).facing((0, 0, 1)).paint("#6a4a30")]
    t = np.linspace(0, TAU * 2, 21)
    tie = np.stack([np.cos(t) * 0.29, np.sin(t) * 0.29, 1.85 + t / TAU * 0.07], -1)
    parts.append(rope(tie, 0.055, 4, "#e8604e", 0.5, (True, True)))
    for s in (-1, 1):
        loose = curve([(0.05 * s, -0.31, 1.90), (0.16 * s, -0.52, 1.84), (0.20 * s, -0.66, 1.58), (0.27 * s, -0.78, 1.40)], 5)
        parts.append(rope(loose, 0.042, 4, "#e8604e", 0.5, (False, True)))
    # The sign of the mill: an ear of wheat, pressed onto the cloth.
    grain = [(0.0, -0.13), (0.075, 0.0), (0.0, 0.15), (-0.075, 0.0)]
    signs = [drawn([(-0.018, -0.42), (0.018, -0.42), (0.018, 0.05), (-0.018, 0.05)], (0, 0.62), -3.0, 1.0, "cloth", "#a8452a")]
    for k in range(4):
        for m in (-1, 1):
            q, lean = -0.02 + 0.15 * k, 0.55 * m
            turned = [(x * math.cos(lean) + z * math.sin(lean), z * math.cos(lean) - x * math.sin(lean)) for x, z in grain]
            signs.append(drawn(turned, (0.10 * m, 0.62 + q), -3.0, 1.0, "cloth", "#c8552e"))
    signs.append(drawn(grain, (0, 0.62 + 0.62), -3.0, 1.1, "cloth", "#c8552e"))
    for m in (-1, 1):  # two bent leaves
        signs.append(drawn([(0.02 * m, -0.36), (0.20 * m, -0.20), (0.30 * m, -0.30), (0.16 * m, -0.28)], (0, 0.62), -3.0, 1.0, "cloth", "#a8452a"))
    parts += [pressed(sign, parts[0], (0, 1, 0), 0.035) for sign in signs]
    patch = np.array([(x, -3.0, z) for x, z in ((0.36, 0.98), (0.62, 0.94), (0.66, 1.18), (0.40, 1.24))])
    u = np.linspace(0, 1, 4)[None, :, None]
    v = np.linspace(0, 1, 4)[:, None, None]
    patch = lattice((patch[0] * (1 - u) + patch[1] * u) * (1 - v) + (patch[3] * (1 - u) + patch[2] * u) * v, "cloth").facing((0, -1, 0)).paint("#f08a6a")
    parts.append(pressed(patch, parts[0], (0, 1, 0), 0.04))
    return occlude(merge(parts), 0.6, 0.5, 26, ground=0.0).object("sack")


def pressed(part, onto, along, lift):
    """Moves every point of a flat part along a direction until it lies on another one."""
    tree = BVHTree.FromPolygons(onto.v.tolist(), onto.f.tolist())
    d = Vector(along)
    out = part.copy()
    spots = [tree.ray_cast(Vector(q), d)[0] for q in out.v]
    level = np.mean([q.dot(d) for q in spots if q is not None])
    for i, q in enumerate(out.v):  # points beside it end at the same depth as the rest
        spot = spots[i] if spots[i] is not None else Vector(q) + d * (level - Vector(q).dot(d))
        out.v[i] = np.array(spot - d * lift)
    return out.smooth()


@asset(1100)
def cannonball():
    """An old iron ball with two riveted brass bands and a burning fuse."""
    n, m = 20, 11
    t = np.linspace(-np.pi / 2, np.pi / 2, m)[:, None]
    a = np.arange(n)[None] / n * TAU
    p = np.stack(np.broadcast_arrays(np.cos(t) * np.cos(a), np.cos(t) * np.sin(a), np.sin(t)), -1) * 0.975
    hot = np.array((0.30, -0.42, 0.86))

    def color(q, k):
        c = wear("#c0bada", "#efecfa", "#7a7498", 4)(q, k)
        near = np.linalg.norm(q - unit(hot) * 0.97, axis=1)
        c = blend(c, lin("#ff8a4a"), 0.85 * step(0.62, 0.20, near))
        return blend(c, lin("#ffd98a"), 0.8 * step(0.30, 0.16, near))

    parts = [lattice(p, "metal", True, 180).outward((0, 0, 0)).paint(color)]
    for turn in ((0.0, 0.30, 0.0), (np.pi / 2 - 0.25, 0.0, 0.95)):
        band = turned_shape([(0.965, -0.10), (1.02, -0.085), (1.02, 0.045), (1.02, 0.085), (0.965, 0.10)], 24, "gold", (BRONZE, GILT, BRASS, BRASS, BRONZE), 40).outward((0, 0, 0))
        mid = band.p.mean(1)[:, 2]
        parts.append(moonlit(band, (mid > 0.045) & (mid < 0.085), "glow", (0.20, 0.23, 0.36)).moved(rotation=turn))
        for k in range(10):
            b = (k + 0.5) / 10 * TAU
            d = np.array((math.cos(b), math.sin(b), 0))
            parts.append(stud(d * 1.018, d, 0.055, "glow", (0.95, 0.36, 0.10), 5).moved(rotation=turn))
    d = unit(hot)
    collar = turned_shape([(0.27, -0.10), (0.27, 0.03), (0.20, 0.08), (0.12, 0.08), (0.10, 0.0)], 10, "gold", (BRONZE, BRASS, GILT, GILT, NIGHT), 40)
    m4 = Matrix.Translation(Vector(d * 0.95)) @ Vector((0, 0, 1)).rotation_difference(Vector(d)).to_matrix().to_4x4()
    parts.append(collar.moved(matrix=m4))
    fuse = curve([d * 0.95, d * 1.20, d * 1.34 + (0.05, -0.03, 0.05), d * 1.42 + (0.16, -0.06, 0.03)], 6)
    parts.append(rope(fuse, 0.05, 4, "#ffffff", 0.5, mat="glow").shade(lambda q, k: ramp(np.linalg.norm(q - fuse[-1], axis=1), (0.05, "#ff9a3c"), (0.22, "#8a5a34"), (0.5, "#6e5236"))))
    parts.append(orb(fuse[-1], 0.095, "glow", "#ffb84a", 6, 5))
    parts.append(sparkle(fuse[-1], 0.25))
    return occlude(as_material(merge(parts), "gold", "metal"), 0.45, 0.25, 20).object("cannonball")


def pumpkin(r, at, seed=1, tone="#ff9a30", ribs=7, rows=7, turn=(0, 0, 0)):
    """A ribbed pumpkin with a crooked stalk."""
    n = ribs * 2
    t = np.linspace(-1, 1, rows) * np.pi * 0.485
    a = np.arange(n) / n * TAU
    rib = np.where(np.arange(n) % 2, 1.0, 0.86)
    wide = np.cos(t)[:, None] ** 0.85 * (1 - (1 - rib[None]) * np.cos(t)[:, None] ** 0.5)
    z = np.sin(t) * 0.80 - 0.20 * np.exp(-((np.cos(t) / 0.35) ** 2)) * np.sign(t)
    p = np.stack(np.broadcast_arrays(wide * np.cos(a)[None] * r, wide * np.sin(a)[None] * r, z[:, None] * r), -1)
    c = np.where((np.arange(n) % 2)[None, :, None], lin(tone), lin(tone) * np.array((0.72, 0.45, 0.35))) * (0.80 + 0.35 * step(-1, 1, t))[:, None, None]
    parts = [lattice(p, "skin", True, 180, np.clip(c, 0, 1)).outward((0, 0, 0))]
    q = seed * 2.1
    stalk = np.array([(0, 0, 0.50), (0, 0, 0.72), (0.12 * math.cos(q), 0.12 * math.sin(q), 0.90), (0.30 * math.cos(q), 0.30 * math.sin(q), 0.98)]) * r
    parts.append(sweep(stalk, np.array((0.16, 0.10, 0.08, 0.09)) * r, 4, "skin", caps=(False, True)).paint(lambda v, m: ramp(v[:, 2] / r, (0.5, "#6f8a3c"), (1.0, "#c9c06a"))))
    return merge(parts).moved(at, turn)


def cabbage(r, at, seed=1):
    """A cabbage: a pale head in curled leaves."""
    rng = np.random.default_rng(seed)
    parts = [orb((0, 0, 0.02 * r), 0.90 * r, "skin", "#efffb8", 7, 5)]
    v = np.array((-1.1, -0.35, 0.30, 0.62))
    for k in range(5):
        u = np.linspace(-1, 1, 3)[None] * np.array((0.25, 0.74, 0.70, 0.30))[:, None]
        swell = np.array((0.98, 1.05, 1.10, 1.24))[:, None] + 0.04 * np.abs(u)
        e = v[:, None] - 0.16 * np.abs(np.linspace(-1, 1, 3))[None] * np.array((0, 0, 1, 1.6))[:, None]
        leaf = np.stack([np.sin(u) * np.cos(e) * swell, -np.cos(u) * np.cos(e) * swell, np.sin(e) * swell], -1) * r
        c = np.stack([np.tile(lin(q), (3, 1)) for q in ("#4f9a44", "#7cc45a", "#a8e070", "#f2ffc4")])
        c[:, 1] = np.clip(c[:, 1] * 1.3, 0, 1)
        leaf_ = lattice(leaf, "skin", False, 180, c).outward((0, 0, 0))
        inside = lattice(leaf[2:] * 0.98, "skin", False, 180, c[2:]).outward((0, 0, 0)).flipped()
        parts.append(merge(leaf_, inside).moved(rotation=(rng.uniform(-0.1, 0.1), 0, k / 5 * TAU + rng.uniform(-0.2, 0.2))))
    return merge(parts).moved(at)


def spoked(radius, spokes, wide=0.11, fine=True):
    """A cart wheel that turns around Y: wooden rim with an iron tyre."""
    n, w = 12, wide / 2
    a = np.arange(n) / n * TAU
    turned_ = lambda rows, mat, colors: lattice(np.stack([np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], -1) for r, y in rows]), mat, True, 40, np.stack([np.tile(lin(c), (n, 1)) for c in colors]))  # noqa: E731
    pick = range(4) if fine else (0, 3)
    tyre = turned_([((radius - 0.03, -w - 0.006), (radius, -w + 0.01), (radius, w - 0.01), (radius - (0.03 if fine else 0), w + 0.006))[i] for i in pick], "metal", [(SHINE, STEEL, STEEL, SHADE)[i] for i in pick])
    rim = turned_([(radius - 0.03, -w), (radius - 0.13, -w * 0.9), (radius - 0.13, w * 0.9), (radius - 0.03, w)], "wood", ("#ffd9a0", "#e2ad70", "#a87448", "#c08a58"))
    away = lambda part: (flat(part) * part.p.mean(1) * (1, 0, 1)).sum()  # noqa: E731
    parts = [tyre if away(tyre) > 0 else tyre.flipped(), rim if away(rim) < 0 else rim.flipped()]
    for k in range(spokes):
        d = np.array((math.cos(k / spokes * TAU), 0, math.sin(k / spokes * TAU)))
        parts.append(sweep([d * 0.05, d * (radius - 0.11)], [0.036, 0.026], 4 if fine else 3, "wood", caps=(False, False), turn=np.pi / 4).paint("#f3c286"))
    parts.append(dial([(0.11, w), (0.115, -w), (0.08, -w - 0.05), (0.0, -w - 0.06)][0 if fine else 1 :], 8, "wood", ("#a87448", "#e9b476", "#ffe0ae", "#ffe8bf")[0 if fine else 1 :], 40))
    parts.append(dial([(0.11, w), (0.0, w + 0.02)], 8, "wood", ("#a87448", "#a87448"), 40).facing((0, 1, 0)))
    return merge(parts)


@asset(1500)
def cart():
    """A hand cart from the market that got away with its pumpkins; drives along +X.

    The wheels are children: `cart_wheel_r` on the side of the player, `cart_wheel_l` behind.
    """
    rng = np.random.default_rng(4)
    tone = lambda: np.clip(lin(OAK[int(rng.integers(5))]) * rng.uniform(0.85, 1.1), 0, 1)  # noqa: E731
    parts = [beam((1.34, 0.70, 0.06), "wood", "#c98f5c", 0.0, (0.02, 0, -0.24))]
    for s in (-1, 1):
        for k in range(2):
            parts.append(beam((1.38 + 0.06 * k, 0.05, 0.155), "wood", tone(), 0.014 if s < 0 else 0.0, (0.02, s * (0.37 + 0.035 * k), -0.14 + 0.165 * k), (-s * 0.2, rng.uniform(-0.012, 0.012), 0)))
        parts.append(beam((0.05, 0.76, 0.32), "wood", tone(), 0.014, (0.02 + s * 0.68, 0, -0.06), (0, s * 0.2, 0)))
        for x in (-0.44, 0.50):
            parts.append(batten((x, -0.25), (x, 0.11), 0.07, 0.03, "wood", "#b8804e", 0.0, True).moved((0, -0.41, 0), (0.2, 0, 0)).moved(rotation=(0, 0, 0 if s < 0 else np.pi)))
        shaft = curve([(0.45, s * 0.30, -0.29), (-0.40, s * 0.30, -0.27), (-0.75, s * 0.28, -0.16), (-1.02, s * 0.26, 0.02)], 5)
        parts.append(sweep(shaft, [0.04, 0.042, 0.038, 0.034, 0.04], 5, "wood", caps=(True, False)).paint("#ffdca6"))
        parts.append(beam((0.06, 0.06, 0.24), "wood", "#b8804e", 0.0, (0.04, s * 0.36, -0.36)))
    parts.append(sweep([(-0.93, -0.27, -0.04), (-0.93, 0.27, -0.04)], 0.03, 4, "wood", caps=(False, False)).paint("#e9b476"))
    parts.append(sweep([(-0.52, 0, -0.26), (-0.60, 0, -0.76)], [0.04, 0.032], 4, "wood", caps=(False, True)).paint("#e9b476"))
    parts.append(sweep([(0.04, -0.50, -0.44), (0.04, 0.50, -0.44)], 0.035, 4, "metal", caps=(False, False)).paint(SHADE))
    jack = pumpkin(0.43, (0.27, -0.06, 0.28), 1, "#ff9a26", 7, 7)
    parts += [jack, pumpkin(0.33, (-0.33, 0.02, 0.20), 2, "#ffb84e", 6, 6), pumpkin(0.25, (-0.10, 0.10, 0.55), 4, "#ff8a3a", 6, 5, (0.2, 0.3, 0))]
    parts += [cabbage(0.20, (-0.07, -0.25, 0.12), 3), orb((0.62, -0.12, 0.10), 0.17, "skin", "#b8e878", 7, 5)]
    # Somebody has already carved the biggest one for a lantern, with a face on both sides.
    glow = []
    for x, h, m in ((-0.155, 0.36, 1), (0.155, 0.36, -1)):
        glow.append(drawn([(-0.075, -0.045), (0.075, -0.045), (0.05 * m, 0.095)], (x, h), -2.0, 1.0, "window", "#ffd45e"))
    glow.append(drawn([(-0.03, -0.02), (0.03, -0.02), (0.0, 0.045)], (0.0, 0.27), -2.0, 1.0, "window", "#ffb03c"))
    grin = [(-0.24, 0.20), (-0.17, 0.13), (-0.10, 0.155), (-0.04, 0.10), (0.04, 0.10), (0.10, 0.155), (0.17, 0.13), (0.24, 0.20)]
    low = [(-0.20, 0.11), (-0.12, 0.045), (-0.06, 0.065), (0.0, 0.02), (0.06, 0.065), (0.12, 0.045), (0.20, 0.11)]
    for k in range(7):
        a, b, c, d = grin[k], grin[k + 1], low[min(k, 6)], low[max(k - 1, 0)]
        ring = [a, d, c, b] if d != c else [a, c, b]
        glow.append(Part([(x, -2.0, z) for x, z in ring], [(0, 1, 2), (0, 2, 3)][: len(ring) - 2], "window").facing((0, -1, 0)).paint("#ffc24a"))
    face = merge(glow)
    parts.append(pressed(face.moved((0.27, 0, 0.02)), jack, (0, 1, 0), 0.012))
    parts.append(pressed(face.moved((0.30, 0, 0.02), (0, 0, np.pi)), jack, (0, -1, 0), 0.012))
    obj = occlude(merge(parts), 0.65, 0.35, 24).moved((0.08, 0, 0.05)).object("cart")
    for name, y in (("cart_wheel_r", -0.52), ("cart_wheel_l", 0.52)):
        wheel = spoked(0.46, 8, fine=y < 0)
        child = occlude(wheel if y < 0 else wheel.moved(rotation=(0, 0, np.pi)), 0.5, 0.2, 20).object(name)
        child.location = (0.12, y, -0.39)
        child.parent = obj
    return obj


@asset(1500)
def carp():
    """A fat mirror carp who is as surprised as everybody else. Looks along +X; child: `carp_tail`."""
    shape = _fish_shape(
        [-1.36, -1.20, -0.92, -0.50, -0.05, 0.40, 0.80, 1.04], [0.20, 0.31, 0.42, 0.49, 0.46, 0.33, 0.19, 0.14],
        [0.18, 0.34, 0.54, 0.70, 0.67, 0.49, 0.29, 0.21], [0.18, 0.33, 0.48, 0.61, 0.58, 0.42, 0.25, 0.19],
        [-0.06, -0.05, -0.02, 0.0, 0.0, 0.0, 0.01, 0.01], -1.5, 1.2,
    )  # fmt: skip
    clay = Clay((-0.75, -1.72, -0.85), (0.75, 1.25, 0.9), 0.024)
    clay.add(shape, 0.03)
    look, r = np.array((0.335, -0.93, 0.21)), 0.205
    for s in (-1, 1):
        clay.add(ball((s * 0.34, -0.80, -0.10), (0.17, 0.27, 0.30)), 0.08)  # gill covers
        clay.add(ball((s * (look[0] - 0.105), look[1] + 0.055, look[2] + 0.005), r + 0.045), 0.05)
    a = np.linspace(0, TAU, 17)
    lips = path(np.stack([0.155 * np.cos(a), np.full(17, -1.43) - 0.03 * np.sin(a), -0.06 + 0.17 * np.sin(a)], -1), [0.075] * 17)
    clay.add(lips, 0.045)
    clay.cut(cone((0, -1.75, -0.06), (0, -1.20, -0.05), 0.125, 0.08), 0.03)
    for s in (-1, 1):
        clay.cut(ball((s * look[0], look[1], look[2]), r - 0.012), 0.02)
    body = clay.body(2)
    ridge = body.ridges(16)

    def color(p, n):
        h = n[:, 2] * 0.5 + p[:, 2] * 1.0 + 0.10 * fnoise(p, 2.4, 3, 4)
        c = ramp(h, (-0.9, "#fff2cf"), (-0.45, "#ffe09a"), (-0.05, "#ffb648"), (0.35, "#f0923a"), (0.75, "#a8803c"), (1.1, "#7a7a44"))
        c = blend(c, lin("#ff7f4e"), 0.55 * step(0.30, 0.05, np.sqrt((np.abs(p[:, 0]) - 0.44) ** 2 + (p[:, 1] + 0.80) ** 2 + (p[:, 2] + 0.16) ** 2)))
        c = blend(c, lin("#ff9a8a"), step(0.05, -0.02, lips.at(p)))
        c = blend(c, lin("#5a1430"), step(-1.36, -1.30, p[:, 1]) * step(0.15, 0.12, np.hypot(p[:, 0], p[:, 2] + 0.06)))
        c = blend(c, np.clip(c * 1.35, 0, 1), step(0.15, 0.9, ridge))
        return blend(c, c * np.array((0.55, 0.40, 0.45)), 0.75 * step(0.15, 0.9, -ridge))

    p = body.paint(color).v
    near = np.sqrt((np.abs(p[:, 0]) - look[0]) ** 2 + (p[:, 1] - look[1]) ** 2 + (p[:, 2] - look[2]) ** 2)
    skin = body.reduce(506, "skin", focus=np.maximum(0.5 * step(-1.05, -1.25, p[:, 1]), 0.6 * step(0.36, 0.26, near)), focus_strength=0.25, symmetric=True)
    parts = [skin]
    big = []
    for k, y in enumerate(np.linspace(-0.42, 0.86, 7)):
        big += [(1, y, 0.06 - 0.02 * k % 2, 0.125 - 0.007 * k), (1, y + 0.08, 0.50 - 0.05 * k, 0.095 - 0.006 * k)]
    big += [(1, -0.28, -0.26, 0.09), (1, 0.02, -0.33, 0.085), (1, 0.34, -0.22, 0.075)]
    parts.append(decals(skin, [(s * 0.6 * x, y, z, q, 1.12, 1.57) for x, y, z, q in big for s in (-1, 1)], "#fff6cc", 6, 0.014, "skin", rim=0.62, bulge=2.2))
    for s in (-1, 1):
        parts.append(eye(r, "#ffc23c", 24, 47, 11, 7, (math.radians(4), 0, s * math.radians(62)), (s * look[0], look[1], look[2]), whole=True))
        hair = curve([(s * 0.18, -1.36, -0.10), (s * 0.30, -1.44, -0.16), (s * 0.37, -1.40, -0.34), (s * 0.34, -1.30, -0.46)], 5)  # barbel
        parts.append(sweep(hair, [0.045, 0.040, 0.032, 0.024, 0.0], 4, "skin", caps=(False, False)).paint("#ffb27a"))
    red, pale = "#e8502e", "#ffc27a"
    t = np.linspace(0, 1, 9)
    root = np.stack([0 * t, -0.42 + 1.12 * t, np.interp(-0.42 + 1.12 * t, (-0.5, -0.05, 0.4, 0.8), (0.66, 0.63, 0.45, 0.26))], -1)
    parts.append(fin(root, root + np.stack([0 * t, 0.16 + 0.10 * t, 0.36 * np.interp(t, (0, 0.12, 0.4, 1), (0.45, 1, 0.62, 0.42))], -1), 3, "skin", red, pale, 0.09, 0.22, 2))
    t = np.linspace(0, 1, 5)
    root = np.stack([0 * t, 0.46 + 0.28 * t, -0.36 + 0.10 * t], -1)
    parts.append(fin(root, root + np.stack([0 * t, 0.16 + 0 * t, -0.30 * np.interp(t, (0, 0.3, 1), (0.6, 1, 0.5))], -1), 3, "skin", red, pale, 0.08, 0.2, 3))
    for s in (-1, 1):
        for y, z, x, long in ((-0.52, -0.34, 0.36, 0.44), (0.0, -0.50, 0.22, 0.34)):
            root = np.stack([np.full(5, s * x), y + 0.16 * t, z - 0.02 * t], -1)
            edge = root + np.stack([s * long * (0.62 - 0.25 * t), long * (0.35 + 0.35 * t), -long * np.interp(t, (0, 0.4, 1), (0.55, 0.62, 0.25))], -1)
            parts.append(fin(root, edge, 3, "skin", red, pale, 0.08, 0.2, 4 + s))
    turn = dict(location=(0, 0, -0.10), rotation=(0, 0, np.pi / 2))
    obj = occlude(merge(parts).moved(**turn), 0.5, 0.4, 24).object("carp")
    pivot = np.array((0.0, 0.93, 0.01))
    u = np.linspace(-1, 1, 11)
    root = np.stack([0 * u, 0.93 + 0.05 * np.cos(u * 1.5), 0.01 + 0.17 * u], -1)
    edge = np.stack([0 * u, 1.30 + 0.34 * np.abs(u) ** 1.2 - 0.10 * (np.abs(u) > 0.95), 0.01 + 0.74 * np.sign(u) * np.abs(u) ** 0.8], -1)
    tail = [fin(root, edge, 4, "skin", red, pale, 0.15, 0.16, 6), orb(pivot, 0.165, "skin", "#f09a40", 8, 5, 1.15)]
    child = occlude(merge(tail).moved(**turn), 0.4, 0.3, 20).object("carp_tail", (-0.93, 0.0, -0.09))
    child.parent = obj
    return obj


@asset(1500)
def balloon():
    """A balloon mine of the mosquito army: glowing red skin, blunt brass spikes and a very bad temper."""
    n, m = 20, 11
    t = np.linspace(-np.pi / 2, np.pi / 2, m)[:, None]
    a = (np.arange(n)[None] + 0.5) / n * TAU
    r = 0.90 * (1 - 0.022 * (np.arange(n) % 2 == 0)[None] * np.cos(t))
    p = np.stack(np.broadcast_arrays(np.cos(t) * np.cos(a) * r, np.cos(t) * np.sin(a) * r, np.sin(t) * r * 0.99), -1)
    c = np.where((np.arange(n) % 2 == 0)[None, :, None], lin("#c81f45"), lin("#ff5560")) * np.ones((m, 1, 1))
    c = blend(c, lin("#ffb066"), 0.55 * step(0.2, -1.3, t)[:, :1] * np.ones((1, n)))
    c = blend(c, lin("#8a1848"), 0.55 * step(0.5, 1.5, t)[:, :1] * np.ones((1, n)))
    skin = lattice(p, "cap", True, 180, np.clip(c, 0, 1)).outward((0, 0, 0))
    parts = [skin]
    count = 22
    for k in range(count):  # spikes everywhere but in the face and at the knot
        z = 1 - 2 * (k + 0.5) / count
        q = k * 2.39996
        d = np.array((math.sqrt(1 - z * z) * math.cos(q), math.sqrt(1 - z * z) * math.sin(q), z))
        if d[1] < -0.60 or z < -0.93:
            continue
        cuff = stud(d * 0.862, d, 0.135, "gold", BRONZE, 6, 0.42)
        parts += [cuff, stud(d * 0.895, d, 0.088, "gold", GILT, 6, 1.75)]
    dark = "#5a1238"
    for s in (-1, 1):
        at = np.array((s * 0.30, -0.735, 0.17))
        parts.append(eye(0.215, "#ffd23a", 21, 43, 11, 7, (0.05, 0, s * 0.18), at))
        parts.append(lid(0.215, 0.18, -s * 0.36, "#a81c48", "cap", 9, 4, (0.05, 0, s * 0.18), at))
        brow = curve([(s * 0.06, -0.985, 0.235), (s * 0.24, -1.015, 0.36), (s * 0.44, -0.93, 0.50), (s * 0.58, -0.79, 0.53)], 5)
        parts.append(sweep(brow, [0.045, 0.075, 0.07, 0.05, 0.015], 5, "cap").paint(dark))
        whisker = curve([(s * 0.02, -0.93, -0.15), (s * 0.17, -0.99, -0.21), (s * 0.36, -0.93, -0.20), (s * 0.50, -0.86, -0.09), (s * 0.48, -0.86, 0.01)], 6)
        parts.append(sweep(whisker, [0.045, 0.08, 0.07, 0.045, 0.03, 0.008], 5, "cap").paint(dark))
    nose = turned_shape([(0.085, 0.0), (0.075, 0.06), (0.035, 0.12), (0.0, 0.34)], 7, "gold", (BRONZE, BRASS, GILT, GILT), 60)
    parts.append(nose.moved((0, -0.88, -0.04), (np.pi / 2 + 0.15, 0, 0)))
    frown = [(-0.20, -0.46), (-0.12, -0.385), (0.0, -0.36), (0.12, -0.385), (0.20, -0.46), (0.11, -0.435), (0.0, -0.42), (-0.11, -0.435)]
    parts.append(pressed(drawn(frown, (0, 0), -2.0, 1.0, "cap", "#4a0f30", (0, -0.39)), skin, (0, 1, 0), 0.015))
    knot = turned_shape([(0.15, -1.08), (0.06, -0.97), (0.10, -0.90), (0.20, -0.86)], 8, "cap", ("#ffb066", "#a81c48", "#e23350", "#e23350"), 60)
    string = curve([(0, 0, -0.98), (0.05, -0.02, -1.15), (-0.06, 0.0, -1.35), (0.04, -0.03, -1.55), (0.02, -0.04, -1.66)], 8)
    parts += [knot, rope(string, 0.032, 4, "#ffe6bd", 0.5, mat="cap"), orb(string[-1], 0.075, "glow", "#ffb84a", 6, 4), sparkle(string[-1], 0.22)]
    return occlude(merge(parts), 0.5, 0.25, 22).shade(0.86, "cap").object("balloon")


@asset(900)
def rocket():
    """A firework rocket on its stick, flies along +X. The player mostly sees its nose, so that has a swirl."""
    red, cream = "#ff3f48", "#fff3d6"
    n = 12
    x = np.linspace(-0.62, 0.80, 8)
    a = np.arange(n) / n * TAU
    rows = np.stack([np.stack([np.full(n, v), np.cos(a + v * 2.3) * 0.335, np.sin(a + v * 2.3) * 0.335], -1) for v in x])
    parts = [cells(rows, "cap", [lin(red) if j % 4 < 2 else lin(cream) for j in range(n)], angle=60).outward((0.1, 0, 0))]
    brim = turned_shape([(0.0, 0.72), (0.34, 0.72), (0.50, 0.70), (0.485, 0.78)], n, "cap", ("#c8821e", "#c8821e", "#fff0b0", "#fff0b0"), 50)
    parts.append(brim.outward((0, 0, 1.0)).moved(rotation=(0, np.pi / 2, 0)))
    nose = np.array([(0.78, 0.485), (0.95, 0.40), (1.12, 0.30), (1.28, 0.20), (1.41, 0.11), (1.50, 0.0)])
    rows = np.stack([np.stack([np.full(n, v), np.cos(a + v * 2.6) * r, np.sin(a + v * 2.6) * r], -1) for v, r in nose])
    parts.append(cells(rows, "cap", [lin("#ffcf34") if j % 4 < 2 else lin("#ff3a44") for j in range(n)], angle=60).outward((1.0, 0, 0)))
    for v, c in ((-0.60, "#ffd23a"), (0.62, "#ffd23a")):
        parts.append(turned_shape([(0.335, v - 0.06), (0.365, v - 0.05), (0.365, v + 0.05), (0.335, v + 0.06)], 12, "cap", ("#a86a1e", c, "#ffb52e", "#a86a1e"), 40).outward((0, 0, v)).moved(rotation=(0, np.pi / 2, 0)))
    parts.append(turned_shape([(0.0, -0.58), (0.19, -0.60), (0.24, -0.68), (0.335, -0.64)], 12, "cap", ("#ffe07a", "#ff9a3a", "#7a2a30", "#7a2a30"), 50).facing((0, 0, -1)).moved(rotation=(0, np.pi / 2, 0)))
    flame = turned_shape([(0.0, -1.34), (0.07, -1.10), (0.15, -0.86), (0.19, -0.72), (0.14, -0.62)], 7, "glow", ("#ff7a2e", "#ff9a3c", "#ffcf5a", "#fff0b0", "#fff6d0"), 180).outward((0, 0, -0.9))
    parts.append(flame.moved(rotation=(0, np.pi / 2, 0)))
    parts.append(beam((1.92, 0.07, 0.07), "wood", "#ffe0ae", 0.018, (-0.54, 0.0, -0.395)))
    for v in (-0.40, 0.36):  # the string that holds it
        t = np.arange(12) / 12 * TAU
        loop = np.stack([np.full(12, v), np.cos(t) * 0.36, np.sin(t) * 0.36 - 0.03 - 0.045 * (np.sin(t) < -0.8)], -1)
        parts.append(looped(loop, 0.024, 3, "wood", "#8a5636", (1, 0, 0)))
    for k in range(3):  # paper stars on the player's side
        ring = [((0.13 if i % 2 == 0 else 0.055) * math.sin(i / 10 * TAU), (0.13 if i % 2 == 0 else 0.055) * math.cos(i / 10 * TAU)) for i in range(10)]
        star = drawn(ring, (-0.30 + 0.34 * k, 0.02 + 0.05 * (k % 2)), -2.0, 1.0, "cap", "#ffc832")
        parts += [pressed(star, parts[0], (0, 1, 0), 0.02), pressed(star.moved(rotation=(0, 0, np.pi)), parts[0], (0, -1, 0), 0.02)]
    return occlude(merge(parts), 0.45, 0.25, 22).shade(0.74, "cap").object("rocket")


@asset(800)
def kite():
    """A paper dragon as children make them, laughing at the player. Child: `kite_tail`, a string of bows."""
    top, right, low, mid = np.array((0.0, 1.0)), np.array((0.86, 0.20)), np.array((0.0, -1.04)), np.array((0.0, 0.20))
    left = right * (-1, 1)
    n = 4
    paper = []
    for a, b, tone, edge in ((top, right, "#ffc83a", "#ff7a2e"), (left, top, "#ff5a40", "#ffb03a"), (low, left, "#ffc83a", "#ff7a2e"), (right, low, "#ff5a40", "#ffb03a")):
        spot = lambda i, j, a=a, b=b: mid + (a - mid) * i / n + (b - mid) * j / n  # noqa: E731
        for i in range(n):
            for j in range(n - i):
                tris = [((i, j), (i + 1, j), (i, j + 1))] + ([((i + 1, j), (i + 1, j + 1), (i, j + 1))] if i + j < n - 1 else [])
                for tri in tris:
                    q = [spot(*c) for c in tri]
                    depth = [-0.20 * (1 - (u + v) / n) + 0.07 * math.sin(np.pi * u / max(u + v, 1)) * ((u + v) / n) for u, v in tri]
                    part = Part([(x, y, z) for (x, z), y in zip(q, depth)], [(0, 1, 2)], "cap").facing((0, -1, 0))
                    paper.append(part.paint(edge if i + j == n - 1 else tone))
    sheet = merge(paper).welded().smooth(60)
    parts = [sheet]
    on = lambda part, lift=0.02: pressed(part, sheet, (0, 1, 0), lift)  # noqa: E731
    disc = lambda at, r, color, k=10, sx=1.0, lift=0.02: on(drawn([(r * sx * math.cos(q), r * math.sin(q)) for q in np.arange(k) / k * TAU], at, -2.0, 1.0, "cap", color), lift)  # noqa: E731
    ink, teal = "#1c1030", "#18b8a0"
    for s in (-1, 1):
        parts += [disc((s * 0.27, 0.27), 0.205, ink), disc((s * 0.27, 0.27), 0.18, "#ffffff", 10, 1.0, 0.03), disc((s * 0.27 - 0.045, 0.235), 0.095, ink, 8, 1.0, 0.045), disc((s * 0.27 - 0.075, 0.275), 0.03, "#ffffff", 5, 1.0, 0.055)]
        parts.append(on(drawn([(s * 0.08, 0.50), (s * 0.30, 0.62), (s * 0.50, 0.50), (s * 0.30, 0.53)], (0, 0), -2.0, 1.0, "cap", teal), 0.03))
        parts.append(disc((s * 0.085, 0.02), 0.042, ink, 6, 0.75, 0.025))
        parts.append(disc((s * 0.50, 0.03), 0.095, "#ff8fa8", 7, 1.1, 0.02))
        horn = Part([(s * 0.16, 0.0, 0.80), (s * 0.40, 0.0, 0.58), (s * 0.47, -0.06, 1.02), (s * 0.29, -0.09, 0.72)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], "cap").facing((0, -1, 0)).paint("#fff0cc")
        parts.append(horn)
        for k, (u, v) in enumerate(((0.56, 0.47), (0.72, 0.33), (0.62, -0.10), (0.44, -0.34), (0.26, -0.60))):  # crest
            d = unit((0.8, 0.86)) if v > 0.2 else unit((0.85, -0.6))
            w = np.array((d[1], -d[0])) * 0.10
            tip = np.array((u, v)) + d * 0.19
            parts.append(Part([(s * (u + w[0]), 0.01, v + w[1]), (s * (u - w[0]), 0.01, v - w[1]), (s * tip[0], -0.05, tip[1])], [(0, 1, 2)], "cap").facing((0, -1, 0)).paint(teal if k % 2 else "#58e0b8"))
        for k in range(5):  # tassels
            x0 = 0.84 + 0.018 * (k - 2)
            strip = np.array([(s * (x0 + 0.03 * math.sin(q * 3 + k) + 0.05 * (k - 2) * q), 0.02 * (k % 2) - 0.02, 0.19 - q * (0.42 + 0.05 * (k % 3))) for q in (0, 0.5, 1.0)])
            w = np.array((0.020, 0, 0))
            parts.append(lattice(np.stack([strip - w, strip + w], 1), "cap").facing((0, -1, 0)).paint(("#ff5a40", "#ffc83a", "#58e0b8")[k % 3]))
    mouth = [(-0.40, -0.12), (-0.20, -0.22), (0.0, -0.25), (0.20, -0.22), (0.40, -0.12), (0.30, -0.33), (0.13, -0.46), (-0.13, -0.46), (-0.30, -0.33)]
    parts.append(on(drawn(mouth, (0, 0), -2.0, 1.0, "cap", "#7a1434", (0, -0.32)), 0.022))
    parts.append(on(drawn([(-0.12, -0.44), (0.0, -0.46), (0.12, -0.44), (0.07, -0.36), (-0.07, -0.36)], (0, 0), -2.0, 1.0, "cap", "#ff7a88"), 0.03))
    line = np.array(mouth[:5])
    for k in range(6):  # teeth
        u = np.interp((k + np.array((0.08, 0.5, 0.92))) / 6 * 4, np.arange(5), line[:, 0]), np.interp((k + np.array((0.08, 0.5, 0.92))) / 6 * 4, np.arange(5), line[:, 1])
        parts.append(on(drawn([(u[0][0], u[1][0]), (u[0][1], u[1][1] - 0.095), (u[0][2], u[1][2])], (0, 0), -2.0, 1.0, "cap", "#ffffff"), 0.032))
    parts.append(sweep([(0, 0.05, 1.02), (0, -0.06, 0.2), (0, 0.05, -1.05)], 0.024, 4, "wood").paint("#e9b476"))
    parts.append(sweep([(-0.88, 0.05, 0.2), (0, -0.04, 0.2), (0.88, 0.05, 0.2)], 0.022, 4, "wood").paint("#e9b476"))
    obj = merge(parts).shade(0.70, "cap").object("kite")
    t = np.linspace(0, 1, 12)
    string = np.stack([0.20 * np.sin(t * 7.5) * t**0.5, 0.05 * np.sin(t * 5), -2.35 * t], -1)
    tail = [sweep(string, 0.016, 3, "cap", caps=(False, False)).paint("#ffe6bd")]
    for k in range(6):
        q = (k + 0.9) / 6.2
        at = np.array([np.interp(q, t, string[:, j]) for j in range(3)])
        size, c = 0.22 - 0.018 * k, ("#ff5a40", "#ffc83a", "#58e0b8", "#ff8fa8", "#ffc83a", "#ff5a40")[k]
        for s in (-1, 1):
            wing = Part([at, at + (s * size, -0.03, size * 0.52), at + (s * size * 0.72, -0.07, 0.0), at + (s * size, -0.03, -size * 0.52)], [(0, 1, 2), (0, 2, 3)], "cap").facing((0, -1, 0)).paint(c)
            wing.c[np.abs(wing.p[..., 0] - at[0]) < 0.01] = lin(c) * 0.55
            tail.append(wing)
        tail.append(orb(at + (0, -0.02, 0), 0.034, "cap", "#ffffff", 5, 3))
    child = merge(tail).shade(0.70).object("kite_tail")
    child.location = (0, 0.03, -1.03)
    child.parent = obj
    return obj


@asset(1500)
def chandelier():
    """An iron crown with eight burning candles over a bowl of glass drops; its chain goes up to z = 14.

    The bat collides with a ball of radius 1.6, so the glass fills its lower half.
    """
    n, wide = 20, 1.45
    parts = [ring_of([(wide + 0.08, -0.09), (wide + 0.11, 0.02), (wide + 0.06, 0.09), (wide - 0.05, 0.0)], n, "metal", (STEEL, "#ffffff", SHINE, SHADE), 35)]
    for k in range(2):
        parts.append(beam((2 * wide, 0.11, 0.07), "metal", STEEL, 0.0, (0, 0, 0), (0, 0, k * np.pi / 2 + np.pi / 8)))
    q = np.arange(12) / 12 * TAU
    parts.append(looped(np.stack([np.cos(q) * 0.84, np.sin(q) * 0.84, np.full(12, -0.80)], -1), 0.055, 3, "metal", GILT, (0, 0, 1)))
    glass = lambda p, m: ramp(p[:, 2], (-1.6, "#8fb8ff"), (-0.9, "#dcecff"), (-0.35, "#fff0cc"), (0.0, "#ffc070")) * 0.62  # noqa: E731
    for k in range(8):
        q = (k + 0.5) / 8 * TAU
        d = np.array((math.cos(q), math.sin(q), 0))
        at = (d * wide)[:2]
        parts.append(turned_shape([(0.05, 0.05), (0.19, 0.15), (0.09, 0.15)], 5, "gold", (BRONZE, GILT, BRONZE), 40, at))
        parts.append(turned_shape([(0.085, 0.14), (0.080, 0.50), (0.055, 0.53), (0.0, 0.50)], 5, "cap", ("#e8c690", "#fff0cc", "#ffd98a", "#ffb85a"), 60, at))
        parts.append(turned_shape([(0.0, 0.50), (0.052, 0.60), (0.040, 0.70), (0.0, 0.86)], 5, "glow", ("#ff8a3a", "#ffe08a", "#ffc85a", "#ff9a3a"), 180, at).outward((*at, 0.65)))
        bowl = [d * r + (0, 0, z) for r, z in ((wide - 0.02, -0.06), (1.35, -0.34), (1.12, -0.62), (0.86, -0.78))]
        parts.append(sweep(bowl, [0.02, 0.085, 0.075, 0.02], 3, "cap", caps=(False, False)).paint(glass))
        bowl = [d * r + (0, 0, z) for r, z in ((0.82, -0.84), (0.50, -1.16), (0.06, -1.30))]
        parts.append(sweep(bowl, [0.02, 0.075, 0.02], 3, "cap", caps=(False, False)).paint(glass))
        q = k / 8 * TAU
        d = np.array((math.cos(q), math.sin(q), 0))
        parts.append(stud(d * (wide + 0.085), d, 0.085, "gold", GILT, 5, 0.7))
        if k % 2:
            parts.append(sweep([d * wide + (0, 0, 0.05), (0, 0, 1.62)], 0.032, 4, "metal", caps=(False, False)).paint(STEEL))
    parts.append(turned_shape([(0.0, -1.62), (0.16, -1.36), (0.0, -1.18)], 6, "cap", ("#8fb8ff", "#eaf4ff", "#fff0cc"), 20).shade(0.75))
    parts.append(orb((0, 0, 1.64), 0.12, "gold", BRASS, 7, 5))
    parts.append(chain(1.70, 14.0, 1.75, 0.76, 0.115, SHINE, 6, 3))
    return occlude(as_material(merge(parts), "gold", "metal"), 0.4, 0.4, 18).object("chandelier")


@asset(1500)
def anchor():
    """An old anchor full of water plants; its chain goes up to z = 20.

    The whole column hits the bat, so the chain is a heavy one and overgrown on both sides.
    """
    iron = wear("#dcd8ee", "#ffffff", "#9a94b4", 5, 2.2)

    def rusty(p, n):
        return blend(iron(p, n), lin("#e89a6a"), 0.8 * step(0.05, 0.5, fnoise(p, 2.6, 3, 9)))

    section = np.array([(-1, -0.55), (-0.55, -1), (0.55, -1), (1, -0.55), (1, 0.55), (0.55, 1), (-0.55, 1), (-1, 0.55)])
    bar = lambda points, r: sweep(points, r, 8, "metal", section=section, up=(0, 1, 0), angle=40)  # noqa: E731
    parts = [bar([(0, 0, 0.94), (0, 0, 0.2), (0, 0, -0.86)], [0.105, 0.12, 0.155]).paint(rusty)]
    t = np.linspace(-1, 1, 11)
    arms = np.stack([0.88 * np.sin(t * 1.25), 0 * t, -0.05 - 0.93 * np.cos(t * 1.10)], -1)
    thick = 0.085 + 0.085 * np.cos(t * 1.35)
    parts.append(bar(arms, thick).paint(rusty))
    # Moonlight on its edges: bare iron is as dark as the water behind it.
    run = np.gradient(arms, axis=0)
    inside = np.stack([-run[:, 2], 0 * t, run[:, 0]], -1) / np.linalg.norm(run, axis=1, keepdims=True)
    moon = [arms[1:-1] + (inside * 0.60 - (0, 1.0, 0))[1:-1] * thick[1:-1, None], [(-0.062, -0.106, 0.92), (-0.068, -0.121, 0.20), (-0.086, -0.150, -0.70)]]
    for s in (-1, 1):
        fluke = [(0.62, -0.62), (0.98, -0.62), (1.06, -0.30), (0.93, 0.02), (0.72, -0.22), (0.56, -0.36)]
        palm = slab(np.array(fluke if s > 0 else [(-x, z) for x, z in fluke[::-1]]), 0.16, "metal", 0.05, 30).moved((0, 0.08, 0)).paint(rusty)
        palm.c[(np.abs(flat(palm)[:, 1]) < 0.9) & (np.abs(flat(palm)[:, 1]) > 0.2)] = lin(SHINE)
        parts.append(palm)
        moon.append([(s * x, -0.055, z) for x, z in ((0.95, -0.60), (1.02, -0.30), (0.90, 0.0))])
    parts += [as_material(glint(line, 0.03, (0.50, 0.60, 0.92)), "cap", "glow") for line in moon]
    parts.append(beam((1.36, 0.17, 0.17), "wood", "#e9b476", 0.045, (0, 0, 0.60), (0, 0.05, 0)))
    for x in (-0.58, 0.58):
        parts.append(ring_of([(0.115, -0.045), (0.135, -0.03), (0.135, 0.03), (0.115, 0.045)], 8, "metal", (SHADE, SHINE, STEEL, SHADE), axis="x", turn=np.pi / 8).moved((x, 0, 0.60 - x * 0.05)))
    a = np.arange(10) / 10 * TAU
    parts.append(looped(np.stack([np.cos(a) * 0.26, 0 * a, 1.06 + np.sin(a) * 0.26], -1), 0.075, 4, "metal", STEEL))
    parts.append(chain(1.14, 20.0, 1.95, 1.10, 0.165, SHINE, 6, 3, np.pi / 2))
    rng = np.random.default_rng(6)
    for k, z in enumerate(np.arange(2.5, 19.6, 1.18)):  # weed that grows out of the links to both sides
        m, long = (-1, 1)[k % 2], rng.uniform(1.25, 1.75)
        q = np.linspace(0, 1, 6)
        line = np.stack([m * (0.20 + (0.62 + 0.10 * math.sin(k * 2.1)) * np.sin(q * 1.9)), -0.20 - 0.10 * np.sin(q * 3), z + 0.34 * np.sin(q * 3) - long * q**1.7], -1)
        run = np.gradient(line, axis=0)
        w = np.stack([-run[:, 2], 0 * q, run[:, 0]], -1) / np.linalg.norm(run, axis=1, keepdims=True) * np.array((0.06, 0.11, 0.13, 0.12, 0.08, 0.01))[:, None]
        c = np.repeat(ramp(q, (0, "#2f8a56"), (0.5, "#5fc258"), (1, "#c4ee7a"))[:, None], 2, 1) * rng.uniform(0.75, 1.0)
        parts.append(lattice(np.stack([line - w, line + w], 1), "cap", False, 180, np.clip(c, 0, 1)).facing((0, -1, 0)))
    for k, (x, z, long) in enumerate(((-0.80, -0.42, 0.75), (-0.52, -0.78, 0.62), (-0.12, -0.92, 0.55), (0.34, -0.86, 0.70), (0.66, -0.58, 0.60), (-0.40, 0.56, 0.62), (0.18, 0.58, 0.50), (0.48, 0.56, 0.72))):
        q = np.linspace(0, 1, 5)
        line = np.stack([x + 0.10 * np.sin(q * 5 + k), np.full(5, -0.10) + 0.05 * np.sin(q * 4 + k * 2), z + 0.10 - long * q], -1)
        w = 0.075 * np.array((0.7, 1.0, 1.0, 0.7, 0.05))[:, None] * np.array((1.0, 0.25 * math.sin(k), 0))
        c = np.repeat(ramp(q, (0, "#2f8a56"), (0.5, "#5fc258"), (1, "#c4ee7a"))[:, None], 2, 1) * rng.uniform(0.7, 1.0)
        parts.append(lattice(np.stack([line - w, line + w], 1), "cap", False, 180, np.clip(c, 0, 1)).facing((0, -1, 0)))
    points = [((0.21 if i % 2 == 0 else 0.085) * math.sin(i / 10 * TAU + 0.3), (0.21 if i % 2 == 0 else 0.085) * math.cos(i / 10 * TAU + 0.3)) for i in range(10)]
    star = np.array([(x - 0.02, -0.15, z + 0.12) for x, z in points])
    parts.append(fan(star, "cap", (-0.02, -0.24, 0.12)).facing((0, -1, 0)).paint("#ff8a4a"))
    for x, z, r in ((0.05, -0.55, 0.055), (-0.04, -0.45, 0.04), (0.08, -0.40, 0.035), (-0.30, -0.80, 0.05), (0.52, -0.66, 0.045), (0.45, -0.60, 0.035)):
        parts.append(stud((x, -0.145, z), (0, -1, 0.1), r, "metal", "#fff6e6", 5, 0.8))
    return occlude(merge(parts), 0.45, 0.4, 18).object("anchor")


# ======================================================================================== jaws
# The working end is the origin and looks up; the column goes down 20 units.

DEEP = -20.0


def _timber(scale=1.0, soft=0.055):
    """Outline (x, y) of a thick beam with cut corners, each corner as two points for a worn edge."""
    corners = np.array([(0.53, -0.90), (0.90, -0.53), (0.90, 0.53), (0.53, 0.90), (-0.53, 0.90), (-0.90, 0.53), (-0.90, -0.53), (-0.53, -0.90)])
    out = []
    for i, c in enumerate(corners):
        for other in (corners[i - 1], corners[(i + 1) % 8]):
            out.append(c + unit(other - c) * soft)
    return np.array(out) * scale


def _bands(rows, mat, colors, angle=30.0):
    """A skin of `_timber` outlines: rows [(scale, z), ...]; the worn corners are lighter."""
    p = np.stack([np.concatenate([_timber(k), np.full((16, 1), z)], 1) for k, z in rows])
    part = lattice(p, mat, True, angle).outward((0, 0, np.mean([z for _, z in rows])))
    z = [row[1] for row in rows]
    g = flat(part)
    tone = ramp(part.p[..., 2].ravel(), *sorted(zip(z, colors), key=lambda q: q[0])).reshape(-1, 3, 3)
    side = np.arctan2(g[:, 1], g[:, 0]) / (np.pi / 4)
    worn = (np.abs(g[:, 2]) < 0.3) & (np.abs(side - np.round(side)) > 0.2)
    part.c = np.clip(tone * np.where(worn, 1.45, 1.0)[:, None, None], 0, 1)
    return part


@asset(1000, zoom=1.3)
def tooth_rock():
    """A tooth of stone: broken blocks on top of each other, with a rough, blunt end."""
    rng = np.random.default_rng(12)
    clay = Clay((-1.35, -1.35, DEEP - 0.5), (1.35, 1.35, 0.2), 0.06)
    for x, y, top, r in ((0.10, -0.12, 0.10, 0.50), (0.46, 0.22, -0.32, 0.42), (-0.44, -0.18, -0.42, 0.44), (-0.22, 0.46, -0.24, 0.40)):
        _boulder(clay, (x, y, top - 0.8 * r - 0.30), (r, r, r + 0.35), rng, 9, 0.04, 0.05)
    z = -1.45
    while z > DEEP - 1:
        high = rng.uniform(0.95, 1.25) * (1 if z > -8 else 1.7)
        q = rng.uniform(0, TAU)
        _boulder(clay, (0.05 * math.cos(q), 0.05 * math.sin(q), z), (1.04, 1.04, high), rng, 11 if z > -8 else 8, 0.05, 0.05)
        z -= high * 1.05
    clay.add(cone((0, 0, DEEP - 1), (0, 0, -1.6), 0.86, 0.80), 0.06)
    body = clay.keep(low=DEEP, k=0.05).body(1)
    body.push(0.03 * fnoise(body.v, 2.2, 3, 5))
    body.v[:, 2] -= body.v[:, 2].max()
    ridge = body.ridges(16)
    old = stone_paint(ridge, 0.0, DEEP, 4, rings=0.6)

    def color(p, n):
        c = np.clip(old(p, n) * 1.2, 0, 1)
        c = blend(c, lin("#bda8de"), 0.5 * step(-4.0, -0.6, p[:, 2]))
        c = blend(c, lin("#fff0de"), step(-9.0, -1.0, p[:, 2]) * step(0.15, 0.75, ridge))
        c = blend(c, lin("#3a2f70"), 0.75 * step(0.15, 0.8, -ridge))
        return blend(c, lin("#fff0de"), 0.75 * step(-0.75, -0.20, p[:, 2]) * step(-0.2, 0.5, n[:, 2]))

    part = body.paint(color).reduce(900, "rock", focus=0.88 * step(-6.5, -2.5, body.v[:, 2]), focus_strength=0.55)
    dripstone_mapped(part, [([(0, 0, DEEP), (0, 0, DEEP / 2), (0, 0, 0.1)], 0.9)])
    return occlude(part, 0.6, 0.7, 24).object("tooth_rock")


@asset(1100, zoom=1.3)
def tooth_wood():
    """A ram: a squared trunk with iron bands and a carved, badly tempered face."""
    parts = [_bands([(1.0, DEEP), (1.0, -10.0), (1.0, -5.6), (1.0, -0.24), (0.80, 0.0)], "wood", ("#c08a5a", "#e2ad74", "#ffd9a4", "#ffe6bd", "#fff3d8"))]
    parts.append(fan(np.concatenate([_timber(0.80), np.zeros((16, 1))], 1), "wood", (0, 0, 0.0)).facing((0, 0, 1)).paint("#ffe9c4"))
    for z0, z1 in ((-0.92, -0.34), (-5.95, -5.55)):
        parts.append(_bands([(0.99, z0 - 0.02), (1.05, z0 + 0.02), (1.05, z1 - 0.02), (0.99, z1 + 0.02)], "metal", (SHADE, STEEL, SHINE, SHADE)))
        for k in range(8):
            q = k * np.pi / 4 - np.pi / 2
            d = np.array((math.cos(q), math.sin(q), 0))
            wide = k % 2 == 0
            for t in (-0.32, 0.32) if wide else (0.0,):
                parts.append(stud(d * (0.945 if wide else 1.062) + np.array((-d[1], d[0], 0)) * t + (0, 0, (z0 + z1) / 2), d, 0.085, "metal", "#ffffff", 6))
    ink, red, cream, y = "#3a2030", "#d8443c", "#fff6e0", -0.90
    for m in (-1, 1):
        at = (m * 0.275, y, -1.62)
        parts.append(dial([(0.25, 0.02), (0.25, -0.06), (0.20, -0.10), (0.175, -0.05), (0.0, -0.07)], 10, "wood", ("#a8683c", "#f3c286", "#ffe8bf", cream, cream), 40).moved(at))
        parts.append(dial([(0.095, -0.055), (0.0, -0.09)], 8, "wood", (ink, ink), 60).moved((at[0] - m * 0.05, y, at[2] + 0.02)))
        parts.append(beam((0.56, 0.17, 0.15), "wood", red, 0.03, (m * 0.29, y - 0.06, -1.33), (0, -m * 0.34, 0)))
    nose = [(-0.12, y, -1.62), (0.12, y, -1.62), (0.17, y, -2.05), (-0.17, y, -2.05), (0.0, y - 0.24, -1.98), (0.0, y - 0.05, -1.55)]
    parts.append(Part(nose, [(0, 3, 4), (0, 4, 5), (1, 4, 2), (1, 5, 4), (3, 2, 4)], "wood").outward((0, y + 0.1, -1.8)).paint("#f3c286"))
    parts.append(drawn([(-0.50, -0.30), (0.50, -0.30), (0.50, 0.20), (0.0, 0.26), (-0.50, 0.20)], (0, -2.55), y - 0.012, 1.0, "wood", ink))
    for k in range(4):
        x = (k - 1.5) * 0.245
        parts.append(box((0.20, 0.10, 0.22), "wood", 0.0, (x, y - 0.03, -2.43), (0, 0.05 * (k % 2) - 0.02, 0)).paint(cream))
        parts.append(box((0.20, 0.10, 0.18), "wood", 0.0, (x * 1.02, y - 0.03, -2.73), (0, 0.04 - 0.07 * (k % 2), 0)).paint("#f4dfb8"))
    for k in range(8):  # a painted zigzag below the face
        wide = k % 2 == 0
        for t in (-0.265, 0.265) if wide else (0.0,):
            for h, c, m in ((-3.35, red, 1), (-3.95, "#3f9f98", -1)):
                sign = drawn([(t - 0.25, h - 0.17 * m), (t + 0.25, h - 0.17 * m), (t, h + 0.20 * m)], (0, 0), -(0.915 if wide else 1.028), 1.0, "wood", c)
                parts.append(sign.moved(rotation=(0, 0, k * np.pi / 4)))
    return occlude(merge(parts), 0.55, 0.4, 24).object("tooth_wood")


@asset(1300, zoom=1.3)
def tooth_iron():
    """An iron piston: a pressure plate with warning stripes on a polished rod, a gauge on its collar."""
    n = 20
    top = [(0.0, -0.035), (0.34, -0.035), (0.38, 0.0), (0.88, 0.0), (0.97, -0.07)]
    parts = [turned_shape(top[::-1], n, "metal", (SHADE, "#ffffff", SHINE, STEEL, STEEL), 30).facing((0, 0, 1))]
    a = np.arange(16) / 16 * TAU
    rim = np.stack([np.stack([np.cos(a + t) * 0.985, np.sin(a + t) * 0.985, np.full(16, h)], -1) for h, t in ((-0.56, 0.0), (-0.07, 0.30))])
    parts.append(cells(rim, "skin", [lin("#ffc41e") if j % 2 else lin("#33243c") for j in range(16)], angle=40).outward((0, 0, -0.3)))
    under = [(0.80, -3.25), (0.80, -0.62), (0.90, -0.62), (0.985, -0.56)]
    parts.append(turned_shape(under, n, "metal", (STEEL, "#ffffff", STEEL, SHADE), 35).outward((0, 0, -2)))
    for z, w in ((-1.30, 0.07), (-2.25, 0.07)):  # brass rings on the rod
        parts.append(turned_shape([(0.803, z - w), (0.84, z - w * 0.6), (0.84, z + w * 0.6), (0.803, z + w)], n, "gold", (BRONZE, GILT, BRASS, BRONZE), 40).outward((0, 0, z)))
    collar = [(0.88, -4.40), (1.02, -4.25), (1.02, -3.45), (0.95, -3.30), (0.80, -3.25)]
    parts.append(turned_shape(collar, n, "gold", (BRONZE, BRASS, GILT, GILT, BRONZE), 35).outward((0, 0, -3.8)))
    case = [(0.94, DEEP), (0.94, -13.1), (1.0, -13.0), (1.0, -12.6), (0.94, -12.5), (0.94, -8.3), (1.0, -8.2), (1.0, -7.8), (0.94, -7.7), (0.93, -4.35)]
    red, dark, worn = "#e0683e", "#8f3a34", "#ffb08a"
    parts.append(turned_shape(case, n, "skin", (dark, red, worn, worn, red, red, worn, worn, red, "#f07a4a"), 35).outward((0, 0, -12)))
    for k in range(8):
        q = (k + 0.5) / 8 * TAU
        d = np.array((math.cos(q), math.sin(q), 0))
        parts.append(stud(d * 0.63, (0, 0, 1), 0.10, "metal", "#ffffff", 6, 0.7))
        parts.append(stud(d * 1.0 + (0, 0, -8.0), d, 0.10, "metal", SHINE, 6, 0.7))
        if k not in (5, 6):
            parts.append(stud(d * 1.01 + (0, 0, -3.85), d, 0.11, "metal", "#ffffff", 6, 0.7))
    at = np.array((0, -1.0, -3.86))
    parts.append(dial([(0.31, 0.05), (0.31, -0.10), (0.25, -0.13), (0.23, -0.09)], 12, "gold", (BRONZE, BRASS, GILT, BRONZE), 40).moved(at))
    parts.append(dial([(0.235, -0.09), (0.0, -0.095)], 12, "window", ("#ffb648", "#fff0b8"), 60).moved(at))
    parts.append(drawn([(-0.03, -0.05), (0.03, -0.05), (0.10, 0.18)], (0, at[2]), at[1] - 0.105, 1.0, "skin", "#5a1c2c"))
    return occlude(as_material(merge(parts), "gold", "metal"), 0.55, 0.4, 24).object("tooth_iron")


# ======================================================================================= rotors
# Arms reach from the origin along +X, 10 long and 1 to each side; the hubs are discs of radius 1.


@asset(1300, zoom=1.2)
def arm_root():
    """A gnarled root with thorns."""
    x = np.linspace(-0.25, 9.9, 15)
    mid = np.stack([x, 0.10 * np.sin(x * 0.9 + 2), 0.17 * np.sin(x * 1.15 + 0.4)], -1)
    thick = np.interp(x, (0, 3, 6, 8.4, 9.9), (0.62, 0.54, 0.48, 0.37, 0.10))
    clay = Clay((-0.7, -1.0, -1.2), (10.2, 1.0, 1.2), 0.055)
    clay.add(path(mid, thick), 0.05)
    for k in range(3):  # strands that wind around each other
        t = np.linspace(-0.25, 9.0 + 0.3 * k, 26)
        core = np.stack([np.interp(t, x, mid[:, j]) for j in range(3)], -1)
        turn = t * 1.05 + k * TAU / 3
        out = np.interp(t, (0, 5, 9), (0.42, 0.34, 0.22))
        strand = core + np.stack([0 * t, np.cos(turn) * out, np.sin(turn) * out], -1)
        clay.add(path(strand, np.interp(t, (0, 5, 9.3), (0.30, 0.24, 0.10))), 0.09)
    for end, r in (((9.75, 0.12, 0.62), 0.16), ((9.55, -0.10, -0.66), 0.17)):  # it splits at the end
        clay.add(path([(7.9, 0, 0), (8.8, end[1], end[2] * 0.55), end], (r * 1.9, r, 0.05)), 0.12)
    for q, y, z, r in ((1.7, -0.25, 0.42, 0.34), (4.4, -0.20, -0.40, 0.32), (6.6, -0.15, 0.36, 0.27)):
        clay.add(ball((q, y, z), (r * 1.4, r, r)), 0.14)
    body = clay.body(2)
    body.push(0.03 * fnoise(body.v * np.array((0.3, 1, 1)), 3.0, 3, 6))
    ridge = body.ridges(20)

    def color(p, n):
        run = fnoise(p * np.array((0.3, 1.6, 1.6)), 1.6, 3, 3)
        c = blend(lin("#a88276"), lin("#dcb49a"), step(-0.2, 0.6, run))
        c = blend(c, lin("#8f86b4"), 0.45 * step(0.05, 0.6, fnoise(p, 0.8, 3, 8)))
        c = blend(c, lin("#ffe6c8"), 0.8 * step(0.05, 0.85, ridge))
        return blend(c, lin("#4a3048"), 0.85 * step(0.05, 0.8, -ridge))

    part = body.paint(color).reduce(800, "bark")
    bark_mapped(part, [(mid, 0.6)], 3.2)
    parts = [part]
    for k, q in enumerate(np.arange(0.85, 9.5, 0.80)):
        m = 1 if k % 2 else -1
        core = np.array([np.interp(q, x, mid[:, j]) for j in range(3)])
        r = float(np.interp(q, x, thick))
        foot = core + (0, -0.12, m * r * 0.85)
        reach = 1.04 - abs(foot[2])
        line = curve([foot, foot + (0.10, -0.05, m * reach * 0.55), foot + (0.36, -0.08, m * reach)], 4)
        spike = sweep(line, [0.21, 0.13, 0.06, 0.0], 5, "bark", caps=(False, False), angle=70)
        parts.append(spike.paint(lambda p, n, foot=foot, reach=reach: ramp(np.abs(p[:, 2] - foot[2]) / reach, (0.0, "#a8485a"), (0.35, "#f08a6a"), (0.8, "#fff4dc"))))
    return occlude(merge(parts), 0.55, 0.5, 22).object("arm_root")


@asset(900, zoom=1.2)
def arm_drill():
    """A bar of red-leaded iron with steel teeth and a drill at its end."""
    section = np.array([(-0.30, -0.46), (-0.18, -0.54), (0.18, -0.54), (0.30, -0.46), (0.30, 0.46), (0.18, 0.54), (-0.18, 0.54), (-0.30, 0.46)])
    x = np.array((-0.2, 1.5, 3.0, 4.5, 6.0, 7.5, 9.05))
    rows = np.stack([np.stack([np.full(8, v), section[:, 0], section[:, 1]], -1) for v in x])
    bar = lattice(rows, "skin", True, 25).outward((4.5, 0, 0)).paint(wear("#f2703e", "#ffa070", "#b8433a", 3, 1.4))
    bar.c[np.abs(flat(bar)).max(1) < 0.97] = lin("#ffd0ae")
    parts = [bar, fan(rows[-1], "skin").facing((1, 0, 0)).paint("#b8433a")]
    for k in range(7):
        q = 1.45 + 1.13 * k
        for m in (-1, 1):
            at = q + 0.28 * m
            base = np.array([(at - 0.50, -0.26, m * 0.50), (at + 0.42, -0.26, m * 0.50), (at + 0.42, 0.26, m * 0.50), (at - 0.50, 0.26, m * 0.50)])
            tooth = Part(np.concatenate([base, [(at + 0.22, 0.0, m * 1.03)]]), [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "metal").outward(base.mean(0)).smooth(5)
            parts.append(tooth.paint(lambda p, n: ramp(np.abs(p[:, 2]), (0.5, "#a8a2c0"), (0.72, "#ece8fb"), (1.0, "#ffffff"))))
        parts.append(stud((q, -0.30, 0.0), (0, -1, 0), 0.15, "metal", "#ffffff", 6, 0.6))
    collar = turned_shape([(0.30, 8.88), (0.78, 8.90), (0.86, 8.96), (0.86, 9.18), (0.78, 9.24), (0.30, 9.26)], 10, "gold", (BRONZE, BRONZE, GILT, BRASS, BRONZE, BRONZE), 35)
    parts.append(collar.outward((0, 0, 9.08)).moved(rotation=(0, np.pi / 2, 0)))
    n = 8  # the bit: a cone with two spiral edges
    z = np.linspace(9.2, 10.0, 6)
    a = np.arange(n) / n * TAU
    sharp = np.arange(n) % 4 == 0
    r = np.interp(z, (9.2, 9.4, 9.8, 10.0), (0.70, 0.80, 0.42, 0.02))[:, None] * np.where(sharp, 1.12, 0.84)[None]
    twist = a[None] + (z[:, None] - 9.2) * 3.2
    bit = np.stack([np.repeat(z[:, None], n, 1), r * np.cos(twist), r * np.sin(twist)], -1)
    parts.append(lattice(bit, "metal", True, 40, np.where(sharp[None, :, None], lin("#ffffff"), lin("#a8a2c0")) * np.ones((6, 1, 1))).outward((9.5, 0, 0)))
    return occlude(merge(parts), 0.5, 0.4, 22).object("arm_drill")


@asset(1300, zoom=1.2)
def arm_paddle():
    """An arm of a water wheel: two spokes with struts and a broad wet paddle at the end."""
    rng = np.random.default_rng(2)
    wood = lambda k=1.0: np.clip(lin(WEATHERED[int(rng.integers(5))]) * rng.uniform(0.86, 1.08) * k, 0, 1)  # noqa: E731
    parts = []
    for m in (-1, 1):
        a, b = np.array((-0.3, 0.02, m * 0.40)), np.array((7.7, 0.02, m * 0.62))
        parts.append(beam((np.linalg.norm(b - a), 0.34, 0.30), "wood", wood(), 0.05, (a + b) / 2, (0, -math.atan2(b[2] - a[2], b[0] - a[0]), 0)))
    for q, tilt in ((1.9, 0.06), (3.6, -0.05), (5.3, 0.05)):
        parts.append(beam((0.30, 0.22, 1.86), "wood", wood(0.95), 0.04, (q, -0.16, 0), (0, tilt, 0)))
        for m in (-1, 1):
            parts.append(stud((q, -0.27, m * 0.5), (0, -1, 0), 0.085, "metal", "#ffffff", 6))
    for q, m in ((2.75, 1), (4.45, -1)):  # braces
        parts.append(beam((2.0, 0.16, 0.20), "wood", wood(0.85), 0.0, (q, 0.05, 0), (0, m * 0.60, 0)))
    for k in range(4):  # the paddle
        z = (k - 1.5) * 0.505
        long = 3.0 + rng.uniform(-0.12, 0.06)
        end = 10.0 - (0.0 if k in (1, 2) else 0.10) - rng.uniform(0, 0.05)
        board = beam((long, 0.17, 0.475), "wood", wood(1.15), 0.035, (end - long / 2, -0.24 - 0.10 * abs(z), z), (rng.uniform(-0.05, 0.05), rng.uniform(-0.012, 0.012), 0))
        board.shade(lambda p, n: blend(np.ones(3), lin("#a8d8c0") * 1.15, 0.7 * step(8.8, 9.95, p[:, 0] + 0.35 * fnoise(p, 1.6, 2, 4))))
        tip = beam((0.62, 0.20, 0.50), "cap", "#ff5a4a" if k % 2 else "#ffeccb", 0.03, (end - 0.33, -0.24 - 0.10 * abs(z), z), edge=1.2)
        parts += [board, tip.shade(0.62)]
    for q in (7.45, 8.75):
        parts.append(beam((0.26, 0.12, 1.94), "metal", STEEL, 0.03, (q, -0.42, 0), edge=1.6))
        for z in (-0.76, -0.25, 0.25, 0.76):
            parts.append(stud((q, -0.48, z), (0, -1, 0), 0.075, "metal", "#ffffff", 5))
    for z, q, r in ((0.98, 8.2, 0.34), (-0.97, 9.35, 0.30), (0.66, 5.2, 0.26)):  # moss
        cushion = orb((0, 0, 0), 1.0, "wood", "#8fd060", 7, 5).moved((q, -0.24, z), (0, 0, 0), (r * 1.5, 0.22, 0.12))
        parts.append(cushion.paint(lambda p, n: blend(lin("#5f9f45"), lin("#bdea74"), step(-0.3, 0.8, n[:, 2]) + 0.4 * fnoise(p, 5, 2, 3))))
    return occlude(merge(parts), 0.55, 0.45, 22).object("arm_paddle")


@asset(1300, zoom=1.2)
def arm_sail():
    """A sail of a windmill: lattice, torn canvas, a red patch."""
    rng = np.random.default_rng(9)
    wood = lambda k=1.0: np.clip(lin(WEATHERED[int(rng.integers(5))]) * rng.uniform(0.86, 1.08) * k, 0, 1)  # noqa: E731
    parts = [beam((10.3, 0.34, 0.30), "wood", wood(), 0.055, (4.85, 0.0, 0.0))]
    for m in (-1, 1):
        parts.append(beam((8.35, 0.10, 0.11), "wood", wood(), 0.0, (5.80, -0.05, m * 0.93), (0, rng.uniform(-0.006, 0.006), 0)))
    for k in range(10):
        parts.append(beam((0.11, 0.10, 1.98), "wood", wood(0.95), 0.0, (1.68 + 0.915 * k, -0.10, 0), (0, rng.uniform(-0.03, 0.03), 0)))
    # Canvas on both sides of the beam: a grid with missing cells and frayed edges.
    holes = {(1, 6), (1, 7), (-1, 2), (-1, 8), (1, 3)}
    for m in (-1, 1):
        x = np.linspace(1.75, 9.85, 19)
        z = np.array((0.14, 0.42, 0.70, 0.92))
        swell = 0.05 + 0.10 * np.abs(np.sin((x[:, None] - 1.68) / 0.915 * np.pi)) * np.sin(z / 0.92 * np.pi)[None]
        q = np.stack([np.repeat(x[:, None], 4, 1), swell, np.repeat(z[None], 19, 0) * m], -1)
        q[:, 1:3, 0] += rng.uniform(-0.05, 0.05, (19, 2))
        q[-1, :, 0] -= rng.uniform(0.0, 0.5, 4)
        q[1:-1, 3, 2] -= m * np.where(rng.random(17) > 0.7, rng.uniform(0.05, 0.36, 17), 0.0)
        for i in range(18):
            gone = (m, i // 2) in holes
            if gone and i % 2:
                continue
            sheet = lattice(q[i : i + 2, : 2 if gone else 4], "petal", False, 180).facing((0, -1, 0))
            tone = lin("#f0604e") if (m, i // 2) == (-1, 5) else lin("#e6d3ae") * (0.86 + 0.10 * math.sin(i * 1.9 + m))
            parts.append(sheet.paint(np.clip(tone, 0, 1)))
            if gone:  # a rag hangs from the edge of the hole
                a, b = q[i, 1], q[i + 1, 1]
                parts.append(Part([a, b, (a + b) / 2 + (0.1, -0.12, m * 0.30)], [(0, 1, 2)], "petal").facing((0, -1, 0)).paint("#cdb488"))
    for q in (0.35, 1.25):
        parts.append(beam((0.22, 0.40, 0.36), "metal", STEEL, 0.03, (q, 0, 0), edge=1.6))
    for q in (3.4, 6.1, 8.8):  # ropes that hold the canvas
        t = np.arange(8) / 8 * TAU
        parts.append(looped(np.stack([q + 0.05 * np.sin(t), np.cos(t) * 0.21, np.sin(t) * 0.20], -1), 0.05, 4, "wood", "#ffc886", (1, 0, 0)))
    return occlude(merge(parts), 0.45, 0.4, 22).object("arm_sail")


def star_of(radius, inner, depth, points, mat, light, dark, at=(0, 0, 0), turn=0.0):
    """A star with ridges, facing -Y."""
    at = np.asarray(at, float)
    a = np.arange(points * 2) / (points * 2) * TAU + turn
    r = np.where(np.arange(points * 2) % 2 == 0, radius, inner)
    part = fan(np.stack([np.sin(a) * r, 0 * a, np.cos(a) * r], -1) + at, mat, at + (0, -depth, 0), angle=1).facing((0, -1, 0))
    lit = flat(part) @ np.array((-0.5, 0.0, 0.8)) > 0
    part.c[:] = np.where(lit[:, None, None], lin(light), lin(dark))
    return part


@asset(1100, zoom=1.2)
def arm_hand():
    """The hand of a great clock: gilded, with blue enamel, a moon with a star and a spade at the end."""
    gild = lambda part: part.paint(lambda p, n: ramp(n[:, 2] * 0.5 - n[:, 1] * 0.35, (-0.5, BRONZE), (0.1, BRASS), (0.45, GILT)))  # noqa: E731
    plate = lambda outline: gild(slab(np.array(outline), 0.32, "gold", 0.10, 25).moved((0, 0.16, 0)))  # noqa: E731
    parts = [plate([(-0.2, -0.40), (1.2, -0.50), (1.75, -0.92), (2.20, -0.62), (4.6, -0.52), (4.6, 0.52), (2.20, 0.62), (1.75, 0.92), (1.2, 0.50), (-0.2, 0.40)])]
    parts.append(ring_of([(1.02, 0.14), (1.05, 0.0), (1.02, -0.14), (0.80, -0.14), (0.74, 0.0), (0.80, 0.14)], 20, "gold", (BRONZE, BRASS, GILT, GILT, BRASS, BRONZE), 40, "y").moved((5.52, 0, 0)))
    t = np.linspace(0.75, TAU - 0.75, 11)  # a crescent moon in the ring, and a star in its arms
    moon = [np.stack([5.50 + at + np.cos(t) * r, np.full(11, y), np.sin(t) * r], -1) for r, at, y in ((0.60, 0.0, -0.06), (0.50, 0.10, -0.20), (0.43, 0.24, -0.06))]
    parts.append(lattice(np.stack(moon), "window", False, 60).facing((0, -1, 0)).paint("#ffe9a4"))
    parts.append(lattice(np.stack([moon[0], moon[2]]), "window").facing((0, 1, 0)).paint("#ffd98a"))
    for k, z in ((0, 1), (-1, -1)):
        parts.append(Part([row[k] for row in moon], [(0, 1, 2)], "window").facing((1, 0, -z)).paint("#ffe9a4"))
    for k in (0, 1):
        star = star_of(0.27, 0.11, 0.12, 5, "window", "#ffd45e", "#e89a34", (0, 0, 0), 0.3 - 0.6 * k)
        parts.append(star.moved((5.80, -0.03, 0.0), (0, 0, k * np.pi)))
    parts.append(plate([(6.40, -0.46), (6.95, -0.52), (7.30, -0.94), (7.90, -1.00), (8.65, -0.88), (9.35, -0.52), (10.0, 0.0), (9.35, 0.52), (8.65, 0.88), (7.90, 1.00), (7.30, 0.94), (6.95, 0.52), (6.40, 0.46)]))
    for outline in (
        [(7.35, 0.0), (7.65, -0.60), (8.20, -0.66), (8.85, -0.42), (9.45, 0.0), (8.85, 0.42), (8.20, 0.66), (7.65, 0.60)],
        [(2.10, 0.0), (2.45, -0.34), (4.30, -0.28), (4.30, 0.28), (2.45, 0.34)],
        [(0.75, 0.0), (1.20, -0.24), (1.72, -0.52), (1.72, 0.52), (1.20, 0.24)],
    ):
        q = np.array(outline)
        ring = np.stack([q[:, 0], np.full(len(q), -0.166), q[:, 1]], -1)
        parts.append(fan(ring, "skin", (q[:, 0].mean(), -0.20, 0.0), angle=60).facing((0, -1, 0)).paint("#3f6ae0"))
    parts.append(star_of(0.34, 0.13, 0.10, 4, "gold", GILT, BRASS, (8.08, -0.19, 0.0), np.pi / 2))
    for q in (1.5, 2.95, 3.65):
        parts.append(stud((q, -0.19, 0.0), (0, -1, 0), 0.10, "gold", "#fff6d4", 7, 0.8))
    for m in (-1, 1):  # scrolls beside the stem
        t = np.linspace(0, 1, 13)
        turn, r = 0.6 + t * 5.4, 0.30 * (1 - 0.72 * t)
        roll = np.stack([3.35 - r * np.cos(turn), 0 * t, m * (0.80 - r * np.sin(turn))], -1)
        stalk = curve([(4.45, 0, m * 0.50), (3.95, 0, m * 0.62), (3.50, 0, m * 0.60)], 5)[:-1]
        roll = np.concatenate([stalk, roll])
        parts.append(gild(sweep(roll, np.linspace(0.095, 0.05, len(roll)), 5, "gold", caps=(False, False))))
        parts.append(stud(roll[-1] + (0, -0.03, 0), (0, -1, 0), 0.11, "gold", "#fff6d4", 7, 0.8))
    return occlude(merge(parts), 0.45, 0.3, 22).object("arm_hand")


@asset(700, zoom=1.2)
def arm_propeller():
    """A twisted blade of glued wood with a brass tip and warning stripes."""
    x = np.array((0.0, 0.6, 1.5, 2.8, 4.3, 5.8, 7.1, 7.75, 8.4, 9.05, 9.6, 9.9, 10.0))
    wide = np.interp(x, (0, 0.6, 1.5, 2.8, 4.3, 5.8, 7.1, 8.4, 9.05, 9.6, 9.9, 10.0), (0.42, 0.46, 0.72, 0.98, 1.10, 1.12, 1.08, 0.98, 0.86, 0.60, 0.32, 0.10))
    thick = np.interp(x, (0, 1.5, 5, 9, 10), (0.36, 0.26, 0.16, 0.10, 0.05))
    twist = np.radians(np.interp(x, (0, 2, 6, 10), (38, 30, 18, 10)))
    section = np.array([(-1.0, 0.0), (-0.60, -0.80), (-0.12, -1.0), (0.42, -0.70), (1.0, 0.0), (0.42, 0.55), (-0.12, 0.75), (-0.60, 0.60)])
    rows = []
    for v, w, t, q in zip(x, wide, thick, twist):
        z, y = section[:, 0] * w, section[:, 1] * t
        rows.append(np.stack([np.full(8, v), y * math.cos(q) + z * math.sin(q), z * math.cos(q) - y * math.sin(q) + 0.06 * math.sin(v * 0.6)], -1))
    rows = np.stack(rows)
    parts = []
    layers = [lin(c) for c in ("#fff0da", "#f2cfa6", "#fffaf0", "#ecc49a", "#ecc49a", "#fffaf0", "#f2cfa6", "#fff0da")]
    for i, j, mat, tone in ((0, 6, "wood", None), (6, 7, "skin", "#ff4a48"), (7, 8, "skin", "#fff3e0"), (8, 9, "skin", "#ff4a48"), (9, 12, "skin", "#ffc93a")):
        part = cells(rows[i : j + 1], mat, layers if tone is None else [lin(tone)] * 8, angle=50).outward((x[i : j + 1].mean(), 0, 0))
        parts.append(part)
    blade = merge(parts).smooth(50)
    parts = [blade]
    parts.append(ring_of([(0.40, -0.16), (0.48, -0.12), (0.48, 0.12), (0.40, 0.16)], 12, "gold", (BRONZE, GILT, BRASS, BRONZE), axis="x").moved((0.70, 0, 0.03)))
    for z in (-0.5, 0.0, 0.5):
        rivet = drawn([(0.055 * math.cos(q), 0.055 * math.sin(q)) for q in np.arange(5) / 5 * TAU], (9.18, z), -2.0, 1.0, "gold", "#fff6d4")
        parts.append(pressed(rivet, blade, (0, 1, 0), 0.02))
    return occlude(merge(parts), 0.4, 0.4, 22).object("arm_propeller")


@asset(1200, zoom=1.2)
def arm_halberd():
    """A halberd of the castle guard: striped shaft with pennons, axe, hook and point."""
    red, cream = lin("#e8404a"), lin("#fff3d8")
    n = 12
    x = np.linspace(-0.3, 7.6, 20)
    a = np.arange(n) / n * TAU
    rows = np.stack([np.stack([np.full(n, v), np.cos(a + v * 1.5) * 0.27, np.sin(a + v * 1.5) * 0.27], -1) for v in x])
    parts = [cells(rows, "skin", [red if j % 6 < 3 else cream for j in range(n)], angle=60).outward((3.5, 0, 0))]
    for v, r, w in ((0.9, 0.40, 0.16), (3.6, 0.36, 0.12), (6.35, 0.42, 0.18)):
        parts.append(ring_of([(0.26, -w), (r, -w * 0.5), (r, w * 0.5), (0.26, w)], 12, "gold", (BRONZE, GILT, BRASS, BRONZE), axis="x").moved((v, 0, 0)))
    for k, (start, end, m) in enumerate(((6.2, 3.75, 1), (6.2, 3.75, -1), (3.5, 1.05, 1), (3.5, 1.05, -1))):  # pennons
        t = np.linspace(0, 1, 7)
        v = start + (end - start) * t
        wave = 0.10 * np.sin(t * 7 + k * 1.3)
        near = np.stack([v, wave * 0.5, np.full(7, m * 0.24)], -1)
        far = np.stack([v, wave * 1.4, m * (0.26 + 0.74 * np.sin(np.minimum(t * 1.6 + 0.10, 1) * np.pi / 2) * (1 - 0.82 * t**2.2))], -1)
        c = np.stack([np.tile(q, (7, 1)) for q in ((red, red, cream) if k % 2 == 0 else (cream * 0.95, cream, red))])
        parts.append(lattice(np.stack([near, (near + far) / 2, far]), "cloth", False, 180, c).facing((0, -1, 0)))

    def bladed(outline, sharp, thick=0.22, bevel=0.20):
        """A blade: a slab with a wide ground edge that is bright near the points `sharp`."""
        part = slab(np.array(outline), thick, "metal", bevel * 0.5, 20).moved((0, thick / 2, 0))
        part.paint(lambda p, n: ramp(n[:, 2] * 0.35 - n[:, 1] * 0.5, (-0.4, "#a8a2c0"), (0.2, "#e6e2f6"), (0.5, "#ffffff")))
        close = np.min([np.hypot(part.p[..., 0] - q[0], part.p[..., 2] - q[1]) for q in sharp], 0)
        part.c = np.where((close < bevel * 1.2)[..., None], 1.0, part.c)
        return part

    socket = turned_shape([(0.27, 6.50), (0.36, 6.62), (0.33, 8.85), (0.24, 9.10)], 8, "gold", (BRONZE, GILT, BRASS, BRONZE), 40)
    parts.append(socket.outward((0, 0, 7.6)).moved(rotation=(0, np.pi / 2, 0)))
    edge = [(8.24 - 1.42 * math.cos(q), min(0.20 + 0.86 * math.sin(q), 1.06)) for q in np.linspace(0.10, np.pi - 0.10, 11)]
    parts.append(bladed([(7.60, 0.22), (8.50, 0.22), (8.85, 0.42), *edge[::-1], (7.25, 0.42)], edge))
    parts.append(glint([(x_, 0.0, z) for x_, z in edge]))
    parts.append(glint([(9.30, 0.0, 0.52), (10.0, 0.0, 0.0), (9.30, 0.0, -0.52)]))
    hook = [(7.35, -0.24), (7.14, -0.50), (7.22, -0.80), (7.62, -1.04), (7.68, -0.80), (7.96, -0.66), (8.34, -0.68), (8.72, -1.00), (8.80, -0.60), (8.56, -0.24)]
    parts.append(bladed(hook, [(7.62, -1.04), (8.72, -1.00)]))
    parts.append(bladed([(8.95, -0.20), (9.30, -0.52), (10.0, 0.0), (9.30, 0.52), (8.95, 0.20)], [(10.0, 0.0), (9.65, 0.26), (9.65, -0.26)], 0.30, 0.24))
    parts.append(star_of(0.27, 0.11, 0.08, 5, "gold", GILT, BRASS, (8.00, -0.33, 0.0), 0.2))
    return occlude(as_material(merge(parts), "gold", "metal"), 0.45, 0.4, 22).object("arm_halberd")


@asset(800)
def hub_wood():
    """The boss of a wooden wheel, with an iron tyre."""
    parts = [ring_of([(0.96, 0.30), (1.0, 0.24), (1.0, -0.24), (0.95, -0.32), (0.86, -0.32), (0.86, 0.30)], 20, "metal", (SHADE, SHINE, SHINE, "#ffffff", STEEL, SHADE), 35, "y")]
    rings = [(0.87, -0.30, "#d8b494"), (0.80, -0.36, "#fff6e6"), (0.62, -0.42, "#f0dcc4"), (0.58, -0.42, "#cfa684"), (0.44, -0.46, "#fff6e6"), (0.38, -0.47, "#b88a68")]
    parts.append(dial([(r, y) for r, y, _ in rings], 16, "wood", [c for *_, c in rings], 60))
    parts.append(dial([(0.40, -0.44), (0.40, -0.60), (0.32, -0.66), (0.22, -0.64), (0.20, -0.72), (0.10, -0.78), (0.0, -0.78)], 10, "metal", (SHADE, STEEL, "#ffffff", STEEL, "#ffffff", SHINE, SHINE), 40))
    for k in range(8):  # petals painted by a village artist
        q = k / 8 * TAU
        petal = drawn([(0.0, 0.46), (0.075, 0.56), (0.055, 0.70), (0.0, 0.77), (-0.055, 0.70), (-0.075, 0.56)], (0, 0), 0.0, 1.0, "cap", "#ff5a4a" if k % 2 else "#ffeccb", (0, 0.6))
        petal.v[:, 1] = np.interp(np.hypot(petal.v[:, 0], petal.v[:, 2]), (0.44, 0.62, 0.80), (-0.480, -0.445, -0.385))
        parts.append(petal.moved(rotation=(0, q, 0)).shade(0.62))
    parts.append(dial([(0.90, 0.30), (0.0, 0.36)], 12, "wood", ("#c98a52", "#c98a52"), 60).facing((0, 1, 0)))
    for k in range(8):
        q = (k + 0.5) / 8 * TAU
        parts.append(stud((math.cos(q) * 0.71, -0.385, math.sin(q) * 0.71), (0, -1, 0), 0.075, "metal", "#ffffff", 6, 0.7))
    for k in range(3):
        crack = drawn([(-0.022, 0.0), (0.022, 0.0), (0.0, 0.26)], (0, 0.47), 0.0, 1.0, "wood", "#6a4028")
        crack.v[:, 1] = np.interp(np.hypot(crack.v[:, 0], crack.v[:, 2]), (0.44, 0.62, 0.80), (-0.475, -0.435, -0.375))
        parts.append(crack.moved(rotation=(0, (0.5 + (0, 3, 5)[k]) / 8 * TAU + 0.12, 0)))
    return occlude(merge(parts), 0.5, 0.3, 24).object("hub_wood")


@asset(700)
def hub_iron():
    """A bolted iron disc with a warning ring."""
    n = 20
    parts = [dial([(0.92, 0.34), (1.0, 0.26), (1.0, -0.20), (0.92, -0.30), (0.80, -0.30)], n, "metal", (SHADE, STEEL, SHINE, "#ffffff", STEEL), 35)]
    a = np.arange(16) / 16 * TAU
    band = np.stack([np.stack([np.cos(a + t) * r, np.full(16, y), np.sin(a + t) * r], -1) for r, y, t in ((0.81, -0.295, 0.0), (0.55, -0.36, 0.35))])
    parts.append(cells(band, "skin", [lin("#ffc41e") if j % 2 else lin("#33243c") for j in range(16)], angle=40).facing((0, -1, 0)))
    parts.append(dial([(0.56, -0.35), (0.52, -0.46), (0.44, -0.50), (0.29, -0.48)], 14, "metal", (SHADE, SHINE, "#ffffff", STEEL), 35))
    parts.append(dial([(0.36, -0.46), (0.36, -0.70), (0.28, -0.78), (0.0, -0.80)], 6, "metal", (STEEL, SHINE, "#ffffff", SHINE), 20))
    parts.append(dial([(0.92, 0.34), (0.0, 0.40)], n, "metal", (SHADE, SHADE), 60).facing((0, 1, 0)))
    for k in range(8):
        q = (k + 0.5) / 8 * TAU
        parts.append(stud((math.cos(q) * 0.89, -0.31, math.sin(q) * 0.89), (0, -1, 0), 0.085, "metal", "#ffffff", 6, 0.8))
    return occlude(merge(parts), 0.5, 0.3, 24).object("hub_iron")


@asset(900)
def hub_gold():
    """The middle of the clock: a sleepy brass sun."""
    n = 32
    a = np.arange(n) / n * TAU
    tip = np.arange(n) % 2 == 0
    rows, colors = [], []
    for r, y, c in ((0.60, 0.17, BRONZE), (None, 0.16, BRONZE), (None, -0.10, GILT), (0.62, -0.26, BRASS), (0.56, -0.39, BRONZE)):
        rr = np.where(tip, 1.0, 0.70) if r is None else np.full(n, r)
        rows.append(np.stack([np.cos(a) * rr, np.full(n, y) - 0.10 * (r is None and y < 0) * tip, np.sin(a) * rr], -1))
        colors.append(np.where(tip[:, None], lin(c), lin(c) * 0.72))
    rays = lattice(np.stack(rows), "gold", True, 25, np.stack(colors))
    front = rays.p.mean(1)[:, 1] < -0.20  # the cone between the rays and the face
    parts = [rays if flat(rays)[front, 1].mean() < 0 else rays.flipped()]
    t = np.linspace(0, np.pi / 2, 6)
    face = lattice(np.stack([np.stack([np.cos(a[::2]) * 0.60 * math.cos(q), np.full(16, -0.36 - 0.34 * math.sin(q)), np.sin(a[::2]) * 0.60 * math.cos(q)], -1) for q in t]), "gold", True, 180).facing((0, -1, 0))
    face.paint(lambda p, m: ramp(m[:, 2] * 0.5 - m[:, 1] * 0.4, (-0.4, BRASS), (0.1, "#ffd06a"), (0.6, "#fff0b8")))
    parts.append(face)

    def stroke(points, half, color="#6a3420"):
        strip = lattice(np.stack([[(x, -2.0, z - half), (x, -2.0, z + half)] for x, z in points]), "skin").facing((0, -1, 0)).paint(color)
        return pressed(strip, face, (0, 1, 0), 0.015)

    for m in (-1, 1):
        parts.append(stroke([(m * (0.10 + 0.24 * q), 0.10 - 0.075 * math.sin(q * np.pi)) for q in np.linspace(0, 1, 6)], 0.024))  # closed eyes
        parts.append(stroke([(m * (0.08 + 0.28 * q), 0.25 + 0.05 * math.sin(q * np.pi)) for q in np.linspace(0, 1, 4)], 0.018, "#a8602c"))
        parts.append(pressed(drawn([(0.095 * math.cos(q), 0.080 * math.sin(q)) for q in np.arange(9) / 9 * TAU], (m * 0.35, -0.10), -2.0, 1.0, "skin", "#f0803c"), face, (0, 1, 0), 0.012))
    parts.append(orb((0, -0.70, -0.03), 0.085, "gold", "#ffe9a8", 7, 5))
    parts.append(stroke([(0.24 * q, -0.215 - 0.075 * math.cos(q * np.pi / 2)) for q in np.linspace(-1, 1, 7)], 0.022))
    parts.append(dial([(0.70, 0.17), (0.66, 0.34), (0.0, 0.36)], 12, "gold", (BRONZE, BRONZE, BRONZE), 40).facing((0, 1, 0)))
    return occlude(merge(parts), 0.45, 0.3, 24).object("hub_gold")


@asset(1500, zoom=1.2)
def pendulum_axe():
    """The castle's pendulum: a round axe at the origin that hangs from a pivot at z = 14.

    The bat is hit along its whole height, so the axe hangs in a frame of iron bars as wide as itself, like
    the gridiron pendulums of old tower clocks. Its back is plain, nobody sees it.
    """
    n = 34
    a = np.arange(n) / n * TAU
    up = np.angle(np.exp(1j * (a - np.pi / 2)))  # 0 = where the rod is
    out = 1.5 * (1 - 0.40 * np.exp(-(((np.abs(up) - 0.62) / 0.30) ** 2)))
    rows, colors = [], []
    for r, y, c in ((0.62, 0.16, "#a8a2c4"), (1.0, 0.0, "#ffffff"), (0.80, -0.115, "#ffffff"), (0.765, -0.155, "#a8a2c4"), (0.54, -0.175, "#e6e2f6")):
        rows.append(np.stack([np.cos(a) * out * r, np.full(n, y), np.sin(a) * out * r], -1))
        colors.append(np.tile(lin(c), (n, 1)))
    parts = [lattice(np.stack(rows), "metal", True, 28, np.stack(colors)).outward()]
    parts.append(fan(rows[0], "metal", (0, 0.20, 0)).facing((0, 1, 0)).paint("#a8a2c4"))
    low = np.abs(up) > 1.0
    order = np.argsort(np.where(a < np.pi / 2, a + TAU, a)[low])
    parts.append(glint(np.stack([np.cos(a) * out, 0 * a, np.sin(a) * out], -1)[low][order], 0.05))
    parts.append(dial([(0.86, -0.15), (0.84, -0.22), (0.70, -0.24), (0.62, -0.19), (0.40, -0.21), (0.36, -0.29), (0.22, -0.31)], 14, "gold", (BRONZE, GILT, BRASS, BRONZE, "#8a4a2a", GILT, BRASS), 35))
    parts.append(dial([(0.24, -0.27), (0.17, -0.40), (0.0, -0.46)], 8, "crystal", ("#c81838", "#ff4a5a", "#ff9a8a"), 20))
    parts += [star_of(0.13, 0.055, 0.06, 4, "gold", "#fff6d4", GILT, (math.cos(q) * 0.51, -0.20, math.sin(q) * 0.51)) for q in (np.arange(6) + 0.5) / 6 * TAU]
    section = np.array([(-1, -0.5), (-0.6, -1), (0.6, -1), (1, -0.5), (1, 0.5), (0.6, 1), (-0.6, 1), (-1, 0.5)])

    def bar(points, thick, turn=1.0):
        part = sweep(points, thick, 8, "metal", section=section, up=(0, 1, 0), angle=25, caps=(False, False)).paint(STEEL)
        chamfer = (np.abs(flat(part)).max(1) < 0.95) & (flat(part)[:, 1] < -0.3)
        part.c[chamfer] = 1.0
        return moonlit(part, chamfer & (flat(part)[:, 0] * turn > 0), "glow", (0.26, 0.31, 0.48)) if abs(turn) > 0.5 else part

    parts.append(bar([(0, 0, 0.86), (0, 0, 13.6)], 0.20, 0.0))
    for m in (-1, 1):
        parts.append(bar([(m * 1.24, 0, 0.70), (m * 1.24, 0, 9.55), (m * 0.40, 0, 13.0)], 0.15, m))
    levels = (1.72, 4.33, 6.94, 9.55)
    for k, v in enumerate(levels):
        parts.append(beam((2.86, 0.30, 0.26), "gold", BRASS, 0.05, (0, 0, v), edge=1.8))
        for x in (-1.24, 0.0, 1.24):
            parts.append(stud((x, -0.15 if x else -0.20, v), (0, -1, 0), 0.12, "gold", "#fff6d4", 6))
        if k:  # crossed braces with a rose
            w = levels[k - 1]
            for m in (-1, 1):
                parts.append(sweep([(-m * 1.20, 0.02 * m, w), (m * 1.20, 0.02 * m, v)], 0.075, 4, "gold", caps=(False, False)).paint("#d89a4a"))
            parts.append(star_of(0.40, 0.17, 0.14, 4, "gold", GILT, BRASS, (0, -0.13, (v + w) / 2)))
    parts.append(beam((1.10, 0.34, 0.26), "gold", BRASS, 0.05, (0, 0, 12.9), edge=1.8))
    parts.append(ring_of([(0.46, 0.12), (0.52, 0.0), (0.46, -0.12), (0.26, -0.12), (0.26, 0.12)], 12, "metal", (SHADE, SHINE, "#ffffff", STEEL, SHADE), 40, "y").moved((0, 0, 14.0)))
    pin = turned_shape([(0.0, -0.36), (0.17, -0.32), (0.17, 0.32), (0.0, 0.36)], 8, "gold", (GILT, BRASS, BRASS, GILT), 40).outward((0, 0, 0))
    parts.append(pin.moved((0, 0, 14.0), (np.pi / 2, 0, 0)))
    return occlude(as_material(merge(parts), "gold", "metal"), 0.4, 0.4, 22).object("pendulum_axe")


# ============================================================================== creatures and lamps


@asset(1500)
def spider():
    """A fat cross spider with a good heart. It looks at the player; its feet hold a web in the plane y = 0.3."""
    clay = Clay((-0.75, -0.75, -0.65), (0.75, 0.65, 0.8), 0.022)
    clay.add(ball((0, 0.07, 0.17), (0.47, 0.43, 0.45)), 0.03)
    head = np.array((0.0, -0.27, -0.14))
    clay.add(ball(head, (0.33, 0.28, 0.29)), 0.07)
    look, r = np.array((0.142, -0.455, -0.085)), 0.148
    for s in (-1, 1):
        clay.add(ball((s * look[0], look[1] + 0.05, look[2]), r + 0.02), 0.05)
        clay.add(ball((s * 0.21, -0.44, -0.25), (0.09, 0.08, 0.075)), 0.05)  # cheeks
    smile = path([(0.15 * q, -0.545 + 0.05 * q * q, -0.315 + 0.045 * q * q) for q in np.linspace(-1, 1, 9)], [0.014] * 9)
    clay.cut(smile, 0.02)
    body = clay.body(2)
    ridge = body.ridges(16)

    def color(p, n):
        c = ramp(p[:, 2] + 0.25 * n[:, 2], (-0.5, "#c8587a"), (0.0, "#f08a50"), (0.7, "#ffb45e"))
        back = np.hypot(p[:, 0], p[:, 2] - 0.32)
        c = blend(c, lin("#a83f6a"), 0.75 * step(0.44, 0.30, back) * step(-0.05, 0.05, p[:, 2]) * step(-0.30, -0.22, p[:, 1] + 0.1))
        c = blend(c, lin("#ffe2b0"), 0.7 * step(0.36, 0.20, np.linalg.norm(p - head - (0, -0.12, -0.10), axis=1)))
        c = blend(c, lin("#ff8fa0"), 0.7 * step(0.11, 0.04, np.sqrt((np.abs(p[:, 0]) - 0.22) ** 2 + (p[:, 1] + 0.50) ** 2 + (p[:, 2] + 0.25) ** 2)))
        c = blend(c, np.clip(c * 1.3, 0, 1), step(0.2, 0.9, ridge))
        c = blend(c, c * np.array((0.5, 0.35, 0.5)), 0.7 * step(0.2, 0.9, -ridge))
        return blend(c, lin("#5a1836"), step(0.03, 0.008, np.abs(smile.at(p))))

    p = body.paint(color).v
    skin = body.reduce(500, "skin", focus=np.maximum(0.55 * step(-0.30, -0.48, p[:, 1]), 0.6 * step(0.08, 0.02, np.abs(smile.at(p)))), focus_strength=0.25, symmetric=True)
    parts = [skin]
    for points in ([(0, 0.62), (0, 0.55), (0, 0.44), (0, 0.33), (0, 0.24)], [(-0.24, 0.42), (-0.13, 0.455), (0, 0.45), (0.13, 0.455), (0.24, 0.42)]):
        q, w = np.array(points, float), np.array((0.010, 0.052, 0.046, 0.056, 0.012))  # the white cross on its back
        side = np.stack([q[:, 0], 0 * w - 2.0, q[:, 1]], -1), np.array((w, 0 * w, 0 * w) if points[0][0] == 0 else (0 * w, 0 * w, w)).T
        parts.append(pressed(lattice(np.stack([side[0] - side[1], side[0], side[0] + side[1]], 1), "skin").facing((0, -1, 0)).paint("#fff6e0"), skin, (0, 1, 0), 0.012))
    for s in (-1, 1):
        parts.append(eye(r, "#5fd0ff", 27, 50, 11, 7, (0.04, 0, s * 0.10), (s * look[0], look[1], look[2])))
        parts.append(orb((s * 0.075, -0.475, 0.085), 0.042, "eye", "#2a1430", 6, 4))
        parts.append(orb((s * 0.195, -0.415, 0.090), 0.034, "eye", "#2a1430", 6, 4))
        tooth = Part([(s * 0.035, -0.548, -0.312), (s * 0.085, -0.535, -0.30), (s * 0.058, -0.556, -0.375)], [(0, 1, 2)], "skin").facing((0, -1, 0)).paint("#ffffff")
        parts.append(tooth)
        for k, turn in enumerate((64, 26, -14, -52)):
            q = math.radians(turn)
            d = np.array((s * math.cos(q), 0, math.sin(q)))
            hip = np.array((s * 0.20, -0.10, -0.06)) + d * 0.12
            knee = np.array((0, -0.20, 0.10 + 0.04 * k)) + d * 0.52
            foot = np.array((0, 0.30, 0.0)) + d * 0.80
            line = curve([hip, (hip + knee) / 2 + (0, -0.10, 0.05), knee, (knee + foot) / 2 + (0, 0.0, 0.03), foot], 8)
            bands = np.stack([np.tile(lin("#ffd89a" if j % 3 else "#a83f5a"), (5, 1)) for j in range(8)])
            parts.append(sweep(line, [0.085, 0.08, 0.075, 0.08, 0.065, 0.055, 0.05, 0.055], 5, "skin", bands, caps=(False, True)))
    return occlude(merge(parts), 0.5, 0.3, 24).object("spider")


@asset(1000)
def snail():
    """A glowing snail on its way to +X; the spiral of its house faces the player."""
    turns, n = 2.6, 34
    t = np.linspace(0, 1, n)
    big = 0.315 * np.exp(-0.80 * turns * t)
    a = -2.5 + t * turns * TAU
    mid = np.array((-0.12, 0.0, 0.56))
    spiral = np.stack([mid[0] + np.cos(a) * big, -0.06 * t, mid[2] + np.sin(a) * big], -1)
    tone = ramp(t, (0, "#12b8a8"), (0.30, "#3fd8b4"), (0.60, "#c8f08a"), (0.8, "#ffd86a"), (1, "#ff9a4a")) * np.where(np.arange(n) % 2, 1.0, 0.72)[:, None]
    parts = [sweep(spiral, big * 0.43, 7, "cap", np.repeat(tone[:, None], 7, 1), up=(0, 1, 0), section=np.stack([np.cos(np.arange(7) / 7 * TAU), 1.45 * np.sin(np.arange(7) / 7 * TAU)], -1))]
    foot = np.array([(-0.64, 0.0, 0.0), (-0.60, 0.05, 0.035), (-0.42, 0.16, 0.10), (0.0, 0.20, 0.17), (0.30, 0.18, 0.19), (0.50, 0.14, 0.16), (0.61, 0.07, 0.08), (0.65, 0.0, 0.0)])
    rows = np.stack([[(x, -w, 0.0), (x, -w * 0.86, h * 0.75), (x, 0.0, h * 1.25), (x, w * 0.86, h * 0.75), (x, w, 0.0)] for x, w, h in foot])
    pale = lambda p, m: blend(lin("#ffd9a0"), lin("#fff6dc"), step(0.0, 0.5, p[:, 2]))  # noqa: E731
    parts += [lattice(rows, "skin").outward((0, 0, 0)).paint(pale), lattice(rows[:, [0, 4]], "skin").facing((0, 0, -1)).paint("#e8b888")]
    neck = curve([(0.22, 0, 0.16), (0.42, -0.01, 0.23), (0.53, -0.02, 0.42), (0.60, -0.03, 0.56)], 5)
    parts.append(sweep(neck, [0.13, 0.16, 0.14, 0.145, 0.13], 8, "skin", caps=(True, False)).paint(pale))
    parts.append(orb((0.62, -0.03, 0.60), 0.155, "skin", "#fff6dc", 9, 6))
    for s, x in ((-1, 0.60), (1, 0.70)):
        stalk = [(x, s * 0.06 - 0.02, 0.70), (x + 0.02, s * 0.09 - 0.02, 0.86)]
        parts.append(sweep(stalk, [0.034, 0.028], 5, "skin", caps=(False, False)).paint("#fff0cc"))
        parts.append(eye(0.082, "#7a5cff", 30, 54, 9, 7, (0, 0, 0.55), (x + 0.02, s * 0.10 - 0.03, 0.92), whole=True))
    grin = lattice(np.stack([[(0.62 + 0.10 * q, -2.0, 0.575 + 0.04 * q * q - w) for w in (0.012, -0.012)] for q in np.linspace(-1, 1, 6)]), "skin").facing((0, -1, 0)).paint("#a8505a")
    face = parts[4]
    parts.append(pressed(grin, face, (0, 1, 0), 0.008))
    for s in (-1, 1):
        parts.append(pressed(drawn([(0.035 * math.cos(q), 0.028 * math.sin(q)) for q in np.arange(6) / 6 * TAU], (0.62 + 0.115 * s, 0.62), -2.0, 1.0, "skin", "#ff9aa0"), face, (0, 1, 0), 0.006))
    return occlude(merge(parts), 0.5, 0.3, 24, ground=0.0).object("snail")


@asset(1200)
def mouse_miner():
    """A miner mouse asleep on her paws; the lamp on her helmet still burns."""
    clay = Clay((-0.8, -0.85, -0.05), (0.8, 0.75, 0.95), 0.022)
    clay.add(ball((0.05, 0.16, 0.33), (0.43, 0.44, 0.36)), 0.05)
    clay.add(ball((0.0, -0.33, 0.27), (0.255, 0.26, 0.235)), 0.08)
    clay.add(cone((0.0, -0.48, 0.21), (0.0, -0.66, 0.17), 0.135, 0.06), 0.06)
    for s in (-1, 1):
        clay.add(ball((s * 0.13, -0.42, 0.18), (0.13, 0.13, 0.11)), 0.05)
        clay.add(ball((0.05 + s * 0.33, 0.10, 0.17), (0.17, 0.28, 0.17)), 0.06)
        clay.add(cone((s * 0.17, -0.34, 0.08), (s * 0.11, -0.62, 0.055), 0.075, 0.055), 0.03)
        clay.add(ball((0.05 + s * 0.30, -0.16, 0.05), (0.09, 0.15, 0.06)), 0.03)
    body = clay.keep(low=0.0, k=0.03).body(2)
    ridge = body.ridges(16)

    def color(p, n):
        c = ramp(n[:, 2] * 0.5 + p[:, 2] * 0.6, (-0.3, "#a89ac8"), (0.1, "#c9bfe2"), (0.6, "#ebe4f8"))
        c = blend(c, lin("#fff2e2"), 0.85 * step(0.20, 0.08, p[:, 2]) * step(0.0, -0.3, p[:, 1]))
        c = blend(c, lin("#ffb0b8"), step(0.085, 0.06, p[:, 2]) * step(-0.50, -0.56, p[:, 1]) * step(0.05, 0.08, np.abs(p[:, 0])))
        c = blend(c, lin("#ffb0b8"), 0.6 * step(0.10, 0.03, np.sqrt((np.abs(p[:, 0]) - 0.20) ** 2 + (p[:, 1] + 0.50) ** 2 + (p[:, 2] - 0.20) ** 2)))
        return blend(c, c * np.array((0.55, 0.45, 0.6)), 0.7 * step(0.2, 0.9, -ridge))

    skin = body.paint(color).reduce(470, "skin", focus=0.45 * step(-0.2, -0.45, body.v[:, 1]), focus_strength=0.25)
    parts = [skin, orb((0, -0.70, 0.185), 0.052, "skin", "#ff7a90", 7, 5)]
    for s in (-1, 1):
        ear = merge(dial([(0.185, 0.02), (0.19, -0.01), (0.15, -0.03)], 10, "skin", ("#c9bfe2", "#ebe4f8", "#ebe4f8"), 60), dial([(0.15, -0.028), (0.0, 0.0)], 10, "skin", ("#ffb8c4", "#f090a8"), 60), dial([(0.185, 0.02), (0.0, 0.05)], 10, "skin", ("#b8accf", "#b8accf"), 60).facing((0, 1, 0)))
        parts.append(ear.moved((s * 0.265, -0.20, 0.47), (-0.25, s * 0.5, s * 0.25)))
        lash = [(s * (0.075 + 0.125 * q), 0.315 - 0.045 * math.sin(q * np.pi)) for q in np.linspace(0, 1, 6)]
        strip = lattice(np.stack([[(x, -2.0, z - 0.015), (x, -2.0, z + 0.015)] for x, z in lash]), "skin").facing((0, -1, 0)).paint("#4a2c50")
        parts.append(pressed(strip, skin, (0, 1, 0), 0.01))
        for k in range(2):
            a, b = np.array((s * 0.07, -0.63, 0.20 - 0.03 * k)), np.array((s * 0.34, -0.66, 0.25 - 0.10 * k))
            parts.append(sweep([a, b], [0.008, 0.003], 3, "skin", caps=(False, False)).paint("#fff6e6"))
    tail = curve([(0.10, 0.56, 0.09), (0.42, 0.62, 0.05), (0.68, 0.30, 0.05), (0.66, -0.15, 0.05), (0.50, -0.45, 0.05), (0.62, -0.62, 0.05)], 13)
    parts.append(sweep(tail, np.linspace(0.055, 0.022, 13), 5, "skin").paint("#ffb0b8"))
    shell = [(0.335, 0.0), (0.35, 0.015), (0.27, 0.045), (0.262, 0.10), (0.21, 0.20), (0.10, 0.26), (0.0, 0.275)]
    hat = [turned_shape(shell, 14, "skin", ("#c8801e", "#ffe07a", "#ffc83a", "#ffc83a", "#ffd65a", "#ffe07a", "#fff0a8"), 40).outward((0, 0, 0.05))]
    hat.append(turned_shape([(0.335, 0.0), (0.22, 0.03), (0.0, 0.12)], 14, "skin", ("#8a5a1e", "#5a3a1e", "#3a2618"), 60).facing((0, 0, -1)))
    hat.append(beam((0.05, 0.50, 0.03), "skin", "#e89a2a", 0.0, (0, 0.0, 0.265), grain=1).warped(lambda p: p - np.stack([0 * p[:, 0], 0 * p[:, 0], 1.9 * p[:, 1] ** 2], -1)))
    lamp_ = merge(dial([(0.105, 0.06), (0.105, -0.05), (0.085, -0.065), (0.075, -0.045)], 10, "metal", (SHADE, SHINE, "#ffffff", STEEL), 40), dial([(0.078, -0.045), (0.0, -0.065)], 10, "glow", ("#ffb84a", "#fff3c0"), 60))
    hat.append(lamp_.moved((0, -0.285, 0.135)))
    parts.append(merge(hat).moved((0.03, -0.30, 0.445), (0.20, 0.14, 0.10)))
    return occlude(merge(parts), 0.55, 0.35, 24, ground=0.0).object("mouse_miner")


@asset(600)
def lampad():
    """A miner's safety lamp; hangs from the origin, 1.05 high."""
    n = 10
    parts = [turned_shape([(0.0, -1.05), (0.20, -1.05), (0.25, -1.01), (0.25, -0.88), (0.21, -0.84), (0.19, -0.80), (0.0, -0.80)], n, "gold", (BRONZE, BRONZE, BRASS, GILT, BRASS, BRONZE, BRONZE), 35)]
    parts.append(turned_shape([(0.165, -0.81), (0.185, -0.68), (0.165, -0.54)], n, "window", ("#ff9e36", "#fff3bd", "#ffb648"), 60))
    parts.append(turned_shape([(0.15, -0.55), (0.19, -0.56), (0.225, -0.53), (0.225, -0.49), (0.165, -0.46), (0.155, -0.27), (0.20, -0.25), (0.13, -0.17), (0.05, -0.13), (0.0, -0.125)], n, "gold", (BRONZE, BRONZE, GILT, BRASS, "#c98a4a", "#a8683a", GILT, BRASS, GILT, GILT), 35))
    for k in range(5):
        q = k / 5 * TAU + 0.3
        c, s = math.cos(q), math.sin(q)
        parts.append(sweep([(c * 0.215, s * 0.215, -0.86), (c * 0.215, s * 0.215, -0.51)], 0.018, 4, "gold", caps=(False, False)).paint(GILT))
    for q in np.linspace(0, TAU, 8, endpoint=False):  # air holes in the chimney
        parts.append(stud((math.cos(q) * 0.158, math.sin(q) * 0.158, -0.36), (math.cos(q), math.sin(q), 0), 0.025, "window", "#ff9a3c", 4, 0.2))
    a = np.arange(8) / 8 * TAU
    parts.append(looped(np.stack([np.cos(a) * 0.065, 0 * a, np.sin(a) * 0.065 - 0.075], -1), 0.018, 4, "gold", GILT))
    return occlude(merge(parts), 0.45, 0.25, 24).object("lampad")


# ======================================================================================= mine track


@asset(400)
def rail():
    """A pair of rails, 6 long along Y, for a track of 2.4 with its sleepers. z = 0 is the ground."""
    section = np.array([(-0.13, 0.15), (0.13, 0.15), (0.13, 0.19), (0.045, 0.22), (0.045, 0.33), (0.085, 0.36), (0.085, 0.42), (0.055, 0.44), (-0.055, 0.44), (-0.085, 0.42), (-0.085, 0.36), (-0.045, 0.33), (-0.045, 0.22), (-0.13, 0.19)])
    tone = tones("#7a5a5a", "#7a5a5a", "#b8806a", "#8a6460", "#9a7470", STEEL, SHINE, "#ffffff", "#ffffff", SHINE, STEEL, "#9a7470", "#8a6460", "#b8806a")
    y = np.array((-3.0, -1.4, 0.3, 1.7, 3.0))
    parts = []
    for s in (-1, 1):
        x = s * 0.86 + np.array((0, 0.012, -0.010, 0.012, 0)) * s
        dz = np.array((0, -0.012, 0.006, -0.008, 0))
        rows = np.stack([np.stack([x[i] + section[:, 0], np.full(14, y[i]), section[:, 1] + dz[i]], -1) for i in range(5)])
        parts.append(lattice(rows, "metal", True, 30, np.tile(tone, (5, 1, 1))).outward((s * 0.86, 0, 0.3)))
        parts += [fan(rows[i], "metal", (s * 0.86, y[i], 0.29)).facing((0, d, 0)).paint(STEEL) for i, d in ((0, -1), (-1, 1))]
        for d in (-1, 1):  # a plate with bolts where two pieces meet
            parts.append(beam((0.03, 0.42, 0.10), "metal", STEEL, 0.0, (s * 0.86 - s * 0.06, d * 2.79, 0.275)))
            parts.append(stud((s * 0.86 - s * 0.075, d * 2.72, 0.275), (-s, 0, 0), 0.04, "metal", "#ffffff", 5))
    return occlude(merge(parts), 0.4, 0.2, 20).object("rail")


@asset(200)
def sleeper():
    """One wooden sleeper, 2.4 wide, with the spikes that hold the rails. z = 0 is the ground."""
    rng = np.random.default_rng(5)
    x = np.array((-1.20, -0.55, 0.15, 0.70, 1.20))
    rows = []
    for i, v in enumerate(x):
        w, h, j = 0.20 + rng.uniform(-0.015, 0.02), 0.155 + rng.uniform(-0.01, 0.01), rng.uniform(-0.02, 0.02)
        rows.append([(v, j - w, 0.0), (v, j - w, h - 0.04), (v, j - w + 0.045, h), (v, j + w - 0.045, h), (v, j + w, h - 0.04), (v, j + w, 0.0)])
    tone = tones("#a87850", "#ffe0b0", "#e0ac74", "#e0ac74", "#ffe0b0", "#a87850")
    parts = [lattice(np.array(rows), "wood", False, 30, np.tile(tone, (5, 1, 1))).outward((0, 0, 0))]
    for i, s in ((0, -1), (-1, 1)):
        parts.append(fan(np.array(rows[i]), "wood").facing((s, 0, 0)).paint("#fff0d0"))
    for s in (-1, 1):
        for d in (-1, 1):
            parts.append(beam((0.10, 0.08, 0.07), "metal", SHINE, 0.0, (s * 0.86 + d * 0.15, 0.06 * d, 0.185)))
    return occlude(merge(parts), 0.5, 0.3, 20, ground=0.0).object("sleeper")


# ====================================================================================== the fleet
# Airships of the mosquitoes. They look at the player; the belly is lit from inside by their lamps.


class Blimp:
    """A striped balloon along Y: bulges between brass ribs, with the face of a captain on its nose."""

    def __init__(self, profile, ribs, columns, stripes, rows=3, puff=0.05, light=0.62):
        q = curve(profile, 160)
        self.y, self.r = q[:, 0], q[:, 1]
        self.ribs = [self.y[0], *ribs, self.y[-1]]
        self.columns, self.parts = columns, []
        a = (np.arange(columns) + 0.5) / columns * TAU
        for k, (y0, y1) in enumerate(zip(self.ribs, self.ribs[1:])):
            t = np.linspace(0, 1, rows + 1)
            y = y0 + (y1 - y0) * t
            r = self.radius(y) * (1 + puff * np.sin(np.pi * t) ** 0.7)
            seam = 1 - 0.018 * (np.arange(columns) % 2) * np.sin(np.pi * t)[:, None] ** 0.5
            p = np.stack(np.broadcast_arrays(np.cos(a) * r[:, None] * seam, y[:, None], np.sin(a) * r[:, None] * seam), -1)
            base = lin(stripes[k % len(stripes)])
            c = np.tile(base, (rows + 1, columns, 1)) * (0.80 + 0.28 * np.sin(np.pi * t))[:, None, None]
            up = np.sin(a)[None, :]
            c = blend(c, lin("#ffb45e"), 0.45 * step(-0.15, -1.0, up) * np.ones((rows + 1, 1)))
            c = blend(c, base * np.array((0.42, 0.32, 0.55)), 0.75 * step(0.1, 1.0, up) * np.ones((rows + 1, 1)))
            self.parts.append(lattice(p, "cap", True, 180, np.clip(c * light, 0, 1)).outward((0, (y0 + y1) / 2, 0)))
        self.skin = merge(self.parts)

    def radius(self, y):
        return np.interp(y, self.y, self.r)

    def rib(self, y, wide, high, mat="gold", colors=(BRONZE, GILT, BRASS), fine=True):
        """A hoop around the balloon."""
        a = (np.arange(self.columns) + 0.5) / self.columns * TAU
        if not fine:
            rows = np.stack([np.stack([np.cos(a) * r, np.full(self.columns, v), np.sin(a) * r], -1) for r, v in ((self.radius(y - wide) * 0.99, y - wide), (self.radius(y + wide) + high, y + wide))])
            return lattice(rows, mat, True, 180, np.stack([np.tile(lin(c), (self.columns, 1)) for c in (GILT, BRASS)])).outward((0, y, 0))
        rows = np.stack([np.stack([np.cos(a) * r, np.full(self.columns, v), np.sin(a) * r], -1) for r, v in ((self.radius(y - wide) * 0.99, y - wide), (self.radius(y) + high, y), (self.radius(y + wide) * 0.99, y + wide))])
        return lattice(rows, mat, True, 50, np.stack([np.tile(lin(c), (self.columns, 1)) for c in colors])).outward((0, y, 0))

    def at(self, y, angle, out=0.0):
        """A point on the skin; angle 0 = +X, 90 = top. Also the direction away from the axis."""
        d = np.array((math.cos(math.radians(angle)), 0, math.sin(math.radians(angle))))
        return d * (float(self.radius(y)) + out) + (0, y, 0), d

    def front(self, x, z):
        """How far forward the skin of the nose reaches at (x, z)."""
        k = int(np.argmax(self.r))
        return np.interp(np.hypot(x, z) / 1.03, self.r[: k + 1], self.y[: k + 1])

    def face(self, size, high, wide, sides=14):
        """Lit goggles under angry lids, a moustache, and the brass needle all mosquitoes are proud of."""
        parts, tip, fine = [], float(self.y[0]), sides > 10
        x = wide * size
        y = float(self.front(x, high)) - 0.12 * size
        for s in (-1, 1):
            rim = [(0.98, 1.9), (1.04, 0.0), (0.95, -0.16), (0.84, -0.08)]
            rim = dial(rim if fine else [rim[i] for i in (0, 1, 3)], sides, "gold", (BRONZE, BRASS, GILT, BRONZE) if fine else (BRONZE, GILT, BRASS), 40)
            lens = dial([(0.86, -0.07), (0.55, -0.25), (0.0, -0.34)][:: 1 if fine else 2], sides, "window", ("#ffa83c", "#ffd86a", "#fff3b8")[:: 1 if fine else 2], 180)
            pupil = dial([(0.32, -0.29), (0.0, -0.39)], 8 if fine else 6, "cap", ("#2a0c24", "#2a0c24"), 180).moved((-s * 0.16, 0, -0.14))
            cover = lid(1.03, 0.10, -s * 0.40, "#7a1840", "cap", 7, 3, at=(0, 0.42, 0)).moved(scale=(1, 1.15, 1))
            parts.append(merge(rim, lens, pupil, cover).moved((s * x, y, high), (0.06, 0, s * 0.16), size))
            hair = np.array([(0.10, -0.62), (0.55, -0.98), (1.15, -1.06), (1.75, -0.74), (2.02, -0.22), (1.90, 0.10)]) * size
            hair = curve(np.stack([hair[:, 0] * s, self.front(hair[:, 0], hair[:, 1] + 0.1 * high) - 0.22 * size, hair[:, 1] + 0.1 * high], -1), 7)
            parts.append(sweep(hair, np.array((0.17, 0.30, 0.34, 0.28, 0.20, 0.11, 0.02)) * size, 6 if fine else 3, "cap", caps=(False, False)).paint("#4a1230"))
        r = float(self.r[0])
        nose = [(r * 1.25, 0.25 * size), (r * 1.30, 0.0), (0.34 * size, -0.42 * size), (0.20 * size, -0.55 * size), (0.13 * size, -1.2 * size), (0.0, -2.1 * size)]
        pick = range(6) if fine else (1, 2, 4, 5)
        parts.append(dial([nose[i] for i in pick], sides - 2, "gold", [(BRONZE, GILT, BRASS, GILT, BRASS, "#fff6d4")[i] for i in pick], 40).moved((0, tip, 0)))
        return merge(parts)


def flying(points, count, size, colors, sag):
    """A rope with pennants from one point to another."""
    a, b = (np.asarray(q, float) for q in points)
    t = np.linspace(0, 1, count + 1)
    line = a + (b - a) * t[:, None] - np.array((0, 0, 1.0)) * (sag * 4 * t * (1 - t))[:, None]
    parts = [sweep(line, 0.05 * size, 3, "cloth", caps=(False, False)).paint("#ffe6bd")]
    for k in range(count):
        u, v = line[k] * 0.88 + line[k + 1] * 0.12, line[k] * 0.12 + line[k + 1] * 0.88
        parts.append(Part([u, v, (u + v) / 2 + (0.10 * (-1) ** k, 0, -size)], [(0, 1, 2)], "cloth").facing((1, 0, 0)).paint(colors[k % len(colors)]))
    return merge(parts)


def tail_fin(root, tip, thick, mat="cap", stripes=("#c81f45", "#ffe0a8"), light=0.62, n=5, sides=4):
    """A fin of striped cloth on ribs between a root line and its outer edge (two points each)."""
    root, tip = np.asarray(root, float), np.asarray(tip, float)
    side = unit(np.cross(root[1] - root[0], tip[0] - root[0])) * thick
    parts = []
    u = np.linspace(0, 1, n + 1)
    a, b = root[0] + (root[1] - root[0]) * u[:, None], tip[0] + (tip[1] - tip[0]) * u[:, None]
    b = b - (tip.mean(0) - root.mean(0)) * (0.10 * (np.arange(n + 1) % 2 == 0))[:, None]
    for k in range(n):
        middle = (a[k] + a[k + 1] + b[k] + b[k + 1]) / 4
        for s in (-1, 1):
            quad = np.array([a[k], a[k + 1], b[k + 1], b[k]])
            part = Part(np.concatenate([quad, [middle + side * s]]), [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], mat).facing(side * s)
            parts.append(part.smooth().paint(np.clip(lin(stripes[k % len(stripes)]) * light, 0, 1)))
    for k in range(n + 1):
        parts.append(sweep([a[k], b[k] + (b[k] - a[k]) * 0.05], [thick * 0.55, thick * 0.30], sides, "gold", caps=(False, sides > 3)).paint(BRASS))
    parts.append(sweep(b, thick * 0.30, sides, "gold", caps=(False, False)).paint(GILT))
    return merge(parts)


def screw(radius, blades=3, tone=("#ffe8c4", "#ff4a48", "#ffc93a"), sides=9):
    """An airscrew that turns around Y, its boss towards the player."""
    parts = [dial([(0.20, 0.16), (0.21, -0.06), (0.15, -0.22), (0.0, -0.34)], sides, "gold", (BRONZE, BRASS, GILT, "#fff6d4"), 50), dial([(0.20, 0.16), (0.0, 0.20)], sides, "gold", (BRONZE, BRONZE), 50).facing((0, 1, 0))]
    x = np.array((0.12, 0.35, 0.62, 0.80, 0.93, 1.0))
    wide, twist = np.array((0.08, 0.17, 0.20, 0.185, 0.14, 0.05)), np.radians((44, 36, 27, 22, 19, 17))
    section = np.array([(-1.0, 0.0), (-0.1, -0.17), (1.0, 0.0), (-0.1, 0.17)])
    rows = np.stack([np.stack([np.full(4, v), (section[:, 1] * math.cos(q) + section[:, 0] * math.sin(q)) * w, (section[:, 0] * math.cos(q) - section[:, 1] * math.sin(q)) * w], -1) for v, w, q in zip(x, wide, twist)])
    blade = merge([lattice(rows[i : j + 1], "skin", True, 50).outward((x[i : j + 1].mean(), 0, 0)).paint(c) for (i, j), c in zip(((0, 2), (2, 3), (3, 5)), tone)])
    parts += [blade.moved(rotation=(0, k / blades * TAU, 0)) for k in range(blades)]
    return merge(parts).moved(scale=radius)


@asset(6000, zoom=1.2)
def airship():
    """The mosquitoes' airship, 34 long, nose towards the player. Children: `airship_prop_a`, `airship_prop_b`."""
    red, amber = "#e8304e", "#ffc06a"
    blimp = Blimp([(-15.0, 0.75), (-14.0, 2.0), (-12.0, 3.35), (-9.2, 4.45), (-5.5, 5.0), (-1.0, 4.92), (4.0, 4.30), (9.0, 3.05), (13.0, 1.65), (15.6, 0.65)], (-12.3, -9.3, -6.0, -2.4, 1.3, 5.0, 8.5, 11.6), 24, (red, amber))
    parts = [blimp.skin]
    parts += [blimp.rib(y, 0.20, 0.13) for y in blimp.ribs[1:-1]]
    parts.append(blimp.face(1.25, 1.25, 1.12))
    parts.append(dial([(0.72, -0.1), (0.62, 0.5), (0.25, 0.9), (0.0, 1.5)], 10, "gold", (BRASS, GILT, BRASS, GILT), 40).facing((0, 1, 0)).moved((0, 15.5, 0)))
    for angle in (90, 0, 180, 270):  # tail fins
        d = np.array((math.cos(math.radians(angle)), 0, math.sin(math.radians(angle))))
        root = [d * float(blimp.radius(y)) * 0.92 + (0, y, 0) for y in (9.4, 15.0)]
        long = 6.1 if angle in (90,) else 5.4
        parts.append(tail_fin(root, [d * long * 0.78 + (0, 12.6, 0), d * long + (0, 16.9, 0)], 0.28, stripes=(red, amber)))
    for s in (-1, 1):  # the countess's sign on the flanks
        sign = crest(-20.0, 1.5, "cap", "#5a1030", (0, 0.1))
        sign.v[:, 0] -= 0.55
        sign = sign.moved(rotation=(0, 0, s * np.pi / 2))
        parts.append(pressed(sign, blimp.skin, (-s, 0, 0), 0.10))

    # The gondola: a clinker-built boat below the belly.
    n = 10
    t = np.linspace(0, 1, n)
    y = -7.6 + 14.0 * t
    wide = 1.75 * np.interp(t, (0, 0.10, 0.28, 0.6, 0.88, 1.0), (0.10, 0.58, 0.95, 1.0, 0.82, 0.62))
    top, keel = -6.35 + 1.0 * np.clip(0.28 - t, 0, 1) ** 1.5 * 3 + 0.5 * np.clip(t - 0.8, 0, 1), -8.75 + 1.7 * np.clip(1 - t / 0.30, 0, 1) ** 2 + 0.5 * np.clip((t - 0.75) / 0.25, 0, 1) ** 2

    def hull(s, out=0.0):
        a = s * np.pi / 2
        return np.stack([wide * math.sin(a) ** 0.75 + out, y - 0.8 * s * np.clip(0.18 - t, 0, 1) / 0.18, keel + (top - keel) * (1 - math.cos(a)) ** 0.9], -1)

    cuts = (0.0, 0.34, 0.58, 0.80, 1.0)
    rng = np.random.default_rng(2)
    for k in range(4):
        low, high = hull(cuts[k], 0.09 if k else 0.0), hull(cuts[k + 1], 0.02)
        tone = lin(("#c98a58", "#dca26a", "#c98a58", "#f0be86")[k])
        c = np.stack([np.tile(tone * 0.7, (n, 1)), tone * rng.uniform(0.95, 1.2, (n, 1))])
        strake = lattice(np.stack([low, high]), "wood", False, 40, np.clip(c, 0, 1)).facing((1, 0, -0.4))
        strake.uv = strake.uv[..., ::-1].copy()
        parts += [strake, strake.moved(scale=(-1, 1, 1))]
    rail_ = hull(1.0, 0.03) + (0, 0, 0.08)
    for s in (-1, 1):
        parts.append(sweep(rail_ * (s, 1, 1), 0.13, 4, "gold", turn=np.pi / 4).paint(GILT))
    deck = np.concatenate([hull(0.97), (hull(0.97) * (-1, 1, 1))[::-1]]) - (0, 0, 0.12)
    parts.append(fan(deck, "wood", (0, 0, -6.45)).facing((0, 0, 1)).paint("#e9b476"))
    stern = np.concatenate([[hull(s)[-1] for s in cuts], [hull(s)[-1] * (-1, 1, 1) for s in cuts[::-1]]])
    parts.append(fan(stern, "wood", stern.mean(0) + (0, 0.15, 0)).facing((0, 1, 0)).paint("#dca26a"))
    parts.append(sweep(np.stack([0 * t, y, keel - 0.05], -1), 0.16, 4, "wood", turn=np.pi / 4).paint("#a8683e"))
    for k, q in enumerate(np.linspace(0.24, 0.90, 6)):  # portholes
        i = q * (n - 1)
        for s in (-1, 1):
            at = np.array([np.interp(i, np.arange(n), hull(0.70)[:, j]) for j in range(3)]) * (s, 1, 1)
            hole = merge(dial([(0.44, 0.10), (0.46, -0.10), (0.37, -0.15), (0.32, -0.08)], 10, "gold", (BRONZE, GILT, BRASS, BRONZE), 40), dial([(0.33, -0.08), (0.0, -0.12)], 10, "window", ("#ff9e36", "#fff0ae"), 180))
            parts.append(hole.moved(rotation=(0.36, 0, s * np.pi / 2)).moved(at))
    # The bridge with its windows, a lantern on each corner.
    cabin = np.array([(-1.15, -4.9), (1.15, -4.9), (1.25, -4.4), (1.25, -1.7), (-1.25, -1.7), (-1.25, -4.4)])
    walls = np.stack([np.concatenate([cabin * k, np.full((6, 1), z)], 1) for k, z in ((1.0, -6.6), (1.03, -5.35))])
    parts.append(lattice(walls, "wood", True, 30).outward((0, -3.3, -6)).paint("#f3c286"))
    roof = np.stack([np.concatenate([(cabin - (0, -3.3)) * k + (0, -3.3), np.full((6, 1), z)], 1) for k, z in ((1.18, -5.38), (1.18, -5.26), (0.55, -4.92))])
    parts.append(merge(lattice(roof, "cap", True, 30).outward((0, -3.3, -5.6)), fan(roof[-1], "cap").facing((0, 0, 1))).paint(np.clip(lin("#d02a4a") * 0.7, 0, 1)))
    for x in (-0.60, 0.0, 0.60):
        parts.append(drawn([(-0.24, -0.34), (0.24, -0.34), (0.24, 0.24), (0.0, 0.36), (-0.24, 0.24)], (x, -5.95), -4.99, 1.0, "window", "#ffd06a"))
    for s in (-1, 1):
        for v in (-3.7, -2.5):
            pane = drawn([(-0.38, -0.32), (0.38, -0.32), (0.38, 0.28), (-0.38, 0.28)], (0, 0), 0.0, 1.0, "window", "#ffc45a")
            parts.append(pane.moved((s * 1.31, v, -5.95), (0, 0, s * np.pi / 2)))
        parts.append(lamp(1.0, 6, bars=False, hoop=False).moved((s * 1.75, -5.3, -6.35)))
        parts.append(sweep([(s * 1.0, -4.9, -5.6), (s * 1.75, -5.3, -6.40)], 0.06, 4, "gold", caps=(False, False)).paint(BRASS))
        horn = turned_shape([(0.12, 0.0), (0.13, 0.9), (0.22, 1.25), (0.42, 1.5), (0.0, 1.05)], 8, "gold", (BRASS, GILT, BRASS, "#fff6d4", "#5a3420"), 40)  # signal horns in the bow
        parts.append(horn.moved((s * 0.62, -5.9, -6.0), (np.pi / 2 - 0.15, 0, s * 0.22)))
        for v, w in ((-6.3, -7.6), (-2.2, -1.0), (1.4, 2.9), (4.6, 6.6)):  # ropes to the balloon
            i = np.interp(v, y, np.arange(n))
            foot = np.array([np.interp(i, np.arange(n), rail_[:, j]) for j in range(3)]) * (s, 1, 1)
            head, _ = blimp.at(w, -90 + s * 42)
            parts.append(sweep([foot, head], 0.07, 4, "cloth", caps=(False, False)).paint("#ffe0b0"))
        # Outrigger, engine and airscrew.
        hub = np.array((s * 4.1, 3.6, -6.9))
        parts.append(sweep([(s * 1.4, 3.4, -6.7), hub + (-s * 0.3, 0.2, 0.0)], [0.22, 0.16], 5, "wood", caps=(False, False)).paint("#dca26a"))
        parts.append(sweep([(s * 1.1, 2.8, -8.0), hub + (-s * 0.4, 0.3, -0.2)], [0.13, 0.11], 4, "wood", caps=(False, False)).paint("#c98a58"))
        pod = dial([(0.0, 1.72), (0.22, 1.7), (0.50, 1.3), (0.62, 0.5), (0.60, -0.1), (0.42, -0.35), (0.0, -0.40)], 10, "gold", (BRONZE, BRONZE, BRASS, GILT, BRASS, BRONZE, BRONZE), 40)
        parts.append(pod.outward((0, 0.6, 0)).moved(hub))
        parts.append(flying([blimp.at(-11.0, 90 + s * 38, 0.25)[0], blimp.at(9.0, 90 + s * 46, 0.35)[0]], 11, 0.95, (red, "#ffe6bd", "#ffc93a"), -1.9))
    parts.append(sweep([(0, 6.0, -6.2), (0, 6.6, -4.4)], 0.07, 5, "gold").paint(BRASS))  # the flag at the stern
    flag_ = np.stack([[(0.10 * math.sin(q * 5), 6.55 + 1.7 * q, z - 0.10 * q) for z in (-4.35, -4.85, -5.35)] for q in np.linspace(0, 1, 5)])
    parts.append(lattice(flag_, "cloth", False, 180, np.tile(tones(red, "#fff0d2", red), (5, 1, 1))).facing((1, 0, 0)))
    obj = occlude(as_material(as_material(merge(parts), "gold", "metal"), "cap", "cloth"), 0.55, 1.4, 16).object("airship")
    for name, s in (("airship_prop_a", 1), ("airship_prop_b", -1)):
        child = occlude(screw(1.75) if s > 0 else screw(1.75).moved(scale=(-1, 1, 1)), 0.35, 0.5, 16).object(name)
        child.location = (s * 4.1, 3.05, -6.9)
        child.parent = obj
    return obj


@asset(1500, zoom=1.2)
def gunboat():
    """A small rider of the same fleet, 9 long: a saddle for one mosquito, a funnel, a horn that spits.

    The seat is at (0, 0, 1.12); the airscrew at the tail is the child `gunboat_prop`.
    """
    red, amber = "#e8304e", "#ffc06a"
    blimp = Blimp([(-3.35, 0.30), (-3.0, 0.68), (-2.2, 1.10), (-1.0, 1.32), (0.4, 1.28), (1.8, 0.98), (3.0, 0.56), (3.7, 0.26)], (-2.0, -0.7, 0.7, 2.0), 14, (red, amber), 2, light=0.66)
    parts = [blimp.skin]
    parts += [blimp.rib(y, 0.07, 0.05, fine=False) for y in blimp.ribs[1:-1]]
    parts.append(blimp.face(0.40, 0.40, 1.14, 10))
    for angle, long in ((90, 1.62), (210, 1.55), (330, 1.55)):
        d = np.array((math.cos(math.radians(angle)), 0, math.sin(math.radians(angle))))
        root = [d * float(blimp.radius(v)) * 0.9 + (0, v, 0) for v in (2.2, 3.5)]
        parts.append(tail_fin(root, [d * long * 0.80 + (0, 2.9, 0), d * long + (0, 4.1, 0)], 0.08, stripes=(red, amber), n=3, sides=3))
    # The cockpit: a brass rim, a red saddle with a back, a windscreen and handlebars.
    rim = np.array([(math.cos(q) * 0.52, -0.05 + math.sin(q) * 0.80) for q in np.arange(12) / 12 * TAU])
    line = np.array([(x, v, math.sqrt(max(float(blimp.radius(v)) ** 2 - x * x, 0)) + 0.05) for x, v in rim])
    parts.append(looped(line, 0.09, 3, "gold", GILT, (0, 0, 1)))
    parts.append(fan(line - (0, 0, 0.05), "wood", (0, -0.05, 0.98)).facing((0, 0, 1)).paint("#a8683e"))
    parts.append(box((0.52, 0.55, 0.16), "cloth", 0.0, (0, 0.10, 1.08), (0.05, 0, 0), bottom=False).paint("#ff5a5a"))
    back = [(-0.30, 0.0), (0.30, 0.0), (0.34, 0.42), (0.20, 0.60), (0.0, 0.66), (-0.20, 0.60), (-0.34, 0.42)]
    parts.append(slab(np.array(back), 0.12, "cloth", 0.0, 30).paint("#ff5a5a").moved((0, 0.52, 1.06), (-0.18, 0, 0)))
    parts.append(sweep([(-0.30, 0.46, 1.42), (-0.20, 0.44, 1.70), (0.0, 0.43, 1.77), (0.20, 0.44, 1.70), (0.30, 0.46, 1.42)], 0.05, 3, "gold", caps=(False, False)).paint(GILT))
    screen = np.stack([[(math.sin(q) * 0.46, -0.82 + 0.14 * (1 - math.cos(q)) + 0.18 * h, 1.18 + 0.44 * h * math.cos(q * 0.75)) for q in np.linspace(-1.15, 1.15, 6)] for h in (0.0, 1.0)])
    parts.append(lattice(screen, "petal", False, 180).facing((0, -1, 0)).paint("#5a86c0"))
    parts.append(sweep(screen[1], 0.035, 3, "gold", caps=(False, False)).paint(GILT))
    parts.append(sweep([(0, -0.62, 1.05), (0, -0.48, 1.40)], 0.035, 3, "gold", caps=(False, False)).paint(BRASS))
    parts.append(sweep([(-0.24, -0.40, 1.42), (0, -0.48, 1.40), (0.24, -0.40, 1.42)], 0.04, 4, "gold").paint(GILT))
    # The funnel, a little crooked, with embers inside.
    pipe = curve([(0, 1.18, 0.95), (0.02, 1.24, 1.35), (0.0, 1.38, 1.72)], 4)
    parts.append(sweep(pipe, [0.24, 0.20, 0.19, 0.23], 8, "metal", caps=(False, False)).paint(lambda p, n: ramp(p[:, 2], (0.9, SHADE), (1.3, SHINE), (1.7, STEEL))))
    top = Matrix.Translation(Vector(pipe[-1])) @ Matrix.Rotation(-0.36, 4, "X")
    parts.append(turned_shape([(0.21, -0.10), (0.30, 0.0), (0.24, 0.07), (0.19, -0.06)], 8, "gold", (BRONZE, GILT, GILT, BRONZE), 40).moved(matrix=top))
    parts.append(turned_shape([(0.195, -0.04), (0.0, 0.0)], 8, "glow", ("#a82a1e", "#ff8a3a"), 180).facing((0, 0, 1)).moved(matrix=top))
    # The gun: a horn under the nose, held by two straps.
    gun = [(0.0, 0.0), (0.15, 0.06), (0.14, 1.20), (0.34, 1.72), (0.15, 1.45), (0.0, 1.40)]
    parts.append(turned_shape(gun, 8, "gold", (BRONZE, BRASS, GILT, "#fff6d4", "#7a4a26", "#2a1420"), 40).moved((0, -1.30, -1.38), (np.pi / 2, 0, 0)))
    for v in (-1.55, -2.10):
        parts.append(beam((0.30, 0.10, 0.52), "gold", BRASS, 0.0, (0, v, -1.22)))
    for s in (-1, 1):  # runners for the feet
        parts.append(sweep(curve([(s * 0.75, -1.2, -0.85), (s * 0.98, -0.8, -1.42), (s * 0.98, 0.9, -1.42), (s * 0.80, 1.2, -0.75)], 5), 0.06, 3, "gold", caps=(False, False)).paint(BRASS))
    whole = as_material(as_material(as_material(merge(parts), "gold", "metal"), "cap", "cloth", "petal"), "window", "glow")
    obj = occlude(whole, 0.5, 0.5, 20).object("gunboat")
    child = occlude(screw(0.95, sides=7), 0.35, 0.3, 16).moved(rotation=(0, 0, np.pi)).object("gunboat_prop")
    child.location = (0, 3.95, 0)
    child.parent = obj
    return obj


if __name__ == "__main__":
    cave.run("hazards", ASSETS, 7, dict(zoom=1.2))

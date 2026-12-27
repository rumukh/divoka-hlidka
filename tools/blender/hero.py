"""The bats of the patrol and everything they can wear.

Exports public/models/hero.glb. Every top-level object is one part; its origin is its pivot. The bats
come from crew.py; hats are named `hat_*`, things for the neck `neck_*`. A part whose name ends with
`_turns` spins around its own upright axis.
Front is -Y, up is +Z (see docs/art-bible.md).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403
from crew import BATS, EYES as ALL_EYES, HEAD, NECK, build, pivot  # noqa: E402

reset()
PARTS = [obj for name in BATS for obj in build(name)] if "--gear" not in sys.argv else build("usak")
EYES = ALL_EYES["usak"]
# ------------------------------------------------------------------------------- wardrobe
# Hats are placed on the head; their pivot is the neck, like the head's.


def gear(obj, name, at=NECK):
    obj.name = obj.data.name = name
    PARTS.append(pivot(obj, at))


TOP = HEAD + Vector((0, -0.05, 0.4))


def on_top(objs, name, tilt=(0, 0, 0), offset=(0, 0, 0), scale=1.0):
    out = join(objs, name)
    out.matrix_basis = Matrix.LocRotScale(TOP + Vector(offset), Euler([math.radians(a) for a in tilt]), Vector((scale,) * 3))
    bake_transform(out)
    bake_ao(out, 0.6, 0.4, 24, ground=False)
    gear(out, name)
    return out


# Bow.
loops = []
for s in (1, -1):
    ring = []
    for i in range(13):
        a = i / 12 * 2 * math.pi
        ring.append((s * (0.13 - 0.13 * math.cos(a)), 0.0, 0.095 * math.sin(a) * (0.55 + 0.45 * (1 - math.cos(a)) / 2)))
    verts, faces = [], []
    for x, y, z in ring:
        verts += [(x, -0.05 - abs(x) * 0.12, z), (x, 0.05 + abs(x) * 0.12, z)]
    for i in range(12):
        a = i * 2
        faces.append((a, a + 1, a + 3, a + 2))
    loop = from_data("loop", verts, faces, "cloth")
    apply(loop, "SOLIDIFY", thickness=0.018, offset=0)
    apply(loop, "SUBSURF", levels=1)
    loops.append(loop)
    tail = from_data("tail", [(s * 0.01, -0.03, -0.02), (s * 0.01, 0.03, -0.02), (s * 0.15, 0.05, -0.19), (s * 0.09, -0.05, -0.2)], [(0, 1, 2, 3)], "cloth")
    apply(tail, "SOLIDIFY", thickness=0.018, offset=0)
    apply(tail, "SUBSURF", levels=2)
    loops.append(tail)
knot = sphere("knot", 0.052, (0, 0, 0), (1, 1.15, 1), 16, 12, "cloth")
bow_parts = loops + [knot]
for o in bow_parts:
    paint(o, lambda p, n, m: mix(srgb("#e63b7a"), srgb("#ff8fbd"), smoothstep(-0.12, 0.1, p.z)))
on_top(bow_parts, "hat_bow", (-14, 16, 0), (0.17, -0.02, 0.06), 1.25)

# Pilot goggles on the forehead.
g = []
for s in (1, -1):
    rim = lathe("rim", [(0.1, -0.035), (0.125, -0.03), (0.13, 0.01), (0.115, 0.045), (0.098, 0.04), (0.096, 0.0)], 26, "gold")
    rim.matrix_basis = Matrix.LocRotScale(Vector((s * 0.135, -0.33, -0.1)), Euler((math.radians(62), 0, math.radians(s * 14))), None)
    paint(rim, srgb("#d9a441"))
    glass = sphere("glass", 0.105, (0, 0, 0), (1, 1, 0.35), 24, 10, "glass")
    glass.matrix_basis = Matrix.LocRotScale(Vector((s * 0.135, -0.345, -0.092)), Euler((math.radians(62), 0, math.radians(s * 14))), None)
    paint(glass, lambda p, n, m: mix(srgb("#1b6f8f"), srgb("#7be7ff"), smoothstep(-0.06, 0.08, p.y)))
    g += [rim, glass]
strap_pts = []
for i in range(25):
    a = -0.62 + i / 24 * (math.pi * 2 - (math.pi - 1.24) - 0.0) if False else None
for s in (1, -1):
    pts = []
    for i in range(13):
        a = i / 12 * math.pi * 0.62 + 0.52
        pts.append((s * math.sin(a) * 0.475, -math.cos(a) * 0.445 + 0.05, -0.12 - 0.05 * math.sin(a * 0.8)))
    strap = tube("strap", pts, 0.028, 8, "cloth")
    paint(strap, srgb("#6b3a24"))
    g.append(strap)
bridge = tube("bridge", [(-0.05, -0.37, -0.09), (0, -0.375, -0.085), (0.05, -0.37, -0.09)], 0.018, 8, "gold")
paint(bridge, srgb("#d9a441"))
g.append(bridge)
on_top(g, "hat_goggles")

# Witch hat.
brim = lathe("brim", [(0.0, 0.0), (0.24, 0.0), (0.4, -0.012), (0.44, 0.0), (0.4, 0.014), (0.235, 0.03), (0.0, 0.03)], 36, "cloth", 0.08, 5)
cone_profile = [(0.245, 0.02), (0.225, 0.13), (0.17, 0.3), (0.115, 0.46), (0.06, 0.62), (0.012, 0.74)]
cone = lathe("cone", cone_profile, 28, "cloth", 0.1, 2)
for v in cone.data.vertices:
    t = v.co.z / 0.74
    v.co.x += 0.2 * t**2.6
    v.co.y += 0.12 * t**2.2
for o in (brim, cone):
    paint(o, lambda p, n, m: mix(srgb("#3b2a78"), srgb("#7a5bd0"), smoothstep(0.0, 0.8, p.z)))
band = lathe("band", [(0.25, 0.03), (0.253, 0.05), (0.247, 0.1), (0.238, 0.115)], 28, "cloth")
paint(band, srgb("#ff9e3d"))
star = []
for i in range(10):
    r = 0.085 if i % 2 == 0 else 0.036
    a = i * math.pi / 5 + math.pi / 2
    star.append((math.cos(a) * r, -0.262, 0.1 + math.sin(a) * r))
st = from_data("star", star, [tuple(range(10))], "glow", smooth=False)
apply(st, "SOLIDIFY", thickness=0.02, offset=0)
paint(st, srgb("#ffe27a"))
on_top([brim, cone, band, st], "hat_witch", (-9, 7, 0), (0.0, -0.02, 0.0), 1.05)

# Crown.
pts_outer, faces = [], []
n = 40
for i in range(n):
    a = i / n * 2 * math.pi
    spike = abs(((i / n * 5) % 1) - 0.5) * 2
    h = 0.09 + 0.13 * spike**1.6
    r = 0.2
    pts_outer += [(math.cos(a) * r, math.sin(a) * r, 0), (math.cos(a) * (r + 0.02 + 0.035 * spike), math.sin(a) * (r + 0.02 + 0.035 * spike), h)]
for i in range(n):
    a, b = i * 2, ((i + 1) % n) * 2
    faces.append((a, b, b + 1, a + 1))
crown = from_data("crown", pts_outer, faces, "gold")
apply(crown, "SOLIDIFY", thickness=0.022, offset=0)
apply(crown, "BEVEL", width=0.004, segments=2)
paint(crown, lambda p, n, m: mix(srgb("#c98a1c"), srgb("#ffe08a"), smoothstep(0, 0.22, p.z)))
gems = [crown]
for i in range(5):
    a = i / 5 * 2 * math.pi
    ball = sphere("ball", 0.026, (math.cos(a) * 0.255, math.sin(a) * 0.255, 0.235), mat="gold", segments=12, rings=8)
    paint(ball, srgb("#ffe9a8"))
    b = a + math.pi / 5
    jewel = sphere("jewel", 0.034, (math.cos(b) * 0.215, math.sin(b) * 0.215, 0.05), (1, 1, 1.2), 12, 8, "crystal")
    paint(jewel, srgb(["#ff4f7d", "#4fd0ff", "#8dff7a", "#c98dff", "#ffb84f"][i]))
    gems += [ball, jewel]
on_top(gems, "hat_crown", (-8, 6, 0), (0, -0.02, 0.0))

# Baseball cap, worn backwards a bit.
dome = sphere("dome", 0.36, (0, 0.03, -0.27), (1.06, 1.05, 0.98), 28, 18, "cloth")
bm = bmesh.new()
bm.from_mesh(dome.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.085], context="VERTS")
bm.to_mesh(dome.data)
bm.free()
apply(dome, "SOLIDIFY", thickness=0.02, offset=1)
paint(dome, lambda p, n, m: srgb("#ff5a4f") if (math.degrees(math.atan2(p.x, -p.y)) // 60) % 2 == 0 else srgb("#fff0dc"))
visor_v, visor_f = [], []
for j in range(6):
    for i in range(15):
        a = (i / 14 - 0.5) * 2.1
        r = 0.36 + 0.21 * j / 5 * math.cos(a * 0.72)
        visor_v.append((math.sin(a) * r * 0.98, -math.cos(a) * r + 0.03, -0.085 - 0.05 * (j / 5) ** 1.5 - 0.05 * a * a * (j / 5)))
for j in range(5):
    for i in range(14):
        a = j * 15 + i
        visor_f.append((a, a + 1, a + 16, a + 15))
visor = from_data("visor", visor_v, visor_f, "cloth")
apply(visor, "SOLIDIFY", thickness=0.02, offset=0)
paint(visor, srgb("#ff5a4f"))
button = sphere("button", 0.032, (0, 0.03, 0.095), (1, 1, 0.7), 12, 8, "cloth")
paint(button, srgb("#fff0dc"))
on_top([dome, visor, button], "hat_cap", (-6, 0, 12))

# Headphones.
hp = []
arc = [(math.sin(a) * 0.485, 0.0, math.cos(a) * 0.46 - 0.38) for a in [(-1 + 2 * i / 20) * 1.68 for i in range(21)]]
hb = tube("band", arc, 0.03, 10, "cloth")
paint(hb, srgb("#3a3f6b"))
hp.append(hb)
for s in (1, -1):
    cup = lathe("cup", [(0.0, -0.05), (0.1, -0.05), (0.135, -0.03), (0.14, 0.02), (0.11, 0.06), (0.0, 0.07)], 24, "metal")
    paint(cup, lambda p, n, m: mix(srgb("#17c3b2"), srgb("#8dfff0"), smoothstep(-0.02, 0.07, p.z)))
    cup.matrix_basis = Matrix.LocRotScale(Vector((s * 0.5, 0, -0.43)), Euler((0, math.radians(s * 90), 0)), None)
    disc = sphere("disc", 0.055, (0, 0, 0), (1, 1, 0.4), 16, 8, "glow")
    disc.matrix_basis = Matrix.LocRotScale(Vector((s * 0.568, 0, -0.43)), Euler((0, math.radians(s * 90), 0)), None)
    paint(disc, srgb("#ff7ad9"))
    hp += [cup, disc]
on_top(hp, "hat_headphones", (6, 0, 0))

# Flower wreath.
fl = []
rng = random.Random(3)
for i in range(13):
    a = i / 13 * 2 * math.pi
    c = Vector((math.sin(a) * 0.36, -math.cos(a) * 0.33 + 0.02, -0.07 + 0.02 * math.sin(i * 2.4)))
    out = Vector((c.x, c.y, 0.16)).normalized()
    q = Vector((0, 0, 1)).rotation_difference(out)
    color = srgb(["#ff8fbd", "#fff3b0", "#a98bff", "#8fd8ff"][i % 4])
    size = 0.052 + 0.014 * rng.random()
    for k in range(5):
        b = k / 5 * 2 * math.pi
        petal = sphere("petal", size, (0, 0, 0), (0.85, 0.62, 0.28), 10, 6, "petal")
        petal.matrix_basis = Matrix.LocRotScale(c + q @ Vector((math.cos(b) * size * 0.95, math.sin(b) * size * 0.95, 0)), q @ Euler((0, -0.35, b)).to_quaternion(), None)
        paint(petal, lambda p, n, m, color=color: color)
        fl.append(petal)
    core = sphere("core", size * 0.45, tuple(c + q @ Vector((0, 0, size * 0.25))), mat="glow", segments=10, rings=6)
    paint(core, srgb("#ffd54f"))
    fl.append(core)
    for k in (-1, 1):
        leaf = sphere("leaf", 0.06, (0, 0, 0), (1.25, 0.5, 0.14), 10, 6, "skin")
        leaf.matrix_basis = Matrix.LocRotScale(c + Vector((math.cos(a), math.sin(a), 0)) * 0.05 * k + Vector((0, 0, -0.012)), Euler((0.3 * k, 0.2, a + 0.5 * k)), None)
        paint(leaf, srgb("#5fae5b"))
        fl.append(leaf)
on_top(fl, "hat_wreath", (-7, 0, 0))

# Things around the neck lie in front of the chest and below the chin: that is where one looks.
def around_neck(a, wide, high, front, drop):
    """Point of a loop around the neck; a = 0 is the lowest point, in front of the chest."""
    k = (1 + math.cos(a)) / 2
    return (math.sin(a) * wide, -0.3 - front * k, 0.06 - math.cos(a) * high - drop * k * k)


# Scarf: a thick loop, a knot at the side and two ends hanging down in front.
def stripes(value):
    return srgb("#ffd54f") if int(value) % 2 == 0 else srgb("#f2503b")


ring = [around_neck(i / 36 * 2 * math.pi, 0.42, 0.4, 0.24, 0.05) for i in range(37)]
scarf = tube("scarf", ring, [0.105 + 0.012 * math.sin(i * 1.9) for i in range(37)], 14, "cloth", cap=False)
paint(scarf, lambda p, n, m: stripes((math.atan2(p.x, p.z) / math.pi + 1) * 8))
knot = sphere("knot", 0.115, (0.15, -0.6, -0.36), (1.05, 0.85, 1), 16, 12, "cloth")
paint(knot, srgb("#f2503b"))
ends = []
for lean, long in ((0.1, 0.42), (-0.05, 0.32)):
    pts = [(0.15 + lean * t, -0.62 - 0.05 * math.sin(t * 2.6), -0.38 - long * t) for t in [k / 8 for k in range(9)]]
    end = tube("end", pts, [0.05 + 0.03 * k / 8 for k in range(9)], 12, "cloth")
    for v in end.data.vertices:
        v.co.y = -0.62 + (v.co.y + 0.62) * 0.55
    paint(end, lambda p, n, m: stripes((p.z + 2) * 9))
    ends.append(end)
sc = join([scarf, knot, *ends], "neck_scarf")
gear(sc, "neck_scarf", (0, 0, 0))

# Bow tie, worn under the chin.
bt = []
for s in (1, -1):
    wing = sphere("wing", 0.1, (s * 0.11, 0, 0), (1.05, 0.42, 0.75), 16, 10, "cloth")
    for v in wing.data.vertices:
        k = smoothstep(0.0, 0.2, abs(v.co.x))
        v.co.z *= 0.45 + 0.9 * k
    paint(wing, lambda p, n, m: mix(srgb("#1fb6a8"), srgb("#9ffff0"), smoothstep(-0.08, 0.1, p.z)))
    bt.append(wing)
k = sphere("k", 0.045, (0, -0.01, 0), (1, 0.8, 1.1), 12, 8, "cloth")
paint(k, srgb("#178f84"))
bt.append(k)
b = join(bt, "neck_bowtie")
b.location = (0, -0.74, -0.31)
b.rotation_euler = (math.radians(-16), 0, 0)
b.scale = (1.5, 1.5, 1.5)
bake_transform(b)
gear(b, "neck_bowtie", (0, 0, 0))

# Medallion: a little moon on a cord.
cord = []
for i in range(25):
    a = i / 24 * 2 * math.pi
    cord.append(around_neck(a, 0.4, 0.38, 0.27, 0.06))
co = tube("cord", cord, 0.016, 8, "cloth", cap=False)
paint(co, srgb("#7a4a2b"))
disc = lathe("disc", [(0.0, -0.02), (0.1, -0.02), (0.115, 0.0), (0.1, 0.02), (0.0, 0.025)], 26, "gold")
disc.matrix_basis = Matrix.LocRotScale(Vector((0, -0.62, -0.45)), Euler((math.radians(74), 0, 0)), Vector((1.35,) * 3))
paint(disc, srgb("#e8b84a"))
moon = sphere("moon", 0.08, (0, -0.652, -0.457), (1, 0.4, 1), 16, 10, "glow")
paint(moon, srgb("#dfeaff"))
md = join([co, disc, moon], "neck_medal")
gear(md, "neck_medal", (0, 0, 0))

# Round glasses, for Babička Echo.
gl = []
for s in (1, -1):
    c = EYES[0 if s == 1 else 1] + Vector((s * 0.012, -0.15, 0.0))
    ringp = [(c.x + math.cos(a) * 0.185, c.y + 0.02 * abs(math.cos(a)), c.z + math.sin(a) * 0.185) for a in [i / 24 * 2 * math.pi for i in range(25)]]
    r = tube("ring", ringp, 0.014, 8, "gold", cap=False)
    paint(r, srgb("#e8b84a"))
    gl.append(r)
    arm = tube("arm", [(c.x + s * 0.18, c.y + 0.02, c.z + 0.02), (c.x + s * 0.26, c.y + 0.2, c.z + 0.05), (c.x + s * 0.27, c.y + 0.42, c.z + 0.06)], 0.012, 6, "gold")
    paint(arm, srgb("#e8b84a"))
    gl.append(arm)
br = tube("br", [(EYES[1].x + 0.17, EYES[0].y - 0.14, EYES[0].z + 0.03), (0, EYES[0].y - 0.165, EYES[0].z + 0.06), (EYES[0].x - 0.17, EYES[0].y - 0.14, EYES[0].z + 0.03)], 0.013, 8, "gold")
paint(br, srgb("#e8b84a"))
gl.append(br)
gg = join(gl, "face_glasses")
gear(gg, "face_glasses", NECK)

# ------------------------------------------------------------------------------- new things
# Rewards of the later flights.


def shade(low, high, a, b, axis=2):
    """Colour by height."""
    low, high = srgb(low), srgb(high)
    return lambda p, n, m: mix(low, high, smoothstep(a, b, p[axis]))


def arch(radius, height, base, around=1.0, steps=17, start=-0.5, end=0.5):
    """Points of an arch over a dome from front to back."""
    out = []
    for i in range(steps):
        a = math.pi * (start + (end - start) * i / (steps - 1))
        out.append((0, math.sin(a) * radius * around, base + math.cos(a) * height))
    return out


def dents(obj, places):
    """Pushes the surface in around some points: this has seen a lot."""
    for v in obj.data.vertices:
        for at, radius, deep in places:
            d = v.co - Vector(at)
            if d.length < radius:
                k = (1 - (d.length / radius) ** 2) ** 2
                flat = Vector((v.co.x, v.co.y, 0.3 * v.co.z))
                v.co -= flat.normalized() * deep * k
    obj.data.update()


# Miner's helmet with a lamp.
hm = []
dome = lathe("dome", [(0.4, -0.12), (0.468, -0.142), (0.482, -0.128), (0.47, -0.112), (0.408, -0.082), (0.4, -0.02), (0.368, 0.07), (0.29, 0.142), (0.16, 0.184), (0.0, 0.195)], 40, "skin")
for v in dome.data.vertices:
    v.co.y = v.co.y * 1.02 + 0.03 - (0.055 * smoothstep(-0.2, -0.45, v.co.y) if v.co.z < -0.09 else 0)
dents(dome, [((0.26, -0.2, 0.09), 0.13, 0.045), ((-0.3, 0.18, 0.05), 0.12, 0.04)])
paint(dome, shade("#d08a1e", "#ffc93f", -0.14, 0.12))
hm.append(dome)
for x in (-0.15, 0, 0.15):
    rib = tube("rib", [(x * (1 - 0.3 * abs(math.sin(a))), 0.03 + math.sin(a) * 0.4 * (1 - 1.1 * x * x), -0.03 + math.cos(a) * (0.222 - 1.1 * x * x)) for a in [(-0.45 + 0.9 * i / 14) * math.pi for i in range(15)]], [0.008 + 0.012 * math.sin(math.pi * i / 14) for i in range(15)], 8, "skin")
    paint(rib, shade("#e09a26", "#ffe07a", -0.1, 0.2))
    hm.append(rib)
plate = cube("plate", (0.17, 0.03, 0.15), (0, -0.39, 0.015), (math.radians(-16), 0, 0), 0.02, 2, "cloth")
paint(plate, srgb("#6b3a24"))
rim = lathe("rim", [(0.05, 0.0), (0.085, 0.0), (0.1, 0.03), (0.107, 0.08), (0.098, 0.095), (0.088, 0.085)], 26, "gold")
rim.matrix_basis = Matrix.LocRotScale(Vector((0, -0.4, 0.02)), Euler((math.radians(84), 0, 0)), None)
paint(rim, srgb("#ffd36b"))
bulb = sphere("bulb", 0.088, (0, -0.478, 0.012), (1, 0.42, 1), 20, 12, "glow")
paint(bulb, srgb("#ffe9b0"))
hm += [plate, rim, bulb]
on_top(hm, "hat_miner", (-3, 0, 0), (0, -0.015, 0.0))

# Sailor's cap with a pompon and two ribbons that wave behind.
hs = []
band = lathe("band", [(0.3, -0.13), (0.368, -0.13), (0.374, -0.124), (0.378, -0.12), (0.378, -0.108), (0.375, -0.104), (0.375, -0.062), (0.378, -0.058), (0.378, -0.046), (0.374, -0.04), (0.36, -0.03)], 40, "cloth")
paint(band, lambda p, n, m: srgb("#ffd36b") if -0.121 < p.z < -0.107 or -0.059 < p.z < -0.045 else srgb("#2f4fb0"))
crown_ = lathe("crown", [(0.36, -0.05), (0.42, -0.015), (0.485, 0.035), (0.492, 0.065), (0.45, 0.095), (0.3, 0.118), (0.0, 0.125)], 40, "cloth", 0.03, 8)
paint(crown_, shade("#cfd8f0", "#ffffff", -0.05, 0.08))
ball = ico("ball", 0.082, (0, 0, 0.165), (1, 1, 0.92), 4, "cloth")
displace(ball, 0.02, 16, 2, 3)
paint(ball, lambda p, n, m: mix(srgb("#b3202f"), srgb("#ff6a5a"), smoothstep(-0.6, 0.8, n.z)))
anchor = [
    tube("shaft", [(0, -0.386, -0.052), (0, -0.386, -0.112)], 0.0075, 7, "gold"),
    tube("arms", [(0.034 * math.sin(a), -0.386, -0.087 - 0.026 * math.cos(a)) for a in [(-0.5 + i / 8) * math.pi for i in range(9)]], [0.003 + 0.006 * math.sin(math.pi * i / 8) for i in range(9)], 7, "gold"),
    tube("bar", [(-0.02, -0.386, -0.064), (0.02, -0.386, -0.064)], 0.006, 7, "gold"),
]
for o in anchor:
    paint(o, srgb("#ffe08a"))
hs += [band, crown_, ball, *anchor]
for s in (1, -1):
    verts, faces = [], []
    for i in range(13):
        t = i / 12
        c = Vector((s * (0.05 + 0.1 * t), 0.35 + 0.44 * t, -0.075 - 0.05 * t - 0.035 * math.sin(t * 7 + s)))
        w = 0.042 + 0.014 * t
        verts += [c + Vector((-w, 0, 0.008 * math.sin(t * 5))), c + Vector((w, 0, -0.008 * math.sin(t * 5)))]
    verts[-1] += Vector((0, 0.03, 0))
    verts[-2] += Vector((0, -0.02, 0))
    for i in range(12):
        a = i * 2
        faces.append((a, a + 1, a + 3, a + 2))
    ribbon = from_data("ribbon", verts, faces, "cloth")
    apply(ribbon, "SOLIDIFY", thickness=0.012, offset=0)
    paint(ribbon, lambda p, n, m: srgb("#ffd36b") if 0.7 < p.y < 0.735 else mix(srgb("#1c2f74"), srgb("#3f5cc0"), smoothstep(0.35, 0.8, p.y)))
    hs.append(ribbon)
on_top(hs, "hat_sailor", (-5, 5, 0), (0, 0.0, 0.0))

# A knight's helmet. The visor is pushed up, the plume is as proud as that of Kapitán Kudla.
hk = []
dome = lathe("dome", [(0.4, -0.2), (0.425, -0.205), (0.432, -0.19), (0.415, -0.172), (0.41, -0.07), (0.378, 0.05), (0.3, 0.145), (0.18, 0.205), (0.07, 0.228), (0.0, 0.232)], 44, "metal")
for v in dome.data.vertices:
    # Open in front, longer behind.
    front = smoothstep(0.05, 0.34, -v.co.y)
    if v.co.z < -0.02:
        v.co.z += front * 0.1 * smoothstep(-0.02, -0.16, v.co.z) - 0.05 * smoothstep(0.1, 0.4, v.co.y) * smoothstep(-0.02, -0.16, v.co.z)
    v.co.y = v.co.y * 1.03 + 0.03
dents(dome, [((-0.3, 0.12, 0.08), 0.13, 0.05), ((0.2, 0.32, 0.0), 0.12, 0.04)])
paint(dome, shade("#8d9cbc", "#f2f6ff", -0.2, 0.18))
rim_line = []
for i in range(41):
    a = i / 40 * 2 * math.pi
    y = -math.cos(a) * 0.432
    front = smoothstep(0.05, 0.34, -y)
    rim_line.append((math.sin(a) * 0.43, y * 1.03 + 0.03, -0.196 + 0.1 * front - 0.05 * smoothstep(0.1, 0.4, y)))
trim = tube("trim", rim_line, 0.017, 8, "gold", cap=False)
paint(trim, srgb("#ffd36b"))
crest = tube("crest", [(p[0], p[1] + 0.03, p[2]) for p in arch(0.4, 0.232, 0.0, 1.03, 19, -0.36, 0.47)], [0.012 + 0.018 * math.sin(math.pi * i / 18) for i in range(19)], 8, "gold")
paint(crest, srgb("#ffd98a"))
hk += [dome, trim, crest]
# The visor is modelled closed, with a beak and slits, and then turned up around the bolts.
HINGE = Vector((0, 0.02, -0.06))
LIFT = Matrix.Translation(HINGE) @ Matrix.Rotation(math.radians(-50), 4, "X") @ Matrix.Translation(-HINGE)


def visor_point(a, z, out=0.0):
    """`a`: 0 = in front, `z`: height in the closed visor, -0.2 to 0.08."""
    beak = math.exp(-((a / 0.62) ** 2)) * (1 - (abs(z + 0.075) / 0.17) ** 1.4)
    r = 0.436 + 0.2 * max(0, beak) + out
    return LIFT @ Vector((math.sin(a) * r * 0.98, 0.03 - math.cos(a) * r, z))


nu, nv = 24, 10
grid = [visor_point((i / nu - 0.5) * 2.9, 0.075 - (0.27 * j / nv) * (1 - 0.35 * abs(i / nu * 2 - 1) ** 3)) for j in range(nv + 1) for i in range(nu + 1)]
visor = from_data("visor", grid, [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)], "metal")
apply(visor, "SOLIDIFY", thickness=0.02, offset=1)
paint(visor, lambda p, n, m: mix(srgb("#9aa8c6"), srgb("#ffffff"), smoothstep(-0.4, 0.7, n.z - 0.3 * n.y)))
hk.append(visor)
for level in (0.077, -0.193):
    edge = tube("edge", [visor_point((i / 26 - 0.5) * 2.86, level + (0.09 * abs(i / 13 - 1) ** 3 if level < 0 else 0), 0.004) for i in range(27)], 0.013, 7, "gold")
    paint(edge, srgb("#ffd36b"))
    hk.append(edge)
for s in (1, -1):
    # One slit for each eye, and holes to breathe.
    slit = tube("slit", [visor_point(s * (0.2 + 0.1 * i), 0.0 + 0.004 * i, 0.012) for i in range(7)], [0.006, 0.014, 0.016, 0.016, 0.016, 0.013, 0.005], 7, "mouth")
    paint(slit, srgb("#141a30"))
    hk.append(slit)
    for k, (a, z) in enumerate(((0.2, -0.07), (0.34, -0.075), (0.48, -0.08), (0.25, -0.115), (0.39, -0.12))):
        hole = sphere("hole", 0.0135, visor_point(s * a, z, 0.014), segments=8, rings=6, mat="mouth")
        paint(hole, srgb("#141a30"))
        hk.append(hole)
    bolt = lathe("bolt", [(0.0, -0.02), (0.052, -0.02), (0.056, 0.0), (0.045, 0.018), (0.02, 0.03), (0.0, 0.032)], 16, "gold")
    bolt.matrix_basis = Matrix.LocRotScale(Vector((s * 0.432, 0.02, -0.06)), Euler((0, math.radians(s * 90), 0)), None)
    paint(bolt, srgb("#ffe08a"))
    hk.append(bolt)
hk.append(plume("plume", [(0, 0.13, 0.2), (0, 0.15, 0.36), (0, 0.27, 0.5), (0, 0.46, 0.52), (0, 0.61, 0.4), (0, 0.65, 0.23), (0, 0.6, 0.12)], 0.17, ("#8f1230", "#ff4f6e"), 24, 7, seed=4))
socket = lathe("socket", [(0.05, -0.02), (0.046, 0.03), (0.036, 0.06), (0.04, 0.075)], 14, "gold")
socket.location = (0, 0.13, 0.2)
paint(socket, srgb("#ffd36b"))
hk.append(socket)
on_top(hk, "hat_knight", (-5, 0, 0), (0, 0.0, 0.01))
# Cap with a propeller that turns.
hp = []
dome = lathe("dome", [(0.37, -0.12), (0.392, -0.118), (0.392, -0.085), (0.378, -0.075), (0.362, 0.0), (0.31, 0.085), (0.2, 0.145), (0.08, 0.168), (0.0, 0.17)], 48, "cloth")
wheel = [srgb(c) for c in ("#ff4f4f", "#ffd23f", "#3f8bff", "#3fcf6a")]
paint(dome, lambda p, n, m: srgb("#ffffff") if p.z < -0.078 else mix(tuple(c * 0.75 for c in wheel[int((math.atan2(p.x, p.y) / (2 * math.pi) + 0.5) * 8) % 4]), wheel[int((math.atan2(p.x, p.y) / (2 * math.pi) + 0.5) * 8) % 4], smoothstep(-0.05, 0.15, p.z)))
hp.append(dome)
knob = lathe("knob", [(0.05, 0.155), (0.042, 0.19), (0.016, 0.2), (0.015, 0.27), (0.0, 0.272)], 16, "gold")
paint(knob, srgb("#ffd36b"))
hp.append(knob)
TILT = (-7, 9, 0)
on_top(hp, "hat_propeller", TILT, (0.01, 0.0, 0.0))
blades = []
for s, colour in ((1, ("#c21f33", "#ff6a5c")), (-1, ("#1f5fc2", "#6ab4ff"))):
    verts, faces = [], []
    for i in range(13):
        t = i / 12
        w = 0.058 * math.sin(math.pi * min(1, 0.12 + 0.88 * t) ** 0.8) ** 0.7 + 0.012
        pitch = 0.62 - 0.3 * t
        for u in (-1, -0.33, 0.33, 1):
            verts.append((s * (0.02 + 0.27 * t), s * u * w * math.cos(pitch), u * w * math.sin(pitch) + 0.012 * (1 - u * u)))
    for i in range(12):
        for j in range(3):
            a = i * 4 + j
            faces.append((a, a + 1, a + 5, a + 4))
    blade = from_data("blade", verts, faces, "cloth")
    apply(blade, "SOLIDIFY", thickness=0.014, offset=0)
    paint(blade, shade(colour[0], colour[1], -0.04, 0.04))
    blades.append(blade)
nut = sphere("nut", 0.034, (0, 0, 0.0), (1, 1, 0.9), 14, 10, "gold")
paint(nut, srgb("#ffe08a"))
turning = join([*blades, nut], "hat_propeller_turns")
bake_ao(turning, 0.4, 0.2, 16, ground=False)
at = Matrix.LocRotScale(TOP + Vector((0.01, 0, 0)), Euler([math.radians(a) for a in TILT]), None)
turning.location = at @ Vector((0, 0, 0.262))
turning.rotation_mode = "QUATERNION"
turning.rotation_quaternion = at.to_quaternion()
PARTS.append(turning)

# A toadstool.
hr = []
cap = lathe("cap", [(0.0, -0.055), (0.2, -0.06), (0.36, -0.1), (0.485, -0.155), (0.525, -0.15), (0.525, -0.11), (0.46, 0.0), (0.35, 0.1), (0.2, 0.165), (0.07, 0.185), (0.0, 0.187)], 44, "cap", 0.035, 6)
paint(cap, lambda p, n, m: mix(srgb("#fff0dc"), srgb("#c9a890"), 0.5 + 0.5 * math.sin(math.atan2(p.x, p.y) * 34)) if n.z < -0.25 else mix(srgb("#a8142a"), srgb("#ff4436"), smoothstep(-0.16, 0.14, p.z)))
hr.append(cap)
rng = random.Random(11)
spots = [(0.0, 0.05, 0.085), (0.24, -0.16, 0.072), (-0.22, -0.2, 0.062), (0.03, -0.37, 0.068), (0.36, 0.1, 0.062), (-0.37, 0.04, 0.07), (0.17, 0.3, 0.07), (-0.16, 0.28, 0.06), (0.4, -0.2, 0.044), (-0.4, -0.18, 0.05), (0.0, 0.44, 0.052), (-0.33, 0.29, 0.045), (0.34, 0.31, 0.045), (-0.2, -0.41, 0.045), (0.24, -0.4, 0.04)]
for x, y, r in spots:
    hit, at_, normal, _ = cap.ray_cast(Vector((x, y, 2)), Vector((0, 0, -1)))
    if not hit:
        continue
    dot = sphere("dot", r, (0, 0, 0), (1, 1, 0.3), 14, 8, "cap")
    dot.matrix_basis = Matrix.LocRotScale(at_ + normal * 0.002, Vector((0, 0, 1)).rotation_difference(normal), Vector((1 + rng.random() * 0.25, 1, 1)))
    paint(dot, srgb("#fff6ea"))
    hr.append(dot)
on_top(hr, "hat_mushroom", (-8, 8, 0), (0, 0.0, 0.015))

# A bell on a red ribbon.
loop = tube("loop", [around_neck(i / 36 * 2 * math.pi, 0.405, 0.385, 0.25, 0.05) for i in range(37)], 0.034, 10, "cloth", cap=False)
paint(loop, lambda p, n, m: mix(srgb("#a81f3a"), srgb("#ff5f73"), smoothstep(-0.7, 0.7, n.z - n.y)))
C = Vector((0, -0.655, -0.44))
bell = lathe("bell", [(0.0, -0.118), (0.05, -0.107), (0.094, -0.068), (0.113, -0.012), (0.124, 0.0), (0.113, 0.012), (0.1, 0.056), (0.06, 0.098), (0.022, 0.114), (0.0, 0.116)], 30, "gold")
bell.location = C
bake_transform(bell)
paint(bell, lambda p, n, m: mix(srgb("#c98a1c"), srgb("#ffe08a"), smoothstep(-0.12, 0.1, p.z - C.z)))
slot = cube("slot", (0.13, 0.02, 0.018), C + Vector((0, -0.088, -0.056)), (math.radians(-38), 0, 0), 0.006, 2, "mouth")
paint(slot, srgb("#3a1c08"))
pip = sphere("pip", 0.02, C + Vector((0, -0.082, -0.068)), segments=12, rings=8, mat="mouth")
paint(pip, srgb("#3a1c08"))
eyelet = tube("eyelet", [C + Vector((0.026 * math.cos(a), 0, 0.126 + 0.026 * math.sin(a))) for a in [i / 14 * 2 * math.pi for i in range(15)]], 0.009, 7, "gold", cap=False)
paint(eyelet, srgb("#ffd36b"))
ties = []
for s in (1, -1):
    tie = sphere("tie", 0.075, C + Vector((s * 0.085, -0.005, 0.165)), (1.15, 0.45, 0.72), 14, 10, "cloth")
    for v in tie.data.vertices:
        v.co.z = C.z + 0.165 + (v.co.z - C.z - 0.165) * (0.5 + 5.5 * min(0.12, abs(v.co.x)))
    paint(tie, lambda p, n, m: mix(srgb("#c22440"), srgb("#ff7a88"), smoothstep(-0.5, 0.8, n.z)))
    ties.append(tie)
middle = sphere("middle", 0.032, C + Vector((0, -0.012, 0.165)), segments=12, rings=8, mat="cloth")
paint(middle, srgb("#d92f4c"))
gear(join([loop, bell, slot, pip, eyelet, *ties, middle], "neck_bell"), "neck_bell", (0, 0, 0))

# A star that glows, in a golden frame on a fine chain.
chain = tube("chain", [around_neck(i / 40 * 2 * math.pi, 0.4, 0.38, 0.27, 0.05) for i in range(41)], [0.0125 + 0.0045 * (i % 2) for i in range(41)], 8, "gold", cap=False)
paint(chain, srgb("#ffd98a"))
C = Vector((0, -0.668, -0.44))


def star_points(r, y, waist=0.52):
    return [C + Vector((math.sin(i * math.pi / 5) * r * (1 if i % 2 == 0 else waist), y, math.cos(i * math.pi / 5) * r * (1 if i % 2 == 0 else waist))) for i in range(10)]


def pillow(name, r, deep, mat):
    """A star with a raised middle on both sides."""
    ring = star_points(r, 0)
    verts = [*ring, C + Vector((0, -deep, 0)), C + Vector((0, deep, 0))]
    faces = [(i, (i + 1) % 10, 10) for i in range(10)] + [((i + 1) % 10, i, 11) for i in range(10)]
    o = from_data(name, verts, faces, mat, smooth=False)
    apply(o, "BEVEL", width=0.008, segments=2)
    return shade_smooth(o, 40)


frame_ = pillow("frame", 0.162, 0.03, "gold")
paint(frame_, srgb("#ffcf5a"))
light = pillow("light", 0.118, 0.062, "glow")
paint(light, lambda p, n, m: mix(srgb("#ffd76a"), srgb("#fff6d0"), smoothstep(0.12, 0.0, (p - C).length)))
gear(join([chain, frame_, light], "neck_star"), "neck_star", (0, 0, 0))

# ---------------------------------------------------------------------------------- output

if __name__ == "__main__":
    tidy_uv(PARTS)
    export(os.path.join(CAPTURES, "gear.glb") if "--gear" in sys.argv else "hero.glb", PARTS)

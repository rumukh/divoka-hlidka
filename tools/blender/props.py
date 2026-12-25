"""Things the player meets all the time: stars, moonstones, moon rings, gates and the number lock.

Exports public/models/props.glb. Rings and gates face -Y (they are flown through along +Y), their
origin is the centre of the opening.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

reset()
OUT = []


def out(obj, name=None):
    if name:
        obj.name = obj.data.name = name
    OUT.append(obj)
    return obj


def around_y(obj, angle, radius=0.0, z_up=True):
    """Moves a part modelled at the top of a ring to `angle` (clockwise from the top, seen from -Y)."""
    obj.matrix_basis = Matrix.Rotation(angle, 4, "Y") @ Matrix.Translation((0, 0, radius))
    bake_transform(obj)
    return obj


def ring(name, radius, profile, segments=72, mat="gold", wave=None):
    """A ring in the XZ plane; profile = [(outwards, y), ...] closed cross-section."""
    verts, faces = [], []
    n = len(profile)
    for i in range(segments):
        a = i / segments * 2 * math.pi
        for r, y in profile:
            k = radius + r + (wave(a) if wave else 0)
            verts.append((math.sin(a) * k, y, math.cos(a) * k))
    for i in range(segments):
        for j in range(n):
            a, b = i * n + j, ((i + 1) % segments) * n + j
            c, d = i * n + (j + 1) % n, ((i + 1) % segments) * n + (j + 1) % n
            faces.append((a, b, d, c))
    obj = from_data(name, verts, faces, mat)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    return shade_smooth(obj, 50)


def crescent(name, radius, thick, mat, depth=0.3, puff=0.35):
    """A chunky crescent moon in the XZ plane, opening to the right."""
    outline = []
    n = 26
    for i in range(n + 1):
        a = math.radians(48 + i / n * 264)
        outline.append((math.cos(a) * radius, math.sin(a) * radius))
    inner_r = radius * (1 - thick * 0.42)
    cx = radius * thick * 0.78
    a0 = math.atan2(outline[-1][1], outline[-1][0] - cx)
    a1 = math.atan2(outline[0][1], outline[0][0] - cx)
    if a0 > 0:
        a0 -= 2 * math.pi
    a1 -= 2 * math.pi if a1 > 0 else 0
    r0 = math.hypot(outline[0][0] - cx, outline[0][1])
    for i in range(1, n):
        a = a0 + (a1 - a0) * i / n if a1 < a0 else a0 - (2 * math.pi - (a1 - a0)) * i / n
        outline.append((cx + math.cos(a) * r0, math.sin(a) * r0))
    mid = [(x, z) for x, z in outline]
    verts, faces = [], []
    m = len(mid)
    centre_pts = []
    for i in range(m):
        # Partner on the opposite edge, to find the ridge.
        x, z = mid[i]
        j = (m - i) % m
        x2, z2 = mid[j]
        centre_pts.append(((x + x2) / 2, (z + z2) / 2))
    for layer, (k, y) in enumerate(((0.0, 0.0), (puff, -depth * 0.8), (0.8, -depth))):
        for i in range(m):
            x, z = mid[i]
            gx, gz = centre_pts[i]
            verts.append((x + (gx - x) * k, y, z + (gz - z) * k))
    for layer, (k, y) in enumerate(((puff, depth * 0.8), (0.8, depth))):
        for i in range(m):
            x, z = mid[i]
            gx, gz = centre_pts[i]
            verts.append((x + (gx - x) * k, y, z + (gz - z) * k))
    for i in range(m):
        j = (i + 1) % m
        faces += [(i, j, m + j, m + i), (m + i, m + j, 2 * m + j, 2 * m + i)]
        faces += [(j, i, 3 * m + i, 3 * m + j), (3 * m + j, 3 * m + i, 4 * m + i, 4 * m + j)]
    half = m // 2
    for i in range(half):
        a, b = i, i + 1
        c, d = (m - i) % m, (m - i - 1) % m
        faces.append((2 * m + a, 2 * m + b, 2 * m + d, 2 * m + c))
        faces.append((4 * m + b, 4 * m + a, 4 * m + c, 4 * m + d))
    obj = from_data(name, verts, faces, mat)
    apply(obj, "WELD", merge_threshold=0.002)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def star(name, radius, depth, mat, points=5, inner=0.5, levels=1):
    verts = [(0, -depth, 0), (0, depth, 0)]
    n = points * 2
    for i in range(n):
        a = i / n * 2 * math.pi
        r = radius if i % 2 == 0 else radius * inner
        verts.append((math.sin(a) * r, 0, math.cos(a) * r))
    faces = []
    for i in range(n):
        a, b = 2 + i, 2 + (i + 1) % n
        faces += [(0, b, a), (1, a, b)]
    obj = from_data(name, verts, faces, mat)
    if levels:
        apply(obj, "BEVEL", width=radius * 0.07, segments=2, limit_method="NONE")
        apply(obj, "SMOOTH", factor=0.35, iterations=2)
        shade_smooth(obj)
    return obj


GOLD_D, GOLD_L = srgb("#b57a20"), srgb("#ffe7a6")


def gild(obj, low=-1.0, high=1.0):
    return paint(obj, lambda p, n, m: mix(GOLD_D, GOLD_L, smoothstep(-0.7, 0.8, 0.6 * n.z - 0.5 * n.y)))


# Collectible star.
s = star("star", 0.5, 0.2, "glow")
paint(s, lambda p, n, m: mix(srgb("#ffb02e"), srgb("#fff3b0"), smoothstep(-0.4, 0.5, p.z + 0.2)))
out(s)

# Moonstone: a crystal crescent hugging a little star, in a gold cap.
c = crescent("c", 0.86, 0.95, "crystal", 0.26)
paint(c, lambda p, n, m: mix(srgb("#6f8dff"), srgb("#e8f6ff"), smoothstep(-0.8, 0.8, p.z - 0.4 * n.y)))
shade_smooth(c, 32)
st = star("st", 0.3, 0.13, "glow")
paint(st, srgb("#fff0a8"))
st.location = (0.34, 0, 0.0)
cap = sphere("cap", 0.12, (-0.86, 0, 0), (0.7, 1.3, 1.3), 14, 10, "gold")
gild(cap)
out(join([c, st, cap], "moonstone"))

# Moon ring: a light hoop with crescents.
hoop = ring("hoop", 3.3, [(-0.09, 0), (0, -0.13), (0.12, -0.1), (0.17, 0), (0.12, 0.1), (0, 0.13)], 84, "gold", lambda a: 0.03 * math.sin(a * 16))
gild(hoop)
inlay = ring("inlay", 3.21, [(-0.05, -0.05), (0.03, -0.05), (0.03, 0.05), (-0.05, 0.05)], 72, "glow")
paint(inlay, srgb("#9fd8ff"))
parts = [hoop, inlay]
for k in range(8):
    a = k / 8 * 2 * math.pi
    if k % 2 == 0:
        cr = crescent("cr", 0.42, 0.95, "gold", 0.12)
        cr.rotation_euler = (0, math.radians(-90), 0)
        bake_transform(cr)
        gild(cr)
        parts.append(around_y(cr, a, 3.62))
    else:
        g = sphere("g", 0.17, (0, 0, 0), (1, 0.8, 1.35), 10, 8, "crystal")
        paint(g, srgb("#8fe3ff"))
        parts.append(around_y(g, a, 3.55))
out(join(parts, "moonring"))

# Gate of an answer: a carved ring with a crest, vines of gold and two little lamps.
frame = ring(
    "frame", 3.62,
    [(-0.2, -0.18), (-0.05, -0.42), (0.3, -0.46), (0.52, -0.3), (0.56, 0.0), (0.52, 0.3), (0.3, 0.46), (-0.05, 0.42), (-0.2, 0.18)],
    96, "stone", lambda a: 0.035 * math.sin(a * 24),
)
paint(frame, lambda p, n, m: mix(srgb("#6f6a9c"), srgb("#c9c4ea"), smoothstep(-0.6, 0.9, n.z - 0.4 * n.y)))
lip = ring("lip", 3.4, [(-0.08, -0.32), (0.05, -0.4), (0.12, -0.3), (0.12, 0.3), (0.05, 0.4), (-0.08, 0.32)], 96, "gold")
gild(lip)
parts = [frame, lip]
for k in range(12):
    a = (k + 0.5) / 12 * 2 * math.pi
    boss = sphere("boss", 0.16, (0, -0.44, 0), (1, 0.6, 1), 12, 8, "gold")
    gild(boss)
    parts.append(around_y(boss, a, 3.86))
crest = crescent("crest", 0.95, 1.0, "gold", 0.24)
crest.rotation_euler = (0, math.radians(-90), 0)
bake_transform(crest)
gild(crest)
crest.location = (0, 0, 4.95)
cs = star("cs", 0.5, 0.2, "glow")
paint(cs, srgb("#ffe89a"))
cs.location = (0, 0, 5.35)
parts += [crest, cs]
for side in (1, -1):
    for lift in (0, 1):
        a0 = math.radians(28 + 24 * lift)
        curl = []
        for i in range(15):
            t = i / 14
            a = a0 + 0.5 * t
            r = 4.05 + 0.55 * math.sin(t * 2.6) + 0.12 * lift
            spin = t * t * 4.2
            x, z = math.sin(a) * r, math.cos(a) * r
            x += 0.42 * t * math.sin(spin)
            z += 0.42 * t * (1 - math.cos(spin)) * 0.8
            curl.append((side * x, -0.05, z))
        v = tube("v", curl, [0.13 * (1 - 0.72 * i / 14) for i in range(15)], 8, "gold")
        gild(v)
        parts.append(v)
    lantern = lathe("lantern", [(0.0, -0.38), (0.16, -0.34), (0.26, -0.1), (0.24, 0.14), (0.12, 0.3), (0.0, 0.34)], 16, "glow")
    paint(lantern, lambda p, n, m: mix(srgb("#ff9e3d"), srgb("#ffe6a0"), smoothstep(-0.3, 0.3, p.z)))
    lantern.location = (side * 4.35, 0, -1.4)
    hook = tube("hook", [(side * 4.05, 0, -0.55), (side * 4.35, 0, -0.62), (side * 4.36, 0, -1.02)], 0.045, 7, "gold")
    gild(hook)
    top = lathe("top", [(0.2, 0.26), (0.25, 0.3), (0.1, 0.42), (0.0, 0.5)], 14, "gold")
    gild(top)
    top.location = lantern.location
    parts += [lantern, hook, top]
gate = join(parts, "gate")
box_uv(gate)
bake_ao(gate, 0.6, 0.6, 20, ground=False)
out(gate)

# The number lock: a round vault door with a moon and stars in relief.
R = 8.6
outer = ring(
    "outer", R,
    [(-0.55, -0.5), (0.1, -1.0), (1.0, -1.05), (1.7, -0.6), (1.8, 0.0), (1.7, 0.6), (1.0, 1.05), (0.1, 1.0), (-0.55, 0.5)],
    112, "stone", lambda a: 0.06 * math.sin(a * 28),
)
paint(outer, lambda p, n, m: mix(srgb("#57528a"), srgb("#bdb6e6"), smoothstep(-0.6, 0.9, n.z - 0.5 * n.y)))
rail = ring("rail", R - 0.5, [(-0.14, -0.62), (0.1, -0.78), (0.24, -0.62), (0.24, 0.62), (0.1, 0.78), (-0.14, 0.62)], 112, "gold")
gild(rail)
parts = [outer, rail]
for k in range(16):
    a = k / 16 * 2 * math.pi
    if k % 4 == 0:
        g = sphere("g", 0.5, (0, -1.0, 0), (1, 0.55, 1), 16, 10, "crystal")
        paint(g, srgb(["#7fd8ff", "#c79bff", "#7dffd0", "#ffb0dd"][k // 4]))
        parts.append(around_y(g, a, R + 0.75))
        collar = ring("collar", 0.56, [(-0.06, -0.05), (0.06, -0.1), (0.14, 0.0), (0.06, 0.1)], 24, "gold")
        gild(collar)
        collar.location = (0, -1.02, 0)
        bake_transform(collar)
        parts.append(around_y(collar, a, R + 0.75))
    else:
        st = star("st", 0.36, 0.16, "gold")
        gild(st)
        st.location = (0, -1.05, 0)
        bake_transform(st)
        parts.append(around_y(st, a, R + 0.75))
door = join(parts, "moongate")
box_uv(door)
bake_ao(door, 0.6, 1.0, 20, ground=False)
out(door)


def leaf(side):
    """Half of the door disc; side -1 = left as seen by the player."""
    verts, faces = [], []
    rings, seg = 9, 40
    rad = R - 0.62
    for j in range(rings + 1):
        r = rad * j / rings
        for i in range(seg + 1):
            a = i / seg * math.pi
            x, z = math.sin(a) * r, math.cos(a) * r
            y = -0.5 - 0.35 * (1 - (r / rad) ** 2) - 0.05 * math.cos(r * 2.4)
            verts.append((side * x, y, z))
    n = seg + 1
    for j in range(rings):
        for i in range(seg):
            a = j * n + i
            f = (a, a + 1, a + n + 1, a + n)
            faces.append(f if side < 0 else tuple(reversed(f)))
    o = from_data("leaf", verts, faces, "metal")
    apply(o, "WELD", merge_threshold=0.001)
    apply(o, "SOLIDIFY", thickness=0.7, offset=1)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    shade_smooth(o, 40)
    paint(o, lambda p, n_, m: mix(srgb("#2b2f66"), srgb("#5d66b8"), smoothstep(-6, 7, p.z) * 0.7 + 0.3 * smoothstep(0.2, -0.9, n_.y)))
    pieces = [o]
    for r in (2.7, 5.2, 7.3):
        arc = [(side * math.sin(a) * r, -0.9 + 0.35 * (r / rad) ** 2 - 0.03, math.cos(a) * r) for a in [0.02 + i / 30 * (math.pi - 0.04) for i in range(31)]]
        t = tube("arc", arc, 0.09, 7, "gold")
        gild(t)
        pieces.append(t)
    rng = random.Random(4 + side)
    for k in range(7):
        a = math.radians(18 + k * 24)
        r = 6.25
        st = star("st", 0.42 + 0.12 * (k % 2), 0.14, "gold" if k % 2 else "glow")
        paint(st, srgb("#ffe08a")) if k % 2 == 0 else gild(st)
        st.location = (side * math.sin(a) * r, -0.74, math.cos(a) * r)
        pieces.append(st)
    if side < 0:
        cr = crescent("cr", 1.65, 1.0, "gold", 0.24)
        gild(cr)
        cr.location = (-3.75, -0.86, 0.15)
        pieces.append(cr)
    else:
        for x, z, r in ((3.3, 0.9, 0.75), (4.35, -0.4, 0.5), (3.2, -1.3, 0.55)):
            st = star("st", r, 0.2, "gold")
            gild(st)
            st.location = (x, -0.86, z)
            pieces.append(st)
    half = join(pieces, "moongate_left" if side < 0 else "moongate_right")
    box_uv(half)
    bake_ao(half, 0.6, 0.6, 16, ground=False)
    half.parent = door
    return half


leaf(-1)
leaf(1)
# The lock in the middle: a dial with a glowing heart.
dial = lathe("dial", [(0.0, 0.0), (1.9, 0.0), (2.1, 0.12), (2.0, 0.34), (1.55, 0.42), (1.5, 0.3), (1.35, 0.3), (1.3, 0.5), (1.05, 0.56)], 48, "gold")
dial.rotation_euler = (math.radians(90), 0, 0)
bake_transform(dial)
gild(dial)
heart = sphere("heart", 1.06, (0, -0.42, 0), (1, 0.4, 1), 28, 16, "glow")
paint(heart, srgb("#bfe6ff"))
teeth = [dial, heart]
for k in range(20):
    a = k / 20 * 2 * math.pi
    t = cube("t", (0.3, 0.3, 0.34), (0, -0.16, 0), bevel=0.05, mat="gold")
    gild(t)
    teeth.append(around_y(t, a, 2.12))
lock = join(teeth, "moongate_lock")
bake_ao(lock, 0.5, 0.4, 14, ground=False)
lock.data.transform(Matrix.Translation((0, 0, 0)))
lock.location = (0, -0.95, 0)
lock.parent = door

if __name__ == "__main__":
    export("props.glb", OUT)
    if "--preview" in sys.argv:
        by = {o.name: o for o in OUT}
        preview("prop-moonstone", [by["moonstone"]], yaw=20, pitch=8, size=(500, 500), samples=20, ground=False)
        preview("prop-ring", [by["moonring"]], yaw=20, pitch=6, size=(600, 600), samples=20, ground=False)
        preview("prop-gate", [by["gate"]], yaw=16, pitch=4, size=(800, 800), samples=24, ground=False)
        preview("prop-moongate", [by["moongate"]], yaw=14, pitch=4, size=(900, 900), samples=24, ground=False)

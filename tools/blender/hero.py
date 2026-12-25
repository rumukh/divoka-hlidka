"""The hero: a young brown long-eared bat, and the things it can wear.

Exports public/models/hero.glb. Every top-level object is one part; its origin is its pivot.
The fur colours are chosen by the player, so vertex colours of `fur` and `ear` parts are masks:
    fur: R light belly, G dark marking, B fur length
    ear: R inner side, G rim, B height along the ear
Front is -Y, up is +Z (see docs/art-bible.md).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

reset()
PARTS = []

HEAD = Vector((0, -0.62, 0.2))
NECK = Vector((0, -0.36, 0.1))


def pivot(obj, at):
    """Moves the origin of a part to `at` (world), keeping the surface where it is."""
    bake_transform(obj)
    obj.data.transform(Matrix.Translation(-Vector(at)))
    obj.location = at
    return obj


def part(obj, name, at):
    obj.name = name
    obj.data.name = name
    pivot(obj, at)
    PARTS.append(obj)
    return obj


# ------------------------------------------------------------------------------------- fur

body = voxel_union(
    [
        sphere("b1", 0.34, (0, -0.02, 0.0), (1.02, 1.35, 0.98)),
        sphere("b2", 0.33, (0, -0.24, 0.02), (1.12, 1.0, 1.05)),
        sphere("b3", 0.25, (0, 0.33, -0.02), (0.95, 1.15, 0.9)),
        sphere("b4", 0.17, (0.23, -0.2, 0.08)),
        sphere("b5", 0.17, (-0.23, -0.2, 0.08)),
        sphere("b6", 0.13, (0.13, 0.47, -0.07), (1, 1.3, 1)),
        sphere("b7", 0.13, (-0.13, 0.47, -0.07), (1, 1.3, 1)),
    ],
    "body",
    voxel=0.022,
    smooth=14,
    mat="fur",
)
decimate(body, 3600)


def body_mask(p, n, m):
    belly = smoothstep(0.1, -0.75, n.z) * smoothstep(0.55, 0.2, p.y)
    back = smoothstep(0.55, 0.95, n.z) * smoothstep(-0.3, 0.1, p.y) * 0.7
    collar = smoothstep(-0.12, -0.32, p.y)
    length = 0.62 + 0.55 * collar - 0.25 * smoothstep(0.35, 0.6, p.y)
    return (max(belly, collar * 0.55 * smoothstep(0.9, -0.2, n.z)), back, length)


paint(body, body_mask)
part(body, "body", (0, 0, 0))

head = voxel_union(
    [
        sphere("h1", 0.43, HEAD, (1.08, 0.98, 0.95)),
        sphere("h2", 0.21, HEAD + Vector((0.245, -0.13, -0.11)), (1.05, 0.95, 0.88)),
        sphere("h3", 0.21, HEAD + Vector((-0.245, -0.13, -0.11)), (1.05, 0.95, 0.88)),
        sphere("h4", 0.165, HEAD + Vector((0, -0.36, -0.125)), (1.2, 0.95, 0.82)),
        sphere("h5", 0.19, HEAD + Vector((0.2, 0.02, 0.28)), (1.0, 0.8, 0.9)),
        sphere("h6", 0.19, HEAD + Vector((-0.2, 0.02, 0.28)), (1.0, 0.8, 0.9)),
        sphere("h7", 0.12, HEAD + Vector((0, -0.24, -0.3)), (1.5, 1.0, 0.8)),
    ],
    "head",
    voxel=0.02,
    smooth=12,
    mat="fur",
)

EYE_R = 0.168
EYES = [HEAD + Vector((s * 0.188, -0.265, 0.05)) for s in (1, -1)]
# Shallow sockets, so that the eyes sit in the head.
for v in head.data.vertices:
    for e in EYES:
        d = v.co - e
        if d.length < EYE_R * 1.12:
            v.co = e + d.normalized() * (EYE_R * 0.93)
head.data.update()
decimate(head, 4200)


def on_head(x, z, out):
    """Point on the front of the head at (x, z) relative to its centre, `out` in front of the skin."""
    hit, at, normal, _ = head.ray_cast(HEAD + Vector((x, -2, z)), Vector((0, 1, 0)))
    return at + normal * out if hit else HEAD + Vector((x, -0.5, z))


# The closed mouth: two soft arcs below the nose with the corners up.
SMILE = []
for i in range(33):
    t = i / 16 - 1
    k = abs(t)
    z = -0.176 - 0.034 * math.sin(math.pi * min(k / 0.66, 1)) + 0.05 * max(0, (k - 0.66) / 0.34) ** 1.2
    SMILE.append(on_head(t * 0.165, z, 0.004))


def head_mask(p, n, m):
    q = p - HEAD
    front = smoothstep(-0.12, -0.36, q.y)
    muzzle = smoothstep(0.32, 0.12, (q - Vector((0, -0.4, -0.15))).length)
    cheeks = smoothstep(0.3, 0.12, (Vector((abs(q.x), q.y, q.z)) - Vector((0.3, -0.24, -0.2))).length)
    near_eye = min((p - e).length for e in EYES)
    around = smoothstep(0.32, 0.17, near_eye)
    light = max(muzzle, 0.8 * cheeks, 0.75 * around * front, 0.6 * smoothstep(-0.1, -0.4, q.z))
    crown = smoothstep(0.45, 0.9, n.z) * smoothstep(-0.32, -0.05, q.y) * 0.75
    stripe = smoothstep(0.1, 0.02, abs(q.x)) * smoothstep(0.02, 0.25, q.z) * front * 0.8
    length = 0.58 + 0.75 * cheeks * smoothstep(0.17, 0.3, near_eye) + 0.35 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.8 * max(muzzle, around)
    # The tuft between the ears is simply long fur.
    length += 1.5 * smoothstep(0.2, 0.03, abs(q.x)) * smoothstep(0.24, 0.4, q.z) * smoothstep(0.2, -0.02, q.y)
    # Short hair around the mouth, so that the smile is never hidden.
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, min((p - s).length for s in SMILE))
    return (light, max(crown, stripe) * (1 - muzzle), max(0.06, length))


paint(head, head_mask)
part(head, "head", NECK)

# ------------------------------------------------------------------------------------ ears

EAR_H, EAR_W = 1.0, 0.265


def ear_width(v):
    return EAR_W * (1 - v**2.6) ** 0.8 * (0.72 + 1.25 * v * (1 - v))


def make_ear(side):
    nu, nv = 14, 26
    verts, faces, mask = [], [], []

    def point(u, v, layer):
        w = ear_width(v)
        cup = 0.15 * (1 - 0.45 * v) * (1 - u * u)
        x = u * w + side * (0.16 * v * v)
        y = cup - 0.02 - 0.1 * v * v + 0.17 * v**3
        ridges = 0.006 * math.sin(v * 52) * (1 - abs(u)) * smoothstep(0.98, 0.7, v)
        rim = (1 - u * u) ** 0.35 if abs(u) < 1 else 0
        thick = 0.026 * rim * (1 - 0.5 * v)
        y += thick if layer == 0 else -thick + ridges
        return Vector((x, y, v * EAR_H - 0.06))

    for layer in (0, 1):
        for j in range(nv + 1):
            v = j / nv
            for i in range(nu + 1):
                u = i / nu * 2 - 1
                verts.append(point(u, v, layer))
                mask.append((float(layer), smoothstep(0.72, 1.0, max(abs(u), v)), v))
    n = nu + 1
    size = n * (nv + 1)
    for layer in (0, 1):
        for j in range(nv):
            for i in range(nu):
                a = layer * size + j * n + i
                quad = (a, a + 1, a + n + 1, a + n)
                faces.append(tuple(reversed(quad)) if layer == 0 else quad)
    obj = from_data("ear", verts, faces, "ear")
    layer = obj.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for poly in obj.data.polygons:
        for li in poly.loop_indices:
            c = mask[obj.data.loops[li].vertex_index]
            layer.data[li].color = (*c, 1.0)
    apply(obj, "WELD", merge_threshold=0.0004)
    # The little lobe in front of the ear canal.
    tragus = tube("tragus", [(0.0, -0.05, -0.02), (side * 0.012, -0.085, 0.13), (side * 0.03, -0.1, 0.27)], [0.05, 0.038, 0.006], 10, "ear")
    apply(tragus, "SMOOTH", factor=0.3, iterations=2)
    paint(tragus, lambda p, n, m: (0.85, 0.3, 0.2))
    out = join([obj, tragus], "ear")
    return shade_smooth(out)


for side, tag in ((1, "l"), (-1, "r")):
    ear = make_ear(side)
    ear.matrix_basis = Matrix.LocRotScale(
        HEAD + Vector((side * 0.235, 0.03, 0.3)), Euler((math.radians(4), math.radians(side * 17), math.radians(side * 14))), None
    )
    bake_transform(ear)
    part(ear, f"ear_{tag}", HEAD + Vector((side * 0.235, 0.03, 0.3)))

# ------------------------------------------------------------------------------------ eyes

for side, tag, e in ((1, "l", EYES[0]), (-1, "r", EYES[1])):
    # The game shader draws iris and pupil from the object-space direction; -Y is the gaze.
    eye = sphere("eye", EYE_R, (0, 0, 0), segments=32, rings=24, mat="eye")
    paint(eye, (1, 1, 1))
    eye.location = e
    part(eye, f"eye_{tag}", e)
    # Upper lid: a cap that rotates around X to blink.
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=EYE_R * 1.06)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.004], context="VERTS")
    lid = from_bmesh("lid", bm, "fur")
    shade_smooth(lid)
    paint(lid, (0.35, 0.35, 0.0))
    lid.location = e
    part(lid, f"lid_{tag}", e)

# ------------------------------------------------------------------------- nose and mouth

nose = voxel_union(
    [
        sphere("n1", 0.052, (0.032, 0, 0.012), (1.1, 0.8, 0.85)),
        sphere("n2", 0.052, (-0.032, 0, 0.012), (1.1, 0.8, 0.85)),
        sphere("n3", 0.042, (0, 0.004, -0.028), (1.0, 0.8, 1.0)),
    ],
    "nose",
    voxel=0.008,
    smooth=5,
    mat="skin",
)
decimate(nose, 500)
paint(nose, lambda p, n, m: mix(srgb("#5a2f3f"), srgb("#c77b86"), smoothstep(-0.03, 0.05, p.z + 0.4 * max(0, n.z) * 0.05)))
nose.location = HEAD + Vector((0, -0.53, -0.055))
part(nose, "nose", HEAD + Vector((0, -0.36, -0.12)))

smile = tube("smile", SMILE, [0.0035 + 0.0065 * math.sin(math.pi * min(1, max(0, i / 32))) ** 0.6 for i in range(33)], 8, "mouth")
paint(smile, srgb("#3a1524"))
part(smile, "mouth_smile", HEAD + Vector((0, -0.36, -0.16)))

# The open mouth: a wide laugh with raised corners, a tongue and two tiny fangs.
W, UP, DOWN = 0.158, 0.03, 0.135
cavity = sphere("cavity", 1.0, (0, 0, 0), (1, 1, 1), 40, 28, "mouth")
for v in cavity.data.vertices:
    x, y, z = v.co
    v.co = Vector((x * W, y * 0.07, z * (UP if z > 0 else DOWN) + 1.5 * (x * W) ** 2))
cavity.data.update()
paint(cavity, lambda p, n, m: mix(srgb("#2a0c18"), srgb("#8a2b40"), smoothstep(-0.05, -0.02, p.y) * 0.6 + smoothstep(-0.02, -0.13, p.z) * 0.7))
tongue = voxel_union(
    [sphere("t1", 0.05, (0.026, -0.03, -0.078), (1.05, 0.72, 0.8)), sphere("t2", 0.05, (-0.026, -0.03, -0.078), (1.05, 0.72, 0.8))],
    "tongue",
    voxel=0.006,
    smooth=4,
    mat="skin",
)
decimate(tongue, 420)
paint(tongue, lambda p, n, m: mix(srgb("#d9536f"), srgb("#ff9aa9"), smoothstep(-0.12, -0.05, p.z)))
fangs = []
for s in (1, -1):
    fang = tube("fang", [(s * 0.078, -0.046, 0.03), (s * 0.077, -0.066, 0.0), (s * 0.073, -0.066, -0.034)], [0.0165, 0.0135, 0.002], 10, "tooth")
    paint(fang, srgb("#fff8ea"))
    fangs.append(fang)
mouth = join([cavity, tongue, *fangs], "mouth_open")
mouth.location = HEAD + Vector((0, -0.455, -0.19))
part(mouth, "mouth_open", HEAD + Vector((0, -0.4, -0.17)))
smile_fangs = []
for s in (1, -1):
    at = min(SMILE, key=lambda v: abs(v.x - s * 0.072))
    fang = tube("fang", [at + Vector(o) for o in [(0, 0.006, 0.01), (0, -0.006, -0.014), (-s * 0.003, 0.0, -0.04)]], [0.0125, 0.01, 0.0015], 10, "tooth")
    paint(fang, srgb("#fff8ea"))
    smile_fangs.append(fang)
sf = join(smile_fangs, "fangs")
part(sf, "fangs", HEAD + Vector((0, -0.36, -0.16)))
# ------------------------------------------------------------------------------------ feet

for side, tag in ((1, "l"), (-1, "r")):
    base = Vector((side * 0.14, 0.52, -0.1))
    pieces = [tube("leg", [base, base + Vector((side * 0.02, 0.09, -0.03)), base + Vector((side * 0.03, 0.17, -0.05))], [0.062, 0.045, 0.05], 10, "skin")]
    for k in range(3):
        a = (k - 1) * 0.42
        root = base + Vector((side * 0.03 + 0.03 * (k - 1), 0.18, -0.05))
        d = Vector((math.sin(a), math.cos(a), 0))
        toe = [root, root + d * 0.055 + Vector((0, 0, 0.012)), root + d * 0.1 + Vector((0, 0, -0.012))]
        pieces.append(tube("toe", toe, [0.03, 0.026, 0.02], 8, "skin"))
        claw = [root + d * 0.095 + Vector((0, 0, -0.008)), root + d * 0.13 + Vector((0, 0, -0.018)), root + d * 0.15 + Vector((0, 0, -0.05))]
        pieces.append(tube("claw", claw, [0.016, 0.011, 0.002], 6, "claw"))
    foot = join(pieces, "foot")
    paint(foot, srgb("#7d5563"))
    paint(foot, srgb("#2f2430"), only="claw")
    part(foot, f"foot_{tag}", base)

# ------------------------------------------------------------------------------- wardrobe
# Hats are placed on the head; their pivot is the neck, like the head's.

GEAR = []


def gear(obj, name, at=NECK):
    part(obj, name, at)
    GEAR.append(obj)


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

# ---------------------------------------------------------------------------------- output

if __name__ == "__main__":
    export("hero.glb", PARTS)
    if "--preview" in sys.argv:
        # Only for judging the shapes: give the masks plain colours.
        furm = material("fur")
        nodes, links = furm.node_tree.nodes, furm.node_tree.links
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        for l in list(bsdf.inputs["Base Color"].links):
            links.remove(l)
        bsdf.inputs["Base Color"].default_value = (0.35, 0.22, 0.3, 1)
        eyem = material("eye")
        b2 = next(n for n in eyem.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        for l in list(b2.inputs["Base Color"].links):
            eyem.node_tree.links.remove(l)
        b2.inputs["Base Color"].default_value = (0.02, 0.01, 0.03, 1)
        base = [p for p in PARTS if p not in GEAR and p.name != "mouth_open"]
        preview("hero-front", base, yaw=18, pitch=6, size=(800, 800), night=False, samples=24, ground=False)
        preview("hero-back", base, yaw=160, pitch=24, size=(800, 800), night=False, samples=24, ground=False)

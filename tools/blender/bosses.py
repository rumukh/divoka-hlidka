"""The big captains at the ends of the first three chapters: Bodec the miner, Šplouch the diver, Kudla the knight.

Exports public/models/bosses.glb. Each of them is a root mesh (the trunk) with child parts whose origins
are their pivots; the game moves them by name (src/view/foes.ts):

    <who>_head with _lids, _brow_l, _brow_r, _tash and _nose, _belly, _arm_a (right hand, holds the tool),
    _arm_b, _legs, _wing_l, _wing_r, _wing2_l, _wing2_r
    bodec_helmet and the empty bodec_lamp on the head; splouch_helmet, splouch_ring;
    kudla_helmet with _visor (turns up around its bolts) and _plume on the head; kudla_armour, kudla_cape

Front is -Y, up is +Z; their right hand is at -X.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403
from bugs import abdomen, bug_eye, child, film_wing  # noqa: E402

VIOLET, VIOLET_D, LID = srgb("#9a63c4"), srgb("#4d2a78"), srgb("#a56fd0")
GOLD, GOLD_D, GOLD_L = srgb("#ffd36b"), srgb("#b57a1e"), srgb("#ffe39a")
GLOVE, GLOVE_D = srgb("#d9d2dc"), srgb("#8f82a8")


# ------------------------------------------------------------------------------------ helpers


def thin(obj, count):
    """Fewer triangles for a finished part; colours and occlusion stay."""
    apply(obj, "DECIMATE", ratio=min(1.0, count / triangles(obj)))
    return obj


def ramp(low, high, a, b, axis=2):
    """Colour by height."""
    return lambda p, n, m: mix(low, high, smoothstep(a, b, p[axis]))


def tint_faces(obj, color):
    """Every face gets one clean colour: f(index of the face, middle, normal) -> RGB."""
    mesh = obj.data
    layer = mesh.color_attributes.get(COLOR) or mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for poly in mesh.polygons:
        c = color(poly.index, poly.center, poly.normal)
        for li in poly.loop_indices:
            layer.data[li].color = (*c, 1.0)
    return obj


def loft(name, rows, segments, mat, cap=True):
    """Ovals on top of each other: rows of (z, half width, half depth, y). Faces are numbered row by row."""
    verts, faces = [], []
    for z, rx, ry, y in rows:
        for s in range(segments):
            a = 2 * math.pi * s / segments
            verts.append((math.sin(a) * rx, y - math.cos(a) * ry, z))
    for i in range(len(rows) - 1):
        for s in range(segments):
            a, b = i * segments + s, i * segments + (s + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    if cap:
        faces.append(tuple(reversed(range(segments))))
        faces.append(tuple(range((len(rows) - 1) * segments, len(rows) * segments)))
    return from_data(name, verts, faces, mat)


def hoop(name, profile, segments, mat):
    """Rotates a closed outline [(radius, z), ...] around Z: a ring that is open in the middle."""
    n = len(profile)
    verts = [(math.cos(a) * r, math.sin(a) * r, z) for r, z in profile for a in [2 * math.pi * s / segments for s in range(segments)]]
    faces = [(i * segments + s, i * segments + (s + 1) % segments, ((i + 1) % n) * segments + (s + 1) % segments, ((i + 1) % n) * segments + s) for i in range(n) for s in range(segments)]
    return shade_smooth(from_data(name, verts, faces, mat), 60)


def between(rows, z):
    """Half width, half depth and y of a loft at a height."""
    for (z0, *a), (z1, *b) in zip(rows, rows[1:]):
        if min(z0, z1) <= z <= max(z0, z1):
            t = (z - z0) / (z1 - z0) if z1 != z0 else 0
            return [u + (v - u) * t for u, v in zip(a, b)]
    return list(rows[0][1:]) if abs(z - rows[0][0]) < abs(z - rows[-1][0]) else list(rows[-1][1:])


def turned(z_axis, x_hint):
    """Rotation whose Z looks along `z_axis` and whose X comes as near to `x_hint` as possible."""
    z = Vector(z_axis).normalized()
    x = Vector(x_hint)
    x = (x - z * x.dot(z)).normalized()
    return Matrix((x, z.cross(x), z)).transposed().to_4x4()


def rounded(name, points, radii, segments=8, mat="cloth", levels=0):
    """A smooth tube through a few points."""
    n = (len(points) - 1) * 2
    at = lambda i: i * (len(radii) - 1) / n  # noqa: E731
    line = [curve(points, i / n) for i in range(n + 1)]
    thick = [radii[int(at(i))] + (radii[min(int(at(i)) + 1, len(radii) - 1)] - radii[int(at(i))]) * (at(i) % 1) for i in range(n + 1)]
    o = tube(name, line, thick, segments, mat)
    if levels:
        apply(o, "SUBSURF", levels=levels)
    return shade_smooth(o, 70)


def hand(at, matrix, parts, size=1.0):
    """Puts a hand modelled around the origin into place, white glove included."""
    out = join(parts, "hand")
    out.matrix_basis = Matrix.Translation(Vector(at)) @ matrix @ Matrix.Scale(size, 4)
    bake_transform(out)
    paint(out, lambda p, n, m: mix(GLOVE_D, GLOVE, smoothstep(-0.9, 0.5, n.z - 0.6 * n.y)))
    return out


def cuff():
    ring = lathe("cuff", [(0.075, -0.24), (0.115, -0.245), (0.13, -0.215), (0.12, -0.185), (0.085, -0.17), (0.07, -0.12)], 14, "cloth")
    return ring


def fist(at, axis, wrist, handle=0.045, size=1.0):
    """A hand closed around a handle that runs along `axis` through `at`; the arm comes from `wrist`."""
    r = handle + 0.042
    parts = [cuff(), sphere("palm", 0.13, (0.0, 0.0, -0.075), (1.12, 0.92, 0.85), 14, 9, "cloth")]
    for k in range(3):
        x = (k - 1) * 0.088
        loop = [(x, math.sin(math.radians(a)) * r * 1.06, -math.cos(math.radians(a)) * r) for a in (20, 70, 120, 170, 220, 262)]
        parts.append(rounded("finger", loop, [0.046, 0.05, 0.051, 0.05, 0.045, 0.03], 7))
    thumb = [(x, math.sin(math.radians(a)) * (r + d), -math.cos(math.radians(a)) * (r + d)) for a, x, d in ((335, 0.03, 0.02), (290, 0.05, 0.05), (245, 0.045, 0.065), (212, 0.02, 0.06))]
    parts.append(rounded("thumb", thumb, [0.05, 0.053, 0.05, 0.034], 7))
    return hand(at, turned(Vector(at) - Vector(wrist), axis), parts, size)


def palm(at, fingers, thumb, size=1.0, spread=0.3, curl=0.0):
    """An open hand: `fingers` = where they point, `thumb` = the side of the thumb. The palm looks to thumb x fingers."""
    parts = [cuff(), sphere("palm", 0.135, (0, 0, -0.03), (1.08, 0.6, 1.0), 14, 9, "cloth")]
    for k in range(3):
        a = (k - 1) * spread
        x = (k - 1) * 0.085
        long = (0.24, 0.28, 0.23)[k]
        d = Vector((math.sin(a), 0, math.cos(a)))
        line = [Vector((x, 0, 0.05)) + d * long * t + Vector((0, curl * t * t * long, 0)) for t in (0, 0.35, 0.7, 1.0)]
        parts.append(rounded("finger", line, [0.05, 0.052, 0.05, 0.034], 7))
    parts.append(rounded("thumb", [(0.08, 0, -0.05), (0.15, 0.01, 0.0), (0.205, 0.015, 0.07), (0.225, 0.02, 0.125)], [0.052, 0.054, 0.05, 0.032], 7))
    return hand(at, turned(fingers, thumb), parts, size)


def limb(points, radii, colour=None, mat="skin", segments=10, levels=0):
    o = rounded("limb", points, radii, segments, mat, levels)
    paint(o, colour or (lambda p, n, m: mix(VIOLET_D, VIOLET, 0.35 + 0.4 * n.z - 0.2 * n.y)))
    return o


def tuft(points, width, height, count, colors, seed=0, thin=0.34, wild=0.12, start=0.16):
    """Thick hair combed along `points`: many tapered strands that meet at the end."""
    rng = random.Random(seed)
    dark, light = srgb(colors[0]), srgb(colors[1])
    out = []
    for i in range(count):
        a = i * 2.399963 + rng.random() * 0.4
        r = math.sqrt((i + 0.5) / count)
        ox, oy = math.cos(a) * r * width, math.sin(a) * r * height
        t0, t1 = start * rng.random() * r, 1.0 - 0.28 * rng.random() * r
        line = []
        for k in range(8):
            t = t0 + (t1 - t0) * k / 7
            c = curve(points, t)
            along = (curve(points, min(1, t + 0.02)) - curve(points, max(0, t - 0.02))).normalized()
            side = along.cross(Vector((0, 1, 0))).normalized()
            full = math.sin(math.pi * min(1, 0.22 + 0.78 * t)) ** 0.7
            line.append(c + side * ox * full + Vector((0, 1, 0)) * oy * full + Vector((rng.random() - 0.5, rng.random() - 0.5, rng.random() - 0.5)) * wild * width * t)
        thick = thin * (width + height) * 0.5 * (0.8 + 0.5 * rng.random())
        strand = tube("strand", line, [thick * f for f in (0.45, 0.9, 1.05, 1.06, 0.98, 0.8, 0.48, 0.03)], 5, "skin")
        shine = 0.25 + 0.6 * rng.random()
        paint(strand, lambda p, n, m, shine=shine: mix(dark, light, shine + 0.32 * n.z - 0.1))
        out.append(strand)
    return join(out, "tuft")


def upper_lids(eyes, radius, tilt, down=18, cut=0.12, colour=LID):
    """Both upper lids in one part. `tilt` > 0: angry, < 0: sad or bored."""
    parts = []
    for c in eyes:
        s = 1 if c.x > 0 else -1
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=radius * 1.075)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < radius * cut], context="VERTS")
        cap = from_bmesh("lid", bm, "skin")
        apply(cap, "SOLIDIFY", thickness=radius * 0.075, offset=-1)
        shade_smooth(cap)
        paint(cap, lambda p, n, m: mix(VIOLET_D, colour, 0.45 + 0.55 * n.z))
        cap.matrix_basis = Matrix.LocRotScale(c, Euler((math.radians(down), math.radians(-s * tilt), 0)), None)
        bake_transform(cap)
        parts.append(cap)
    return join(parts, "lids")


def lower_lids(eyes, radius, height=-0.55, tilt=0):
    parts = []
    for c in eyes:
        s = 1 if c.x > 0 else -1
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=radius * 1.05)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > radius * height], context="VERTS")
        cap = from_bmesh("lid", bm, "skin")
        shade_smooth(cap)
        paint(cap, lambda p, n, m: mix(VIOLET_D, VIOLET, 0.6))
        cap.matrix_basis = Matrix.LocRotScale(c, Euler((math.radians(-14), math.radians(-s * tilt), 0)), None)
        bake_transform(cap)
        parts.append(cap)
    return parts


def needle(head, long=1.0, ring=0.095):
    """The family nose: a golden needle with a little ball, so that nobody gets hurt."""
    line = [head + Vector(p) for p in ((0, -0.4, -0.02), (0, -0.5, -0.05), (0, -0.5 - 0.3 * long, -0.13), (0, -0.5 - 0.62 * long, -0.25), (0, -0.5 - 0.84 * long, -0.35))]
    nose = rounded("nose", line, [ring * 1.05, ring, ring * 0.5, ring * 0.34, ring * 0.3], 12, "gold")
    paint(nose, lambda p, n, m: mix(GOLD_L, GOLD_D, smoothstep(-0.5, -1.4, p.y) * 0.7))
    ball = sphere("ball", ring * 0.86, tuple(line[-1] + Vector((0, -0.045, -0.02))), segments=12, rings=8, mat="gold")
    paint(ball, GOLD)
    return join([nose, ball], "nose"), line[0]


def belly_of(root, name, light="#f3e2c4", dark="#5a3478", size=1.0):
    """The mosquito in the officer: a striped behind."""
    k = size
    belly = abdomen("belly", [(0, 0.08, -0.4), (0, 0.32, -0.76), (0, 0.72, -1.14), (0, 1.22, -1.32), (0, 1.68, -1.18)], [0.3 * k, 0.5 * k, 0.5 * k, 0.32 * k, 0.03], srgb(dark), srgb(light), srgb("#ff4a5e"), 6, 20, 5)
    bake_ao(belly, 0.35, 0.5, 12, ground=False)
    child(belly, f"{name}_belly", (0, 0.05, -0.36), root)


def wings_of(root, name, at=(0.2, 0.36, 0.36)):
    x, y, z = at
    for s, side in ((1, "l"), (-1, "r")):
        w = film_wing("w", 2.15, 0.92, (s * x, y, z), (s * 1.0, 0.35, 0.42), side=s, bend=0.1)
        child(w, f"{name}_wing_{side}", (s * x, y, z), root)
        w2 = film_wing("w", 1.6, 0.7, (s * x, y + 0.03, z - 0.18), (s * 1.0, 0.5, -0.12), side=s, bend=0.1)
        child(w2, f"{name}_wing2_{side}", (s * x, y + 0.03, z - 0.18), root)


def hang(obj, name, at, parent, parent_at):
    """Attaches a part to a part: `at` and `parent_at` are places in the space of the whole figure."""
    child(obj, name, at, parent)
    obj.location = Vector(at) - Vector(parent_at)
    return obj


def rivets(places, normal, radius=0.03, mat="gold", colour=GOLD):
    out = []
    for p in places:
        n = normal(Vector(p)) if callable(normal) else Vector(normal)
        r = sphere("rivet", radius, (0, 0, 0), (1, 1, 0.62), 8, 4, mat)
        r.matrix_basis = Matrix.LocRotScale(Vector(p), Vector((0, 0, 1)).rotation_difference(n), None)
        paint(r, colour)
        out.append(r)
    return out


def dent(obj, places):
    for v in obj.data.vertices:
        for at, radius, deep in places:
            d = v.co - Vector(at)
            if d.length < radius:
                v.co -= v.normal * deep * (1 - (d.length / radius) ** 2) ** 2
    obj.data.update()
    return obj


def shoe(at, s, colour, sole, shaft=None, size=1.0, toe=None, turn=12):
    """A round boot; `at` is the ankle."""
    body = voxel_union(
        [sphere("a", 0.15, (0, -0.13, -0.07), (1.05, 1.35, 0.82)), sphere("b", 0.13, (0, 0.06, -0.05), (1, 1.1, 0.95)), sphere("c", 0.115, (0, 0.03, 0.07), (1, 1, 1.35))],
        "boot", voxel=0.022, smooth=5, mat="skin",
    )
    decimate(body, 420)
    paint(body, lambda p, n, m: mix(tuple(c * 0.55 for c in colour), colour, smoothstep(-0.7, 0.8, n.z)))
    parts = [body]
    under = loft("sole", [(-0.215, 0.13, 0.26, -0.07), (-0.205, 0.15, 0.285, -0.075), (-0.155, 0.15, 0.285, -0.075), (-0.145, 0.13, 0.26, -0.07)], 20, "skin")
    paint(under, sole)
    parts.append(under)
    if toe:
        cap = sphere("toe", 0.155, (0, -0.155, -0.068), (1.06, 1.34, 0.82), 16, 12, "metal")
        bm = bmesh.new()
        bm.from_mesh(cap.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > -0.19 or v.co.z < -0.15], context="VERTS")
        bm.to_mesh(cap.data)
        bm.free()
        paint(cap, toe)
        parts.append(cap)
    if shaft:
        roll = lathe("roll", [(0.1, 0.12), (0.145, 0.125), (0.155, 0.16), (0.14, 0.195), (0.1, 0.2)], 16, "skin")
        roll.location = (0, 0.03, 0)
        paint(roll, shaft)
        parts.append(roll)
    boot = join(parts, "boot")
    boot.matrix_basis = Matrix.LocRotScale(Vector(at), Euler((math.radians(14), 0, math.radians(s * turn))), Vector((size,) * 3))
    bake_transform(boot)
    return boot


# -------------------------------------------------------------------------------------- Bodec


def bodec():
    red, red_d, coal = srgb("#c23a2a"), srgb("#6d1a16"), srgb("#2a0c10")
    rows = [(z, *k) for z, *k in [
        (-0.62, 0.34, 0.3, 0.02), (-0.56, 0.42, 0.37, 0.02), (-0.46, 0.49, 0.44, 0.01), (-0.36, 0.53, 0.48, 0.0), (-0.26, 0.55, 0.5, -0.01), (-0.16, 0.555, 0.505, -0.01),
        (-0.06, 0.55, 0.5, -0.01), (0.04, 0.54, 0.48, 0.0), (0.14, 0.525, 0.455, 0.0), (0.24, 0.5, 0.42, 0.0), (0.34, 0.45, 0.37, 0.0), (0.43, 0.36, 0.3, 0.0), (0.5, 0.26, 0.23, 0.0), (0.56, 0.2, 0.19, 0.0),
    ]]
    count = 36

    def plaid(i, j):
        """A checked shirt: `i` along the thread, `j` across it."""
        a, b = i % 4 == 0, j % 4 == 0
        c = coal if a and b else red_d if a or b else red
        return mix(c, srgb("#e8a060"), 0.55) if (i % 8 == 2) != (j % 8 == 2) and not (a or b) else c

    trunk = loft("trunk", rows, count, "cloth")
    tint_faces(trunk, lambda k, p, n: plaid(k % count, k // count))
    parts = [trunk]
    collar = []
    for s in (1, -1):
        flap = from_data("flap", [(s * 0.02, -0.255, 0.5), (s * 0.05, -0.36, 0.36), (s * 0.24, -0.31, 0.38), (s * 0.27, -0.1, 0.55), (s * 0.2, -0.13, 0.62), (s * 0.12, -0.22, 0.6)], [(0, 1, 2, 5), (5, 2, 3, 4)] if s > 0 else [(5, 2, 1, 0), (4, 3, 2, 5)], "cloth")
        apply(flap, "SOLIDIFY", thickness=0.03, offset=0)
        apply(flap, "SUBSURF", levels=1)
        paint(flap, lambda p, n, m: mix(red_d, red, 0.75))
        collar.append(flap)
    parts += collar
    # Leather apron with a bib, a pocket and brass buckles.
    leather, leather_d = srgb("#8a5a36"), srgb("#3b2217")
    verts, faces = [], []
    nu, nv = 18, 20
    for j in range(nv + 1):
        z = 0.36 - 1.38 * j / nv
        waist = smoothstep(0.12, -0.16, z)
        wide = math.radians(34 + 46 * waist)
        rx, ry, y = between(rows, max(z, -0.3))
        out = 0.035 + 0.2 * smoothstep(-0.25, -1.0, z)
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            a = u * wide * (1 - 0.3 * smoothstep(-0.3, -1.05, z))
            fold = 0.022 * math.sin(u * 9) * smoothstep(-0.3, -1.0, z)
            verts.append((math.sin(a) * (rx + out), y - math.cos(a) * (ry + out + fold), z + 0.05 * u * u * smoothstep(-0.8, -1.02, z)))
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            faces.append((a, a + nu + 1, a + nu + 2, a + 1))
    apron = from_data("apron", verts, faces, "cloth")
    apply(apron, "SOLIDIFY", thickness=0.035, offset=1)

    def worn(p, n, m):
        soot = smoothstep(0.15, 0.55, fbm(p, 3, 3.2, 5)) * 0.75
        edge = smoothstep(0.31, 0.35, p.z) + smoothstep(-0.95, -1.0, p.z)
        return mix(mix(mix(leather_d, leather, 0.35 + 0.65 * smoothstep(-1.0, 0.3, p.z)), srgb("#b98a5a"), min(1, edge) * 0.5), srgb("#1c1214"), soot)

    paint(apron, worn)
    pocket = []
    for j in range(5):
        for i in range(9):
            u = i / 8 * 2 - 1
            z = -0.2 - 0.26 * j / 4
            rx, ry, y = between(rows, z)
            a = u * 0.42
            pocket.append((math.sin(a) * (rx + 0.08), y - math.cos(a) * (ry + 0.085 + 0.02 * smoothstep(-0.25, -1.0, z)), z - 0.02 * (1 - u * u) * (j / 4)))
    pk = from_data("pocket", pocket, [(j * 9 + i, (j + 1) * 9 + i, (j + 1) * 9 + i + 1, j * 9 + i + 1) for j in range(4) for i in range(8)], "cloth")
    apply(pk, "SOLIDIFY", thickness=0.03, offset=1)
    paint(pk, lambda p, n, m: mix(leather_d, srgb("#a06c42"), 0.4 + 0.6 * smoothstep(-0.46, -0.2, p.z)))
    parts += [apron, pk]
    # A stub of chalk and a carrot look out of the pocket.
    carrot = tube("carrot", [(0.1, -0.62, -0.28), (0.11, -0.63, -0.12), (0.115, -0.63, -0.06)], [0.045, 0.055, 0.035], 10, "skin")
    paint(carrot, srgb("#ff8a2a"))
    leaves = [tube("leaf", [(0.115, -0.63, -0.07), (0.115 + dx, -0.64, 0.02), (0.115 + 1.7 * dx, -0.66, 0.08 - abs(dx))], [0.014, 0.018, 0.004], 5, "skin") for dx in (-0.05, 0.0, 0.05)]
    for leaf in leaves:
        paint(leaf, srgb("#5fbf4a"))
    chalk = tube("chalk", [(-0.12, -0.62, -0.28), (-0.13, -0.63, -0.1)], 0.03, 8, "cloth")
    paint(chalk, srgb("#eef2ff"))
    parts += [carrot, *leaves, chalk]
    for s in (1, -1):
        strap = tube("strap", [(s * 0.23, -0.45, 0.33), (s * 0.27, -0.36, 0.46), (s * 0.27, -0.1, 0.57), (s * 0.24, 0.2, 0.5), (s * 0.12, 0.43, 0.2)], [0.055] * 5, 8, "cloth")
        apply(strap, "SUBSURF", levels=1)
        for v in strap.data.vertices:
            v.co.z -= 0.02 * smoothstep(0.02, 0.06, abs(v.co.x - s * 0.25))
        paint(strap, ramp(leather_d, leather, 0.2, 0.6))
        buckle = tube("buckle", [(s * 0.25 + 0.07 * x, -0.475 + 0.03 * z, 0.38 + 0.075 * z) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.017, 7, "gold")
        paint(buckle, GOLD)
        button = sphere("button", 0.05, (s * 0.235, -0.49, 0.27), (1, 0.55, 1), 14, 8, "gold")
        paint(button, GOLD_L)
        parts += [strap, buckle, button]
    # Short rolled-up sleeves.
    for s in (1, -1):
        line = [(s * 0.32, 0.0, 0.32), (s * 0.44, 0.0, 0.3), (s * 0.54, -0.01, 0.22), (s * 0.62, -0.02, 0.12), (s * 0.67, -0.03, 0.03)]
        sleeve = tube("sleeve", [curve(line, i / 8) for i in range(9)], [0.21, 0.225, 0.225, 0.215, 0.205, 0.195, 0.19, 0.185, 0.18], 20, "cloth")
        tint_faces(sleeve, lambda k, p, n: plaid(k % 20 + 1, k // 20 + 1) if k < 160 else red_d)
        end = curve(line, 1.0)
        along = (curve(line, 1.0) - curve(line, 0.9)).normalized()
        roll = lathe("roll", [(0.13, -0.05), (0.2, -0.055), (0.222, -0.02), (0.222, 0.02), (0.2, 0.05), (0.13, 0.045)], 20, "cloth")
        roll.matrix_basis = Matrix.LocRotScale(end, Vector((0, 0, 1)).rotation_difference(along), None)
        tint_faces(roll, lambda k, p, n: mix(red, srgb("#e06a50"), 0.5) if (k % 20) % 4 else red_d)
        parts += [sleeve, roll]
    root = join(parts, "bodec")
    bake_ao(root, 0.6, 0.5, 20, ground=False)
    belly_of(root, "bodec")

    # Head: a stubborn jaw and a low forehead.
    H = Vector((0, -0.05, 1.1))
    skull = voxel_union(
        [
            sphere("a", 0.46, H, (1.02, 0.95, 0.94)), sphere("b", 0.33, H + Vector((0, -0.08, -0.3)), (1.2, 0.98, 0.78)), sphere("c", 0.2, H + Vector((0.22, -0.25, 0.2)), (1.1, 1, 0.9)),
            sphere("d", 0.2, H + Vector((-0.22, -0.25, 0.2)), (1.1, 1, 0.9)), sphere("e", 0.15, H + Vector((0, -0.4, -0.02))), sphere("f", 0.2, (0, 0, 0.6), (1, 1, 1.4)),
        ],
        "skull", voxel=0.028, smooth=8, mat="skin",
    )
    decimate(skull, 1500)
    paint(skull, lambda p, n, m: mix(mix(VIOLET_D, VIOLET, smoothstep(0.55, 1.45, p.z + 0.25 * n.z)), srgb("#241433"), 0.55 * smoothstep(0.2, 0.55, fbm(p, 3, 3.0, 2)) * smoothstep(1.3, 0.8, p.z)))
    eyes = [H + Vector((s * 0.205, -0.36, 0.1)) for s in (1, -1)]
    head = [skull, *lower_lids(eyes, 0.2, -0.5, 8)]
    for c in eyes:
        head += bug_eye(tuple(c), 0.2, srgb("#ff8a1f"), (-0.12 * (1 if c.x > 0 else -1), -1, -0.06), None, 0, 0.3, (20, 14))
    for s in (1, -1):
        ear = tube("feeler", [H + Vector((s * 0.4, 0.05, 0.22)), H + Vector((s * 0.66, 0.0, 0.34)), H + Vector((s * 0.8, -0.05, 0.2))], [0.035, 0.026, 0.014], 7, "skin")
        apply(ear, "SUBSURF", levels=1)
        paint(ear, VIOLET_D)
        knob = sphere("knob", 0.045, tuple(H + Vector((s * 0.8, -0.05, 0.18))), segments=12, rings=8, mat="skin")
        paint(knob, VIOLET_D)
        head += [ear, knob]
    neck = Vector((0, 0, 0.62))
    top = join(head, "head")
    bake_ao(top, 0.5, 0.35, 18, ground=False)
    child(top, "bodec_head", neck, root)
    hang(upper_lids(eyes, 0.2, 20, 8, 0.24), "bodec_lids", (0, eyes[0].y, eyes[0].z), top, neck)
    nose, at = needle(H + Vector((0, -0.03, 0.02)), 0.95)
    hang(nose, "bodec_nose", at, top, neck)
    for s, side in ((1, "l"), (-1, "r")):
        brow = tuft([eyes[0].lerp(eyes[1], 0.5) + Vector(o) for o in ((s * 0.05, -0.2, 0.12), (s * 0.17, -0.225, 0.19), (s * 0.3, -0.19, 0.245), (s * 0.42, -0.1, 0.245))], 0.055, 0.05, 10, ("#48434c", "#aaa4aa"), 3 + s, 0.52, 0.6)
        hang(brow, f"bodec_brow_{side}", eyes[0].lerp(eyes[1], 0.5) + Vector((s * 0.22, -0.2, 0.19)), top, neck)
    halves = []
    for s in (1, -1):
        halves.append(tuft([H + Vector(o) for o in ((s * 0.0, -0.46, -0.16), (s * 0.15, -0.54, -0.15), (s * 0.33, -0.52, -0.21), (s * 0.48, -0.45, -0.36), (s * 0.54, -0.41, -0.55), (s * 0.51, -0.42, -0.69))], 0.14, 0.11, 22, ("#4c474e", "#b4aeb2"), 9 + s, 0.4, 0.4))
    tash = join(halves, "tash")
    # Coal dust in the hair.
    layer = tash.data.color_attributes[COLOR]
    dust = [smoothstep(0.15, 0.6, fbm(v.co, 3, 4.0, 8)) * 0.6 for v in tash.data.vertices]
    for poly in tash.data.polygons:
        for li in poly.loop_indices:
            c = layer.data[li].color
            layer.data[li].color = (*mix(c[:3], srgb("#2b2630"), dust[tash.data.loops[li].vertex_index]), 1.0)
    bake_ao(tash, 0.45, 0.2, 14, ground=False)
    hang(tash, "bodec_tash", H + Vector((0, -0.45, -0.14)), top, neck)

    # The helmet with its lamp.
    ochre, ochre_d = srgb("#f0a830"), srgb("#8a5212")
    C = H + Vector((0, 0.06, 0.33))
    dome = lathe("dome", [(0.45, -0.02), (0.56, -0.055), (0.585, -0.035), (0.565, -0.01), (0.485, 0.03), (0.475, 0.1), (0.44, 0.24), (0.35, 0.37), (0.2, 0.445), (0.0, 0.462)], 40, "metal")
    for v in dome.data.vertices:
        if v.co.z < 0.03:
            v.co.y -= 0.06 * smoothstep(-0.2, -0.55, v.co.y)
    dent(dome, [((0.24, -0.25, 0.36), 0.17, 0.07), ((-0.4, -0.1, 0.22), 0.15, 0.05), ((0.3, 0.3, 0.25), 0.18, 0.06)])

    def battered(p, n, m):
        dirt = smoothstep(0.05, 0.5, fbm(p, 4, 4.5, 3)) * 0.65
        return mix(mix(ochre_d, ochre, smoothstep(-0.05, 0.4, p.z + 0.12 * n.z)), srgb("#4a2f1a"), dirt)

    paint(dome, battered)
    bits = [dome]
    rib = tube("rib", [(0, math.sin(a) * 0.485, 0.02 + math.cos(a) * 0.455) for a in [math.radians(-80 + 160 * i / 20) for i in range(21)]], [0.045] * 21, 8, "metal")
    for v in rib.data.vertices:
        v.co.x *= 1.35
    paint(rib, lambda p, n, m: mix(ochre_d, srgb("#ffc85a"), smoothstep(0.0, 0.45, p.z)))
    bits.append(rib)
    for s in (1, -1):
        side_rib = tube("rib", [(s * (0.27 - 0.05 * abs(math.sin(a))), math.sin(a) * 0.42, 0.0 + math.cos(a) * 0.4) for a in [math.radians(-72 + 144 * i / 16) for i in range(17)]], [0.022] * 17, 7, "metal")
        paint(side_rib, lambda p, n, m: mix(ochre_d, ochre, smoothstep(0.0, 0.4, p.z)))
        bits.append(side_rib)
    bits += rivets([(math.sin(a) * 0.49, -math.cos(a) * 0.49, 0.055) for a in [i / 12 * 2 * math.pi + 0.26 for i in range(12)]], lambda p: Vector((p.x, p.y, 0.1)), 0.026)
    tilt = Euler((math.radians(72), 0, 0))
    L = Vector((0, -0.52, 0.2))
    foot = sphere("foot", 0.14, tuple(L + Vector((0, 0.1, 0.0))), (1.1, 0.6, 1.15), 16, 10, "cloth")
    paint(foot, srgb("#4b2a1c"))
    rim = lathe("rim", [(0.09, -0.05), (0.17, -0.05), (0.19, 0.0), (0.205, 0.1), (0.2, 0.135), (0.175, 0.14), (0.165, 0.115)], 32, "gold")
    rim.matrix_basis = Matrix.LocRotScale(L, tilt, None)
    paint(rim, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.5 + 0.5 * n.z))
    lens = sphere("lens", 0.17, (0, 0, 0), (1, 1, 0.42), 24, 14, "glow")
    lens.matrix_basis = Matrix.LocRotScale(L + tilt.to_matrix() @ Vector((0, 0, 0.1)), tilt, None)
    lens_at = L + tilt.to_matrix() @ Vector((0, 0, 0.15))
    paint(lens, lambda p, n, m: mix(srgb("#ffc45a"), srgb("#fff6d8"), smoothstep(0.17, 0.05, (p - lens_at).length)))
    bits += [foot, rim, lens]
    helmet = join(bits, "helmet")
    helmet.matrix_basis = Matrix.LocRotScale(C, Euler((math.radians(-13), math.radians(-5), 0)), None)
    bake_transform(helmet)
    bake_ao(helmet, 0.45, 0.35, 18, ground=False)
    thin(helmet, 2100)
    hang(helmet, "bodec_helmet", C + Vector((0, 0, 0.1)), top, neck)
    lamp = link(bpy.data.objects.new("bodec_lamp", None))
    lamp.parent = helmet
    lamp.location = L + tilt.to_matrix() @ Vector((0, 0, 0.16)) - Vector((0, 0, 0.1))

    # Right arm: the pickaxe over the shoulder.
    B, T = Vector((-0.52, -0.74, -0.34)), Vector((-1.12, -0.02, 1.38))
    d = (T - B).normalized()
    G = B.lerp(T, 0.3)
    wrist = G + Vector((-0.06, 0.13, -0.15))
    handle = tube("handle", [B.lerp(T, t) for t in (0, 0.04, 0.3, 0.6, 0.9, 1.0, 1.05)], [0.05, 0.062, 0.046, 0.045, 0.052, 0.06, 0.05], 12, "wood")
    paint(handle, lambda p, n, m: mix(srgb("#7a4a26"), srgb("#c08a52"), 0.5 + 0.5 * fbm(p, 3, 6.0, 1)))
    axis = Vector((0.95, -0.25, 0.32))
    axis = (axis - d * axis.dot(d)).normalized()
    blade_line = [T + axis * x * 0.74 - d * 0.34 * x * x for x in [i / 8 - 1 for i in range(17)]]
    blade = tube("blade", blade_line, [0.008, 0.026, 0.042, 0.055, 0.066, 0.074, 0.08, 0.088, 0.095, 0.088, 0.08, 0.074, 0.07, 0.066, 0.062, 0.058, 0.03], 8, "metal")
    flat = d.cross(axis)
    for v in blade.data.vertices:
        x = (v.co - T).dot(axis) / 0.74
        if x > 0.45:  # one end is a chisel
            c = T + axis * x * 0.74 - d * 0.34 * x * x
            q = v.co - c
            v.co = c + flat * q.dot(flat) * (1 + 1.1 * (x - 0.45)) + d * q.dot(d) * (1 - 0.95 * (x - 0.45) / 0.55) + axis * q.dot(axis)
    paint(blade, lambda p, n, m: mix(srgb("#59606e"), srgb("#e6ecf8"), smoothstep(0.3, 0.98, abs((p - T).dot(axis)) / 0.74) * 0.9 + 0.12 * fbm(p, 3, 7.0, 4)))
    socket = tube("socket", [T - d * 0.11, T + d * 0.12], 0.1, 10, "metal")
    paint(socket, srgb("#6d7483"))
    arm = limb([(-0.5, -0.0, 0.16), (-0.74, 0.0, -0.06), (-0.86, -0.1, -0.12), wrist + Vector((0.01, 0.06, -0.07)), wrist], [0.12, 0.105, 0.1, 0.085, 0.08])
    a = join([arm, handle, blade, socket, fist(G, d, wrist, 0.047, 1.12)], "arm")
    bake_ao(a, 0.4, 0.3, 12, ground=False)
    child(a, "bodec_arm_a", (-0.44, 0, 0.26), root)
    # Left arm: a fist to shake.
    at, wrist = Vector((0.98, -0.5, 0.34)), Vector((0.98, -0.36, 0.16))
    arm = limb([(0.5, -0.0, 0.16), (0.76, -0.02, -0.06), (0.92, -0.12, -0.06), (0.98, -0.28, 0.06), wrist], [0.12, 0.105, 0.1, 0.085, 0.08])
    b = join([arm, fist(at, (1, 0.25, 0.1), wrist, 0.02, 1.15)], "arm")
    bake_ao(b, 0.4, 0.3, 12, ground=False)
    child(b, "bodec_arm_b", (0.44, 0, 0.26), root)

    # Legs in heavy boots.
    legs = []
    for s in (1, -1):
        trousers = limb([(s * 0.2, 0.02, -0.5), (s * 0.32, -0.08, -0.82), (s * 0.3, 0.06, -1.14), (s * 0.31, 0.04, -1.3)], [0.2, 0.17, 0.14, 0.13], lambda p, n, m: mix(srgb("#2c3350"), srgb("#5a6690"), 0.5 + 0.4 * n.z - 0.25 * n.y), "cloth", 12)
        legs += [trousers, shoe((s * 0.31, 0.0, -1.42), s, srgb("#6a4630"), srgb("#1f1518"), srgb("#8a5c3c"), 1.22, srgb("#b9c2d2"))]
    l = join(legs, "legs")
    bake_ao(l, 0.45, 0.4, 14, ground=False)
    child(l, "bodec_legs", (0, 0.02, -0.5), root)
    wings_of(root, "bodec")
    return root


# ------------------------------------------------------------------------------------- Šplouch


def splouch():
    navy, white = srgb("#2a4fb8"), srgb("#fbf7ee")
    rows = [
        (-0.78, 0.36, 0.33, 0.02), (-0.7, 0.44, 0.39, 0.02), (-0.61, 0.48, 0.43, 0.02), (-0.52, 0.5, 0.45, 0.01), (-0.43, 0.5, 0.455, 0.0), (-0.34, 0.495, 0.45, 0.0), (-0.25, 0.485, 0.44, 0.0),
        (-0.16, 0.475, 0.425, 0.0), (-0.07, 0.465, 0.41, 0.0), (0.02, 0.46, 0.4, 0.0), (0.11, 0.455, 0.385, 0.0), (0.2, 0.44, 0.36, 0.0), (0.29, 0.4, 0.33, 0.0), (0.38, 0.33, 0.28, 0.0), (0.46, 0.24, 0.22, 0.0), (0.56, 0.2, 0.2, 0.0),
    ]
    count = 36
    trunk = loft("trunk", rows, count, "cloth")

    def suit(k, p, n):
        row, s = k // count, k % count
        side_open = abs(math.sin((s + 0.5) / count * 2 * math.pi)) > 0.6
        if row >= 14 or (row >= 11 and side_open) or (row >= 12 and abs(math.sin((s + 0.5) / count * 2 * math.pi)) < 0.36):
            return VIOLET
        return navy if row % 2 == 0 else white

    tint_faces(trunk, suit)
    root = trunk
    root.name = root.data.name = "splouch"
    bake_ao(root, 0.55, 0.5, 20, ground=False)
    belly_of(root, "splouch")

    brass, brass_d, brass_l = srgb("#e8a83c"), srgb("#7a4a14"), srgb("#ffe0a0")
    H = Vector((0, -0.06, 1.16))
    # The face in the window.
    skull = voxel_union(
        [
            sphere("a", 0.45, H, (1.0, 0.9, 0.96)), sphere("b", 0.27, H + Vector((0.17, -0.14, -0.2)), (1.05, 0.95, 0.9)), sphere("c", 0.27, H + Vector((-0.17, -0.14, -0.2)), (1.05, 0.95, 0.9)),
            sphere("d", 0.13, H + Vector((0, -0.38, -0.02))), sphere("e", 0.17, (0, 0, 0.66), (1, 1, 1.3)), sphere("f", 0.18, H + Vector((0.2, -0.24, 0.22))), sphere("g", 0.18, H + Vector((-0.2, -0.24, 0.22))),
        ],
        "skull", voxel=0.028, smooth=8, mat="skin",
    )
    decimate(skull, 1300)
    paint(skull, lambda p, n, m: mix(mix(VIOLET_D, VIOLET, smoothstep(0.6, 1.4, p.z + 0.3 * n.z)), srgb("#ff7fa8"), 0.45 * smoothstep(0.2, 0.06, (Vector((abs(p.x), p.y, p.z)) - (H + Vector((0.27, -0.36, -0.13)))).length)))
    eyes = [H + Vector((s * 0.19, -0.335, 0.13)) for s in (1, -1)]
    face = [skull, *lower_lids(eyes, 0.19, -0.72)]
    for k, c in enumerate(eyes):
        face += bug_eye(tuple(c), 0.19, srgb("#ff8a1f"), (-0.06 * (1 if c.x > 0 else -1), -1, 0.04), None, 0, 0.32 if k else 0.36, (20, 14))
    cavity = sphere("cavity", 1.0, (0, 0, 0), (0.19, 0.09, 0.115), 28, 18, "mouth")
    for v in cavity.data.vertices:
        v.co.z = v.co.z * (0.45 if v.co.z > 0 else 1.15) + 1.5 * v.co.x**2
    cavity.location = H + Vector((0, -0.375, -0.235))
    bake_transform(cavity)
    paint(cavity, srgb("#5a1626"))
    tongue = sphere("tongue", 0.095, tuple(H + Vector((0, -0.42, -0.325))), (1.15, 0.6, 0.55), 16, 10, "skin")
    paint(tongue, srgb("#ff6f80"))
    teeth = from_data("teeth", [(x, -0.468 + 1.6 * x * x, z + 1.5 * x * x) for x in [i / 6 * 0.13 for i in range(-6, 7)] for z in (-0.19, -0.245)], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(12)], "tooth")
    teeth.location = (0, H.y + 0.01, H.z)
    apply(teeth, "SOLIDIFY", thickness=0.03, offset=0)
    paint(teeth, srgb("#fffaf0"))
    face += [cavity, tongue, teeth]
    neck = Vector((0, 0, 0.66))
    top = join(face, "head")
    bake_ao(top, 0.45, 0.35, 18, ground=False)
    child(top, "splouch_head", neck, root)
    hang(upper_lids(eyes, 0.19, -8, -4, 0.5), "splouch_lids", (0, eyes[0].y, eyes[0].z), top, neck)
    nose, at = needle(H + Vector((0, 0.03, 0.02)), 1.0)
    hang(nose, "splouch_nose", at, top, neck)
    for s, side in ((1, "l"), (-1, "r")):
        brow = tuft([H + Vector(o) for o in ((s * 0.07, -0.43, 0.27), (s * 0.17, -0.45, 0.335), (s * 0.28, -0.41, 0.31))], 0.034, 0.03, 8, ("#7a2f0c", "#f08a35"), 4 + s, 0.55, 0.4)
        hang(brow, f"splouch_brow_{side}", H + Vector((s * 0.17, -0.43, 0.31)), top, neck)
    halves = []
    for s in (1, -1):
        halves.append(tuft([H + Vector(o) for o in ((s * 0.0, -0.45, -0.1), (s * 0.13, -0.53, -0.1), (s * 0.29, -0.56, -0.17), (s * 0.45, -0.57, -0.17), (s * 0.56, -0.56, -0.05), (s * 0.55, -0.56, 0.06), (s * 0.48, -0.56, 0.07))], 0.085, 0.07, 16, ("#8a360e", "#ff9a45"), 14 + s, 0.42, 0.25))
    tash = join(halves, "tash")
    bake_ao(tash, 0.4, 0.2, 12, ground=False)
    hang(tash, "splouch_tash", H + Vector((0, -0.44, -0.11)), top, neck)

    # The brass helmet: a ball with a wide round window, small barred windows at the sides and on top.
    R, W = 0.71, 0.5
    C = H + Vector((0, 0.06, 0.0))
    ball = sphere("ball", R, (0, 0, 0), (1, 1, 1), 40, 28, "metal")
    ball.rotation_euler = (math.radians(90), 0, 0)
    bake_transform(ball)
    bm = bmesh.new()
    bm.from_mesh(ball.data)
    limit = -math.sqrt(R * R - W * W)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < limit - 0.01], context="VERTS")
    bm.to_mesh(ball.data)
    bm.free()
    dent(ball, [((-0.36, -0.2, 0.55), 0.2, 0.05), ((0.5, 0.3, 0.35), 0.24, 0.06)])
    apply(ball, "SOLIDIFY", thickness=0.045, offset=-1)
    shade_smooth(ball, 50)

    def polished(p, n, m):
        green = smoothstep(0.25, 0.6, fbm(p, 4, 3.2, 6)) * 0.45
        inside = smoothstep(0.1, -0.1, p.dot(n))
        c = mix(brass_d, brass, smoothstep(-0.7, 0.4, p.z + 0.2 * n.z))
        return mix(mix(c, srgb("#4f8f7a"), green), srgb("#2a1a20"), inside * 0.85)

    paint(ball, polished)
    parts = [ball]

    def window(direction, radius, depth=0.05, bars=True, out=R):
        """A round frame with rivets; barred windows have dark glass behind."""
        d = Vector(direction).normalized()
        q = Vector((0, 0, 1)).rotation_difference(d)
        made = []
        ring = hoop("ring", [(radius * 0.94, -0.03), (radius * 1.2, -0.02), (radius * 1.24, 0.02), (radius * 1.16, depth), (radius * 1.0, depth * 1.15), (radius * 0.92, depth * 0.7)], 40 if radius > 0.3 else 24, "metal")
        paint(ring, lambda p, n, m: mix(brass_d, brass_l, 0.45 + 0.4 * n.z + 0.15 * smoothstep(radius, radius * 1.2, math.hypot(p.x, p.y))))
        made.append(ring)
        if bars:
            glass = sphere("glass", radius, (0, 0, 0.0), (1, 1, 0.3), 16, 6, "skin")
            paint(glass, srgb("#14203f"))
            made.append(glass)
            for k in (-1, 0, 1):
                for turn in (0, 1):
                    x = k * radius * 0.5
                    y = math.sqrt(max(0, radius**2 - x * x))
                    bar = tube("bar", [(x, -y, depth * 0.4), (x, 0, depth * 0.4 + 0.34 * radius), (x, y, depth * 0.4)] if turn == 0 else [(-y, x, depth * 0.4), (0, x, depth * 0.4 + 0.34 * radius), (y, x, depth * 0.4)], 0.014, 5, "metal")
                    paint(bar, brass)
                    made.append(bar)
        n_rivets = 12 if radius > 0.3 else 6
        made += rivets([(math.cos(a) * radius * 1.1, math.sin(a) * radius * 1.1, depth * 0.98) for a in [(i + 0.5) / n_rivets * 2 * math.pi for i in range(n_rivets)]], (0, 0, 1), 0.034 if radius > 0.3 else 0.02, "gold", brass_l)
        o = join(made, "window")
        o.matrix_basis = Matrix.LocRotScale(d * out, q, None)
        return bake_transform(o)

    parts.append(window((0, -1, 0), W, 0.075, False, -limit - 0.01))
    parts += [window((s * 0.97, -0.12, 0.16), 0.2) for s in (1, -1)]
    parts.append(window((0, -0.12, 1), 0.2, 0.06))
    collar = hoop("collar", [(0.5, -0.86), (0.62, -0.86), (0.655, -0.84), (0.655, -0.8), (0.6, -0.77), (0.52, -0.72), (0.485, -0.66), (0.5, -0.62), (0.56, -0.6), (0.56, -0.55), (0.5, -0.52)], 40, "metal")
    for v in collar.data.vertices:
        if v.co.z < -0.7:
            v.co.z -= 0.12 * (v.co.x / 0.65) ** 2
            v.co.y *= 0.86
    paint(collar, lambda p, n, m: mix(brass_d, brass, smoothstep(-0.95, -0.55, p.z + 0.15 * n.z)))
    parts.append(collar)
    parts += rivets([(math.sin(a) * 0.6, -math.cos(a) * 0.52, -0.785 - 0.1 * math.sin(a) ** 2) for a in [i / 12 * 2 * math.pi for i in range(12)]], (0, 0, 1), 0.036, "gold", brass_l)
    # A short pipe for the air hose, with a wing nut.
    pipe = tube("pipe", [(0.3, 0.5, 0.3), (0.4, 0.68, 0.42), (0.4, 0.74, 0.6)], [0.07, 0.065, 0.075], 12, "metal")
    paint(pipe, brass)
    parts.append(pipe)
    helmet = join(parts, "helmet")
    helmet.location = C
    bake_transform(helmet)
    bake_ao(helmet, 0.45, 0.4, 18, ground=False)
    thin(helmet, 4600)
    child(helmet, "splouch_helmet", neck, root)

    # A swimming ring that is a duck.
    yellow, orange = srgb("#ffd21c"), srgb("#f08a10")
    major, minor, nu, nv = 0.66, 0.255, 36, 16
    verts, faces = [], []
    for i in range(nu):
        a = i / nu * 2 * math.pi
        for j in range(nv):
            b = j / nv * 2 * math.pi
            pleat = 1 + 0.018 * math.sin(a * 16) * smoothstep(0.2, 1.0, -math.cos(b))
            r = major + minor * math.cos(b) * pleat
            verts.append((math.sin(a) * r, -math.cos(a) * r * 0.96, minor * 0.92 * math.sin(b) * pleat))
    for i in range(nu):
        for j in range(nv):
            a, b = i * nv + j, ((i + 1) % nu) * nv + j
            a2, b2 = i * nv + (j + 1) % nv, ((i + 1) % nu) * nv + (j + 1) % nv
            faces.append((a, b, b2, a2))
    torus = from_data("torus", verts, faces, "skin")

    def rubber(p, n, m):
        seam = smoothstep(0.02, 0.0, abs(math.hypot(p.x, p.y / 0.96) - major)) * step_up(n.z)
        return mix(mix(orange, yellow, smoothstep(-0.75, 0.35, n.z)), srgb("#ffe97a"), 0.35 * smoothstep(0.6, 1.0, n.z) + 0.3 * seam)

    def step_up(z):
        return 1.0 if z > 0 else 0.0

    paint(torus, rubber)
    ring = [torus]
    D = Vector((0.42, -0.62, 0.2))
    duck = voxel_union(
        [sphere("n", 0.19, D + Vector((0, 0.02, 0.08)), (1, 1, 1.25)), sphere("h", 0.25, D + Vector((0.02, -0.06, 0.38)), (1.0, 1.05, 0.95)), sphere("t", 0.07, D + Vector((-0.02, 0.0, 0.62)), (1, 1.3, 1))],
        "duck", voxel=0.024, smooth=7, mat="skin",
    )
    decimate(duck, 900)
    paint(duck, lambda p, n, m: mix(mix(orange, yellow, smoothstep(-0.8, 0.2, n.z)), srgb("#ffef9a"), 0.35 * smoothstep(0.5, 1, n.z)))
    ring.append(duck)
    beak = voxel_union(
        [sphere("u", 0.1, D + Vector((0.05, -0.36, 0.36)), (1.35, 1.5, 0.42)), sphere("v", 0.085, D + Vector((0.045, -0.32, 0.31)), (1.15, 1.3, 0.38)), sphere("w", 0.05, D + Vector((0.05, -0.47, 0.385)), (1.6, 1, 0.6))],
        "beak", voxel=0.014, smooth=4, mat="skin",
    )
    decimate(beak, 420)
    paint(beak, lambda p, n, m: mix(srgb("#c93f12"), srgb("#ff7a2a"), smoothstep(-0.6, 0.6, n.z)))
    ring.append(beak)
    for s in (1, -1):
        spot = D + Vector((0.03 + s * 0.13, -0.255, 0.45))
        eye = sphere("eye", 0.05, tuple(spot), (0.8, 0.6, 1.15), 14, 10, "skin")
        paint(eye, srgb("#150c1c"))
        shine = sphere("shine", 0.017, tuple(spot + Vector((0.012, -0.03, 0.025))), segments=8, rings=6, mat="glow")
        paint(shine, (0.5, 0.5, 0.5))
        ring += [eye, shine]
    tail = tube("tail", [(-0.3, 0.72, 0.08), (-0.36, 0.86, 0.2), (-0.4, 0.93, 0.36)], [0.16, 0.1, 0.02], 12, "skin")
    paint(tail, yellow)
    valve = tube("valve", [(-0.5, -0.42, 0.18), (-0.53, -0.45, 0.31)], [0.035, 0.04], 10, "cloth")
    paint(valve, srgb("#fffaf0"))
    ring += [tail, valve]
    duckring = join(ring, "ring")
    duckring.matrix_basis = Matrix.LocRotScale(Vector((0, -0.02, -0.4)), Euler((math.radians(9), math.radians(-4), 0)), None)
    bake_transform(duckring)
    bake_ao(duckring, 0.4, 0.4, 18, ground=False)
    thin(duckring, 2300)
    child(duckring, "splouch_ring", (0, -0.02, -0.4), root)

    # Right arm: a trident with fishing floats on its points.
    B, T = Vector((-1.12, -0.6, -1.0)), Vector((-1.0, -0.42, 1.2))
    d = (T - B).normalized()
    G = B.lerp(T, 0.52)
    wrist = G + Vector((0.12, 0.13, -0.1))
    shaft = tube("shaft", [B.lerp(T, t) for t in (0, 0.02, 0.5, 0.97, 1.0)], [0.03, 0.045, 0.04, 0.04, 0.05], 10, "wood")
    paint(shaft, lambda p, n, m: mix(srgb("#8a5a34"), srgb("#d0a06a"), 0.5 + 0.5 * fbm(p, 3, 6.0, 1)))
    knot = tube("knot", [T - d * 0.02, T + d * 0.1], [0.07, 0.06], 12, "gold")
    paint(knot, GOLD)
    across = Vector((1, 0.1, -0.05))
    across = (across - d * across.dot(d)).normalized()
    fork = [shaft, knot]
    for x, tall in ((-1, 0.62), (0, 0.76), (1, 0.62)):
        line = [T + d * 0.06, T + across * x * 0.26 + d * 0.12, T + across * x * 0.28 + d * 0.3, T + across * x * 0.27 + d * tall] if x else [T + d * 0.06, T + d * 0.4, T + d * tall]
        prong = tube("prong", line, [0.045, 0.045, 0.04, 0.028] if x else [0.045, 0.04, 0.028], 9, "gold")
        apply(prong, "SUBSURF", levels=1)
        paint(prong, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.6 + 0.4 * n.z))
        end = line[-1]
        bobber = sphere("float", 0.082, tuple(end + d * 0.03), (1, 1, 1.12), 16, 12, "skin")
        paint(bobber, lambda p, n, m, end=end: srgb("#ff4433") if (p - end).dot(d) > 0.03 else srgb("#fffaf0"))
        fork += [prong, bobber]
    arm = limb([(-0.4, 0.0, 0.26), (-0.64, 0.02, 0.1), (-0.84, -0.06, -0.06), wrist + Vector((0.09, 0.06, -0.05)), wrist], [0.095, 0.09, 0.085, 0.078, 0.075])
    a = join([arm, *fork, fist(G, d, wrist, 0.042, 1.1)], "arm")
    bake_ao(a, 0.4, 0.3, 12, ground=False)
    thin(a, 1900)
    child(a, "splouch_arm_a", (-0.4, 0, 0.27), root)
    # Left arm: he waves to everybody.
    at, wrist = Vector((1.12, -0.34, 0.72)), Vector((1.06, -0.28, 0.5))
    arm = limb([(0.4, 0.0, 0.26), (0.68, 0.0, 0.1), (0.92, -0.12, 0.1), (1.03, -0.23, 0.3), wrist], [0.095, 0.09, 0.085, 0.078, 0.075])
    b = join([arm, palm(at, at - wrist + Vector((0.02, 0, 0)), (-1, -0.1, 0), 1.18, 0.34)], "arm")
    bake_ao(b, 0.4, 0.3, 12, ground=False)
    child(b, "splouch_arm_b", (0.4, 0, 0.27), root)

    # Thin legs in big flippers.
    legs = []
    for s in (1, -1):
        short = limb([(s * 0.2, 0.02, -0.66), (s * 0.27, -0.03, -0.86), (s * 0.29, -0.02, -0.98)], [0.2, 0.18, 0.17], lambda p, n, m: navy if (p.z * 9) % 1 < 0.5 else white, "cloth", 12, 1)
        leg = limb([(s * 0.29, -0.02, -0.92), (s * 0.3, -0.06, -1.14), (s * 0.31, 0.04, -1.36)], [0.1, 0.085, 0.075])
        verts, faces = [], []
        for j in range(11):
            t = j / 10
            wide = 0.1 + 0.2 * smoothstep(0.1, 0.9, t)
            for i in range(9):
                u = i / 8 * 2 - 1
                rib_ = 0.022 * abs(math.cos(u * math.pi * 1.5)) * t
                edge = 0.05 * (abs(u) ** 2) * t
                verts.append((u * wide, 0.1 - 0.72 * t + edge, 0.02 - 0.05 * t + rib_ + 0.05 * math.sin(t * 2.6)))
        for j in range(10):
            for i in range(8):
                q = j * 9 + i
                faces.append((q, q + 9, q + 10, q + 1))
        fin = from_data("fin", verts, faces, "skin")
        apply(fin, "SOLIDIFY", thickness=0.045, offset=0)
        shade_smooth(fin, 70)
        paint(fin, lambda p, n, m: mix(srgb("#148a5a"), srgb("#5ff0a0"), smoothstep(0.1, -0.6, p.y) * 0.7 + 0.3 * smoothstep(0, 1, n.z)))
        strap = lathe("strap", [(0.08, -0.05), (0.125, -0.05), (0.135, 0.0), (0.125, 0.05), (0.08, 0.05)], 14, "skin")
        strap.location = (0, 0.06, 0.05)
        paint(strap, srgb("#0f6a48"))
        flipper = join([fin, strap], "flipper")
        flipper.matrix_basis = Matrix.LocRotScale(Vector((s * 0.31, 0.03, -1.42)), Euler((math.radians(34), 0, math.radians(s * 14))), Vector((1.12,) * 3))
        bake_transform(flipper)
        legs += [short, leg, flipper]
    l = join(legs, "legs")
    bake_ao(l, 0.4, 0.4, 14, ground=False)
    child(l, "splouch_legs", (0, 0.02, -0.7), root)
    wings_of(root, "splouch", (0.2, 0.4, 0.3))
    return root


# --------------------------------------------------------------------------------------- Kudla


def heart(size):
    """A flat, puffy heart that looks towards -Y."""
    outline = []
    for i in range(20):
        a = i / 20 * 2 * math.pi
        outline.append((0.055 * 16 * math.sin(a) ** 3 / 16, 0.055 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 16))
    verts = [(x * size, 0.004, z * size) for x, z in outline] + [(x * size * 0.6, -0.012, z * size * 0.6) for x, z in outline] + [(0, -0.015, 0.004)]
    faces = [(i, (i + 1) % 20, 20 + (i + 1) % 20, 20 + i) for i in range(20)] + [(20 + i, 20 + (i + 1) % 20, 40) for i in range(20)]
    o = from_data("heart", verts, faces, "cloth")
    paint(o, srgb("#ff3b5c"))
    return o


def kudla():
    steel_d, steel_l = srgb("#525f80"), srgb("#cdd6ea")
    rows = [
        (-0.7, 0.3, 0.27, 0.02), (-0.6, 0.38, 0.33, 0.02), (-0.45, 0.42, 0.37, 0.01), (-0.3, 0.42, 0.37, 0.0), (-0.15, 0.415, 0.37, 0.0), (0.0, 0.43, 0.38, 0.0), (0.12, 0.44, 0.38, 0.0), (0.24, 0.43, 0.36, 0.0),
        (0.34, 0.37, 0.31, 0.0), (0.42, 0.28, 0.25, 0.0), (0.5, 0.2, 0.2, 0.0), (0.62, 0.17, 0.17, 0.0),
    ]
    # Under the armour: long johns with hearts. Nobody is ever supposed to see them.
    trunk = loft("trunk", rows, 32, "cloth")
    paint(trunk, lambda p, n, m: VIOLET if p.z > 0.47 else mix(srgb("#d8cfe4"), srgb("#ffffff"), smoothstep(-0.7, 0.5, p.z)))
    parts = [trunk]
    for i, (a, z) in enumerate([(0.05, 0.22), (0.75, 0.12), (-0.7, 0.2), (0.4, -0.08), (-0.35, -0.02), (1.3, -0.12), (-1.25, -0.06), (0.0, -0.3), (0.85, -0.38), (-0.8, -0.34), (2.2, 0.1), (-2.2, 0.05), (3.0, -0.2), (2.0, -0.35), (-2.0, -0.4)]):
        rx, ry, y = between(rows, z)
        h = heart(1.55 + 0.3 * (i % 3))
        h.matrix_basis = Matrix.LocRotScale(Vector((math.sin(a) * (rx + 0.004), y - math.cos(a) * (ry + 0.004), z)), Euler((0, 0.25 * math.sin(i * 2.3), math.atan2(math.sin(a) / rx, math.cos(a) / ry))), None)
        parts.append(h)
    root = join(parts, "kudla")
    bake_ao(root, 0.5, 0.5, 18, ground=False)
    belly_of(root, "kudla", size=0.95)

    # The armour: breastplate with a ridge, a collar, shoulder plates and a skirt of plates.
    def plate(p, n, m):
        scratch = smoothstep(0.35, 0.6, fbm(Vector((p.x * 2.5, p.y * 2.5, p.z * 9)), 3, 1.6, 7)) * 0.35
        return mix(mix(steel_d, steel_l, 0.3 + 0.4 * smoothstep(-0.7, 0.6, p.z) + 0.3 * n.z), steel_d, scratch)

    shell = [(z, rx + 0.055, ry + 0.05 + 0.085 * math.sin(math.pi * smoothstep(-0.42, 0.4, z)) * 0.9, y - 0.03 * smoothstep(-0.4, 0.0, z) * smoothstep(0.4, 0.0, z)) for z, rx, ry, y in [
        (-0.42, 0.42, 0.37, 0.01), (-0.34, 0.415, 0.37, 0.0), (-0.24, 0.42, 0.37, 0.0), (-0.12, 0.43, 0.38, 0.0), (0.0, 0.445, 0.385, 0.0), (0.12, 0.455, 0.385, 0.0), (0.22, 0.45, 0.37, 0.0), (0.31, 0.41, 0.335, 0.0), (0.38, 0.34, 0.285, 0.0), (0.43, 0.265, 0.24, 0.0)]]
    breast = loft("breast", shell, 40, "metal", cap=False)
    for v in breast.data.vertices:
        ridge = math.exp(-((v.co.x / 0.085) ** 2)) * smoothstep(0.1, -0.2, v.co.y)
        v.co.y -= 0.045 * ridge
    dent(breast, [((0.27, -0.42, 0.0), 0.2, 0.08), ((-0.2, -0.45, -0.24), 0.13, 0.05), ((-0.38, -0.2, 0.22), 0.12, 0.05)])
    apply(breast, "SOLIDIFY", thickness=0.03, offset=1)
    paint(breast, plate)
    armour = [breast]

    def trim(z, grow=0.06, thick=0.024, z_add=0.0):
        rx, ry, y = between(shell, z)
        line = [(math.sin(a) * (rx + 0.018), y - math.cos(a) * (ry + 0.018) - 0.045 * math.exp(-((math.sin(a) * rx / 0.085) ** 2)) * (1 if math.cos(a) > 0 else 0), z + z_add) for a in [i / 36 * 2 * math.pi for i in range(37)]]
        o = tube("trim", line, thick, 6, "gold", cap=False)
        paint(o, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
        return o

    armour += [trim(-0.4), trim(0.42, thick=0.026)]
    gorget = hoop("gorget", [(0.27, 0.4), (0.31, 0.42), (0.31, 0.46), (0.285, 0.52), (0.28, 0.6), (0.31, 0.66), (0.325, 0.665), (0.3, 0.63), (0.255, 0.58)], 36, "metal")
    paint(gorget, plate)
    lip = tube("lip", [(math.sin(a) * 0.32, -math.cos(a) * 0.32, 0.662) for a in [i / 30 * 2 * math.pi for i in range(31)]], 0.022, 8, "gold", cap=False)
    paint(lip, GOLD)
    armour += [gorget, lip]
    for s in (1, -1):
        # Three shells over each shoulder, the upper one the largest.
        for k, (x, z, r, tall) in enumerate(((0.47, 0.32, 0.235, 1.0), (0.555, 0.21, 0.205, 0.9), (0.6, 0.1, 0.18, 0.85))):
            cap = sphere("cap", r, (0, 0, 0), (1.05, 1.12, tall), 18, 10, "metal")
            bm = bmesh.new()
            bm.from_mesh(cap.data)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.035], context="VERTS")
            bm.to_mesh(cap.data)
            bm.free()
            apply(cap, "SOLIDIFY", thickness=0.022, offset=-1)
            edge = tube("edge", [(math.cos(a) * r * 1.06, math.sin(a) * r * 1.13, -0.035) for a in [i / 18 * 2 * math.pi for i in range(19)]], 0.017, 6, "gold", cap=False)
            paint(edge, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.6 + 0.4 * n.z))
            m4 = Matrix.LocRotScale(Vector((s * x, 0.0, z)), Euler((0, math.radians(s * (34 + 14 * k)), 0)), None)
            cap.matrix_basis = m4
            edge.matrix_basis = m4
            bake_transform(cap)
            bake_transform(edge)
            paint(cap, plate)
            armour += [cap, edge]
        boss_ = lathe("boss", [(0.0, -0.02), (0.075, -0.02), (0.085, 0.0), (0.07, 0.03), (0.035, 0.05), (0.0, 0.055)], 18, "gold")
        boss_.matrix_basis = Matrix.LocRotScale(Vector((s * 0.33, -0.33, 0.35)), Euler((math.radians(68), 0, math.radians(s * 28))), None)
        paint(boss_, lambda p, n, m: mix(GOLD, GOLD_L, 0.5 + 0.5 * n.z))
        armour.append(boss_)
    for k in range(7):
        # The skirt; it is open behind, where the mosquito begins.
        a = (k - 3) * 0.6
        verts, faces = [], []
        for j in range(5):
            for i in range(5):
                u = i / 4 * 2 - 1
                b = a + u * 0.34
                z = -0.4 - 0.34 * j / 4
                out = 0.075 + 0.17 * j / 4 + 0.015 * (k % 2)
                verts.append((math.sin(b) * (0.42 + out), -math.cos(b) * (0.37 + out), z - 0.05 * (1 - u * u) * (j / 4)))
        for j in range(4):
            for i in range(4):
                q = j * 5 + i
                faces.append((q, q + 5, q + 6, q + 1))
        lame = from_data("lame", verts, faces, "metal")
        apply(lame, "SOLIDIFY", thickness=0.022, offset=1)
        paint(lame, plate)
        hem = tube("hem", [Vector(verts[20 + i]) * 1.012 for i in range(5)], 0.016, 7, "gold")
        paint(hem, GOLD)
        armour += [lame, hem]
    plates = join(armour, "armour")
    bake_ao(plates, 0.55, 0.4, 20, ground=False)
    thin(plates, 4300)
    child(plates, "kudla_armour", (0, 0, 0.0), root)

    # Head: long, with a chin held high.
    H = Vector((0, -0.05, 1.14))
    skull = voxel_union(
        [
            sphere("a", 0.4, H + Vector((0, 0.02, 0.06)), (0.98, 0.95, 1.0)), sphere("b", 0.26, H + Vector((0, -0.07, -0.26)), (1.0, 1.0, 0.95)), sphere("c", 0.18, H + Vector((0.2, -0.22, 0.14))),
            sphere("d", 0.18, H + Vector((-0.2, -0.22, 0.14))), sphere("e", 0.13, H + Vector((0, -0.36, 0.0))), sphere("f", 0.16, (0, 0, 0.7), (1, 1, 1.5)),
        ],
        "skull", voxel=0.028, smooth=8, mat="skin",
    )
    decimate(skull, 1300)
    paint(skull, lambda p, n, m: mix(mix(VIOLET_D, VIOLET, 0.5), srgb("#b27fdc"), smoothstep(0.7, 1.3, p.z + 0.2 * n.z - 0.15 * n.y)))
    eyes = [H + Vector((s * 0.185, -0.32, 0.1)) for s in (1, -1)]
    face = [skull, *lower_lids(eyes, 0.185, -0.5)]
    for c in eyes:
        face += bug_eye(tuple(c), 0.185, srgb("#ff8a1f"), (0.12, -1, -0.12), None, 0, 0.32, (20, 14))
    smirk = tube("smirk", [H + Vector(o) for o in ((-0.1, -0.335, -0.225), (0.0, -0.345, -0.235), (0.08, -0.33, -0.22), (0.14, -0.3, -0.18))], [0.004, 0.013, 0.013, 0.004], 7, "mouth")
    paint(smirk, srgb("#2f0f24"))
    face.append(smirk)
    neck = Vector((0, 0, 0.68))
    top = join(face, "head")
    bake_ao(top, 0.35, 0.3, 18, ground=False)
    child(top, "kudla_head", neck, root)
    # Half closed: he has seen better opponents.
    hang(upper_lids(eyes, 0.185, -10, 10, 0.16), "kudla_lids", (0, eyes[0].y, eyes[0].z), top, neck)
    nose, at = needle(H + Vector((0, 0.04, 0.05)), 1.05, 0.085)
    hang(nose, "kudla_nose", at, top, neck)
    for s, side in ((1, "l"), (-1, "r")):
        up = 0.06 if s > 0 else 0.0
        brow = tube("brow", [H + Vector(o) for o in ((s * 0.06, -0.455, 0.235 + up * 0.6), (s * 0.16, -0.475, 0.32 + up), (s * 0.27, -0.43, 0.315 + up), (s * 0.36, -0.35, 0.25 + up * 0.7))], [0.018, 0.03, 0.022, 0.005], 8, "skin")
        apply(brow, "SUBSURF", levels=1)
        paint(brow, srgb("#1d1016"))
        hang(brow, f"kudla_brow_{side}", H + Vector((s * 0.18, -0.43, 0.29)), top, neck)
    halves = []
    for s in (1, -1):
        half = rounded("half", [H + Vector(o) for o in ((s * 0.01, -0.41, -0.06), (s * 0.12, -0.46, -0.09), (s * 0.28, -0.47, -0.13), (s * 0.44, -0.44, -0.1), (s * 0.54, -0.42, 0.0), (s * 0.52, -0.42, 0.09), (s * 0.44, -0.42, 0.08))], [0.036, 0.044, 0.032, 0.022, 0.016, 0.012, 0.005], 9, "skin")
        paint(half, lambda p, n, m: mix(srgb("#140a10"), srgb("#6a4650"), 0.3 + 0.5 * n.z))
        halves.append(half)
    hang(join(halves, "tash"), "kudla_tash", H + Vector((0, -0.4, -0.07)), top, neck)

    # Helmet: the face is free, the visor turns up, and the plume is far too large.
    C = H + Vector((0, 0.04, 0.08))
    verts, faces = [], []
    nu, nv = 40, 18

    def shell_point(i, j, grow=0.0):
        a = i / nu * 2 * math.pi  # 0 = in front
        front = smoothstep(math.radians(64), math.radians(44), min(a, 2 * math.pi - a))
        lowest = math.radians(118 + 22 * smoothstep(math.radians(90), math.radians(180), min(a, 2 * math.pi - a)))
        low = lowest + (math.radians(53) - lowest) * front
        b = low * j / nv
        r = 0.475 + grow + 0.03 * smoothstep(math.radians(100), math.radians(138), b)
        flare = 0.13 * smoothstep(math.radians(112), math.radians(140), b)
        return Vector((math.sin(a) * math.sin(b) * (r + flare * 0.6), -math.cos(a) * math.sin(b) * (r + flare), math.cos(b) * r * 1.02 - 0.05 * smoothstep(math.radians(100), math.radians(140), b)))

    for j in range(nv + 1):
        for i in range(nu):
            verts.append(shell_point(i, j))
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            faces.append((a, a + nu, b + nu, b))
    dome = from_data("dome", verts, faces, "metal")
    apply(dome, "WELD", merge_threshold=0.002)
    dent(dome, [((-0.3, 0.05, 0.33), 0.17, 0.06), ((0.38, 0.22, 0.1), 0.16, 0.05)])
    apply(dome, "SOLIDIFY", thickness=0.035, offset=-1)
    shade_smooth(dome, 60)
    paint(dome, lambda p, n, m: mix(plate(p, n, m), srgb("#1c2036"), 0.8 * smoothstep(0.1, -0.1, p.dot(n))))
    brim = tube("brim", [shell_point(i % nu, nv, 0.006) for i in range(nu + 1)], 0.022, 8, "gold", cap=False)
    paint(brim, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
    crest = tube("crest", [(0, math.sin(a) * 0.49, math.cos(a) * 0.5) for a in [math.radians(-52 + 160 * i / 24) for i in range(25)]], [0.01 + 0.032 * math.sin(math.pi * i / 24) for i in range(25)], 8, "gold")
    paint(crest, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.5 + 0.5 * n.z))
    pot = lathe("pot", [(0.075, -0.03), (0.07, 0.05), (0.05, 0.1), (0.065, 0.13)], 16, "gold")
    P = Vector((0, 0.17, 0.46))
    pot.location = P
    paint(pot, GOLD)
    bolts = []
    for s in (1, -1):
        bolt = lathe("bolt", [(0.0, -0.03), (0.085, -0.03), (0.095, 0.0), (0.075, 0.03), (0.04, 0.05), (0.0, 0.055)], 20, "gold")
        bolt.matrix_basis = Matrix.LocRotScale(Vector((s * 0.485, 0.0, 0.02)), Euler((0, math.radians(s * 90), 0)), None)
        paint(bolt, lambda p, n, m: mix(GOLD, GOLD_L, 0.5 + 0.5 * n.z))
        bolts.append(bolt)
    helmet = join([dome, brim, crest, pot, *bolts], "helmet")
    helmet.location = C
    bake_transform(helmet)
    bake_ao(helmet, 0.45, 0.35, 18, ground=False)
    thin(helmet, 2500)
    hinge = C + Vector((0, 0, 0.02))
    hang(helmet, "kudla_helmet", hinge, top, neck)

    # The visor, modelled closed: a beak with slits. In the game it is turned up most of the time.
    def face_plate(a, z, out=0.0):
        """`a`: 0 = in front; `z`: height above the bolts."""
        beak = math.exp(-((a / 0.6) ** 2)) * max(0, 1 - (abs(z + 0.1) / 0.3) ** 1.5)
        r = 0.5 * math.sqrt(max(0.05, 1 - (z / 0.62) ** 2)) + 0.03 + 0.24 * beak + out
        return Vector((math.sin(a) * r, -math.cos(a) * r, z + 0.02))

    nu, nv = 24, 10
    grid = [face_plate((i / nu - 0.5) * 2.9, 0.3 - 0.58 * j / nv * (1 - 0.42 * abs(i / nu * 2 - 1) ** 3) - 0.1 * abs(i / nu * 2 - 1) ** 3) for j in range(nv + 1) for i in range(nu + 1)]
    visor = from_data("visor", grid, [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)], "metal")
    apply(visor, "SOLIDIFY", thickness=0.028, offset=1)
    paint(visor, plate)
    bits = [visor]
    for row in (0, nv):
        edge = tube("edge", [Vector(grid[row * (nu + 1) + i]) * 1.012 for i in range(nu + 1)], 0.02, 8, "gold")
        paint(edge, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
        bits.append(edge)
    ridge = tube("ridge", [face_plate(0, 0.28 - 0.54 * i / 9, 0.022) for i in range(10)], 0.02, 7, "gold")
    paint(ridge, GOLD)
    bits.append(ridge)
    for s in (1, -1):
        # Long slits: he has to see something after all.
        for k in range(4):
            a = s * (0.2 + 0.2 * k)
            slit = tube("slit", [face_plate(a * (1 + 0.04 * i), 0.2 - 0.025 * k - (0.27 - 0.03 * k) * i / 5, 0.017) for i in range(6)], [0.014, 0.029, 0.032, 0.032, 0.029, 0.014], 7, "mouth")
            paint(slit, srgb("#0d1022"))
            bits.append(slit)
    v = join(bits, "visor")
    v.location = C
    bake_transform(v)
    bake_ao(v, 0.35, 0.3, 14, ground=False)
    thin(v, 1700)
    hang(v, "kudla_visor", hinge, helmet, hinge)
    P = P + C
    feathers = plume("plume", [P + Vector(o) for o in ((0, 0.0, 0.08), (-0.06, 0.02, 0.36), (-0.22, 0.14, 0.62), (-0.5, 0.32, 0.72), (-0.8, 0.46, 0.55), (-0.96, 0.52, 0.2), (-0.98, 0.5, -0.12), (-0.84, 0.44, -0.3))], 0.32, ("#7a0c20", "#f02a40"), 28, 6, seed=5, core=0.52, long=1.1)
    bake_ao(feathers, 0.4, 0.3, 12, ground=False)
    hang(feathers, "kudla_plume", P, helmet, hinge)

    # A cape that would be long enough for somebody smaller.
    verts, faces = [], []
    nu, nv = 20, 10
    for j in range(nv + 1):
        t = j / nv
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            a = math.pi + u * (1.15 + 0.12 * t)
            r = 0.36 + 0.4 * t
            wave = 0.05 * math.sin(u * 11) * t
            verts.append((-math.sin(a) * (r + 0.13 + 0.1 * t), -math.cos(a) * (r * 0.9 + wave) - 0.02, 0.48 - 1.25 * t - 0.12 * t * (1 - abs(u))))
    for j in range(nv):
        for i in range(nu):
            q = j * (nu + 1) + i
            faces.append((q, q + 1, q + nu + 2, q + nu + 1))
    cape = from_data("cape", verts, faces, "cloth")
    apply(cape, "SOLIDIFY", thickness=0.022, offset=0)
    paint(cape, lambda p, n, m: GOLD if p.z < -0.74 + 0.1 * abs(p.x) and p.z > -0.82 + 0.1 * abs(p.x) else mix(srgb("#4b1f8f"), srgb("#a05ff0"), 0.45 + 0.35 * n.z + 0.35 * smoothstep(0.3, -0.7, p.z) + 0.25 * math.sin(p.x * 14)))
    bake_ao(cape, 0.35, 0.4, 12, ground=False)
    child(cape, "kudla_cape", (0, 0.3, 0.46), root)

    # Right arm: a lance like a barber's pole.
    B, T = Vector((-0.96, -0.52, -1.15)), Vector((-0.96, -0.42, 2.0))
    d = (T - B).normalized()
    G = B.lerp(T, 0.33)
    count, rings = 12, 44
    line = [B.lerp(T, i / rings) for i in range(rings + 1)]
    radius = [0.045 + 0.02 * smoothstep(0.0, 0.3, i / rings) if i / rings < 0.36 else 0.085 - 0.055 * smoothstep(0.42, 1.0, i / rings) for i in range(rings + 1)]
    lance = tube("lance", line, radius, count, "skin")
    crimson = srgb("#d4263c")
    tint_faces(lance, lambda k, p, n: srgb("#6b3a24") if k < count * int(rings * 0.38) else GOLD if ((k % count) + 0.8 * (k // count)) % count < count / 2 else crimson)
    guard = lathe("guard", [(0.05, -0.04), (0.2, -0.1), (0.225, -0.085), (0.2, -0.04), (0.1, 0.07), (0.075, 0.12)], 26, "gold")
    guard.matrix_basis = Matrix.LocRotScale(B.lerp(T, 0.41), Vector((0, 0, 1)).rotation_difference(d), None)
    paint(guard, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
    ball = sphere("ball", 0.085, tuple(T + d * 0.05), segments=18, rings=12, mat="gold")
    paint(ball, GOLD)
    pennant = []
    for i in range(9):
        t = i / 8
        for u in (0, 1):
            pennant.append(B.lerp(T, 0.94) + Vector((-0.04 - 0.62 * t, 0.05 * math.sin(t * 6), (u - 0.5) * 0.34 * (1 - 0.85 * t) - 0.12 * t * t)))
    flag = from_data("flag", pennant, [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(8)], "cloth")
    apply(flag, "SOLIDIFY", thickness=0.014, offset=0)
    paint(flag, lambda p, n, m: mix(srgb("#7a2fd0"), srgb("#c79bff"), 0.5 + 0.5 * math.sin(p.x * 12)))
    wrist = G + Vector((0.13, 0.1, -0.1))
    pad = lambda p, n, m: mix(steel_d, steel_l, 0.45 + 0.35 * n.z - 0.2 * n.y)  # noqa: E731

    def plated(points, radii):
        """An arm in armour: tubes with golden rings between them."""
        out = [limb(points, radii, pad, "metal", 12)]
        for i in (1, 3):
            c, before, after = Vector(points[i]), Vector(points[i - 1]), Vector(points[min(i + 1, len(points) - 1)])
            r = lathe("ring", [(radii[i] * 0.9, -0.035), (radii[i] * 1.22, -0.03), (radii[i] * 1.28, 0.0), (radii[i] * 1.22, 0.03), (radii[i] * 0.9, 0.035)], 16, "gold")
            r.matrix_basis = Matrix.LocRotScale(c, Vector((0, 0, 1)).rotation_difference((after - before).normalized()), None)
            paint(r, GOLD)
            out.append(r)
        return out

    arm = plated([(-0.42, 0.0, 0.26), (-0.62, 0.02, 0.04), (-0.74, -0.06, -0.14), wrist + Vector((0.09, 0.07, -0.05)), wrist], [0.1, 0.1, 0.095, 0.085, 0.08])
    a = join([*arm, lance, guard, ball, flag, fist(G, d, wrist, 0.062, 1.12)], "arm")
    bake_ao(a, 0.4, 0.3, 12, ground=False)
    thin(a, 1800)
    child(a, "kudla_arm_a", (-0.42, 0, 0.27), root)
    # Left arm: a mirror. What else.
    G, axis = Vector((0.78, -0.72, 0.36)), Vector((0.12, -0.14, 1)).normalized()
    wrist = G + Vector((0.08, 0.17, -0.08))
    arm = plated([(0.42, 0.0, 0.26), (0.66, 0.0, 0.02), (0.84, -0.14, 0.02), wrist + Vector((0.02, 0.12, -0.05)), wrist], [0.1, 0.1, 0.095, 0.085, 0.08])
    stick = tube("stick", [G - axis * 0.16, G - axis * 0.14, G + axis * 0.18], [0.02, 0.04, 0.034], 10, "gold")
    paint(stick, GOLD)
    M = G + axis * 0.44
    back = Vector((-0.42, -1, 0.1)).normalized()  # the glass looks at his face, the player sees the back at an angle
    q = turned(-back, axis)
    frame = lathe("frame", [(0.0, -0.025), (0.2, -0.025), (0.255, -0.01), (0.265, 0.02), (0.235, 0.045), (0.215, 0.035)], 32, "gold")
    glass = lathe("glass", [(0.0, 0.03), (0.216, 0.03), (0.216, 0.034), (0.0, 0.036)], 32, "glass")
    for o, colour in ((frame, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.6 + 0.4 * n.z)), (glass, lambda p, n, m: mix(srgb("#5fb8ff"), srgb("#e8f8ff"), smoothstep(-0.15, 0.2, p.x + p.y)))):
        paint(o, colour)
        o.matrix_basis = Matrix.Translation(M) @ q @ Matrix.Diagonal((1.18, 1, 1, 1))
        bake_transform(o)
    b = join([*arm, stick, frame, glass, fist(G, axis, wrist, 0.036, 1.08)], "arm")
    bake_ao(b, 0.4, 0.3, 12, ground=False)
    child(b, "kudla_arm_b", (0.42, 0, 0.27), root)

    # Legs: long johns down to the knees, then polished greaves and pointed shoes.
    legs = []
    for s in (1, -1):
        thigh = limb([(s * 0.18, 0.02, -0.6), (s * 0.26, -0.1, -0.88), (s * 0.26, -0.02, -1.06)], [0.17, 0.14, 0.12], lambda p, n, m: mix(srgb("#d8cfe4"), srgb("#ffffff"), 0.6 + 0.4 * n.z), "cloth", 12)
        for a_, z in ((0.4, -0.76), (-0.6, -0.9), (0.9, -0.98)):
            h = heart(1.3)
            h.matrix_basis = Matrix.LocRotScale(Vector((s * 0.25 + math.sin(a_) * 0.15, -0.09 - math.cos(a_) * 0.15, z)), Euler((0, 0, a_)), None)
            legs.append(h)
        greave = limb([(s * 0.26, -0.03, -1.0), (s * 0.27, 0.0, -1.2), (s * 0.28, 0.03, -1.42)], [0.145, 0.13, 0.115], pad, "metal", 14)
        knee = sphere("knee", 0.13, (s * 0.26, -0.13, -1.02), (1, 0.6, 1.1), 16, 10, "metal")
        paint(knee, pad)
        ring = lathe("ring", [(0.13, -0.03), (0.165, -0.025), (0.17, 0.0), (0.165, 0.025), (0.13, 0.03)], 18, "gold")
        ring.location = (s * 0.26, -0.03, -1.12)
        paint(ring, GOLD)
        toe = tube("toe", [(s * 0.285, 0.12, -1.47), (s * 0.29, -0.02, -1.48), (s * 0.31, -0.22, -1.52), (s * 0.33, -0.42, -1.52), (s * 0.335, -0.52, -1.44)], [0.09, 0.13, 0.115, 0.065, 0.02], 12, "metal")
        apply(toe, "SUBSURF", levels=1)
        for v_ in toe.data.vertices:
            v_.co.z = max(v_.co.z, -1.585)
        paint(toe, pad)
        spur = tube("spur", [(s * 0.285, 0.14, -1.45), (s * 0.285, 0.27, -1.43)], [0.022, 0.016], 7, "gold")
        paint(spur, GOLD)
        wheel = from_data("wheel", [(s * 0.285 + 0.012 * k, 0.3 + math.cos(i * math.pi / 6) * (0.075 if i % 2 == 0 else 0.035), -1.43 + math.sin(i * math.pi / 6) * (0.075 if i % 2 == 0 else 0.035)) for k in (-1, 1) for i in range(12)], [tuple(range(12)), tuple(reversed(range(12, 24)))] + [(i, 12 + i, 12 + (i + 1) % 12, (i + 1) % 12) for i in range(12)], "gold", smooth=False)
        paint(wheel, GOLD_L)
        legs += [thigh, greave, knee, ring, toe, spur, wheel]
    l = join(legs, "legs")
    bake_ao(l, 0.4, 0.4, 14, ground=False)
    thin(l, 1600)
    child(l, "kudla_legs", (0, 0.02, -0.6), root)
    wings_of(root, "kudla", (0.2, 0.34, 0.34))
    return root


if __name__ == "__main__":
    reset()
    wanted = [a for a in sys.argv[sys.argv.index("--") + 1 :]] if "--" in sys.argv else []
    figures = [make() for make in (bodec, splouch, kudla) if not wanted or make.__name__ in wanted]
    tidy_uv(figures, ("eye", "film"))
    for figure in figures:
        stack, total = [figure], 0
        while stack:
            o = stack.pop()
            stack.extend(o.children)
            total += triangles(o) if o.type == "MESH" else 0
        print(f"FIGURE {figure.name}: {total} triangles")
    export(os.path.join(CAPTURES, "bosses.glb") if wanted else "bosses.glb", figures)

"""The bats of the patrol: the hero (a young brown long-eared bat) and the seven who join later.

A bat is a set of parts; the origin of a part is its pivot. The parts of the hero have plain names
(`head`, `ear_l`), those of the others start with the name of their bat (`vlnka_head`). hero.py puts
them all into public/models/hero.glb, together with the wardrobe. To look at some of them quickly:

    blender --background --factory-startup --python tools/blender/crew.py -- vlnka rezek
    studio.html?model=/.captures/models/crew.glb&bat=vlnka

The fur colours are chosen by the player, so vertex colours of `fur` and `ear` parts are masks:
    fur: R light belly, G dark marking, B fur length
    ear: R inner side, G rim, B height along the ear
Head and neck are at the same place for all of them, so that every hat fits every head.
Front is -Y, up is +Z (see docs/art-bible.md).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

HEAD = Vector((0, -0.62, 0.2))
NECK = Vector((0, -0.36, 0.1))


def pivot(obj, at):
    """Moves the origin of a part to `at` (world), keeping the surface where it is."""
    bake_transform(obj)
    obj.data.transform(Matrix.Translation(-Vector(at)))
    obj.location = at
    return obj


def close(a, b, inner, outer):
    """1 near a point, 0 far from it."""
    return smoothstep(outer, inner, (Vector(a) - Vector(b)).length)


def side(q):
    """The same point on the right half: most bats are symmetrical."""
    return Vector((abs(q.x), q.y, q.z))


# ------------------------------------------------------------------------------------- parts


def melt(name, balls, voxel, smooth, tris):
    out = voxel_union([sphere(f"_{i}", r, at, scale) for i, (r, at, scale) in enumerate(balls)], name, voxel=voxel, smooth=smooth, mat="fur")
    return out if tris is None else decimate(out, tris)


def make_head(bat):
    head = melt("head", [(r, HEAD + Vector(at), scale) for r, at, scale in bat["head"]], 0.02, 12, None)
    x, y, z, radius = bat["eyes"]
    eyes = [HEAD + Vector((s * x, y, z)) for s in (1, -1)]
    # Shallow sockets, so that the eyes sit in the head.
    for v in head.data.vertices:
        for e in eyes:
            d = v.co - e
            if d.length < radius * 1.12:
                v.co = e + d.normalized() * (radius * 0.93)
    head.data.update()
    decimate(head, bat["head_tris"])
    return head, eyes


def on_head(head, x, z, out):
    """Point on the front of the head at (x, z) relative to its centre, `out` in front of the skin."""
    hit, at, normal, _ = head.ray_cast(HEAD + Vector((x, -2, z)), Vector((0, 1, 0)))
    return at + normal * out if hit else HEAD + Vector((x, -0.5, z))


def smile_line(head, width=0.165, height=-0.176, dip=0.034, corner=0.05, skew=0.0):
    """The closed mouth: two soft arcs below the nose with the corners up."""
    line = []
    for i in range(33):
        t = i / 16 - 1
        k = abs(t)
        z = height - dip * math.sin(math.pi * min(k / 0.66, 1)) + corner * max(0, (k - 0.66) / 0.34) ** 1.2
        line.append(on_head(head, t * width, z + skew * t * abs(t), 0.004))
    return line


def round_ear(width, square=4.0, belly=0.9, low=0.8):
    """Outline of a short ear: `square` = how flat its top is."""
    return lambda v: width * (1 - v**square) ** 0.5 * (low + belly * v * (1 - v))


def make_ear(s, height, width, cup=0.15, out=0.16, sweep=(-0.02, -0.1, 0.17), ridge=(0.006, 52), tragus=(), grid=(14, 26)):
    """`width`: half width at every height; `out`: how far the tip leans outwards; `sweep`: forwards and back."""
    nu, nv = grid
    verts, faces, mask = [], [], []

    def point(u, v, layer):
        w = width(v)
        x = u * w + s * (out * v * v)
        y = cup * (1 - 0.45 * v) * (1 - u * u) + sweep[0] + sweep[1] * v * v + sweep[2] * v**3
        ridges = ridge[0] * math.sin(v * ridge[1]) * (1 - abs(u)) * smoothstep(0.98, 0.7, v)
        rim = (1 - u * u) ** 0.35 if abs(u) < 1 else 0
        thick = 0.026 * rim * (1 - 0.5 * v)
        y += thick if layer == 0 else -thick + ridges
        return Vector((x, y, v * height - 0.06))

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
    ear = from_data("ear", verts, faces, "ear")
    layer = ear.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for poly in ear.data.polygons:
        for li in poly.loop_indices:
            layer.data[li].color = (*mask[ear.data.loops[li].vertex_index], 1.0)
    apply(ear, "WELD", merge_threshold=0.0004)
    parts = [ear]
    if tragus:
        # The little lobe in front of the ear canal.
        lobe = tube("tragus", [(s * x, y, z) for x, y, z, _ in tragus], [r for *_, r in tragus], 10, "ear")
        apply(lobe, "SMOOTH", factor=0.3, iterations=2)
        paint(lobe, lambda p, n, m: (0.85, 0.3, 0.2))
        parts.append(lobe)
    return shade_smooth(join(parts, "ear"))


def make_eye(at, radius):
    # The game shader draws iris and pupil from the object-space direction; -Y is the gaze.
    eye = sphere("eye", radius, (0, 0, 0), segments=32, rings=24, mat="eye")
    paint(eye, (1, 1, 1))
    eye.location = at
    return eye


def make_lid(s, at, radius, mask=(0.35, 0.35, 0.0), lashes=0):
    """Upper lid: a cap that rotates around X to blink. Lashes stand at its front edge."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=radius * 1.06)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.004], context="VERTS")
    lid = from_bmesh("lid", bm, "fur")
    shade_smooth(lid)
    paint(lid, mask)
    parts = [lid]
    for k in range(lashes):
        # Close together at the outer corner of the eye, the last one the longest.
        a = math.radians(66 - (lashes - 1 - k) * 15)
        root = Vector((s * math.sin(a), -math.cos(a), 0)) * radius * 1.05
        away = Vector((s * math.sin(a + 0.35), -math.cos(a + 0.35), 0))
        long = radius * (0.44 - 0.07 * (lashes - 1 - k))
        lash = tube("lash", [root + away * long * f + Vector((0, 0, h * long)) for f, h in ((0, 0), (0.4, -0.12), (0.75, -0.06), (1.0, 0.16))], [0.012, 0.0105, 0.007, 0.0012], 6, "skin")
        paint(lash, srgb("#1d1020"))
        parts.append(lash)
    out = join(parts, "lid")
    out.location = at
    return out


def make_nose(size=1.0, low="#5a2f3f", high="#c77b86", scale=(1, 1, 1)):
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
    paint(nose, lambda p, n, m: mix(srgb(low), srgb(high), smoothstep(-0.03, 0.05, p.z + 0.4 * max(0, n.z) * 0.05)))
    nose.scale = [size * k for k in scale]
    return nose


def horseshoe():
    """The nose of a horseshoe bat: a horseshoe around the nostrils, a ridge, and a pointed leaf above them."""
    rose, deep = srgb("#ffbdb8"), srgb("#c0626e")
    parts = []

    def sheet(rows, columns, at, colour):
        """A thin leaf with a round edge; `at(u, v)` gives the middle and half the thickness."""
        verts, faces = [], []
        for layer in (0, 1):
            for j in range(rows + 1):
                for i in range(columns + 1):
                    x, y, z, thick = at(i / columns * 2 - 1, j / rows)
                    verts.append((x, y + (thick if layer == 0 else -thick), z))
        n = columns + 1
        for layer in (0, 1):
            for j in range(rows):
                for i in range(columns):
                    a = layer * n * (rows + 1) + j * n + i
                    quad = (a, a + 1, a + n + 1, a + n)
                    faces.append(quad if layer else tuple(reversed(quad)))
        leaf = from_data("leaf", verts, faces, "skin")
        apply(leaf, "WELD", merge_threshold=0.0004)
        bpy.context.view_layer.objects.active = leaf
        bm = bmesh.new()
        bm.from_mesh(leaf.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(leaf.data)
        bm.free()
        paint(leaf, colour)
        parts.append(leaf)

    # The shoe: a broad band around the nostrils, open at the top, its ends turned outwards.
    def shoe(u, v):
        a = math.radians(-90 + (v * 2 - 1) * 138)
        end = abs(v * 2 - 1)
        r = 0.1 + 0.037 * u + 0.016 * end**4
        return (1.12 * r * math.cos(a) + 0.022 * math.copysign(end**6, math.cos(a)), -0.024 - 0.012 * (1 - end) - 0.006 * u, r * math.sin(a), 0.014 * (1 - u * u) ** 0.5)

    sheet(34, 6, shoe, lambda p, n, m: mix(deep, rose, 0.45 + 0.55 * smoothstep(0.06, 0.1, math.hypot(p.x / 1.12, p.z))))
    # Dents like the holes for the nails.
    for s in (1, -1):
        for k in range(3):
            x, y, z, _ = shoe(0.1, 0.5 + s * (0.1 + 0.115 * k))
            nail = sphere("nail", 0.0088, (x, y - 0.0125, z), (1, 0.45, 1), 8, 6, "skin")
            paint(nail, srgb("#8f3f50"))
            parts.append(nail)
    hollow = sphere("hollow", 0.076, (0, 0.002, -0.002), (1.12, 0.26, 0.98), 20, 12, "skin")
    paint(hollow, lambda p, n, m: mix(srgb("#8f4354"), srgb("#d98088"), smoothstep(0.02, 0.075, math.hypot(p.x, p.z))))
    parts.append(hollow)
    for s in (1, -1):
        hole = sphere("hole", 0.0125, (0, 0, 0), (0.62, 0.5, 1.4), 10, 8, "mouth")
        hole.matrix_basis = Matrix.LocRotScale(Vector((s * 0.034, -0.0185, -0.026)), Euler((0, math.radians(s * 24), 0)), None)
        paint(hole, srgb("#2f101c"))
        parts.append(hole)

    # The ridge in the middle, like the tongue of a bell.
    def ridge(u, v):
        w = 0.021 * (1 - 0.25 * v) * (1 + 0.5 * smoothstep(0.75, 0.95, v)) * (1 - smoothstep(0.93, 1.0, v)) ** 0.5
        return (u * w, -0.024 - 0.034 * math.sin(v * 2.4), -0.045 + 0.115 * v, 0.012 * (1 - u * u) ** 0.5)

    sheet(12, 6, ridge, lambda p, n, m: mix(deep, rose, smoothstep(-0.05, 0.05, p.z)))

    # The leaf that points up between the eyes, with a waist and a fold down the middle.
    def lancet(u, v):
        w = 0.1 * (1 - v) ** 0.8 * (0.62 + 0.75 * math.sin(min(1.0, v * 2.1) * math.pi) * (1 - v) + 0.35 * smoothstep(0.0, 0.25, v)) + 0.002
        return (u * w, 0.004 + 0.075 * v * v - 0.012 * v + 0.026 * u * u, 0.045 + v * 0.27, (0.014 - 0.008 * v) * (1 - u * u) ** 0.5)

    sheet(18, 8, lancet, lambda p, n, m: mix(rose, deep, max(0.8 * smoothstep(0.02, 0.0, abs(p.x)) * smoothstep(0.31, 0.12, p.z), 0.7 * smoothstep(0.1, 0.045, p.z))))
    return join(parts, "nose")

def make_smile(line, thick=1.0, extra=()):
    smile = tube("smile", line, [(0.0035 + 0.0065 * math.sin(math.pi * min(1, max(0, i / 32))) ** 0.6) * thick for i in range(33)], 8, "mouth")
    paint(smile, srgb("#3a1524"))
    return join([smile, *extra], "smile") if extra else smile


def tongue_tip(line, x):
    """Somebody can hardly wait for supper."""
    at = min(line, key=lambda v: abs(v.x - x))
    tip = sphere("tip", 0.036, tuple(at + Vector((0, -0.006, -0.016))), (1.0, 0.62, 1.15), 14, 10, "skin")
    paint(tip, lambda p, n, m: mix(srgb("#d9536f"), srgb("#ff9aa9"), smoothstep(-0.5, 0.6, n.z)))
    return tip


def make_open_mouth():
    """A wide laugh with raised corners, a tongue and two tiny fangs."""
    wide, up, down = 0.158, 0.03, 0.135
    cavity = sphere("cavity", 1.0, (0, 0, 0), (1, 1, 1), 40, 28, "mouth")
    for v in cavity.data.vertices:
        x, y, z = v.co
        v.co = Vector((x * wide, y * 0.07, z * (up if z > 0 else down) + 1.5 * (x * wide) ** 2))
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
    return join([cavity, tongue, *fangs], "mouth_open")


def make_fangs(line, at=0.072, long=1.0, sides=(1, -1)):
    out = []
    for s in sides:
        root = min(line, key=lambda v: abs(v.x - s * at))
        fang = tube("fang", [root + Vector(o) for o in [(0, 0.006, 0.01), (0, -0.006, -0.014 * long), (-s * 0.003, 0.0, -0.04 * long)]], [0.0125, 0.01, 0.0015], 10, "tooth")
        paint(fang, srgb("#fff8ea"))
        out.append(fang)
    return join(out, "fangs")


def make_foot(s, base, size=1.0, skin="#7d5563", claws="#2f2430", hairs=False):
    base = Vector(base)
    at = lambda x, y, z: base + Vector((x, y, z)) * size  # noqa: E731
    pieces = [tube("leg", [base, at(s * 0.02, 0.09, -0.03), at(s * 0.03, 0.17, -0.05)], [0.062, 0.045 * size, 0.05 * size], 10, "skin")]
    for k in range(3):
        a = (k - 1) * 0.42
        root = at(s * 0.03 + 0.03 * (k - 1), 0.18, -0.05)
        d = Vector((math.sin(a), math.cos(a), 0))
        toe = [root, root + (d * 0.055 + Vector((0, 0, 0.012))) * size, root + (d * 0.1 + Vector((0, 0, -0.012))) * size]
        pieces.append(tube("toe", toe, [0.03 * size, 0.026 * size, 0.02 * size], 8, "skin"))
        claw = [root + (d * 0.095 + Vector((0, 0, -0.008))) * size, root + (d * 0.13 + Vector((0, 0, -0.018))) * size, root + (d * 0.15 + Vector((0, 0, -0.05))) * size]
        pieces.append(tube("claw", claw, [0.016 * size, 0.011 * size, 0.002], 6, "claw"))
    foot = join(pieces, "foot")
    paint(foot, srgb(skin))
    paint(foot, srgb(claws), only="claw")
    if hairs:
        # Bristles for fishing insects out of the water.
        tufts = []
        for k in range(7):
            a = (k - 3) * 0.3
            root = at(s * 0.03 + 0.02 * (k - 3), 0.15, -0.035)
            d = Vector((math.sin(a), math.cos(a), 0.12))
            hair = tube("hair", [root, root + (d * 0.09 + Vector((0, 0, 0.02))) * size, root + (d * 0.17 + Vector((0, 0, -0.005))) * size], [0.007, 0.0055, 0.0012], 5, "skin")
            paint(hair, srgb("#d8c4bc"))
            tufts.append(hair)
        foot = join([foot, *tufts], "foot")
    return foot


# ------------------------------------------------------------------------------------- masks
# Each gets the place (heads: relative to the middle of the head) and the normal, and returns
# light belly, dark marking, length of the hair.


def usak_body(p, n):
    belly = smoothstep(0.1, -0.75, n.z) * smoothstep(0.55, 0.2, p.y)
    back = smoothstep(0.55, 0.95, n.z) * smoothstep(-0.3, 0.1, p.y) * 0.7
    collar = smoothstep(-0.12, -0.32, p.y)
    length = 0.62 + 0.55 * collar - 0.25 * smoothstep(0.35, 0.6, p.y)
    return (max(belly, collar * 0.55 * smoothstep(0.9, -0.2, n.z)), back, length)


def usak_head(q, n, near_eye, near_smile):
    front = smoothstep(-0.12, -0.36, q.y)
    muzzle = close(q, (0, -0.4, -0.15), 0.12, 0.32)
    cheeks = close(side(q), (0.3, -0.24, -0.2), 0.12, 0.3)
    around = smoothstep(0.32, 0.17, near_eye)
    light = max(muzzle, 0.8 * cheeks, 0.75 * around * front, 0.6 * smoothstep(-0.1, -0.4, q.z))
    crown = smoothstep(0.45, 0.9, n.z) * smoothstep(-0.32, -0.05, q.y) * 0.75
    stripe = smoothstep(0.1, 0.02, abs(q.x)) * smoothstep(0.02, 0.25, q.z) * front * 0.8
    length = 0.58 + 0.75 * cheeks * smoothstep(0.17, 0.3, near_eye) + 0.35 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.8 * max(muzzle, around)
    # The tuft between the ears is simply long fur.
    length += 1.5 * smoothstep(0.2, 0.03, abs(q.x)) * smoothstep(0.24, 0.4, q.z) * smoothstep(0.2, -0.02, q.y)
    # Short hair around the mouth, so that the smile is never hidden.
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    return (light, max(crown, stripe) * (1 - muzzle), max(0.06, length))


def vlnka_body(p, n):
    # Brown above, silver below, and a clear line between them like that of a boat.
    line = 0.02 + 0.1 * math.sin(p.y * 9)
    belly = smoothstep(line + 0.12, line - 0.12, n.z) * smoothstep(0.62, 0.5, p.y)
    collar = smoothstep(-0.12, -0.32, p.y)
    back = smoothstep(0.5, 0.95, n.z) * smoothstep(-0.35, 0.0, p.y) * 0.45
    return (belly, back, 0.6 + 0.45 * collar - 0.2 * smoothstep(0.35, 0.6, p.y))


def vlnka_head(q, n, near_eye, near_smile):
    # A light heart around eyes and nose.
    front = smoothstep(-0.02, -0.24, q.y)
    s = side(q)
    heart = max(close(s, (0.19, -0.33, 0.06), 0.18, 0.31), close(q, (0, -0.42, -0.17), 0.13, 0.33), 0.9 * close(s, (0.28, -0.24, -0.18), 0.12, 0.28))
    heart *= front * (1 - 0.95 * smoothstep(0.12, 0.02, abs(q.x)) * smoothstep(0.02, 0.18, q.z))
    light = max(heart, smoothstep(-0.12, -0.32, q.z))
    crown = smoothstep(0.35, 0.9, n.z) * smoothstep(-0.34, 0.0, q.y) * 0.4
    around = smoothstep(0.32, 0.17, near_eye)
    cheeks = close(s, (0.3, -0.2, -0.2), 0.1, 0.28)
    length = 0.56 + 0.7 * cheeks * smoothstep(0.17, 0.3, near_eye) + 0.35 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.8 * max(close(q, (0, -0.42, -0.15), 0.1, 0.28), around)
    # Two soft locks between the ears.
    length += 0.9 * smoothstep(0.24, 0.05, abs(q.x)) * smoothstep(0.26, 0.42, q.z) * smoothstep(0.18, -0.05, q.y)
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    return (light, crown * (1 - heart), max(0.06, length))


def vrapek_body(p, n):
    belly = smoothstep(0.15, -0.5, n.z)
    collar = smoothstep(-0.08, -0.3, p.y)
    # A dark V over the shoulders, where the wings lie.
    v = smoothstep(0.13, 0.03, abs(p.y + 0.12 - 0.55 * abs(p.x))) * smoothstep(0.2, 0.6, n.z)
    return (belly, max(0.75 * v, 0.35 * smoothstep(0.5, 0.95, n.z) * smoothstep(-0.1, 0.3, p.y)), 0.85 + 0.4 * collar)


def vrapek_head(q, n, near_eye, near_smile):
    s = side(q)
    front = smoothstep(-0.05, -0.3, q.y)
    around = smoothstep(0.27, 0.14, near_eye)
    face = close(q, (0, -0.42, -0.12), 0.2, 0.42)
    light = max(0.85 * face * (1 - 0.8 * around), 0.7 * smoothstep(-0.12, -0.36, q.z), 0.8 * close(s, (0.3, -0.18, -0.16), 0.1, 0.28))
    # Dark rings around the eyes, like spectacles.
    rings = around * front * 0.7
    crown = smoothstep(0.55, 0.95, n.z) * 0.35
    length = 0.82 + 0.5 * close(s, (0.32, -0.12, -0.16), 0.08, 0.3) + 0.25 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.82 * max(close(q, (0, -0.46, -0.05), 0.12, 0.3), around)
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    # None at all under the horseshoe and the leaf above it.
    bare = max(close(q, (0, -0.48, -0.11), 0.115, 0.16), close((q.x * 1.6, q.y, q.z), (0, -0.45, 0.06), 0.11, 0.17))
    return (light * (1 - bare), max(rings, crown * (1 - face), 0.9 * bare), max(0.06, length) * (1 - bare))


def rezek_body(p, n):
    # Sleek: hardly any drawing, and the hair lies close.
    belly = smoothstep(0.0, -0.8, n.z) * 0.8
    back = smoothstep(0.75, 1.0, n.z) * smoothstep(-0.25, 0.1, p.y) * 0.3
    return (belly, back, 0.42 + 0.16 * smoothstep(-0.12, -0.32, p.y))


def rezek_head(q, n, near_eye, near_smile):
    s = side(q)
    around = smoothstep(0.29, 0.16, near_eye)
    muzzle = close(q, (0, -0.42, -0.12), 0.16, 0.34)
    # Dark over the eyes and the bridge of the nose, light around the grin.
    mask = max(0.9 * close(q, (0, -0.46, 0.0), 0.07, 0.19), 0.8 * around * smoothstep(-0.12, -0.3, q.y), 0.7 * smoothstep(0.1, 0.03, abs(q.x)) * smoothstep(-0.15, -0.32, q.y) * smoothstep(0.36, 0.2, q.z))
    light = max(0.95 * close(s, (0.33, -0.18, -0.16), 0.08, 0.24), close(s, (0.08, -0.45, -0.2), 0.1, 0.22), 0.7 * smoothstep(-0.2, -0.4, q.z))
    dark = mask * (1 - 0.9 * light * smoothstep(-0.02, -0.12, q.z))
    length = 0.4 + 0.25 * close(s, (0.34, -0.1, -0.16), 0.08, 0.26)
    length *= 1 - 0.75 * max(muzzle, around)
    # A cowlick, combed back.
    length += 1.0 * close(q, (0.03, -0.1, 0.42), 0.04, 0.17)
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    return (light, dark, max(0.06, length))


def siska_body(p, n):
    belly = smoothstep(0.05, -0.6, n.z)
    collar = smoothstep(-0.05, -0.3, p.y)
    # Rows of darker tips, like the scales of a pine cone.
    rows = 0.5 + 0.5 * math.sin(p.y * 34 + 2.6 * math.cos(math.atan2(p.x, p.z) * 7))
    back = smoothstep(-0.1, 0.6, n.z) * (0.25 + 0.6 * smoothstep(0.35, 0.8, rows)) * smoothstep(-0.36, -0.1, p.y)
    return (max(belly, 0.35 * collar), back, 1.05 + 0.35 * collar)


def siska_head(q, n, near_eye, near_smile):
    s = side(q)
    around = smoothstep(0.31, 0.16, near_eye)
    muzzle = close(q, (0, -0.4, -0.12), 0.16, 0.31)
    cheeks = close(s, (0.33, -0.2, -0.19), 0.12, 0.27)
    light = max(cheeks, close(s, (0.05, -0.42, -0.2), 0.09, 0.19), 0.75 * smoothstep(-0.18, -0.36, q.z))
    dark = max(0.95 * close(q, (0, -0.43, -0.02), 0.09, 0.21), 0.85 * around * smoothstep(-0.1, -0.28, q.y)) * (1 - 0.9 * light * smoothstep(0.02, -0.1, q.z))
    crown = smoothstep(0.5, 0.95, n.z) * 0.35
    length = 0.95 + 0.75 * cheeks + 0.3 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.85 * max(muzzle, around)
    # A mop of hair.
    length += 1.1 * smoothstep(0.27, 0.05, abs(q.x)) * smoothstep(0.2, 0.4, q.z) * smoothstep(0.25, -0.1, q.y)
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    return (light, max(dark, crown * (1 - cheeks)), max(0.06, length))


def fousek_body(p, n):
    belly = smoothstep(0.12, -0.22, n.z - 0.05 * math.sin(p.y * 12)) * smoothstep(0.66, 0.5, p.y)
    collar = smoothstep(-0.12, -0.32, p.y)
    back = smoothstep(0.35, 0.9, n.z) * smoothstep(-0.32, 0.0, p.y) * 0.65
    return (max(belly, 0.45 * collar * smoothstep(0.95, 0.1, n.z)), back, 0.66 + 0.6 * collar - 0.2 * smoothstep(0.4, 0.66, p.y))


def fousek_head(q, n, near_eye, near_smile):
    s = side(q)
    front = smoothstep(-0.12, -0.36, q.y)
    around = smoothstep(0.28, 0.15, near_eye)
    muzzle = close(q, (0, -0.48, -0.15), 0.16, 0.36)
    light = max(muzzle, 0.55 * around * front, 0.95 * smoothstep(-0.1, -0.3, q.z), 0.6 * close(s, (0.32, -0.2, -0.15), 0.1, 0.27))
    crown = smoothstep(0.4, 0.9, n.z) * smoothstep(-0.34, -0.05, q.y) * 0.6
    stripe = smoothstep(0.13, 0.03, abs(q.x)) * smoothstep(-0.02, 0.2, q.z) * front * 0.7
    length = 0.62 + 0.8 * close(s, (0.33, -0.12, -0.2), 0.1, 0.3) * smoothstep(0.17, 0.3, near_eye) + 0.35 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.8 * max(muzzle, around)
    # His pride: a moustache on both sides of the nose, and a beard.
    tash = max(close(s, (0.07, -0.56, -0.135), 0.035, 0.075), close(s, (0.14, -0.5, -0.155), 0.03, 0.08))
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    length = max(length, 1.15 * tash, 0.9 * close(q, (0, -0.42, -0.36), 0.05, 0.16))
    return (light * (1 - 0.6 * tash), max(max(crown, stripe) * (1 - muzzle), 0.8 * tash), max(0.06, length))


def tlapka_body(p, n):
    belly = smoothstep(-0.05, -0.6, n.z) * 0.85
    # A lighter print of a paw on her back.
    pads = max(close((p.x, p.y, 0), (0, 0.2, 0), 0.07, 0.12), *(close((p.x, p.y, 0), (x, y, 0), 0.03, 0.06) for x, y in ((-0.13, 0.04), (-0.05, -0.03), (0.05, -0.03), (0.13, 0.04))))
    print_ = pads * smoothstep(0.3, 0.7, n.z)
    back = smoothstep(0.1, 0.7, n.z) * 0.75 * (1 - print_)
    return (max(belly, 0.8 * print_), back, 0.62 + 0.4 * smoothstep(-0.12, -0.32, p.y))


def tlapka_head(q, n, near_eye, near_smile):
    s = side(q)
    front = smoothstep(-0.08, -0.28, q.y)
    around = smoothstep(0.31, 0.18, near_eye)
    muzzle = close(q, (0, -0.42, -0.13), 0.12, 0.29)
    # Dark, with two light dots above the eyes and a light chin.
    dots = close(s, (0.15, -0.34, 0.27), 0.03, 0.09)
    light = max(dots, close(s, (0.05, -0.43, -0.21), 0.08, 0.17), 0.9 * smoothstep(-0.2, -0.34, q.z), 0.6 * close(s, (0.32, -0.18, -0.16), 0.08, 0.24))
    dark = max(0.9 * close(q, (0, -0.44, -0.02), 0.09, 0.22), 0.85 * around * front, 0.5 * smoothstep(0.3, 0.9, n.z)) * (1 - dots) * (1 - 0.9 * light * smoothstep(0.0, -0.12, q.z))
    length = 0.56 + 0.5 * close(s, (0.32, -0.14, -0.18), 0.08, 0.27) * smoothstep(0.17, 0.3, near_eye) + 0.35 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.8 * max(muzzle, around)
    # A crest that stands up.
    length += 1.5 * smoothstep(0.09, 0.02, abs(q.x)) * smoothstep(0.2, 0.36, q.z) * smoothstep(0.3, -0.15, q.y)
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    return (light, dark, max(0.06, length))


def luna_body(p, n):
    belly = smoothstep(0.1, -0.6, n.z)
    collar = smoothstep(-0.02, -0.3, p.y)
    # A silver line along the spine that fades on both sides.
    spine = smoothstep(0.16, 0.02, abs(p.x)) * smoothstep(0.3, 0.8, n.z) * smoothstep(-0.3, 0.05, p.y)
    return (max(belly, 0.7 * collar), 0.8 * spine, 0.75 + 0.95 * collar - 0.25 * smoothstep(0.35, 0.6, p.y))


def luna_head(q, n, near_eye, near_smile):
    s = side(q)
    front = smoothstep(-0.12, -0.36, q.y)
    around = smoothstep(0.32, 0.17, near_eye)
    muzzle = close(q, (0, -0.42, -0.15), 0.12, 0.31)
    cheeks = close(s, (0.31, -0.2, -0.18), 0.12, 0.3)
    light = max(muzzle, cheeks, 0.8 * around * front, smoothstep(-0.1, -0.36, q.z))
    # Silver-blue between the ears and at the outer corners of the eyes.
    wings = close(s, (0.36, -0.22, 0.12), 0.03, 0.13) * 0.75
    crown = smoothstep(0.35, 0.9, n.z) * smoothstep(-0.22, 0.05, q.y) * 0.65
    length = 0.62 + 1.05 * cheeks * smoothstep(0.17, 0.3, near_eye) + 0.4 * smoothstep(0.05, 0.3, q.y)
    length *= 1 - 0.8 * max(muzzle, around)
    length += 1.7 * smoothstep(0.22, 0.03, abs(q.x)) * smoothstep(0.24, 0.4, q.z) * smoothstep(0.2, -0.02, q.y)
    length *= 0.25 + 0.75 * smoothstep(0.02, 0.07, near_smile)
    # The moon on her forehead is drawn by the shader; the hair there is short.
    length *= 1 - 0.7 * close(q, (0, -0.36, 0.25), 0.08, 0.17)
    return (light, max(wings, crown), max(0.06, length))


# -------------------------------------------------------------------------------------- bats


def pair(radius, at, scale=(1, 1, 1)):
    x, y, z = at
    return [(radius, (x, y, z), scale), (radius, (-x, y, z), scale)]


BATS = {
    # Brown long-eared bat: the player's own.
    "usak": {
        "body": [
            (0.34, (0, -0.02, 0.0), (1.02, 1.35, 0.98)),
            (0.33, (0, -0.24, 0.02), (1.12, 1.0, 1.05)),
            (0.25, (0, 0.33, -0.02), (0.95, 1.15, 0.9)),
            *pair(0.17, (0.23, -0.2, 0.08)),
            *pair(0.13, (0.13, 0.47, -0.07), (1, 1.3, 1)),
        ],
        "body_tris": 3600,
        "body_mask": usak_body,
        "head": [
            (0.43, (0, 0, 0), (1.08, 0.98, 0.95)),
            *pair(0.21, (0.245, -0.13, -0.11), (1.05, 0.95, 0.88)),
            (0.165, (0, -0.36, -0.125), (1.2, 0.95, 0.82)),
            *pair(0.19, (0.2, 0.02, 0.28), (1.0, 0.8, 0.9)),
            (0.12, (0, -0.24, -0.3), (1.5, 1.0, 0.8)),
        ],
        "head_tris": 4200,
        "head_mask": usak_head,
        "eyes": (0.188, -0.265, 0.05, 0.168),
        "smile": {},
        "ear": {
            "at": (0.235, 0.03, 0.3),
            "tilt": (4, 17, 14),
            "height": 1.0,
            "width": lambda v: 0.265 * (1 - v**2.6) ** 0.8 * (0.72 + 1.25 * v * (1 - v)),
            "tragus": ((0.0, -0.05, -0.02, 0.05), (0.012, -0.085, 0.13, 0.038), (0.03, -0.1, 0.27, 0.006)),
        },
        "nose": ({}, (0, -0.53, -0.055)),
        "mouth": (1.0, (0, -0.455, -0.19)),
        "fangs": {},
        "foot": ((0.14, 0.52, -0.1), {}),
    },
    # Daubenton's bat: sweet, silver below, big feet.
    "vlnka": {
        "body": [
            (0.33, (0, -0.02, 0.0), (1.0, 1.32, 0.98)),
            (0.32, (0, -0.24, 0.02), (1.1, 1.0, 1.05)),
            (0.25, (0, 0.32, -0.02), (0.98, 1.1, 0.92)),
            *pair(0.16, (0.23, -0.2, 0.08)),
            *pair(0.135, (0.14, 0.45, -0.07), (1, 1.3, 1)),
        ],
        "body_tris": 3000,
        "body_mask": vlnka_body,
        "head": [
            (0.43, (0, 0, 0), (1.07, 0.97, 0.97)),
            *pair(0.205, (0.255, -0.15, -0.13), (1.05, 0.95, 0.92)),
            (0.145, (0, -0.35, -0.125), (1.15, 0.92, 0.8)),
            *pair(0.15, (0.26, 0.02, 0.2), (1.0, 0.8, 0.9)),
            (0.12, (0, -0.24, -0.3), (1.5, 1.0, 0.8)),
        ],
        "head_tris": 3600,
        "head_mask": vlnka_head,
        "eyes": (0.19, -0.268, 0.035, 0.178),
        "lid": {"mask": (0.5, 0.25, 0.0), "lashes": 3},
        "smile": {"width": 0.15, "height": -0.168, "dip": 0.03, "corner": 0.055},
        "ear": {
            "at": (0.29, 0.03, 0.24),
            "tilt": (0, 32, 12),
            "height": 0.52,
            "width": round_ear(0.2, 3.4, 1.1, 0.78),
            "cup": 0.12,
            "out": 0.05,
            "sweep": (-0.02, -0.05, 0.05),
            "ridge": (0.005, 30),
            "tragus": ((0.0, -0.05, -0.02, 0.04), (0.01, -0.075, 0.09, 0.028), (0.02, -0.08, 0.2, 0.006)),
            "grid": (12, 16),
        },
        "nose": ({"size": 0.88, "low": "#7a4450", "high": "#e79aa0"}, (0, -0.492, -0.06)),
        "mouth": (0.92, (0, -0.44, -0.185)),
        "fangs": {"at": 0.062, "long": 0.75},
        "foot": ((0.15, 0.5, -0.1), {"size": 1.55, "skin": "#a8727a", "hairs": True}),
    },
    # Lesser horseshoe bat: a small round one with a horseshoe on his nose.
    "vrapek": {
        "body": [
            (0.36, (0, -0.02, -0.01), (1.06, 1.12, 1.08)),
            (0.33, (0, -0.22, 0.01), (1.12, 1.0, 1.06)),
            (0.27, (0, 0.24, -0.03), (1.0, 1.05, 0.98)),
            *pair(0.16, (0.24, -0.18, 0.08)),
            *pair(0.12, (0.12, 0.38, -0.09), (1, 1.3, 1)),
        ],
        "body_tris": 2600,
        "body_mask": vrapek_body,
        "head": [
            (0.435, (0, 0, 0), (1.06, 0.98, 0.98)),
            *pair(0.2, (0.25, -0.12, -0.14), (1.05, 0.95, 0.9)),
            (0.175, (0, -0.33, -0.1), (1.15, 0.85, 0.95)),
            *pair(0.17, (0.22, 0.02, 0.26), (1.0, 0.8, 0.9)),
            (0.11, (0, -0.24, -0.3), (1.4, 1.0, 0.8)),
        ],
        "head_tris": 3400,
        "head_mask": vrapek_head,
        "eyes": (0.222, -0.275, 0.09, 0.142),
        "lid": {"mask": (0.15, 0.75, 0.0)},
        "smile": {"width": 0.13, "height": -0.232, "dip": 0.018, "corner": 0.045},
        "ear": {
            "at": (0.25, 0.04, 0.28),
            "tilt": (-2, 25, 22),
            "height": 0.74,
            "width": lambda v: 0.235 * (1 - v) ** 0.66 * (0.66 + 2.0 * v * (1 - v)) + 0.002,
            "cup": 0.16,
            "out": 0.1,
            "sweep": (-0.02, -0.08, 0.2),
            "ridge": (0.007, 62),
            # No tragus: a fold at the outer side instead.
            "tragus": ((0.06, -0.05, -0.03, 0.055), (0.13, -0.075, 0.06, 0.055), (0.17, -0.06, 0.15, 0.012)),
            "grid": (12, 22),
        },
        "nose": ("horseshoe", (0, -0.475, -0.11)),
        "mouth": (0.72, (0, -0.42, -0.24)),
        "foot": ((0.12, 0.42, -0.12), {"size": 0.8, "skin": "#8f6a74"}),
    },
    # Noctule: sleek and cheeky, the fastest of them.
    "rezek": {
        "body": [
            (0.31, (0, 0.0, 0.0), (1.04, 1.6, 0.94)),
            (0.33, (0, -0.24, 0.02), (1.18, 1.02, 1.02)),
            (0.22, (0, 0.4, -0.02), (0.95, 1.3, 0.88)),
            *pair(0.17, (0.26, -0.2, 0.07)),
            *pair(0.115, (0.12, 0.54, -0.06), (1, 1.3, 1)),
        ],
        "body_tris": 3000,
        "body_mask": rezek_body,
        "head": [
            (0.43, (0, 0, 0), (1.1, 0.99, 0.92)),
            *pair(0.215, (0.26, -0.11, -0.12), (1.0, 1.0, 0.9)),
            (0.19, (0, -0.335, -0.115), (1.32, 0.98, 0.82)),
            (0.13, (0, -0.24, -0.29), (1.6, 1.0, 0.8)),
        ],
        "head_tris": 3600,
        "head_mask": rezek_head,
        "eyes": (0.198, -0.275, 0.06, 0.16),
        "lid": {"mask": (0.0, 0.7, 0.0)},
        "smile": {"width": 0.2, "height": -0.178, "dip": 0.02, "corner": 0.04, "skew": 0.06},
        "ear": {
            "at": (0.36, 0.05, 0.16),
            "tilt": (-10, 50, 16),
            "height": 0.46,
            "width": lambda v: 0.2 * (1 - v**2.2) ** 0.6 * (0.94 + 0.45 * v * (1 - v)),
            "cup": 0.13,
            "out": 0.12,
            "sweep": (-0.02, 0.02, 0.1),
            "ridge": (0.006, 24),
            # Like a tiny mushroom.
            "tragus": ((0.0, -0.05, -0.02, 0.026), (0.0, -0.085, 0.06, 0.024), (0.005, -0.1, 0.105, 0.046), (0.005, -0.1, 0.135, 0.02)),
            "grid": (14, 14),
        },
        "nose": ({"size": 1.12, "low": "#24121a", "high": "#7a4a4c", "scale": (1.15, 1, 0.92)}, (0, -0.53, -0.05)),
        "brows": {"at": (0.195, 0.225), "wide": 0.17, "thick": 0.021, "tilt": (12, -10), "lift": (0.055, -0.004), "hair": 0.22},
        "mouth": (1.02, (0, -0.465, -0.19)),
        "fangs": {"at": 0.085, "long": 1.3},
        "foot": ((0.13, 0.6, -0.09), {"size": 0.95, "skin": "#4a2f34"}),
    },
    # Nathusius' pipistrelle: a hungry ball of fluff.
    "siska": {
        "body": [
            (0.375, (0, -0.02, -0.01), (1.06, 1.1, 1.02)),
            (0.34, (0, -0.22, 0.02), (1.12, 1.0, 1.05)),
            (0.29, (0, 0.24, -0.03), (1.0, 1.0, 0.95)),
            *pair(0.16, (0.25, -0.18, 0.08)),
            *pair(0.125, (0.14, 0.38, -0.09), (1, 1.2, 1)),
        ],
        "body_tris": 2600,
        "body_mask": siska_body,
        "head": [
            (0.43, (0, 0, 0), (1.08, 0.98, 0.97)),
            *pair(0.265, (0.265, -0.13, -0.145), (1.08, 0.98, 0.92)),
            (0.135, (0, -0.345, -0.11), (1.15, 0.95, 0.8)),
            *pair(0.14, (0.25, 0.02, 0.24), (1.0, 0.8, 0.9)),
            (0.12, (0, -0.22, -0.31), (1.7, 1.0, 0.8)),
        ],
        "head_tris": 3600,
        "head_mask": siska_head,
        "eyes": (0.178, -0.278, 0.055, 0.162),
        "lid": {"mask": (0.0, 0.9, 0.0), "lashes": 2},
        "smile": {"width": 0.135, "height": -0.158, "dip": 0.03, "corner": 0.05},
        "tongue": 0.07,
        "ear": {
            "at": (0.275, 0.03, 0.27),
            "tilt": (0, 27, 14),
            "height": 0.4,
            "width": round_ear(0.17, 2.6, 0.8, 0.95),
            "cup": 0.11,
            "out": 0.03,
            "sweep": (-0.02, -0.04, 0.03),
            "ridge": (0.005, 24),
            "tragus": ((0.0, -0.05, -0.02, 0.032), (0.006, -0.07, 0.07, 0.024), (0.012, -0.075, 0.13, 0.012)),
            "grid": (12, 13),
        },
        "nose": ({"size": 0.86, "low": "#1e1014", "high": "#6a4444"}, (0, -0.482, -0.052)),
        "mouth": (0.92, (0, -0.435, -0.175)),
        "fangs": {"at": 0.055, "long": 0.7},
        "foot": ((0.14, 0.43, -0.12), {"size": 0.85, "skin": "#5a3a38"}),
    },
    # Greater mouse-eared bat: the strong one with the moustache.
    "fousek": {
        "body": [
            (0.36, (0, -0.02, -0.01), (1.08, 1.32, 1.0)),
            (0.38, (0, -0.24, 0.0), (1.24, 1.0, 1.04)),
            (0.26, (0, 0.34, -0.02), (1.0, 1.15, 0.92)),
            *pair(0.22, (0.31, -0.2, 0.07)),
            *pair(0.145, (0.15, 0.47, -0.07), (1, 1.3, 1)),
        ],
        "body_tris": 3400,
        "body_mask": fousek_body,
        "head": [
            (0.43, (0, 0, 0), (1.09, 1.0, 0.95)),
            *pair(0.215, (0.255, -0.13, -0.13), (1.05, 0.98, 0.95)),
            (0.19, (0, -0.4, -0.135), (1.2, 1.0, 0.82)),
            *pair(0.18, (0.23, 0.02, 0.25), (1.0, 0.8, 0.9)),
            (0.15, (0, -0.26, -0.3), (1.5, 1.05, 0.85)),
        ],
        "head_tris": 3800,
        "head_mask": fousek_head,
        "eyes": (0.2, -0.29, 0.07, 0.148),
        "lid": {"mask": (0.35, 0.35, 0.0)},
        "smile": {"width": 0.15, "height": -0.225, "dip": 0.02, "corner": 0.04},
        "ear": {
            "at": (0.27, 0.04, 0.27),
            "tilt": (2, 25, 14),
            "height": 0.7,
            "width": round_ear(0.225, 2.9, 1.15, 0.74),
            "cup": 0.15,
            "out": 0.08,
            "sweep": (-0.02, -0.08, 0.1),
            "ridge": (0.006, 40),
            "tragus": ((0.0, -0.05, -0.02, 0.045), (0.012, -0.08, 0.1, 0.032), (0.026, -0.09, 0.25, 0.005)),
            "grid": (12, 20),
        },
        "nose": ({"size": 1.22, "low": "#6a3a44", "high": "#d99a9c", "scale": (1.08, 1, 1)}, (0, -0.605, -0.06)),
        "brows": {"at": (0.2, 0.235), "wide": 0.2, "thick": 0.034, "tilt": (-9, -9), "lift": (0.0, 0.0), "hair": 0.4},
        "whiskers": 5,
        "mouth": (1.0, (0, -0.52, -0.235)),
        "foot": ((0.16, 0.54, -0.1), {"size": 1.15, "skin": "#9a6f72"}),
    },
    # Common pipistrelle: tiny, dark, and always the first to be ready.
    "tlapka": {
        "body": [
            (0.32, (0, -0.02, 0.0), (1.02, 1.28, 0.98)),
            (0.32, (0, -0.23, 0.02), (1.1, 1.0, 1.04)),
            (0.235, (0, 0.3, -0.02), (0.96, 1.1, 0.92)),
            *pair(0.16, (0.23, -0.19, 0.08)),
            *pair(0.12, (0.13, 0.42, -0.07), (1, 1.3, 1)),
        ],
        "body_tris": 3400,
        "body_mask": tlapka_body,
        "head": [
            (0.43, (0, 0, 0), (1.06, 0.98, 0.98)),
            *pair(0.19, (0.25, -0.14, -0.13), (1.05, 0.95, 0.9)),
            (0.135, (0, -0.35, -0.13), (1.1, 0.95, 0.8)),
            *pair(0.15, (0.21, 0.0, 0.27), (1.0, 0.8, 0.9)),
            (0.11, (0, -0.24, -0.3), (1.4, 1.0, 0.8)),
        ],
        "head_tris": 3600,
        "head_mask": tlapka_head,
        "eyes": (0.198, -0.258, 0.04, 0.19),
        "lid": {"mask": (0.0, 0.85, 0.0), "lashes": 2},
        "smile": {"width": 0.13, "height": -0.178, "dip": 0.024, "corner": 0.05, "skew": -0.012},
        "ear": {
            "at": (0.225, 0.02, 0.32),
            "tilt": (8, 15, 12),
            "height": 0.46,
            "width": lambda v: 0.185 * (1 - v**1.9) ** 0.62 * (0.92 + 0.35 * v * (1 - v)),
            "cup": 0.12,
            "out": 0.03,
            "sweep": (-0.02, -0.02, 0.03),
            "ridge": (0.005, 26),
            "tragus": ((0.0, -0.05, -0.02, 0.034), (0.006, -0.072, 0.08, 0.025), (0.012, -0.078, 0.16, 0.012)),
            "grid": (12, 14),
        },
        "nose": ({"size": 0.82, "low": "#190d14", "high": "#5f3f4a"}, (0, -0.485, -0.065)),
        "mouth": (0.86, (0, -0.44, -0.19)),
        "fangs": {"at": 0.055, "long": 0.8},
        "foot": ((0.13, 0.46, -0.1), {"size": 1.05, "skin": "#5a3b46"}),
    },
    # The white bat of the legend: long ears again, slender and silky.
    "luna": {
        "body": [
            (0.32, (0, -0.01, 0.0), (1.0, 1.4, 0.97)),
            (0.32, (0, -0.24, 0.02), (1.1, 1.0, 1.05)),
            (0.235, (0, 0.34, -0.02), (0.95, 1.2, 0.9)),
            *pair(0.16, (0.23, -0.2, 0.08)),
            *pair(0.12, (0.125, 0.48, -0.07), (1, 1.3, 1)),
        ],
        "body_tris": 3200,
        "body_mask": luna_body,
        "head": [
            (0.43, (0, 0, 0), (1.06, 0.98, 0.96)),
            *pair(0.2, (0.245, -0.14, -0.12), (1.05, 0.95, 0.9)),
            (0.145, (0, -0.36, -0.13), (1.12, 0.98, 0.8)),
            *pair(0.18, (0.21, 0.02, 0.28), (1.0, 0.8, 0.9)),
            (0.11, (0, -0.24, -0.3), (1.4, 1.0, 0.8)),
        ],
        "head_tris": 3800,
        "head_mask": luna_head,
        "eyes": (0.188, -0.265, 0.045, 0.172),
        "lid": {"mask": (0.2, 0.6, 0.0), "lashes": 3},
        "smile": {"width": 0.14, "height": -0.176, "dip": 0.03, "corner": 0.048},
        "ear": {
            "at": (0.235, 0.03, 0.3),
            "tilt": (3, 20, 14),
            "height": 1.08,
            "width": lambda v: 0.245 * (1 - v**2.0) ** 0.92 * (0.68 + 1.35 * v * (1 - v)) + 0.001,
            "cup": 0.15,
            "out": 0.24,
            "sweep": (-0.02, -0.12, 0.26),
            "tragus": ((0.0, -0.05, -0.02, 0.045), (0.012, -0.085, 0.13, 0.034), (0.03, -0.1, 0.28, 0.006)),
            "grid": (12, 24),
        },
        "nose": ({"size": 0.86, "low": "#8a6a96", "high": "#f2b8cc"}, (0, -0.507, -0.062)),
        "mouth": (0.92, (0, -0.45, -0.188)),
        "fangs": {"at": 0.062, "long": 0.75},
        "foot": ((0.13, 0.52, -0.1), {"size": 0.95, "skin": "#c79ab4", "claws": "#6a5f8a"}),
    },
}

EYES = {name: [HEAD + Vector((s * bat["eyes"][0], bat["eyes"][1], bat["eyes"][2])) for s in (1, -1)] for name, bat in BATS.items()}


def make_brow(head, s, at, wide, thick, tilt, lift, hair):
    x, z = at
    k = 0 if s == 1 else 1
    points, radii = [], []
    for i in range(9):
        t = i / 8 * 2 - 1
        points.append(on_head(head, s * (x + t * wide * 0.5), z + lift[k] + 0.03 * (1 - t * t) + math.tan(math.radians(tilt[k])) * t * wide * 0.5, thick * 0.45))
        radii.append(thick * (1 - abs(t) ** 3) ** 0.5 * (1 - 0.3 * t) + 0.003)
    brow = tube("brow", points, radii, 10, "fur")
    paint(brow, (0.0, 1.0, hair))
    return brow


def make_whiskers(count):
    out = []
    for s in (1, -1):
        for k in range(count):
            t = k / (count - 1)
            root = HEAD + Vector((s * (0.115 + 0.02 * (k % 2)), -0.52, -0.1 - 0.045 * t))
            d = Vector((s * 1.0, -0.12 + 0.1 * t, 0.34 - 0.8 * t)).normalized()
            long = 0.42 - 0.08 * abs(t - 0.4)
            hair = [root, root + d * long * 0.5 + Vector((0, 0, 0.012)), root + d * long + Vector((0, 0.05, -0.035 - 0.03 * t))]
            w = tube("whisker", hair, [0.0075, 0.0058, 0.0014], 5, "skin")
            apply(w, "SUBSURF", levels=1)
            paint(w, srgb("#f2ece6"))
            out.append(w)
    return join(out, "whiskers")


def build(name):
    """All parts of one bat, as objects with their pivots."""
    bat = BATS[name]
    prefix = "" if name == "usak" else f"{name}_"
    out = []

    def part(obj, called, at):
        obj.name = obj.data.name = prefix + called
        pivot(obj, at)
        out.append(obj)

    body = melt("body", bat["body"], 0.022, 14, bat["body_tris"])
    paint(body, lambda p, n, m: bat["body_mask"](p, n))
    part(body, "body", (0, 0, 0))

    head, eyes = make_head(bat)
    line = smile_line(head, **bat["smile"])
    brows = [make_brow(head, s, **bat["brows"]) for s in (1, -1)] if "brows" in bat else []
    ball = bat["eyes"][3]

    def coat(p, n, m):
        near_eye = min((p - e).length for e in eyes)
        light, dark, length = bat["head_mask"](p - HEAD, n, near_eye, min((p - s).length for s in line))
        # No hair may stand in front of an eye.
        return (light, dark, length * smoothstep(ball * 0.99, ball * 1.09, near_eye) if prefix else length)

    paint(head, coat)
    part(head, "head", NECK)

    ear = dict(bat["ear"])
    at, tilt = Vector(ear.pop("at")), ear.pop("tilt")
    for s, tag in ((1, "l"), (-1, "r")):
        place = HEAD + Vector((s * at.x, at.y, at.z))
        obj = make_ear(s, **ear)
        obj.matrix_basis = Matrix.LocRotScale(place, Euler((math.radians(tilt[0]), math.radians(s * tilt[1]), math.radians(s * tilt[2]))), None)
        bake_transform(obj)
        part(obj, f"ear_{tag}", place)

    def share(called, at, size):
        """The game takes the part of the hero and puts it here."""
        obj = link(bpy.data.objects.new(prefix + called, None))
        obj.location = at
        obj.scale = (size, size, size)
        out.append(obj)

    radius = bat["eyes"][3]
    for s, tag, e in ((1, "l", eyes[0]), (-1, "r", eyes[1])):
        if prefix:
            share(f"eye_{tag}", e, radius / BATS["usak"]["eyes"][3])
        else:
            part(make_eye(e, radius), f"eye_{tag}", e)
        part(make_lid(s, e, radius, **bat.get("lid", {})), f"lid_{tag}", e)

    kind, at = bat["nose"]
    nose = horseshoe() if kind == "horseshoe" else make_nose(**kind)
    nose.location = HEAD + Vector(at)
    part(nose, "nose", HEAD + Vector((0, -0.36, -0.12)))

    extra = [tongue_tip(line, bat["tongue"])] if "tongue" in bat else []
    part(make_smile(line, extra=extra), "mouth_smile", HEAD + Vector((0, -0.36, -0.16)))
    size, at = bat["mouth"]
    if prefix:
        share("mouth_open", HEAD + Vector(at) + Vector((0, 0.055, 0.02)) * size, size)
    else:
        mouth = make_open_mouth()
        mouth.location = HEAD + Vector(at)
        part(mouth, "mouth_open", HEAD + Vector(at) + Vector((0, 0.055, 0.02)))
    if "fangs" in bat:
        part(make_fangs(line, **bat["fangs"]), "fangs", HEAD + Vector((0, -0.36, -0.16)))
    for brow, tag in zip(brows, "lr"):
        part(brow, f"brow_{tag}", NECK)
    if "whiskers" in bat:
        part(make_whiskers(bat["whiskers"]), "whiskers", NECK)

    base, foot = bat["foot"]
    for s, tag in ((1, "l"), (-1, "r")):
        at = (s * base[0], base[1], base[2])
        part(make_foot(s, at, **foot), f"foot_{tag}", at)
    return out


if __name__ == "__main__":
    reset()
    names = [a for a in sys.argv[sys.argv.index("--") + 1 :] if a in BATS] if "--" in sys.argv else list(BATS)
    parts = [obj for name in names for obj in build(name)]
    tidy_uv(parts)
    export(os.path.join(CAPTURES, "crew.glb"), parts)

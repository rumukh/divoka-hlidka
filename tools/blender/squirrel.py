"""The postwoman of world 2, her four colleagues, and everything they can wear.

Exports public/models/squirrel.glb. Every top-level object is one part; its origin is its pivot. The parts of an
animal start with its name (`vlocka_head`, `zrzka_tail_3`), what all of them share with `post_` (paws, eyes, `post_hat_*`,
`post_bag_*`, `post_strap_*`, `post_neck_*`). To build only some of them, for a quick look:

    blender --background --factory-startup --python tools/blender/squirrel.py -- vlocka clothes
    studio.html?show=squirrel&model=/.captures/models/squirrel.glb

An animal is one soft skin, cut into parts at the joints. The cut edges keep the normals of the whole skin, and the game
bends both sides of a cut together (src/view/round/squirrel-rig.ts), so that no seam can open. All five have their joints at
the same places; only what is around them differs.

They stand upright with bent arms and legs, half-way between everything they do later. Vertex colours of `fur` are masks,
because the child chooses the colours: R light belly, G dark marking, B length of the hair, A shade (baked occlusion).
Front is -Y, up is +Z (see docs/art-bible.md).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

# ------------------------------------------------------------------------------------ joints
# Places in the resting pose; those of the left side (+X), the right one mirrors them.

# The head is at the same place for all five, so that every hat fits every head.
HEAD = Vector((0, -0.035, 0.945))
CHEST = Vector((0, 0.0, 0.585))
HIPS = Vector((0, 0.01, 0.34))
SHOULDER = Vector((0.135, -0.02, 0.605))
ELBOW = SHOULDER + Vector((0.78, -0.56, -0.28)).normalized() * 0.22
WRIST = ELBOW + Vector((0.62, -0.78, -0.10)).normalized() * 0.22
HIP = Vector((0.125, -0.03, 0.285))
KNEE = HIP + Vector((0.66, -0.66, -0.35)).normalized() * 0.21
ANKLE = KNEE + Vector((0.5, -0.33, -0.80)).normalized() * 0.23
TAIL = Vector((0, 0.17, 0.235))
TAIL_PIECES = 6

reset()
PARTS = []


def pivot(obj, name, at):
    """Moves the origin of a part to `at` (world), keeping the surface where it is."""
    bake_transform(obj)
    obj.data.transform(Matrix.Translation(-Vector(at)))
    obj.location = at
    obj.name = obj.data.name = name
    PARTS.append(obj)
    return obj


def mirrored(p, s):
    return Vector((p[0] * s, p[1], p[2]))


def close(a, b, inner, outer):
    """1 near a point, 0 far from it."""
    return smoothstep(outer, inner, (Vector(a) - Vector(b)).length)


def side(q):
    """The same point on the left half: they are symmetrical."""
    return Vector((abs(q.x), q.y, q.z))


def pair(radius, at, scale=(1, 1, 1)):
    x, y, z = at
    return [(radius, (x, y, z), scale), (radius, (-x, y, z), scale)]


def limb(points, radii, steps=6):
    """Balls along a bent line, on both sides."""
    out = []
    for (a, ra), (b, rb) in zip(zip(points, radii), zip(points[1:], radii[1:])):
        for i in range(steps + 1):
            t = i / steps
            out += pair(ra + (rb - ra) * t, tuple(Vector(a).lerp(Vector(b), t)))
    return out


# -------------------------------------------------------------------------------------- fur


def melt(name, balls, voxel, smooth, tris):
    out = voxel_union([sphere(f"_{i}", r, at, scale) for i, (r, at, scale) in enumerate(balls)], name, voxel=voxel, smooth=smooth, mat="fur")
    return out if tris is None else decimate(out, tris)


def occlusion(obj, others=(), distance=0.4, samples=48, strength=0.8):
    """Light that reaches every vertex, 0 to 1."""
    deps = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(o, deps) for o in (obj, *others)]
    rays = []
    for i in range(samples):
        u, a = (i + 0.5) / samples, i * 2.399963
        r = math.sqrt(u)
        rays.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    out = []
    for v in obj.data.vertices:
        turn = Vector((0, 0, 1)).rotation_difference(v.normal)
        origin = v.co + v.normal * 0.02
        hit = 0.0
        for ray in rays:
            best = distance
            for tree in trees:
                found = tree.ray_cast(origin, turn @ ray, distance)
                if found[0] is not None:
                    best = min(best, found[3])
            hit += 1 - best / distance
        out.append(1 - strength * hit / samples)
    return out


def coat(obj, mask, shade=None):
    """Paints the masks: `mask(place, normal)` returns light, dark, length."""
    mesh = obj.data
    layer = mesh.color_attributes.get(COLOR) or mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    mesh.color_attributes.active_color = layer
    tones = [(*(max(0.0, min(1.0, c)) for c in mask(v.co, v.normal)), shade[v.index] if shade else 1.0) for v in mesh.vertices]
    for loop in mesh.loops:
        layer.data[loop.index].color = tones[loop.vertex_index]
    return obj


def cut(obj, owner, pivots, prefix):
    """Cuts a painted skin into parts. `owner(place)` says to which part a face belongs."""
    mesh = obj.data
    layer = mesh.color_attributes[COLOR]
    tone = [None] * len(mesh.vertices)
    for loop in mesh.loops:
        tone[loop.vertex_index] = tuple(layer.data[loop.index].color)
    groups = {}
    for poly in mesh.polygons:
        groups.setdefault(owner(poly.center), []).append(tuple(poly.vertices))
    for name, faces in groups.items():
        used = sorted({v for f in faces for v in f})
        index = {v: i for i, v in enumerate(used)}
        part = from_data(name, [mesh.vertices[v].co for v in used], [[index[v] for v in f] for f in faces], "fur")
        part.data.normals_split_custom_set_from_vertices([mesh.vertices[v].normal for v in used])
        colors = part.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
        for loop in part.data.loops:
            colors.data[loop.index].color = tone[used[loop.vertex_index]]
        pivot(part, f"{prefix}_{name}", pivots[name])
    bpy.data.objects.remove(obj, do_unlink=True)


BODY_PIVOTS = {"hips": HIPS, "chest": CHEST}
for _s, _t in ((1, "l"), (-1, "r")):
    BODY_PIVOTS.update({f"upper_{_t}": mirrored(SHOULDER, _s), f"lower_{_t}": mirrored(ELBOW, _s), f"thigh_{_t}": mirrored(HIP, _s), f"shin_{_t}": mirrored(KNEE, _s)})


def along(p, a, b):
    """How far along a line, and how far away from it."""
    d = b - a
    t = (p - a).dot(d) / d.length_squared
    return t, (p - a - d * max(0.0, min(1.0, t))).length


def body_owner(p):
    tag = "l" if p.x > 0 else "r"
    q = side(p)
    for first, second, a, b, c, start, wide in (("upper", "lower", SHOULDER, ELBOW, WRIST, 0.3, 0.13), ("thigh", "shin", HIP, KNEE, ANKLE, 0.45, 0.15)):
        t, far = along(q, a, b)
        u, off = along(q, b, c)
        if min(far, off) < wide and t > start:
            return f"{second}_{tag}" if u > 0 else f"{first}_{tag}"
    return "chest" if p.z > 0.46 else "hips"


# ------------------------------------------------------------------------------------- masks


def ring_angle(p):
    """Angle around the body, 0 in front, 180 behind."""
    return math.degrees(math.atan2(abs(p.x), -(p.y - 0.01)))


def body_mask(p, n, belly=(64, 40), spine=(0.085, 0.02, 0.9), flank=0.45, length=0.42, saddle=0.36):
    q = side(p)
    owner = body_owner(p)
    ragged = 5 * fbm(p, 2, 14)
    wide = ring_angle(p) + ragged
    # Nothing of the belly shows from behind.
    light = smoothstep(belly[0], belly[1], wide) * smoothstep(0.09, 0.02, p.y)
    # The player sees her from behind: a dark back with a line along the spine, and a stripe where the gliding skin begins.
    dark = spine[2] * smoothstep(spine[0], spine[1], abs(p.x) + 0.01 * fbm(p, 2, 20)) * smoothstep(100, 150, wide)
    dark = max(dark, flank * smoothstep(belly[0] - 6, belly[0] + 14, wide) * smoothstep(118, 88, wide))
    dark = max(dark, saddle * smoothstep(105, 160, wide))
    long = length * (1 + 0.3 * smoothstep(0.62, 0.7, p.z))
    if owner.startswith(("upper", "lower")):
        t = max(along(q, SHOULDER, ELBOW)[0], 1 + along(q, ELBOW, WRIST)[0]) / 2
        inner = Vector((n.x * (1 if p.x > 0 else -1), n.y, n.z)).dot(Vector((-0.62, -0.1, -0.78)))
        light = 0.8 * smoothstep(0.35, 0.95, inner)
        dark = 0.22 * smoothstep(0.2, 0.9, n.z) + 0.2 * smoothstep(0.75, 1.0, t)
        long = length * (0.86 - 0.42 * smoothstep(0.35, 1.0, t))
    elif owner.startswith(("thigh", "shin")):
        t = max(along(q, HIP, KNEE)[0], 1 + along(q, KNEE, ANKLE)[0]) / 2
        light = max(light * smoothstep(0.5, 0.2, t), smoothstep(-0.05, -0.8, Vector((n.x * (1 if p.x > 0 else -1), n.y, n.z)).dot(Vector((0.75, -0.2, 0.6)))) * smoothstep(0.25, -0.35, n.y) * smoothstep(0.62, 0.3, t))
        dark = max(0.3 * smoothstep(0.7, 1.0, t), 0.75 * saddle * smoothstep(0.0, 0.8, n.y))
        long = length * (0.95 - 0.5 * smoothstep(0.45, 1.0, t))
    return light, dark * (1 - 0.8 * light), long


def head_mask(q, n, eye, mouth, ball):
    """`q` relative to the middle of the head; `eye`, `mouth`: distance to the nearest eye and to the lips."""
    s = side(q)
    front = smoothstep(-0.02, -0.17, q.y)
    muzzle = close(q, (0, -0.27, -0.085), 0.1, 0.2)
    cheeks = close(s, (0.2, -0.16, -0.12), 0.1, 0.2)
    around = smoothstep(ball * 1.75, ball * 1.15, eye) * front
    ragged = 0.03 * fbm(q, 2, 16)
    # Cream below the eyes, and a soft light patch above each of them.
    below = smoothstep(0.02, -0.07, q.z + ragged + 0.28 * max(0.0, q.y + 0.13))
    outside = 1 - 0.42 * smoothstep(0.16, 0.32, s.x) * smoothstep(-0.24, -0.12, q.z)
    light = max(muzzle, outside * max(cheeks * 0.8, 0.88 * below * smoothstep(0.1, -0.07, q.y)), around * (0.55 + 0.25 * smoothstep(0.05, -0.06, q.z)), 0.8 * smoothstep(-0.16, -0.26, q.z))
    # A dark band runs up between the eyes and widens over the head.
    band = smoothstep(0.034 + 0.24 * max(0.0, q.z), 0.012, abs(q.x) + ragged * 0.5) * smoothstep(-0.045, 0.05, q.z) * smoothstep(0.12, -0.05, q.y)
    crown = smoothstep(0.05, 0.24, q.z) * 0.3
    nape = max(0.95 * smoothstep(0.1, 0.03, abs(q.x) + ragged), 0.55) * smoothstep(-0.02, 0.17, q.y)
    light *= 1 - 0.85 * band
    line = smoothstep(ball * 1.09, ball * 1.02, eye)
    dark = max(0.62 * band, crown * (1 - light), nape * (1 - light), line)
    length = 0.3 + 0.34 * cheeks * smoothstep(ball * 1.2, ball * 2.0, eye) + 0.2 * smoothstep(-0.08, 0.14, q.y)
    length *= 1 - 0.55 * max(muzzle, around)
    # No hair may stand in front of an eye or hide her smile. What covers the open mouth goes away in the game.
    length *= smoothstep(ball * 0.99, ball * 1.22, eye) * (0.15 + 0.85 * smoothstep(0.006, 0.034, mouth))
    return light * (1 - line), dark, length


# -------------------------------------------------------------------------------------- head


def on_face(head, x, z, out=0.0):
    """Point on the front of the head at (x, z) relative to its middle, `out` in front of the skin."""
    hit, at, normal, _ = head.ray_cast(HEAD + Vector((x, -1, z)), Vector((0, 1, 0)))
    return at + normal * out if hit else HEAD + Vector((x, -0.25, z))


def make_head(who, looks):
    head = melt("head", [(r, tuple(HEAD + Vector(at)), scale) for r, at, scale in looks["head"]], 0.0105, 12, None)
    x, y, z, ball = looks["eyes"]
    eyes = [HEAD + Vector((s * x, y, z)) for s in (1, -1)]
    # Shallow sockets, so that the eyes sit in the head.
    for v in head.data.vertices:
        for e in eyes:
            d = v.co - e
            if d.length < ball * 1.1:
                v.co = e + d.normalized() * (ball * 0.94)
    head.data.update()
    apply(head, "SMOOTH", factor=0.4, iterations=2)
    decimate(head, 2800)
    return head, eyes


def round_ear(wide, foot=0.15):
    """Outline of an ear: `foot` = how narrow it begins."""
    return lambda v: wide * max(0.0, math.sin(math.pi * (foot + (1 - foot) * v))) ** 0.5


def make_tuft(s, foot, long):
    """Locks that grow out of the tip of an ear and lean apart."""
    locks = []
    for k in range(7):
        a = (k / 6 - 0.5) * 2
        size = long * (1 - 0.32 * abs(a) ** 1.5 - 0.1 * (k % 2))
        lean = Vector((0.34 * a + 0.12 * s, 0.1 + 0.16 * (k % 3 - 1), 0))
        root = foot + Vector((0.013 * a, 0.004 * (k % 3 - 1), -0.03 - 0.012 * abs(a)))
        locks.append(tube("lock", [root + Vector((0, 0, size * f)) + lean * size * f**1.7 for f in (0, 0.3, 0.58, 0.82, 1.0)], [0.0105, 0.0105, 0.0078, 0.0042, 0.0006], 5, "fur"))
    tuft = join(locks, "tuft")
    return coat(tuft, lambda p, n: (0.0, 0.3 + 0.35 * smoothstep(foot.z, foot.z + long, p.z), 0.13))


def make_ear(s, height, width, cup=0.06, out=0.0, back=0.03, grid=(10, 14), tuft=0.0):
    """A soft shell: fur behind, bare skin in front. `width(v)`: half width at every height. `tuft`: length of the hair at the tip."""
    nu, nv = grid
    verts, tones, faces = [], [], []
    for layer in (0, 1):
        for j in range(nv + 1):
            # The rows stand closer together towards the round top.
            v = 1 - (1 - j / nv) ** 2.2
            w = width(v)
            for i in range(nu + 1):
                u = i / nu * 2 - 1
                rim = max(0.0, 1 - u * u) ** 0.5 * max(0.0, 1 - v**5) ** 0.5
                thick = 0.0105 * rim * (1 - 0.35 * v)
                fold = 0.0 if layer == 0 else 0.3 * cup * math.exp(-(((s * u + 0.42) / 0.17) ** 2)) * smoothstep(0.08, 0.3, v) * smoothstep(0.92, 0.6, v)
                y = cup * (1 - 0.55 * v) * (1 - u * u) + back * v * v + (thick if layer == 0 else -thick) - fold
                verts.append((u * w + s * out * v * v, y, v * height - 0.03))
                edge = smoothstep(0.62, 1.0, max(abs(u), v))
                if layer == 0:
                    long = 0.2 + 0.14 * smoothstep(0.3, 0.0, v)
                    tones.append((0.22 * edge, 0.25 * (1 - edge), long, 0.75 + 0.25 * v))
                else:
                    # R bare inner side, G rim, B height along the ear.
                    deep = math.exp(-(((s * u + 0.16) / 0.15) ** 2)) * smoothstep(0.05, 0.25, v) * smoothstep(0.85, 0.5, v)
                    tones.append((1.0, edge, v * (1 - 0.75 * deep), 1.0))
    n = nu + 1
    size = n * (nv + 1)
    for layer in (0, 1):
        for j in range(nv):
            for i in range(nu):
                a = layer * size + j * n + i
                quad = (a, a + 1, a + n + 1, a + n)
                faces.append(tuple(reversed(quad)) if layer == 0 else quad)
    ear = from_data("ear", verts, faces, "fur")
    ear.data.materials.append(material("ear"))
    layer = ear.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for i, poly in enumerate(ear.data.polygons):
        row, column = divmod(i - nu * nv, nu)
        rim = i >= nu * nv and (column in (0, nu - 1) or row >= nv - 3)
        poly.material_index = 0 if i < nu * nv or rim else 1
        for li in poly.loop_indices:
            # The fur comes round the edge and ends in a light fringe over the bare skin.
            layer.data[li].color = (0.45, 0.0, 0.3, 1.0) if rim else tones[ear.data.loops[li].vertex_index]
    shade_smooth(ear)
    return join([ear, make_tuft(s, Vector((s * out, back, height - 0.03)), tuft)], "ear") if tuft else ear


def shell(rows, columns, at):
    """A curved sheet; `at(u, v)` with u from -1 to 1 and v from 0 to 1."""
    verts = [at(i / columns * 2 - 1, j / rows) for j in range(rows + 1) for i in range(columns + 1)]
    n = columns + 1
    faces = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(rows) for i in range(columns)]
    return verts, faces


def make_lid(s, ball, low=False, mask=(0.55, 0.05), lashes=0):
    """Part of a sphere around the eye that turns around X. The upper one covers the upper half when its angle is 0."""
    r = ball * (1.02 if low else 1.03)
    span = math.radians(74 if low else 96)
    sign = -1 if low else 1

    def at(u, v):
        # `v` runs from the front edge backwards over the top (or the bottom) of the ball.
        a, b = v * span, u * math.radians(88)
        edge = Vector((math.sin(b), -math.cos(b), 0))
        return (Matrix.Rotation(-sign * a, 3, "X") @ Vector((0, edge.y, 0)) + Vector((edge.x, 0, 0))) * r

    rows = 4 if low else 7
    verts, faces = shell(rows, 16, at)
    lid = from_data("lid", verts, faces if low else [tuple(reversed(f)) for f in faces], "fur")
    layer = lid.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for loop in lid.data.loops:
        v = (loop.vertex_index // 17) / rows
        light = mask[0] * smoothstep(0.0, 0.25, v)
        layer.data[loop.index].color = (light, max(mask[1], smoothstep(0.12, 0.0, v)), 0.0, 1.0)
    parts = [lid]
    if not low:
        line = tube("line", [Vector(at(i / 8 - 1, 0.0)) * 1.004 for i in range(17)], [0.0004 + 0.0034 * math.sin(math.pi * i / 16) ** 0.7 * smoothstep(-0.45, 0.35, s * (i / 8 - 1)) for i in range(17)], 4, "skin")
        paint(line, srgb("#3a2624"))
        parts.append(line)
    for k in range(lashes):
        # Close together at the outer corner of the eye, longest at the end.
        a = math.radians(70 - (lashes - 1 - k) * 11.5)
        root = Vector((s * math.sin(a), -math.cos(a), 0)) * r
        away = Vector((s * math.sin(a + 0.35), -math.cos(a + 0.35), 0))
        long = ball * (0.36 - 0.03 * (lashes - 1 - k))
        lash = tube("lash", [root + away * long * f + Vector((0, 0, h * long)) for f, h in ((0, 0), (0.3, 0.06), (0.58, 0.22), (0.8, 0.46), (0.94, 0.74))], [0.0027, 0.0025, 0.002, 0.0013, 0.0004], 4, "skin")
        paint(lash, srgb("#22161a"))
        parts.append(lash)
    return parts[0] if len(parts) == 1 else join(parts, "lid")


def make_rim(head, e, ball):
    """A thin dark line where the eye comes out of the fur."""
    steps, reach = 40, []
    for i in range(steps):
        a, far = i / steps * 2 * math.pi, math.radians(20)
        while far < math.radians(105):
            p = e + Vector((math.cos(a) * math.sin(far), -math.cos(far), math.sin(a) * math.sin(far))) * ball
            _, at, normal, _ = head.closest_point_on_mesh(p)
            if (p - at).dot(normal) < 0.0015:
                break
            far += math.radians(1)
        reach.append(far)
    for _ in range(4):
        reach = [(reach[i - 1] + 2 * reach[i] + reach[(i + 1) % steps]) / 4 for i in range(steps)]
    line = [e + Vector((math.cos(i / steps * 2 * math.pi) * math.sin(r), -math.cos(r), math.sin(i / steps * 2 * math.pi) * math.sin(r))) * ball for i, r in enumerate(reach)]
    high = [smoothstep(-0.25, 0.75, math.sin(i / steps * 2 * math.pi)) for i in range(steps + 1)]
    rim = tube("rim", [*line, line[0]], [0.002 + 0.0017 * k for k in high], 4, "skin", cap=False)
    return toned(rim, [mix(srgb("#8d7266"), srgb("#33221f"), high[k // 4]) for k in range(len(rim.data.vertices))])


def make_nose(size=1.0, low="#b8455c", high="#f49fac"):
    nose = voxel_union(
        [
            sphere("n1", 0.0225, (0.0155, 0, 0.005), (1.1, 0.8, 0.88)),
            sphere("n2", 0.0225, (-0.0155, 0, 0.005), (1.1, 0.8, 0.88)),
            sphere("n3", 0.0195, (0, 0.001, -0.0145), (1.0, 0.82, 1.0)),
        ],
        "nose",
        voxel=0.0036,
        smooth=5,
        mat="skin",
    )
    decimate(nose, 260)
    paint(nose, lambda p, n, m: mix(srgb(low), srgb(high), smoothstep(-0.7, 0.75, n.z)))
    holes = []
    for s in (1, -1):
        hole = sphere("hole", 0.0062, (s * 0.0135, -0.0155, -0.0085), (1.15, 0.55, 0.85), 9, 5, "mouth", (0, math.radians(s * 24), 0))
        paint(hole, srgb("#5e1b2c"))
        holes.append(hole)
    nose = join([nose, *holes], "nose")
    nose.scale = (size,) * 3
    return bake_transform(nose)


def make_cleft(head, top, bottom):
    """The fine line from the nose to the upper lip."""
    cleft = tube("cleft", [on_face(head, 0, top + (bottom - top) * i / 4, 0.0012) for i in range(5)], 0.0017, 5, "skin")
    paint(cleft, srgb("#8a5a52"))
    return cleft


class Lips:
    """The outline of the open mouth: almost straight below the nose, round corners, a deep round chin side."""

    def __init__(self, head, wide=0.083, deep=0.126, at=(0, -0.088)):
        self.head, self.wide, self.deep, self.at = head, wide, deep, at

    def edge(self, x, low):
        k = min(1.0, abs(x) / self.wide)
        rise = 0.05 * self.wide * k**2
        if not low:
            return rise - 0.0055 * math.sin(math.pi * min(1.0, k * 1.3))
        return rise - self.deep * (1 - k**2.3) ** 0.7

    def place(self, u, v, out):
        """`u` from corner to corner, -1 to 1; `v` from the upper to the lower lip."""
        x = u * self.wide
        z = self.edge(x, False) * (1 - v) + self.edge(x, True) * v
        return on_face(self.head, self.at[0] + x, self.at[1] + z, out)


def make_open_mouth(lips):
    """A laughing mouth with a tongue. Its origin is the middle of the upper lip. Steps stand closer at the round corners."""

    def round_(u):
        return math.sin(u * math.pi / 2)

    verts, faces = shell(7, 20, lambda u, v: lips.place(round_(u), v, 0.004 + 0.007 * math.sin(math.pi * v) ** 0.7))
    cavity = from_data("cavity", verts, faces, "mouth")
    toned(cavity, [mix(srgb("#431220"), srgb("#93304a"), smoothstep(0.1, 1.0, (k // 21) / 7) * (1 - 0.7 * smoothstep(0.55, 1.0, abs((k % 21) / 10 - 1)))) for k in range(len(verts))])
    rim = [lips.place(round_(i / 8 - 1), 0, 0.004) for i in range(17)] + [lips.place(round_(1 - i / 11), 1, 0.004) for i in range(1, 22)]
    rim.append(rim[0])
    # Hardly a line above, a soft lip below.
    full = [0.0] * 17 + [math.sin(math.pi * i / 22) ** 0.8 for i in range(1, 22)] + [0.0]
    lip = tube("lip", rim, [0.0018 + 0.0044 * k for k in full], 5, "skin", cap=False)
    toned(lip, [mix(srgb("#6b433e"), srgb("#e2a49b"), smoothstep(0.15, 0.7, full[k // 5])) for k in range(len(lip.data.vertices))])

    def on_tongue(u, v):
        """Lies in the lower half of the mouth, round in front, with a furrow in the middle."""
        half = 0.68 * math.sin(math.pi * (0.13 + 0.8 * v)) ** 0.6
        bulge = (1 - u * u) * math.sin(math.pi * min(1.0, 0.15 + 0.85 * v)) * (1 - 0.35 * math.exp(-((u / 0.16) ** 2)))
        return lips.place(u * half, 0.4 + 0.56 * v, 0.009 + 0.01 * bulge)

    verts, faces = shell(8, 12, on_tongue)
    tongue = from_data("tongue", verts, faces, "skin")
    toned(tongue, [mix(srgb("#b8455e"), srgb("#f98d9c"), smoothstep(0.0, 0.6, (k // 13) / 8) * (0.68 + 0.32 * smoothstep(0.0, 0.3, abs((k % 13) / 6 - 1)))) for k in range(len(verts))])
    return join([cavity, lip, tongue], "mouth_open")


def make_teeth(at, wide=0.0305, tall=0.034):
    """Two front teeth side by side."""
    out = []
    for s in (1, -1):
        tooth = cube("tooth", (wide * 0.96, 0.012, tall), (0, 0, -tall * 0.4), bevel=0.0058, segments=2, mat="tooth")
        for v in tooth.data.vertices:
            v.co.x *= 1 - 0.1 * smoothstep(-tall * 0.2, -tall, v.co.z)
        tooth.matrix_basis = Matrix.LocRotScale(at(s * wide * 0.5), Euler((math.radians(-6), math.radians(s * 3), math.radians(s * 5))), None)
        paint(tooth, lambda p, n, m: mix(srgb("#fff9ec"), srgb("#f0e2cc"), smoothstep(-tall * 0.6, 0.0, p.z)))
        out.append(tooth)
    return join(out, "teeth")


def make_smile(head, wide=0.072, at=(0, -0.09), dip=0.013, corner=0.022):
    """The closed mouth: two soft arcs below the nose with the corners up."""
    line = []
    for i in range(23):
        t = i / 11 - 1
        k = abs(t)
        z = -dip * math.sin(math.pi * min(k / 0.68, 1)) + corner * max(0, (k - 0.62) / 0.38) ** 1.3
        line.append(on_face(head, at[0] + t * wide, at[1] + z, 0.0025))
    smile = tube("smile", line, [0.0014 + 0.0032 * math.sin(math.pi * i / 22) ** 0.6 for i in range(23)], 5, "mouth")
    paint(smile, srgb("#4a2028"))
    return smile, line


def make_whiskers(head, count=4, long=0.3):
    out = []
    for s in (1, -1):
        for k in range(count):
            t = k / (count - 1)
            root = on_face(head, s * (0.108 + 0.018 * (k % 2)), -0.098 - 0.045 * t, -0.002)
            d = Vector((s * 1.0, -0.24 + 0.14 * (k % 2), 0.02 - 0.42 * t)).normalized()
            size = long * (1 - 0.35 * abs(t - 0.45))
            hair = [root + d * size * f + Vector((0, 0.06 * f * f, 0.02 * f - 0.07 * f * f)) for f in (0, 0.13, 0.27, 0.42, 0.58, 0.73, 0.87, 1.0)]
            w = tube("whisker", hair, [0.0016, 0.0015, 0.0014, 0.0013, 0.0011, 0.0009, 0.0006, 0.0002], 3, "skin")
            paint(w, srgb("#f7f0e8"))
            out.append(w)
    return join(out, "whiskers")


def make_brow(head, s, at, wide=0.066, thick=0.0034, tilt=8, arch=0.013):
    """A narrow tuft above the eye."""
    points, radii = [], []
    for i in range(9):
        t = i / 8 * 2 - 1
        points.append(on_face(head, s * (at[0] + t * wide * 0.5), at[1] + arch * (1 - t * t) - math.tan(math.radians(tilt)) * t * wide * 0.5, thick * 0.35))
        radii.append(thick * (1 - abs(t) ** 2.6) ** 0.5 * (1 - 0.25 * t) + 0.0015)
    brow = tube("brow", points, radii, 8, "fur")
    return coat(brow, lambda p, n: (0.0, 0.62, 0.2))


# --------------------------------------------------------------------------------------- tail


def make_tail(who, long, width, thick, mask, segments=16, rings=30, lift=0.0):
    """Lies straight behind her. `width(t)`, `thick(t)`: half width and half thickness; the game bends it."""
    verts, faces = [], []
    for j in range(rings + 1):
        t = j / rings
        w, h = width(t), thick(t)
        for i in range(segments):
            a = 2 * math.pi * i / segments
            x, z = math.cos(a), math.sin(a)
            # A shallow furrow along the middle of the upper side.
            groove = 1 - lift * math.exp(-((x / 0.2) ** 2)) * max(0.0, z)
            verts.append(TAIL + Vector((x * w, t * long, z * h * groove)))
    for j in range(rings):
        for i in range(segments):
            a, b = j * segments + i, j * segments + (i + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    faces.append(tuple(range(segments)))
    faces.append(tuple(reversed(range(rings * segments, (rings + 1) * segments))))
    tail = from_data("tail", verts, faces, "fur")
    bm = bmesh.new()
    bm.from_mesh(tail.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(tail.data)
    bm.free()
    shade_smooth(tail)
    coat(tail, lambda p, n: mask((p.y - TAIL.y) / long, (p.x / max(width(min(1.0, max(0.0, (p.y - TAIL.y) / long))), 1e-4)), n))
    pivots = {f"tail_{k + 1}": TAIL + Vector((0, long * k / TAIL_PIECES, 0)) for k in range(TAIL_PIECES)}
    cut(tail, lambda p: f"tail_{min(TAIL_PIECES, max(1, 1 + int((p.y - TAIL.y) / long * TAIL_PIECES)))}", pivots, who)


def feather(t, wide, root=0.24, full=0.62):
    """Outline of a broad tail: narrow at the root, widest behind the middle, round at the end."""
    grow = root + (1 - root) * smoothstep(0.0, full, t)
    end = max(0.0, 1 - max(0.0, (t - full) / (1 - full)) ** 2.4) ** 0.5
    return wide * grow * end + 0.004


def feather_mask(edge=0.35, rib=1.0, tip=0.0, length=(0.36, 1.0)):
    def mask(t, x, n):
        # Long hair at the edges, short on the flat sides: that is what makes it a feather.
        k = smoothstep(0.35, 1.0, abs(x))
        light = edge * k + 0.25 * max(0.0, -n.z)
        dark = rib * smoothstep(0.2, 0.05, abs(x)) * smoothstep(1.0, 0.85, t) * (0.6 + 0.4 * max(0.0, n.z))
        dark = max(dark, 0.3 * smoothstep(0.2, 0.0, t), tip * smoothstep(0.62, 0.74, t))
        long = length[0] + (length[1] - length[0]) * max(k, smoothstep(0.8, 1.0, t))
        # Short at the root, or it stands out there like a fin.
        return light, dark, long * (0.22 + 0.78 * smoothstep(0.06, 0.32, t))

    return mask


# -------------------------------------------------------------------------------------- paws


def finger(root, d, long, r, bend, tip=0.86):
    """One finger from `root` in the direction `d`; it bends down by `bend` radians."""
    points, p, a = [Vector(root)], Vector(root), 0.0
    down = Vector((0, 0, -1))
    for _ in range(3):
        a += bend / 3
        p = p + (Vector(d) * math.cos(a) + down * math.sin(a)) * long / 3
        points.append(p.copy())
    balls = []
    for i in range(3):
        for k in range(3):
            t = (i + k / 3) / 3
            balls.append((r * (1 - (1 - tip) * t), tuple(points[i].lerp(points[i + 1], k / 3))))
    balls.append((r * tip * 1.06, tuple(points[3])))
    return balls


def make_paw(name, s, balls, tris, voxel):
    paw = voxel_union([sphere(f"_{i}", r, (s * at[0], at[1], at[2]), scale[0] if scale else (1, 1, 1), 12, 8) for i, (r, at, *scale) in enumerate(balls)], name, voxel=voxel, smooth=3, mat="skin")
    decimate(paw, tris)
    pink, deep, pale = srgb("#d98679"), srgb("#a85650"), srgb("#eeaa9c")
    shade = occlusion(paw, (), 0.05, 24, 0.9)
    lows = {}
    for v in paw.data.vertices:
        lows[v.index] = mix(deep, mix(pink, pale, smoothstep(-0.2, 0.9, v.normal.z)), shade[v.index])
    layer = paw.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for loop in paw.data.loops:
        layer.data[loop.index].color = (*lows[loop.vertex_index], 1.0)
    return paw


def make_hand(name, s, spread, bend):
    """Fingers forward, palm down, origin at the wrist."""
    balls = [(0.032, (0, 0.012, 0.0), (1, 1.2, 0.9)), (0.033, (0, -0.03, -0.003), (1.18, 1.15, 0.72))]
    for k, long in ((-1.5, 0.04), (-0.5, 0.051), (0.5, 0.05), (1.5, 0.039)):
        a = k * spread
        balls += finger((k * 0.0165, -0.052 + 0.003 * abs(k), -0.002), (math.sin(a), -math.cos(a), 0), long, 0.0125, bend)
    # The thumb is only a small knob.
    balls += finger((-0.03, -0.018, -0.006), (-0.8, -0.6, -0.1), 0.022, 0.0105, bend * 0.6)
    return make_paw(name, s, balls, 440, 0.0042)


def make_foot(name, s):
    """Toes forward, sole down, origin at the ankle, 0.055 above the ground."""
    balls = [(0.036, (0, 0.006, -0.006), (1, 1.1, 1.15)), (0.036, (0, 0.018, -0.024), (1.0, 1.25, 0.85)), (0.041, (0.002, -0.04, -0.027), (1.12, 1.5, 0.66)), (0.042, (0.004, -0.078, -0.03), (1.3, 1.0, 0.6))]
    for k, long in ((-2, 0.042), (-1, 0.056), (0, 0.061), (1, 0.056), (2, 0.04)):
        a = k * 0.2
        balls += finger((0.004 + k * 0.0215, -0.092 + 0.007 * abs(k), -0.034), (math.sin(a), -math.cos(a), 0.12), long, 0.0152, 0.5)
    return make_paw(name, s, balls, 560, 0.005)


# ------------------------------------------------------------------------------------ animals

VLOCKA = {
    "body": [
        (0.258, (0, 0.012, 0.31), (1.2, 1.0, 0.96)),
        (0.204, (0, 0.002, 0.445), (1.1, 1.0, 1.02)),
        (0.144, (0, 0.0, 0.59), (1.04, 0.96, 1.08)),
        (0.104, (0, -0.005, 0.7), (1.02, 1.0, 0.95)),
        (0.13, (0, 0.095, 0.25), (1.0, 1.0, 0.95)),
        *pair(0.138, (0.17, -0.03, 0.25), (1, 1.1, 1.02)),
        *limb([SHOULDER, ELBOW, WRIST], [0.066, 0.05, 0.038]),
        *limb([HIP, KNEE, ANKLE], [0.12, 0.078, 0.047]),
    ],
    "body_mask": {},
    "head": [
        (0.283, (0, 0.012, 0.018), (1.04, 1.0, 0.97)),
        # Broad cheeks: her face is widest right below the eyes.
        *pair(0.152, (0.194, -0.062, -0.078), (1.08, 0.98, 0.92)),
        *pair(0.132, (0.19, -0.078, 0.0), (1.06, 0.95, 1.08)),
        # A ridge above the eyes, into which the lids disappear.
        *pair(0.1, (0.145, -0.112, 0.082), (1.1, 1.0, 0.95)),
        (0.1, (0, -0.22, -0.092), (1.3, 1.0, 0.86)),
        (0.112, (0, -0.138, -0.176), (1.36, 1.05, 0.88)),
        (0.16, (0, -0.1, 0.115), (1.25, 0.9, 0.9)),
    ],
    "eyes": (0.151, -0.152, 0.008, 0.119),
    "nose_at": -0.045,
    "brow": {"at": (0.145, 0.168)},
    "ear": {"at": (0.236, 0.03, 0.1), "tilt": (2, 34, 47), "height": 0.285, "width": round_ear(0.14), "cup": 0.075},
    "tail": {"long": 0.95, "width": lambda t: feather(t, 0.235, 0.2, 0.52), "thick": lambda t: feather(t, 0.036, 1.3, 0.35), "lift": 0.45, "mask": feather_mask(0.16, 1.0, length=(0.36, 0.9))},
}


def bushy(t, wide, root=0.4, full=0.55):
    """Outline of a round tail."""
    return wide * (root + (1 - root) * smoothstep(0.0, full, t)) * max(0.0, 1 - max(0.0, (t - full) / (1 - full)) ** 2.8) ** 0.5 + 0.006


def bush_mask(length=(0.7, 1.0), dark=0.25, light=0.0, tip=None):
    """Long hair on all sides. `tip`: where a black tip begins."""

    def mask(t, x, n):
        black = smoothstep(tip - 0.05, tip + 0.04, t) if tip else 0
        return light * smoothstep(0.3, 1.0, abs(x)) * (1 - black), max(black, dark * smoothstep(0.3, 0.0, t), 0.25 * smoothstep(0.35, 0.0, abs(x)) * max(0.0, n.z)), (length[0] + (length[1] - length[0]) * smoothstep(0.1, 0.5, t)) * (0.5 + 0.5 * smoothstep(0.0, 0.2, t))

    return mask


def glider_head(q, n, eye, mouth, ball):
    """Sugar glider: a black stripe from the nose over the forehead to the back, black rings around the eyes."""
    light, dark, length = head_mask(q, n, eye, mouth, ball)
    s = side(q)
    rag = 0.02 * fbm(q, 2, 18)
    stripe = smoothstep(0.036, 0.022, abs(q.x) + rag) * smoothstep(-0.03, 0.03, q.z)
    ring = smoothstep(ball * 1.5, ball * 1.22, eye + rag) * smoothstep(0.02, 0.08, s.x * 0.5 + 0.5 * q.z + 0.03)
    ears = close(s, (0.24, 0.02, 0.14), 0.05, 0.13) * 0.8
    cream = smoothstep(-0.02, -0.08, q.z) * smoothstep(0.1, -0.05, q.y)
    black = max(stripe, ring * smoothstep(-0.06, 0.02, q.z), ears)
    return max(light * (1 - black), cream * 0.9), max(black, dark * 0.5), length


def glider_body(p, n):
    light, dark, length = body_mask(p, n, spine=(0.05, 0.03, 1.0), flank=0.6, saddle=0.2)
    return light, dark, length


def zrzka_head(q, n, eye, mouth, ball):
    """Red squirrel: cream only around the mouth, on the throat and in a ring around the eyes."""
    light, dark, length = head_mask(q, n, eye, mouth, ball)
    s = side(q)
    front = smoothstep(0.0, -0.15, q.y)
    around = smoothstep(ball * 1.42, ball * 1.16, eye) * front * 0.75
    muzzle = max(close(s, (0.05, -0.26, -0.13), 0.09, 0.17), close(s, (0.11, -0.2, -0.17), 0.08, 0.16))
    chin = smoothstep(-0.15, -0.22, q.z) * smoothstep(0.1, -0.02, q.y)
    line = smoothstep(ball * 1.09, ball * 1.02, eye)
    return max(around, muzzle, chin) * (1 - line), max(line, 0.16 * smoothstep(0.1, 0.25, q.z)), length * 0.9


HEAD_BALLS = VLOCKA["head"]
TORSO = VLOCKA["body"]

ANIMALS = {
    "vlocka": VLOCKA,
    # Southern flying squirrel: smaller, slighter, with a softer face and a shorter tail.
    "assapan": {
        **VLOCKA,
        "body": [(0.215, (0, 0.01, 0.325), (1.04, 0.98, 1.04)), *TORSO[1:]],
        "body_mask": {"spine": (0.07, 0.02, 0.5), "flank": 0.45, "saddle": 0.35},
        "head": [
            (0.278, (0, 0.012, 0.018), (1.03, 1.0, 0.97)),
            *pair(0.142, (0.17, -0.07, -0.1), (1.05, 0.98, 0.92)),
            *pair(0.13, (0.18, -0.08, 0.0), (1.05, 0.95, 1.1)),
            (0.092, (0, -0.224, -0.092), (1.22, 1.0, 0.88)),
            (0.112, (0, -0.132, -0.18), (1.4, 1.05, 0.88)),
            (0.16, (0, -0.1, 0.115), (1.25, 0.9, 0.9)),
        ],
        "eyes": (0.148, -0.132, 0.006, 0.133),
        "ear": {"at": (0.222, 0.03, 0.12), "tilt": (0, 26, 38), "height": 0.3, "width": round_ear(0.108, 0.2), "cup": 0.075},
        "tail": {"long": 0.82, "width": lambda t: feather(t, 0.165, 0.3, 0.55), "thick": lambda t: feather(t, 0.085, 0.7, 0.5), "lift": 0.15, "mask": bush_mask((0.7, 1.0), 0.2)},
        "nose": {"size": 0.94},
    },
    # Sugar glider: a pointed face with a stripe, large thin ears, a thin tail with a black tip.
    "vakoveverka": {
        **VLOCKA,
        "body": [(0.212, (0, 0.012, 0.325), (1.04, 1.0, 1.04)), *TORSO[1:]],
        "body_mask": {},
        "body_paint": glider_body,
        "head": [
            (0.276, (0, 0.012, 0.018), (1.04, 1.0, 0.95)),
            *pair(0.138, (0.17, -0.075, -0.085), (1.05, 0.98, 0.9)),
            *pair(0.13, (0.18, -0.08, 0.0), (1.05, 0.95, 1.1)),
            (0.09, (0, -0.236, -0.09), (1.16, 1.08, 0.86)),
            (0.108, (0, -0.135, -0.172), (1.32, 1.05, 0.88)),
            (0.16, (0, -0.1, 0.11), (1.25, 0.9, 0.9)),
        ],
        "head_mask": glider_head,
        "eyes": (0.15, -0.132, 0.008, 0.131),
        "ear": {"at": (0.225, 0.035, 0.1), "tilt": (0, 48, 34), "height": 0.4, "width": round_ear(0.128, 0.16), "cup": 0.1, "back": 0.05, "out": 0.02},
        "tail": {"long": 0.95, "width": lambda t: bushy(t, 0.088, 0.55, 0.7), "thick": lambda t: bushy(t, 0.078, 0.55, 0.7), "mask": bush_mask((0.5, 0.85), 0.2, 0.0, 0.62)},
        "nose": {"size": 0.98},
        "lips": {"wide": 0.078},
    },
    # Red giant flying squirrel: broad and calm, with a long round tail.
    "poletucha": {
        **VLOCKA,
        "body": [(0.236, (0, 0.014, 0.33), (1.12, 1.02, 1.06)), (0.205, (0, 0.002, 0.46), (1.08, 1.0, 1.05)), (0.168, (0, 0.0, 0.585), (1.12, 0.98, 1.08)), *TORSO[3:]],
        "body_mask": {"spine": (0.09, 0.02, 0.6), "flank": 0.3, "saddle": 0.4},
        "head": [
            (0.283, (0, 0.012, 0.018), (1.05, 1.0, 0.96)),
            *pair(0.158, (0.186, -0.066, -0.1), (1.06, 0.98, 0.97)),
            *pair(0.13, (0.182, -0.08, 0.0), (1.05, 0.95, 1.1)),
            (0.106, (0, -0.222, -0.094), (1.34, 1.0, 0.88)),
            (0.126, (0, -0.128, -0.188), (1.5, 1.05, 0.88)),
            (0.16, (0, -0.1, 0.115), (1.25, 0.9, 0.9)),
        ],
        "eyes": (0.153, -0.142, 0.004, 0.124),
        "ear": {"at": (0.222, 0.03, 0.115), "tilt": (0, 34, 36), "height": 0.255, "width": lambda v: 0.108 * max(0.0, math.sin(math.pi * (0.2 + 0.8 * v))) ** 0.8, "cup": 0.065},
        "tail": {"long": 1.08, "width": lambda t: bushy(t, 0.15, 0.42, 0.6), "thick": lambda t: bushy(t, 0.115, 0.46, 0.6), "mask": bush_mask((0.7, 1.0), 0.2)},
        "nose": {"size": 1.08},
    },
    # Red squirrel: slim, long tufts on her ears, a tail as high as herself.
    "zrzka": {
        **VLOCKA,
        "body": [
            (0.195, (0, 0.012, 0.325), (1.06, 0.98, 1.04)),
            (0.158, (0, 0.002, 0.46), (1.04, 0.98, 1.1)),
            (0.142, (0, 0.0, 0.585), (1.06, 0.96, 1.08)),
            (0.108, (0, -0.005, 0.7), (1.02, 1.0, 0.95)),
            (0.12, (0, 0.095, 0.25), (1.0, 1.0, 0.95)),
            *pair(0.118, (0.135, -0.03, 0.262), (1, 1.1, 1.05)),
            *limb([SHOULDER, ELBOW, WRIST], [0.066, 0.048, 0.037]),
            *limb([HIP, KNEE, ANKLE], [0.112, 0.074, 0.046]),
        ],
        "body_mask": {"belly": (52, 34), "spine": (0.09, 0.02, 0.3), "flank": 0.0, "length": 0.36, "saddle": 0.2},
        "head": [
            (0.268, (0, 0.012, 0.018), (1.03, 1.0, 0.98)),
            *pair(0.142, (0.172, -0.075, -0.1), (1.05, 0.98, 0.95)),
            *pair(0.126, (0.172, -0.08, 0.0), (1.05, 0.95, 1.1)),
            (0.098, (0, -0.228, -0.092), (1.25, 1.04, 0.86)),
            (0.112, (0, -0.134, -0.178), (1.38, 1.05, 0.88)),
            (0.155, (0, -0.1, 0.11), (1.25, 0.9, 0.9)),
        ],
        "head_mask": zrzka_head,
        "eyes": (0.143, -0.142, 0.012, 0.116),
        "ear": {"at": (0.175, 0.03, 0.175), "tilt": (0, 15, 26), "height": 0.33, "width": lambda v: 0.088 * max(0.0, math.sin(math.pi * (0.24 + 0.76 * v))) ** 0.9 + 0.001, "cup": 0.07, "tuft": 0.13},
        "tail": {"long": 1.18, "width": lambda t: bushy(t, 0.17, 0.32, 0.62), "thick": lambda t: bushy(t, 0.135, 0.36, 0.62), "mask": bush_mask((0.7, 1.0), 0.25)},
        "nose": {"size": 0.95, "low": "#a83f48", "high": "#ea938c"},
        "brow": {"at": (0.14, 0.168), "tilt": 2, "wide": 0.075, "thick": 0.0065},
        "lid": {"lashes": 4, "mask": (0.1, 0.2)},
    },
}


def build(who):
    looks = ANIMALS[who]
    body = melt("body", looks["body"], 0.0115, 9, 2600)
    head, eyes = make_head(who, looks)
    ball = looks["eyes"][3]

    rims = [make_rim(head, e, ball) for e in eyes]
    lips = Lips(head, **looks.get("lips", {}))
    laugh, laugh_at = make_open_mouth(lips), lips.place(0, 0, 0)
    # The same mouth hardly open: the game knows what lies between the two.
    ajar = make_open_mouth(Lips(head, lips.wide * 0.6, lips.deep * 0.24, lips.at))
    teeth = make_teeth(lambda x: lips.place(x / lips.wide, 0, 0.0045))
    smile, line = make_smile(head)
    brows = [make_brow(head, s, **looks.get("brow", {"at": (0.15, 0.176)})) for s in (1, -1)]
    whiskers = make_whiskers(head)
    nose_at = on_face(head, 0, looks["nose_at"], -0.004)
    cleft = make_cleft(head, looks["nose_at"] - 0.024, lips.at[1])

    shade = occlusion(body, (head,))
    paint_body = looks.get("body_paint", body_mask)
    coat(body, lambda p, n: paint_body(p, n, **looks["body_mask"]), shade)
    for name, belt in zip(("strap", "harness"), make_straps(body)):
        pivot(belt, f"{who}_{name}", (0, 0, 0))
    shade = occlusion(head, (body,))
    masks = looks.get("head_mask", head_mask)

    def face(p, n):
        light, dark, length = masks(p - HEAD, n, min((p - e).length for e in eyes), min((p - q).length for q in line), ball)
        return light, dark, length * (0.1 + 0.9 * smoothstep(0.028, 0.066, (p - nose_at).length))

    coat(head, face, shade)
    cut(body, body_owner, BODY_PIVOTS, who)
    pivot(head, f"{who}_head", HEAD)

    ear = dict(looks["ear"])
    at, tilt = Vector(ear.pop("at")), ear.pop("tilt")
    for s, tag in ((1, "l"), (-1, "r")):
        # Where the paws go.
        for paw, place in (("hand", WRIST), ("foot", ANKLE)):
            mark = link(bpy.data.objects.new(f"{who}_{paw}_{tag}", None))
            mark.location = mirrored(place, s)
            PARTS.append(mark)
        place = HEAD + mirrored(at, s)
        obj = make_ear(s, **ear)
        obj.matrix_basis = Matrix.LocRotScale(place, Euler((math.radians(tilt[0]), math.radians(s * tilt[1]), math.radians(s * tilt[2]))), None)
        pivot(obj, f"{who}_ear_{tag}", place)
        e = eyes[0 if s == 1 else 1]
        eye = link(bpy.data.objects.new(f"{who}_eye_{tag}", None))
        eye.location, eye.scale = e, (ball,) * 3
        PARTS.append(eye)
        pivot(rims[0 if s == 1 else 1], f"{who}_rim_{tag}", HEAD)
        for low in (False, True):
            lid = make_lid(s, ball, low, **({} if low else {"lashes": 5, **looks.get("lid", {})}))
            lid.location = e
            pivot(lid, f"{who}_{'under' if low else 'lid'}_{tag}", e)
        pivot(brows[0 if s == 1 else 1], f"{who}_brow_{tag}", HEAD)
    nose = make_nose(**looks.get("nose", {}))
    nose.location = nose_at
    pivot(nose, f"{who}_nose", nose_at)
    pivot(laugh, f"{who}_mouth_open", laugh_at)
    pivot(ajar, f"{who}_mouth_ajar", laugh_at)
    pivot(cleft, f"{who}_cleft", HEAD)
    pivot(smile, f"{who}_mouth_smile", laugh_at)
    pivot(teeth, f"{who}_teeth", laugh_at)
    pivot(whiskers, f"{who}_whiskers", HEAD)
    make_tail(who, **looks["tail"])


def shared_parts():
    """Paws and eyes are the same for all."""
    for s, tag in ((1, "l"), (-1, "r")):
        pivot(make_hand("hand", s, 0.13, 1.25), f"post_hand_{tag}", (0, 0, 0))
        pivot(make_hand("palm", s, 0.42, 0.25), f"post_palm_{tag}", (0, 0, 0))
        pivot(make_foot("foot", s), f"post_foot_{tag}", (0, 0, 0))
    # The game shader draws iris and pupil from the direction; the size comes from the animal.
    # Nobody ever sees its back.
    eye = sphere("eye", 1.0, (0, 0, 0), segments=24, rings=14, mat="eye", rotation=(math.radians(90), 0, 0))
    bm = bmesh.new()
    bm.from_mesh(eye.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > 0.25], context="VERTS")
    bm.to_mesh(eye.data)
    bm.free()
    paint(eye, (1, 1, 1))
    pivot(eye, "post_eye", (0, 0, 0))


# ------------------------------------------------------------------------------------ wardrobe
# Hats lie on the plane z = 0 of their own space, which cuts the head: above it the hair is pressed flat. Bags hang with their
# back at y = 0 and their rings at z = 0. Things for the neck lie around their origin. What is made of felt, wool or fleece has
# the material `fur` and is really furry: its colours are painted, and the fourth channel says how long the hair is.

MADE = []


def wear(objs, name, at=(0, 0, 0), tilt=(0, 0, 0), ao=0.6, reach=0.12):
    """Joins the pieces; the object keeps its place and its turn, the game reads them."""
    out = join(objs, name)
    if ao:
        bake_ao(out, ao, reach, 24, ground=False)
    hair = out.data.attributes.get("hair")
    if hair:
        layer = out.data.color_attributes[COLOR]
        for loop in out.data.loops:
            c = layer.data[loop.index].color
            layer.data[loop.index].color = (c[0], c[1], c[2], hair.data[loop.vertex_index].value)
    out.name = out.data.name = name
    out.location = at
    out.rotation_euler = [math.radians(a) for a in tilt]
    MADE.append(out)
    return out


def hollow(name, profile, segments=24, mat=None, wobble=0.0, seed=0):
    """Turned around the upright axis and open at its ends: a disc that closes them would show in every brim."""
    out = lathe(name, profile, segments, mat, wobble, seed)
    bm = bmesh.new()
    bm.from_mesh(out.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4], context="FACES_ONLY")
    bm.to_mesh(out.data)
    bm.free()
    return out


def fuzzy(obj, length):
    """Makes something of felt or wool: `length` of its hair in units of 0.06."""
    obj.data.materials.clear()
    obj.data.materials.append(material("fur"))
    hair = obj.data.attributes.new("hair", "FLOAT", "POINT")
    for v in obj.data.vertices:
        hair.data[v.index].value = length
    return obj


def shaded(low, high, a, b, axis=2):
    """Colour by height."""
    low, high = srgb(low), srgb(high)
    return lambda p, n, m: mix(low, high, smoothstep(a, b, p[axis]))


def placed(obj, at=(0, 0, 0), turn=(0, 0, 0), size=1.0):
    obj.matrix_basis = Matrix.LocRotScale(Vector(at), Euler([math.radians(a) for a in turn]), Vector((size,) * 3) if isinstance(size, (int, float)) else Vector(size))
    return bake_transform(obj)


def around(radius, z, steps, start=0.0, end=360.0):
    """Points of an arc around the upright axis; 0 degrees is in front."""
    angles = [math.radians(start + (end - start) * i / steps) for i in range(steps + 1)]
    return [Vector((math.sin(a) * radius, -math.cos(a) * radius, z(a) if callable(z) else z)) for a in angles]


def dot(name, r, at, colour, scale=(1, 1, 1), mat="gold", segments=9, rings=6):
    ball = sphere(name, r, at, scale, segments, rings, mat)
    paint(ball, srgb(colour))
    return ball


# ------------------------------------------------------------------------------------ pieces


def post_horn(size=1.0, at=(0, 0, 0), turn=(0, 0, 0)):
    """The golden post horn: a loop between a wide bell and a mouthpiece. Looks towards -Y."""
    line = [(0.082, 0, 0.036), (0.064, 0, 0.022), (0.043, 0, 0.002), (0.02, 0, -0.02), (0, 0.004, -0.027), (-0.023, 0.006, -0.015), (-0.031, 0.003, 0.008), (-0.021, 0, 0.029), (0, -0.002, 0.037)]
    line += [(0.021, -0.003, 0.029), (0.031, -0.004, 0.008), (0.023, -0.006, -0.015), (0, -0.007, -0.027), (-0.022, -0.005, -0.018), (-0.045, -0.002, 0.003), (-0.065, 0, 0.022), (-0.084, 0, 0.037)]
    n = 44
    radii = [0.0082 if i < 2 else 0.005 + 0.0028 * (i / n) + 0.0155 * smoothstep(0.86, 1.0, i / n) ** 1.6 for i in range(n + 1)]
    horn = tube("horn", [curve(line, i / n) for i in range(n + 1)], radii, 7, "gold")
    paint(horn, lambda p, n_, m: mix(srgb("#c98a1c"), srgb("#ffd76a"), smoothstep(-0.6, 0.7, n_.z - 0.4 * n_.y)))
    return placed(horn, at, turn, size)


def visor(r, reach, spread, drop, thick=0.009, mat="claw", colours=("#0b0c14", "#272938"), rim="#2a2c40", tilt=0.35):
    """A peak in front of a cap of radius `r`; `spread`: half its angle in degrees."""
    rows, columns = 5, 16

    def at(i, j):
        a = math.radians(spread) * (i / columns * 2 - 1)
        k = max(0.0, math.cos(a / math.radians(spread) * math.pi / 2)) ** 0.55
        out = r + reach * j / rows * k
        return Vector((math.sin(a) * out, -math.cos(a) * out, -drop * (j / rows) ** 1.4 * k - tilt * r * (1 - math.cos(a)) * j / rows))

    verts = [at(i, j) for j in range(rows + 1) for i in range(columns + 1)]
    faces = [(j * (columns + 1) + i, j * (columns + 1) + i + 1, (j + 1) * (columns + 1) + i + 1, (j + 1) * (columns + 1) + i) for j in range(rows) for i in range(columns)]
    peak = from_data("visor", verts, faces, mat)
    apply(peak, "SOLIDIFY", thickness=thick, offset=0)
    paint(peak, lambda p, n, m: mix(srgb(colours[0]), srgb(colours[1]), smoothstep(-0.2, 0.9, n.z)))
    edge = tube("rim", [at(i, rows) for i in range(columns + 1)], 0.0062, 6, mat)
    paint(edge, srgb(rim))
    return [peak, edge]


def letter(w=0.11, h=0.075, at=(0, 0, 0), turn=(0, 0, 0)):
    """A cream envelope. Looks towards -Y, its lower edge at the origin."""
    paper = cube("paper", (w, 0.007, h), (0, 0, h / 2), bevel=0.0025, segments=1, mat="cloth")
    paint(paper, lambda p, n, m: mix(srgb("#f3e2bd"), srgb("#fff8e6"), smoothstep(0, h, p.z)))
    parts = [paper]
    for y in (-0.0045, 0.0045):
        for s in (1, -1):
            fold = tube("fold", [(s * w * 0.47, y, h * 0.95), (0, y, h * 0.42)], 0.0016, 4, "cloth")
            paint(fold, srgb("#c9ab78"))
            parts.append(fold)
    return placed(join(parts, "letter"), at, turn)


def ribbon_bow(size, colours, dots=None):
    """Two full loops, a knot and two short ends. Looks towards -Y."""
    parts = []
    for s in (1, -1):
        wing = sphere("wing", 1.0, (0, 0, 0), (1, 1, 1), 18, 12, "cloth")
        for v in wing.data.vertices:
            x, y, z = v.co
            t = (x + 1) / 2
            tall = 0.13 + 0.37 * smoothstep(0.0, 0.75, t)
            # Creases run from the knot into the loop.
            crease = 1 - 0.16 * smoothstep(0.75, 0.1, t) * (0.5 + 0.5 * math.cos(z * 9))
            v.co = (s * (0.06 + 0.84 * t), y * (0.1 + 0.13 * smoothstep(0.0, 0.6, t)) * crease, z * tall + 0.05 * t)
        parts.append(wing)
        verts = []
        for t in (0, 0.33, 0.66, 1):
            for d in (-1, 0, 1):
                notch = 0.11 if d == 0 and t == 1 else 0
                verts.append((s * (0.02 + 0.34 * t * t + 0.14 * t) + d * (0.1 + 0.12 * t), 0.02 - 0.05 * math.sin(t * 3), -0.04 - 0.72 * t + notch))
        end = from_data("end", verts, [(r * 3 + k, r * 3 + k + 1, r * 3 + k + 4, r * 3 + k + 3) for r in range(3) for k in range(2)], "cloth")
        apply(end, "SOLIDIFY", thickness=0.05, offset=0)
        parts.append(end)
    parts.append(sphere("knot", 0.15, (0, -0.05, 0), (0.95, 0.95, 1.15), 12, 8, "cloth"))
    for o in parts:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data)
        bm.free()
    out = join(parts, "bow")
    shade_smooth(out, 50)
    paint(out, lambda p, n, m: mix(srgb(colours[0]), srgb(colours[1]), smoothstep(-0.6, 0.8, n.z - 0.3 * n.y)))
    spots = []
    for x, z, r in ((0.42, 0.18, 0.07), (0.7, 0.3, 0.075), (0.78, -0.02, 0.07), (0.5, -0.12, 0.07), (0.7, -0.3, 0.06), (0.24, -0.42, 0.05)) if dots else ():
        for s in (1, -1):
            hit, at, normal, _ = out.ray_cast(Vector((s * x, -2, z)), Vector((0, 1, 0)))
            if hit:
                spot = sphere("spot", r, (0, 0, 0), (1, 1, 0.12), 10, 4, "cloth")
                spot.matrix_basis = Matrix.LocRotScale(at, Vector((0, 0, 1)).rotation_difference(normal), None)
                paint(spot, srgb(dots))
                spots.append(spot)
    return placed(join([out, *spots], "bow"), size=size)

# -------------------------------------------------------------------------------------- hats
# Where they lie: their middle on the head. They lean back a little.

ON_TOP = HEAD + Vector((0, 0.022, 0.188))


def cap_crown(profile, colours, segments=48, front=0.0, seams=8):
    """
    The soft part of a cap. `front`: how much higher it is above the forehead. Seams run up to its middle; `segments` must be
    a multiple of twice their number, or no place of the mesh lies on them.
    """
    top = hollow("crown", profile, segments, "cloth")
    high = max(z for _, z in profile)
    for v in top.data.vertices:
        v.co.z += front * -v.co.y / 0.25 * smoothstep(0.0, high, v.co.z)

    def tone(p, n, m):
        a = (math.atan2(p.x, -p.y) / (2 * math.pi) + 0.5 / seams) * seams
        line = smoothstep(0.09, 0.02, abs(a - round(a))) * smoothstep(0.02, 0.06, p.z)
        c = mix(srgb(colours[0]), srgb(colours[1]), smoothstep(-0.02, high, p.z))
        return mix(c, tuple(x * 0.3 for x in c), line)

    paint(top, tone)
    return fuzzy(top, 0.11)


def hat_post():
    crown = cap_crown([(0.196, 0.0), (0.203, 0.004), (0.203, 0.045), (0.214, 0.055), (0.242, 0.08), (0.258, 0.106), (0.256, 0.128), (0.232, 0.146), (0.17, 0.158), (0.08, 0.163), (0.0, 0.164)], ("#2c2d44", "#4b4f6c"), front=0.05)
    band = hollow("band", [(0.206, 0.0), (0.2095, 0.003), (0.2095, 0.041), (0.206, 0.045)], 40, "cloth")
    paint(band, shaded("#1d1e30", "#2f3148", 0, 0.045))
    fuzzy(band, 0.08)
    piping = tube("piping", around(0.2595, lambda a: 0.117 + 0.037 * math.cos(a), 32), 0.0048, 5, "cloth", cap=False)
    paint(piping, srgb("#6c74a4"))
    cord = tube("cord", around(0.2145, 0.014, 18, -72, 72), 0.0082, 6, "claw")
    paint(cord, srgb("#14131f"))
    buttons = [dot("button", 0.0155, around(0.213, 0.013, 1, a, a)[0], "#ffd257", segments=10, rings=7) for a in (72, -72)]
    knob = dot("knob", 0.024, (0, 0, 0.166), "#34364e", (1, 1, 0.45), "cloth", 12, 6)
    wear([crown, band, piping, cord, *visor(0.206, 0.092, 74, 0.036), *buttons, post_horn(1.12, (0, -0.25, 0.092), (15, 0, 0)), knob], "post_hat_post", ON_TOP + Vector((0, 0.022, 0.012)), (-14, 0, 0))


def hat_beret():
    top = hollow("top", [(0.19, 0.0), (0.198, 0.012), (0.235, 0.034), (0.288, 0.052), (0.305, 0.076), (0.285, 0.102), (0.21, 0.124), (0.11, 0.134), (0.0, 0.137)], 40, "cloth", 0.05, 4)
    for v in top.data.vertices:
        # It hangs down on one side.
        k = smoothstep(0.03, 0.12, v.co.z)
        v.co.x += 0.045 * k
        v.co.z -= 0.055 * max(0.0, v.co.x / 0.3) * k
    paint(top, shaded("#8f1a26", "#cf3a42", 0.0, 0.13))
    fuzzy(top, 0.16)
    band = hollow("band", [(0.194, -0.006), (0.204, -0.002), (0.206, 0.014), (0.2, 0.022)], 36, "cloth")
    paint(band, srgb("#5c1220"))
    stalk = tube("stalk", [(0.04, 0, 0.128), (0.042, 0.002, 0.152), (0.05, 0.006, 0.17)], [0.011, 0.0085, 0.0075], 7, "cloth")
    paint(stalk, srgb("#8f1626"))
    wear([top, band, stalk, post_horn(0.62, (-0.125, -0.222, 0.048), (28, 0, -30))], "post_hat_beret", ON_TOP + Vector((0, 0, 0.004)), (-10, 9, 0))


def plaited(name, profile, rings, segments, low, high):
    """Straw: every ring is a plait of its own, light on its back and dark in the furrow."""
    points = [Vector((r, 0, z)) for r, z in profile]
    lengths = [0.0]
    for a, b in zip(points, points[1:]):
        lengths.append(lengths[-1] + (b - a).length)
    line = []
    for i in range(rings * 2 + 1):
        at = lengths[-1] * i / (rings * 2)
        k = max(0, min(len(points) - 2, next((j for j, l in enumerate(lengths) if l >= at), 1) - 1))
        d = points[k + 1] - points[k]
        p = points[k] + d * ((at - lengths[k]) / max(1e-6, d.length))
        out = Vector((d.z, 0, -d.x)).normalized()
        p += out * (0.0016 if i % 2 else -0.0016)
        line.append((max(0.0, p.x), p.z))
    hat = hollow(name, line, segments, "cloth")
    rng = random.Random(8)
    tone = {}
    for v in hat.data.vertices:
        ring = min(range(len(line)), key=lambda i: abs(line[i][0] - math.hypot(v.co.x, v.co.y)) + abs(line[i][1] - v.co.z))
        tone[v.index] = mix(srgb(low), srgb(high), (0.72 if ring % 2 else 0.12) + 0.28 * rng.random())
    return toned(hat, tone)


def hat_straw():
    top = plaited("top", [(0.2, 0.045), (0.194, 0.075), (0.182, 0.1), (0.158, 0.122), (0.118, 0.137), (0.06, 0.145), (0.0, 0.147)], 9, 44, "#a87832", "#f3d792")
    brim = plaited("brim", [(0.35, 0.02), (0.335, 0.008), (0.3, 0.0), (0.262, -0.002), (0.225, 0.003), (0.195, 0.008)], 8, 48, "#a87832", "#f3d792")
    edge = tube("edge", around(0.352, 0.02, 48), 0.0055, 5, "cloth", cap=False)
    paint(edge, srgb("#d9b265"))
    under = hollow("under", [(0.35, 0.016), (0.3, -0.005), (0.262, -0.007), (0.225, -0.002), (0.195, 0.003)], 40, "cloth")
    paint(under, srgb("#c79a50"))
    for o in (brim, under, edge):
        for v in o.data.vertices:
            # Turned up at the sides and behind, a little down in front.
            k = smoothstep(0.2, 0.36, math.hypot(v.co.x, v.co.y))
            v.co.z += k * (0.05 * (abs(v.co.x) / 0.35) ** 2 - 0.022 * max(0.0, -v.co.y / 0.35) + 0.008 * math.sin(math.atan2(v.co.x, v.co.y) * 5))
    band = hollow("band", [(0.2, 0.008), (0.207, 0.012), (0.2065, 0.05), (0.2, 0.054)], 40, "cloth")
    paint(band, shaded("#6d1430", "#a02348", 0.005, 0.055))
    bow = placed(ribbon_bow(0.082, ("#741632", "#b52c54")), (0.176, 0.125, 0.034), (0, 0, 126))
    wear([top, brim, under, edge, band, bow], "post_hat_straw", ON_TOP + Vector((0, 0.004, 0.012)), (-6, 4, 0))


def outline_leaf(points, colours, bend=0.25):
    """A leaf from the outline of its right half; it lies in the XY plane, its stalk at the origin, its tip towards +Y."""
    n = len(points)
    verts = [(0, y, -bend * 0.12 * (y - 0.5) ** 2) for _, y in points]
    tones = [0.05] * n
    for s in (1, -1):
        verts += [(s * x, y + 0.12 * x, 0.35 * bend * abs(x) - bend * 0.5 * (y - 0.5) ** 2) for x, y in points]
        tones += [0.35 + 1.3 * x for x, _ in points]
    faces = []
    for k, s in enumerate((1, -1)):
        for i in range(n - 1):
            a, b, c, d = i, i + 1, n * (k + 1) + i + 1, n * (k + 1) + i
            faces.append((a, d, c, b) if s == 1 else (a, b, c, d))
    leaf = from_data("leaf", verts, faces, "cloth")
    return toned(leaf, [mix(srgb(colours[0]), srgb(colours[1]), min(1, t)) for t in tones])


def toned(obj, tones):
    """Paints every place in its own colour."""
    layer = obj.data.color_attributes.get(COLOR) or obj.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for loop in obj.data.loops:
        layer.data[loop.index].color = (*tones[loop.vertex_index], 1)
    return obj


OAK = [(0.0, 0.0), (0.05, 0.12), (0.17, 0.2), (0.1, 0.3), (0.26, 0.42), (0.15, 0.52), (0.29, 0.65), (0.16, 0.75), (0.2, 0.88), (0.08, 0.96), (0.0, 1.0)]
MAPLE = [(0.0, 0.0), (0.12, 0.06), (0.36, -0.04), (0.27, 0.14), (0.56, 0.3), (0.35, 0.34), (0.42, 0.52), (0.18, 0.46), (0.21, 0.72), (0.1, 0.68), (0.0, 1.0)]
BIRCH = [(0.0, 0.0), (0.16, 0.12), (0.27, 0.3), (0.25, 0.5), (0.16, 0.7), (0.07, 0.88), (0.0, 1.0)]


def hat_acorn():
    dome = hollow("dome", [(0.2, 0.0), (0.232, -0.004), (0.25, 0.008), (0.252, 0.028), (0.244, 0.055), (0.226, 0.085), (0.198, 0.112), (0.16, 0.135), (0.115, 0.152), (0.06, 0.163), (0.0, 0.166)], 54, "wood")
    apply(dome, "SUBSURF", levels=1)
    tones = []
    for v in dome.data.vertices:
        # Scales in rows, each row over the next one.
        hump = 0.3
        if v.co.z >= 0.004 and math.hypot(v.co.x, v.co.y) >= 0.03:
            row = max(0.0, 1 - v.co.z / 0.168) ** 0.62 * 7.2
            a = math.atan2(v.co.x, v.co.y) / (2 * math.pi) * 18 + 0.5 * (int(row) % 2)
            dx, dy = (a - math.floor(a) - 0.5) * 2, row - math.floor(row)
            hump = max(0.0, 1 - (dx * dx * 0.9 + (1 - dy) ** 2 * 0.55)) ** 0.7
            v.co += (Vector((v.co.x, v.co.y, 0.25 * v.co.z)).normalized() + Vector((0, 0, 0.6))) * 0.0095 * hump
        tones.append(mix(srgb("#6d4420"), srgb("#c98f4c"), hump))
    toned(dome, tones)
    shade_smooth(dome)
    decimate(dome, 2000)
    stalk = tube("stalk", [(0, 0, 0.155), (0.004, 0.004, 0.19), (0.018, 0.012, 0.222), (0.044, 0.02, 0.246)], [0.021, 0.0155, 0.0135, 0.018], 8, "wood")
    paint(stalk, shaded("#7a4f26", "#b9854a", 0.15, 0.25))
    leaf = placed(outline_leaf(OAK, ("#8d9b34", "#c9b23c")), (0.022, 0.008, 0.2), (18, -14, 118), 0.17)
    wear([dome, stalk, leaf], "post_hat_acorn", ON_TOP + Vector((0, 0, -0.012)), (-8, 5, 0))


def hat_leaves():
    rng = random.Random(5)
    tones = [("#b8321e", "#ec6a34"), ("#c9761c", "#f6b440"), ("#d8a02a", "#ffdc6a"), ("#8a2a1e", "#d04a30"), ("#7f8a2e", "#c0ba4a")]
    parts = []
    count = 36
    for i in range(count):
        a = i / count * 2 * math.pi + rng.uniform(-0.06, 0.06)
        out = Vector((math.sin(a), -math.cos(a), 0))
        beside = Vector((math.cos(a), math.sin(a), 0)) * (1 if i % 2 else -1)
        layer = i % 3
        # They lie one over the other, tips out, up and to both sides.
        tip = (beside * rng.uniform(0.5, 0.95) + Vector((0, 0, (0.75, 0.25, -0.1)[layer] + rng.uniform(-0.15, 0.15))) + out * (0.35, 0.6, 0.5)[layer]).normalized()
        up = (out * 0.75 + Vector((0, 0, 0.6)) - tip * tip.dot(out * 0.75 + Vector((0, 0, 0.6)))).normalized()
        right = tip.cross(up)
        leaf = outline_leaf([MAPLE, OAK, MAPLE, BIRCH][i % 4], tones[(i * 2 + i // 3) % 5], 0.45)
        frame_ = Matrix((right, tip, up)).transposed().to_4x4()
        at = out * (0.225 + 0.008 * layer) + Vector((0, 0, 0.012 + 0.014 * (2 - layer)))
        leaf.matrix_basis = Matrix.Translation(at) @ frame_ @ Matrix.Scale(rng.uniform(0.165, 0.215), 4) @ Matrix.Translation((0, -0.22, 0))
        parts.append(bake_transform(leaf))
    ring = tube("ring", around(0.222, lambda a: 0.012 + 0.006 * math.sin(a * 6), 26), 0.013, 5, "wood", cap=False)
    paint(ring, srgb("#6b4524"))
    parts.append(ring)
    for k, a in enumerate((-36, -24, -30, 41, 50, 149, 157, 223)):
        berry = sphere("berry", 0.02 - 0.002 * (k % 2), around(0.268, 0.034 + 0.026 * (k % 3 == 2), 1, a, a)[0], segments=9, rings=6, mat="skin")
        paint(berry, lambda p, n, m: mix(srgb("#a8141e"), srgb("#ff4a3a"), smoothstep(-0.7, 0.7, n.z)))
        parts.append(berry)
    wear(parts, "post_hat_leaves", ON_TOP + Vector((0, 0.002, -0.022)), (-9, 0, 0), 0.35, 0.06)


def hat_red():
    dome = cap_crown([(0.204, 0.0), (0.214, 0.004), (0.217, 0.03), (0.214, 0.065), (0.2, 0.1), (0.17, 0.13), (0.122, 0.151), (0.06, 0.163), (0.0, 0.166)], ("#8f1a26", "#c9343e"), 36, 0.012, 6)
    knob = dot("knob", 0.0165, (0, 0, 0.167), "#a01826", (1, 1, 0.6), "cloth", 10, 6)
    peak = visor(0.212, 0.13, 62, 0.036, 0.011, "cloth", ("#701019", "#a82430"), "#5c0e16", 0.3)
    wear([dome, knob, *peak, post_horn(1.0, (0, -0.226, 0.068), (14, 0, 0))], "post_hat_red", ON_TOP, (-10, 0, 0))


def hat_winter():
    n = 48
    navy, white, red = srgb("#22376e"), srgb("#fbf1e2"), srgb("#c9353a")
    # Radius, height, and the colours of even and odd stitches.
    rows = [(0.214, 0.03, navy, navy), (0.221, 0.05, navy, navy), (0.2205, 0.064, navy, navy), (0.2195, 0.07, white, navy), (0.2175, 0.081, white, white), (0.215, 0.088, navy, white), (0.213, 0.095, navy, navy), (0.21, 0.101, red, white), (0.206, 0.11, white, red), (0.201, 0.12, red, white), (0.197, 0.126, navy, navy), (0.191, 0.134, white, navy), (0.183, 0.144, white, white), (0.177, 0.15, navy, white), (0.169, 0.157, navy, navy), (0.14, 0.178, navy, navy), (0.095, 0.196, navy, navy), (0.045, 0.206, navy, navy), (0.0, 0.208, navy, navy)]
    dome = from_data("dome", [(math.sin(i / n * 2 * math.pi) * r * (1.012 if i % 2 else 0.988), -math.cos(i / n * 2 * math.pi) * r * (1.012 if i % 2 else 0.988), z) for r, z, _, _ in rows for i in range(n)], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)], "cloth")
    toned(dome, [row[3] if i % 2 else row[2] for row in rows for i in range(n)])
    cuff = hollow("cuff", [(0.198, -0.006), (0.226, -0.008), (0.236, 0.006), (0.238, 0.03), (0.233, 0.053), (0.22, 0.06), (0.208, 0.052)], n, "cloth")
    for v in cuff.data.vertices:
        k = 1 + 0.02 * math.cos(math.atan2(v.co.x, v.co.y) * 24)
        v.co.x *= k
        v.co.y *= k
    paint(cuff, lambda p, n_, m: mix(srgb("#8f1f28"), srgb("#d8434a"), 0.5 + 0.5 * math.cos(math.atan2(p.x, p.y) * 24)))
    ball = ico("ball", 0.05, (0, 0.004, 0.245), (1, 1, 0.95), 3, "cloth")
    paint(ball, srgb("#fbf4ea"))
    wear([fuzzy(dome, 0.16), fuzzy(cuff, 0.2), fuzzy(ball, 0.95)], "post_hat_winter", ON_TOP + Vector((0, 0, -0.018)), (-9, 3, 0), 0.4)

def hat_ranger():
    top = hollow("top", [(0.2, -0.004), (0.203, 0.02), (0.205, 0.05), (0.206, 0.085), (0.2, 0.115), (0.18, 0.137), (0.145, 0.15), (0.08, 0.156), (0.0, 0.157)], 40, "cloth")
    for v in top.data.vertices:
        # A long dent on top and one on each side in front.
        k = smoothstep(0.1, 0.15, v.co.z)
        v.co.z -= 0.034 * k * math.exp(-((v.co.x / 0.055) ** 2)) * smoothstep(0.19, 0.05, abs(v.co.y))
        pinch = math.exp(-(((abs(v.co.x) - 0.13) / 0.05) ** 2 + ((v.co.y + 0.12) / 0.06) ** 2)) * smoothstep(0.06, 0.12, v.co.z)
        v.co.x -= math.copysign(0.03 * pinch, v.co.x)
    brim = hollow("brim", [(0.195, 0.0), (0.23, -0.006), (0.275, -0.014), (0.318, -0.018), (0.332, -0.012), (0.33, -0.004), (0.316, -0.006), (0.275, -0.003), (0.23, 0.005), (0.195, 0.01)], 44, "cloth")
    for v in brim.data.vertices:
        k = smoothstep(0.2, 0.33, math.hypot(v.co.x, v.co.y))
        v.co.z += k * (0.05 * (abs(v.co.x) / 0.33) ** 2.5 - 0.016 * (v.co.y / 0.33) ** 2)
    for o in (top, brim):
        paint(o, lambda p, n, m: mix(srgb("#7d6b48"), srgb("#b8a276"), smoothstep(-0.03, 0.16, p.z) * 0.7 + 0.3 * (0.5 + 0.5 * fbm(p, 2, 24))))
        fuzzy(o, 0.07)
    band = hollow("band", [(0.203, 0.006), (0.2115, 0.01), (0.2125, 0.036), (0.206, 0.04)], 40, "skin")
    paint(band, shaded("#54301c", "#7d4a2a", 0, 0.04))
    clasp = placed(frame(0.044, 0.04, 0.007, "#e0a83a"), (0.166, -0.138, 0.023), (0, 0, 50))
    wear([top, brim, band, clasp, post_horn(1.0, (0, -0.216, 0.078), (3, 0, 0))], "post_hat_ranger", ON_TOP + Vector((0, 0.003, 0.012)), (-6, -3, 0))


def hat_pilot():
    # A leather helmet that leaves room for the ears.
    profile = [(0.262, -0.125), (0.283, -0.07), (0.291, -0.01), (0.281, 0.045), (0.255, 0.095), (0.212, 0.138), (0.152, 0.168), (0.08, 0.184), (0.0, 0.189)]
    dome = hollow("dome", profile, 48, "skin")
    apply(dome, "SUBSURF", levels=1)

    def edge(a):
        """Height of the rim: high on the forehead and around the ears, low behind."""
        ears = math.exp(-(((abs(a) - 1.62) / 0.42) ** 2)) * 0.1
        return -0.105 + 0.115 * smoothstep(1.35, 0.7, abs(a)) + ears

    def radius(z):
        for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
            if z <= z1:
                return r0 + (r1 - r0) * max(0.0, (z - z0) / (z1 - z0))
        return 0.0

    bm = bmesh.new()
    bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < edge(math.atan2(v.co.x, -v.co.y)) - 0.012], context="VERTS")
    bm.to_mesh(dome.data)
    bm.free()

    def leather(p, n, m):
        seam = smoothstep(0.013, 0.004, abs(p.x)) + smoothstep(0.013, 0.004, abs(abs(p.x) - 0.12 - 0.05 * p.y))
        c = mix(srgb("#6b3d22"), srgb("#a8683c"), smoothstep(-0.1, 0.17, p.z) * 0.8 + 0.25 * fbm(p, 3, 14))
        return mix(c, srgb("#4a2814"), min(1, seam) * 0.8)

    paint(dome, leather)
    decimate(dome, 1500)

    def rim_at(a):
        z = edge(a)
        r = radius(z)
        return Vector((math.sin(a) * r, -math.cos(a) * r, z))

    fleece = tube("fleece", [rim_at(-math.pi + i / 44 * 2 * math.pi) for i in range(45)], [0.021 + 0.004 * math.sin(i * 2.4) for i in range(45)], 7, "cloth", cap=False)
    paint(fleece, lambda p, n, m: mix(srgb("#d9c49c"), srgb("#f7e8c8"), smoothstep(-0.5, 0.8, n.z)))
    fuzzy(fleece, 0.4)
    parts = [dome, fleece]
    for s in (1, -1):
        rim = hollow("rim", [(0.062, -0.012), (0.079, -0.01), (0.082, 0.008), (0.074, 0.024), (0.063, 0.02), (0.061, 0.0)], 22, "gold")
        paint(rim, srgb("#d9a441"))
        glass = sphere("glass", 0.066, (0, 0, 0), (1, 1, 0.3), 18, 7, "glass")
        paint(glass, lambda p, n, m: mix(srgb("#1f6f8c"), srgb("#8fe6ff"), smoothstep(-0.05, 0.05, p.y)))
        parts += [placed(rim, (s * 0.082, -0.252, 0.075), (62, 0, s * 17)), placed(glass, (s * 0.084, -0.258, 0.079), (62, 0, s * 17))]
    bridge = tube("bridge", [(-0.024, -0.276, 0.078), (0, -0.281, 0.081), (0.024, -0.276, 0.078)], 0.01, 6, "gold")
    paint(bridge, srgb("#c9923a"))
    strap = tube("strap", around(0.281, lambda a: 0.045 + 0.033 * math.cos(a), 26, 32, 328), 0.0155, 6, "cloth")
    paint(strap, srgb("#3a2414"))
    wear([*parts, bridge, strap], "post_hat_pilot", ON_TOP + Vector((0, -0.006, -0.012)), (-7, 0, 0), 0.5)


def hat_crown():
    n, points = 56, 7
    verts = []
    for i in range(n):
        a = i / n * 2 * math.pi
        spike = max(0.0, math.cos(a * points)) ** 1.6
        low = 0.5 + 0.5 * math.cos(a * points)
        verts += [(math.sin(a) * r, -math.cos(a) * r, z) for r, z in ((0.198, 0.0), (0.204, 0.045), (0.214 + 0.022 * spike, 0.075 + 0.02 * low + 0.075 * spike))]
    faces = [(i * 3 + k, (i + 1) % n * 3 + k, (i + 1) % n * 3 + k + 1, i * 3 + k + 1) for i in range(n) for k in range(2)]
    ring = from_data("ring", verts, faces, "gold")
    apply(ring, "SOLIDIFY", thickness=0.012, offset=1)
    shade_smooth(ring, 40)
    paint(ring, shaded("#b87a16", "#ffe08a", -0.01, 0.15))
    parts = [ring]
    for z, r in ((0.004, 0.207), (0.043, 0.211)):
        line = tube("line", around(r, z, 40), 0.0065, 6, "gold", cap=False)
        paint(line, srgb("#ffd86e"))
        parts.append(line)
    velvet = hollow("velvet", [(0.196, 0.03), (0.2, 0.06), (0.185, 0.1), (0.14, 0.128), (0.07, 0.14), (0.0, 0.142)], 32, "cloth")
    paint(velvet, shaded("#4a0c22", "#8f1d3a", 0.03, 0.14))
    fuzzy(velvet, 0.12)
    parts.append(velvet)
    for i in range(points):
        a = i * 360 / points
        parts.append(dot("ball", 0.0165, around(0.243, 0.18, 1, a, a)[0], "#fff0b8", segments=10, rings=7))
        b = a + 180 / points
        parts.append(dot("gem", 0.0155, around(0.212, 0.0235, 1, b, b)[0], ("#ff3f62", "#3fb4ff", "#5fe07a")[i % 3], (1, 1, 1.1), "crystal"))
    parts.append(post_horn(0.78, (0, -0.226, 0.074), (6, 0, 0)))
    wear(parts, "post_hat_crown", ON_TOP + Vector((0, 0, 0.008)), (-9, 4, 0), 0.4)


# -------------------------------------------------------------------------------------- bags


def bag_body(w, h, d, colours, mat="skin", soft=0.03):
    """A soft box, wider at the bottom. Its back is at y = 0, its upper edge at z = 0."""
    box = cube("box", (w, d, h), (0, -d / 2, -h / 2), bevel=soft, segments=3, mat=mat)
    for v in box.data.vertices:
        k = -v.co.z / h
        v.co.x *= 0.93 + 0.1 * k
        v.co.y *= 0.8 + 0.3 * k
    paint(box, lambda p, n, m: mix(srgb(colours[0]), srgb(colours[1]), smoothstep(-h, 0, p.z) * 0.7 + 0.3 * (0.5 + 0.5 * fbm(p, 2, 26))))
    return shade_smooth(box)


def bag_flap(w, d, deep, colours, hem, mat="cloth", point=0.0, hem_mat="skin"):
    """Lies over the top and hangs down in front by `deep`. Returns its pieces and the middle of its lower edge."""
    rows, columns = 9, 10
    line = [(0, -0.004, -0.018), (0, 0.004, 0.004), (0, -d * 0.35, 0.013), (0, -d * 0.86, 0.007), (0, -d - 0.008, -0.022), (0, -d * 1.08 - 0.012, -deep * 0.55), (0, -d * 1.13 - 0.013, -deep)]

    def at(i, j):
        u = i / columns * 2 - 1
        t = j / rows
        p = curve(line, t)
        half = w * 0.535 * (1 - 0.02 * t) * (1 - 0.13 * smoothstep(0.86, 1.0, t))
        low = point * deep * smoothstep(0.5, 1.0, t) * (1 - abs(u) ** 1.6) - 0.12 * deep * smoothstep(0.8, 1.0, t) * abs(u) ** 5
        return Vector((u * half, p.y, p.z - low))

    n = columns + 1
    flap = from_data("flap", [at(i, j) for j in range(rows + 1) for i in range(n)], [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(rows) for i in range(columns)], mat)
    apply(flap, "SOLIDIFY", thickness=0.009, offset=1)
    paint(flap, shaded(*colours, -deep, 0.01))
    border = [at(0, j) for j in range(3, rows)] + [at(i, rows) for i in range(n)] + [at(columns, j) for j in range(rows - 1, 2, -1)]
    edge = tube("hem", [p + Vector((0, -0.004, 0)) for p in border], 0.0062, 5, hem_mat)
    paint(edge, srgb(hem))
    return [flap, edge], at(columns // 2, rows)


def frame(w, h, thick, colour, tongue=False):
    """A golden frame around the origin; looks towards -Y."""
    bars = [(-w / 2, 0, thick, h), (w / 2, 0, thick, h), (0, h / 2, w, thick), (0, -h / 2, w, thick)]
    if tongue:
        bars.append((0, 0, thick * 0.75, h))
    out = join([cube("bar", (a, 0.0095, b), (x, 0, z), bevel=0.0025, segments=1, mat="gold") for x, z, a, b in bars], "frame")
    paint(out, srgb(colour))
    return out


def buckle(at, size=1.0, leather="#5c3420"):
    """A frame on a short strap."""
    x, y, z = at
    strap = cube("strap", (0.026 * size, 0.008, 0.075 * size), (x, y - 0.006, z + 0.006 * size), bevel=0.003, segments=1, mat="skin")
    paint(strap, srgb(leather))
    return [strap, placed(frame(0.05 * size, 0.042 * size, 0.0085, "#e3aa38", True), (x, y - 0.0125, z))]


def bag_rings(w, colour="#d8a13a"):
    out = []
    for s in (1, -1):
        ring = tube("ring", [(s * (w * 0.5 + 0.004), -0.022 + 0.017 * math.cos(a), 0.004 + 0.02 * math.sin(a)) for a in [i / 12 * 2 * math.pi for i in range(13)]], 0.0042, 5, "gold", cap=False)
        paint(ring, srgb(colour))
        out.append(ring)
    return out


def bag_post(name, leather, flap, hem, precious=False):
    w, h, d = 0.225, 0.172, 0.082
    cover, tip = bag_flap(w, d, 0.098, flap, hem, "skin" if precious else "cloth", 0.0, "gold" if precious else "skin")
    letters = [letter(0.115, 0.1, (-w * 0.12, -d * 0.3, -0.008), (4, -10, 0)), letter(0.105, 0.09, (w * 0.17, -d * 0.58, -0.02), (7, 13, 0))]
    parts = [bag_body(w, h, d, leather), *cover, *letters, *bag_rings(w), *buckle((0, tip.y - 0.002, tip.z + 0.002), 1.0, leather[0])]
    parts += [dot("rivet", 0.0052, (s * 0.078, -d * 1.1 - 0.004, -h * 0.84), "#e3aa38", segments=7, rings=5) for s in (1, -1)]
    if precious:
        parts.append(post_horn(0.62, (0, -d * 1.05 - 0.022, -0.034), (-6, 0, 0)))
    wear(parts, name, ao=0.5, reach=0.06)


def bag_basket():
    w, h = 0.105, 0.13
    rows, columns = 13, 44
    verts, tones = [], []
    for j in range(rows + 1):
        t = j / rows
        r = 0.78 + 0.22 * t - 0.03 * math.sin(math.pi * t)
        for i in range(columns):
            a = 2 * math.pi * i / columns
            over = math.cos(a * columns / 4 + math.pi * (j % 2))
            k = r * (1 + 0.05 * over)
            verts.append((math.cos(a) * w * k, -0.075 + math.sin(a) * 0.068 * k, -h * (1 - t)))
            tones.append(mix(srgb("#8a5a2a"), srgb("#dba95e"), 0.5 + 0.5 * over))
    faces = [(j * columns + i, j * columns + (i + 1) % columns, (j + 1) * columns + (i + 1) % columns, (j + 1) * columns + i) for j in range(rows) for i in range(columns)]
    weave = toned(from_data("weave", verts, [*faces, tuple(reversed(range(columns)))], "wood"), tones)
    parts = [weave]
    for turn in (0, 1):
        rim = tube("rim", [(math.cos(a) * w * 1.03, -0.075 + math.sin(a) * 0.0714, 0.002 + 0.006 * math.sin(a * 11 + turn * math.pi)) for a in [i / 44 * 2 * math.pi for i in range(45)]], 0.0075, 5, "wood", cap=False)
        paint(rim, srgb(("#b98142", "#e2b56c")[turn]))
        parts.append(rim)
    cloth = placed(hollow("cloth", [(0.98, -0.02), (1.0, 0.004), (0.85, 0.02), (0.5, 0.03), (0.0, 0.032)], 28, "cloth", 0.05, 2), (0, -0.075, 0.0), size=(w * 0.96, 0.064, 1.0))
    paint(cloth, lambda p, n, m: srgb("#e6504a") if (int((p.x + 1) * 62) + int((p.y + 1) * 62)) % 2 == 0 else srgb("#fff6ea"))
    nut = sphere("nut", 0.026, (0.052, -0.105, 0.034), (1, 1, 1.1), 12, 8, "wood")
    paint(nut, shaded("#7a4520", "#c98a4a", 0.01, 0.06))
    letters = [letter(0.1, 0.085, (-0.03, -0.055, 0.005), (-6, -12, 0)), letter(0.095, 0.08, (0.032, -0.085, 0.0), (4, 14, 0))]
    wear([*parts, cloth, nut, *letters, *bag_rings(w * 1.9)], "post_bag_basket", ao=0.5, reach=0.05)


def bag_rucksack():
    w, h, d = 0.225, 0.235, 0.115
    leather = "#5c3420"
    cover, tip = bag_flap(w * 0.96, d, 0.095, ("#2c4a86", "#4067b4"), "#8a5530", "cloth", 0.1)
    pocket = cube("pocket", (0.13, 0.05, 0.085), (0, -d * 1.12, -h * 0.72), bevel=0.018, segments=2, mat="cloth")
    paint(pocket, shaded("#37603f", "#7db07c", -h * 0.95, -h * 0.5))
    lid = cube("lid", (0.138, 0.056, 0.028), (0, -d * 1.13, -h * 0.55), bevel=0.01, segments=2, mat="skin")
    paint(lid, srgb("#8a5530"))
    roll = tube("roll", [(x, -d * 0.42, 0.048) for x in [-0.118 + i / 22 * 0.236 for i in range(23)]], [0.028, *[0.038] * 21, 0.028], 14, "cloth")
    paint(roll, lambda p, n, m: srgb("#fff2dc") if int((p.x + 1) * 38) % 3 == 0 else srgb("#d9473f"))
    parts = [bag_body(w, h, d, ("#3f6b4a", "#6fa070"), "cloth", 0.045), *cover, pocket, lid, roll, dot("button", 0.01, (0, -d * 1.13 - 0.03, -h * 0.57), "#ffd257", segments=8)]
    for s in (1, -1):
        belt_ = tube("belt", [(s * 0.066, -d * 0.42 + 0.044 * math.cos(a), 0.048 + 0.044 * math.sin(a)) for a in [i / 12 * 2 * math.pi for i in range(13)]], 0.0075, 5, "skin", cap=False)
        paint(belt_, srgb(leather))
        parts += [belt_, *buckle((s * 0.062, tip.y - 0.002, tip.z + 0.012), 0.72, leather)]
    wear([*parts, letter(0.1, 0.09, (-0.085, -d * 0.5, -0.02), (0, -20, 0))], "post_bag_rucksack", ao=0.5, reach=0.08)


def bag_cross():
    w, h, d = 0.2, 0.15, 0.084
    parts = [bag_body(w, h, d, ("#c22a34", "#ee5a55"), "cloth", 0.034)]
    for z in (-0.028, -h + 0.03):
        seam = tube("seam", [(x, y, z) for x, y in ((-w * 0.5, -0.012), (-w * 0.51, -d * 0.6), (-w * 0.44, -d * 0.98), (0, -d), (w * 0.44, -d * 0.98), (w * 0.51, -d * 0.6), (w * 0.5, -0.012))], 0.006, 5, "cloth")
        paint(seam, srgb("#fff2e6"))
        parts.append(seam)
    parts.append(dot("disc", 0.048, (0, -d * 0.98, -h * 0.53), "#fffaf2", (1, 0.2, 1), "cloth", 22, 8))
    for a, b in ((0.062, 0.021), (0.021, 0.062)):
        bar = cube("bar", (a, 0.01, b), (0, -d * 0.98 - 0.009, -h * 0.53), bevel=0.003, segments=1, mat="cloth")
        paint(bar, srgb("#e02f3c"))
        parts.append(bar)
    handle = tube("handle", [(x, -d * 0.45, z) for x, z in ((-0.038, -0.004), (-0.034, 0.026), (0, 0.036), (0.034, 0.026), (0.038, -0.004))], 0.0085, 6, "cloth")
    paint(handle, srgb("#fff2e6"))
    wear([*parts, handle, letter(0.1, 0.08, (0.045, -d * 0.24, -0.02), (0, 13, 0)), *bag_rings(w, "#dcdce4")], "post_bag_cross", ao=0.45, reach=0.06)


# --------------------------------------------------------------------------- around the neck

NECK = Vector((0, -0.012, 0.668))


def neck_ring(a, wide=0.158, deep=0.15, drop=0.03):
    """Point of a loop around the neck, a = 0 in front below the chin."""
    front = (1 + math.cos(a)) / 2
    return Vector((math.sin(a) * wide, -math.cos(a) * deep, 0.022 - 2 * drop * front**2))


def neck_loop(name, radius, sides, steps=28, mat="cloth", **ring):
    return tube(name, [neck_ring(i / steps * 2 * math.pi, **ring) for i in range(steps + 1)], [radius * (1 + 0.1 * math.sin(i * 2.1)) for i in range(steps + 1)], sides, mat, cap=False)


def knitted(colours, stripes=None):
    def tone(p, n, m):
        a = math.atan2(p.x, -p.y)
        low, high = stripes if stripes and int((a / math.pi + 1) * 7 + 20) % 2 else colours
        return mix(srgb(low), srgb(high), 0.35 + 0.65 * (0.5 + 0.5 * math.sin(a * 46 + p.z * 60)))

    return tone


def scarf_end(name, colours, stripes, long, wide, lean, at):
    """A loose end; the game swings it around its upper edge."""
    rows = 10
    verts = []
    for j in range(rows + 1):
        t = j / rows
        w = wide * (0.72 + 0.28 * smoothstep(0, 0.4, t))
        verts += [(lean * t + u * w, -0.018 - 0.02 * math.sin(t * 2.8) - 0.006 * (1 - u * u), -long * t) for u in (-1, -0.5, 0, 0.5, 1)]
    end = from_data("end", verts, [(j * 5 + i, j * 5 + i + 5, j * 5 + i + 6, j * 5 + i + 1) for j in range(rows) for i in range(4)], "cloth")
    apply(end, "SOLIDIFY", thickness=0.018, offset=0)

    def tone(p, n, m):
        low, high = stripes if stripes and int(-p.z / long * 5 + 20.5) % 2 else colours
        return mix(srgb(low), srgb(high), 0.4 + 0.6 * (0.5 + 0.5 * math.sin(p.z * 330)))

    paint(end, tone)
    parts = [fuzzy(end, 0.16)]
    for i in range(6):
        u = i / 5 * 2 - 1
        x = lean + u * wide * 0.9
        thread = tube("thread", [(x, -0.02, -long + 0.004), (x + 0.003 * u, -0.022, -long - 0.02), (x + 0.008 * u, -0.018, -long - 0.042)], [0.0052, 0.0058, 0.0025], 5, "cloth")
        paint(thread, srgb(colours[1]))
        parts.append(thread)
    wear(parts, name, at, ao=0)


def neck_scarf(name, colours, stripes=None):
    loop = neck_loop("loop", 0.047, 10, 30)
    second = placed(neck_loop("second", 0.035, 8, 30, wide=0.17, deep=0.164, drop=0.036), (0, 0, -0.034))
    paint(loop, knitted(colours, stripes))
    paint(second, knitted((colours[0], colours[0]), stripes and (stripes[0], stripes[0])))
    for o in (loop, second):
        fuzzy(o, 0.2)
    side = neck_ring(0.62, 0.178, 0.186, 0.045)
    knot = sphere("knot", 0.047, side - Vector((0, 0, 0.012)), (1.0, 0.8, 1.05), 12, 9, "cloth")
    paint(knot, knitted(colours))
    fuzzy(knot, 0.2)
    wear([loop, second, knot], f"post_neck_{name}", NECK, ao=0.5, reach=0.05)
    scarf_end(f"post_neck_{name}_end_1", colours, stripes, 0.2, 0.036, 0.022, NECK + side + Vector((0.006, 0, -0.035)))
    scarf_end(f"post_neck_{name}_end_2", colours, stripes, 0.15, 0.034, -0.012, NECK + side + Vector((-0.012, -0.008, -0.035)))


def neck_kerchief():
    navy = ("#2a2c44", "#4b5074")
    ring = dict(wide=0.16, deep=0.152, drop=0.032)
    loop = neck_loop("loop", 0.034, 8, **ring)
    paint(loop, lambda p, n, m: mix(srgb(navy[0]), srgb(navy[1]), smoothstep(-0.6, 0.8, n.z)))
    # A corner of the cloth lies on her back, the golden clasp in front.
    rows, columns = 8, 12
    verts = []
    for j in range(rows + 1):
        t = j / rows
        for i in range(columns + 1):
            u = i / columns * 2 - 1
            verts.append(neck_ring(math.pi + u * 1.15 * (1 - 0.93 * t), 0.168 + 0.015 * t, 0.162 + 0.05 * t, 0.03) + Vector((0, 0, -0.005 - 0.17 * t)))
    n = columns + 1
    back = from_data("back", verts, [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(rows) for i in range(columns)], "cloth")
    half = mix(srgb(navy[0]), srgb(navy[1]), 0.5)
    toned(back, [srgb("#ffd257") if k // n >= rows - 1 or k % n in (1, columns - 1) else half for k in range(len(verts))])
    apply(back, "SOLIDIFY", thickness=0.01, offset=0)
    front = neck_ring(0, 0.16, 0.186, 0.034)
    parts = [loop, back, dot("clasp", 0.022, front + Vector((0, -0.004, 0)), "#ffd257", (1, 0.7, 1), segments=12, rings=8)]
    for s in (1, -1):
        tip = from_data("tip", [front + Vector(q) for q in ((0, 0, 0.012), (0, 0, -0.012), (s * 0.05, 0.004, -0.085), (s * 0.085, 0.012, -0.055))], [(0, 1, 2, 3)], "cloth")
        apply(tip, "SOLIDIFY", thickness=0.012, offset=0)
        apply(tip, "SUBSURF", levels=2)
        paint(tip, lambda p, n, m: mix(srgb(navy[0]), srgb(navy[1]), smoothstep(-0.7, 0.8, n.z - n.y)))
        parts.append(tip)
    wear(parts, "post_neck_kerchief", NECK, ao=0.45, reach=0.05)


def neck_bow():
    loop = neck_loop("loop", 0.021, 7)
    paint(loop, srgb("#c22440"))
    bow = placed(ribbon_bow(0.125, ("#a81c34", "#e0485a"), "#fff6ea"), neck_ring(0, 0.16, 0.196, 0.03) + Vector((0, 0, -0.012)), (-8, 0, 0))
    wear([loop, bow], "post_neck_bow", NECK, ao=0.4, reach=0.05)


def neck_bell():
    loop = neck_loop("loop", 0.022, 7, mat="skin")
    paint(loop, lambda p, n, m: mix(srgb("#a81f3a"), srgb("#f0525f"), smoothstep(-0.7, 0.8, n.z - 0.5 * n.y)))
    studs = [dot("stud", 0.0075, neck_ring(math.radians(-150 + 300 * i / 9), 0.181, 0.173), "#ffd257", segments=7, rings=5) for i in range(10)]
    c = neck_ring(0, 0.16, 0.19) + Vector((0, 0, -0.058))
    bell = placed(hollow("bell", [(0.0, -0.043), (0.018, -0.04), (0.036, -0.025), (0.0425, -0.003), (0.046, 0.0), (0.0425, 0.004), (0.037, 0.022), (0.02, 0.038), (0.0, 0.043)], 20, "gold"), c)
    paint(bell, lambda p, n, m: mix(srgb("#b97c18"), srgb("#ffe08a"), smoothstep(-0.04, 0.04, p.z - c.z)))
    slot = cube("slot", (0.045, 0.012, 0.0065), c + Vector((0, -0.031, -0.023)), (math.radians(-40), 0, 0), 0.002, 1, "mouth")
    paint(slot, srgb("#3a1c08"))
    wear([loop, *studs, bell, slot, dot("hole", 0.0075, c + Vector((0, -0.029, -0.027)), "#3a1c08", mat="mouth", segments=8, rings=5)], "post_neck_bell", NECK, ao=0.4, reach=0.05)


# ---------------------------------------------------------------------------------- umbrella


def umbrella_stick(top):
    hook = [(0, 0, 0.0), (0, 0, -0.1), (0, -0.012, -0.145), (0, -0.045, -0.165), (0, -0.078, -0.145), (0, -0.082, -0.115)]
    grip = tube("grip", [curve(hook, i / 18) for i in range(19)], [0.0145] * 17 + [0.016, 0.012], 8, "wood")
    paint(grip, shaded("#7a4a22", "#c98a4a", -0.17, 0.0))
    shaft = tube("shaft", [(0, 0, -0.01), (0, 0, top)], 0.0085, 7, "metal")
    paint(shaft, srgb("#c9ccd6"))
    collar = hollow("collar", [(0.0, -0.012), (0.0175, -0.01), (0.0175, 0.012), (0.0, 0.014)], 10, "gold")
    paint(collar, srgb("#e3aa38"))
    return [grip, shaft, collar]


def spike(z):
    out = tube("spike", [(0, 0, z), (0, 0, z + 0.05), (0, 0, z + 0.085)], [0.013, 0.009, 0.003], 7, "gold")
    paint(out, srgb("#e3aa38"))
    return out


def umbrella():
    """The origin is where the paws hold it. `post_umbrella` is closed; of the open one the roof is a part of its own."""
    ribs, n = 8, 32
    verts = []
    for j in range(13):
        t = j / 12
        r = 0.012 + 0.046 * math.sin(math.pi * min(1, 0.18 + 0.8 * (1 - t)) ** 1.25)
        for i in range(n):
            a = i / n * 2 * math.pi
            k = r * (0.72 + 0.28 * math.cos(a * ribs))
            verts.append((math.sin(a + 1.3 * t) * k, math.cos(a + 1.3 * t) * k, 0.06 + 0.5 * t))
    bud = from_data("bud", verts, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(12) for i in range(n)], "cloth")
    paint(bud, lambda p, m_, m: mix(srgb("#a8141f"), srgb("#f0373c"), smoothstep(0.02, 0.055, math.hypot(p.x, p.y))))
    band = hollow("band", [(0.045, 0.2), (0.053, 0.203), (0.053, 0.222), (0.045, 0.225)], 16, "cloth")
    paint(band, srgb("#8f1019"))
    wear([*umbrella_stick(0.56), bud, band, spike(0.55)], "post_umbrella", ao=0.5, reach=0.05)

    top, wide, rings = 0.69, 0.64, 7

    def roof(a, t, under=0.0):
        """It hangs a little between its ribs."""
        slack = 0.5 - 0.5 * math.cos(a * ribs)
        r = wide * math.sin(t * 1.32) / math.sin(1.32) * (1 - 0.06 * slack * t)
        z = top - 0.27 * (1 - math.cos(t * 1.32)) / (1 - math.cos(1.32)) - 0.028 * slack * math.sin(t * math.pi) + 0.03 * slack * t**4
        return Vector((math.sin(a) * r, math.cos(a) * r, z - under))

    canopy = from_data("canopy", [roof(i / n * 2 * math.pi, max(0.02, j / rings)) for j in range(rings + 1) for i in range(n)], [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(rings) for i in range(n)], "petal")
    paint(canopy, lambda p, m_, m: mix(srgb("#c21a26"), srgb("#ff4a44"), smoothstep(wide, 0.05, math.hypot(p.x, p.y)) * 0.6 + 0.25 * (0.5 + 0.5 * math.cos(math.atan2(p.x, p.y) * ribs))))
    parts = [canopy, spike(top - 0.01)]
    for k in range(ribs):
        a = k / ribs * 2 * math.pi
        for name, line, r, colour in (("rib", [roof(a, t, 0.006) for t in (0.03, 0.3, 0.6, 0.85, 1.0)], 0.0042, "#dcdfe8"), ("brace", [Vector((0, 0, top - 0.3)), roof(a, 0.55, 0.008)], 0.0032, "#b9bcc8")):
            wire = tube(name, line, r, 4, "metal")
            paint(wire, srgb(colour))
            parts.append(wire)
        parts.append(dot("knob", 0.011, roof(a, 1.0, 0.004), "#ffd257", segments=7, rings=5))
    wear(parts, "post_umbrella_roof", ao=0)
    wear(umbrella_stick(top), "post_umbrella_stick", ao=0)


# ------------------------------------------------------------------------------------ straps


def on_skin(body, points, out, steps=52, relax=3):
    """A closed line through `points`, laid onto the body, and the normals of the skin below it."""
    n = len(points)
    line = []
    for i in range(steps):
        k, t = divmod(i / steps * n, 1)
        p0, p1, p2, p3 = (Vector(points[(int(k) + d) % n]) for d in (-1, 0, 1, 2))
        line.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    for _ in range(relax):
        hits = [body.closest_point_on_mesh(p)[1:3] for p in line]
        line = [at + normal * out for at, normal in hits]
        line = [(line[i - 1] + line[i] * 2 + line[(i + 1) % steps]) / 4 for i in range(steps)]
    normals = [body.closest_point_on_mesh(p)[2].copy() for p in line]
    return line, [(normals[i - 1] + normals[i] + normals[(i + 1) % steps]).normalized() for i in range(steps)]


def belt(line, normals, wide, thick, first=0):
    """A band along a closed line on the body, six places for each step. Colours: R a grey that the game tints, G the number of
    the step (from `first` on) / 128, B the number of the place / 8. The game lays the band anew for every picture."""
    n = len(line)
    shape = [(-1, -0.4, 0.45), (-0.92, 0.6, 0.7), (-0.7, 1, 1), (0.7, 1, 1), (0.92, 0.6, 0.7), (1, -0.4, 0.45)]
    m = len(shape)
    verts, tones = [], []
    for i in range(n):
        ahead = (line[(i + 1) % n] - line[i - 1]).normalized()
        across = ahead.cross(normals[i]).normalized()
        for k, (x, y, grey) in enumerate(shape):
            verts.append(line[i] + across * x * wide / 2 + normals[i] * y * thick)
            tones.append((grey, (first + i) / 128, k / 8))
    faces = [(i * m + k, i * m + k + 1, (i + 1) % n * m + k + 1, (i + 1) % n * m + k) for i in range(n) for k in range(m - 1)]
    return shade_smooth(toned(from_data("belt", verts, faces, "skin"), tones))


def make_straps(body):
    """`strap`: from her right shoulder to her left hip and up again over her back; it begins at the hip and runs over the
    front. `harness`: the two loops of a rucksack."""
    cross = [(0.2, 0.0, 0.375), (0.13, -0.17, 0.44), (0.0, -0.17, 0.55), (-0.08, -0.12, 0.65), (-0.105, -0.01, 0.71), (-0.085, 0.11, 0.65), (0.02, 0.17, 0.53), (0.13, 0.15, 0.43)]
    strap = belt(*on_skin(body, cross, 0.013), 0.036, 0.007)
    loops = []
    for s in (1, -1):
        ring = [(s * x, y, z) for x, y, z in ((0.095, 0.0, 0.7), (0.1, -0.13, 0.63), (0.13, -0.14, 0.52), (0.165, -0.02, 0.45), (0.12, 0.13, 0.47), (0.085, 0.14, 0.6))]
        loops.append(belt(*on_skin(body, ring, 0.012, 32), 0.034, 0.007, 64 * len(loops)))
    return strap, join(loops, "harness")


def wardrobe():
    """Everything there is to wear, as objects."""
    for make in (hat_post, hat_beret, hat_straw, hat_acorn, hat_leaves, hat_red, hat_winter, hat_ranger, hat_pilot, hat_crown):
        make()
    bag_post("post_bag_post", ("#57301f", "#86503a"), ("#2a2c44", "#494e6e"), "#7b4a34")
    bag_post("post_bag_satchel", ("#54301a", "#86502e"), ("#6a3a20", "#a5663c"), "#4a2814")
    bag_post("post_bag_gold", ("#e0b04a", "#ffe9a8"), ("#fff0c8", "#fffaf0"), "#e3aa38", True)
    bag_basket()
    bag_rucksack()
    bag_cross()
    neck_scarf("scarf", ("#4f7a2c", "#93bd52"))
    neck_scarf("stripes", ("#d63a34", "#ff6d58"), ("#f0dcae", "#fff8e2"))
    neck_kerchief()
    neck_bow()
    neck_bell()
    umbrella()
    return MADE


# ------------------------------------------------------------------------------------- output


def check_normals(objs):
    """A normal without a length becomes "not a number" in the shader, and one such pixel makes a whole picture black."""
    for o in objs:
        if o.type == "MESH" and any(n.vector.length < 0.5 for n in o.data.corner_normals):
            raise ValueError(f"{o.name} has normals without a length")


if __name__ == "__main__":
    wanted = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    shared_parts()
    for name in ANIMALS:
        if not wanted or name in wanted:
            build(name)
    if not wanted or "clothes" in wanted:
        PARTS += wardrobe()
    tidy_uv(PARTS)
    check_normals(PARTS)
    counts = {}
    for o in PARTS:
        if o.type == "MESH":
            counts[o.name.split("_")[0]] = counts.get(o.name.split("_")[0], 0) + triangles(o)
    print("TRIANGLES", counts)
    export(os.path.join(CAPTURES, "squirrel.glb") if wanted else "squirrel.glb", PARTS)

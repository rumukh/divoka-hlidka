"""The hunters of world 2: Nimrod with his butterfly net, his helper Pytlík, their dachshund Buřt, and the Veverkolap.

Exports public/models/hunters.glb. Every figure is one skin on a skeleton (`figure` in lib.py): sleeves, knees and backs bend
softly, and everything that moves is a bone with its own pivot and a name (src/view/round/nimrod.ts and so on turn them). All
bones stand upright at rest, arms and legs hang straight down.

Materials besides those of the art bible, woven in src/view/round/foes-looks.ts: felt, tweed, plaid, check, shirt, knit, sack, wax,
leather, rubber, hair, net, nose, paint. Tweed, plaid, check, shirt, knit, sack, hair, wood and net need UVs in units.

Front is -Y, up is +Z, the left hand is at +X. To build only some of them: `-- burt nimrod`.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

SIDES = ((1, "l"), (-1, "r"))
WITH_UV = ("tweed", "plaid", "check", "shirt", "knit", "sack", "hair", "wood", "net", "feather")

# ------------------------------------------------------------------------------------ helpers


def near(p, at, inner, outer):
    """1 near a place, 0 far from it."""
    return smoothstep(outer, inner, (Vector(p) - Vector(at)).length)


def mirrored(p):
    return Vector((abs(p.x), p.y, p.z))


def made(obj, colour, bone=None):
    """Paints a part and ties it to its bone."""
    paint(obj, colour)
    return tie(obj, bone) if bone else obj


def shaded(low, high, k=0.5):
    """Lighter where it looks up."""
    return lambda p, n, m: mix(low, high, k + (1 - k) * n.z)


def eyeball(at, radii, bone="head", segments=16, rings=10):
    """The game draws iris and pupil; here it is only a white ball, and of that only what can be seen."""
    o = sphere("eye", 1.0, at, (radii[0], radii[2], radii[1]), segments, rings, "eye", (math.radians(90), 0, 0))
    cut_away(o, lambda p: p.y > at[1] + radii[1] * 0.3)
    return made(o, (1, 1, 1), bone)


def cut_away(obj, gone):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if gone(v.co)], context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def lid(at, radii, bone, colour, upper=True, mat="skin", grow=1.07, segments=14, rings=10):
    """Half a shell over an eyeball, its edge turned in. The game turns it around the X axis through the middle of the eye."""
    side = 1 if upper else -1
    verts, faces = [], []
    n = rings // 2
    for j in range(n + 2):
        # The last line is the inner side of the edge.
        b = math.radians(-4 + 94 * j / n) if j <= n else math.radians(-4)
        k = grow if j <= n else grow * 0.93
        line = []
        for i in range(segments // 2 + 3):
            a = math.pi * (i - 1) / (segments // 2)
            line.append(Vector((-math.cos(a) * math.cos(b) * k, -math.sin(a) * math.cos(b) * k, side * math.sin(b) * k)))
        verts += line
    wide = segments // 2 + 3
    order = [n + 1, *range(n + 1)]
    for one, two in zip(order, order[1:]):
        for i in range(wide - 1):
            quad = (one * wide + i, one * wide + i + 1, two * wide + i + 1, two * wide + i)
            faces.append(quad if upper else quad[::-1])
    o = from_data("lid", [Vector(at) + Vector((v.x * radii[0], v.y * radii[1], v.z * radii[2])) for v in verts], faces, mat)
    apply(o, "WELD", merge_threshold=1e-5)
    return made(shade_smooth(o, 60), colour, bone)


def outward(obj, look=None):
    """Turns the outer side of a cloth away from its middle, or towards `look`."""
    mesh = obj.data
    mid = sum((v.co for v in mesh.vertices), Vector()) / len(mesh.vertices)
    if sum(p.area * p.normal.dot(Vector(look) if look else p.center - mid) for p in mesh.polygons) < 0:
        mesh.flip_normals()
    return obj


def sheet(name, place, nu, nv, mat, closed=False, uv=None, hem=0.0, hems="", look=None):
    """A cloth: `place(u, v)` with u and v from 0 to 1. `uv(u, v)` in units; left out, it is measured along the middle lines.

    `hem`: how thick the cloth looks at the edges named in `hems`: t (v = 0), b (v = 1), l (u = 0), r (u = 1). They are
    turned in; the inner side of the cloth stays open.
    """
    row = nu if closed else nu + 1
    at = np.array([[tuple(place(i / nu, j / nv)) for i in range(row)] for j in range(nv + 1)])
    if uv is None:
        middle = np.concatenate([at[nv // 2], at[nv // 2][:1]]) if closed else at[nv // 2]
        wide = np.linalg.norm(np.diff(middle, axis=0), axis=1).sum()
        tall = np.linalg.norm(np.diff(at[:, 0], axis=0), axis=1).sum()
        uv = lambda u, v: (u * wide, v * tall)  # noqa: E731
    cloth = np.array([[uv(i / nu, j / nv) for i in range(nu + 1)] for j in range(nv + 1)])
    if closed:
        at = np.concatenate([at, at[:, :1]], axis=1)
    if hem:
        across, down = np.gradient(at, axis=1), np.gradient(at, axis=0)
        if closed:
            across[:, 0] = across[:, -1] = (at[:, 1] - at[:, -2]) / 2
        normal = np.cross(across, down)
        normal /= np.maximum(np.linalg.norm(normal, axis=2, keepdims=True), 1e-9)
        mid = at.reshape(-1, 3).mean(0)
        if (normal * (np.array(look) if look else at - mid)).sum() < 0:
            normal = -normal

        def fold(edge, beside, n, a, b):
            """Two more lines of places behind an edge."""
            return [edge - n * hem, beside - n * hem], [a + (a - b) * 0.2, a + (a - b) * 0.4]

        if "t" in hems:
            rows, tex = fold(at[0], at[0] * 0.4 + at[1] * 0.6, normal[0], cloth[0], cloth[1])
            at, cloth, normal = np.concatenate([rows[::-1], at]), np.concatenate([tex[::-1], cloth]), np.concatenate([[normal[0]] * 2, normal])
        if "b" in hems:
            rows, tex = fold(at[-1], at[-1] * 0.4 + at[-2] * 0.6, normal[-1], cloth[-1], cloth[-2])
            at, cloth, normal = np.concatenate([at, rows]), np.concatenate([cloth, tex]), np.concatenate([normal, [normal[-1]] * 2])
        if "l" in hems:
            rows, tex = fold(at[:, 0], at[:, 0] * 0.4 + at[:, 1] * 0.6, normal[:, 0], cloth[:, 0], cloth[:, 1])
            at, cloth, normal = np.concatenate([np.stack(rows[::-1], 1), at], 1), np.concatenate([np.stack(tex[::-1], 1), cloth], 1), np.concatenate([normal[:, :1], normal[:, :1], normal], 1)
        if "r" in hems:
            rows, tex = fold(at[:, -1], at[:, -1] * 0.4 + at[:, -2] * 0.6, normal[:, -1], cloth[:, -1], cloth[:, -2])
            at, cloth = np.concatenate([at, np.stack(rows, 1)], 1), np.concatenate([cloth, np.stack(tex, 1)], 1)
    high, wide_ = at.shape[:2]
    index = lambda i, j: j * wide_ + (i % (wide_ - 1) if closed else i)  # noqa: E731
    faces = [(index(i, j), index(i + 1, j), index(i + 1, j + 1), index(i, j + 1)) for j in range(high - 1) for i in range(wide_ - 1)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in at.reshape(-1, 3)], [], faces)
    o = link(bpy.data.objects.new(name, mesh))
    mesh.materials.append(material(mat))
    layer = mesh.uv_layers.new(name="UVMap")
    corner = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for k, poly in enumerate(mesh.polygons):
        j, i = divmod(k, wide_ - 1)
        for li, (a, b) in zip(poly.loop_indices, corner):
            layer.data[li].uv = cloth[j + b, i + a]
    if closed:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(mesh)
        bm.free()
    mesh.update()
    outward(o, look)
    return shade_smooth(o, 75)


def hose(name, points, radius, mat, nu=14, nv=12, hem=0.0, hems="", scale=1.0):
    """A sleeve along `points`: `radius(v, a)` with v from 0 to 1 and the angle a (0 = in front, 90 degrees = on his left)."""
    line = [curve(points, j / nv) for j in range(nv + 1)]
    ways = [(line[min(j + 1, nv)] - line[max(j - 1, 0)]).normalized() for j in range(nv + 1)]
    long = [0.0]
    for a, b in zip(line, line[1:]):
        long.append(long[-1] + (b - a).length)
    mean = sum(radius(j / nv, 0) for j in range(nv + 1)) / (nv + 1) * 2 * math.pi

    def place(u, v):
        j = int(round(v * nv))
        left = Vector((1, 0, 0)) - ways[j] * ways[j].x
        left.normalize()
        front = left.cross(ways[j]).normalized()
        if front.y > 0:
            front = -front
        a = u * 2 * math.pi
        return line[j] + (front * math.cos(a) + left * math.sin(a)) * radius(v, a)

    return sheet(name, place, nu, nv, mat, True, lambda u, v: (u * mean * scale, long[int(round(v * nv))] * scale), hem, hems)


def mirror(obj):
    """The same part for the other side."""
    copy = duplicate(obj)
    for v in copy.data.vertices:
        v.co.x = -v.co.x
    copy.data.flip_normals()
    for group in copy.vertex_groups:
        if group.name.endswith(("_l", "_r")):
            group.name = group.name[:-1] + "#" + ("r" if group.name.endswith("l") else "l")
    for group in copy.vertex_groups:
        group.name = group.name.replace("#", "")
    return copy


def both(*parts):
    """Parts of his left side and the same ones for the right."""
    return [*parts, *(mirror(p) for p in parts)]


def uv_by(obj, f):
    """Texture coordinates from places: f(place) -> (across, along)."""
    mesh = obj.data
    layer = mesh.uv_layers[0] if mesh.uv_layers else mesh.uv_layers.new(name="UVMap")
    here = [f(v.co) for v in mesh.vertices]
    for loop in mesh.loops:
        layer.data[loop.index].uv = here[loop.vertex_index]
    return obj


def steps_of(*stations):
    """Weights along a line of joints: stations of (height, bone), from the top down."""

    def weight(p):
        for (z0, a), (z1, b) in zip(stations, stations[1:]):
            if p.z >= z1:
                k = smoothstep(z1, z0, p.z)
                return {a: k, b: 1 - k} if a != b else {a: 1.0}
        return {stations[-1][1]: 1.0}

    return weight


def button(at, look, size, mat="wood", colour="#4a2c1c"):
    o = lathe("button", [(0.0, 0.35), (0.6, 0.6), (1.0, 0.4), (0.95, 0.0)], 7, mat)
    o.matrix_basis = Matrix.LocRotScale(Vector(at), Vector((0, 0, 1)).rotation_difference(Vector(look)), Vector((size, size, size * 0.55)))
    bake_transform(o)
    tone = srgb(colour)
    return made(o, lambda p, n, m: mix(tuple(c * 0.55 for c in tone), tone, 0.6 + 0.5 * n.z))


def ribbon(name, points, ups, width, thick, mat, rings=24, around=10, fold=0.0):
    """A soft band along `points`; `ups` = where its flat side looks. UVs: across, along."""
    n = rings
    line = [curve(points, i / n) for i in range(n + 1)]
    up = [curve(ups, i / n).normalized() for i in range(n + 1)]
    wide = [curve([(w, 0, 0) for w in width], i / n).x for i in range(n + 1)] if isinstance(width, (list, tuple)) else [width] * (n + 1)
    long = [0.0]
    for a, b in zip(line, line[1:]):
        long.append(long[-1] + (b - a).length)

    def place(u, v):
        i = min(int(round(v * n)), n)
        along = (line[min(i + 1, n)] - line[max(i - 1, 0)]).normalized()
        across = along.cross(up[i]).normalized()
        out = across.cross(along).normalized()
        a = u * 2 * math.pi
        flat = abs(math.cos(a)) ** 0.6 * math.copysign(1, math.cos(a))
        return line[i] + across * flat * wide[i] / 2 + out * (math.sin(a) * thick / 2 + fold * math.sin(flat * 7) * abs(math.sin(a)))

    return sheet(name, place, around, n, mat, True, uv=lambda u, v: (abs(u * 2 - 1) * max(wide), long[min(int(round(v * n)), n)]))


def drop(points, radii, mat, segments=8, levels=0, name="drop", uv=False, steps=3):
    """A smooth rod through a few points, thick and thin. UVs: around, along."""
    n = (len(points) - 1) * steps
    line = [curve(points, i / n) for i in range(n + 1)]
    thick = [max(0.002, curve([(r, 0, 0) for r in radii], i / n).x) for i in range(n + 1)]
    o = tube(name, line, thick, segments, mat)
    if uv:
        long = [0.0]
        for a, b in zip(line, line[1:]):
            long.append(long[-1] + (b - a).length)
        layer = o.data.uv_layers.new(name="UVMap")
        most = max(thick) * 2 * math.pi
        for k, poly in enumerate(o.data.polygons):
            if k >= n * segments:
                continue
            i, s = divmod(k, segments)
            for li, (a, b) in zip(poly.loop_indices, ((0, 0), (0, 1), (1, 1), (1, 0))):
                layer.data[li].uv = ((s + b) / segments * most, long[i + a])
    if levels:
        apply(o, "SUBSURF", levels=levels)
    return shade_smooth(o, 70)


# --------------------------------------------------------------------------------------- Buřt

CHESTNUT, TAN, SOOT, EARTH = srgb("#84492b"), srgb("#b98858"), srgb("#211a19"), srgb("#4b2719")


def cone(at, turn, size=1.0):
    """A cone of a pine: scales in spirals around a core."""
    parts = [made(sphere("core", 0.1, (0, 0, 0), (0.9, 0.9, 1.75), 8, 6, "wood"), srgb("#3a2014"))]
    rows, around_ = 7, 8
    for j in range(rows):
        t = (j + 0.5) / rows
        z = -0.17 + 0.35 * t
        r = 0.118 * math.sin(math.pi * min(1, 0.24 + 0.7 * t)) ** 0.7
        for i in range(around_):
            a = (i + 0.5 * (j % 2)) / around_ * 2 * math.pi + 0.12 * j
            out, side = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
            w = 0.03 + r * 0.36
            root = out * r * 0.5 + Vector((0, 0, z - 0.035))
            tip = out * (r + 0.028) + Vector((0, 0, z + 0.02))
            # A thick shield at the end of every scale.
            verts = [root - side * w * 0.6, root + side * w * 0.6, tip + side * w, tip - side * w, tip + Vector((0, 0, 0.03)) + out * 0.004, tip + out * 0.016 + Vector((0, 0, 0.008))]
            scale = from_data("scale", verts, [(0, 1, 2, 3), (3, 2, 5), (2, 4, 5), (4, 3, 5), (0, 3, 4), (1, 4, 2), (0, 4, 1)], "wood", smooth=False)
            bm = bmesh.new()
            bm.from_mesh(scale.data)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(scale.data)
            bm.free()
            tone = 0.3 + 0.4 * ((i * 7 + j * 3) % 5) / 4
            parts.append(made(scale, lambda p, n, m, tone=tone, tip=tip: mix(srgb("#4a2a18"), srgb("#b88252"), tone + 0.45 * near(p, tip, 0.0, 0.05))))
    o = join(parts, "cone")
    o.matrix_basis = Matrix.LocRotScale(Vector(at), Euler([math.radians(a) for a in turn]), Vector((size,) * 3))
    return bake_transform(o)


def burt():
    """Long, low, and more ears than dog."""
    H = Vector((0, -0.97, 0.93))
    JAW = H + Vector((0, -0.08, -0.115))
    bones = {
        "root": ((0, 0, 0), None),
        "body": ((0, 0.08, 0.46), "root"),
        "loin": ((0, 0.3, 0.47), "body"),
        "hips": ((0, 0.62, 0.47), "loin"),
        "ribs": ((0, -0.14, 0.46), "body"),
        "chest": ((0, -0.42, 0.46), "ribs"),
        "neck": ((0, -0.72, 0.56), "chest"),
        "head": ((0, -0.89, 0.83), "neck"),
        "jaw": (JAW, "head"),
        "tongue": (H + Vector((0, -0.24, -0.095)), "jaw"),
        "cone": (H + Vector((0, -0.43, -0.13)), "head"),
        "scarf_a": ((0.1, -0.93, 0.56), "chest"),
        "scarf_b": ((0.1, -0.985, 0.42), "scarf_a"),
        "scarf_c": ((0.2, -0.62, 0.62), "chest"),
    }
    for k, (y, z) in enumerate(((0.8, 0.565), (0.95, 0.6), (1.09, 0.685), (1.165, 0.81))):
        bones[f"tail{k + 1}"] = ((0, y, z), f"tail{k}" if k else "hips")
    eyes = []
    for s, n in SIDES:
        bones |= {
            f"arm_{n}": ((s * 0.15, -0.6, 0.42), "chest"),
            f"fore_{n}": ((s * 0.18, -0.55, 0.25), f"arm_{n}"),
            f"paw_{n}": ((s * 0.18, -0.6, 0.1), f"fore_{n}"),
            f"thigh_{n}": ((s * 0.13, 0.7, 0.46), "hips"),
            f"shin_{n}": ((s * 0.175, 0.56, 0.27), f"thigh_{n}"),
            f"foot_{n}": ((s * 0.17, 0.78, 0.17), f"shin_{n}"),
            f"toes_{n}": ((s * 0.17, 0.74, 0.07), f"foot_{n}"),
            f"ear1_{n}": (H + Vector((s * 0.18, 0.02, 0.12)), "head"),
            f"ear2_{n}": (H + Vector((s * 0.255, 0.04, -0.13)), f"ear1_{n}"),
            f"brow_{n}": (H + Vector((s * 0.105, -0.13, 0.2)), "head"),
            f"lip_{n}": (H + Vector((s * 0.12, -0.27, -0.1)), "head"),
        }
        eyes.append(H + Vector((s * 0.108, -0.142, 0.085)))
        for part in ("lid", "low"):
            bones[f"{part}_{n}"] = (tuple(eyes[-1]), "head")
    R = (0.099, 0.104, 0.104)

    trunk = Clay(0.09)
    trunk.rod((0, 0.76, 0.48), (0, 0.5, 0.48), 0.195, 0.17, "hips").rod((0, 0.5, 0.48), (0, 0.22, 0.475), 0.17, 0.155, "loin").rod((0, 0.22, 0.475), (0, -0.06, 0.455), 0.155, 0.18, "body")
    trunk.rod((0, -0.06, 0.455), (0, -0.32, 0.44), 0.18, 0.212, "ribs").rod((0, -0.32, 0.44), (0, -0.62, 0.45), 0.212, 0.222, "chest").ball((0, -0.76, 0.41), 0.15, "chest")
    trunk.rod((0, -0.7, 0.52), (0, -0.86, 0.8), 0.175, 0.135, "neck").rod((0, -0.86, 0.8), (0, -0.93, 0.9), 0.135, 0.14, "head")
    for s, n in SIDES:
        arm, elbow, wrist = (Vector(bones[f"{b}_{n}"][0]) for b in ("arm", "fore", "paw"))
        trunk.rod(arm, elbow, 0.13, 0.082, f"arm_{n}", 0.07).rod(elbow, wrist, 0.08, 0.06, f"fore_{n}", 0.04)
        hip, knee, hock, ball_ = (Vector(bones[f"{b}_{n}"][0]) for b in ("thigh", "shin", "foot", "toes"))
        trunk.oval(hip.lerp(knee, 0.35), (0.12, 0.17, 0.19), f"thigh_{n}", (-30, 0, 0), 0.08).rod(knee, hock, 0.092, 0.052, f"shin_{n}", 0.05).rod(hock, ball_, 0.052, 0.056, f"foot_{n}", 0.035)
        for base, b, y in ((wrist, f"paw_{n}", -0.05), (ball_, f"toes_{n}", -0.035)):
            trunk.oval(base + Vector((0, y, -0.055 if b[0] == "p" else -0.025)), (0.078, 0.085, 0.046), b, melt=0.03)
            for k in range(4):
                a = (k - 1.5) * 0.36
                trunk.oval(base + Vector((math.sin(a) * 0.088, y - 0.055 - 0.03 * math.cos(a * 1.4), -0.062 if b[0] == "p" else -0.032)), (0.027, 0.042, 0.032), b, (0, 0, math.degrees(a) * 0.6), 0.014)
    trunk.chain([(0, 0.76, 0.555), (0, 0.93, 0.59), (0, 1.09, 0.68), (0, 1.17, 0.82), (0, 1.16, 1.0)], [0.075, 0.043, 0.035, 0.028, 0.013], ["tail1", "tail2", "tail3", "tail4"], 0.05)
    skin = trunk.mesh("trunk", 0.0165, 2400, "fur")
    for v in skin.data.vertices:
        v.co.z = max(v.co.z, 0.004)

    def coat(p, n, m):
        q = mirrored(p)
        saddle = smoothstep(-0.05, 0.5, n.z + 0.35 * (p.z - 0.5) + 0.12 * fbm(p, 2, 4.0, 3)) * smoothstep(0.93, 0.7, p.y) * smoothstep(-0.86, -0.62, p.y)
        nape = smoothstep(-0.1, 0.5, n.y + 0.3 * n.z) * smoothstep(-0.6, -0.75, p.y)
        belly = smoothstep(-0.35, -0.9, n.z) * smoothstep(0.2, 0.32, p.z)
        front = near(p, (0, -0.95, 0.42), 0.1, 0.3)
        c = mix(CHESTNUT, TAN, max(0.65 * belly, 0.6 * front, 0.45 * smoothstep(0.22, 0.05, p.z)))
        c = mix(c, EARTH, 0.6 * smoothstep(0.9, 1.2, p.y))
        return mix(c, SOOT, max(0.93 * saddle, 0.75 * nape) * smoothstep(0.24, 0.16, q.x - 0.25 * (p.z - 0.45)))

    def hair(p, n):
        long = 0.55 + 0.25 * smoothstep(0.2, -0.7, n.z) + 0.3 * near(p, (0, -0.92, 0.45), 0.1, 0.3)
        return long * (0.35 + 0.65 * smoothstep(0.08, 0.24, p.z)) * (1 - 0.5 * smoothstep(0.78, 0.95, p.y))

    paint(skin, coat)
    set_hair(skin, hair)
    tie(skin, trunk.weights([v.co for v in skin.data.vertices], 0.05))

    clay = Clay(0.06)
    clay.oval(H + Vector((0, 0.02, 0.03)), (0.205, 0.235, 0.205), "head").rod(H + Vector((0, -0.12, -0.025)), H + Vector((0, -0.5, -0.04)), 0.125, 0.07, "head", 0.1)
    clay.rod(H + Vector((0, -0.02, 0.03)), H + Vector((0, 0.04, -0.12)), 0.17, 0.13, "head")
    for i, (s, n) in enumerate(SIDES):
        # The eyes lie in a soft ring; the lids disappear in it.
        clay.ball(eyes[i] + Vector((s * 0.002, 0.036, 0.006)), 0.121, "head", 0.045).oval(H + Vector((s * 0.115, -0.1, -0.075)), (0.1, 0.13, 0.085), "head")
        # The upper lips hang over the jaw a little.
        clay.rod(H + Vector((s * 0.082, -0.19, -0.062)), H + Vector((s * 0.05, -0.36, -0.09)), 0.052, 0.046, "head", 0.035).rod(H + Vector((s * 0.05, -0.36, -0.09)), H + Vector((s * 0.03, -0.5, -0.082)), 0.046, 0.042, "head", 0.03)
        clay.ball(eyes[i], 0.1, cut=True, melt=0.012)
    clay.rod(H + Vector((0, -0.14, -0.15)), H + Vector((0, -0.48, -0.138)), 0.062, 0.03, cut=True, melt=0.015)
    skull = clay.mesh("skull", 0.0135, 1300, "fur")
    corner = [H + Vector((s * 0.135, -0.235, -0.105)) for s, _ in SIDES]

    def mouth_of(p, n):
        """1 inside of the mouth."""
        q = mirrored(p - H)
        return smoothstep(-0.09, -0.105, q.z) * smoothstep(0.075, 0.055, q.x) * smoothstep(-0.35, -0.65, n.z) * smoothstep(-0.14, -0.19, q.y)

    def face(p, n, m):
        q = mirrored(p - H)
        light = max(near(q, (0.0, -0.47, -0.09), 0.07, 0.24), 0.75 * near(q, (0.13, -0.16, -0.14), 0.03, 0.16), 0.95 * near(q, (0.112, -0.15, 0.222), 0.012, 0.05))
        c = mix(CHESTNUT, TAN, light)
        stripe = smoothstep(0.07, 0.015, q.x - 0.12 * q.z) * smoothstep(0.02, 0.12, q.z) * smoothstep(-0.34, -0.08, q.y)
        crown = smoothstep(0.3, 0.95, n.z) * smoothstep(-0.13, 0.03, q.y)
        c = mix(c, EARTH, max(0.7 * stripe, 0.75 * crown, 0.6 * smoothstep(0.02, 0.2, q.y)))
        c = mix(c, SOOT, 0.85 * smoothstep(0.114, 0.104, min((p - e).length for e in eyes)))
        # A line from the nose down, and the dark edge of the lips.
        c = mix(c, SOOT, 0.8 * smoothstep(0.014, 0.005, q.x) * smoothstep(-0.5, -0.53, q.y) * smoothstep(-0.03, -0.06, q.z))
        c = mix(c, SOOT, 0.55 * smoothstep(-0.118, -0.128, q.z) * smoothstep(-0.3, -0.36, q.y) * smoothstep(-0.3, -0.7, n.z))
        c = mix(c, SOOT, 0.6 * near(q, (0.133, -0.175, -0.05), 0.004, 0.018))
        return mix(c, srgb("#6e2430"), mouth_of(p, n))

    def beard(p, n):
        q = mirrored(p - H)
        rim = min((p - e).length for e in eyes)
        long = 0.5 - 0.3 * near(q, (0, -0.45, -0.05), 0.1, 0.32) + 0.3 * smoothstep(0.0, 0.2, q.y)
        return long * smoothstep(0.104, 0.14, rim) * (1 - mouth_of(p, n))

    paint(skull, face)
    set_hair(skull, beard)

    def mimic(p):
        """The skin of the face follows the brows and the corners of the mouth."""
        q = mirrored(p - H)
        n = "l" if p.x > 0 else "r"
        brow = 0.85 * near(q, (0.108, -0.14, 0.21), 0.03, 0.115)
        lip = 0.75 * near(q, (0.125, -0.25, -0.105), 0.02, 0.13)
        return {f"brow_{n}": brow, f"lip_{n}": lip, "head": max(0.0, 1 - brow - lip)}

    tie(skull, mimic)

    chin = Clay(0.04)
    chin.rod(H + Vector((0, -0.05, -0.12)), H + Vector((0, -0.22, -0.125)), 0.072, 0.058).rod(H + Vector((0, -0.22, -0.125)), H + Vector((0, -0.465, -0.112)), 0.055, 0.029)
    chin.rod(H + Vector((0, -0.2, -0.07)), H + Vector((0, -0.45, -0.082)), 0.034, 0.018, cut=True, melt=0.01)
    jaw = chin.mesh("jaw", 0.0125, 320, "fur")
    paint(jaw, lambda p, n, m: mix(mix(CHESTNUT, TAN, 0.75), srgb("#6e2430"), smoothstep(0.35, 0.7, n.z) * smoothstep(0.06, 0.04, abs(p.x))))
    set_hair(jaw, lambda p, n: 0.12 * smoothstep(0.0, -0.5, n.z))
    tie(jaw, "jaw")
    tongue = Clay(0.02)
    tongue.oval(H + Vector((0, -0.3, -0.095)), (0.036, 0.15, 0.015), "jaw").oval(H + Vector((0, -0.42, -0.093)), (0.038, 0.07, 0.014), "tongue")
    lick = tongue.mesh("lick", 0.011, 180, "nose")
    for v in lick.data.vertices:
        v.co.z -= 0.012 * math.exp(-((v.co.x / 0.012) ** 2)) * (1 if v.normal.z > 0 else 0)
    made(lick, lambda p, n, m: mix(srgb("#c2475a"), srgb("#f58a94"), 0.5 + 0.5 * n.z), None)
    tie(lick, tongue.weights([v.co for v in lick.data.vertices], 0.03))

    snub = Clay(0.02)
    snub.oval(H + Vector((0, -0.572, 0.0)), (0.06, 0.05, 0.043), "head").oval(H + Vector((0, -0.572, -0.036)), (0.03, 0.036, 0.032), "head")
    for s, _ in SIDES:
        snub.ball(H + Vector((s * 0.029, -0.62, -0.01)), 0.0125, cut=True, melt=0.008)
    nose = made(snub.mesh("nose", 0.0085, 240, "nose"), lambda p, n, m: mix(srgb("#120c0e"), srgb("#4a3a3c"), 0.35 + 0.5 * n.z), "head")

    parts, lids = [skin, skull, jaw, lick, nose], []
    for i, (s, n) in enumerate(SIDES):
        ear = Clay(0.07)
        top, low = H + Vector((s * 0.185, 0.03, 0.11)), H + Vector((s * 0.3, 0.05, -0.33))
        turn = s * -30
        ear.oval(top.lerp(low, 0.08), (0.05, 0.095, 0.1), f"ear1_{n}", (0, s * -16, turn)).oval(top.lerp(low, 0.42), (0.034, 0.145, 0.19), f"ear1_{n}", (0, s * -11, turn)).oval(low, (0.032, 0.178, 0.2), f"ear2_{n}", (0, s * -5, turn))
        flap = ear.mesh("ear", 0.0185, 380, "fur")
        paint(flap, lambda p, nn, m, s=s: mix(mix(srgb("#6b3219"), srgb("#30150e"), smoothstep(H.z + 0.12, H.z - 0.5, p.z)), srgb("#a8685a"), 0.55 * smoothstep(0.0, -0.8, s * nn.x - 0.4 * nn.y)))
        set_hair(flap, lambda p, nn, s=s: 0.4 + 0.6 * smoothstep(H.z + 0.05, H.z - 0.45, p.z))
        tie(flap, ear.weights([v.co for v in flap.data.vertices], 0.05))
        e = eyes[i]
        tone = lambda p, nn, m: mix(EARTH, CHESTNUT, 0.55 + 0.45 * nn.z)  # noqa: E731
        upper = lid(e, R, f"lid_{n}", tone, True, "fur")
        lower = lid(e, R, f"low_{n}", tone, False, "fur", 1.045)
        for o in (upper, lower):
            set_hair(o, 0.25)
        parts += [flap, eyeball(e, R)]
        lids += [upper, lower]
        # Claws.
        for base, b, y, z in ((Vector(bones[f"paw_{n}"][0]), f"paw_{n}", -0.05, -0.066), (Vector(bones[f"toes_{n}"][0]), f"toes_{n}", -0.035, -0.036)):
            for k in range(4):
                a = (k - 1.5) * 0.36
                tip = base + Vector((math.sin(a) * 0.1, y - 0.095 - 0.03 * math.cos(a * 1.4), z))
                claw = drop([tip + Vector((0, 0.02, 0.006)), tip + Vector((0, -0.006, 0.004)), tip + Vector((0, -0.022, -0.014))], [0.011, 0.01, 0.002], "claw", 4, steps=1)
                parts.append(made(claw, srgb("#2a1c1a"), b))

    # The scarf: twice around the neck, one end in front and one on his back.
    axis = Vector((0, -0.5, 0.86)).normalized()
    wide = Vector((1, 0, 0))
    deep = axis.cross(wide)
    mustard = lambda p, n, m: mix(srgb("#a8720f"), srgb("#e6aa2c"), 0.55 + 0.4 * n.z)  # noqa: E731
    for k, (at, r, w) in enumerate(((Vector((0, -0.78, 0.635)), 0.215, 0.165), (Vector((0, -0.83, 0.725)), 0.197, 0.155))):
        turn = [i / 12 * 2 * math.pi for i in range(13)]
        ring = [at + wide * math.sin(a) * r * 1.02 + deep * math.cos(a) * r + axis * (0.02 * math.sin(a * 2 + k) - 0.02 * math.cos(a)) for a in turn]
        band = ribbon("band", ring, [wide * math.sin(a) + deep * math.cos(a) + axis * 0.25 * (k - 0.4) for a in turn], w, 0.078, "knit", 20, 8, 0.012)
        parts.append(tie(made(band, mustard), lambda p, k=k: {"neck": 0.62, "chest": 0.38} if k else {"neck": 0.4, "chest": 0.6}))

    def tail_end(points, ups, bones_, count):
        band = ribbon("end", points, ups, [0.11, 0.13, 0.135, 0.14], 0.045, "knit", 9, 6, 0.006)
        made(band, mustard)
        out = [tie(band, bones_)]
        a, b = Vector(points[-1]), Vector(points[-2])
        along = (a - b).normalized()
        across = along.cross(Vector(ups[-1])).normalized()
        for i in range(count):
            root = a + across * 0.125 * (i / (count - 1) - 0.5) - along * 0.012
            lean = across * 0.03 * (i / (count - 1) - 0.5) + Vector((0, 0.008 * (i % 2), 0))
            out.append(tie(made(drop([root, root + along * 0.035 + lean, root + along * 0.07 + lean * 2], [0.012, 0.0125, 0.009], "knit", 4, steps=1), mustard), bones_))
        return out

    front = [(0.07, -0.965, 0.66), (0.1, -1.01, 0.575), (0.11, -1.02, 0.46), (0.115, -1.0, 0.33)]
    parts += tail_end(front, [(0.1, -1, 0.35), (0.1, -1, 0.15), (0.05, -1, 0), (0.05, -1, -0.1)], lambda p: {"scarf_a": smoothstep(0.38, 0.52, p.z), "scarf_b": 1 - smoothstep(0.38, 0.52, p.z)}, 7)
    knot = made(sphere("knot", 0.075, (0.065, -0.945, 0.665), (1.0, 0.75, 1.05), 10, 7, "knit"), mustard, "neck")
    back = [(0.16, -0.72, 0.72), (0.2, -0.62, 0.68), (0.225, -0.5, 0.6), (0.235, -0.41, 0.5)]
    parts += [knot, *tail_end(back, [(0.6, 0.2, 0.8), (0.75, 0.1, 0.65), (0.9, 0, 0.35), (1, 0, 0.1)], lambda p: {"scarf_c": 1.0}, 6)]
    parts.append(tie(cone(H + Vector((0.03, -0.42, -0.12)), (12, 84, 8), 1.2), "cone"))
    return figure("burt", bones, [parts, lids], dict(strength=0.55, distance=0.35, samples=20, ground=False, skip=("glow", "eye")))


# ------------------------------------------------------------------------------------- Nimrod

SKIN, SKIN_D, ROSY = srgb("#d49c7b"), srgb("#9c5f47"), srgb("#cd6151")
LODEN, LODEN_D = srgb("#656c48"), srgb("#333a25")
MUSTARD, MUSTARD_D = srgb("#b87c2a"), srgb("#744614")
LEATHER, LEATHER_D = srgb("#5a3222"), srgb("#29150e")
BRASS, BRASS_D, BRASS_L = srgb("#b98632"), srgb("#5e3c12"), srgb("#e2b862")
LINEN = srgb("#ece2cc")


def profile(*stations):
    """Smooth numbers between stations of (place, value, value, ...); the places grow or fall."""
    if stations[0][0] > stations[-1][0]:
        stations = stations[::-1]
    keys = [row[0] for row in stations]
    table = [row[1:] for row in stations]
    slope = []
    for i in range(len(keys)):
        a, b = max(i - 1, 0), min(i + 1, len(keys) - 1)
        slope.append([(q - p) / (keys[b] - keys[a]) for p, q in zip(table[a], table[b])])

    def at(x):
        if x <= keys[0]:
            return table[0]
        if x >= keys[-1]:
            return table[-1]
        i = next(k for k in range(len(keys) - 1) if x <= keys[k + 1])
        h = keys[i + 1] - keys[i]
        t = (x - keys[i]) / h
        a, b, c, d = 2 * t**3 - 3 * t**2 + 1, t**3 - 2 * t**2 + t, 3 * t**2 - 2 * t**3, t**3 - t**2
        return [a * p + b * h * m + c * q + d * h * n for p, m, q, n in zip(table[i], slope[i], table[i + 1], slope[i + 1])]

    return at


def around(shape, a, z, out=0.0):
    """A place on a body with an oval section: `a` in degrees from the front to his left, `shape(z)` = half width, half depth, middle."""
    rx, ry, y = shape(z)
    t = math.radians(a)
    return Vector((math.sin(t) * (rx + out), y - math.cos(t) * (ry + out), z))


def hand(wrist, size=1.0, colour=None):
    """His left hand, hanging down: thumb in front, palm towards the body. Bones: hand, grip, tips, thumb."""
    W = Vector(wrist)
    clay = Clay(0.02 * size)
    at = lambda x, y, z: W + Vector((x, y, z)) * size  # noqa: E731
    clay.rod(at(0, 0, 0.05), at(-0.002, 0, -0.03), 0.045 * size, 0.046 * size, "hand_l", 0.03 * size).oval(at(-0.004, 0.002, -0.1), (0.044 * size, 0.082 * size, 0.088 * size), "hand_l", melt=0.03 * size)
    clay.oval(at(-0.03, -0.05, -0.085), (0.034 * size, 0.04 * size, 0.05 * size), "hand_l")
    for y, long, r in ((-0.066, 0.92, 0.0265), (-0.022, 1.04, 0.028), (0.023, 1.0, 0.027), (0.064, 0.82, 0.024)):
        a, b, c = at(-0.002, y, -0.16), at(-0.01, y * 1.08, -0.16 - 0.085 * long), at(-0.026, y * 1.1, -0.16 - 0.158 * long)
        clay.rod(a, b, r * size, r * 0.98 * size, "grip_l", 0.012 * size).rod(b, c, r * 0.98 * size, r * 0.86 * size, "tips_l", 0.012 * size)
    clay.rod(at(-0.022, -0.062, -0.05), at(-0.042, -0.106, -0.105), 0.032 * size, 0.029 * size, "thumb_l", 0.02 * size).rod(at(-0.042, -0.106, -0.105), at(-0.052, -0.118, -0.165), 0.029 * size, 0.024 * size, "thumb_l", 0.012 * size)
    o = clay.mesh("hand", 0.0125 * size, 330, "skin", 4)
    paint(o, colour or (lambda p, n, m: mix(mix(SKIN_D, SKIN, 0.75 + 0.25 * n.z), ROSY, 0.32 * near(p, at(0, 0, -0.17), 0.02 * size, 0.07 * size) + 0.18 * smoothstep(W.z - 0.26 * size, W.z - 0.31 * size, p.z))))
    return tie(o, clay.weights([v.co for v in o.data.vertices], 0.018 * size, False))


def hand_bones(wrist, size=1.0):
    W = Vector(wrist)
    out = {}
    for s, n in SIDES:
        at = lambda x, y, z, s=s: Vector((s * W.x, W.y, W.z)) + Vector((s * x, y, z)) * size  # noqa: E731
        out |= {f"hand_{n}": (at(0, 0, 0), f"fore_{n}"), f"grip_{n}": (at(-0.004, 0, -0.158), f"hand_{n}"), f"tips_{n}": (at(-0.01, 0, -0.243), f"grip_{n}"), f"thumb_{n}": (at(-0.02, -0.058, -0.05), f"hand_{n}")}
    return out


def big_nose(clay, bridge, tip, r, wide=1.0):
    clay.rod(bridge, Vector(bridge).lerp(Vector(tip), 0.75), r * 0.44, r * 0.72, "nose", 0.03).ball(tip, r, "nose", 0.03)
    for s, _ in SIDES:
        clay.oval(Vector(tip) + Vector((s * r * 0.78 * wide, r * 0.85, -r * 0.2)), (r * 0.5, r * 0.62, r * 0.46), "nose", melt=0.02)
        clay.oval(Vector(tip) + Vector((s * r * 0.5, r * 0.45, -r * 0.9)), (r * 0.2, r * 0.3, r * 0.3), cut=True, melt=0.012)


def ear(at, radii, turn, bone, colour):
    c = Vector(at)
    q = Euler([math.radians(a) for a in turn]).to_matrix()
    clay = Clay(0.012)
    clay.oval(c, radii, turn=turn).oval(c + q @ Vector((-radii[0] * 0.4, -radii[1] * 0.5, -radii[2] * 0.35)), (radii[0] * 1.1, radii[1] * 0.55, radii[2] * 0.6), turn=turn)
    clay.oval(c + q @ Vector((radii[0] * 1.0, radii[1] * 0.02, radii[2] * 0.08)), (radii[0] * 1.05, radii[1] * 0.66, radii[2] * 0.72), turn=turn, cut=True, melt=0.012)
    clay.oval(c + q @ Vector((radii[0] * 0.2, -radii[1] * 0.5, -radii[2] * 0.12)), (radii[0] * 0.6, radii[1] * 0.22, radii[2] * 0.25), turn=turn)
    o = clay.mesh("ear", 0.0125, 200, "skin", 4)
    inner = c + q @ Vector((radii[0] * 0.2, 0, 0))
    return made(o, lambda p, n, m: mix(colour(p, n, m), srgb("#b04a3c"), 0.55 * near(p, inner, 0.02, 0.07)), bone)


def mouth(at, wide, tall, bone, teeth=True):
    """An open mouth. The game presses it flat until only a smile is left."""
    hollow = cut_away(sphere("hollow", 1.0, (0, 0, 0), (wide, wide * 0.42, tall), 16, 8, "mouth"), lambda p: p.y > wide * 0.1)
    curl = lambda x: 0.34 * x * x / wide  # noqa: E731
    for v in hollow.data.vertices:
        v.co.z = v.co.z * (0.62 if v.co.z > 0 else 1.0) + curl(v.co.x)
        v.co.y += 0.5 * v.co.x**2 / wide
    paint(hollow, lambda p, n, m: mix(srgb("#1a060a"), srgb("#5e1c22"), smoothstep(0.2, -0.8, p.z / tall)))
    parts = [hollow]
    ring = [i / 14 * 2 * math.pi for i in range(15)]
    lip = tube("lip", [(math.cos(a) * wide, -wide * 0.3 + 0.62 * wide * math.cos(a) ** 2, math.sin(a) * tall * (0.62 if math.sin(a) > 0 else 1.0) + curl(math.cos(a) * wide)) for a in ring], [wide * (0.13 - 0.05 * abs(math.cos(a)) ** 3) for a in ring], 5, "skin", cap=False)
    parts.append(made(lip, lambda p, n, m: mix(mix(SKIN_D, ROSY, 0.35), SKIN, 0.35 + 0.35 * n.z)))
    if teeth:
        at_x = lambda u: (u - 0.5) * wide * 1.25  # noqa: E731
        row = sheet("teeth", lambda u, v: (at_x(u), -wide * 0.36 + 0.5 * at_x(u) ** 2 / wide, tall * (0.46 - 0.36 * v) + curl(at_x(u))), 6, 1, "tooth", look=(0, -1, 0))
        parts.append(made(row, srgb("#f6ead2")))
    tongue = sphere("tongue", 1.0, (0, -wide * 0.16, -tall * 0.62), (wide * 0.52, wide * 0.24, tall * 0.34), 10, 6, "nose")
    parts.append(made(tongue, srgb("#c8505a")))
    o = join(parts, "mouth")
    o.location = Vector(at)
    bake_transform(o)
    return tie(o, bone)


def smile(skull, z, wide, lift, thick, bone="smile"):
    """The closed mouth: a line on the skin with its corners up. The game bends it down when he is sad."""
    tree = BVHTree.FromObject(skull, bpy.context.evaluated_depsgraph_get())
    line = []
    for i in range(13):
        t = i / 6 - 1
        hit = tree.ray_cast(Vector((t * wide, -3, z + lift * abs(t) ** 2.2)), Vector((0, 1, 0)))
        line.append(hit[0] + hit[1] * thick * 0.25)
    o = tube("smile", line, [thick * (1 - 0.65 * abs(i / 6 - 1) ** 3) for i in range(13)], 5, "mouth")
    return made(o, srgb("#6a2c26"), bone), line[6]


def quill(points, look, width, tone, slits=(), rows=26, mat="feather", rachis=None):
    """One feather: two vanes along `points`. `width(t, side)`, `tone(t, w)` with w from -1 to 1, `slits` = places where it has come apart."""
    line = [curve(points, i / rows) for i in range(rows + 1)]
    verts, faces, tex, tones = [], [], [], []
    count, long = 5, 0.0
    for i, c in enumerate(line):
        t = i / rows
        along = (line[min(i + 1, rows)] - line[max(i - 1, 0)]).normalized()
        across = along.cross(Vector(look)).normalized()
        up = across.cross(along).normalized()
        long += (c - line[i - 1]).length if i else 0
        cut = min((abs(t - q) for q in slits), default=1.0) * rows
        for k in range(count):
            w = k / (count - 1) * 2 - 1
            wide = width(t, 1 if w > 0 else -1) * (0.62 + 0.38 * smoothstep(0.0, 1.2, cut))
            verts.append(c + across * w * wide + along * abs(w) * wide * 0.55 + up * (0.25 * wide * (1 - w * w) - 0.1 * wide))
            tex.append((w, long))
            tones.append(tone(t, w))
    for i in range(rows):
        for k in range(count - 1):
            a = i * count + k
            faces.append((a, a + 1, a + count + 1, a + count))
    o = from_data("quill", verts, faces, mat)
    colours = o.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    layer = o.data.uv_layers.new(name="UVMap")
    for loop in o.data.loops:
        layer.data[loop.index].uv = tex[loop.vertex_index]
        colours.data[loop.index].color = (*tones[loop.vertex_index], 1.0)
    if rachis:
        shaft = drop(points, [rachis[0], rachis[0] * 0.7, rachis[0] * 0.25], mat, 5, steps=5)
        paint(shaft, srgb(rachis[1]))
        o = join([o, shaft], "quill")
    return o


def sole(wide=1.0, long=1.0):
    """The sole of a boot with its heel; the ankle is over (0, 0.06)."""

    def outline(u, grow):
        a = u * 2 * math.pi
        y = -0.095 - math.cos(a) * 0.35 * (1 + 0.02 * math.cos(a))
        w = 0.108 + 0.044 * smoothstep(-0.02, -0.25, y) + 0.012 * smoothstep(0.05, 0.16, y) - 0.012 * math.exp(-(((y + 0.02) / 0.09) ** 2))
        side = math.copysign(abs(math.sin(a)) ** 0.75, math.sin(a))
        return side * w * grow * wide, (y * (1 + 0.02 * (grow - 1)) - 0.095 * (grow - 1)) * long

    def place(u, v):
        grow, z = [(0.9, 0.088), (1.02, 0.084), (1.03, 0.06), (1.0, 0.006), (0.9, 0.0)][int(round(v * 4))]
        x, y = outline(u, grow)
        arch = 0.042 * smoothstep(-0.09, -0.05, y) * smoothstep(0.045, 0.01, y)
        return x, y, max(z, arch if z < 0.05 else z)

    return sheet("sole", place, 16, 4, "rubber", True)


def boot(x, turn):
    """A laced boot with a thick sole, for his left foot. The ankle is over (x, 0.06)."""
    clay = Clay(0.05)
    clay.oval((0, -0.265, 0.12), (0.134, 0.172, 0.148), "toe_l").rod((0, -0.2, 0.13), (0, 0.03, 0.22), 0.124, 0.108, "foot_l", 0.08).oval((0, 0.09, 0.12), (0.11, 0.135, 0.16), "foot_l").rod((0, 0.06, 0.2), (0, 0.085, 0.4), 0.105, 0.112, "foot_l")
    clay.oval((0, 0.085, 0.47), (0.092, 0.092, 0.07), cut=True, melt=0.012)
    body = clay.mesh("boot", 0.0185, 400, "leather", 5)
    for v in body.data.vertices:
        v.co.z = max(v.co.z, 0.066)
    toe = lambda p: smoothstep(-0.2, -0.235, p.y + 0.35 * (p.z - 0.2))  # noqa: E731
    paint(body, lambda p, n, m: mix(LEATHER_D, mix(LEATHER, srgb("#6e4030"), 0.75 * toe(p)), (0.62 + 0.38 * n.z) * (1 - 0.35 * near((0, p.y + 0.35 * (p.z - 0.2), 0), (0, -0.215, 0), 0.0, 0.02))))
    tie(body, clay.weights([v.co for v in body.data.vertices], 0.06, False))

    under = made(sole(), lambda p, n, m: mix(srgb("#1d110c"), srgb("#4a2e20"), 0.5 + 0.5 * n.z))
    tie(under, lambda p: {"toe_l": smoothstep(-0.14, -0.24, p.y), "foot_l": 1 - smoothstep(-0.14, -0.24, p.y)})
    parts = [body, under]
    lace = srgb("#b87844")
    skin = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())

    def tied(points, r):
        """A lace that lies on the boot."""
        line = []
        for p in points:
            q, n, _, _ = skin.find_nearest(Vector(p))
            line.append(q + n * r * 1.1)
        return made(tube("lace", line, r, 4, "cloth", cap=False), lace, "foot_l")

    for k in range(4):
        z, y = 0.262 + 0.04 * k, (-0.165, -0.12, -0.085, -0.06)[k]
        for s in (1, -1):
            parts.append(tied([(s * 0.05, y + 0.012, z), (0, y - 0.03, z + 0.02), (-s * 0.05, y + 0.02, z + 0.038)], 0.0085))
    for s in (1, -1):
        parts.append(made(tube("bow", [(0, -0.05, 0.405), (s * 0.055, -0.085, 0.43), (s * 0.085, -0.06, 0.4), (0, -0.05, 0.4)], 0.008, 4, "cloth", cap=False), lace, "foot_l"))
        parts.append(made(tube("end", [(0, -0.055, 0.4), (s * 0.035, -0.105, 0.37), (s * 0.05, -0.13, 0.32)], 0.0075, 4, "cloth"), lace, "foot_l"))
    for o in parts:
        o.matrix_basis = Matrix.LocRotScale(Vector((x, 0, 0)), Euler((0, 0, math.radians(turn))), None)
        bake_transform(o)
    return parts


def steps_along(t, *stations):
    """Weights at `t` between stations of (place, bone)."""
    if t <= stations[0][0]:
        return {stations[0][1]: 1.0}
    for (a, one), (b, two) in zip(stations, stations[1:]):
        if t <= b:
            k = smoothstep(a, b, t)
            return {one: 1 - k, two: k}
    return {stations[-1][1]: 1.0}


POLE = lambda p, n, m: mix(srgb("#3f2115"), srgb("#8a5030"), 0.5 + 0.4 * n.z + 0.1 * n.x)  # noqa: E731


def butterfly_net(at, bone="net"):
    """A long pole with a hoop and a bag. `at`: where he holds it; the bag stands off to the back at rest."""
    P = Vector(at)
    low, high = P + Vector((0, 0, -1.6)), P + Vector((0, 0, 1.5))
    pole = made(drop([low, low.lerp(high, 0.35), low.lerp(high, 0.7), high], [0.031, 0.029, 0.026, 0.024], "wood", 7, uv=True, steps=1), POLE, bone)
    cap = made(lathe("cap", [(0.0, -0.028), (0.026, -0.02), (0.036, 0.004), (0.036, 0.09), (0.042, 0.1), (0.033, 0.12)], 8, "gold"), shaded(BRASS_D, BRASS_L))
    socket = made(lathe("socket", [(0.03, -0.14), (0.04, -0.125), (0.034, -0.11), (0.036, -0.02), (0.046, -0.005), (0.034, 0.03), (0.0, 0.035)], 8, "gold"), shaded(BRASS_D, BRASS_L))
    for o, z in ((cap, low), (socket, high)):
        o.location = z
        bake_transform(o)
        tie(o, bone)
    rx, rz = 0.35, 0.41
    C = high + Vector((0, 0, rz))
    ring = [C + Vector((math.sin(a) * rx * (1 + 0.05 * math.cos(a)), 0, -math.cos(a) * rz)) for a in [i / 24 * 2 * math.pi for i in range(25)]]
    hoop = tube("hoop", ring, [0.0235 + 0.003 * math.sin(i * 1.3) for i in range(25)], 6, "wood", cap=False)
    uv_by(hoop, lambda p: (p.y * 2, math.atan2(p.x - C.x, p.z - C.z) * 0.4))
    parts = [pole, cap, socket, made(hoop, POLE, "ring")]
    for s in (1, -1):
        parts.append(made(tube("clip", [high, high + Vector((s * 0.05, 0, 0.035)), high + Vector((s * 0.1, 0, 0.055))], [0.03, 0.032, 0.029], 6, "gold", cap=False), shaded(BRASS_D, BRASS_L), bone))
    deep = 0.98
    full = profile((0.0, 1.0), (0.12, 1.03), (0.4, 0.9), (0.7, 0.62), (0.9, 0.34), (1.0, 0.05))

    def bag(u, v):
        a = u * 2 * math.pi
        k = full(v)[0] * (1 + 0.05 * math.sin(a * 4 + v * 5) * v)
        return C + Vector((math.sin(a) * rx * k, deep * v, -math.cos(a) * rz * k + 0.06 * v * v))

    veil = made(sheet("bag", bag, 14, 8, "net", True, lambda u, v: (u * 2.4, v * deep * 1.1)), srgb("#e4d6b0"))
    tie(veil, lambda p: steps_along((p.y - C.y) / deep, (0.0, "ring"), (0.12, "bag1"), (0.42, "bag2"), (0.75, "bag3")))
    lashing = tube("lashing", [q + (q - C).normalized() * 0.004 + Vector((0, 0.012, 0)) for q in ring], 0.019, 4, "cloth", cap=False)
    parts += [veil, made(lashing, srgb("#cdbb90"), "ring")]
    bones = {bone: (P, "root"), "ring": (high, bone), "bag1": (C + Vector((0, 0.03, 0)), "ring"), "bag2": (C + Vector((0, 0.36, 0)), "bag1"), "bag3": (C + Vector((0, 0.66, 0)), "bag2")}
    return parts, bones


def snare(shape, top, low, bone="snare"):
    """The net that has come down over somebody: `shape(z)` = half width, half depth, middle. The game shows it when he is caught."""
    long = top - low

    def veil(u, v):
        fold = 0.03 * math.sin(math.radians(u * 1800 + v * 90)) * smoothstep(0.08, 0.5, v)
        return around(shape, u * 360, top - long * v, fold)

    net = made(sheet("snare", veil, 16, 9, "net", True, lambda u, v: (u * 3.0, v * long * 1.05)), srgb("#e4d6b0"), bone)
    hoop = tube("hoop", [around(shape, i * 22.5, low) for i in range(17)], 0.027, 5, "wood", cap=False)
    uv_by(hoop, lambda p: (p.z * 2, math.atan2(p.x, p.y) * 0.5))
    return [net, made(hoop, POLE, bone)]


def nimrod():
    """Tall and thin like a heron, and terribly proud."""
    ARM, ELBOW, WRIST = Vector((0.215, 0.035, 2.715)), Vector((0.25, 0.045, 2.225)), Vector((0.25, 0.03, 1.765))
    HIP, KNEE, FOOT = Vector((0.15, 0.02, 1.78)), Vector((0.18, 0.005, 1.03)), Vector((0.18, 0.07, 0.25))
    EYE, R = Vector((0.071, -0.11, 3.57)), (0.064, 0.071, 0.071)
    HAT = Vector((0, 0.045, 3.715))
    bones = {
        "root": ((0, 0, 0), None), "hips": ((0, 0.02, 1.88), "root"), "spine": ((0, 0.01, 2.12), "hips"), "chest": ((0, 0.02, 2.4), "spine"),
        "neck": ((0, 0.055, 2.84), "chest"), "head": ((0, 0.045, 3.2), "neck"), "jaw": ((0, 0.0, 3.34), "head"), "nose": ((0, -0.15, 3.52), "head"), "mouth": ((0, -0.142, 3.235), "jaw"), "smile": ((0, -0.142, 3.235), "jaw"),
        "hat": (HAT, "head"), "snare": ((0, 0, 2.6), "chest"),
    }
    for s, n in SIDES:
        side = lambda v, s=s: Vector((s * v[0], v[1], v[2]))  # noqa: E731
        bones |= {
            f"arm_{n}": (side(ARM), "chest"), f"elbow_{n}": (side(ELBOW), f"arm_{n}"), f"fore_{n}": (side(ELBOW), f"arm_{n}"),
            f"thigh_{n}": (side(HIP), "hips"), f"knee_{n}": (side(KNEE), f"thigh_{n}"), f"shin_{n}": (side(KNEE), f"thigh_{n}"), f"foot_{n}": (side(FOOT), f"shin_{n}"), f"toe_{n}": (side((0.2, -0.19, 0.05)), f"foot_{n}"),
            f"flap_{n}": (side((0.17, -0.1, 1.93)), "hips"), f"tail1_{n}": (side((0.1, 0.17, 1.95)), "hips"), f"tail2_{n}": (side((0.12, 0.22, 1.78)), f"tail1_{n}"),
            f"lid_{n}": (side(EYE), "head"), f"low_{n}": (side(EYE), "head"), f"brow_{n}": (side((0.08, -0.165, 3.672)), "head"),
            f"tash1_{n}": (side((0.012, -0.17, 3.345)), "head"), f"tash2_{n}": (side((0.2, -0.17, 3.262)), f"tash1_{n}"),
        }
    bones |= hand_bones(WRIST)
    parts = []

    # ---- the trousers: tweed balloons that end below the knee
    wide = profile((2.06, 0.12, 0.13), (1.86, 0.14, 0.16), (1.66, 0.155, 0.195), (1.45, 0.205, 0.245), (1.25, 0.252, 0.285), (1.12, 0.255, 0.29), (1.02, 0.212, 0.238), (0.965, 0.145, 0.155), (0.925, 0.098, 0.102))
    line = [(0.068, 0.0, 2.06), (0.1, 0.01, 1.84), (0.145, 0.012, 1.6), (0.205, 0.018, 1.3), (0.2, 0.03, 1.05), (0.182, 0.035, 0.925)]

    def balloon(v, a):
        z = curve(line, v).z
        rx, ry = wide(z)
        r = math.sqrt((rx * math.sin(a)) ** 2 + (ry * math.cos(a)) ** 2)
        gather = 0.02 * math.sin(a * 11 + 0.8 * math.sin(a * 3)) * smoothstep(1.22, 1.0, z) * smoothstep(0.92, 0.96, z)
        drape = 0.014 * math.sin(a * 5 + 1.5) * smoothstep(1.0, 1.25, z) * smoothstep(2.0, 1.6, z) + 0.006 * math.sin(a * 13) * smoothstep(1.7, 2.0, z)
        return r + gather + drape

    tweed, tweed_d = srgb("#75654a"), srgb("#3d3122")
    leg = made(hose("trousers", line, balloon, "tweed", 18, 13), lambda p, n, m: mix(tweed_d, tweed, 0.62 + 0.3 * n.z + 0.25 * smoothstep(1.0, 1.3, p.z)))
    tie(leg, steps_of((1.98, "hips"), (1.62, "thigh_l"), (1.2, "thigh_l"), (1.04, "knee_l"), (0.95, "shin_l")))
    cuff = made(hose("cuff", [(0.182, 0.035, 0.955), (0.182, 0.035, 0.915), (0.182, 0.033, 0.88)], lambda v, a: 0.101, "tweed", 12, 2, 0.015, "b"), shaded(tweed_d, tweed), "shin_l")
    calf = profile((0.94, 0.08), (0.78, 0.102), (0.6, 0.086), (0.46, 0.072), (0.36, 0.08))
    sock = hose("sock", [(0.182, 0.035, 0.94), (0.182, 0.048, 0.74), (0.181, 0.066, 0.54), (0.18, 0.08, 0.36)], lambda v, a: calf(0.94 - 0.58 * v)[0] * (1 - 0.12 * math.cos(a)), "check", 12, 6)
    made(sock, shaded(srgb("#b8a888"), srgb("#eee2c8"), 0.6), "shin_l")
    stripe = made(hose("stripe", [(0.182, 0.036, 0.885), (0.182, 0.038, 0.862), (0.182, 0.04, 0.84)], lambda v, a: 0.099 * (1 - 0.1 * math.cos(a)), "knit", 12, 1), shaded(srgb("#8a2418"), srgb("#d24a30")), "shin_l")
    parts += both(leg, cuff, sock, stripe, *boot(0.18, 9))

    # ---- the jacket
    body = profile((2.87, 0.088, 0.085, 0.05), (2.81, 0.155, 0.112, 0.045), (2.73, 0.212, 0.138, 0.035), (2.6, 0.228, 0.158, 0.018), (2.4, 0.213, 0.17, 0.0), (2.2, 0.197, 0.172, -0.01), (2.05, 0.205, 0.18, -0.002), (1.86, 0.262, 0.224, 0.012), (1.67, 0.335, 0.285, 0.03))
    front = profile((2.87, 62), (2.78, 42), (2.6, 30), (2.4, 24), (2.2, 19), (2.08, 21), (1.95, 28), (1.8, 42), (1.67, 66))

    def jacket(u, v):
        z = 2.865 - 1.195 * v
        a0 = front(z)[0]
        a = a0 + (180.5 - a0) * u
        split = smoothstep(1.98, 1.72, z) * smoothstep(0.75, 1.0, u)
        flare = 0.018 * math.sin(math.radians(a * 5)) * smoothstep(1.95, 1.7, z)
        crease = 0.007 * math.sin(z * 38 + a * 0.05) * math.exp(-(((z - 2.2) / 0.14) ** 2)) * smoothstep(20, 50, a)
        return around(body, a - 7 * split, z - 0.045 * u * smoothstep(1.9, 1.67, z), flare + crease) + Vector((0, 0.02 * split, 0))

    loden = lambda p, n, m: mix(LODEN_D, LODEN, 0.66 + 0.3 * n.z + 0.12 * smoothstep(1.7, 2.6, p.z))  # noqa: E731
    trunk = steps_of((2.62, "chest"), (2.42, "chest"), (2.2, "spine"), (2.02, "hips"), (1.0, "hips"))

    def coat(p):
        w = dict(trunk(p))
        low = smoothstep(1.97, 1.78, p.z)
        if low <= 0:
            return w
        back = smoothstep(95, 130, math.degrees(math.atan2(abs(p.x), -p.y)))
        far = smoothstep(1.84, 1.7, p.z)
        n = "l" if p.x >= 0 else "r"
        return {k: x * (1 - low) for k, x in w.items()} | {f"flap_{n}": low * (1 - back), f"tail1_{n}": low * back * (1 - far), f"tail2_{n}": low * back * far}

    half = tie(made(sheet("jacket", jacket, 12, 14, "cloth", hem=0.022, hems="lb"), loden), coat)
    seam = tie(made(sheet("seam", lambda u, v: around(body, 178.5 + 3 * u, 2.86 - 0.9 * v, 0.003), 1, 8, "cloth"), LODEN_D), coat)

    def lapel(u, v):
        """Turned back from the edge; v from the collar down to the button."""
        z = 2.79 - 0.6 * v
        reach = 33 * (1 - v) ** 0.55 * (1 - 0.42 * math.exp(-(((v - 0.12) / 0.05) ** 2)))
        roll = 0.014 + 0.016 * math.sin(math.pi * min(1, u * 1.15)) * (1 - 0.4 * v)
        return around(body, front(z)[0] - 1.5 + reach * u, z + 0.03 * u * (1 - v), roll)

    flap = tie(made(sheet("lapel", lapel, 4, 11, "cloth", hem=0.012, hems="r"), shaded(LODEN, srgb("#7f8160"), 0.45)), coat)

    def collar(u, v):
        out, z = [(0.012, 2.845), (0.0, 2.9), (0.022, 2.925), (0.05, 2.9), (0.075, 2.835)][int(round(v * 4))]
        return around(profile((2.8, 0.1, 0.095, 0.052), (3.0, 0.1, 0.095, 0.058)), 40 + 141 * u, z - 0.05 * smoothstep(0.45, 0.0, u), out)

    velvet = made(sheet("collar", collar, 7, 4, "leather", hem=0.012, hems="b"), shaded(srgb("#4a2618"), srgb("#8a5236"), 0.55), "chest")

    def pocket(u, v):
        return around(body, 62 + 46 * u, 1.97 - 0.02 * math.sin(math.pi * u) * v - 0.075 * v + 0.02 * u, 0.016 + 0.006 * v)

    pouch = tie(made(sheet("pocket", pocket, 4, 1, "cloth", hem=0.014, hems="blr"), loden), coat)
    welt = made(sheet("welt", lambda u, v: around(body, 47 + 25 * u, 2.555 + 0.012 * u - 0.028 * v, 0.01), 3, 1, "cloth", hem=0.01, hems="tb"), loden, "chest")
    knobs = []
    for z in (2.17, 2.05):
        a = front(z)[0] + 6
        knobs.append(tie(button(around(body, a, z, 0.012), around(body, a, z, 1) - around(body, a, z), 0.0235), coat))

    # ---- the sleeve with its patch, the cuff, a bit of shirt
    thick = profile((2.68, 0.09), (2.58, 0.082), (2.4, 0.073), (2.24, 0.076), (2.05, 0.07), (1.8, 0.078))
    way = [(0.09, 0.035, 2.665), (0.16, 0.035, 2.675), (0.222, 0.036, 2.605), (0.25, 0.041, 2.42), (0.25, 0.045, 2.22), (0.25, 0.04, 2.0), (0.25, 0.032, 1.8)]

    def sleeve(v, a):
        z = curve(way, v).z
        bend = math.exp(-(((z - 2.225) / 0.09) ** 2))
        return thick(z)[0] * (0.94 if v < 0.12 else 1) + 0.007 * math.sin(z * 60) * bend * (0.5 + 0.5 * math.cos(a)) + 0.004 * math.sin(z * 31 + a * 2)

    limb = steps_of((2.33, "arm_l"), (2.225, "elbow_l"), (2.12, "fore_l"))

    def arm_of(p):
        k = smoothstep(0.12, 0.2, p.x)
        return {b: w * k for b, w in limb(p).items()} | {"chest": 1 - k}

    arm = tie(made(hose("sleeve", way, sleeve, "cloth", 10, 14), loden), arm_of)
    turned = made(hose("turned", [(0.25, 0.034, 1.93), (0.25, 0.032, 1.855), (0.25, 0.031, 1.78)], lambda v, a: 0.096 + 0.006 * v, "cloth", 12, 1, 0.016, "tb"), loden, "fore_l")
    linen = shaded(srgb("#b8ac98"), LINEN, 0.7)
    shirt_cuff = made(hose("linen", [(0.25, 0.031, 1.8), (0.25, 0.031, 1.77), (0.25, 0.03, 1.735)], lambda v, a: 0.07, "cloth", 10, 1, 0.012, "b"), linen, "fore_l")

    def patch(u, v):
        a, z = math.pi + v * 0.95 * math.cos(u * 2 * math.pi), 2.225 + v * 0.145 * math.sin(u * 2 * math.pi)
        r = thick(z)[0] + 0.007 * (1 - v**6) + 0.003
        return Vector((0.25 + math.sin(a) * r, 0.043 - math.cos(a) * r, z))

    elbow = tie(made(sheet("patch", patch, 12, 3, "leather", True, look=(0, 1, 0)), shaded(LEATHER_D, srgb("#8e5030"), 0.7)), limb)
    small = [tie(button(Vector((0.25 + math.sin(a) * 0.104, 0.031 - math.cos(a) * 0.104, z)), (math.sin(a), -math.cos(a), 0), 0.016), "fore_l") for a, z in ((2.2, 1.9), (2.2, 1.84))]
    parts += both(half, flap, velvet, pouch, arm, turned, shirt_cuff, elbow, *small, hand(WRIST))
    parts += [seam, welt, *knobs]

    # ---- waistcoat, shirt and tie
    def vest(u, v):
        inner = 36 * smoothstep(2.45, 2.85, 2.84 - 0.9 * v) ** 0.9 - 1.5
        a = inner + (52 - inner) * u
        low = 1.94 + 0.1 * smoothstep(12, 45, a) + 0.045 * smoothstep(11, 0, a)
        z = 2.84 + (low - 2.84) * v
        return around(body, a, z, -0.013 + 0.012 * smoothstep(2.1, 1.95, z))

    waist = tie(made(sheet("vest", vest, 5, 12, "cloth", hem=0.014, hems="lb"), shaded(MUSTARD_D, MUSTARD, 0.72)), trunk)
    slot = tie(made(sheet("slot", lambda u, v: around(body, 14 + 17 * u, 2.13 + 0.01 * u - 0.022 * v, 0.004), 2, 1, "cloth", hem=0.008, hems="tb"), MUSTARD_D), trunk)
    parts += both(waist, slot)
    for z in (2.42, 2.31, 2.2, 2.09):
        parts.append(tie(button(around(body, 0, z, -0.004), (0, -1, 0.1), 0.019), trunk))
    parts.append(made(sheet("shirt", lambda u, v: around(body, -48 + 96 * u, 2.87 - 0.5 * v, -0.022), 6, 4, "cloth"), linen, "chest"))
    parts.append(made(hose("stand", [(0, 0.045, 2.955), (0, 0.045, 2.9), (0, 0.045, 2.84)], lambda v, a: 0.084 + 0.008 * v, "cloth", 14, 1, 0.012, "t"), linen, "chest"))

    def wing(u, v):
        """One point of the collar."""
        long = 0.115 * (1 - u) ** 0.8 + 0.05
        return around(profile((2.7, 0.105, 0.108, 0.043), (2.95, 0.094, 0.094, 0.045)), 6 + 62 * u + 7 * v * (1 - u), 2.95 - long * v, 0.008 + 0.02 * math.sin(math.pi * v * 0.6))

    parts += both(made(sheet("wing", wing, 4, 3, "cloth", hem=0.008, hems="lb"), linen, "chest"))
    silk, silk_d = srgb("#8a2a28"), srgb("#3f0f12")
    parts.append(made(sphere("knot", 1.0, (0, -0.068, 2.85), (0.03, 0.026, 0.036), 8, 6, "cloth"), shaded(silk_d, silk, 0.6), "chest"))
    neckwear = sheet("tie", lambda u, v: around(body, 0, 2.835 - 0.36 * v, 0.004 + 0.014 * math.sin(math.pi * u)) + Vector(((u - 0.5) * (0.034 + 0.055 * v), 0, 0)), 2, 6, "cloth", look=(0, -1, 0))
    parts.append(made(neckwear, lambda p, n, m: mix(silk_d, silk, 0.6 + 0.4 * n.z + 0.25 * math.sin(p.z * 60 + p.x * 40)), "chest"))

    # ---- the head
    clay = Clay(0.05)
    clay.oval((0, 0.04, 3.605), (0.152, 0.182, 0.185), "head").rod((0, 0.0, 3.56), (0, -0.05, 3.26), 0.132, 0.1, "head").rod((0, 0.08, 3.3), (0, 0.058, 2.86), 0.066, 0.07, "neck")
    clay.rod((0, -0.035, 3.27), (0, -0.112, 3.095), 0.097, 0.064, "jaw", 0.07).ball((0, -0.128, 3.082), 0.066, "jaw").rod((0, 0.03, 3.29), (0, -0.05, 3.15), 0.09, 0.06, "jaw")
    clay.rod((-0.075, -0.128, 3.655), (0.075, -0.128, 3.655), 0.034, bone="head", melt=0.03).oval((0, -0.01, 3.03), (0.024, 0.03, 0.036), "neck", melt=0.03)
    for s, _ in SIDES:
        clay.oval((s * 0.09, -0.065, 3.43), (0.058, 0.07, 0.07), "head").oval((s * 0.071, -0.112, 3.51), (0.05, 0.045, 0.03), "head", melt=0.03)
        clay.oval((s * EYE.x, EYE.y, EYE.z), (0.063, 0.07, 0.07), cut=True, melt=0.012)
    big_nose(clay, (0, -0.135, 3.595), (0, -0.29, 3.425), 0.072)
    skull = clay.mesh("face", 0.0155, 1220, "skin")

    def face(p, n, m):
        q = mirrored(p)
        c = mix(SKIN_D, SKIN, 0.78 + 0.22 * n.z)
        c = mix(c, srgb("#e4b795"), 0.55 * smoothstep(3.27, 3.14, p.z) * smoothstep(3.0, 3.06, p.z))
        rosy = max(0.85 * near(p, (0, -0.33, 3.41), 0.02, 0.13), 0.5 * near(q, (0.1, -0.12, 3.41), 0.01, 0.09))
        return mix(mix(c, ROSY, rosy), srgb("#8a4a3a"), 0.45 * smoothstep(0.095, 0.075, (q - EYE).length))

    paint(skull, face)
    tie(skull, clay.weights([v.co for v in skull.data.vertices], 0.045))
    parts += [skull, mouth((0, -0.142, 3.24), 0.082, 0.066, "mouth"), smile(skull, 3.225, 0.075, 0.02, 0.008)[0]]
    tone = shaded(SKIN_D, mix(SKIN, ROSY, 0.12), 0.6)
    lids = both(lid(EYE, R, "lid_l", tone), lid(EYE, R, "low_l", tone, False, grow=1.045))
    brown, brown_d = srgb("#54301c"), srgb("#22110a")
    strand = shaded(brown_d, brown, 0.55)
    brow = made(drop([(0.022, -0.166, 3.662), (0.066, -0.172, 3.69), (0.118, -0.145, 3.68), (0.15, -0.1, 3.638)], [0.013, 0.022, 0.018, 0.004], "hair", 6, uv=True, steps=2), strand, "brow_l")
    tash = [(0.004, -0.172, 3.35), (0.09, -0.212, 3.325), (0.19, -0.192, 3.262), (0.29, -0.165, 3.228), (0.372, -0.155, 3.258), (0.392, -0.16, 3.325), (0.362, -0.165, 3.355)]
    beard = made(drop(tash, [0.018, 0.038, 0.027, 0.016, 0.0105, 0.0075, 0.002], "hair", 6, uv=True, steps=2), strand)
    tie(beard, lambda p: {"tash2_l": smoothstep(0.14, 0.27, p.x), "tash1_l": 1 - smoothstep(0.14, 0.27, p.x)})
    parts += both(eyeball(EYE, R), brow, beard, ear((0.17, 0.05, 3.475), (0.032, 0.076, 0.105), (0, 8, -38), "head", face))
    locks = Clay(0.03)
    locks.oval((0, 0.155, 3.54), (0.142, 0.085, 0.165)).rod((0, 0.155, 3.44), (0, 0.135, 3.24), 0.082, 0.026)
    for s, _ in SIDES:
        locks.oval((s * 0.128, 0.05, 3.6), (0.044, 0.115, 0.105)).rod((s * 0.15, -0.012, 3.6), (s * 0.147, -0.022, 3.45), 0.027, 0.022)
    wig = made(locks.mesh("wig", 0.018, 340, "hair"), strand, "head")
    parts.append(uv_by(wig, lambda p: (math.atan2(p.x, p.y) * 0.17, p.z)))
    for x, y, lean in ((-0.05, 0.02, -0.5), (0.0, -0.02, 0.1), (0.045, 0.03, 0.6)):
        hair = drop([(x, y, 3.77), (x + 0.02 * lean, y - 0.02, 3.84), (x + 0.09 * lean, y - 0.05, 3.865), (x + 0.13 * lean, y - 0.03, 3.835)], [0.006, 0.006, 0.0045, 0.0015], "hair", 4, uv=True, steps=2)
        parts.append(made(hair, strand, "head"))

    # ---- the hat, a little back and a little to the side
    crown = profile((0.0, 0.312, 0.012), (0.17, 0.25, -0.004), (0.33, 0.178, 0.0), (0.38, 0.166, 0.02), (0.5, 0.16, 0.09), (0.68, 0.148, 0.175), (0.8, 0.126, 0.222), (0.9, 0.082, 0.238), (1.0, 0.0, 0.23))

    def felt(u, v):
        a = u * 2 * math.pi
        r, z = crown(v)
        c, s_ = math.cos(a), math.sin(a)
        x, y = s_ * r * 0.98, -c * r * 1.08
        z += smoothstep(0.33, 0.0, v) * (0.045 * s_ * s_ - 0.03 * c * c - 0.012 * c)
        top = smoothstep(0.55, 0.85, v)
        z -= top * 0.055 * math.exp(-((x / 0.045) ** 2)) * smoothstep(0.17, 0.02, y + 0.03)
        pinch = 0.028 * top * math.exp(-(((abs(math.degrees(math.atan2(s_, c))) - 38) / 24) ** 2))
        return x * (1 - pinch / max(r, 0.05)), y, z

    lie = Matrix.LocRotScale(HAT, Euler((math.radians(-15), math.radians(5), 0)), None)
    hat = made(sheet("hat", felt, 24, 12, "felt", True, hem=0.014, hems="t", look=(0, 0, 1)), shaded(srgb("#2b3328"), srgb("#5c6650"), 0.62))
    turn_of = lambda u: u * 2 * math.pi  # noqa: E731
    band = made(sheet("band", lambda u, v: (math.sin(turn_of(u)) * (0.183 - 0.008 * v), -math.cos(turn_of(u)) * (0.2 - 0.008 * v), 0.008 + 0.056 * v), 22, 1, "leather", True, hem=0.01, hems="tb"), shaded(srgb("#6a3a14"), srgb("#b87632"), 0.6))
    B = Vector((0.158, 0.075, 0.045))
    out = Vector((0.9, 0.42, 0)).normalized()
    side = Vector((-out.y, out.x, 0))
    ring = [B + out * 0.012 + side * x * 0.03 + Vector((0, 0, z * 0.034)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]
    buckle = made(tube("buckle", ring, 0.0085, 5, "gold"), shaded(BRASS_D, BRASS_L))
    F = B + out * 0.01 + side * 0.05 + Vector((0, 0, -0.005))
    blow = [F + Vector(q) for q in ((0, 0, 0), (0.06, 0.1, 0.15), (0.16, 0.26, 0.27), (0.29, 0.44, 0.27), (0.4, 0.58, 0.14), (0.46, 0.65, -0.04))]
    red, red_d = srgb("#c42a2c"), srgb("#4f0b12")
    rng = random.Random(8)
    slits = [0.3 + 0.6 * (i + 0.6 * rng.random()) / 4 for i in range(4)]
    broad = lambda t, w: 0.066 * math.sin(math.pi * min(1, 0.1 + 0.66 * t)) ** 0.8 * (1 - smoothstep(0.62, 1.0, t) ** 1.3 * 0.94) * smoothstep(0.03, 0.2, t) * (1.0 if w > 0 else 0.72)  # noqa: E731
    plume = quill(blow, (0.75, -0.6, 0.25), broad, lambda t, w: mix(mix(red_d, red, 0.35 + 0.65 * abs(w)), red_d, 0.8 * smoothstep(0.86, 1.0, t)), slits, 34, rachis=(0.011, "#5a1a14"))
    for i, k in enumerate((0.0, 0.3, 0.62)):
        bones[f"plume{i + 1}"] = (lie @ Vector(curve(blow, k)), f"plume{i}" if i else "hat")
    stations = [(lie @ Vector(curve(blow, i / 20)), i / 20) for i in range(21)]

    def feathered(p):
        return steps_along(min(stations, key=lambda q: (q[0] - p).length)[1], (0.0, "plume1"), (0.3, "plume2"), (0.62, "plume3"))

    for o in (hat, band, buckle, plume):
        o.matrix_basis = lie
        bake_transform(o)
        tie(o, feathered if o is plume else "hat")
    parts += [hat, band, buckle, plume]

    # ---- his pride, and what becomes of it
    net, more = butterfly_net((-1.3, 0, 1.6))
    bones |= more
    cage = snare(profile((3.98, 0.03, 0.03, 0.02), (3.93, 0.2, 0.22, 0.02), (3.75, 0.36, 0.38, 0.0), (3.4, 0.42, 0.42, -0.03), (2.9, 0.44, 0.4, -0.02), (2.4, 0.5, 0.45, -0.01), (1.9, 0.56, 0.5, 0.0), (1.6, 0.58, 0.52, 0.0)), 3.98, 1.62)
    return figure("nimrod", bones, [parts, lids, net, cage], dict(strength=0.55, distance=0.4, samples=22, ground=False, skip=("glow", "eye", "net")))


# ------------------------------------------------------------------------------------- Pytlík

OLIVE, OLIVE_D = srgb("#756840"), srgb("#3b3420")
JUTE, JUTE_D = srgb("#7d6246"), srgb("#3a2a1c")


def lantern(top):
    """A storm lantern that hangs from `top`. Bones: lamp, flame."""
    T = Vector(top)
    brass = shaded(BRASS_D, BRASS_L, 0.45)
    parts = []
    foot = lathe("foot", [(0.0, -0.8), (0.17, -0.8), (0.18, -0.775), (0.17, -0.74), (0.13, -0.715), (0.135, -0.69), (0.105, -0.67), (0.0, -0.665)], 16, "gold")
    hood = lathe("hood", [(0.125, -0.335), (0.165, -0.325), (0.15, -0.285), (0.09, -0.25), (0.095, -0.225), (0.055, -0.185), (0.06, -0.16), (0.0, -0.145)], 16, "gold")
    parts += [made(o, brass, "lamp") for o in (foot, hood)]
    glass = lathe("glass", [(0.1, -0.675), (0.128, -0.6), (0.13, -0.45), (0.105, -0.335)], 16, "window")
    parts.append(made(glass, lambda p, n, m: mix(srgb("#ff9a2e"), srgb("#ffe6a8"), near((0, 0, p.z), (0, 0, -0.55), 0.0, 0.17)), "lamp"))
    for k in range(6):
        a = (k + 0.5) / 6 * 2 * math.pi
        rib = [Vector((math.sin(a) * r, -math.cos(a) * r, z)) for r, z in ((0.125, -0.7), (0.152, -0.6), (0.155, -0.44), (0.135, -0.32))]
        parts.append(made(tube("rib", rib, 0.0105, 4, "gold", cap=False), brass, "lamp"))
    ring = [Vector((math.sin(a) * 0.158, -math.cos(a) * 0.158, -0.52)) for a in [i / 14 * 2 * math.pi for i in range(15)]]
    parts.append(made(tube("ring", ring, 0.0095, 4, "gold", cap=False), brass, "lamp"))
    bow = [Vector((math.sin(a) * 0.115, 0, -0.115 + math.cos(a) * 0.115)) for a in [math.radians(-118 + 236 * i / 12) for i in range(13)]]
    bow = [Vector((-0.165, 0, -0.31)), *bow, Vector((0.165, 0, -0.31))]
    parts.append(made(tube("bow", bow, 0.013, 5, "gold"), brass, "lamp"))
    for o in parts:
        o.location = T
        bake_transform(o)
    return parts, {"lamp": (T, "root")}


def robin(at):
    """A robin that is not afraid of him. Bones: bird, bird_head, bird_l, bird_r."""
    B = Vector(at)
    clay = Clay(0.03)
    clay.oval(B + Vector((0, 0.0, 0.115)), (0.078, 0.105, 0.085), "bird", (18, 0, 0)).oval(B + Vector((0, -0.07, 0.205)), (0.064, 0.064, 0.06), "bird_head", melt=0.035)
    clay.rod(B + Vector((0, 0.07, 0.1)), B + Vector((0, 0.2, 0.09)), 0.035, 0.016, "bird")
    body = clay.mesh("robin", 0.016, 260, "skin", 4)
    red = lambda p: max(near(p, B + Vector((0, -0.095, 0.12)), 0.05, 0.085), near(p, B + Vector((0, -0.13, 0.2)), 0.045, 0.075))  # noqa: E731
    paint(body, lambda p, n, m: mix(mix(srgb("#6b5a40"), srgb("#e8dcc4"), smoothstep(0.1, -0.6, n.z) * smoothstep(-0.03, 0.03, p.y - B.y)), srgb("#d8602a"), red(p)))
    tie(body, clay.weights([v.co for v in body.data.vertices], 0.02, False))
    parts = [body, made(drop([B + Vector((0, -0.12, 0.208)), B + Vector((0, -0.15, 0.202)), B + Vector((0, -0.172, 0.196))], [0.014, 0.01, 0.002], "claw", 5, steps=1), srgb("#3a2f28"), "bird_head")]
    for s, n in SIDES:
        parts.append(made(sphere("eye", 0.012, B + Vector((s * 0.038, -0.117, 0.222)), segments=6, rings=5, mat="nose"), srgb("#0c0a0a"), "bird_head"))
        wing = sphere("wing", 1.0, B + Vector((s * 0.072, 0.03, 0.125)), (0.016, 0.1, 0.05), 8, 6, "skin", (math.radians(-12), 0, s * 0.12))
        parts.append(made(wing, shaded(srgb("#4a3c2a"), srgb("#7a6648")), f"bird_{n}"))
        leg = tube("leg", [B + Vector((s * 0.03, 0.0, 0.05)), B + Vector((s * 0.032, -0.012, 0.0)), B + Vector((s * 0.034, -0.045, 0.002))], 0.0065, 4, "claw")
        parts.append(made(leg, srgb("#5a4030"), "bird"))
    bones = {"bird": (B, "root"), "bird_head": (B + Vector((0, -0.05, 0.17)), "bird")}
    for s, n in SIDES:
        bones[f"bird_{n}"] = (B + Vector((s * 0.06, -0.03, 0.15)), "bird")
    return parts, bones


def pytlik():
    """Small and round, with a kind heart. He would rather have a camera."""
    ARM, ELBOW, WRIST = Vector((0.47, 0.03, 2.14)), Vector((0.79, 0.05, 1.74)), Vector((0.96, 0.0, 1.32))
    HIP, KNEE, FOOT = Vector((0.27, 0.02, 0.98)), Vector((0.31, 0.0, 0.63)), Vector((0.32, 0.07, 0.24))
    EYE, R = Vector((0.105, -0.274, 2.955)), (0.073, 0.081, 0.081)
    HAT = Vector((0, 0.03, 3.13))
    SACK = Vector((-0.6, 0.46, 2.3))
    bones = {
        "root": ((0, 0, 0), None), "hips": ((0, 0.02, 1.05), "root"), "spine": ((0, 0.0, 1.38), "hips"), "chest": ((0, 0.0, 1.8), "spine"),
        "neck": ((0, 0.03, 2.3), "chest"), "head": ((0, 0.03, 2.45), "neck"), "jaw": ((0, -0.08, 2.72), "head"), "nose": ((0, -0.36, 2.88), "head"), "mouth": ((0, -0.385, 2.69), "jaw"),
        "glasses": ((0, -0.4, 2.94), "head"), "hat": (HAT, "head"), "strap": ((0, 0, 2.1), "chest"), "sack": (SACK, "root"), "sack2": (SACK + Vector((-0.06, 0.2, -0.55)), "sack"), "smile": ((0, -0.38, 2.69), "jaw"),
        "skirt": ((0, 0.4, 1.12), "hips"), "snare": ((0, 0, 2.2), "chest"),
    }
    for s, n in SIDES:
        side = lambda v, s=s: Vector((s * v[0], v[1], v[2]))  # noqa: E731
        bones |= {
            f"arm_{n}": (side(ARM), "chest"), f"elbow_{n}": (side(ELBOW), f"arm_{n}"), f"fore_{n}": (side(ELBOW), f"arm_{n}"),
            f"thigh_{n}": (side(HIP), "hips"), f"knee_{n}": (side(KNEE), f"thigh_{n}"), f"shin_{n}": (side(KNEE), f"thigh_{n}"), f"foot_{n}": (side(FOOT), f"shin_{n}"), f"toe_{n}": (side((0.34, -0.22, 0.06)), f"foot_{n}"),
            f"skirt_{n}": (side((0.4, -0.35, 1.12)), "hips"), f"muff_{n}": (side((0.4, 0.05, 3.12)), "head"),
            f"lid_{n}": (side(EYE), "head"), f"low_{n}": (side(EYE), "head"), f"brow_{n}": (side((0.125, -0.32, 3.09)), "head"),
        }
    bones |= hand_bones(WRIST, 1.12)
    parts = []

    # ---- rubber boots and a bit of trousers
    clay = Clay(0.06)
    clay.oval((0, -0.27, 0.15), (0.165, 0.2, 0.155), "toe_l").rod((0, -0.2, 0.15), (0, 0.05, 0.22), 0.15, 0.145, "foot_l", 0.08).oval((0, 0.1, 0.14), (0.135, 0.145, 0.15), "foot_l")
    clay.rod((0, 0.06, 0.24), (0, 0.045, 0.6), 0.142, 0.182, "shin_l")
    clay.oval((0, 0.045, 0.74), (0.165, 0.165, 0.13), cut=True, melt=0.015)
    boot_ = clay.mesh("wellie", 0.024, 460, "rubber", 5)
    for v in boot_.data.vertices:
        v.co.z = max(v.co.z, 0.07)
    green, green_d = srgb("#44502c"), srgb("#1d2412")
    paint(boot_, lambda p, n, m: mix(mix(green_d, green, 0.65 + 0.35 * n.z), srgb("#6b5a40"), 0.55 * smoothstep(0.2, 0.08, p.z) * smoothstep(-0.2, 0.5, fbm(p, 2, 5.0, 4))))
    tie(boot_, clay.weights([v.co for v in boot_.data.vertices], 0.07, False))
    rim = made(tube("rim", [(math.sin(a) * 0.19, 0.045 - math.cos(a) * 0.19, 0.645) for a in [i / 14 * 2 * math.pi for i in range(15)]], 0.017, 5, "rubber", cap=False), shaded(green_d, green, 0.7), "shin_l")
    under = made(sole(1.24, 1.06), lambda p, n, m: mix(srgb("#1d130c"), srgb("#4a3220"), 0.5 + 0.5 * n.z))
    tie(under, lambda p: {"toe_l": smoothstep(-0.15, -0.26, p.y), "foot_l": 1 - smoothstep(-0.15, -0.26, p.y)})
    wellie = [boot_, rim, under]
    for o in wellie:
        o.matrix_basis = Matrix.LocRotScale(Vector((0.32, 0, 0)), Euler((0, 0, math.radians(13))), None)
        bake_transform(o)
    dun, dun_d = srgb("#4f4634"), srgb("#241f16")
    leg_r = profile((1.15, 0.3), (0.95, 0.265), (0.78, 0.24), (0.69, 0.225), (0.62, 0.165))
    leg = hose("trousers", [(0.2, 0.0, 1.15), (0.27, 0.01, 0.95), (0.31, 0.02, 0.76), (0.325, 0.03, 0.62)], lambda v, a: leg_r(1.15 - 0.53 * v)[0] + 0.014 * math.sin(a * 6) * smoothstep(0.5, 0.9, v), "cloth", 12, 6)
    made(leg, shaded(dun_d, dun, 0.65))
    tie(leg, steps_of((1.05, "hips"), (0.85, "thigh_l"), (0.66, "knee_l"), (0.6, "shin_l")))
    parts += both(leg, *wellie)

    # ---- the raincoat, a size too large
    body = profile((2.4, 0.25, 0.25, 0.03), (2.3, 0.44, 0.35, 0.03), (2.16, 0.56, 0.45, 0.01), (1.95, 0.63, 0.54, -0.02), (1.65, 0.7, 0.62, -0.05), (1.3, 0.77, 0.69, -0.05), (1.0, 0.82, 0.74, -0.03), (0.76, 0.875, 0.79, 0.0))
    front = profile((2.4, 40), (2.2, 26), (1.9, 15), (1.5, 11), (1.2, 11), (0.95, 14), (0.76, 19))

    def coat(u, v):
        z = 2.38 - 1.62 * v
        a0 = front(z)[0]
        a = a0 + (180.5 - a0) * u
        folds = (0.028 * math.sin(math.radians(a * 7 + 40)) + 0.016 * math.sin(math.radians(a * 13))) * smoothstep(1.7, 0.9, z)
        pull = 0.012 * math.sin(z * 26 + a * 0.06) * math.exp(-(((z - 1.95) / 0.2) ** 2)) * smoothstep(20, 60, a)
        return around(body, a, z + 0.02 * math.sin(math.radians(a * 3)) * v, folds + pull)

    waxed = lambda p, n, m: mix(OLIVE_D, OLIVE, 0.68 + 0.3 * n.z + 0.1 * smoothstep(1.0, 2.2, p.z))  # noqa: E731
    trunk = steps_of((2.05, "chest"), (1.75, "chest"), (1.45, "spine"), (1.18, "hips"), (0.5, "hips"))

    def hung(p):
        w = dict(trunk(p))
        low = smoothstep(1.16, 0.86, p.z)
        if low <= 0:
            return w
        a = math.degrees(math.atan2(p.x, -p.y))
        back = smoothstep(70, 125, abs(a))
        left = smoothstep(-24, 24, a)
        return {k: x * (1 - low) for k, x in w.items()} | {"skirt": low * back, "skirt_l": low * (1 - back) * left, "skirt_r": low * (1 - back) * (1 - left)}

    half = tie(made(sheet("coat", coat, 15, 14, "wax", hem=0.03, hems="lb"), waxed), hung)
    seam = tie(made(sheet("hem", lambda u, v: coat(u, 0.945 + 0.012 * v) + (coat(u, 0.95) - Vector((0, 0, 0.8))).normalized() * 0.004, 15, 1, "cloth"), srgb("#4c4228")), hung)

    def pocket(u, v):
        a = 46 + 36 * u
        return around(body, a, 1.42 - 0.36 * v + 0.02 * math.sin(math.pi * u) * v, 0.022 + 0.012 * math.sin(math.pi * u) * math.sin(math.pi * v))

    def pocket_lid(u, v):
        return around(body, 45 + 38 * u, 1.46 - (0.11 + 0.03 * math.sin(math.pi * u)) * v, 0.046 + 0.006 * v)

    pouch = [tie(made(sheet("pocket", pocket, 5, 3, "wax", hem=0.024, hems="lrb"), waxed), hung), tie(made(sheet("lid", pocket_lid, 5, 1, "wax", hem=0.018, hems="lrb"), waxed), hung)]
    stud = tie(button(around(body, 64, 1.36, 0.054), around(body, 64, 1.36, 1) - around(body, 64, 1.36), 0.026, "gold", "#8a5a2a"), hung)
    knobs = [tie(button(around(body, front(z)[0] + 6, z, 0.008), around(body, front(z)[0] + 6, z, 1) - around(body, front(z)[0] + 6, z), 0.05, colour="#7a4a2c"), hung) for z in (1.95, 1.63)]
    parts += both(half, seam, *pouch, stud) + [mirror(o) for o in knobs]
    for o in knobs:
        bpy.data.objects.remove(o)

    def collar(u, v):
        out, z = [(0.0, 2.3), (0.0, 2.39), (0.035, 2.415), (0.1, 2.36), (0.165, 2.245)][int(round(v * 4))]
        a = 30 + 151 * u
        return around(profile((2.2, 0.29, 0.28, 0.03), (2.5, 0.27, 0.26, 0.03)), a, z - 0.05 * smoothstep(0.4, 0.0, u) - 0.05 * smoothstep(0.3, 0.0, u) * smoothstep(0.7, 1, v), out * (1.05 - 0.25 * smoothstep(0.4, 1.0, u)))

    parts += both(made(sheet("collar", collar, 7, 4, "leather", hem=0.018, hems="b"), shaded(srgb("#40241a"), srgb("#7a4a34"), 0.55), "chest"))

    # ---- thick sleeves
    thick = profile((0.0, 0.2), (0.2, 0.225), (0.5, 0.205), (0.75, 0.185), (1.0, 0.18))
    way = [(0.26, 0.03, 2.13), (0.44, 0.03, 2.14), (0.63, 0.04, 1.96), (0.79, 0.05, 1.74), (0.89, 0.035, 1.55), (0.945, 0.01, 1.37)]
    long = [curve(way, i / 40) for i in range(41)]

    def sleeve(v, a):
        return thick(v)[0] + 0.014 * math.sin(v * 38 + math.sin(a) * 1.5) * math.exp(-(((v - 0.6) / 0.16) ** 2)) + 0.007 * math.sin(v * 21 + a * 3)

    def arm_of(p):
        t = min(range(41), key=lambda i: (long[i] - p).length) / 40
        return steps_along(t, (0.04, "chest"), (0.24, "arm_l"), (0.48, "arm_l"), (0.6, "elbow_l"), (0.73, "fore_l"))

    arm = tie(made(hose("sleeve", way, sleeve, "wax", 12, 16, 0.02, "b"), waxed), arm_of)
    turned = made(hose("turned", [(0.915, 0.02, 1.47), (0.937, 0.013, 1.4), (0.955, 0.004, 1.33)], lambda v, a: 0.196 + 0.01 * v, "wax", 12, 2, 0.022, "tb"), waxed, "fore_l")
    knit = made(hose("cuff", [(0.9, 0.03, 1.52), (0.93, 0.018, 1.42), (0.956, 0.002, 1.32), (0.962, 0.0, 1.275)], lambda v, a: 0.118 - 0.03 * v**2, "knit", 10, 3), shaded(srgb("#5e3c12"), srgb("#a8742c"), 0.7), "fore_l")
    parts += both(arm, turned, knit, hand(WRIST, 1.12))

    # ---- pullover, shirt
    wool, wool_d = srgb("#a8742c"), srgb("#5e3c12")
    parts.append(tie(made(sheet("pullover", lambda u, v: around(body, -46 + 92 * u, 2.3 - 0.17 * (1 - abs(u - 0.5) * 2) * (1 - v) - 1.3 * v, -0.035), 8, 9, "knit"), shaded(wool_d, wool, 0.7)), trunk))
    edge = [around(body, -40 + 80 * i / 12, 2.31 - 0.185 * (1 - abs(i / 6 - 1)), -0.026) for i in range(13)]
    parts.append(made(tube("edge", edge, 0.026, 6, "knit", cap=False), shaded(wool_d, srgb("#8a6a30"), 0.7), "chest"))
    parts.append(made(sheet("shirt", lambda u, v: around(body, -44 + 88 * u, 2.36 - 0.24 * v, -0.045), 8, 2, "shirt"), srgb("#b0a690"), "chest"))

    def wing(u, v):
        return around(profile((2.1, 0.33, 0.33, 0.02), (2.42, 0.27, 0.28, 0.02)), 5 + 52 * u + 9 * v * (1 - u), 2.385 - (0.17 * (1 - u) ** 0.8 + 0.06) * v, 0.012 + 0.03 * math.sin(math.pi * v * 0.6))

    parts += both(made(sheet("wing", wing, 5, 3, "shirt", hem=0.012, hems="lb"), srgb("#b8ae98"), "chest"))

    # ---- the head: cheeks first
    clay = Clay(0.09)
    clay.oval((0, 0.0, 2.97), (0.325, 0.325, 0.34), "head").oval((0, -0.02, 2.69), (0.41, 0.355, 0.33), "head").oval((0, -0.17, 2.48), (0.27, 0.215, 0.17), "jaw").rod((0, 0.03, 2.5), (0, 0.03, 2.22), 0.26, 0.25, "neck")
    for s, _ in SIDES:
        clay.oval((s * 0.205, -0.17, 2.71), (0.215, 0.19, 0.185), "head")
        clay.oval((s * EYE.x, -0.23, 3.065), (0.12, 0.09, 0.05), "head", melt=0.05)
        clay.oval((s * EYE.x, EYE.y, EYE.z), (0.072, 0.08, 0.08), cut=True, melt=0.015)
    big_nose(clay, (0, -0.33, 2.97), (0, -0.43, 2.865), 0.083, 0.9)
    skull = clay.mesh("face", 0.023, 1300, "skin")

    def face(p, n, m):
        q = mirrored(p)
        c = mix(SKIN_D, SKIN, 0.78 + 0.22 * n.z)
        rosy = max(0.6 * near(p, (0, -0.47, 2.85), 0.03, 0.14), 0.5 * near(q, (0.25, -0.3, 2.76), 0.02, 0.19))
        return mix(mix(c, ROSY, rosy), srgb("#8a4a3a"), 0.4 * smoothstep(0.125, 0.098, (q - EYE).length))

    paint(skull, face)
    tie(skull, clay.weights([v.co for v in skull.data.vertices], 0.07))
    parts += [skull, mouth((0, -0.378, 2.675), 0.125, 0.085, "mouth"), smile(skull, 2.675, 0.165, 0.055, 0.011)[0]]
    tone = shaded(SKIN_D, mix(SKIN, ROSY, 0.15), 0.6)
    lids = both(lid(EYE, R, "lid_l", tone), lid(EYE, R, "low_l", tone, False, grow=1.045))
    ginger, ginger_d = srgb("#a05a2c"), srgb("#4f2610")
    strand = shaded(ginger_d, ginger, 0.6)
    brow = made(drop([(0.045, -0.342, 3.085), (0.1, -0.35, 3.112), (0.165, -0.322, 3.095), (0.205, -0.28, 3.055)], [0.014, 0.021, 0.019, 0.006], "hair", 6, uv=True, steps=2), strand, "brow_l")
    parts += both(eyeball(EYE, R), brow)
    locks = Clay(0.03)
    for s, _ in SIDES:
        for x, y, z, r in ((0.325, -0.17, 3.02, 0.05), (0.362, -0.155, 2.95, 0.048), (0.352, -0.19, 2.89, 0.036), (0.392, -0.13, 2.87, 0.042)):
            locks.ball((s * x, y, z), r)
    for i in range(7):
        a = math.radians(125 + 110 * i / 6)
        locks.oval((math.sin(a) * 0.33, 0.02 - math.cos(a) * 0.34, 2.8 - 0.06 * (i % 2)), (0.095, 0.085, 0.13))
    locks.oval((0, 0.17, 2.98), (0.26, 0.2, 0.2))
    wig = made(locks.mesh("wig", 0.024, 420, "hair"), strand, "head")
    parts.append(uv_by(wig, lambda p: (math.atan2(p.x, p.y) * 0.4 + 0.03 * math.sin(p.z * 30), p.z)))

    # ---- round glasses that always slip
    wire = shaded(srgb("#4a4036"), srgb("#a89a84"), 0.5)
    for s in (1, -1):
        c = Vector((s * 0.126, -0.405, 2.945))
        ring = [c + Vector((math.cos(a) * 0.107, 0.045 * math.cos(a) * s * (1 if math.cos(a) * s > 0 else 0.2), math.sin(a) * 0.107)) for a in [i / 16 * 2 * math.pi for i in range(17)]]
        parts.append(made(tube("rim", ring, 0.0068, 4, "metal", cap=False), wire, "glasses"))
        parts.append(made(tube("temple", [c + Vector((s * 0.107, 0.045, 0.01)), c + Vector((s * 0.19, 0.12, 0.025)), c + Vector((s * 0.255, 0.33, 0.03))], 0.006, 4, "metal"), wire, "glasses"))
    parts.append(made(tube("bridge", [(-0.02, -0.41, 2.955), (0.0, -0.425, 2.972), (0.02, -0.41, 2.955)], 0.008, 4, "metal"), wire, "glasses"))

    # ---- the cap with its warm flaps
    crown = profile((0.0, 0.365, -0.03), (0.2, 0.405, 0.05), (0.45, 0.425, 0.135), (0.66, 0.37, 0.205), (0.84, 0.23, 0.245), (1.0, 0.0, 0.255))

    def cap(u, v):
        a = turn_of(u)
        r, z = crown(v)
        x, y = math.sin(a) * r, -math.cos(a) * r * 1.06
        pull_ = smoothstep(0.15, 0.7, v)
        return x * (1 + 0.02 * math.sin(a * 8) * (1 - v)), y - 0.085 * pull_, z - 0.07 * pull_ * smoothstep(0.1, -0.35, y) - 0.05 * smoothstep(0.0, 0.4, y)

    turn_of = lambda u: u * 2 * math.pi  # noqa: E731

    def peak(u, v):
        a = math.radians(-66 + 132 * u)
        r = 0.36 + (0.175 * math.cos(a * 0.95) ** 1.2) * v
        return math.sin(a) * r * 0.98, -math.cos(a) * r * 1.08 - 0.02, -0.005 - 0.085 * v**1.3 - 0.03 * math.sin(a) ** 2

    checked = shaded(srgb("#2c2a22"), srgb("#665e4a"), 0.6)
    lie = Matrix.LocRotScale(HAT, Euler((math.radians(-13), math.radians(-5), 0)), None)
    top = [
        made(sheet("cap", cap, 22, 9, "plaid", True, hem=0.02, hems="t", look=(0, 0, 1)), checked),
        made(sheet("peak", peak, 12, 3, "plaid", hem=0.026, hems="b", look=(0, 0, 1)), checked),
        made(sphere("knob", 0.032, (0, -0.085, 0.255), (1, 1, 0.6), 8, 6, "plaid"), checked),
    ]
    uv_by(top[0], lambda p: (p.x + 0.5 * p.z, p.y + 0.8 * p.z))
    under_peak = made(sheet("lining", lambda u, v: Vector(peak(u, v * 0.96)) - Vector((0, 0, 0.022)), 10, 2, "leather", look=(0, 0, -1)), srgb("#3a2a1e"))
    for o in (*top, under_peak):
        o.matrix_basis = lie
        bake_transform(o)
        tie(o, "hat")
    parts += [*top, under_peak]
    cheek = profile((3.2, 0.4, 0.42, 0.02), (3.0, 0.425, 0.42, 0.02), (2.8, 0.455, 0.42, 0.01), (2.5, 0.465, 0.4, 0.0))

    def muff(u, v, out=0.05):
        """Hangs down from the cap over his ear and his cheek."""
        wide = 37 * (1 - v**3.2) ** 0.55 * (1 - 0.12 * v)
        return around(cheek, 92 + (u * 2 - 1) * wide, 3.17 - 0.6 * v - 0.035 * (u * 2 - 1) ** 2 * (1 - v), out + 0.012 * math.sin(math.pi * v))

    outer = made(sheet("muff", muff, 6, 7, "plaid", look=(1, 0, 0)), checked, "muff_l")
    edge = [muff(0, v, 0.028) for v in (0.12, 0.35, 0.55, 0.72, 0.86, 0.95)] + [muff(0.5, 1.0, 0.028)] + [muff(1, v, 0.028) for v in (0.95, 0.86, 0.72, 0.55, 0.35, 0.12)]
    wool_ = shaded(srgb("#b09a7c"), srgb("#eadcc0"), 0.6)
    trim = made(tube("trim", [curve(edge, i / 20) for i in range(21)], 0.036, 6, "fur"), wool_, "muff_l")
    warm = made(sheet("warm", lambda u, v: muff(u, v * 0.97, 0.018), 5, 5, "fur", look=(-1, 0, 0)), wool_, "muff_l")
    for o in (trim, warm):
        set_hair(o, 0.62)
    parts += both(outer, trim, warm)

    # ---- the sack, and the strap by which he carries it
    bag = Clay(0.16)
    N = SACK
    bag.oval(N + Vector((-0.1, 0.33, -0.62)), (0.55, 0.44, 0.6), "sack2").oval(N + Vector((-0.04, 0.17, -0.27)), (0.36, 0.28, 0.34), "sack").rod(N + Vector((-0.02, 0.06, -0.12)), N + Vector((0, 0.0, 0.03)), 0.17, 0.1, "sack", 0.12)
    bag.oval(N + Vector((0.0, -0.02, 0.13)), (0.17, 0.14, 0.07), "sack", melt=0.05).oval(N + Vector((-0.42, 0.2, -0.75)), (0.24, 0.24, 0.3), "sack2").oval(N + Vector((0.22, 0.35, -0.85)), (0.27, 0.26, 0.28), "sack2")
    full = bag.mesh("sack", 0.032, 700, "sack", 5)
    for v in full.data.vertices:
        # Folds that run to the cord.
        d = v.co - N
        a = math.atan2(d.x + 0.05, d.y - 0.12)
        v.co += v.normal * 0.022 * math.sin(a * 11) * smoothstep(-0.6, -0.1, d.z) * smoothstep(0.02, -0.06, d.z)
    full.data.update()
    paint(full, lambda p, n, m: mix(JUTE_D, JUTE, 0.62 + 0.35 * n.z + 0.15 * smoothstep(N.z - 1.1, N.z - 0.3, p.z)))
    uv_by(full, lambda p: (math.atan2(p.x - N.x + 0.08, p.y - N.y - 0.25) * 0.5, p.z))
    tie(full, bag.weights([v.co for v in full.data.vertices], 0.14, False))
    cord = [N + Vector((math.sin(a) * 0.118, math.cos(a) * 0.112, 0.03 + 0.012 * math.sin(3 * a))) for a in [i / 12 * 2 * math.pi for i in range(13)]]
    hemp = shaded(srgb("#6a5232"), srgb("#c0a272"), 0.6)
    parts += [full, made(tube("cord", cord, 0.03, 6, "cloth", cap=False), hemp, "sack")]
    skin = BVHTree.FromObject(full, bpy.context.evaluated_depsgraph_get())
    P = N + Vector((-0.75, 0.28, -0.6))

    def patch(u, v, out=0.02):
        q, n, _, _ = skin.find_nearest(P + Vector((0, (u - 0.5) * 0.24, (0.5 - v) * 0.36)))
        return q + n * out

    leather = shaded(LEATHER_D, srgb("#6a4028"), 0.65)
    parts.append(made(sheet("patch", patch, 4, 5, "leather", hem=0.02, hems="tblr", look=(-1, 0, 0)), leather, "sack2"))
    ring = [patch(0.5 + 0.34 * x, 0.55 + 0.17 * z, 0.05) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]
    parts.append(made(tube("buckle", ring, 0.013, 5, "gold"), shaded(BRASS_D, BRASS_L), "sack2"))
    path = [(-150, 2.27, 0.05), (-126, 2.34, 0.04), (-94, 2.36, 0.04), (-60, 2.3, 0.045), (-40, 2.1, 0.045), (-44, 1.86, 0.045), (-66, 1.62, 0.04), (-96, 1.45, 0.05), (-128, 1.38, 0.07)]
    line = [around(body, a, z, out) for a, z, out in path]
    ups = [around(body, a, z, 1.0) - around(body, a, z) + Vector((0, 0, 0.9 if z > 2.28 else 0.1)) for a, z, _ in path]
    parts.append(made(ribbon("strap", line, ups, 0.15, 0.045, "leather", 18, 6), shaded(srgb("#3c2416"), srgb("#7a5034"), 0.6), "strap"))

    lamp, more = lantern((1.3, 0, 1.0))
    bones |= more
    bird, more = robin((1.3, -0.5, 0.2))
    bones |= more
    cage = snare(profile((3.5, 0.03, 0.03, 0.0), (3.45, 0.25, 0.27, -0.02), (3.25, 0.48, 0.5, -0.03), (2.8, 0.6, 0.58, -0.03), (2.3, 0.74, 0.66, -0.03), (1.8, 0.92, 0.82, -0.03), (1.2, 1.0, 0.92, -0.03)), 3.5, 1.25)
    return figure("pytlik", bones, [parts, lids, lamp, bird, cage], dict(strength=0.55, distance=0.5, samples=22, ground=False, skip=("glow", "window", "eye", "net")))


# --------------------------------------------------------------------------------- Veverkolap

KHAKI, KHAKI_D = srgb("#7f844c"), srgb("#454a28")
OCHRE, OCHRE_D = srgb("#c18a2a"), srgb("#6c4812")
IRON, IRON_D = srgb("#5c6068"), srgb("#202329")
WINE, WINE_D = srgb("#7e2a30"), srgb("#380e15")
OAK, OAK_D = srgb("#94643a"), srgb("#452816")


def facing(obj, at, look=(0, -1, 0)):
    """Turns something that was made along the Z axis so that it looks that way."""
    obj.matrix_basis = Matrix.LocRotScale(Vector(at), Vector((0, 0, 1)).rotation_difference(Vector(look)), None)
    return bake_transform(obj)


def board(size, at, bone, turn=(0, 0, 0), tone=None, mat="wood", bevel=0.02):
    """A board with worn edges; its grain runs along the longest side."""
    o = cube("board", size, bevel=bevel, segments=1, mat=mat)
    long = max(range(3), key=lambda i: size[i])
    a, b = [i for i in range(3) if i != long]
    uv_by(o, lambda p: (p[a] + p[b] * 0.7, p[long]))
    o.matrix_basis = Matrix.LocRotScale(Vector(at), Euler([math.radians(x) for x in turn]), None)
    bake_transform(o)
    low, high = tone or (OAK_D, OAK)
    return made(o, shaded(low, high, 0.6), bone)


def stud(at, look, size, bone, tone=(BRASS_D, BRASS_L), mat="gold"):
    return made(facing(lathe("stud", [(0.0, 0.7 * size), (0.75 * size, 0.45 * size), (size, 0.0)], 5, mat), at, look), shaded(*tone), bone)


def coil(a, b, radius, turns, wire, mat="metal", steps=9, sides=4):
    """A spring from `a` to `b`."""
    a, b = Vector(a), Vector(b)
    q = Vector((0, 0, 1)).rotation_difference(b - a)
    n = round(turns * steps)
    line = [a.lerp(b, i / n) + q @ Vector((math.cos(i / steps * 2 * math.pi), math.sin(i / steps * 2 * math.pi), 0)) * radius for i in range(n + 1)]
    return tube("coil", line, wire, sides, mat)


def gauge(at, look, bone, needle):
    """A dial with a needle that has gone mad."""
    parts = [
        made(facing(lathe("rim", [(0.13, -0.05), (0.165, -0.04), (0.165, 0.02), (0.14, 0.035), (0.125, 0.012)], 14, "gold"), at, look), shaded(BRASS_D, BRASS_L), bone),
        made(facing(lathe("dial", [(0.0, 0.01), (0.09, 0.01), (0.092, 0.01), (0.13, 0.01)], 14, "paint"), at, look), lambda p, n, m: mix(srgb("#efe4c8"), srgb("#c8402a"), smoothstep(0.088, 0.094, (p - Vector(at)).length) * smoothstep(0.02, 0.04, p.x - at[0])), bone),
    ]
    tip = drop([(0, -0.03, 0.02), (0, 0.04, 0.022), (0, 0.105, 0.02)], [0.014, 0.011, 0.002], "metal", 4, steps=1)
    parts.append(made(facing(tip, at, look), srgb("#1c1512"), needle))
    return parts


def machine():
    """The Veverkolap: half sledge, half locomotive, and all of it from the scrap yard."""
    DRUM, FAT = Vector((0, 0, 1.95)), 0.96
    HUB, AXLE = Vector((1.95, -1.05, 2.22)), Vector((1.5, 1.35, 1.12))
    MOUTH, EYE_ = Vector((0, -2.78, 1.5)), Vector((0, -1.62, 3.32))
    bones = {
        "root": ((0, 0, 0), None), "frame": ((0, 0, 0.9), "root"), "boiler": ((0, 0, 1.2), "frame"),
        "neck1": ((0, -1.4, 1.75), "boiler"), "neck2": ((0, -1.88, 1.5), "neck1"), "neck3": ((0, -2.35, 1.42), "neck2"), "horn": (MOUTH, "neck3"),
        "stalk": ((0, -1.05, 2.78), "boiler"), "lamp": (EYE_, "stalk"), "lamp_lid": (EYE_, "lamp"),
        "chimney1": ((-0.62, 1.0, 2.62), "boiler"), "chimney2": ((-0.7, 1.08, 4.0), "chimney1"), "potlid": ((-1.12, 1.3, 5.5), "chimney2"),
        "chair": ((0, 0.25, 3.4), "boiler"), "lever_l": ((0.36, -0.6, 2.95), "boiler"), "lever_r": ((-0.36, -0.6, 2.95), "boiler"),
        "pump_a": ((0.55, 1.05, 2.8), "boiler"), "pump_b": ((0.55, 1.05, 2.8), "boiler"), "plate": ((-0.62, -0.35, 2.69), "boiler"), "door": ((0.36, 1.4, 1.9), "boiler"),
        "needle_a": ((0.4, -1.06, 3.12), "boiler"), "needle_b": ((-0.4, -1.06, 3.12), "boiler"),
        "clock": ((0.74, -0.86, 2.6), "boiler"), "hatch": ((0.655, -1.09, 2.9), "clock"), "spiral": ((0.74, -1.0, 2.86), "clock"), "cuckoo": ((0.74, -1.02, 2.86), "clock"),
        "coil_a": ((-0.34, -0.55, 2.8), "boiler"), "coil_b": ((0.9, 0.45, 2.3), "boiler"),
    }
    for s, n in SIDES:
        bones |= {f"runner_{n}": ((s * 1.12, -1.1, 0.85), "frame"), f"wheel_{n}": ((s * AXLE.x, AXLE.y, AXLE.z), "frame"), f"arms_{n}": ((s * HUB.x, HUB.y, HUB.z), "boiler")}
    rng = random.Random(12)
    body, wheels, sails, extra = [], [], [], []
    brass, iron, khaki, ochre = shaded(BRASS_D, BRASS_L, 0.5), shaded(IRON_D, IRON, 0.55), shaded(KHAKI_D, KHAKI, 0.62), shaded(OCHRE_D, OCHRE, 0.62)

    def on_drum(a, y, out=0.0):
        """A place on the boiler: `a` in degrees from the top to his left."""
        t = math.radians(a)
        return DRUM + Vector((math.sin(t) * (FAT + out), y, math.cos(t) * (FAT + out)))

    # ---- the frame: beams, planks, runners
    for s in (1, -1):
        body.append(board((0.24, 4.3, 0.28), (s * 0.86, 0.1, 0.92), "frame", (0.6 * s, 0, 0.9 * s)))
        body.append(board((0.06, 2.1, 0.36), (s * 1.04, -0.92, 0.98), "frame", (0, 0, 0), (OCHRE_D, OCHRE), "paint"))
        for y in (-1.85, 0.0):
            body.append(stud((s * 1.07, y, 0.98), (s, 0, 0), 0.045, "frame"))
    for y in (-1.95, -1.05, 0.15, 1.15, 2.05):
        k = rng.random()
        body.append(board((2.35 + 0.2 * k, 0.4, 0.09), (0.05 * (k - 0.5), y, 1.1), "frame", (0, 0, 5 * (k - 0.5)), (OAK_D, mix(OAK, srgb("#b08858"), k))))
    for y in (-0.85, 0.85):
        body.append(board((1.5, 0.22, 0.42), (0, y, 1.24), "frame", (0, 0, 2)))
    for s, n in SIDES:
        way = [(0.95, 0.12), (0.0, 0.1), (-1.2, 0.1), (-2.2, 0.16), (-2.85, 0.44), (-3.12, 0.9), (-2.95, 1.3), (-2.62, 1.36)]
        ups = [(0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0.15, 1), (0, 0.6, 0.8), (0, 1, 0.1), (0, 0.6, -0.7), (0, 0, -1)]
        body.append(made(ribbon("runner", [(s * 1.12, y, z + 0.07) for y, z in way], ups, 0.2, 0.15, "wood", 20, 6), shaded(OAK_D, OAK, 0.6), f"runner_{n}"))
        body.append(made(ribbon("shoe", [(s * 1.12, y, z) for y, z in way[:6]], ups[:6], 0.17, 0.05, "metal", 14, 4), iron, f"runner_{n}"))
        for (y0, z0), (y1, z1) in (((-2.0, 0.2), (-1.6, 0.86)), ((-1.0, 0.18), (-1.35, 0.86)), ((-0.75, 0.18), (-0.3, 0.86)), ((0.6, 0.18), (0.15, 0.86))):
            body.append(made(tube("strut", [(s * 1.12, y0, z0), (s * 1.0, y1, z1)], 0.042, 6, "metal", cap=False), iron, f"runner_{n}"))

    # ---- the name on both sides
    for s in (1, -1):
        letters = bpy.data.curves.new("name", "FONT")
        letters.body, letters.size, letters.extrude, letters.resolution_u, letters.align_x, letters.align_y = "VEVERKOLAP", 0.27, 0.008, 1, "CENTER", "CENTER"
        o = link(bpy.data.objects.new("name", letters))
        activate(o)
        bpy.ops.object.convert(target="MESH")
        o = bpy.context.view_layer.objects.active
        o.data.materials.clear()
        o.data.materials.append(material("paint"))
        o.matrix_basis = Matrix.LocRotScale(Vector((s * 1.076, -0.92, 0.985)), Euler((math.radians(90), 0, math.radians(90 * s))), Vector((1.02, 1.05, 1)))
        bake_transform(o)
        body.append(made(o, srgb("#33371d"), "frame"))

    # ---- the boiler
    drum = lathe("drum", [(0.0, 1.5), (0.4, 1.47), (0.7, 1.38), (0.88, 1.2), (0.945, 1.0), (0.965, 0.4), (0.965, -0.4), (0.945, -1.0), (0.89, -1.22), (0.74, -1.36), (0.0, -1.4)], 26, "paint", 0.02, 3)
    facing(drum, DRUM)
    body.append(made(drum, lambda p, n, m: mix(khaki(p, n, m), ochre(p, n, m), smoothstep(-1.08, -1.12, p.y)), "boiler"))
    for y in (-1.02, -0.1, 0.8):
        body.append(made(facing(lathe("hoop", [(0.94, -0.055), (0.995, -0.05), (0.995, 0.05), (0.94, 0.055)], 24, "gold"), DRUM + Vector((0, y, 0))), brass, "boiler"))
        for a in (-112, -76, -40, 40, 76, 112):
            body.append(stud(on_drum(a, y, 0.03), on_drum(a, y, 1) - on_drum(a, y), 0.034, "boiler", (IRON_D, IRON), "metal"))

    def patch(a, y, wide, long, mat, tone, bone, lift=0.012):
        """A piece of something else, riveted over a hole."""
        o = sheet("patch", lambda u, v: on_drum(a + (u - 0.5) * wide, y + (v - 0.5) * long * (1 + 0.1 * math.sin(u * 3)), lift), 4, 2, mat, hem=0.025, hems="tblr")
        nails = [stud(on_drum(a + i * wide * 0.4, y + j * long * 0.38, lift), on_drum(a, y, 1) - on_drum(a, y), 0.03, bone) for i in (-1, 1) for j in (-1, 1)]
        return [made(o, tone, bone), *nails]

    body += patch(62, 0.35, 34, 0.56, "metal", shaded(srgb("#4a2f24"), srgb("#a8684a"), 0.6), "boiler")
    body += patch(-80, 0.32, 30, 0.5, "paint", shaded(srgb("#223a4a"), srgb("#4a7486"), 0.6), "boiler")
    body += patch(-32, -0.55, 26, 0.6, "paint", shaded(srgb("#5a1c1a"), srgb("#a83a2e"), 0.6), "plate", 0.02)
    body.append(made(sheet("hole", lambda u, v: on_drum(-32 + (u - 0.5) * 20, -0.55 + (v - 0.5) * 0.44, 0.005), 3, 1, "mouth"), srgb("#0c0806"), "boiler"))

    # ---- the fire door at the back
    B = Vector((0, 1.4, 1.9))
    body.append(made(facing(lathe("fire", [(0.0, 0.0), (0.3, 0.0)], 16, "glow"), B, (0, 1, 0)), srgb("#ff8a2a"), "boiler"))
    body.append(made(facing(lathe("sill", [(0.3, -0.03), (0.42, -0.02), (0.42, 0.05), (0.31, 0.06)], 16, "metal"), B, (0, 1, 0)), iron, "boiler"))
    for k in (-1, 0, 1):
        body.append(made(tube("bar", [B + Vector((-0.31, 0.055, 0.15 * k)), B + Vector((0.31, 0.055, 0.15 * k))], 0.042, 5, "metal"), iron, "door"))
    body.append(made(facing(lathe("ring", [(0.27, 0.03), (0.35, 0.035), (0.35, 0.09), (0.27, 0.085)], 16, "metal"), B, (0, 1, 0)), iron, "door"))
    body.append(made(sphere("latch", 0.05, B + Vector((-0.38, 0.09, 0)), segments=8, rings=6, mat="gold"), brass, "door"))

    # ---- the trunk: leather bellows that end in a gramophone horn
    way = [(0, -1.38, 1.78), (0, -1.65, 1.6), (0, -1.95, 1.48), (0, -2.35, 1.42), (0, -2.8, 1.5)]
    folds = 9
    line = [curve(way, i / (2 * folds)) for i in range(2 * folds + 1)]
    neck = tube("neck", line, [0.43 - 0.012 * (i // 2) if i % 2 else 0.31 - 0.006 * i for i in range(2 * folds + 1)], 14, "leather", cap=False)
    uv_by(neck, lambda p: (math.atan2(p.x, p.z - 1.5) * 0.4, p.y))
    made(shade_smooth(neck, 40), lambda p, n, m: mix(srgb("#2c1710"), srgb("#8a5232"), 0.2 + 0.8 * smoothstep(0.3, 0.42, min((p - c).length for c in line))))
    body.append(tie(neck, lambda p: steps_along(-p.y, (1.42, "boiler"), (1.62, "neck1"), (1.98, "neck2"), (2.4, "neck3"), (2.76, "horn"))))
    for at, bone, r in ((way[0], "boiler", 0.46), (line[9], "neck2", 0.4), (way[-1], "horn", 0.36)):
        i = min(range(len(line)), key=lambda k: (line[k] - Vector(at)).length)
        look = line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]
        body.append(made(facing(lathe("collar", [(r - 0.06, -0.05), (r + 0.02, -0.045), (r + 0.02, 0.045), (r - 0.06, 0.05)], 18, "gold"), at, look), brass, bone))
    out = Vector((0, -1, 0.16)).normalized()
    petals = 8

    def bell(u, v, grow=0.0):
        a = u * 2 * math.pi
        r = 0.27 + 0.2 * v + 0.72 * v**3.1 + grow
        r *= 1 + 0.055 * v * v * math.cos(a * petals)
        return Vector((math.sin(a) * r, math.cos(a) * r, 1.42 * v - 0.1 * v**5 * (1 - math.cos(a * petals)) * 0.5))

    outside = made(sheet("bell", lambda u, v: bell(u, v, 0.012), 32, 5, "paint", True), lambda p, n, m: mix(OCHRE_D, OCHRE, 0.5 + 0.5 * smoothstep(0.0, 1.2, p.z) + 0.12 * math.cos(math.atan2(p.x, p.y) * petals)), "horn")
    inside = made(sheet("throat", bell, 32, 5, "paint", True, look=(0, 0, 1)), lambda p, n, m: mix(srgb("#1a0608"), WINE, smoothstep(0.15, 1.25, p.z)), "horn")
    for o in (inside,):
        # Its inner side is what one sees.
        if sum(q.area * q.normal.dot(Vector((-q.center.x, -q.center.y, 0.3))) for q in o.data.polygons) < 0:
            o.data.flip_normals()
    rim = made(tube("rim", [bell(i / 32, 1.0) for i in range(33)], 0.036, 5, "gold", cap=False), brass, "horn")
    for o in (outside, inside, rim):
        body.append(facing(o, MOUTH, out))

    # ---- the lamp that looks like an eye
    body.append(made(drop([(0, -1.0, 2.72), (0, -1.02, 3.0), (0, -1.12, 3.24), (0, -1.36, 3.32)], [0.085, 0.07, 0.065, 0.08], "gold", 8, steps=2), brass))
    tie(body[-1], lambda p: {"lamp": smoothstep(3.0, 3.24, p.z), "stalk": 1 - smoothstep(3.0, 3.24, p.z)})
    front = Vector((0, -1, 0.04))
    body.append(made(facing(lathe("housing", [(0.0, -0.4), (0.18, -0.37), (0.33, -0.26), (0.41, -0.1), (0.43, 0.02)], 20, "paint"), EYE_, front), khaki, "lamp"))
    body.append(made(facing(lathe("bezel", [(0.4, -0.04), (0.47, -0.03), (0.48, 0.04), (0.42, 0.075), (0.385, 0.05)], 20, "gold"), EYE_, front), brass, "lamp"))
    lens = facing(lathe("lens", [(0.0, 0.17), (0.1, 0.168), (0.102, 0.167), (0.15, 0.155), (0.152, 0.154), (0.255, 0.118), (0.257, 0.117), (0.29, 0.1), (0.292, 0.099), (0.4, 0.03)], 16, "window"), EYE_, front)

    def iris(p, n, m):
        r = math.hypot(p.x, p.z - EYE_.z)
        return srgb("#fff8e0") if r < 0.101 else srgb("#ffd470") if r < 0.151 else srgb("#f08a1c") if r < 0.256 else srgb("#6a2c08") if r < 0.291 else srgb("#ffe6b0")

    body.append(made(lens, iris, "lamp"))
    cover = sphere("cover", 0.455, (0, 0, 0), (1, 1, 1), 16, 12, "paint")
    cut_away(cover, lambda p: p.z < -0.01 or p.y > 0.3)
    cover.location = EYE_
    bake_transform(cover)
    extra.append(made(cover, ochre, "lamp_lid"))
    lash = tube("lash", [EYE_ + Vector((math.sin(a) * 0.46, -math.cos(a) * 0.46, 0)) for a in [math.radians(-104 + 208 * i / 12) for i in range(13)]], 0.024, 5, "gold")
    extra.append(made(lash, brass, "lamp_lid"))

    # ---- the stove pipe, a bandage around its broken place, and the lid of a pot
    pipe = [(-0.6, 0.98, 2.6), (-0.64, 1.0, 3.2), (-0.68, 1.05, 3.8), (-0.76, 1.12, 4.2), (-0.98, 1.24, 4.75), (-1.12, 1.3, 5.3)]
    tin = made(tube("pipe", [curve(pipe, i / 12) for i in range(13)], [0.2 + 0.006 * math.sin(i * 2.2) for i in range(13)], 12, "metal", cap=False), iron)
    lower = lambda p: {"chimney2": smoothstep(3.86, 4.12, p.z), "chimney1": 1 - smoothstep(3.86, 4.12, p.z)}  # noqa: E731
    body.append(tie(tin, lower))
    for i, r in ((0, 0.28), (4, 0.225), (9, 0.225), (12, 0.25)):
        c, d = curve(pipe, i / 12), curve(pipe, min(1, (i + 1) / 12)) - curve(pipe, max(0, (i - 1) / 12))
        body.append(tie(made(facing(lathe("collar", [(r - 0.05, -0.04), (r, -0.035), (r, 0.035), (r - 0.05, 0.04)], 12, "gold" if i % 3 else "metal"), c, d), brass if i % 3 else iron), lower))
    turns = [i / 9 * 2 * math.pi for i in range(28)]
    wrap = []
    for i, a in enumerate(turns):
        c = curve(pipe, 0.52 + 0.16 * i / 27)
        wrap.append(c + Vector((math.cos(a) * 0.228, math.sin(a) * 0.228, 0.02 * math.sin(a * 1.3))))
    rag = tube("rag", wrap, 0.062, 5, "cloth")
    body.append(tie(made(rag, shaded(srgb("#8a7a60"), srgb("#d8c8a4"), 0.6)), lower))
    knot = curve(pipe, 0.6) + Vector((-0.06, -0.28, 0))
    for dx, dz in ((-0.13, -0.16), (0.1, -0.2)):
        body.append(tie(made(drop([knot, knot + Vector((dx * 0.5, -0.05, 0.02)), knot + Vector((dx, -0.06, dz))], [0.03, 0.036, 0.022], "cloth", 5, steps=2), srgb("#cdbc98")), lower))
    top = Vector((-1.12, 1.3, 5.5))
    lean = (Vector(pipe[-1]) - Vector(pipe[-2])).normalized()
    for profile_, mat, tone in (([(0.0, 0.1), (0.14, 0.09), (0.27, 0.045), (0.32, 0.0), (0.325, -0.03), (0.3, -0.03)], "paint", shaded(srgb("#223a5a"), srgb("#4a70a0"), 0.6)), ([(0.0, 0.19), (0.045, 0.18), (0.055, 0.145), (0.02, 0.12), (0.03, 0.09)], "gold", brass)):
        body.append(made(facing(lathe("potlid", profile_, 14, mat), top, lean), tone, "potlid"))
    for a in (0.5, 2.6, 4.7):
        d = Vector((math.cos(a) * 0.17, math.sin(a) * 0.17, 0))
        body.append(made(tube("leg", [top + d - lean * 0.24, top + d * 1.1], 0.014, 4, "metal", cap=False), iron, "potlid"))

    # ---- his armchair, on a spring
    seat = Clay(0.05)
    seat.oval((0, 0.12, 3.68), (0.5, 0.46, 0.13), "chair").rod((-0.42, 0.62, 3.6), (0.42, 0.62, 3.6), 0.16, bone="chair")
    seat.oval((0, 0.7, 4.3), (0.5, 0.15, 0.78), "chair", (-9, 0, 0)).oval((0, 0.8, 5.0), (0.36, 0.12, 0.2), "chair")
    for s in (1, -1):
        seat.rod((s * 0.6, -0.24, 4.06), (s * 0.6, 0.62, 4.1), 0.135, 0.12, "chair").rod((s * 0.57, -0.2, 3.62), (s * 0.57, 0.6, 3.62), 0.15, bone="chair").rod((s * 0.6, -0.22, 3.7), (s * 0.6, -0.24, 4.0), 0.105, bone="chair")
        seat.oval((s * 0.51, 0.5, 4.62), (0.09, 0.27, 0.36), "chair", (0, 0, s * 14))
    plush = seat.mesh("plush", 0.036, 840, "leather")
    body.append(made(plush, lambda p, n, m: mix(WINE_D, WINE, 0.62 + 0.38 * n.z + 0.12 * smoothstep(3.6, 4.8, p.z)), "chair"))
    skin = BVHTree.FromObject(plush, bpy.context.evaluated_depsgraph_get())
    for x, z in ((-0.22, 4.75), (0, 4.82), (0.22, 4.75), (-0.12, 4.5), (0.12, 4.5)):
        q, n, _, _ = skin.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
        body.append(stud(q - n * 0.01, n, 0.032, "chair"))
    for s in (1, -1):
        body.append(stud((s * 0.6, -0.37, 4.05), (0, -1, 0), 0.06, "chair"))
    body.append(board((1.24, 1.0, 0.09), (0, 0.22, 3.46), "chair", bevel=0.03))
    body.append(board((0.86, 0.34, 0.07), (0, -0.55, 2.99), "chair", (8, 0, 0), bevel=0.02))
    for s in (1, -1):
        body.append(made(tube("bracket", [(s * 0.36, -0.2, 3.44), (s * 0.38, -0.5, 3.3), (s * 0.38, -0.52, 3.02)], 0.028, 5, "metal", cap=False), iron, "chair"))
    under = made(coil((0, 0.25, 2.88), (0, 0.25, 3.44), 0.27, 3.5, 0.035, steps=8), iron)
    body.append(tie(under, lambda p: {"chair": smoothstep(2.9, 3.42, p.z), "boiler": 1 - smoothstep(2.9, 3.42, p.z)}))

    def rest(u, v):
        q, n, _, _ = skin.find_nearest(Vector((0.05 + (u - 0.5) * 0.44, 1.2, 4.35 + (0.5 - v) * 0.5)))
        return q + n * 0.012

    body.append(made(sheet("mend", rest, 4, 4, "plaid", hem=0.015, hems="tblr", look=(0, 1, 0)), srgb("#7a6a4a"), "chair"))

    # ---- levers, dials, pump
    for s, n in SIDES:
        foot = Vector((s * 0.36, -0.6, 2.95))
        grip = Vector((s * 0.36, -0.52, 4.16))
        body.append(made(drop([foot, foot.lerp(grip, 0.5), grip], [0.034, 0.026, 0.024], "metal", 6, steps=1), iron, f"lever_{n}"))
        body.append(made(sphere("knob", 0.075, grip, segments=10, rings=8, mat="rubber"), shaded(srgb("#6a1014"), srgb("#d8342c"), 0.6), f"lever_{n}"))
        body.append(board((0.16, 0.42, 0.12), (s * 0.36, -0.62, 2.9), "boiler", bevel=0.02, tone=(IRON_D, IRON), mat="metal"))
        body += gauge((s * 0.4, -1.06, 3.12), (0, -1, 0.25), "boiler", "needle_a" if s > 0 else "needle_b")
        body.append(made(tube("feed", [(s * 0.4, -1.0, 3.0), (s * 0.4, -0.94, 2.88), (s * 0.42, -0.92, 2.76)], 0.03, 5, "gold", cap=False), brass, "boiler"))
    egg = profile((0.0, 0.05), (0.15, 0.12), (0.45, 0.31), (0.72, 0.38), (0.92, 0.27), (1.0, 0.0))
    shape = [(k * egg(t)[0], 1.08 * t) for k, ts in ((1, [i / 8 for i in range(9)]), (-1, [i / 8 for i in range(7, -1, -1)])) for t in ts]
    P = Vector((0.55, 1.05, 2.8))
    open_ = math.radians(21)
    for bone, side in (("pump_a", 1), ("pump_b", -1)):
        verts = [Vector((side * k, y, z)) for k in (0.0, 0.05) for y, z in shape]
        m = len(shape)
        flat = from_data("lid", verts, [tuple(range(m)), tuple(reversed(range(m, 2 * m)))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], "wood")
        shade_smooth(outward(flat), 40)
        uv_by(flat, lambda p: (p.y, p.z))
        flat.matrix_basis = Matrix.LocRotScale(P, Euler((0, side * open_ / 2, 0)), None)
        bake_transform(flat)
        body.append(made(flat, shaded(OAK_D, OAK, 0.6), bone))

    def lung(u, v):
        i = u * (len(shape) - 1)
        y, z = shape[int(round(i))]
        k = v * 2 - 1
        inward = 1 - 0.2 * (round(v * 6) % 2)
        t = open_ / 2 * k
        return P + Vector((math.sin(t) * z, y * inward, math.cos(t) * z * (0.93 + 0.07 * inward)))

    leather = made(sheet("lung", lung, len(shape) - 1, 6, "leather"), lambda p, n, m: mix(LEATHER_D, srgb("#8e5836"), 0.6 + 0.3 * n.z))
    body.append(tie(leather, lambda p: (lambda k: {"pump_a": k, "pump_b": 1 - k})(smoothstep(-0.5, 0.5, math.atan2(p.x - P.x, max(p.z - P.z, 0.05)) / open_))))
    body.append(made(lathe("nozzle", [(0.09, -0.2), (0.11, 0.0), (0.07, 0.06), (0.0, 0.07)], 10, "gold"), brass, "boiler"))
    body[-1].data.transform(Matrix.Translation(P))

    # ---- a cuckoo clock without a clock
    T = Vector((0.74, -0.86, 2.6))
    green = (srgb("#2c4030"), srgb("#58785a"))
    body.append(board((0.38, 0.3, 0.46), T + Vector((0, 0, 0.19)), "clock", tone=green, mat="paint"))
    for s in (1, -1):
        body.append(board((0.34, 0.42, 0.045), T + Vector((s * 0.125, 0, 0.485)), "clock", (0, s * 42, 0), (srgb("#5a2018"), srgb("#a84a30")), "paint", 0.012))
    body.append(made(facing(lathe("dark", [(0.0, 0.0), (0.1, 0.0)], 10, "mouth"), T + Vector((0, -0.153, 0.26)), (0, -1, 0)), srgb("#0c0806"), "clock"))
    body.append(board((0.17, 0.02, 0.19), T + Vector((0, -0.165, 0.26)), "hatch", tone=(srgb("#8a5a20"), srgb("#d8a040")), mat="paint", bevel=0.006))
    extra.append(made(coil(T + Vector((0, -0.12, 0.26)), T + Vector((0, -0.62, 0.26)), 0.045, 5, 0.011, "metal", 5, 3), iron, "spiral"))
    C = T + Vector((0, -0.16, 0.26))
    chick = Clay(0.02)
    chick.oval(C + Vector((0, 0.02, 0)), (0.06, 0.085, 0.062)).ball(C + Vector((0, -0.055, 0.05)), 0.05)
    bird = made(chick.mesh("cuckoo", 0.017, 150, "paint", 4), shaded(srgb("#2a6a78"), srgb("#6ab8c0"), 0.6), "cuckoo")
    beak = made(drop([C + Vector((0, -0.095, 0.052)), C + Vector((0, -0.16, 0.045))], [0.022, 0.003], "paint", 5, steps=1), srgb("#f0a020"), "cuckoo")
    extra += [bird, beak]
    for s in (1, -1):
        extra.append(made(sphere("eye", 0.011, C + Vector((s * 0.033, -0.09, 0.07)), segments=6, rings=4, mat="nose"), srgb("#100c0c"), "cuckoo"))
        extra.append(made(sphere("wing", 1.0, C + Vector((s * 0.06, 0.03, 0.01)), (0.014, 0.06, 0.034), 6, 4, "paint"), srgb("#d8d0a8"), "cuckoo"))

    # ---- what jumps out when it breaks
    extra.append(made(coil((-0.34, -0.55, 2.78), (-0.48, -0.62, 3.75), 0.11, 5, 0.02, "metal", 7, 3), iron, "coil_a"))
    extra.append(made(coil((0.88, 0.45, 2.3), (1.75, 0.35, 2.75), 0.13, 5, 0.022, "metal", 7, 3), iron, "coil_b"))

    # ---- wheels with paddles for the snow
    ring = [i / 16 * 2 * math.pi for i in range(17)]
    R = AXLE.z - 0.05
    wheel = [
        made(tube("felloe", [AXLE + Vector((0, math.cos(a) * (R - 0.1), math.sin(a) * (R - 0.1))) for a in ring], 0.11, 6, "wood", cap=False), shaded(OAK_D, OAK, 0.6)),
        made(tube("tyre", [AXLE + Vector((0, math.cos(a) * R, math.sin(a) * R)) for a in ring], 0.052, 4, "metal", cap=False), iron),
        made(facing(lathe("hub", [(0.0, 0.2), (0.1, 0.19), (0.15, 0.12), (0.17, 0.0), (0.16, -0.16), (0.0, -0.17)], 12, "gold"), AXLE, (1, 0, 0)), brass),
    ]
    uv_by(wheel[0], lambda p: (p.x * 2, math.atan2(p.y - AXLE.y, p.z - AXLE.z)))
    for k in range(8):
        a = k / 8 * 2 * math.pi
        d = Vector((0, math.cos(a), math.sin(a)))
        wheel.append(made(drop([AXLE + d * 0.12, AXLE + d * (R - 0.12)], [0.06, 0.046], "wood", 5, uv=True, steps=1), shaded(OAK_D, mix(OAK, OCHRE, 0.5 * (k % 2)), 0.6)))
        b = a + math.pi / 8
        paddle = cube("paddle", (0.36, 0.05, 0.16), mat="wood")
        uv_by(paddle, lambda p: (p.z, p.x))
        paddle.matrix_basis = Matrix.LocRotScale(AXLE + Vector((0, math.cos(b), math.sin(b))) * (R + 0.0), Euler((b - math.pi / 2, 0, 0)), None)
        bake_transform(paddle)
        wheel.append(made(paddle, shaded(OAK_D, srgb("#a87848"), 0.6)))
    whole = tie(join(wheel, "wheel"), "wheel_l")
    wheels += both(whole)
    body.append(made(tube("axle", [(-AXLE.x, AXLE.y, AXLE.z), (AXLE.x, AXLE.y, AXLE.z)], 0.07, 8, "metal"), iron, "frame"))
    for s in (1, -1):
        body.append(board((0.16, 0.34, 0.5), (s * 0.95, AXLE.y, AXLE.z - 0.02), "frame"))

    # ---- butterfly nets on turning arms
    N = 3
    for s, n in SIDES:
        hub = Vector((s * HUB.x, HUB.y, HUB.z))
        body.append(made(tube("shaft", [(s * 0.82, HUB.y, HUB.z + 0.04), (s * 1.3, HUB.y, HUB.z), hub], [0.11, 0.075, 0.065], 8, "metal"), iron, "boiler"))
        body.append(made(tube("stay", [(s * 0.7, HUB.y - 0.05, HUB.z + 0.5), (s * 1.5, HUB.y, HUB.z + 0.03)], 0.035, 5, "gold", cap=False), brass, "boiler"))
        sails.append(made(facing(lathe("hub", [(0.0, 0.17), (0.09, 0.15), (0.16, 0.07), (0.17, -0.1), (0.07, -0.14)], 12, "gold"), hub, (s, 0, 0)), brass, f"arms_{n}"))
        for k in range(N):
            turn = Matrix.Translation(hub) @ Matrix.Rotation(2 * math.pi * k / N + (0.5 if s < 0 else 0), 4, "X") @ Matrix.Translation(-hub)
            tone = (srgb("#e4d6b0"), srgb("#d8c090"), srgb("#e8dcc4"))[k]
            bone = f"net_{n}{k}"
            root = hub + Vector((0, -0.88, 0))
            bones[bone] = (turn @ root, f"arms_{n}")
            stick = made(drop([hub, hub + Vector((0, -0.45, 0)), root + Vector((0, -0.06, 0))], [0.05, 0.036, 0.032], "wood", 6, uv=True, steps=1), POLE, f"arms_{n}")
            cuff = made(facing(lathe("cuff", [(0.03, -0.1), (0.05, -0.09), (0.05, 0.06), (0.03, 0.08)], 8, "gold"), root), brass, bone)
            c = root + Vector((0, -0.46, 0))
            loop = [c + Vector((math.sin(a) * 0.37, math.cos(a) * 0.4, 0)) for a in [i / 14 * 2 * math.pi for i in range(15)]]
            hoop = made(tube("hoop", loop, 0.027, 4, "wood", cap=False), POLE, bone)
            full = profile((0.0, 1.0), (0.4, 0.92), (0.75, 0.6), (1.0, 0.06))

            def bag(u, v, c=c):
                a = u * 2 * math.pi
                return c + Vector((math.sin(a) * 0.36 * full(v)[0], math.cos(a) * 0.39 * full(v)[0] + 0.12 * v * v, 0.78 * v))

            veil = made(sheet("bag", bag, 10, 5, "net", True, lambda u, v: (u * 2.4, v * 0.9)), tone, bone)
            for o in (stick, cuff, hoop, veil):
                o.data.transform(turn)
                sails.append(o)
    return figure("machine", bones, [body, wheels, sails, extra], dict(strength=0.6, distance=0.6, samples=22, ground=False, skip=("glow", "window", "net", "mouth")))


FIGURES = {"burt": burt, "nimrod": nimrod, "pytlik": pytlik, "machine": machine}

if __name__ == "__main__":
    reset()
    wanted = [a for a in sys.argv[sys.argv.index("--") + 1 :] if a in FIGURES] if "--" in sys.argv else list(FIGURES)
    figures = [FIGURES[name]() for name in wanted]
    tidy_uv(figures, WITH_UV)
    for frame in figures:
        print(f"FIGURE {frame.name}: {triangles(frame.children[0])} triangles, {len(frame.data.bones)} bones")
    export("hunters.glb", figures)

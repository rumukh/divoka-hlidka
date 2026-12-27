"""Captain Kaňka, who drinks the ink out of the books of the Night Library: as round as a ball, and always full.

Exports public/models/kanka.glb. He is built like the other captains (bosses.py) and with their helpers. The
root mesh is his neck; the game moves the parts by name (src/view/foes.ts, src/view/kanka.ts):

    kanka_belly      a ball of glass, material `ink`: the game draws everything that is in it
    kanka_tail       the striped end of the mosquito, on the ball
    kanka_coat       much too small; it gets narrower together with the ball
    kanka_cord       the only cord of the coat that still holds, with a button that will not stay for long
    kanka_napkin     blotting paper round his neck
    kanka_head       with _lids, _brow_l, _brow_r, _tash, _mouth, _nose (with the _drop at its tip) and
                     _helmet, folded from a page of a book, with the _plume
    kanka_arm_a      (right hand) with the _pot, kanka_arm_b, kanka_legs
    kanka_wing_l, _wing_r, _wing2_l, _wing2_r

Materials besides those of the art bible: `ink` for the ball, `paper`, `china`; their looks are in src/view/kanka-ink.ts.

Front is -Y, up is +Z; his right hand is at -X.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403
from bosses import GOLD, GOLD_D, GOLD_L, VIOLET, VIOLET_D, fist, hang, limb, lower_lids, palm, rounded, shoe, thin, turned, upper_lids  # noqa: E402
from bugs import abdomen, bug_eye, child, film_wing  # noqa: E402

INK, INK_D, INK_L, GRAPE = srgb("#2636c4"), srgb("#121668"), srgb("#6f82ff"), srgb("#5a2ea6")
PAPER, PAPER_D = srgb("#fff1cd"), srgb("#d8bd86")
# Redder than they look in the end: the light of the night is blue.
WINE, WINE_D, WINE_L = srgb("#9c1719"), srgb("#480a10"), srgb("#cf4a34")
WAX, WAX_D = srgb("#d02a16"), srgb("#700c0c")
CHINA, CHINA_D = srgb("#f4efe6"), srgb("#a9a3c4")

# The ball: middle and radius. The belly hangs from TOP, the head sits on NECK.
C, R = Vector((0, 0, -0.27)), 1.05
TOP = Vector((0, 0, 0.72))
NECK = Vector((0, 0, 0.8))
H = Vector((0, -0.12, 1.44))
SHOULDER = 0.74
HIP = Vector((0, 0.02, -1.15))


# ------------------------------------------------------------------------------------ helpers


def on_ball(turn, down, out=0.0):
    """A place on the ball or above it: degrees from the front towards his left hand, degrees from the top."""
    a, b = math.radians(turn), math.radians(down)
    return C + Vector((math.sin(a) * math.sin(b), -math.cos(a) * math.sin(b), math.cos(b))) * (R + out)


def recolour(obj, tone):
    """Paints over finished colours: tone(place, normal, old colour) -> RGB."""
    mesh = obj.data
    layer = mesh.color_attributes[COLOR]
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index]
            layer.data[li].color = (*tone(v.co, v.normal, layer.data[li].color[:3]), 1.0)
    return obj


def flourish(name, points, radii, segments=9, steps=5, mat="glass"):
    """A stroke of a pen: a smooth tube with as many steps as a tight loop needs."""
    n = (len(points) - 1) * steps
    line = [curve(points, i / n) for i in range(n + 1)]
    thick = [curve([(r, 0, 0) for r in radii], i / n).x for i in range(n + 1)]
    o = tube(name, line, [max(0.004, t) for t in thick], segments, mat)
    paint(o, lambda p, n, m: mix(INK_D, INK, 0.5 + 0.5 * n.z))
    return o


def blot(at, normal, size, seed, mat, colour, lift=0.004):
    """A flat blot of ink with a few splashes around it, lying on something that looks towards `normal`."""
    rng = random.Random(seed)
    q = Vector((0, 0, 1)).rotation_difference(Vector(normal))
    parts = []
    spots = [(0, 0, 1.0)] + [(math.cos(a) * r, math.sin(a) * r, s) for a, r, s in [(rng.random() * 6.28, 1.25 + 0.5 * rng.random(), 0.12 + 0.16 * rng.random()) for _ in range(4)]]
    for x, y, k in spots:
        n = 26 if k == 1 else 10
        waves = [(m, 0.1 * rng.random() + 0.03, rng.random() * 6.28) for m in (3, 5, 7)]
        rim = []
        for i in range(n):
            a = i / n * 2 * math.pi
            r = size * k * (1 + (sum(h * math.sin(m * a + p) for m, h, p in waves) if k == 1 else 0))
            rim.append((x * size + math.cos(a) * r, y * size + math.sin(a) * r, 0))
        parts.append(from_data("blot", [(x * size, y * size, 0), *rim], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], mat))
    o = join(parts, "blot")
    paint(o, colour)
    o.matrix_basis = Matrix.LocRotScale(Vector(at) + Vector(normal).normalized() * lift, q, None)
    return bake_transform(o)


def press(objs, surface, out=0.006):
    """Lays flat things onto a surface: every corner goes to the nearest place of it."""
    tree = BVHTree.FromObject(surface, bpy.context.evaluated_depsgraph_get())
    for o in objs:
        for v in o.data.vertices:
            at, normal, _, _ = tree.find_nearest(v.co)
            if at is not None:
                if normal.dot(v.co - at) < 0:
                    normal = -normal
                v.co = at + normal * out
        o.data.update()
    return objs


def seal(size, seed):
    """Sealing wax, squeezed out unevenly under the stamp. It lies on the ground and looks up."""
    rng = random.Random(seed)
    waves = [(m, 0.03 + 0.035 * rng.random(), rng.random() * 6.28) for m in (3, 4, 7)]
    n = 34
    rows = [(0.0, 0.052, 0), (0.32, 0.052, 0), (0.6, 0.052, 0), (0.68, 0.075, 0), (0.76, 0.085, 0.2), (0.9, 0.08, 0.6), (1.0, 0.045, 1), (1.0, 0.012, 1), (0.92, 0.0, 1)]
    verts, faces = [], []
    for r, z, uneven in rows:
        for i in range(n):
            a = i / n * 2 * math.pi
            k = r * (1 + uneven * sum(h * math.sin(m * a + p) for m, h, p in waves))
            verts.append((math.cos(a) * k * size, math.sin(a) * k * size, z * size * 2.2))
    for j in range(len(rows) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            faces.append((a, a + n, b + n, b))
    wax = from_data("wax", verts, faces, "skin")
    apply(wax, "WELD", merge_threshold=1e-4)
    shade_smooth(wax, 60)
    paint(wax, lambda p, m, _: mix(WAX_D, WAX, 0.4 + 0.6 * smoothstep(0.02, 0.09, p.z / size / 2.2) + 0.15 * m.x))
    # The stamp of the mosquitoes: a drop.
    drop = lathe("drop", [(0.0, -0.02), (0.2, 0.0), (0.2, 0.06), (0.12, 0.12), (0.0, 0.13)], 16, "skin")
    for v in drop.data.vertices:
        if v.co.y > 0:
            v.co.y += 1.4 * v.co.y
            v.co.x *= 1 - 0.8 * smoothstep(0.05, 0.45, v.co.y)
    drop.matrix_basis = Matrix.LocRotScale(Vector((0, -0.1 * size, 0.1 * size)), None, Vector((size * 1.2,) * 3))
    paint(drop, lambda p, m, _: mix(WAX, srgb("#ff7a5a"), 0.3 + 0.5 * m.z))
    return join([wax, drop], "seal")


def feather(name, points, width, seed=0):
    """A goose quill along `points`: two vanes with a few slits, white, its tip still wet with ink."""
    rng = random.Random(seed)
    n = 34
    line = [curve(points, i / n) for i in range(n + 1)]
    shaft = tube("shaft", line, [0.034 * (1 - 0.86 * i / n) + 0.003 for i in range(n + 1)], 7, "paper")
    paint(shaft, lambda p, m, _: mix(PAPER_D, srgb("#fffaf0"), 0.55 + 0.45 * m.z))
    parts = [shaft]
    for side in (1, -1):
        wide = width * (1.0 if side > 0 else 0.62)
        # Groups of barbs that have come apart from each other.
        cuts, t = [0.2], 0.2
        while t < 0.99:
            t += 0.05 + 0.13 * rng.random()
            cuts.append(min(1.0, t))
        verts, faces, tone = [], [], []
        for a, b in zip(cuts, cuts[1:]):
            start, steps = len(verts), 4
            fall = 0.05 + 0.05 * rng.random()
            for i in range(steps + 1):
                q = i / steps
                t = a + (b - a) * q
                root = curve(points, t)
                along = (curve(points, min(1, t + 0.02)) - curve(points, max(0, t - 0.02))).normalized()
                across = along.cross(Vector((0.25, -1, 0.1))).normalized() * side
                up = across.cross(along).normalized() * side
                full = math.sin(math.pi * min(1, 0.1 + 0.62 * ((t - 0.2) / 0.8) ** 0.8)) ** 0.65 * (1 - smoothstep(0.86, 1.0, t) ** 1.6 * 0.9)
                shut = 1 - 0.32 * smoothstep(0.72, 1.0, q) - 0.12 * smoothstep(0.25, 0.0, q)
                for k in range(5):
                    w = k / 4
                    # The barbs point forwards and hang a little.
                    verts.append(root + across * wide * full * w * shut + along * wide * (0.55 * w + 0.35 * w * w) + up * 0.05 * math.sin(math.pi * w) - Vector((0, 0, fall * w * w)) + up * 0.012 * side * rng.random() * w)
                    grey = 0.62 + 0.38 * w - 0.14 * (q < 0.13) - 0.1 * (q > 0.9)
                    wet = smoothstep(0.80, 0.93, t + 0.08 * w)
                    tone.append(mix(mix(srgb("#b9b6d6"), srgb("#fffdf6"), grey), mix(INK, INK_D, 0.3 + 0.3 * w), wet))
            for i in range(steps):
                for k in range(4):
                    c = start + i * 5 + k
                    faces.append((c, c + 1, c + 6, c + 5) if side > 0 else (c, c + 5, c + 6, c + 1))
        vane = from_data("vane", verts, faces, "paper")
        layer = vane.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
        for poly in vane.data.polygons:
            for li in poly.loop_indices:
                layer.data[li].color = (*tone[vane.data.loops[li].vertex_index], 1.0)
        parts.append(vane)
    return join(parts, name)


# ---------------------------------------------------------------------------------- his parts


def ball(root):
    """The belly: only a ball. What is in it, and the glass itself, is drawn by the game."""
    glass = sphere("ball", R, tuple(C), segments=48, rings=32, mat="ink")
    paint(glass, INK)
    child(glass, "kanka_belly", TOP, root)
    # Behind him he still is a mosquito.
    tail = abdomen("tail", [C + Vector(o) for o in ((0, 0.66, -0.5), (0, 0.98, -0.74), (0, 1.3, -0.84), (0, 1.58, -0.72), (0, 1.74, -0.5))], [0.52, 0.4, 0.26, 0.13, 0.02], srgb("#5a3478"), srgb("#f3e2c4"), srgb("#ff4a5e"), 5, 18, 4)
    bake_ao(tail, 0.3, 0.4, 12, ground=False)
    hang(tail, "kanka_tail", C + Vector((0, 0.7, -0.55)), glass, TOP)
    return glass


def coat(root):
    """A captain's coat for somebody half as wide. In front it does not close any more."""
    nu, nv = 28, 15

    def edge(down):
        """How far the front edges are apart."""
        return 13 + 13 * smoothstep(16, 48, down) + 34 * smoothstep(46, 84, down)

    def place(s, u, v, out=0.0):
        end = 79 + 5 * math.sin(math.pi * min(1, u * 1.7)) + 44 * smoothstep(0.62, 0.9, u) - 9 * smoothstep(0.93, 1.0, u) - 8 * smoothstep(0.08, 0.0, u)
        down = 15 + (end - 15) * v
        first = edge(down)
        turn = first + u * (180 - 1.2 - 7 * smoothstep(64, 120, down) - first)
        # Creases run from the cord that has to hold everything; the tails stand off.
        far = math.hypot((turn - 26) * math.sin(math.radians(down)), down - 50)
        crease = 0.016 * math.sin(math.atan2(down - 50, turn - 24) * 9) * math.exp(-far / 26) * smoothstep(3, 10, far)
        wave = 0.022 * math.sin(turn * 0.17 + s) * smoothstep(58, 84, down)
        return on_ball(s * turn, down, 0.035 + crease + wave + 0.13 * smoothstep(80, 125, down) + out)

    parts = []
    for s in (1, -1):
        verts = [place(s, i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        faces = [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)]
        side = from_data("side", verts, faces if s > 0 else [tuple(reversed(f)) for f in faces], "cloth")
        apply(side, "SOLIDIFY", thickness=0.03, offset=1)

        def cloth(p, n, m):
            q = (p - C).normalized()
            if n.dot(q) < -0.3:
                return srgb("#3a1a4a")
            return mix(WINE_D, mix(WINE, WINE_L, 0.35 * smoothstep(0.2, 0.9, q.z)), 0.5 + 0.5 * smoothstep(-0.5, 0.55, q.z + 0.35 * n.z))

        paint(side, cloth)
        # Golden piping around the whole edge.
        rim = [place(s, 0, v, 0.012) for v in [i / 16 for i in range(17)]] + [place(s, u, 1, 0.012) for u in [i / 30 for i in range(1, 31)]] + [place(s, 1, v, 0.012) for v in [1 - i / 8 for i in range(1, 7)]]
        piping = tube("piping", rim, 0.024, 6, "gold")
        paint(piping, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
        parts += [side, piping]
        # The buttons that are left, and the cords of those that are not.
        for k, down in enumerate((50, 64, 78)):
            at = on_ball(s * (edge(down) + 7), down, 0.075)
            out = (at - C).normalized()
            if s > 0 or k == 0:
                button = lathe("button", [(0.0, -0.02), (0.06, -0.02), (0.07, 0.0), (0.062, 0.022), (0.03, 0.03), (0.0, 0.03)], 14, "gold")
                button.matrix_basis = Matrix.LocRotScale(at, Vector((0, 0, 1)).rotation_difference(out), None)
                paint(button, lambda p, n, m: mix(GOLD, GOLD_L, 0.4 + 0.6 * n.z))
                parts.append(button)
            else:
                # Two of them are gone: only threads are left.
                for i in range(3):
                    way = (Vector((-0.3 + 0.3 * i, 0, 0.4 - 0.35 * i)) + out * 0.8).normalized()
                    thread = tube("thread", [at - out * 0.04, at + way * 0.05, at + way * 0.1 + Vector((0.02, 0, -0.03 * i))], [0.008, 0.007, 0.005], 5, "cloth")
                    paint(thread, PAPER)
                    parts.append(thread)
        for down in (64, 78):
            # Torn cords hang down beside the opening.
            a = on_ball(s * (edge(down) + 5), down, 0.07)
            hangs = tube("cord", [a, on_ball(s * (edge(down) - 5), down + 4, 0.06), on_ball(s * (edge(down) - 7), down + 11, 0.05), on_ball(s * (edge(down) - 4), down + 17, 0.045)], [0.024, 0.026, 0.026, 0.03], 7, "gold")
            apply(hangs, "SUBSURF", levels=1)
            paint(hangs, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.5 + 0.4 * n.z))
            parts.append(hangs)
    o = join(parts, "coat")
    bake_ao(o, 0.45, 0.35, 16, ground=False)
    thin(o, 4300)
    child(o, "kanka_coat", (0, 0, TOP.z), root)

    # The last cord: as tight as the string of a guitar.
    span = [on_ball(a, 50 - 1.5 * math.cos(math.radians(a * 3)), 0.07) for a in [-32 + 64 * i / 14 for i in range(15)]]
    cord = tube("cord", span, 0.026, 7, "gold")
    paint(cord, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
    twist = tube("twist", [p + Vector((0, 0, 0.036 * math.sin(i * 1.7))) + (p - C).normalized() * 0.026 * math.cos(i * 1.7) for i, p in enumerate(on_ball(-26 + 52 * i / 40, 50, 0.07) for i in range(41))], 0.013, 5, "gold")
    paint(twist, GOLD_L)
    at = on_ball(3, 50, 0.1)
    big = lathe("button", [(0.0, -0.03), (0.085, -0.03), (0.1, 0.0), (0.09, 0.032), (0.07, 0.034), (0.055, 0.02), (0.0, 0.02)], 20, "gold")
    big.matrix_basis = Matrix.LocRotScale(at, Vector((0, 0, 1)).rotation_difference(Vector((0.25, -0.75, 0.5))), None)
    paint(big, lambda p, n, m: mix(GOLD, GOLD_L, 0.35 + 0.65 * n.z))
    loose = tube("thread", [at + Vector((0.02, 0.0, -0.05)), at + Vector((0.09, -0.04, -0.12)), at + Vector((0.05, -0.04, -0.2)), at + Vector((0.1, -0.03, -0.25))], [0.01, 0.009, 0.008, 0.005], 5, "cloth")
    paint(loose, PAPER)
    c = join([cord, twist, big, loose], "cord")
    child(c, "kanka_cord", (0, 0, TOP.z), root)


def napkin(root):
    """Blotting paper round the neck. It has drunk nearly as much as he has."""
    nu, nv = 24, 16
    verts = []
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            down = 13 + 36 * v + 5 * v * abs(u) ** 3
            wide = 17 + 21 * smoothstep(0, 0.8, v)
            verts.append(on_ball(u * wide * (1 + 0.5 * (1 - v)), down, 0.085 + 0.03 * math.cos(u * 7) * v + 0.05 * v * v * abs(u) ** 2))
    cloth = from_data("napkin", verts, [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)], "paper")
    apply(cloth, "SOLIDIFY", thickness=0.024, offset=1)
    paint(cloth, lambda p, n, m: mix(srgb("#d7c9cf"), srgb("#fff6ea"), 0.55 + 0.45 * n.z - 0.25 * n.y))
    stains = []
    for turn, down, size, seed in ((-17, 36, 0.085, 3), (9, 41, 0.12, 5), (24, 29, 0.05, 8), (-4, 27, 0.045, 11)):
        p = on_ball(turn, down, 0.13)
        stains.append(blot(p, p - C, size, seed, "paper", INK if seed != 5 else mix(INK, GRAPE, 0.5)))
    press(stains, cloth)
    # A roll around the neck; it stays there when the rest hangs down.
    roll = tube("roll", [Vector((math.sin(a) * 0.47, 0.02 - math.cos(a) * 0.45, 0.76 - 0.1 * math.cos(a))) for a in [i / 26 * 2 * math.pi for i in range(27)]], [0.085 + 0.012 * math.sin(i * 2.6) for i in range(27)], 9, "paper", cap=False)
    paint(roll, lambda p, n, m: mix(srgb("#cbbccb"), srgb("#fff6ea"), 0.5 + 0.5 * n.z))
    o = join([cloth, *stains], "napkin")
    bake_ao(o, 0.35, 0.25, 12, ground=False)
    child(o, "kanka_napkin", on_ball(0, 14, 0.09), root)
    return roll


def nib():
    """His nose is a golden pen in its holder. Modelled along -Y from the face, its back looks up."""
    long, nu, nv, start = 0.84, 16, 24, 0.14

    def half(t):
        """Half the width: a neck, round shoulders, then thinner and thinner down to the point."""
        q = max(0, (t - 0.4) / 0.6)
        return 0.1 + 0.075 * smoothstep(0.08, 0.38, t) if t < 0.4 else 0.175 * (1 - q) ** 1.35 + 0.011

    def place(t, u, out=0.0):
        bend = math.radians(98 - 44 * smoothstep(0.12, 0.6, t))
        r = half(t) / math.sin(min(bend, math.pi / 2))
        a = u * bend
        return Vector((math.sin(a) * (r + out), -start - long * t, math.cos(a) * (r + out) - r + 0.055 - 0.1 * t * t))

    verts = [place(j / nv, i / nu * 2 - 1) for j in range(nv + 1) for i in range(nu + 1)]
    sheet = from_data("sheet", verts, [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)], "gold")
    apply(sheet, "SOLIDIFY", thickness=0.018, offset=-1)

    def engraved(p, n, m):
        """Two kinds of gold with a line between them."""
        t = (-p.y - start) / long
        u = abs(p.x) / max(half(min(1, max(0, t))), 1e-3)
        inner = smoothstep(0.7, 0.6, u) * smoothstep(0.24, 0.3, t) * smoothstep(0.93, 0.86, t)
        line = smoothstep(0.12, 0.04, abs(u - 0.74)) * smoothstep(0.22, 0.28, t) * smoothstep(0.94, 0.88, t)
        return mix(mix(mix(GOLD_D, GOLD, 0.55 + 0.45 * n.z), srgb("#fff7dc"), 0.85 * inner), srgb("#6b3f0e"), 0.75 * line)

    paint(sheet, engraved)
    hole = from_data("hole", [place(0.5, 0, 0.005)] + [place(0.5 + 0.042 * math.cos(a), 0.24 * math.sin(a), 0.005) for a in [i / 14 * 2 * math.pi for i in range(14)]], [(0, 1 + i, 1 + (i + 1) % 14) for i in range(14)], "mouth")
    slit = from_data("slit", [place(t, u * 0.011 / half(t), 0.005) for t in [0.52 + 0.47 * i / 10 for i in range(11)] for u in (-0.6, 0.6)], [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(10)], "mouth")
    for o in (hole, slit):
        paint(o, srgb("#0d0a2a"))
    feed = tube("feed", [(0, -start + 0.05, -0.03), (0, -0.4, -0.075), (0, -0.66, -0.085), (0, -0.9, -0.08)], [0.085, 0.075, 0.04, 0.012], 10, "skin")
    paint(feed, lambda p, n, m: mix(srgb("#15102e"), srgb("#3a3278"), 0.5 + 0.5 * n.z))
    grip = lathe("grip", [(0.0, -0.2), (0.13, -0.2), (0.135, 0.0), (0.13, 0.06), (0.14, 0.1), (0.148, 0.125), (0.14, 0.15), (0.09, 0.152)], 20, "skin")
    ring = lathe("ring", [(0.12, 0.108), (0.158, 0.108), (0.166, 0.128), (0.158, 0.15), (0.12, 0.15)], 20, "gold")
    for o in (grip, ring):
        o.matrix_basis = Matrix.LocRotScale(None, Euler((math.radians(90), 0, 0)), None)
    paint(grip, lambda p, n, m: mix(srgb("#1d1550"), srgb("#5448b8"), 0.45 + 0.5 * n.z))
    paint(ring, lambda p, n, m: mix(GOLD_D, GOLD_L, 0.55 + 0.4 * n.z))
    return join([sheet, hole, slit, feed, grip, ring], "nose"), place(1, 0)


def hat():
    """An admiral's hat, folded from a page of a book. He cannot read, so nobody has told him that the A stands on its head."""
    W, D, T = 0.74, 0.43, 0.94
    nu, nv = 32, 12

    def lens(s):
        return (1 - min(1, abs(s)) ** 2.4) ** 0.7

    def low(s):
        return -0.05 + 0.1 * s * s

    def high(s):
        """The ridge: two straight folds that meet in a soft point."""
        return 0.2 + (T - 0.2) * max(0, 1 - math.hypot(s, 0.05)) ** 0.94

    def side_of(s, v, side, out=0.0):
        """`s` from corner to corner, `v` from the opening to the ridge, `side` -1 in front."""
        dent = 0.035 * math.exp(-(((s - 0.3) / 0.16) ** 2 + ((v - 0.55) / 0.2) ** 2)) - 0.02 * math.exp(-(((s + 0.35) / 0.14) ** 2 + ((v - 0.5) / 0.25) ** 2))
        return Vector((s * W, side * (D * lens(s) * (1 - v) ** 0.8 + 0.008 - dent + out), low(s) + (high(s) - low(s)) * v))

    def band_of(s, v, side, out=0.0):
        """The strip that is turned up all around; its corners stick out."""
        top = 0.29 + 0.012 * math.sin(s * 8)
        return Vector((s * (W + 0.1), side * (D * lens(s) * (1 - 0.26 * v) + 0.045 + 0.03 * v + out), low(s) + 0.03 * abs(s) ** 3 + (top - low(s)) * v))

    def paper(p, n, m):
        crease = 0.4 * math.exp(-((p.x / 0.016) ** 2)) * smoothstep(0.3, 0.36, p.z)
        worn = 0.4 * smoothstep(0.1, 0.6, fbm(p, 3, 3.0, 4)) + 0.35 * smoothstep(0.55, 0.85, abs(p.x))
        return mix(PAPER, PAPER_D, min(1, crease + worn + 0.3 * smoothstep(0.3, -0.5, n.z)))

    def sheet(place, side, rows):
        verts = [place(i / nu * 2 - 1, j / rows, side) for j in range(rows + 1) for i in range(nu + 1)]
        faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(rows) for i in range(nu)]
        o = from_data("sheet", verts, faces if side < 0 else [tuple(reversed(f)) for f in faces], "paper")
        apply(o, "SOLIDIFY", thickness=0.018, offset=-1)
        shade_smooth(o, 50)
        paint(o, paper)
        return o

    def words(place, side, rows, seed):
        """Lines of a story, too small for anybody to read."""
        rng = random.Random(seed)
        out = []
        for v, tall, a, b in rows:
            s = a
            while s < b - 0.05:
                word = min(b - s, 0.07 + 0.12 * rng.random())
                corner = [place(s, v - tall, side, 0.02), place(s + word, v - tall, side, 0.02), place(s + word, v + tall, side, 0.02), place(s, v + tall, side, 0.02)]
                out.append(from_data("word", corner, [(0, 1, 2, 3)] if side < 0 else [(3, 2, 1, 0)], "paper"))
                s += word + 0.05
        for o in out:
            paint(o, srgb("#8d86b4"))
        return out

    parts, fronts = [], {}
    for side in (-1, 1):
        tall, band = sheet(side_of, side, nv), sheet(band_of, side, 3)
        recolour(band, lambda p, n, c: mix(c, srgb("#fffaea"), 0.35))
        fronts[side] = (tall, band)
        parts += [tall, band]
        gap = 0.27 if side < 0 else 0
        parts += press(words(side_of, side, [(v, 0.017, a, b) for v in (0.42, 0.51, 0.6, 0.69) for reach in [0.93 * (1 - v)] for a, b in (((-reach, -gap), (gap, reach)) if gap and v < 0.62 else ((-reach, reach),))], 4 + side), tall, 0.005)
        parts += press(words(band_of, side, [(v, 0.055, -0.8, 0.2 if side < 0 else 0.8) for v in (0.33, 0.66)], 9 + side), band, 0.005)

    # The initial of the chapter: an A with a thin and a thick leg, upside down.
    letter = []
    for a, b, wide in (((-0.14, -0.165), (0.0, 0.165), 0.038), ((0.135, -0.165), (-0.005, 0.165), 0.085), ((-0.09, -0.055), (0.09, -0.055), 0.036), ((-0.2, -0.165), (-0.08, -0.165), 0.034), ((0.05, -0.165), (0.215, -0.165), 0.034)):
        a, b = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1]))
        across = Vector(((b - a).z, 0, -(b - a).x)).normalized() * wide / 2
        verts = [a.lerp(b, i / 5) + across * k for i in range(6) for k in (-1, 1)]
        o = from_data("stroke", [Vector((-p.x, -1.0, 0.5 - p.z)) for p in verts], [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(5)], "paper")
        paint(o, WINE)
        letter.append(o)
    tree = BVHTree.FromObject(fronts[-1][0], bpy.context.evaluated_depsgraph_get())
    for o in letter:
        for v in o.data.vertices:
            hit = tree.ray_cast(v.co, Vector((0, 1, 0)))
            if hit[0] is not None:
                v.co = hit[0] + Vector((0, -0.007, 0))
        o.data.update()
    parts += letter
    parts += press([blot(band_of(-0.62, 0.6, -1, 0.05), (-0.3, -1, 0), 0.05, 21, "paper", INK)], fronts[-1][1], 0.008)

    # Red wax holds the quill.
    at = band_of(0.5, 0.5, -1, 0.0)
    lies = Vector((0.42, -1, 0.05)).normalized()
    wax = seal(0.16, 2)
    wax.matrix_basis = Matrix.LocRotScale(at, Vector((0, 0, 1)).rotation_difference(lies), None)
    bake_transform(wax)
    parts.append(wax)
    o = join(parts, "helmet")
    # He has dipped the wrong end of it.
    foot = at + lies * 0.03
    quill = feather("plume", [foot + Vector(p) for p in ((-0.07, 0.0, -0.22), (0.0, 0.02, 0.0), (0.13, 0.08, 0.38), (0.35, 0.18, 0.72), (0.7, 0.3, 0.92), (1.02, 0.38, 0.84))], 0.27, 7)
    return o, quill, foot


def head(root):
    skull = voxel_union(
        [
            sphere("a", 0.46, H + Vector((0, 0.03, 0.1)), (1.02, 0.96, 1.0)), sphere("b", 0.3, H + Vector((0.27, -0.09, -0.2)), (1.05, 0.98, 0.92)), sphere("c", 0.3, H + Vector((-0.27, -0.09, -0.2)), (1.05, 0.98, 0.92)),
            sphere("d", 0.33, H + Vector((0, -0.12, -0.4)), (1.45, 0.95, 0.78)), sphere("e", 0.19, H + Vector((0.23, -0.25, 0.24))), sphere("f", 0.19, H + Vector((-0.23, -0.25, 0.24))), sphere("g", 0.15, H + Vector((0, -0.4, 0.02))),
        ],
        "skull", voxel=0.03, smooth=8, mat="skin",
    )
    decimate(skull, 1700)
    lips = H + Vector((0.02, -0.46, -0.41))

    def face(p, n, m):
        c = mix(mix(VIOLET_D, VIOLET, smoothstep(0.75, 1.65, p.z + 0.25 * n.z)), srgb("#b684dc"), 0.45 * smoothstep(1.3, 1.8, p.z - 0.15 * n.y))
        rosy = smoothstep(0.2, 0.06, (Vector((abs(p.x), p.y, p.z)) - (H + Vector((0.42, -0.31, -0.13)))).length)
        # Ink all around the mouth: he has just been eating.
        q = p - lips
        wet = smoothstep(0.17, 0.09, math.hypot(q.x * 0.55, q.z) + 0.07 * fbm(p, 2, 5.0, 3)) * smoothstep(0.2, -0.3, n.y)
        return mix(mix(c, srgb("#ff7fa8"), 0.55 * rosy), INK, 0.6 * wet)

    paint(skull, face)
    r = 0.26
    eyes = [H + Vector((s * 0.24, -0.325, 0.16)) for s in (1, -1)]
    parts = [skull, *lower_lids(eyes, r, -0.58, -8)]
    for c in eyes:
        parts += bug_eye(tuple(c), r, srgb("#ff8a1f"), (-0.08 * (1 if c.x > 0 else -1), -1, -0.1), None, 0, 0.42, (22, 16))
        # A light in the eye makes him kind.
        shine = sphere("shine", 0.03, tuple(c + Vector((-0.085, -0.243, 0.012))), (1, 0.5, 1), 10, 6, "glow")
        paint(shine, (0.62, 0.62, 0.62))
        parts.append(shine)
    for s in (1, -1):
        feeler = tube("feeler", [H + Vector((s * 0.42, 0.08, 0.22)), H + Vector((s * 0.63, 0.04, 0.3)), H + Vector((s * 0.78, 0.0, 0.2))], [0.034, 0.026, 0.016], 7, "skin")
        apply(feeler, "SUBSURF", levels=1)
        knob = sphere("knob", 0.05, tuple(H + Vector((s * 0.785, 0.0, 0.17))), segments=12, rings=8, mat="skin")
        for o in (feeler, knob):
            paint(o, VIOLET_D)
        parts += [feeler, knob]
    top = join(parts, "head")
    bake_ao(top, 0.42, 0.33, 18, ground=False)
    child(top, "kanka_head", NECK, root)
    hang(upper_lids(eyes, r, -15, 0, 0.24), "kanka_lids", (0, eyes[0].y, eyes[0].z), top, NECK)

    # A wide mouth that can become an O: the game stretches it around its middle.
    wide = 0.35
    curl = lambda x: 0.95 * x * x  # noqa: E731
    hollow = sphere("hollow", 1.0, (0, 0, 0), (wide, 0.1, 0.12), 30, 16, "mouth")
    for v in hollow.data.vertices:
        v.co.z = v.co.z * (0.42 if v.co.z > 0 else 1.1) + curl(v.co.x)
        v.co.y += 0.75 * v.co.x**2
    paint(hollow, srgb("#2a0f38"))
    # A blue tongue, as after a bowl of blueberries.
    tongue = rounded("tongue", [(0.15, 0.02, -0.07), (0.17, -0.07, -0.06), (0.19, -0.12, -0.13), (0.197, -0.11, -0.215)], [0.06, 0.088, 0.084, 0.05], 12, "skin")
    for v in tongue.data.vertices:
        v.co.y = -0.1 + (v.co.y + 0.1) * 0.62 if v.co.z < -0.08 else v.co.y
    paint(tongue, lambda p, n, m: mix(mix(INK, GRAPE, 0.3), INK_L, 0.35 + 0.45 * n.z - 0.25 * n.y))
    teeth = []
    for x, turn in ((-0.22, -7), (-0.13, 4), (0.095, -3)):
        tooth = cube("tooth", (0.082, 0.036, 0.085), (x, -0.095 + 0.75 * x * x, 0.012 + curl(x)), (0, math.radians(turn), 0), 0.015, 2, "tooth")
        paint(tooth, srgb("#fffaf0"))
        teeth.append(tooth)
    lip = tube("lip", [(math.cos(a) * wide, -0.045 - 0.025 * math.sin(a) ** 2 + 0.75 * (math.cos(a) * wide) ** 2, math.sin(a) * (0.052 if math.sin(a) > 0 else 0.134) + curl(math.cos(a) * wide)) for a in [i / 30 * 2 * math.pi for i in range(31)]], 0.022, 7, "skin", cap=False)
    paint(lip, lambda p, n, m: mix(INK_D, mix(VIOLET, INK, 0.55), 0.4 + 0.6 * n.z))
    dribble = tube("dribble", [(-0.3, 0.02, 0.05), (-0.318, 0.018, -0.02), (-0.32, 0.02, -0.09), (-0.318, 0.028, -0.15)], [0.016, 0.021, 0.019, 0.03], 8, "glass")
    paint(dribble, INK)
    mouth = join([hollow, tongue, *teeth, lip, dribble], "mouth")
    mouth.matrix_basis = Matrix.LocRotScale(lips, Euler((math.radians(-8), math.radians(-3), 0)), None)
    bake_transform(mouth)
    hang(mouth, "kanka_mouth", lips, top, NECK)

    # The nose, writing downwards.
    pen, tip = nib()
    at = H + Vector((0, -0.44, 0.03))
    lie = Euler((math.radians(38), 0, 0)).to_matrix().to_4x4()
    pen.matrix_basis = Matrix.Translation(at) @ lie
    bake_transform(pen)
    tip = at + lie.to_3x3() @ tip
    hang(pen, "kanka_nose", at, top, NECK)
    drop = lathe("drop", [(0.0, 0.0), (0.01, -0.025), (0.028, -0.07), (0.058, -0.125), (0.07, -0.165), (0.064, -0.205), (0.04, -0.235), (0.0, -0.246)], 16, "glass")
    paint(drop, lambda p, n, m: mix(INK, INK_L, 0.2 + 0.35 * n.z))
    drop.location = tip
    hang(drop, "kanka_drop", tip, pen, at)

    # Brows like two strokes of a brush.
    for s, side in ((1, "l"), (-1, "r")):
        brow = rounded("brow", [H + Vector(o) for o in ((s * 0.05, -0.5, 0.5), (s * 0.15, -0.54, 0.515), (s * 0.3, -0.5, 0.45), (s * 0.45, -0.4, 0.335))], [0.03, 0.052, 0.044, 0.008], 9, "skin")
        paint(brow, lambda p, n, m: mix(INK_D, INK, 0.35 + 0.65 * n.z))
        hang(brow, f"kanka_brow_{side}", H + Vector((s * 0.24, -0.49, 0.46)), top, NECK)

    # The moustache is the flourish under a signature: thick and thin, with a loop at each end.
    halves = []
    for s in (1, -1):
        line = [(0.02, -0.5, -0.12), (0.14, -0.575, -0.175), (0.31, -0.58, -0.185), (0.5, -0.5, -0.13), (0.66, -0.43, -0.13), (0.8, -0.4, -0.05), (0.83, -0.4, 0.08), (0.74, -0.41, 0.15), (0.64, -0.42, 0.09), (0.67, -0.425, 0.0), (0.75, -0.43, 0.0)]
        halves.append(flourish("half", [H + Vector((s * x, y, z)) for x, y, z in line], [0.036, 0.062, 0.068, 0.05, 0.032, 0.028, 0.03, 0.027, 0.022, 0.018, 0.012]))
    # On one side the pen went back once more.
    swing = flourish("swing", [H + Vector(o) for o in ((-0.32, -0.6, -0.17), (-0.52, -0.53, -0.25), (-0.76, -0.46, -0.27), (-0.98, -0.42, -0.18))], [0.02, 0.034, 0.024, 0.005], 8)
    hang(join([*halves, swing], "tash"), "kanka_tash", H + Vector((0, -0.48, -0.13)), top, NECK)

    # The hat sits a little askew.
    paper, quill, foot = hat()
    at = H + Vector((0, 0.04, 0.5))
    lie = Matrix.LocRotScale(at, Euler((math.radians(-9), math.radians(4), 0)), None)
    for o in (paper, quill):
        o.matrix_basis = lie
        bake_transform(o)
    bake_ao(paper, 0.4, 0.3, 16, ground=False, others=(quill,))
    hang(paper, "kanka_helmet", at, top, NECK)
    hang(quill, "kanka_plume", lie @ foot, paper, at)


def shoulder(s):
    """A short sleeve that pinches, with an epaulette: a seal of red wax with golden fringes."""
    S = Vector((s * SHOULDER, 0, 0.4))
    line = [S + Vector(o) for o in ((-s * 0.12, 0.0, 0.08), (s * 0.06, -0.01, 0.05), (s * 0.24, -0.03, -0.06), (s * 0.36, -0.06, -0.2))]
    sleeve = tube("sleeve", [curve(line, i / 8) for i in range(9)], [0.17, 0.215, 0.225, 0.22, 0.21, 0.195, 0.18, 0.17, 0.165], 18, "cloth")
    paint(sleeve, lambda p, n, m: mix(WINE_D, mix(WINE, WINE_L, 0.4), 0.45 + 0.5 * n.z))
    end, along = curve(line, 1.0), (curve(line, 1.0) - curve(line, 0.9)).normalized()
    cuff = lathe("cuff", [(0.11, -0.05), (0.175, -0.055), (0.2, -0.02), (0.2, 0.03), (0.18, 0.05), (0.11, 0.045)], 18, "cloth")
    cuff.matrix_basis = Matrix.LocRotScale(end, Vector((0, 0, 1)).rotation_difference(along), None)
    paint(cuff, lambda p, n, m: mix(PAPER_D, PAPER, 0.6 + 0.4 * n.z))
    up = Vector((s * 0.5, -0.28, 0.82)).normalized()
    at = S + Vector((s * 0.13, -0.02, 0.235))
    wax = seal(0.25, 5 + s)
    wax.matrix_basis = Matrix.LocRotScale(at, Vector((0, 0, 1)).rotation_difference(up), None)
    out = [sleeve, cuff, wax]
    side = Vector((0, 1, 0)).cross(up).normalized() * s
    for k in range(9):
        a = math.radians(-100 + 25 * k)
        way = side * math.cos(a) + Vector((0, 1, 0)) * math.sin(a)
        p = at + way * 0.215 - up * 0.0
        fringe = tube("fringe", [p, p + way * 0.05 - up * 0.05, p + way * 0.065 - Vector((0, 0, 0.17))], [0.03, 0.033, 0.024], 6, "gold")
        paint(fringe, lambda q, n, m: mix(GOLD_D, GOLD_L, 0.6 + 0.3 * n.z))
        out.append(fringe)
    return S, end, out


def inky(o, places):
    """Gloves of somebody who dips his fingers into everything."""
    return recolour(o, lambda p, n, c: mix(c, mix(INK, INK_D, 0.4), 0.9 * max(smoothstep(1.0, 0.55, (p - Vector(at)).length / size + 0.35 * fbm(p, 2, 7.0, 2)) for at, size in places)) if min(c) > 0.25 else c)


def arms(root):
    skin = lambda p, n, m: mix(VIOLET_D, VIOLET, 0.35 + 0.4 * n.z - 0.2 * n.y)  # noqa: E731
    # Right: an inkpot as large as a honey pot. It is held out like a toast.
    S, end, sleeve = shoulder(-1)
    G = Vector((-1.36, -0.62, 0.2))
    axis = Vector((0.06, -0.12, 1)).normalized()
    wrist = G + Vector((0.12, 0.17, -0.06))
    arm = limb([end - Vector((0.0, 0, -0.06)), end + Vector((-0.1, -0.06, -0.12)), wrist + Vector((0.02, 0.17, -0.1)), wrist], [0.115, 0.105, 0.09, 0.085], skin)
    a = join([*sleeve, arm, inky(fist(G, axis, wrist, 0.045, 1.2), [(G + Vector((-0.06, -0.1, -0.02)), 0.13)])], "arm")
    bake_ao(a, 0.4, 0.3, 12, ground=False)
    child(a, "kanka_arm_a", S, root)
    profile = [(0.0, -0.3), (0.2, -0.3), (0.235, -0.27), (0.25, -0.22), (0.3, -0.1), (0.315, 0.0), (0.3, 0.1), (0.25, 0.17), (0.225, 0.2), (0.235, 0.24), (0.26, 0.27), (0.25, 0.3), (0.215, 0.3), (0.205, 0.26), (0.2, 0.2), (0.21, 0.18)]
    pot = lathe("pot", profile, 28, "china")
    paint(pot, lambda p, n, m: mix(mix(CHINA_D, CHINA, smoothstep(-0.3, 0.15, p.z + 0.15 * n.z)), GOLD, 1.0 if p.z > 0.245 else 0.0))
    filled = lathe("filled", [(0.0, 0.255), (0.2, 0.25), (0.215, 0.235)], 24, "glass")
    paint(filled, INK)
    # It has run over more than once.
    runs = []
    for turn, long in ((-62, 0.2), (-12, 0.34), (22, 0.17), (150, 0.2), (215, 0.3)):
        t = math.radians(turn)
        line = []
        for i in range(7):
            z = 0.3 - long * i / 6
            r = 0.262 if z > 0.24 else 0.243 if z > 0.17 else 0.32 - 0.16 * abs(z) ** 1.4
            line.append((math.sin(t) * r, -math.cos(t) * r, z))
        run = tube("run", [(math.sin(t) * 0.2, -math.cos(t) * 0.2, 0.285), *line], [0.034, 0.05, 0.046, 0.036, 0.03, 0.03, 0.036, 0.046], 8, "glass")
        paint(run, lambda p, n, m: mix(INK_D, INK, 0.6 + 0.4 * n.z))
        runs.append(run)
    handle = tube("handle", [(0.27, 0, 0.12), (0.4, 0, 0.16), (0.47, 0, 0.05), (0.46, 0, -0.08), (0.38, 0, -0.17), (0.25, 0, -0.17)], [0.045, 0.045, 0.045, 0.045, 0.045, 0.045], 10, "china")
    apply(handle, "SUBSURF", levels=1)
    paint(handle, lambda p, n, m: mix(CHINA_D, CHINA, 0.6 + 0.4 * n.z))
    mug = join([pot, filled, *runs, handle], "pot")
    mug.matrix_basis = Matrix.Translation(G) @ turned(axis, (1, 0.35, 0)) @ Matrix.Translation(Vector((-0.465, 0, 0.0)))
    bake_transform(mug)
    bake_ao(mug, 0.35, 0.3, 14, ground=False)
    hang(mug, "kanka_pot", G, a, S)

    # Left: the hand lies on the finest belly in the world.
    S, end, sleeve = shoulder(1)
    at = on_ball(46, 73, 0.085)
    out = (at - C).normalized()
    fingers = Vector((-0.86, -0.4, -0.1))
    fingers = (fingers - out * fingers.dot(out)).normalized()
    wrist = at - fingers * 0.2 + out * 0.03
    arm = limb([end - Vector((0.0, 0, -0.06)), end + Vector((0.09, -0.08, -0.13)), wrist - fingers * 0.18 + out * 0.1, wrist], [0.115, 0.105, 0.09, 0.085], skin)
    hand = palm(at, fingers, out.cross(fingers) * -1, 1.2, 0.24, 0.42)
    b = join([*sleeve, arm, inky(hand, [(at + fingers * 0.33, 0.16), (at + fingers * 0.2 + Vector((0, 0, 0.2)), 0.12)])], "arm")
    bake_ao(b, 0.4, 0.3, 12, ground=False)
    child(b, "kanka_arm_b", S, root)


def legs(root):
    parts = []
    for s in (1, -1):
        parts.append(limb([(s * 0.26, 0.02, -1.12), (s * 0.33, -0.02, -1.34), (s * 0.36, 0.0, -1.5)], [0.15, 0.125, 0.11], lambda p, n, m: mix(srgb("#cfc2dc"), srgb("#fff6ea"), 0.5 + 0.5 * n.z) if (p.z * 11) % 1 < 0.5 else mix(WINE_D, WINE, 0.5 + 0.5 * n.z), "cloth", 12, 1))
        parts.append(shoe((s * 0.37, -0.02, -1.6), s, srgb("#84202a"), srgb("#1f1518"), PAPER, 1.12, GOLD, 16))
    o = join(parts, "legs")
    bake_ao(o, 0.4, 0.35, 14, ground=False)
    child(o, "kanka_legs", HIP, root)


def kanka():
    neck = sphere("neck", 0.4, (0, 0.0, 0.74), (1.05, 1.0, 0.5), 18, 10, "skin")
    paint(neck, VIOLET_D)
    root = join([neck], "kanka")
    ball(root)
    coat(root)
    trunk = join([root, napkin(root)], "kanka")
    bake_ao(trunk, 0.4, 0.3, 14, ground=False)
    head(trunk)
    arms(trunk)
    legs(trunk)
    for s, side in ((1, "l"), (-1, "r")):
        at = (s * 0.24, 0.84, 0.42)
        child(film_wing("w", 2.35, 1.0, at, (s * 1.0, 0.3, 0.46), side=s, bend=0.1), f"kanka_wing_{side}", at, trunk)
        at = (s * 0.24, 0.9, 0.24)
        child(film_wing("w", 1.8, 0.78, at, (s * 1.0, 0.45, -0.06), side=s, bend=0.1), f"kanka_wing2_{side}", at, trunk)
    return trunk


if __name__ == "__main__":
    reset()
    figure = kanka()
    tidy_uv([figure], ("eye", "film"))
    export("kanka.glb", [figure])

"""The insects: swarm mosquito, three captains, Hraběnka Komárula, and Jiskra the firefly.

Exports public/models/bugs.glb. The small mosquito is one object (it is instanced); the others are
an empty-like root mesh with child parts whose origins are their pivots, animated by the game.
bosses.py uses the same helpers for the three big captains.
Front is -Y, up is +Z.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403

OUT = []


def child(obj, name, at, parent):
    """Gives `obj` (modelled in the parent's space) a pivot and attaches it."""
    bake_transform(obj)
    obj.data.transform(Matrix.Translation(-Vector(at)))
    obj.location = at
    obj.name = name
    obj.data.name = name
    obj.parent = parent
    return obj


def stripes(p, axis_z, dark, light, count, phase=0.0, sharp=6):
    s = math.sin((axis_z + phase) * count * math.pi * 2)
    return mix(dark, light, 0.5 + 0.5 * math.tanh(s * sharp))


def film_wing(name, length, width, root, direction, up=(0, 0, 1), side=1, bend=0.06):
    """A thin insect wing (material `film`): a leaf-shaped, slightly cambered sheet with UVs."""
    d = Vector(direction).normalized()
    n = Vector(up).normalized()
    w = d.cross(n).normalized() * side
    verts, faces, uvs = [], [], []
    nu, nv = 10, 6
    for i in range(nu + 1):
        t = i / nu
        half = width * (math.sin(math.pi * min(1, t**0.62)) ** 0.75) * (0.55 + 0.45 * t)
        for j in range(nv + 1):
            s = j / nv
            offset = (s - 0.32) * 2 * half * 0.5
            p = Vector(root) + d * (length * t) + w * offset + n * (bend * math.sin(math.pi * t) * length * 0.5 - 0.1 * t * t * length)
            verts.append(p)
            uvs.append((t, s))
    for i in range(nu):
        for j in range(nv):
            a = i * (nv + 1) + j
            faces.append((a, a + 1, a + nv + 2, a + nv + 1))
    obj = from_data(name, verts, faces, "film")
    layer = obj.data.uv_layers.new(name="UVMap")
    for poly in obj.data.polygons:
        for li in poly.loop_indices:
            layer.data[li].uv = uvs[obj.data.loops[li].vertex_index]
    paint(obj, (1, 1, 1))
    return obj


def abdomen(name, points, radii, dark, light, belly, bands=5, segments=18, detail=5):
    """A curved, segmented mosquito belly, translucent red underneath."""
    pts = [Vector(p) for p in points]
    path, rad = [], []
    n = len(pts) - 1
    count = bands * detail
    for i in range(count + 1):
        t = i / count * n
        k = min(int(t), n - 1)
        f = t - k
        p0, p1, p2, p3 = pts[max(k - 1, 0)], pts[k], pts[k + 1], pts[min(k + 2, n)]
        path.append(0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f**3))
        r = radii[k] + (radii[k + 1] - radii[k]) * smoothstep(0, 1, f)
        ring = (i % detail) / detail
        rad.append(r * (1 + 0.07 * math.sin(math.pi * ring)) if i < count else r)
    obj = tube(name, path, rad, segments, "skin")
    total = len(path)
    idx = {}
    for i in range(total):
        for s in range(segments):
            idx[i * segments + s] = i / (total - 1)
    mesh = obj.data
    layer = mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            t = idx.get(vi, 1.0)
            nrm = mesh.vertices[vi].normal
            band = (t * bands) % 1.0
            c = mix(light, dark, smoothstep(0.32, 0.42, band) * smoothstep(1.0, 0.92, band))
            under = smoothstep(0.1, -0.75, nrm.z)
            c = mix(c, belly, under * 0.85)
            layer.data[li].color = (*c, 1.0)
    return shade_smooth(obj)


def bug_eye(center, radius, color, gaze=(0, -1, 0.05), lid=None, tilt=0.0, pupil=0.36, detail=(28, 20)):
    """A glossy eye with iris and pupil painted by direction, optionally with a grumpy lid."""
    g = Vector(gaze).normalized()
    # A coarse eye is turned so that its rings run around the gaze: then iris and pupil stay round.
    turn = (0, 0, 0) if detail == (28, 20) else Vector((0, 0, 1)).rotation_difference(g).to_euler()
    eye = sphere("eye", radius, center, segments=detail[0], rings=detail[1], mat="eye", rotation=turn)
    c = Vector(center)
    # The game draws iris and pupil from the UVs: u = angle from the gaze / pi, v = pupil / pi.
    paint(eye, color)
    layer = eye.data.uv_layers.new(name="UVMap")
    for poly in eye.data.polygons:
        for li in poly.loop_indices:
            d = (eye.data.vertices[eye.data.loops[li].vertex_index].co - c).normalized()
            layer.data[li].uv = (math.acos(max(-1, min(1, d.dot(g)))) / math.pi, pupil / math.pi)
    parts = [eye]
    if lid:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=radius * 1.07)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < radius * 0.12], context="VERTS")
        cap = from_bmesh("lid", bm, "skin")
        apply(cap, "SOLIDIFY", thickness=radius * 0.06, offset=-1)
        shade_smooth(cap)
        paint(cap, lid)
        cap.matrix_basis = Matrix.LocRotScale(c, Euler((math.radians(18), math.radians(tilt), 0)), None)
        bake_transform(cap)
        parts.append(cap)
    return parts


# --------------------------------------------------------------------------- swarm mosquito

PLUM, CREAM, BLOOD = srgb("#4b2a5e"), srgb("#f2dcc0"), srgb("#ff3b4e")


def small_mosquito(name, armored):
    parts = []
    thorax = sphere("thorax", 0.17, (0, 0, 0.02), (0.95, 1.15, 1.05), 16, 12, "skin")
    paint(thorax, lambda p, n, m: mix(srgb("#7a4a8e"), srgb("#3a1f4c"), smoothstep(0.5, -0.6, n.z)))
    parts.append(thorax)
    parts.append(abdomen("belly", [(0, 0.12, -0.02), (0, 0.32, -0.06), (0, 0.52, -0.19), (0, 0.63, -0.38)], [0.1, 0.165, 0.14, 0.03], PLUM, CREAM, BLOOD, 4, 12, 4))
    head = sphere("head", 0.13, (0, -0.22, 0.03), (1.05, 0.95, 0.95), 16, 12, "skin")
    paint(head, srgb("#6b3f7e"))
    parts.append(head)
    for s in (1, -1):
        parts += bug_eye((s * 0.095, -0.285, 0.065), 0.088, srgb("#ff5a2a"), (s * -0.15, -1, 0.05), srgb("#5a3370"), s * -24, 0.42)
        ant = tube("ant", [(s * 0.04, -0.27, 0.14), (s * 0.1, -0.38, 0.24), (s * 0.17, -0.44, 0.25)], [0.012, 0.009, 0.003], 5, "skin")
        paint(ant, srgb("#3a1f4c"))
        parts.append(ant)
        for k, (y, out, back) in enumerate([(-0.06, 0.3, -0.12), (0.03, 0.36, 0.08), (0.1, 0.32, 0.3)]):
            leg = tube("leg", [(s * 0.1, y, -0.08), (s * out, y + back * 0.4, 0.03), (s * (out + 0.06), y + back, -0.24), (s * (out + 0.02), y + back * 1.2, -0.4)], [0.017, 0.013, 0.01, 0.004], 5, "skin")
            paint(leg, srgb("#3a1f4c"))
            parts.append(leg)
    beak = tube("beak", [(0, -0.33, 0.0), (0, -0.5, -0.05), (0, -0.7, -0.13)], [0.026, 0.015, 0.004], 8, "gold")
    paint(beak, srgb("#e0a94a"))
    parts.append(beak)
    if armored:
        helmet = sphere("helmet", 0.155, (0, -0.19, 0.075), (1.1, 1.05, 1.0), 18, 12, "metal")
        bm = bmesh.new()
        bm.from_mesh(helmet.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 0.1], context="VERTS")
        bm.to_mesh(helmet.data)
        bm.free()
        apply(helmet, "SOLIDIFY", thickness=0.018, offset=1)
        paint(helmet, lambda p, n, m: mix(srgb("#c21f33"), srgb("#ff6a5c"), smoothstep(0.1, 0.24, p.z)))
        spike = lathe("spike", [(0.035, 0), (0.02, 0.05), (0.0, 0.16)], 10, "gold")
        spike.location = (0, -0.19, 0.225)
        paint(spike, srgb("#ffd36b"))
        parts += [helmet, spike]
    body = join(parts, name)
    bake_ao(body, 0.5, 0.3, 16, ground=False)
    # Wings stay in the same object; the game flaps the `film` faces around x = 0.07.
    wings = [film_wing("w", 0.62, 0.26, (s * 0.07, 0.02, 0.16), (s * 1.0, 0.42, 0.12), side=s) for s in (1, -1)]
    out = join([body, *wings], name)
    OUT.append(out)
    return out



# -------------------------------------------------------------------------------- captains

JACKETS = {"a": ("#b3203a", "#6d1532"), "b": ("#2f6d8f", "#173a55"), "c": ("#7a3fb0", "#40206a")}


def captain(tag):
    light, dark = (srgb(c) for c in JACKETS[tag])
    skin_l, skin_d = srgb("#8a5a9c"), srgb("#4a2a5e")
    # Torso in a uniform.
    torso = voxel_union(
        [sphere("t1", 0.46, (0, 0, 0.08), (1.05, 0.9, 1.0)), sphere("t2", 0.36, (0, -0.05, -0.28), (1.05, 0.95, 0.9)), sphere("t3", 0.24, (0.36, 0, 0.22)), sphere("t4", 0.24, (-0.36, 0, 0.22))],
        "torso", voxel=0.03, smooth=8, mat="cloth",
    )
    decimate(torso, 1100)
    paint(torso, lambda p, n, m: srgb("#fff0dc") if abs(p.x) < 0.045 + 0.05 * smoothstep(-0.4, 0.4, p.z) and n.y < -0.3 else mix(dark, light, smoothstep(-0.5, 0.4, p.z)))
    bits = [torso]
    for k in range(4):
        for s in (1, -1):
            b = sphere("b", 0.042, (s * 0.13, -0.41 + 0.05 * abs(k - 1), 0.22 - 0.17 * k), (1, 0.6, 1), 10, 8, "gold")
            paint(b, srgb("#ffd36b"))
            bits.append(b)
    for s in (1, -1):
        ep = sphere("ep", 0.2, (s * 0.46, 0, 0.38), (1.15, 0.95, 0.42), 16, 10, "gold")
        paint(ep, lambda p, n, m: mix(srgb("#b57f22"), srgb("#ffe08a"), smoothstep(0.3, 0.46, p.z)))
        bits.append(ep)
        for k in range(7):
            a = -1.2 + k * 0.4
            fringe = tube("fr", [(s * (0.46 + 0.2 * math.cos(a)), 0.17 * math.sin(a), 0.37), (s * (0.49 + 0.22 * math.cos(a)), 0.18 * math.sin(a), 0.22)], [0.032, 0.02], 6, "gold")
            paint(fringe, srgb("#e8b84a"))
            bits.append(fringe)
    collar = lathe("collar", [(0.24, 0.42), (0.3, 0.46), (0.31, 0.58), (0.27, 0.62), (0.22, 0.6)], 22, "gold")
    paint(collar, lambda p, n, m: mix(srgb("#c98a1c"), srgb("#ffe08a"), smoothstep(0.42, 0.6, p.z)))
    bits.append(collar)
    sash_pts = []
    for i in range(17):
        a = i / 16 * math.pi * 2
        sash_pts.append((0.47 * math.sin(a), -0.42 * math.cos(a), 0.02 - 0.32 * math.sin(a)))
    sash = tube("sash", sash_pts, 0.055, 8, "cloth", cap=False)
    paint(sash, srgb("#ffd36b") if tag != "a" else srgb("#4fb0ff"))
    bits.append(sash)
    root = join(bits, f"captain_{tag}")
    bake_ao(root, 0.6, 0.5, 20, ground=False)
    OUT.append(root)

    belly = abdomen("belly", [(0, 0.1, -0.35), (0, 0.3, -0.68), (0, 0.62, -1.02), (0, 1.02, -1.18), (0, 1.36, -1.08)], [0.25, 0.42, 0.42, 0.27, 0.03], PLUM, CREAM, BLOOD, 6, 20, 5)
    bake_ao(belly, 0.35, 0.5, 12, ground=False)
    child(belly, f"captain_{tag}_belly", (0, 0.05, -0.3), root)

    # Head.
    hx = []
    skull = sphere("skull", 0.38, (0, -0.02, 0.92), (1.05, 0.98, 1.0), 24, 16, "skin")
    paint(skull, lambda p, n, m: mix(skin_d, skin_l, smoothstep(0.6, 1.25, p.z)))
    hx.append(skull)
    for s in (1, -1):
        hx += bug_eye((s * 0.19, -0.29, 1.0), 0.2, srgb(["#ff7a2a", "#ffcf3a", "#7dff6a"]["abc".index(tag)]), (s * -0.12, -1, -0.12), skin_l, s * -20, 0.38)
        ant = tube("ant", [(s * 0.14, -0.12, 1.26), (s * 0.3, -0.24, 1.52), (s * 0.5, -0.3, 1.6)], [0.028, 0.02, 0.008], 7, "skin")
        paint(ant, skin_d)
        hx.append(ant)
    beak = tube("beak", [(0, -0.36, 0.86), (0, -0.62, 0.78), (0, -0.95, 0.64), (0, -1.12, 0.55), (0, -1.16, 0.53)], [0.085, 0.052, 0.032, 0.05, 0.06], 12, "gold")
    paint(beak, lambda p, n, m: mix(srgb("#ffdf8a"), srgb("#b8791e"), smoothstep(-0.4, -1.1, p.y)))
    hx.append(beak)
    # A magnificent moustache.
    for s in (1, -1):
        m_pts = [(s * 0.03, -0.42, 0.78), (s * 0.16, -0.47, 0.72), (s * 0.32, -0.42, 0.72), (s * 0.45, -0.34, 0.82), (s * 0.47, -0.3, 0.94)]
        r = {"a": [0.045, 0.075, 0.06, 0.03, 0.006], "b": [0.04, 0.055, 0.035, 0.02, 0.005], "c": [0.06, 0.1, 0.085, 0.045, 0.01]}[tag]
        mo = tube("mo", m_pts, r, 9, "skin")
        paint(mo, srgb({"a": "#3b1a12", "b": "#e8e2d6", "c": "#b3541e"}[tag]))
        hx.append(mo)
    if tag == "a":  # spiked helmet
        cap = lathe("cap", [(0.44, 1.12), (0.47, 1.13), (0.43, 1.19), (0.41, 1.32), (0.32, 1.5), (0.16, 1.6), (0.0, 1.62)], 26, "metal")
        paint(cap, lambda p, n, m: mix(srgb("#8f1d2f"), srgb("#ff5a52"), smoothstep(1.1, 1.6, p.z)))
        spike = lathe("spike", [(0.09, 1.58), (0.1, 1.62), (0.045, 1.67), (0.05, 1.74), (0.0, 1.98)], 14, "gold")
        paint(spike, srgb("#ffd36b"))
        plate = sphere("plate", 0.12, (0, -0.4, 1.31), (1, 0.35, 1.1), 14, 8, "gold")
        paint(plate, srgb("#ffd36b"))
        hx += [cap, spike, plate]
    elif tag == "b":  # bicorne
        rows = []
        for i in range(25):
            t = i / 24 * 2 - 1
            h = 0.52 * (1 - abs(t) ** 2.2) + 0.03
            rows.append((t * 0.78, h))
        verts, faces = [], []
        for y, k in ((-0.2, 1.0), (0.16, 1.06)):
            for x, h in rows:
                verts += [(x, y * (1 - 0.75 * abs(x / 0.78) ** 2), 1.12 - 0.1 * (x / 0.78) ** 2), (x, y * 0.6 * (1 - abs(x / 0.78) ** 2), 1.12 + h * k)]
        for side in (0, 1):
            o = side * 50
            for i in range(24):
                a = o + i * 2
                faces.append((a, a + 2, a + 3, a + 1) if side == 0 else (a, a + 1, a + 3, a + 2))
        for i in range(24):
            faces.append((i * 2 + 1, i * 2 + 3, 50 + i * 2 + 3, 50 + i * 2 + 1))
        hat = from_data("hat", verts, faces, "cloth")
        apply(hat, "WELD", merge_threshold=0.002)
        apply(hat, "SOLIDIFY", thickness=0.03, offset=0)
        shade_smooth(hat, 60)
        paint(hat, lambda p, n, m: srgb("#ffd36b") if p.z > 1.1 + 0.47 * (1 - abs(p.x / 0.78) ** 2.2) else mix(srgb("#16253f"), srgb("#37598a"), smoothstep(1.0, 1.7, p.z)))
        cockade = lathe("cockade", [(0, -0.02), (0.1, -0.02), (0.12, 0.0), (0.05, 0.03), (0, 0.03)], 16, "cloth")
        cockade.matrix_basis = Matrix.LocRotScale(Vector((0.18, -0.17, 1.4)), Euler((math.radians(80), 0, 0)), None)
        paint(cockade, lambda p, n, m: srgb("#ff5a4f"))
        hx += [hat, cockade]
    else:  # peaked cap, far too big
        crown = lathe("crown", [(0.36, 1.14), (0.38, 1.24), (0.56, 1.44), (0.55, 1.5), (0.3, 1.56), (0.0, 1.57)], 26, "cloth", 0.06, 4)
        for v in crown.data.vertices:
            v.co.z += 0.16 * smoothstep(0.1, -0.5, v.co.y) * smoothstep(1.2, 1.5, v.co.z)
        paint(crown, lambda p, n, m: srgb("#ffd36b") if 1.15 < p.z < 1.235 else mix(srgb("#40206a"), srgb("#8a4fc8"), smoothstep(1.2, 1.6, p.z)))
        vv, vf = [], []
        for j in range(4):
            for i in range(13):
                a = (i / 12 - 0.5) * 2.0
                r = 0.37 + 0.2 * j / 3 * math.cos(a * 0.75)
                vv.append((math.sin(a) * r, -math.cos(a) * r, 1.16 - 0.1 * (j / 3) ** 1.4))
        for j in range(3):
            for i in range(12):
                a = j * 13 + i
                vf.append((a, a + 1, a + 14, a + 13))
        visor = from_data("visor", vv, vf, "metal")
        apply(visor, "SOLIDIFY", thickness=0.025, offset=0)
        paint(visor, srgb("#2a1a3a"))
        badge = sphere("badge", 0.09, (0, -0.55, 1.47), (1, 0.4, 1.1), 12, 8, "gold")
        paint(badge, srgb("#ffd36b"))
        hx += [crown, visor, badge]
    head = join(hx, "head")
    bake_ao(head, 0.55, 0.35, 18, ground=False)
    child(head, f"captain_{tag}_head", (0, 0, 0.6), root)

    # Two arms up in front, holding the ring of the lantern; two on the hips; two dangling legs.
    limbs = []
    for s in (1, -1):
        paths = [
            ([(s * 0.44, -0.08, 0.2), (s * 0.68, -0.34, -0.02), (s * 0.3, -0.62, -0.26), (s * 0.06, -0.62, -0.4)], [0.075, 0.055, 0.045, 0.05]),
            ([(s * 0.4, 0.05, -0.02), (s * 0.86, 0.1, 0.02), (s * 0.8, 0.02, -0.32), (s * 0.44, -0.12, -0.36)], [0.07, 0.05, 0.042, 0.045]),
            ([(s * 0.2, 0.05, -0.45), (s * 0.4, 0.05, -0.78), (s * 0.3, 0.2, -1.15), (s * 0.38, 0.08, -1.4)], [0.075, 0.055, 0.04, 0.05]),
        ]
        for pts, r in paths:
            limb = tube("limb", pts, r, 8, "skin")
            apply(limb, "SUBSURF", levels=1)
            paint(limb, skin_d)
            limbs.append(limb)
        glove = sphere("glove", 0.085, (s * 0.06, -0.62, -0.4), (1, 1, 1.1), 12, 8, "cloth")
        paint(glove, srgb("#fff8ea"))
        boot = sphere("boot", 0.1, (s * 0.39, 0.0, -1.44), (0.85, 1.5, 0.75), 12, 8, "metal")
        paint(boot, srgb("#2a1a3a"))
        limbs += [glove, boot]
    child(join(limbs, "limbs"), f"captain_{tag}_limbs", (0, 0, 0), root)
    for s, side in ((1, "l"), (-1, "r")):
        w = film_wing("w", 1.75, 0.75, (s * 0.2, 0.3, 0.3), (s * 1.0, 0.35, 0.35), side=s, bend=0.1)
        child(w, f"captain_{tag}_wing_{side}", (s * 0.2, 0.3, 0.3), root)
    return root



# --------------------------------------------------------------------- lantern with a number


def number_lantern():
    parts = []
    globe = sphere("globe", 0.92, (0, 0, -1.22), (1.0, 0.92, 0.95), 32, 22, "lamp")
    paint(globe, (1, 1, 1))
    for z, r in ((-0.36, 0.42), (-2.07, 0.4)):
        ring = lathe("ring", [(r * 0.5, -0.05), (r, -0.06), (r * 1.1, 0.0), (r * 0.95, 0.07), (r * 0.45, 0.08)], 24, "gold")
        ring.location = (0, 0, z)
        paint(ring, lambda p, n, m: mix(srgb("#a8701c"), srgb("#ffdf8a"), smoothstep(-0.06, 0.08, p.z)))
        parts.append(ring)
    for k in range(6):
        a = k / 6 * math.pi * 2 + math.pi / 6
        rib = [(math.cos(a) * r * 1.0, math.sin(a) * r * 0.92, z) for r, z in [(0.4, -0.38), (0.74, -0.62), (0.935, -1.0), (0.955, -1.3), (0.8, -1.76), (0.4, -2.05)]]
        # Leave the front clear for the number.
        if abs(math.cos(a)) < 0.2 and math.sin(a) < 0:
            continue
        t = tube("rib", rib, 0.03, 6, "gold")
        paint(t, srgb("#d9a441"))
        parts.append(t)
    hook = tube("hook", [(0, 0, -0.3), (0, 0, -0.16), (0.1, 0, -0.05), (0, 0, 0.04), (-0.1, 0, -0.05), (-0.05, 0, -0.12)], 0.03, 8, "gold")
    paint(hook, srgb("#d9a441"))
    drop = lathe("drop", [(0.0, -2.42), (0.07, -2.33), (0.1, -2.2), (0.04, -2.12)], 14, "gold")
    paint(drop, srgb("#ffdf8a"))
    root = join([*parts, hook, drop], "lantern_number")
    child(globe, "lantern_number_globe", (0, 0, -1.22), root)
    OUT.append(root)


# --------------------------------------------------------------------------------- Komárula


def komarula():
    wine, wine_d, gold = srgb("#8f1740"), srgb("#3d0a22"), srgb("#ffd36b")
    face, face_d = srgb("#d9a3d0"), srgb("#8a5596")
    # Bodice.
    torso = voxel_union(
        [sphere("t1", 0.62, (0, 0, 0.55), (1.0, 0.78, 0.95)), sphere("t2", 0.42, (0, 0.02, -0.15), (1.0, 0.82, 1.2)), sphere("t3", 0.3, (0.52, 0.02, 0.78)), sphere("t4", 0.3, (-0.52, 0.02, 0.78))],
        "torso", voxel=0.035, smooth=10, mat="cloth",
    )
    decimate(torso, 1800)
    paint(torso, lambda p, n, m: mix(wine_d, srgb("#b81f52"), smoothstep(-0.5, 0.9, p.z + 0.2 * n.z)))
    parts = [torso]
    # Golden trims in a V, and little buttons between them.
    for s in (1, -1):
        trim = tube("trim", [(s * 0.46, -0.3, 1.02), (s * 0.4, -0.47, 0.7), (s * 0.24, -0.5, 0.25), (s * 0.1, -0.37, -0.1), (s * 0.05, -0.36, -0.42)], [0.04, 0.045, 0.04, 0.035, 0.03], 8, "gold")
        apply(trim, "SUBSURF", levels=1)
        paint(trim, gold)
        parts.append(trim)
    for k in range(4):
        button = sphere("button", 0.055, (0, -0.5 + 0.045 * abs(k - 0.6) ** 1.5, 0.72 - 0.24 * k), (1, 0.6, 1), 12, 8, "gold")
        paint(button, gold)
        parts.append(button)
    for s in (1, -1):
        sleeve = sphere("sl", 0.42, (s * 0.72, 0.03, 0.82), (1, 0.95, 0.9), 22, 16, "cloth")
        for v in sleeve.data.vertices:
            a = math.atan2(v.co.y - 0.03, v.co.z - 0.82)
            v.co.x += 0.0
            k = 1 + 0.06 * math.sin(a * 11)
            v.co.y = 0.03 + (v.co.y - 0.03) * k
            v.co.z = 0.82 + (v.co.z - 0.82) * k
        shade_smooth(sleeve)
        paint(sleeve, lambda p, n, m: mix(srgb("#5a0f2c"), srgb("#d13a68"), smoothstep(0.45, 1.2, p.z)))
        parts.append(sleeve)
    # Ruff: a pleated collar, the pride of the countess.
    verts, faces = [], []
    n = 96
    for i in range(n):
        a = i / n * 2 * math.pi
        wave = math.sin(i / n * 2 * math.pi * 24)
        back = 0.5 + 0.5 * math.cos(a)
        for r, lift in ((0.3, 0.0), (0.62, 0.03), (0.98 + 0.26 * back, 0.1)):
            verts.append((math.sin(a) * r, math.cos(a) * r * 0.92, 1.22 + lift + wave * 0.075 * (r - 0.22) + 0.34 * back * (r - 0.3)))
    for i in range(n):
        for j in range(2):
            a, b = i * 3 + j, ((i + 1) % n) * 3 + j
            faces.append((a, b, b + 1, a + 1))
    ruff = from_data("ruff", verts, faces, "cloth")
    apply(ruff, "SOLIDIFY", thickness=0.03, offset=0)
    paint(ruff, lambda p, n_, m: mix(srgb("#cfc3e6"), srgb("#ffffff"), smoothstep(0.35, 1.05, math.hypot(p.x, p.y))))
    parts.append(ruff)
    brooch = sphere("brooch", 0.13, (0, -0.52, 1.02), (1, 0.5, 1.2), 16, 10, "crystal")
    paint(brooch, srgb("#ff3b6b"))
    frame = lathe("frame", [(0.12, -0.02), (0.18, -0.02), (0.18, 0.03), (0.12, 0.04)], 20, "gold")
    frame.matrix_basis = Matrix.LocRotScale(Vector((0, -0.51, 1.02)), Euler((math.radians(90), 0, 0)), Vector((1, 1.2, 1)))
    paint(frame, gold)
    parts += [brooch, frame]
    root = join(parts, "komarula")
    bake_ao(root, 0.55, 0.7, 20, ground=False)
    OUT.append(root)

    # The enormous striped belly, worn like a bustle gown.
    belly = abdomen("belly", [(0, 0.05, -0.35), (0, 0.3, -1.0), (0, 0.85, -1.85), (0, 1.75, -2.5), (0, 2.85, -2.6), (0, 3.6, -2.25)], [0.42, 0.95, 1.22, 1.08, 0.62, 0.05], srgb("#4a0c26"), srgb("#e8a53c"), srgb("#ff2f55"), 8, 32, 7)
    ruffles = []
    for k, (y, z, r, tilt) in enumerate([(0.13, -0.62, 0.72, 14), (0.5, -1.4, 1.17, 30)]):
        rv, rf = [], []
        for i in range(72):
            a = i / 72 * 2 * math.pi
            w = 0.09 * math.sin(a * 18)
            for q, d in ((0.94, 0.05), (1.12, -0.12), (1.22 + w * 0.6, -0.34 + w)):
                rv.append((math.cos(a) * r * q, math.sin(a) * r * q, d))
        for i in range(72):
            for j in range(2):
                a, b = i * 3 + j, ((i + 1) % 72) * 3 + j
                rf.append((a, b, b + 1, a + 1))
        f = from_data("ruffle", rv, rf, "cloth")
        apply(f, "SOLIDIFY", thickness=0.03, offset=0)
        f.matrix_basis = Matrix.LocRotScale(Vector((0, y, z)), Euler((math.radians(tilt), 0, 0)), None)
        bake_transform(f)
        paint(f, lambda p, n_, m, k=k: mix(srgb("#6d1532"), srgb("#ff7aa0") if k == 0 else srgb("#d13a68"), 0.5 + 0.5 * n_.z))
        ruffles.append(f)
    belly = join([belly, *ruffles], "belly")
    bake_ao(belly, 0.4, 0.8, 14, ground=False)
    child(belly, "komarula_belly", (0, 0.05, -0.35), root)

    # Head.
    H = Vector((0, -0.05, 2.15))
    skull = voxel_union([sphere("s1", 0.56, H, (0.98, 0.95, 1.02)), sphere("s2", 0.3, H + Vector((0, -0.18, -0.34)), (1.05, 1.0, 0.9)), sphere("s3", 0.24, H + Vector((0.27, -0.22, -0.2))), sphere("s4", 0.24, H + Vector((-0.27, -0.22, -0.2)))], "skull", voxel=0.03, smooth=9, mat="skin")
    decimate(skull, 1500)

    def make_up(p, n_, m):
        q = p - H
        c = mix(face_d, face, smoothstep(-0.55, 0.35, q.z - 0.3 * q.y))
        for s in (1, -1):
            d = (q - Vector((s * 0.34, -0.42, -0.2))).length
            c = mix(c, srgb("#ff6f9a"), 0.7 * smoothstep(0.22, 0.06, d))
        return c

    paint(skull, make_up)
    head = [skull]
    neck = tube("neck", [(0, 0.0, 1.1), (0, -0.01, 1.45), (0, -0.02, 1.75)], [0.2, 0.15, 0.19], 14, "skin")
    paint(neck, face_d)
    head.append(neck)
    lids, brows, jewels = [], [], []
    for s in (1, -1):
        c = H + Vector((s * 0.265, -0.41, 0.08))
        eye, lid = bug_eye(tuple(c), 0.265, srgb("#9dff3a"), (s * -0.1, -1, -0.08), srgb("#7a2fa0"), s * -16, 0.34)
        head.append(eye)
        lids.append(lid)
        for k in range(5):
            a = -0.5 + k * 0.36
            root_p = c + Vector((s * (0.2 * math.sin(a) + 0.03), -0.17, 0.2 * math.cos(a) + 0.02))
            tip = root_p + Vector((s * (0.12 + 0.2 * math.sin(a)), -0.12, 0.17 * math.cos(a) + 0.04))
            lash = tube("lash", [root_p, (root_p + tip) / 2 + Vector((0, -0.03, -0.02)), tip], [0.022, 0.016, 0.003], 6, "skin")
            paint(lash, srgb("#1a0716"))
            head.append(lash)
        brow = tube("brow", [c + Vector((s * -0.2, -0.17, 0.27)), c + Vector((s * 0.02, -0.2, 0.42)), c + Vector((s * 0.26, -0.1, 0.4))], [0.012, 0.03, 0.008], 7, "skin")
        paint(brow, srgb("#2a0c2e"))
        brows.append(brow)
        ant = [H + Vector((s * 0.2, -0.1, 0.5)), H + Vector((s * 0.55, -0.3, 0.95)), H + Vector((s * 1.0, -0.36, 1.05)), H + Vector((s * 1.25, -0.36, 0.86))]
        an = tube("an", ant, [0.035, 0.026, 0.02, 0.012], 7, "skin")
        apply(an, "SUBSURF", levels=1)
        paint(an, srgb("#5a2a66"))
        ball = sphere("ball", 0.075, tuple(ant[-1]), segments=12, rings=8, mat="gold")
        paint(ball, gold)
        head += [an, ball]
    nose = tube("nose", [H + Vector((0, -0.5, -0.12)), H + Vector((0, -0.85, -0.14)), H + Vector((0, -1.35, -0.3)), H + Vector((0, -1.85, -0.62)), H + Vector((0, -2.1, -0.86))], [0.12, 0.085, 0.06, 0.036, 0.008], 14, "gold")
    apply(nose, "SUBSURF", levels=1)
    paint(nose, lambda p, n_, m: mix(srgb("#ffe39a"), srgb("#c23a5a"), smoothstep(-0.9, -2.1, p.y)))
    ring = tube("ring", [tuple(H + Vector((0.1 * math.cos(a), -1.12, -0.24 + 0.1 * math.sin(a)))) for a in [i / 16 * 2 * math.pi for i in range(17)]], 0.028, 8, "gold", cap=False)
    paint(ring, gold)
    lips = sphere("lips", 0.1, tuple(H + Vector((0, -0.46, -0.36))), (1.5, 0.6, 0.62), 16, 10, "skin")
    paint(lips, srgb("#c2123f"))
    mole = sphere("mole", 0.032, tuple(H + Vector((0.27, -0.47, -0.32))), segments=10, rings=6, mat="skin")
    paint(mole, srgb("#2a0c18"))
    head += [nose, ring, lips, mole]
    # The hairdo: a towering swirl.
    turns, hair = 5.2, []
    pts, rad = [], []
    for i in range(110):
        t = i / 109
        a = t * turns * 2 * math.pi
        r = 0.5 * (1 - t) ** 0.8 + 0.03
        pts.append(H + Vector((math.cos(a) * r + 0.16 * t * t, math.sin(a) * r * 0.95 + 0.12 + 0.2 * t, 0.36 + t * 1.35)))
        rad.append(0.215 * (1 - t) ** 0.62 + 0.012)
    swirl = tube("swirl", pts, rad, 12, "skin")
    paint(swirl, lambda p, n_, m: mix(srgb("#3a1466"), srgb("#b56bff"), smoothstep(-0.7, 0.8, n_.z)))
    core = lathe("core", [(0.5, 0), (0.42, 0.4), (0.25, 0.85), (0.05, 1.25)], 20, "skin")
    core.location = H + Vector((0.03, 0.14, 0.32))
    paint(core, srgb("#3a1466"))
    head += [swirl, core]
    tiara = []
    for i in range(31):
        a = (i / 30 - 0.5) * 2.5
        spike = 0.1 + 0.2 * abs(math.sin(i / 30 * math.pi * 5)) * (1 - 0.45 * abs(i / 30 - 0.5) * 2)
        tiara += [(math.sin(a) * 0.57, -math.cos(a) * 0.54, 0.4), (math.sin(a) * 0.61, -math.cos(a) * 0.6, 0.4 + spike)]
    tf = [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(30)]
    ti = from_data("tiara", tiara, tf, "gold")
    apply(ti, "SOLIDIFY", thickness=0.035, offset=0)
    ti.location = H
    paint(ti, lambda p, n_, m: mix(srgb("#c98a1c"), srgb("#ffe9a8"), smoothstep(0.4, 0.7, p.z)))
    gem = sphere("gem", 0.085, tuple(H + Vector((0, -0.62, 0.52))), (1, 0.7, 1.25), 14, 10, "crystal")
    paint(gem, srgb("#ff3b6b"))
    jewels += [ti, gem]
    hd = join(head, "head")
    for o in (*lids, *brows, *jewels):
        bake_ao(o, 0.4, 0.3, 14, ground=False)
    bake_ao(hd, 0.5, 0.45, 18, ground=False)
    neck_at = Vector((0, 0, 1.35))
    child(hd, "komarula_head", neck_at, root)
    # What moves on its own: the lids turn around the line through both eyes, the tiara can be lost.
    for obj, name, at in (
        (join(lids, "lids"), "lids", H + Vector((0, -0.41, 0.08))),
        (brows[0], "brow_l", H + Vector((0.265, -0.55, 0.45))),
        (brows[1], "brow_r", H + Vector((-0.265, -0.55, 0.45))),
        (join(jewels, "tiara"), "tiara", H + Vector((0, 0, 0.45))),
    ):
        child(obj, f"komarula_{name}", at, root)
        obj.parent = hd
        obj.location = at - neck_at

    # Four arms with long gloves: one with a fan, one with a lorgnette.
    def arm(name, pts, pivot_at, extra=()):
        a = tube("arm", pts, [0.13, 0.1, 0.085, 0.075, 0.07], 10, "skin")
        apply(a, "SUBSURF", levels=1)
        mid = Vector(pts[2])
        far = Vector(pts[-1])
        paint(a, lambda p, n_, m: srgb("#fff3e2") if (p - far).length < (mid - far).length * 1.05 else face_d)
        hand = sphere("hand", 0.13, pts[-1], (1, 1, 1), 14, 10, "cloth")
        paint(hand, srgb("#fff3e2"))
        o = join([a, hand, *extra], name)
        bake_ao(o, 0.4, 0.3, 10, ground=False)
        return child(o, name, pivot_at, root)

    fan = []
    fv, ff = [], []
    for i in range(29):
        a = math.radians(-75 + i * 150 / 28)
        z = 0.05 * (1 if i % 2 else -1)
        for r in (0.18, 0.55, 1.0):
            fv.append((1.72 + math.sin(a) * r, -0.62 + z * r, 1.16 + math.cos(a) * r))
    for i in range(28):
        for j in range(2):
            q = i * 3 + j
            ff.append((q, q + 3, q + 4, q + 1))
    fan_o = from_data("fan", fv, ff, "cloth", smooth=False)
    apply(fan_o, "SOLIDIFY", thickness=0.02, offset=0)
    paint(fan_o, lambda p, n_, m: gold if (Vector((p.x - 1.72, 0, p.z - 1.16))).length > 0.9 else mix(srgb("#8f1740"), srgb("#ff7aa0"), ((Vector((p.x - 1.72, 0, p.z - 1.16))).length - 0.2) / 0.7))
    arm("komarula_arm_a", [(0.85, 0, 0.85), (1.25, -0.02, 0.45), (1.55, -0.3, 0.62), (1.68, -0.52, 0.92), (1.72, -0.6, 1.14)], (0.78, 0, 0.85), [fan_o])
    lor = tube("lor", [(-1.5, -0.7, 1.3), (-1.42, -0.8, 1.75)], 0.025, 7, "gold")
    paint(lor, gold)
    rings = []
    for dx in (-0.16, 0.16):
        rg = tube("rg", [(-1.42 + dx + 0.15 * math.cos(a), -0.8, 1.88 + 0.15 * math.sin(a)) for a in [i / 14 * 2 * math.pi for i in range(15)]], 0.022, 6, "gold", cap=False)
        paint(rg, gold)
        rings.append(rg)
    arm("komarula_arm_b", [(-0.85, 0, 0.85), (-1.3, -0.05, 0.5), (-1.52, -0.35, 0.75), (-1.52, -0.6, 1.08), (-1.5, -0.7, 1.28)], (-0.78, 0, 0.85), [lor, *rings])
    arm("komarula_arm_c", [(0.6, -0.1, 0.2), (1.05, -0.25, -0.15), (1.0, -0.6, -0.35), (0.7, -0.8, -0.3), (0.42, -0.85, -0.2)], (0.55, -0.05, 0.2))
    arm("komarula_arm_d", [(-0.6, -0.1, 0.2), (-1.05, -0.25, -0.15), (-1.0, -0.6, -0.35), (-0.7, -0.8, -0.3), (-0.42, -0.85, -0.2)], (-0.55, -0.05, 0.2))
    for s, side in ((1, "l"), (-1, "r")):
        w = film_wing("w", 4.6, 1.9, (s * 0.25, 0.42, 0.8), (s * 1.0, 0.45, 0.62), side=s, bend=0.12)
        child(w, f"komarula_wing_{side}", (s * 0.25, 0.42, 0.8), root)
        w2 = film_wing("w", 3.2, 1.3, (s * 0.25, 0.45, 0.5), (s * 1.0, 0.6, 0.02), side=s, bend=0.1)
        child(w2, f"komarula_wing2_{side}", (s * 0.25, 0.45, 0.5), root)


# ---------------------------------------------------------------------------------- Jiskra


def jiskra():
    head = sphere("head", 0.17, (0, -0.08, 0.12), (1.05, 0.98, 1.0), 22, 16, "skin")
    paint(head, lambda p, n, m: mix(srgb("#b5533c"), srgb("#ffb27a"), smoothstep(-0.05, 0.28, p.z)))
    parts = [head]
    for s in (1, -1):
        parts += bug_eye((s * 0.075, -0.205, 0.14), 0.082, srgb("#4f8bff"), (s * -0.06, -1, 0.04), None, 0, 0.55)
        shine = sphere("shine", 0.022, (s * 0.075 - 0.028, -0.279, 0.175), segments=8, rings=6, mat="glow")
        paint(shine, (0.6, 0.6, 0.6))
        parts.append(shine)
        a = tube("a", [(s * 0.05, -0.1, 0.27), (s * 0.11, -0.16, 0.38), (s * 0.18, -0.2, 0.41)], [0.012, 0.009, 0.007], 6, "skin")
        paint(a, srgb("#6b2f24"))
        ball = sphere("ball", 0.028, (s * 0.18, -0.2, 0.41), segments=10, rings=8, mat="glow")
        paint(ball, srgb("#ffd34a"))
        parts += [a, ball]
        for k in range(2):
            arm = tube("arm", [(s * 0.09, -0.02, -0.03 - 0.06 * k), (s * 0.19, -0.08, -0.08 - 0.06 * k), (s * 0.2, -0.16, -0.05 - 0.06 * k)], [0.02, 0.016, 0.02], 6, "skin")
            paint(arm, srgb("#6b2f24"))
            parts.append(arm)
    smile = tube("smile", [(-0.055, -0.245, 0.045), (-0.03, -0.255, 0.025), (0, -0.258, 0.018), (0.03, -0.255, 0.025), (0.055, -0.245, 0.045)], [0.004, 0.009, 0.011, 0.009, 0.004], 6, "skin")
    paint(smile, srgb("#4a1420"))
    chest = sphere("chest", 0.12, (0, 0.02, -0.06), (1, 1.05, 1), 16, 12, "skin")
    paint(chest, srgb("#8f3d2c"))
    root = join([*parts, smile, chest], "jiskra")
    bake_ao(root, 0.4, 0.2, 14, ground=False)
    OUT.append(root)
    tail = tube("tail", [(0, 0.08, -0.1), (0, 0.17, -0.18), (0, 0.28, -0.27), (0, 0.36, -0.36), (0, 0.4, -0.42)], [0.1, 0.155, 0.165, 0.12, 0.02], 18, "glow")
    apply(tail, "SUBSURF", levels=1)
    paint(tail, lambda p, n, m: mix(srgb("#ff9a2a"), srgb("#ffe45a"), smoothstep(0.08, 0.3, p.y)))
    child(tail, "jiskra_tail", (0, 0.08, -0.1), root)
    for s, side in ((1, "l"), (-1, "r")):
        w = film_wing("w", 0.5, 0.24, (s * 0.05, 0.06, 0.02), (s * 1.0, 0.5, 0.5), side=s, bend=0.1)
        child(w, f"jiskra_wing_{side}", (s * 0.05, 0.06, 0.02), root)


if __name__ == "__main__":
    reset()
    small_mosquito("mosquito", False)
    small_mosquito("mosquito_armored", True)
    for t in "abc":
        captain(t)
    number_lantern()
    komarula()
    jiskra()
    tidy_uv(OUT, ("eye", "film"))
    export("bugs.glb", OUT)
    if "--preview" in sys.argv:
        film = material("film")
        b = next(n for n in film.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Alpha"].default_value = 0.35
        lamp = material("lamp")
        b = next(n for n in lamp.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Emission Color"].default_value = (1, 0.6, 0.2, 1)
        b.inputs["Emission Strength"].default_value = 0.8
        by = {o.name: o for o in OUT}
        preview("bug-small", [by["mosquito"]], yaw=35, pitch=12, size=(700, 600), night=False, samples=24, ground=False)
        for t in "abc":
            preview(f"bug-captain-{t}", [by[f"captain_{t}"]], yaw=22, pitch=4, size=(700, 700), night=False, samples=24, ground=False)
        preview("bug-komarula", [by["komarula"]], yaw=24, pitch=4, size=(1000, 1000), night=False, samples=32, ground=False)
        preview("bug-jiskra", [by["jiskra"]], yaw=20, pitch=6, size=(600, 600), night=False, samples=24, ground=False)

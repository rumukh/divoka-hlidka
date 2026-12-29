"""The beasts of world 2: the pine marten, the Ural owl, a black cat and a ginger cat.

Exports public/models/beasts.glb. Built like the hunters (hunters.py): one skin on upright bones for each figure, moved by name in
src/view/round/marten.ts, owl.ts and cat.ts. The coats are painted for the shell fur (length of the hair in the fourth channel);
the feathers of the owl are cards of the materials `feather`, `streaked` and `barred`, whose shafts, lines and bars are
drawn by the game.

Front is -Y, up is +Z, the left side is at +X. To build only some of them: `-- marten owl`.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from lib import *  # noqa: E402,F403
from hunters import SIDES, around, drop, eyeball, lid, made, mirror, mirrored, near, profile, shaded, sheet  # noqa: E402

WITH_UV = ("feather", "streaked", "barred", "leather")


# ------------------------------------------------------------------------------- on four legs


def frame_of(joints, tail):
    """The skeleton. `joints`: places of its left side; `tail`: the joints of the tail and its tip."""
    bones = {"root": ((0, 0, 0), None)}
    for bone, parent in (("body", "root"), ("loin", "body"), ("hips", "loin"), ("ribs", "body"), ("chest", "ribs"), ("neck", "chest"), ("head", "neck")):
        bones[bone] = (joints[bone], parent)
    for i, at in enumerate(tail[:-1]):
        bones[f"tail{i + 1}"] = (at, f"tail{i}" if i else "hips")
    for s, n in SIDES:
        for bone, parent in (("arm", "chest"), ("fore", "arm"), ("paw", "fore"), ("thigh", "hips"), ("shin", "thigh"), ("foot", "shin"), ("toes", "foot")):
            x, y, z = joints[bone]
            bones[f"{bone}_{n}"] = ((s * x, y, z), parent if parent in ("chest", "hips") else f"{parent}_{n}")
    return bones


def trunk_of(bones, back, legs, paw, tail, tail_r):
    """Body, legs and tail out of clay. `back`: radii at hips, loin, body, ribs, chest, neck, head; `legs`: at the arm, elbow, wrist, thigh, knee, hock."""
    at = lambda bone: Vector(bones[bone][0])  # noqa: E731
    clay = Clay(0.1)
    names = ["hips", "loin", "body", "ribs", "chest", "neck", "head"]
    rump = at("hips") + Vector((0, 0.13, -0.02))
    clay.rod(rump, at("hips").lerp(at("loin"), 0.5), back[0], (back[0] + back[1]) / 2, "hips")
    line = [at("hips").lerp(at("loin"), 0.5), *[at(n) for n in names[1:]]]
    radii = [(back[0] + back[1]) / 2, *back[1:]]
    for i in range(len(line) - 1):
        clay.rod(line[i], line[i + 1], radii[i], radii[i + 1], ("loin", "body", "body", "ribs", "chest", "neck")[i])
    for s, n in SIDES:
        arm, elbow, wrist = at(f"arm_{n}"), at(f"fore_{n}"), at(f"paw_{n}")
        clay.rod(arm, elbow, legs[0], legs[1], f"arm_{n}", 0.08).rod(elbow, wrist, legs[1], legs[2], f"fore_{n}", 0.05)
        hip, knee, hock, ball = at(f"thigh_{n}"), at(f"shin_{n}"), at(f"foot_{n}"), at(f"toes_{n}")
        clay.oval(hip.lerp(knee, 0.35), (legs[3] * 0.78, legs[3], legs[3] * 1.25), f"thigh_{n}", (-28, 0, 0), 0.09).rod(knee, hock, legs[4], legs[5], f"shin_{n}", 0.06).rod(hock, ball, legs[5], legs[5] * 1.05, f"foot_{n}", 0.04)
        for base, bone, y, low in ((wrist, f"paw_{n}", -0.05, wrist.z), (ball, f"toes_{n}", -0.045, ball.z)):
            clay.oval((base.x, base.y + y * paw, 0.045 * paw), (0.072 * paw, 0.085 * paw, 0.045 * paw), bone, melt=0.035).rod((base.x, base.y, min(low, 0.1)), (base.x, base.y + y * paw * 0.5, 0.05 * paw), legs[2] * 1.02, 0.05 * paw, bone, 0.03)
            for k in range(4):
                a = (k - 1.5) * 0.38
                clay.oval((base.x + math.sin(a) * 0.088 * paw, base.y + (y - 0.05 - 0.035 * math.cos(a * 1.5)) * paw, 0.034 * paw), (0.027 * paw, 0.043 * paw, 0.034 * paw), bone, (0, 0, math.degrees(a) * 0.6), 0.015)
    clay.chain(tail, tail_r, [f"tail{i + 1}" for i in range(len(tail) - 1)], 0.06)
    return clay


def claws(bones, paw, colour, long=1.0):
    out = []
    for s, n in SIDES:
        for bone, y in ((f"paw_{n}", -0.05), (f"toes_{n}", -0.045)):
            x0, y0, _ = bones[bone][0]
            for k in range(4):
                a = (k - 1.5) * 0.38
                tip = Vector((x0 + math.sin(a) * 0.1 * paw, y0 + (y - 0.09 - 0.035 * math.cos(a * 1.5)) * paw, 0.034 * paw))
                claw = drop([tip + Vector((0, 0.02, 0.006)), tip + Vector((0, -0.012 * long, 0.006)), tip + Vector((0, -0.034 * long, -0.016))], [0.0115, 0.0105, 0.002], "claw", 4, steps=1)
                out.append(made(claw, colour, bone))
    return out


def fur_ear(at, tall, width, turn, bone, outside, inside, cup=0.07, rim=None, hair=(0.3, 0.12), grid=(8, 8)):
    """An ear like a little bowl: `width(v)` = half its width from the root (0) to the tip (1). `turn` in degrees."""
    nu, nv = grid
    q = Matrix.LocRotScale(Vector(at), Euler([math.radians(a) for a in turn]), None)

    def layer(out):
        def place(u, v):
            x = (u * 2 - 1) * width(v)
            return q @ Vector((x, cup * (1 - (u * 2 - 1) ** 2) * (1 - 0.5 * v) + out * (1 - abs(u * 2 - 1) ** 4) * (1 - v**4), v * tall))

        return place

    forward = q.to_3x3() @ Vector((0, -1, 0))
    back = made(sheet("ear", layer(0.022), nu, nv, "fur", look=-forward), outside, bone)
    bowl = made(sheet("bowl", layer(-0.004), nu, nv, "fur", look=forward), inside, bone)
    if rim:
        for o in (back, bowl):
            layer_ = o.data.color_attributes[COLOR]
            for loop in o.data.loops:
                p = q.inverted() @ o.data.vertices[loop.vertex_index].co
                v = max(0, min(1, p.z / tall))
                k = smoothstep(0.7, 0.95, max(abs(p.x) / max(width(v), 1e-3), v))
                layer_.data[loop.index].color = (*mix(layer_.data[loop.index].color[:3], rim, k), 1.0)
    for o, long in ((back, hair[0]), (bowl, hair[1])):
        set_hair(o, lambda p, n, long=long: long * (1 - 0.85 * smoothstep(0.6, 0.95, (q.inverted() @ p).z / tall)))
    return [back, bowl]


def whiskers(H, root, colour, long=0.36, rows=3):
    out = []
    for s, _ in SIDES:
        for k in range(rows):
            a = Vector(H) + Vector((s * root[0], root[1] + 0.02 * k, root[2] - 0.018 * k))
            d = Vector((s, -0.12 + 0.16 * k, 0.12 - 0.2 * k)).normalized()
            way = [a, a + d * long * 0.5 + Vector((0, 0, 0.022)), a + d * long + Vector((0, 0.03, -0.03))]
            hair = tube("whisker", [curve(way, i / 5) for i in range(6)], [0.0036, 0.0034, 0.003, 0.0025, 0.0018, 0.0008], 3, "tooth", cap=False)
            out.append(made(hair, colour, "head"))
    return out


def head_of(H, spec, bones):
    """Skull, jaw, tongue, nose and eyes, and the lids apart. All places in `spec` are counted from the middle of the head."""
    H = Vector(H)
    ex, ey, ez = spec["eye"]
    R = spec["ball"]
    tip, r0, r1 = Vector(spec["muzzle"][0]), *spec["muzzle"][1:]
    sk = spec["skull"]
    bones |= {"jaw": (H + Vector((0, tip.y * 0.25, tip.z - r1 * 0.7)), "head"), "tongue": (H + Vector((0, tip.y * 0.6, tip.z - r1 * 0.85)), "jaw")}
    eyes = []
    for s, n in SIDES:
        eyes.append(H + Vector((s * ex, ey, ez)))
        bones |= {f"lid_{n}": (tuple(eyes[-1]), "head"), f"low_{n}": (tuple(eyes[-1]), "head"), f"brow_{n}": (H + Vector((s * ex, ey - 0.02, ez + R[2])), "head"), f"lip_{n}": (H + Vector((s * r0 * 0.9, tip.y * 0.6, tip.z - r1 * 0.5)), "head")}
        for part in ("ear", "eartip"):
            x, y, z = spec["ear"]
            bones[f"{part}_{n}"] = (H + Vector((s * x, y, z + (0 if part == "ear" else spec["ear_tall"] * 0.5))), "head" if part == "ear" else f"ear_{n}")
    clay = Clay(0.06)
    clay.oval(H + Vector((0, 0.02, 0.01)), sk, "head").rod(H + Vector((0, tip.y * 0.3, tip.z * 0.6)), H + tip, r0, r1, "head", 0.09).rod(H + Vector((0, 0.03, 0)), bones["neck"][0], sk[0] * 0.8, sk[0] * 0.72, "head", 0.08)
    for i, (s, _) in enumerate(SIDES):
        clay.oval(H + Vector((s * sk[0] * 0.56, -sk[1] * 0.35, -sk[2] * 0.4)), (sk[0] * 0.52, sk[1] * 0.6, sk[2] * 0.48), "head").ball(eyes[i] + Vector((s * 0.004, R[1] * 0.36, 0.006)), R[0] * 1.2, "head", 0.04)
        if "pads" in spec:
            x, y, z, r = spec["pads"]
            clay.ball(H + Vector((s * x, y, z)), r, "head", 0.018)
        clay.ball(eyes[i], R[0] * 1.02, cut=True, melt=0.012)
    clay.rod(H + Vector((0, tip.y * 0.45, tip.z - r0 * 0.95)), H + tip + Vector((0, 0.0, -r1 * 1.12)), r0 * 0.42, r1 * 0.36, cut=True, melt=0.012)
    skull = clay.mesh("skull", 0.0135, spec.get("tris", 1500), "fur")

    def inside(q, n):
        """1 in the mouth. It is only as wide as the chin that closes it."""
        wide = mix((r0 * 0.42,), (r1 * 0.36,), q.y / tip.y)[0]
        return smoothstep(tip.z - r1 * 0.4, tip.z - r1 * 0.7, q.z) * smoothstep(-0.2, -0.6, n.z) * smoothstep(wide * 1.2, wide * 0.9, q.x) * smoothstep(tip.y * 0.4, tip.y * 0.5, q.y)

    rim = lambda p: min((p - e).length for e in eyes) / R[0]  # noqa: E731
    pink = srgb("#6e2832")
    paint(skull, lambda p, n, m: mix(mix(spec["face"](mirrored(p - H), n), spec["rim"], smoothstep(1.24, 1.08, rim(p))), pink, inside(mirrored(p - H), n)))
    set_hair(skull, lambda p, n: spec["hair"](mirrored(p - H), n) * smoothstep(1.04, 1.5, rim(p)) * (1 - inside(mirrored(p - H), n)))

    def mimic(p):
        q, n = mirrored(p - H), "l" if p.x > 0 else "r"
        brow = 0.8 * near(q, (ex, ey, ez + R[2] * 1.15), 0.02, R[0] * 1.3)
        lip = 0.7 * near(q, (r0 * 0.9, tip.y * 0.6, tip.z - r1 * 0.5), 0.02, 0.1)
        return {f"brow_{n}": brow, f"lip_{n}": lip, "head": max(0.0, 1 - brow - lip)}

    tie(skull, mimic)
    chin = Clay(0.03)
    low = tip.z - r1 * 0.86
    chin.rod(H + Vector((0, tip.y * 0.2, low - 0.005)), H + Vector((0, tip.y * 0.86, low + 0.004)), r0 * 0.56, r1 * spec.get("chin", 0.52)).rod(H + Vector((0, tip.y * 0.5, low + r1 * 0.75)), H + Vector((0, tip.y * 0.9, low + r1 * 0.55)), r0 * 0.3, r1 * 0.32, cut=True, melt=0.008)
    jaw = chin.mesh("jaw", 0.0105, 300, "fur")
    paint(jaw, lambda p, n, m: mix(spec["face"](Vector((abs(p.x), tip.y * 0.9, tip.z - r1)), n), pink, smoothstep(0.3, 0.7, n.z) * smoothstep(r0 * 0.6, r0 * 0.4, abs(p.x))))
    set_hair(jaw, lambda p, n: 0.12 * smoothstep(0.0, -0.5, n.z))
    tie(jaw, "jaw")
    lick = Clay(0.015)
    lick.oval(H + Vector((0, tip.y * 0.62, low + r1 * 0.42)), (r1 * 0.6, abs(tip.y) * 0.3, 0.011), "jaw").oval(H + Vector((0, tip.y * 0.8, low + r1 * 0.4)), (r1 * 0.55, r1 * 0.85, 0.0105), "tongue")
    tongue = lick.mesh("tongue", 0.009, 150, "nose")
    made(tongue, shaded(srgb("#b8475a"), srgb("#f08e98"), 0.55))
    tie(tongue, lick.weights([v.co for v in tongue.data.vertices], 0.02))
    snub = Clay(0.012)
    size = spec["nose"]
    N = H + tip + Vector((0, -r1 * 0.95, r1 * 0.35))
    snub.oval(N, (size * 1.15, size * 0.75, size * 0.72)).oval(N + Vector((0, 0.004, -size * 0.6)), (size * 0.5, size * 0.55, size * 0.6))
    nose = made(snub.mesh("nose", size * 0.2, 180, "nose"), spec["nose_tone"], "head")
    parts = [skull, jaw, tongue, nose]
    if "line" in spec:
        # The mouth of a cat: from the nose down, then a bow to each side.
        tree = BVHTree.FromObject(skull, bpy.context.evaluated_depsgraph_get())
        x, _, z, r = spec["pads"]
        for s, n in SIDES:
            bow = [(0.0, z + r * 0.35), (0.0, z - r * 0.35), (0.3 * r, z - r * 0.86), (1.0 * r, z - r * 0.95), (1.75 * r, z - r * 0.6), (2.15 * r, z - r * 0.1)]
            line = []
            for i in range(9):
                at = curve([(a, 0, b) for a, b in bow], i / 8)
                hit = tree.ray_cast(H + Vector((s * at.x, -2, at.z)), Vector((0, 1, 0)))
                if hit[0] is not None:
                    line.append(hit[0] + Vector((0, -0.006, 0)))
            stroke = tube("line", line, [0.0062 * (1 - 0.6 * i / len(line)) for i in range(len(line))], 4, "mouth", cap=False)
            parts.append(tie(made(stroke, spec["line"]), lambda p, n=n: {f"lip_{n}": min(1.0, abs(p.x) / (2 * r)) * 0.8, "head": 1 - min(1.0, abs(p.x) / (2 * r)) * 0.8}))
    if spec.get("fangs"):
        for s, _ in SIDES:
            top = H + tip + Vector((s * r1 * 0.62, r1 * 0.55, -r1 * 0.74))
            parts.append(made(drop([top + Vector((0, 0, 0.012)), top + Vector((0, -0.003, -0.01)), top + Vector((0, 0, -0.026))], [0.0085, 0.007, 0.0015], "tooth", 5, steps=1), srgb("#fff6e4"), "head"))
    tone, lids = shaded(tuple(c * 0.72 for c in spec["lid"]), spec["lid"], 0.55), []
    for i, (_, n) in enumerate(SIDES):
        lids += [lid(eyes[i], R, f"lid_{n}", tone, True, "fur"), lid(eyes[i], R, f"low_{n}", tone, False, "fur", 1.045)]
        parts.append(eyeball(eyes[i], R))
    for o in lids:
        set_hair(o, 0.2)
    return parts, lids


AO = dict(strength=0.55, distance=0.4, samples=20, ground=False, skip=("glow", "eye", "tooth", "nose"))


# ------------------------------------------------------------------------------------- marten

COCOA, COCOA_D, UMBER, CREAM = srgb("#643b28"), srgb("#2c1914"), srgb("#8a5a40"), srgb("#eec884")


def marten():
    """Long, fast and clever. The hunter whom nobody hears."""
    H = Vector((0, -1.05, 1.06))
    joints = {
        "hips": (0, 0.82, 0.74), "loin": (0, 0.44, 0.79), "body": (0, 0.1, 0.77), "ribs": (0, -0.2, 0.73), "chest": (0, -0.5, 0.72), "neck": (0, -0.78, 0.82), "head": (0, -0.97, 0.99),
        "arm": (0.14, -0.62, 0.62), "fore": (0.165, -0.55, 0.36), "paw": (0.16, -0.62, 0.1), "thigh": (0.13, 0.88, 0.66), "shin": (0.18, 0.7, 0.4), "foot": (0.17, 1.0, 0.21), "toes": (0.17, 0.92, 0.06),
    }
    tail = [(0, 1.0, 0.8), (0, 1.27, 0.86), (0, 1.58, 0.92), (0, 1.9, 0.97), (0, 2.2, 1.0), (0, 2.46, 1.02)]
    bones = frame_of(joints, tail)
    clay = trunk_of(bones, (0.225, 0.185, 0.185, 0.205, 0.22, 0.175, 0.15), (0.115, 0.078, 0.062, 0.2, 0.092, 0.055), 1.12, tail, [0.075, 0.12, 0.165, 0.185, 0.16, 0.075])
    skin = clay.mesh("trunk", 0.021, 3300, "fur")
    for v in skin.data.vertices:
        v.co.z = max(v.co.z, 0.004)

    def coat(p, n, m):
        c = mix(COCOA, UMBER, 0.6 * smoothstep(0.1, -0.7, n.z) * smoothstep(0.35, 0.5, p.z))
        c = mix(c, COCOA_D, 0.45 * smoothstep(0.4, 1.0, n.z) * smoothstep(-0.8, 0.0, p.y))
        # Dark stockings and a dark tip of the tail.
        c = mix(c, COCOA_D, max(0.92 * smoothstep(0.42, 0.14, p.z), 0.95 * smoothstep(1.35, 2.2, p.y)))
        throat = smoothstep(-0.38, -0.6, p.y) * smoothstep(0.16, 0.08, abs(p.x) - 0.1 * smoothstep(0.6, 0.85, p.z)) * smoothstep(0.35, -0.15, n.z + 0.35 * n.y) * smoothstep(0.42, 0.52, p.z)
        return mix(c, CREAM, 0.95 * throat)

    def hair(p, n):
        long = 0.34 + 0.12 * smoothstep(0.2, -0.6, n.z) + 0.75 * smoothstep(1.02, 1.5, p.y)
        return long * (0.35 + 0.65 * smoothstep(0.1, 0.4, p.z))

    paint(skin, coat)
    set_hair(skin, hair)
    tie(skin, clay.weights([v.co for v in skin.data.vertices], 0.06))
    pale, dark = srgb("#d8a878"), srgb("#3a2018")

    def face(q, n):
        light = max(near(q, (0.04, -0.36, -0.1), 0.05, 0.2), 0.85 * near(q, (0.155, -0.13, -0.1), 0.05, 0.15), 0.95 * near(q, (0.11, -0.15, 0.125), 0.02, 0.07))
        c = mix(COCOA, pale, light)
        bridge = smoothstep(0.05, 0.02, q.x) * smoothstep(-0.02, 0.04, q.z) * smoothstep(-0.12, -0.2, q.y)
        c = mix(c, COCOA_D, max(0.75 * bridge, 0.5 * smoothstep(0.4, 0.95, n.z) * smoothstep(-0.12, 0.02, q.y)))
        return mix(c, CREAM, 0.9 * smoothstep(-0.12, -0.19, q.z))

    spec = {
        "eye": (0.1, -0.148, 0.045), "ball": (0.071, 0.075, 0.075), "muzzle": ((0, -0.315, -0.055), 0.112, 0.06), "skull": (0.212, 0.225, 0.19), "ear": (0.15, 0.03, 0.125), "ear_tall": 0.26,
        "face": face, "rim": srgb("#1c100e"), "lid": srgb("#5a3424"), "hair": lambda q, n: (0.34 - 0.24 * near(q, (0, -0.36, -0.05), 0.08, 0.26)), "nose": 0.034, "nose_tone": shaded(srgb("#170e10"), srgb("#4a3638"), 0.4), "fangs": True, "tris": 1450,
    }
    head, lids = head_of(H, spec, bones)
    parts = [skin, *head, *claws(bones, 1.12, srgb("#171012"), 1.2), *whiskers(H, (0.07, -0.34, -0.06), srgb("#e8dcd0"))]
    for s, n in SIDES:
        round_ = lambda v: 0.135 * (1 - v**2.4) ** 0.5 * (0.8 + 0.75 * v * (1 - v))  # noqa: E731
        ear = fur_ear(H + Vector((s * 0.15, 0.03, 0.105)), 0.265, round_, (-4, s * 27, s * 22), None, COCOA_D, lambda p, nn, m: mix(srgb("#9a6850"), srgb("#e8c8a8"), 0.5 + 0.5 * nn.z), 0.075, srgb("#ecd4b4"))
        parts += [tie(o, lambda p, n=n: {f"eartip_{n}": smoothstep(H.z + 0.17, H.z + 0.3, p.z), f"ear_{n}": 1 - smoothstep(H.z + 0.17, H.z + 0.3, p.z)}) for o in ear]
    return figure("marten", bones, [parts, lids], AO)


# --------------------------------------------------------------------------------------- cats


def cat(name, coat, face, tones, collar=None):
    """`tones`: colours of the lids, the rims of the eyes, the nose, the claws, and the outer and inner side of the ears."""
    H = Vector((0, -0.79, 1.27))
    joints = {
        "hips": (0, 0.52, 0.86), "loin": (0, 0.28, 0.88), "body": (0, 0.05, 0.86), "ribs": (0, -0.16, 0.84), "chest": (0, -0.38, 0.84), "neck": (0, -0.56, 0.98), "head": (0, -0.7, 1.17),
        "arm": (0.145, -0.45, 0.74), "fore": (0.155, -0.4, 0.42), "paw": (0.145, -0.45, 0.1), "thigh": (0.14, 0.58, 0.78), "shin": (0.19, 0.42, 0.48), "foot": (0.17, 0.7, 0.24), "toes": (0.17, 0.62, 0.06),
    }
    tail = [(0, 0.72, 0.94), (0, 0.93, 1.0), (0, 1.16, 1.06), (0, 1.39, 1.12), (0, 1.62, 1.17), (0, 1.84, 1.21)]
    bones = frame_of(joints, tail)
    clay = trunk_of(bones, (0.225, 0.215, 0.215, 0.22, 0.215, 0.18, 0.16), (0.115, 0.08, 0.066, 0.2, 0.098, 0.058), 1.12, tail, [0.075, 0.068, 0.068, 0.07, 0.066, 0.045])
    skin = clay.mesh("trunk", 0.021, 3300, "fur")
    for v in skin.data.vertices:
        v.co.z = max(v.co.z, 0.004)
    paint(skin, lambda p, n, m: coat(p, n))
    set_hair(skin, lambda p, n: (0.42 + 0.25 * smoothstep(0.1, -0.6, n.z) + 0.3 * near(p, (0, -0.62, 0.82), 0.1, 0.3) + 0.25 * smoothstep(0.75, 1.0, p.y)) * (0.35 + 0.65 * smoothstep(0.1, 0.36, p.z)))
    tie(skin, clay.weights([v.co for v in skin.data.vertices], 0.06))
    lid_, rim, nose, claw, outer, inner = tones
    spec = {
        "eye": (0.112, -0.158, 0.035), "ball": (0.084, 0.086, 0.086), "muzzle": ((0, -0.212, -0.07), 0.125, 0.062), "skull": (0.25, 0.225, 0.215), "ear": (0.155, 0.02, 0.15), "ear_tall": 0.3,
        "pads": (0.042, -0.236, -0.078, 0.052), "chin": 0.86, "line": srgb("#5a2c2c"), "face": face, "rim": rim, "lid": lid_, "hair": lambda q, n: 0.4 - 0.28 * near(q, (0, -0.28, -0.05), 0.08, 0.22) + 0.3 * near(q, (0.24, -0.02, -0.1), 0.04, 0.14), "nose": 0.026, "nose_tone": nose, "tris": 1450,
    }
    head, lids = head_of(H, spec, bones)
    parts = [skin, *head, *claws(bones, 1.12, claw), *whiskers(H, (0.075, -0.265, -0.075), srgb("#f4efe8"), 0.38)]
    for s, n in SIDES:
        pointed = lambda v: 0.142 * (1 - v) ** 0.85 * (1 + 0.45 * v)  # noqa: E731
        ear = fur_ear(H + Vector((s * 0.15, 0.03, 0.12)), 0.315, pointed, (-6, s * 17, s * 24), None, outer, inner, 0.085, hair=(0.25, 0.2))
        parts += [tie(o, lambda p, n=n: {f"eartip_{n}": smoothstep(H.z + 0.18, H.z + 0.34, p.z), f"ear_{n}": 1 - smoothstep(H.z + 0.18, H.z + 0.34, p.z)}) for o in ear]
    if collar:
        axis = Vector((0, -0.55, 0.83)).normalized()
        deep = axis.cross(Vector((1, 0, 0)))
        C = Vector((0, -0.6, 1.02))
        ring = [C + Vector((1, 0, 0)) * math.sin(a) * 0.205 + deep * math.cos(a) * 0.205 for a in [i / 18 * 2 * math.pi for i in range(19)]]
        parts.append(made(tube("collar", ring, 0.024, 6, "leather", cap=False), shaded(srgb("#6e1418"), srgb("#c8323a"), 0.6), "neck"))
        B = min(ring, key=lambda p: p.y) + Vector((0, -0.03, -0.055))
        parts.append(made(sphere("bell", 0.046, B, segments=12, rings=8, mat="gold"), lambda p, n, m: srgb("#3a2208") if abs(p.x) < 0.008 and p.z < B.z - 0.01 and p.y < B.y else mix(srgb("#8a5a1c"), srgb("#f0c868"), 0.55 + 0.45 * n.z), "neck"))
    return figure(name, bones, [parts, lids], AO)


def black_cat():
    soot, shine, brown = srgb("#1d1a20"), srgb("#3a343c"), srgb("#2c2220")

    def coat(p, n):
        c = mix(mix(soot, brown, 0.5 * smoothstep(-0.2, 0.6, fbm(p, 2, 2.0, 5))), shine, 0.35 * smoothstep(0.0, 0.9, n.z))
        return mix(c, srgb("#d8d0c6"), 0.95 * smoothstep(0.1, 0.055, math.hypot(p.x, (p.z - 0.76) * 0.7)) * smoothstep(-0.5, -0.6, p.y))

    face = lambda q, n: mix(soot, shine, 0.35 * smoothstep(0, 0.9, n.z) + 0.3 * near(q, (0.05, -0.29, -0.09), 0.03, 0.1))  # noqa: E731
    return cat("cat_black", coat, face, (srgb("#262128"), srgb("#0c0a0c"), shaded(srgb("#171214"), srgb("#4a3a3e"), 0.4), srgb("#c8bcb0"), soot, shaded(srgb("#33272a"), srgb("#5e484c"))), True)


def ginger_cat():
    ginger, pale, dark, white = srgb("#bb6a2c"), srgb("#d89c60"), srgb("#84401a"), srgb("#d6c8b4")

    def coat(p, n):
        c = mix(ginger, pale, 0.6 * smoothstep(0.2, -0.6, n.z))
        # Bands over the ribs, rings on the legs and on the tail.
        side = math.sin(p.y * 27 + 1.1 * math.sin(p.z * 7) + 0.8 * fbm(p, 2, 3.0, 2))
        band = smoothstep(0.1, 0.65, side) * smoothstep(-0.55, 0.2, n.z)
        spine = smoothstep(0.05, 0.02, abs(p.x)) * smoothstep(0.5, 0.9, n.z)
        rings = smoothstep(0.1, 0.6, math.sin(p.z * 44)) * smoothstep(0.62, 0.5, p.z)
        curls = smoothstep(-0.1, 0.5, math.sin(p.y * 24)) * smoothstep(0.74, 0.84, p.y)
        c = mix(c, dark, 0.85 * max(band * smoothstep(0.55, 0.65, p.z) * smoothstep(0.85, 0.75, p.y), spine * smoothstep(-0.5, -0.3, p.y), 0.8 * rings, curls))
        bib = smoothstep(-0.4, -0.54, p.y) * smoothstep(0.2, -0.3, n.z + 0.2) * smoothstep(0.17, 0.1, abs(p.x)) * smoothstep(0.55, 0.65, p.z)
        return mix(c, white, max(bib, smoothstep(0.17, 0.12, p.z), 0.9 * smoothstep(1.66, 1.74, p.y)))

    def face(q, n):
        c = mix(ginger, pale, 0.7 * near(q, (0.112, -0.17, 0.13), 0.02, 0.06))
        marks = smoothstep(0.1, 0.6, math.sin(q.x * 62 + 1.4)) * smoothstep(0.09, 0.15, q.z) * smoothstep(-0.02, 0.08, q.z)
        cheeks = smoothstep(0.1, 0.6, math.sin(q.z * 58 + q.x * 14)) * smoothstep(0.17, 0.22, q.x) * smoothstep(0.06, -0.02, q.z)
        c = mix(c, dark, 0.8 * max(marks, cheeks))
        blaze = max(near(q, (0.045, -0.27, -0.1), 0.055, 0.12), smoothstep(0.035, 0.012, q.x - 0.12 * max(0, -q.z)) * smoothstep(0.14, 0.02, q.z) * smoothstep(-0.12, -0.2, q.y), smoothstep(-0.12, -0.18, q.z) * smoothstep(0.02, -0.08, q.y))
        return mix(c, white, blaze)

    return cat("cat_ginger", coat, face, (srgb("#c07434"), srgb("#4a2414"), shaded(srgb("#a84c50"), srgb("#f0a4a0"), 0.5), srgb("#efe4d8"), srgb("#a85c24"), shaded(srgb("#c07868"), srgb("#f4d0bc"))))


# ---------------------------------------------------------------------------------------- owl

ASH, BARK, SMOKE, SNOW = srgb("#957d64"), srgb("#58402f"), srgb("#c0ac94"), srgb("#dccdb8")


class Plumage:
    """Many feathers in one mesh: each is a card with a shaft in the middle that bends down a little."""

    def __init__(self, mat):
        self.mat = mat
        self.verts, self.faces, self.tex, self.tones, self.bones = [], [], [], [], []

    def add(self, root, way, look, long, wide, tone, bone, rows=3, bend=0.12, cup=0.25, tip=0.55, blunt=0.0):
        """`tone(t, u)`: colour from the root (0) to the tip (1), u from -1 to 1 across. `tip`: where it begins to get
        narrower; `blunt`: how wide it still is at its end."""
        root, way = Vector(root), Vector(way).normalized()
        across = way.cross(Vector(look)).normalized()
        up = across.cross(way).normalized()
        start = len(self.verts)
        for i in range(rows + 1):
            t = i / rows
            w = wide * smoothstep(-0.25, 0.3, t) * max(blunt, 1 - smoothstep(tip, 1.06, t) ** 1.7)
            c = root + way * long * t - up * bend * long * t * t
            for u in (-1, 0, 1):
                self.verts.append(c + across * u * w + up * cup * w * (1 - abs(u)) - way * abs(u) * wide * (0.3 + 0.5 * blunt) * smoothstep(0.6, 1, t))
                self.tex.append((u, long * t))
                self.tones.append(tone(t, u))
                self.bones.append(bone)
        for i in range(rows):
            for k in (0, 1):
                a = start + i * 3 + k
                self.faces.append((a, a + 1, a + 4, a + 3))
        return self

    def build(self, name):
        o = from_data(name, self.verts, self.faces, self.mat)
        colours = o.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
        layer = o.data.uv_layers.new(name="UVMap")
        for loop in o.data.loops:
            layer.data[loop.index].uv = self.tex[loop.vertex_index]
            colours.data[loop.index].color = (*self.tones[loop.vertex_index], 1.0)
        return tie(o, [{b: 1.0} if isinstance(b, str) else b for b in self.bones])


def owl():
    """An Ural owl: large, calm, and as quiet as snow."""
    K = Vector((0, -0.03, 1.74))
    bones = {
        "root": ((0, 0, 0), None), "body": ((0, 0.05, 0.85), "root"), "chest": ((0, 0.02, 1.2), "body"), "neck": ((0, 0.0, 1.48), "chest"), "head": ((0, 0.0, 1.6), "neck"),
        "jaw": (K + Vector((0, -0.38, -0.12)), "head"), "tail": ((0, 0.36, 0.5), "body"),
    }
    EYE, R = Vector((0.142, -0.325, 0.045)), (0.084, 0.088, 0.088)
    S, E, W, T = Vector((0.36, 0.02, 1.4)), Vector((1.1, 0.17, 1.47)), Vector((2.0, -0.07, 1.5)), Vector((2.44, 0.03, 1.49))
    eyes = []
    for s, n in SIDES:
        side = lambda v, s=s: Vector((s * v[0], v[1], v[2]))  # noqa: E731
        eyes.append(K + side(EYE))
        bones |= {f"lid_{n}": (eyes[-1], "head"), f"low_{n}": (eyes[-1], "head"), f"brow_{n}": (K + side((0.15, -0.38, 0.15)), "head")}
        bones |= {f"leg_{n}": (side((0.2, 0.0, 0.46)), "body"), f"shank_{n}": (side((0.205, 0.03, 0.27)), f"leg_{n}"), f"foot_{n}": (side((0.205, -0.01, 0.07)), f"shank_{n}"), f"toe_{n}": (side((0.205, -0.06, 0.05)), f"foot_{n}"), f"hook_{n}": (side((0.205, 0.05, 0.05)), f"foot_{n}")}
        bones |= {f"wing1_{n}": (side(S), "chest"), f"wing2_{n}": (side(E), f"wing1_{n}"), f"wing3_{n}": (side(W), f"wing2_{n}"), f"cape_{n}": (side((0.38, 0.02, 1.42)), "chest")}
    parts = []
    grey = lambda p, k=0.0: mix(SMOKE, ASH, smoothstep(-0.4, 0.5, fbm(p, 2, 3.5, 3)) + k)  # noqa: E731

    # ---- body and head
    egg = profile((0.28, 0.2, 0.2, 0.06), (0.42, 0.36, 0.34, 0.06), (0.7, 0.48, 0.44, 0.05), (1.0, 0.5, 0.45, 0.02), (1.25, 0.46, 0.4, 0.01), (1.45, 0.4, 0.35, 0.01), (1.62, 0.37, 0.34, 0.01))
    clay = Clay(0.12)
    clay.oval((0, 0.05, 0.82), (0.46, 0.42, 0.5), "body").oval((0, 0.015, 1.18), (0.44, 0.385, 0.42), "chest").rod((0, 0.01, 1.35), (0, 0.0, 1.58), 0.32, 0.31, "neck").rod((0, 0.3, 0.6), (0, 0.42, 0.42), 0.2, 0.12, "tail")
    for s, n in SIDES:
        clay.rod((s * 0.19, 0.02, 0.5), (s * 0.205, 0.02, 0.26), 0.16, 0.085, f"leg_{n}", 0.07).rod((s * 0.205, 0.02, 0.26), (s * 0.205, -0.01, 0.1), 0.082, 0.062, f"shank_{n}", 0.03)
    body = clay.mesh("body", 0.032, 820, "fur")

    def plume_tone(p, n, m):
        c = grey(p)
        streak = smoothstep(0.25, 0.75, noise.noise(Vector((p.x * 13, p.y * 13, p.z * 2.6))) + 0.35)
        return mix(mix(SNOW, c, 0.35 + 0.5 * smoothstep(-0.2, 0.5, n.y)), BARK, 0.65 * streak * smoothstep(0.3, 0.5, p.z))

    paint(body, plume_tone)
    set_hair(body, lambda p, n: 0.4 + 0.4 * smoothstep(0.55, 0.3, p.z))
    tie(body, clay.weights([v.co for v in body.data.vertices], 0.09))
    round_ = Clay(0.07)
    round_.oval(K + Vector((0, 0.04, 0.03)), (0.445, 0.385, 0.415), "head").oval(K + Vector((0, 0.05, -0.2)), (0.4, 0.34, 0.24), "head")
    for i, (s, _) in enumerate(SIDES):
        # The face is made of two shallow dishes.
        round_.oval(K + Vector((s * 0.165, -0.27, 0.0)), (0.225, 0.1, 0.33), "head", (0, 0, s * 22), 0.05).oval(K + Vector((s * 0.175, -0.46, 0.0)), (0.17, 0.105, 0.26), turn=(0, 0, s * 22), cut=True, melt=0.06)
        round_.ball(eyes[i] + Vector((0, 0.03, 0)), 0.1, "head", 0.05).ball(eyes[i], R[0] * 1.03, cut=True, melt=0.012)
    round_.rod(K + Vector((0, -0.3, 0.22)), K + Vector((0, -0.35, -0.05)), 0.05, 0.055, "head", 0.05)
    head = round_.mesh("head", 0.0185, 1380, "fur")

    def disc(q):
        """How far a place of the face is from the middle of its dish, 1 = at the edge."""
        return math.hypot((q.x - 0.135) / 0.225, (q.z - 0.01) / 0.315)

    def face(p, n, m):
        q = mirrored(p - K)
        far, front = disc(q), smoothstep(-0.12, -0.22, q.y)
        spots = smoothstep(0.0, 0.5, noise.noise(Vector((q.x * 15, q.y * 11, q.z * 11))) + 0.18)
        back = mix(mix(SNOW, ASH, 0.75), srgb("#4a3528"), 0.9 * spots)
        rays = 0.5 + 0.5 * math.sin(math.atan2(q.z, q.x - 0.13) * 26)
        dish = mix(mix(srgb("#d6cabb"), srgb("#a89886"), 0.45 * rays * smoothstep(0.25, 0.8, far)), srgb("#7a6654"), 0.55 * near(q, tuple(EYE), 0.09, 0.19) * smoothstep(0.05, -0.05, q.x - 0.14))
        rim = smoothstep(0.86, 0.96, far) * smoothstep(1.2, 1.06, far)
        c = mix(back, dish, front * smoothstep(1.04, 0.92, far))
        c = mix(c, mix(srgb("#4a3324"), SNOW, 0.55 * smoothstep(0.3, 0.8, math.sin(math.atan2(q.z, q.x) * 34))), 0.95 * rim * smoothstep(0.02, -0.08, q.y))
        return mix(c, srgb("#2a1c16"), 0.9 * smoothstep(1.32, 1.08, (p - (eyes[0] if p.x > 0 else eyes[1])).length / R[0]))

    paint(head, face)
    set_hair(head, lambda p, n: (0.12 + 0.36 * max(smoothstep(0.96, 1.1, disc(mirrored(p - K))), smoothstep(-0.2, -0.1, p.y - K.y))) * smoothstep(1.05, 1.5, min((p - e).length for e in eyes) / R[0]))
    tie(head, lambda p: {"head": 1 - 0.8 * near(mirrored(p - K), (0.15, -0.36, 0.15), 0.03, 0.12), ("brow_l" if p.x > 0 else "brow_r"): 0.8 * near(mirrored(p - K), (0.15, -0.36, 0.15), 0.03, 0.12)})
    horn = shaded(srgb("#a8741c"), srgb("#f0c860"), 0.55)
    beak = drop([K + Vector(q) for q in ((0, -0.36, 0.045), (0, -0.425, -0.005), (0, -0.462, -0.075), (0, -0.445, -0.15), (0, -0.425, -0.175))], [0.026, 0.044, 0.041, 0.022, 0.004], "claw", 8, steps=2)
    for v in beak.data.vertices:
        v.co.x *= 0.82
    under = drop([K + Vector(q) for q in ((0, -0.35, -0.07), (0, -0.4, -0.115), (0, -0.415, -0.14))], [0.034, 0.028, 0.006], "claw", 6, steps=1)
    parts += [body, head, made(beak, horn, "head"), made(under, horn, "jaw")]
    tone, lids = shaded(srgb("#8a7a6a"), srgb("#cfc2b2"), 0.6), []
    for i, (_, n) in enumerate(SIDES):
        lids += [lid(eyes[i], R, f"lid_{n}", tone, True, "fur"), lid(eyes[i], R, f"low_{n}", tone, False, "fur", 1.045)]
        parts.append(eyeball(eyes[i], R))
    for o in lids:
        set_hair(o, 0.1)

    # ---- feet
    for s, n in SIDES:
        F = Vector((s * 0.205, -0.01, 0.0))
        for k, (a, long) in enumerate(((-34, 0.2), (0, 0.23), (34, 0.2), (180, 0.15))):
            d = Vector((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
            root = F + d * 0.02 + Vector((0, 0, 0.07))
            bone = f"hook_{n}" if k == 3 else f"toe_{n}"
            toe = drop([root, F + d * long * 0.5 + Vector((0, 0, 0.055)), F + d * long + Vector((0, 0, 0.034))], [0.042, 0.037, 0.028], "skin", 6, steps=2)
            parts.append(made(toe, shaded(srgb("#8a6c42"), srgb("#d8b67c"), 0.6), bone))
            end = F + d * long * 0.96
            claw = drop([end + Vector((0, 0, 0.04)), end + d * 0.05 + Vector((0, 0, 0.045)), end + d * 0.095 + Vector((0, 0, 0.004))], [0.021, 0.018, 0.002], "claw", 5, steps=1)
            parts.append(made(claw, shaded(srgb("#0f0c10"), srgb("#3a343c"), 0.4), bone))

    # ---- small feathers on the body: pale, with a dark line along the shaft
    small = Plumage("streaked")
    rng = random.Random(4)
    rows = [0.42 + 0.112 * i for i in range(10)]
    for j, z in enumerate(rows):
        count = 14 if z < 0.55 else 17
        for i in range(count):
            a = (i + 0.5 * (j % 2)) / count * 360 - 180 + 5 * rng.random()
            z_ = z + 0.03 * rng.random()
            back = smoothstep(95, 140, abs(a))
            if 62 < abs(a) < 128 and z > 0.6:
                continue
            at = around(egg, a, z_ + 0.07, 0.012)
            out = (around(egg, a, z_ + 0.07, 1.0) - around(egg, a, z_ + 0.07, 0.0)).normalized()
            down = (around(egg, a, z_ - 0.1, 0.045) - at).normalized()
            pale = mix(mix(SNOW, SMOKE, 0.5 * rng.random()), ASH, 0.75 * back)
            low, high = smoothstep(0.75, 0.6, z), smoothstep(1.02, 1.2, z)
            weights = {"body": 1 - high, "chest": high} if low <= 0 else "body"
            small.add(at, down, out, 0.24 + 0.05 * rng.random(), 0.075, lambda t, u, pale=pale: pale, weights, 2, 0.05, 0.02, 0.6, 0.5)
    parts.append(small.build("contour"))

    # ---- the tail: a fan of ten
    fan = Plumage("barred")
    buff = srgb("#cdbda8")
    for i in range(10):
        k = (i - 4.5) / 4.5
        root = Vector((0.05 * k, 0.42 + 0.01 * abs(k), 0.46 - 0.012 * abs(k)))
        bones[f"fan{i}"] = (root, "tail")
        fan.add(root, (0.045 * k, 0.55, -0.62), (0, 0.75, 0.66), 0.8 - 0.06 * abs(k), 0.085, lambda t, u: mix(buff, SNOW, 0.6 * smoothstep(0.9, 1.0, t)), f"fan{i}", 4, 0.06, 0.12, 0.8)
    parts.append(fan.build("fan"))

    # ---- spread wings, along the X axis at rest
    arm = Clay(0.06)
    arm.rod(S + Vector((-0.12, 0, 0)), E, 0.13, 0.075, "wing1_l").rod(E, W, 0.08, 0.055, "wing2_l").rod(W, T, 0.055, 0.03, "wing3_l").rod(S.lerp(E, 0.1), S.lerp(W, 0.75) + Vector((0, -0.05, 0)), 0.05, 0.03, "wing1_l", 0.08)
    limb = arm.mesh("limb", 0.028, 260, "fur")
    paint(limb, lambda p, n, m: mix(grey(p, 0.1), BARK, 0.6 * smoothstep(0.0, 0.5, noise.noise(p * 9) + 0.15) * smoothstep(-0.4, 0.4, n.z)))
    set_hair(limb, 0.45)
    tie(limb, arm.weights([v.co for v in limb.data.vertices], 0.05, False))
    quills, covers = Plumage("barred"), Plumage("feather")

    def flight(i, count, a, b, angles, lengths, key, parent, wide):
        """One row of the long feathers, each on a bone of its own, and the short ones that cover their roots."""
        t = i / (count - 1)
        root = a.lerp(b, t)
        angle = math.radians(angles[0] + (angles[1] - angles[0]) * t**1.15)
        way = Vector((math.cos(angle), math.sin(angle), -0.05))
        bone = f"{key}{i}_l"
        bones[bone] = (root, f"{parent}_l")
        bones[f"{key}{i}_r"] = (Vector((-root.x, root.y, root.z)), f"{parent}_r")
        long = lengths[0] + (lengths[1] - lengths[0]) * math.sin(math.pi * (0.15 + 0.7 * t))
        lift = Vector((0, 0, 0.004 * i))
        quills.add(root + lift, way, (0, 0, 1), long, wide, lambda t_, u: mix(mix(srgb("#d4c4ae"), SMOKE, 0.5), ASH, 0.6 * smoothstep(0.8, 1.0, t_) + 0.25 * (u < 0)), bone, 5, 0.07, 0.1, 0.72)
        for size, up, tone, sides in ((0.44, 0.03, mix(SMOKE, ASH, 0.55), (1, -1)), (0.27, 0.055, mix(ASH, BARK, 0.35), (1,))):
            for face_ in sides:
                covers.add(root + lift + Vector((0, -0.02, up * face_)), way, (0, 0, face_), long * size, wide * 1.12, lambda t_, u, tone=tone, face_=face_: mix(tone if face_ > 0 else mix(tone, SNOW, 0.7), SNOW if face_ > 0 else BARK, (0.55 if face_ > 0 else 0.35) * smoothstep(0.55, 1, t_) * (1 - 0.5 * abs(u))), bone, 2, 0.05, 0.05, 0.6, 0.5)

    for i in range(8):
        flight(i, 8, W, T, (74, 10), (0.96, 1.26), "p", "wing3", 0.098)
    for i in range(8):
        flight(i, 8, E + Vector((0.06, 0, 0)), W - Vector((0.06, 0, 0)), (98, 78), (0.86, 0.98), "s", "wing2", 0.094)
    for i in range(4):
        root = S.lerp(E, 0.3 + 0.2 * i)
        quills.add(root, (0.12, 1, -0.06), (0, 0, 1), 0.74 + 0.03 * i, 0.11, lambda t, u: mix(srgb("#cbb9a2"), ASH, 0.5 * smoothstep(0.7, 1, t)), "wing1_l", 4, 0.1, 0.12, 0.7)
        for face_ in (1, -1):
            covers.add(root + Vector((0, 0, 0.05 * face_)), (0.12, 1, -0.06), (0, 0, face_), 0.36, 0.12, lambda t, u, face_=face_: mix(mix(ASH, BARK, 0.3) if face_ > 0 else SMOKE, SNOW, 0.5 * smoothstep(0.5, 1, t)), "wing1_l", 2, 0.05, 0.05, 0.6, 0.5)
    wing = [limb, quills.build("quills"), covers.build("covers")]

    # ---- folded wings: they lie on her sides like a cloak
    cloak, tips = Plumage("feather"), Plumage("barred")
    wide_egg = lambda z: [r + d for r, d in zip(egg(z), (0.045, 0.045, 0.03))]  # noqa: E731
    for i in range(6):
        a = 88 + 11 * i
        root = around(wide_egg, a, 0.95 - 0.02 * i, 0.03 + 0.006 * i)
        tips.add(root, around(wide_egg, 112 + 11 * i, 0.38, 0.1) - root, around(wide_egg, a, 0.9, 1) - around(wide_egg, a, 0.9), 0.78 + 0.05 * i, 0.1, lambda t, u: mix(srgb("#bba892"), ASH, 0.4 + 0.4 * smoothstep(0.7, 1, t)), "cape_l", 4, 0.04, 0.15, 0.7)
    for j in range(6):
        z = 0.78 + 0.13 * j
        count = 7 if j else 8
        for i in range(count):
            a = 52 + (92 - 6 * j) * (i + 0.5 * (j % 2)) / (count - 1) + 4 * j
            at = around(wide_egg, a, z, 0.085 - 0.008 * j)
            out = around(wide_egg, a, z, 1.0) - around(wide_egg, a, z)
            way = around(wide_egg, a + 9, z - 0.2, 0.09) - at
            shade_ = mix(mix(ASH, BARK, 0.35 + 0.3 * rng.random()), srgb("#4a362a"), 0.4 * rng.random())
            edge = 0.75 * (rng.random() > 0.35)
            cloak.add(at, way, out, 0.33 - 0.022 * j, 0.1, lambda t, u, shade_=shade_, edge=edge: mix(shade_, SNOW, edge * smoothstep(0.35, 0.95, t) * smoothstep(0.2, 0.9, abs(u)) + 0.25 * smoothstep(0.9, 1, t)), "cape_l", 2, 0.06, 0.06, 0.6, 0.5)
    shell = sheet("shell", lambda u, v: around(wide_egg, 56 + 92 * u, 1.5 - 0.9 * v, 0.02 * math.sin(math.pi * u)), 6, 6, "feather", look=(1, 0, 0))
    made(shell, mix(BARK, ASH, 0.35), "cape_l")
    cape = [cloak.build("cloak"), tips.build("tips"), shell]
    pair = lambda left: [*left, *(mirror(o) for o in left)]  # noqa: E731
    return figure("owl", bones, [parts, lids, pair(wing), pair(cape)], dict(strength=0.5, distance=0.35, samples=18, ground=False, skip=("glow", "eye", "nose")))


FIGURES = {"marten": marten, "cat_black": black_cat, "cat_ginger": ginger_cat, "owl": owl}

if __name__ == "__main__":
    reset()
    wanted = [a for a in sys.argv[sys.argv.index("--") + 1 :] if a in FIGURES] if "--" in sys.argv else list(FIGURES)
    figures = [FIGURES[name]() for name in wanted]
    tidy_uv(figures, WITH_UV)
    for frame in figures:
        print(f"FIGURE {frame.name}: {triangles(frame.children[0])} triangles, {len(frame.data.bones)} bones")
    export("beasts.glb", figures)

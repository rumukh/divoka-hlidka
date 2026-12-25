"""Checks for town.glb: visible back faces while building, and the exported file after re-import."""

import math
import random
from collections import defaultdict

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import lib

TWO_SIDED = {"leaf", "cloth", "petal", "glass"}
# Part name of every face, filled by Mesh.build, to tell where a bad face comes from.
PARTS = {}


def back_faces(obj, rays=60000, seed=1, low=-0.35):
    """Shoots rays from outside; lists parts whose faces are seen from behind (the game culls them)."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    verts = [v.co for v in mesh.vertices]
    tris = [tuple(t.vertices) for t in mesh.loop_triangles]
    owner = [t.polygon_index for t in mesh.loop_triangles]
    tree = BVHTree.FromPolygons(verts, tris)
    names = [m.name for m in mesh.materials]
    lo = Vector([min(v[i] for v in verts) for i in range(3)])
    hi = Vector([max(v[i] for v in verts) for i in range(3)])
    radius = (hi - lo).length
    rng = random.Random(seed)
    parts = PARTS.get(obj.name)
    seen, bad = 0, defaultdict(list)
    floor = 0.0 if lo.z > -0.5 else -1e9  # hanging things are seen from below, too
    for _ in range(rays):
        aim = Vector([rng.uniform(lo[i], hi[i]) for i in range(3)])
        a, z = rng.uniform(0, 2 * math.pi), rng.uniform(low, 1.0)
        r = math.sqrt(max(0.0, 1 - z * z))
        start = aim + Vector((r * math.cos(a), r * math.sin(a), z)) * radius
        d = (aim - start).normalized()
        if start.z < floor + 0.02:
            continue
        for _ in range(6):
            loc, normal, index, _ = tree.ray_cast(start, d)
            if loc is None or loc.z < floor:
                break
            poly = mesh.polygons[owner[index]]
            if names[poly.material_index] in TWO_SIDED:
                start = loc + d * 1e-3
                continue
            seen += 1
            if normal.dot(d) > 0.02:
                bad[(parts[owner[index]] if parts else "?", names[poly.material_index])].append(loc.copy())
            break
    total = sum(len(v) for v in bad.values())
    print(f"BACK FACES {obj.name}: {total} of {seen} rays ({100 * total / max(seen, 1):.2f} %)")
    for key, points in sorted(bad.items(), key=lambda kv: -len(kv[1]))[:12]:
        spread = ", ".join(f"({p.x:.1f} {p.y:.1f} {p.z:.1f})" for p in points[:: max(1, len(points) // 5)][:5])
        print(f"   {key[0]}/{key[1]}: {len(points)}  {spread}")
    return total / max(seen, 1)


# ---------------------------------------------------------------------------- the exported file

# Triangle limits of docs/art-bible.md.
LIMITS = {
    **{f"house_{c}": 3500 for c in "abcdefgh"},
    **{f"chimney_{c}": 400 for c in "abc"},
    "church": 9000, "clocktower": 9000, "clock_face": 1500, "gear_a": 1200, "gear_b": 1200, "gear_c": 1200, "bell": 900, "pendulum": 400,
    "castle": 12000, "gatehouse": 5000, "bridge": 6000, "lamp_post": 500, "lamp_wall": 500, "laundry_a": 900, "laundry_b": 900, "cat": 1500,
    "weathercock": 900, "flowerbox": 900, "stall": 900, "fountain": 900, "well": 900, "lampion": 250,
}
CHILDREN = {"clock_face": {"clock_hour", "clock_minute"}, "bell": {"bell_clapper"}, "cat": {"cat_tail"}}
MATERIALS = {"rock", "stone", "plaster", "roof", "wood", "bark", "leaf", "skin", "cap", "petal", "crystal", "metal", "gold", "cloth", "window", "glow", "eye"}
# Boxes that must stay empty (Blender axes): x0, x1, y0, y1, z0, z1.
CLEAR = {
    "clocktower": [(-8, 8, -20, 20, 24, 40), (-8, 8, -20, 20, 50, 66), (-20, 20, -8, 8, 50, 66)],
    "gatehouse": [(-7.5, 7.5, -20, 20, 0.02, 14)],
    "bridge": [box for x in (-21, 0, 21) for box in ((x - 8, x + 8, -20, 20, 0.02, 4), (x - 6, x + 6, -20, 20, 4, 9))],
}


def blocked(obj, box, step=0.25):
    """Points of the mesh inside a box: vertices, and crossings of a lattice of rays."""
    x0, x1, y0, y1, z0, z1 = box
    mesh = obj.data
    mesh.calc_loop_triangles()
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [tuple(t.vertices) for t in mesh.loop_triangles])
    hits = [v.co for v in mesh.vertices if x0 < v.co.x < x1 and y0 < v.co.y < y1 and z0 < v.co.z < z1]
    e = 1e-3
    spans = ((x0 + e, x1 - e), (y0 + e, y1 - e), (z0 + e, z1 - e))
    for axis in range(3):
        a, b = [i for i in range(3) if i != axis]
        na, nb = (max(1, round((spans[i][1] - spans[i][0]) / step)) for i in (a, b))
        for i in range(na + 1):
            for j in range(nb + 1):
                p = Vector((0, 0, 0))
                p[axis] = spans[axis][0]
                p[a] = spans[a][0] + (spans[a][1] - spans[a][0]) * i / na
                p[b] = spans[b][0] + (spans[b][1] - spans[b][0]) * j / nb
                d = Vector((0, 0, 0))
                d[axis] = 1
                loc = tree.ray_cast(p, d, spans[axis][1] - spans[axis][0])[0]
                if loc is not None:
                    hits.append(loc)
    return hits


def openings(obj):
    """Prints whether the openings of a building are free."""
    ok = True
    for box in CLEAR.get(obj.name, ()):
        hits = blocked(obj, box)
        ok = ok and not hits
        print(f"CLEAR {obj.name} {box}: {'free' if not hits else f'{len(hits)} hits, e.g. ' + str([tuple(round(c, 2) for c in h) for h in hits[:4]])}")
    return ok


def bad_numbers(path):
    """Zero-length normals, NaNs and colours out of range; one NaN pixel blackens the whole picture."""
    import json
    import struct

    import numpy as np

    with open(path, "rb") as f:
        data = f.read()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + size])
    start = 20 + size + 8
    kinds = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}
    width = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)

    def read(i):
        a = doc["accessors"][i]
        view = doc["bufferViews"][a["bufferView"]]
        offset = start + view.get("byteOffset", 0) + a.get("byteOffset", 0)
        n = width[a["type"]]
        return np.frombuffer(data, kinds[a["componentType"]], a["count"] * n, offset).reshape(-1, n)

    problems = []
    for mesh in doc["meshes"]:
        for prim in mesh["primitives"]:
            where = f"{mesh['name']}/{doc['materials'][prim['material']]['name']}"
            at = prim["attributes"]
            pos, normal, color, uv = (read(at[k]) for k in ("POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"))
            for key, values in (("position", pos), ("normal", normal), ("uv", uv)):
                if not np.isfinite(values).all():
                    problems.append(f"{where}: {key} is not finite")
            length = np.linalg.norm(normal, axis=1)
            weak = np.nonzero(length < 0.5)[0]
            if len(weak):
                problems.append(f"{where}: {len(weak)} normals without length, e.g. at {[tuple(round(float(c), 2) for c in pos[k]) for k in weak[:3]]}")
            if color.dtype == np.float32 and (not np.isfinite(color).all() or color.min() < 0):
                problems.append(f"{where}: bad colours")
            tri = pos[read(prim["indices"]).reshape(-1, 3)]
            area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
            if (area < 1e-7).any():
                problems.append(f"{where}: {(area < 1e-7).sum()} triangles without area, e.g. at {[tuple(round(float(c), 2) for c in t[0]) for t in tri[area < 1e-7][:3]]}")
    return problems


def verify(path):
    """Reads the GLB twice: its JSON for attributes and pivots, and as an import for geometry."""
    import json
    import struct

    problems = []
    with open(path, "rb") as f:
        data = f.read()
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + size])
    nodes, meshes = doc["nodes"], doc["meshes"]
    top = [nodes[i] for i in doc["scenes"][doc.get("scene", 0)]["nodes"]]
    if {n["name"] for n in top} != set(LIMITS):
        problems.append(f"top-level names differ: {sorted({n['name'] for n in top} ^ set(LIMITS))}")
    used = {m["name"] for m in doc["materials"]}
    if used - MATERIALS:
        problems.append(f"unknown materials {used - MATERIALS}")
    if doc.get("images") or doc.get("textures"):
        problems.append("the file has images")

    def measure(node):
        lo, hi, count = [1e9] * 3, [-1e9] * 3, 0
        if "mesh" in node:
            for prim in meshes[node["mesh"]]["primitives"]:
                attrs = prim["attributes"]
                for key in ("POSITION", "NORMAL", "TEXCOORD_0", "COLOR_0"):
                    if key not in attrs:
                        problems.append(f"{node['name']}: no {key}")
                box = doc["accessors"][attrs["POSITION"]]
                lo = [min(a, b) for a, b in zip(lo, box["min"])]
                hi = [max(a, b) for a, b in zip(hi, box["max"])]
                count += doc["accessors"][prim["indices"]]["count"] // 3
        return lo, hi, count

    print(f"{'asset':14}{'triangles':>16}   {'x':>15} {'y (up)':>15} {'z (front +)':>15}  materials")
    for node in sorted(top, key=lambda n: list(LIMITS).index(n["name"]) if n["name"] in LIMITS else 99):
        name = node["name"]
        lo, hi, count = measure(node)
        for key in ("translation", "rotation", "scale"):
            if key in node and any(abs(v - w) > 1e-6 for v, w in zip(node[key], (0, 0, 0, 1) if key == "rotation" else (0, 0, 0) if key == "translation" else (1, 1, 1))):
                problems.append(f"{name}: {key} {node[key]}")
        kids = [nodes[i] for i in node.get("children", [])]
        if {k["name"] for k in kids} != CHILDREN.get(name, set()):
            problems.append(f"{name}: children {[k['name'] for k in kids]}")
        total = count
        text = []
        for k in kids:
            _, _, c = measure(k)
            total += c
            text.append(f"{k['name']} at ({', '.join(f'{v:.2f}' for v in k.get('translation', (0, 0, 0)))})")
        limit = LIMITS.get(name, 0)
        if total > limit:
            problems.append(f"{name}: {total} triangles, limit {limit}")
        mats = sorted({doc["materials"][p["material"]]["name"] for p in meshes[node["mesh"]]["primitives"]})
        spans = " ".join(f"{a:7.2f}{b:8.2f}" for a, b in zip(lo, hi))
        print(f"{name:14}{total:>8} / {limit:<6} {spans}  {' '.join(mats)}{'  | ' + '; '.join(text) if text else ''}")

    problems += bad_numbers(path)
    lib.reset()
    bpy.ops.import_scene.gltf(filepath=path)
    for name in CLEAR:
        obj = bpy.data.objects[name]
        if not openings(obj):
            problems.append(f"{name}: an opening is not clear")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and not obj.parent and obj.name not in ("clock_face", "gear_a", "gear_b", "gear_c", "bell", "pendulum", "lamp_wall", "laundry_a", "laundry_b", "lampion"):
            low = min((obj.matrix_world @ v.co).z for v in obj.data.vertices)
            if low < -0.01:
                problems.append(f"{obj.name}: reaches below the ground ({low:.2f})")
    print(f"FILE {len(data) / 1024:.0f} KB, {len(top)} assets")
    print("PROBLEMS" if problems else "NO PROBLEMS")
    for p in problems:
        print("  -", p)
    return problems

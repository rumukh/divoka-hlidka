"""Shared helpers for the Blender 5.2 asset scripts.

Run a script headless:
    blender.exe --background --factory-startup --python tools/blender/<script>.py

Conventions (docs/art-bible.md): 1 unit = 1 bat metre, Z up in Blender (Y up after export), the
front of an asset looks towards -Y in Blender (+Z in the game), origin at the centre of the base.
Colours are vertex colours in linear space with ambient occlusion multiplied in. Material *names*
matter: the game replaces every material by its own shader of that name.
"""

import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS = os.path.join(ROOT, "public", "models")
CAPTURES = os.path.join(ROOT, ".captures", "models")

COLOR = "Color"


# ------------------------------------------------------------------------------------- scene


def reset():
    """Empties the file."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "NONE"
    return scene


def srgb(value):
    """Hex or 0-1 sRGB triple to a linear RGB tuple."""
    if isinstance(value, str):
        value = value.lstrip("#")
        value = tuple(int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in value)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))) if a != b else float(x >= a)
    return t * t * (3 - 2 * t)


def fbm(p, octaves=4, scale=1.0, seed=0.0):
    """Fractal noise in about [-1, 1]."""
    q = Vector(p) * scale + Vector((seed * 17.13, seed * 5.71, seed * 11.37))
    value, amp, total = 0.0, 1.0, 0.0
    for _ in range(octaves):
        value += amp * noise.noise(q)
        total += amp
        amp *= 0.5
        q = q * 2.03 + Vector((3.1, 1.7, 9.2))
    return value / total * 1.6


# Preview looks only; the game has its own shaders.
_PREVIEW = {
    "glow": dict(emission=3.0),
    "window": dict(emission=4.0),
    "crystal": dict(emission=0.7, roughness=0.12),
    "metal": dict(metallic=0.9, roughness=0.35),
    "gold": dict(metallic=1.0, roughness=0.25),
    "glass": dict(roughness=0.05),
    "eye": dict(roughness=0.04),
    "skin": dict(roughness=0.4),
    "leaf": dict(roughness=0.7),
}


def material(name):
    """Material `name`; the colour comes from the vertex colours."""
    found = bpy.data.materials.get(name)
    if found:
        return found
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    look = _PREVIEW.get(name, {})
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = COLOR
    links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = look.get("roughness", 0.8)
    bsdf.inputs["Metallic"].default_value = look.get("metallic", 0.0)
    if look.get("emission"):
        links.new(attr.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = look["emission"]
    return mat


# ----------------------------------------------------------------------------------- objects


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def from_bmesh(name, bm, mat=None):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = link(bpy.data.objects.new(name, mesh))
    if mat:
        mesh.materials.append(material(mat))
    return obj


def from_data(name, verts, faces, mat=None, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    mesh.validate()
    mesh.update()
    obj = link(bpy.data.objects.new(name, mesh))
    if mat:
        mesh.materials.append(material(mat))
    if smooth:
        shade_smooth(obj)
    return obj


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply(obj, kind, **settings):
    """Adds a modifier, sets its properties and applies it."""
    mod = obj.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(mod, key, value)
    activate(obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def bake_transform(obj):
    obj.data.transform(obj.matrix_basis)
    obj.matrix_basis = Matrix.Identity(4)
    return obj


def join(objs, name):
    """Joins objects (transforms applied) into one."""
    objs = [o for o in objs if o]
    for o in objs:
        bake_transform(o)
        if COLOR not in o.data.color_attributes:
            paint(o, (0.8, 0.8, 0.8))
        o.data.color_attributes.active_color = o.data.color_attributes[COLOR]
        if not o.data.uv_layers:
            o.data.uv_layers.new(name="UVMap")
        else:
            o.data.uv_layers[0].name = "UVMap"
    activate(objs[0])
    for o in objs:
        o.select_set(True)
    if len(objs) > 1:
        bpy.ops.object.join()
    out = bpy.context.view_layer.objects.active
    out.name = name
    out.data.name = name
    return out


def duplicate(obj, name=None):
    copy = obj.copy()
    copy.data = obj.data.copy()
    if name:
        copy.name = name
        copy.data.name = name
    return link(copy)


def shade_smooth(obj, angle=None):
    """Smooth shading; with an angle (degrees), sharper edges stay hard."""
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if angle is not None:
        activate(obj)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
        # Turn the "smooth by angle" modifier (if any) into real data.
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh.update()
    return obj


# -------------------------------------------------------------------------------- primitives


def sphere(name, radius=1.0, location=(0, 0, 0), scale=(1, 1, 1), segments=24, rings=16, mat=None, rotation=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    obj = from_bmesh(name, bm, mat)
    obj.matrix_basis = Matrix.LocRotScale(Vector(location), Euler(rotation), Vector(scale))
    bake_transform(obj)
    return shade_smooth(obj)


def ico(name, radius=1.0, location=(0, 0, 0), scale=(1, 1, 1), subdivisions=3, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    obj = from_bmesh(name, bm, mat)
    obj.matrix_basis = Matrix.LocRotScale(Vector(location), None, Vector(scale))
    bake_transform(obj)
    return shade_smooth(obj)


def cube(name, size=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0), bevel=0.0, segments=2, mat=None):
    """A box centred at `location`, optionally with rounded edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segments, profile=0.5, affect="EDGES")
    obj = from_bmesh(name, bm, mat)
    obj.matrix_basis = Matrix.LocRotScale(Vector(location), Euler(rotation), None)
    bake_transform(obj)
    return shade_smooth(obj, 35)


def tube(name, points, radii, segments=10, mat=None, cap=True, twist=0.0):
    """A tube along `points` with a radius for each point."""
    points = [Vector(p) for p in points]
    verts, faces = [], []
    tangent = (points[1] - points[0]).normalized()
    side = tangent.orthogonal().normalized()
    for i, p in enumerate(points):
        if 0 < i < len(points) - 1:
            new = (points[i + 1] - points[i - 1]).normalized()
        elif i == len(points) - 1:
            new = (points[i] - points[i - 1]).normalized()
        else:
            new = tangent
        side = (side - new * side.dot(new)).normalized()
        tangent = new
        up = tangent.cross(side)
        r = radii[i] if hasattr(radii, "__len__") else radii
        for s in range(segments):
            a = 2 * math.pi * s / segments + twist * i
            verts.append(p + (side * math.cos(a) + up * math.sin(a)) * r)
    for i in range(len(points) - 1):
        for s in range(segments):
            a, b = i * segments + s, i * segments + (s + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    if cap:
        faces.append(tuple(reversed(range(segments))))
        faces.append(tuple(range((len(points) - 1) * segments, len(points) * segments)))
    return from_data(name, verts, faces, mat)


def lathe(name, profile, segments=24, mat=None, wobble=0.0, seed=0):
    """Rotates [(radius, z), ...] around Z."""
    verts, faces = [], []
    for r, z in profile:
        for s in range(segments):
            a = 2 * math.pi * s / segments
            k = 1.0
            if wobble:
                k += wobble * fbm((math.cos(a), math.sin(a), z * 0.7), 2, 1.3, seed)
            verts.append((math.cos(a) * r * k, math.sin(a) * r * k, z))
    n = len(profile)
    for i in range(n - 1):
        for s in range(segments):
            a, b = i * segments + s, i * segments + (s + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    if profile[0][0] > 1e-5:
        faces.append(tuple(reversed(range(segments))))
    if profile[-1][0] > 1e-5:
        faces.append(tuple(range((n - 1) * segments, n * segments)))
    obj = from_data(name, verts, faces, mat)
    apply(obj, "WELD", merge_threshold=1e-4)
    return shade_smooth(obj)


def displace(obj, amount, scale=1.0, octaves=3, seed=0.0, along=None):
    """Pushes vertices along their normals by fractal noise."""
    mesh = obj.data
    normals = [v.normal.copy() for v in mesh.vertices]
    for v, n in zip(mesh.vertices, normals):
        d = Vector(along) if along else n
        v.co += d * (amount * fbm(v.co, octaves, scale, seed))
    mesh.update()
    return obj


def curve(points, t):
    """Point at `t` (0 to 1) of a smooth line through `points`."""
    path = [Vector(p) for p in points]
    n = len(path) - 1
    k = min(int(t * n), n - 1)
    f = t * n - k
    p0, p1, p2, p3 = path[max(k - 1, 0)], path[k], path[k + 1], path[min(k + 2, n)]
    return 0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f**3)


def plume(name, points, width, colors, rings=30, around=8, seed=0, mat="petal", core=0.5, droop=0.35, long=1.0):
    """An ostrich plume along `points`: a soft swirled body, and barbs that hang over at their tips."""
    rng = random.Random(seed)
    dark, light = srgb(colors[0]), srgb(colors[1])

    def full(t):
        return (0.4 + 0.6 * math.sin(math.pi * min(1, 0.1 + 0.78 * t)) ** 0.8) * (1 - 0.85 * smoothstep(0.72, 1.0, t) ** 1.5)

    n = 40
    line = [curve(points, i / n) for i in range(n + 1)]
    body = tube("body", line, [width * core * full(i / n) + 0.002 for i in range(n + 1)], 14, mat, twist=0.12)
    tones = {}
    for i, v in enumerate(body.data.vertices):
        ring, s = divmod(i, 14)
        wave = math.sin(s / 14 * math.pi * 2 * 4 + ring * 0.12 * 4)
        c = line[min(ring, n)]
        v.co = c + (v.co - c) * (1 + 0.16 * wave)
        tones[i] = mix(dark, light, 0.42 + 0.4 * wave)
    layer = body.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for poly in body.data.polygons:
        for li in poly.loop_indices:
            layer.data[li].color = (*tones[body.data.loops[li].vertex_index], 1.0)
    shade_smooth(body)

    verts, faces, tone = [], [], []
    for i in range(rings):
        t = (i + 0.3) / rings
        root = curve(points, t)
        along = (curve(points, min(1, t + 0.02)) - curve(points, max(0, t - 0.02))).normalized()
        side = (Vector((1, 0, 0)) - along * along.x).normalized()
        up = side.cross(along).normalized()
        reach = width * full(t) * long
        for s in range(around):
            turn = 2 * math.pi * (s + 0.5 * (i % 2) + 0.3 * rng.random()) / around
            out = side * math.cos(turn) + up * math.sin(turn)
            d = (out + along * (0.75 + 0.5 * rng.random())).normalized()
            size = reach * (0.85 + 0.35 * rng.random())
            across = along.cross(out).normalized()
            w = size * 0.3
            start = len(verts)
            shadeof = 0.35 + 0.35 * rng.random()
            for k in range(6):
                q = k / 5
                c = root + out * width * core * full(t) * 0.7 + d * size * q + Vector((0, 0, -droop * size * q * q)) - out * 0.25 * size * q * q
                half = across * w * (1 - q**2.4) * 0.5
                verts += [c - half, c + half]
                tone += [mix(dark, light, shadeof + 0.65 * q)] * 2
            for k in range(5):
                a = start + k * 2
                faces.append((a, a + 1, a + 3, a + 2))
    blades = from_data(name, verts, faces, mat)
    layer = blades.data.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    for poly in blades.data.polygons:
        for li in poly.loop_indices:
            layer.data[li].color = (*tone[blades.data.loops[li].vertex_index], 1.0)
    return join([body, blades], name)

def voxel_union(objs, name, voxel=0.03, smooth=4, factor=0.5, mat=None):
    """Melts overlapping solids into one organic body."""
    out = join(objs, name)
    apply(out, "REMESH", mode="VOXEL", voxel_size=voxel, adaptivity=0.0)
    if smooth:
        apply(out, "SMOOTH", factor=factor, iterations=smooth)
    out.data.materials.clear()
    if mat:
        out.data.materials.append(material(mat))
    return shade_smooth(out)


def decimate(obj, triangles):
    """Reduces to about this many triangles."""
    count = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if count > triangles:
        apply(obj, "DECIMATE", ratio=triangles / count)
        shade_smooth(obj)
    return obj


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# ------------------------------------------------------------------------- colours, UV, AO


def paint(obj, color, only=None):
    """Sets vertex colours. `color` is a linear RGB triple or f(co, normal, material) -> RGB.

    `only` limits the change to faces with that material name.
    """
    mesh = obj.data
    layer = mesh.color_attributes.get(COLOR)
    if layer is None:
        layer = mesh.color_attributes.new(COLOR, "FLOAT_COLOR", "CORNER")
    mesh.color_attributes.active_color = layer
    names = [m.name.split(".")[0] if m else "" for m in mesh.materials] or [""]
    for poly in mesh.polygons:
        name = names[min(poly.material_index, len(names) - 1)]
        if only and name != only:
            continue
        for li in poly.loop_indices:
            if callable(color):
                v = mesh.vertices[mesh.loops[li].vertex_index]
                n = v.normal if poly.use_smooth else poly.normal
                c = color(v.co, n, name)
            else:
                c = color
            layer.data[li].color = (c[0], c[1], c[2], 1.0)
    return obj


def bake_ao(obj, strength=0.85, distance=1.5, samples=40, ground=True, skip=("glow", "window", "eye"), others=()):
    """Multiplies the vertex colours by ray-cast ambient occlusion."""
    mesh = obj.data
    if COLOR not in mesh.color_attributes:
        paint(obj, (0.8, 0.8, 0.8))
    layer = mesh.color_attributes[COLOR]
    deps = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(obj, deps)]
    trees += [BVHTree.FromObject(o, deps) for o in others]
    rng = random.Random(7)
    rays = []
    for i in range(samples):
        # Cosine-weighted directions around +Z.
        u, a = (i + 0.5) / samples, i * 2.399963 + rng.random() * 0.2
        r = math.sqrt(u)
        rays.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
    occlusion = []
    for v in mesh.vertices:
        n = v.normal
        q = Vector((0, 0, 1)).rotation_difference(n)
        origin = v.co + n * 0.012
        hit = 0.0
        for ray in rays:
            d = q @ ray
            best = distance
            for tree in trees:
                loc = tree.ray_cast(origin, d, distance)
                if loc[0] is not None:
                    best = min(best, loc[3])
            if ground and d.z < -1e-3 and origin.z > 0:
                best = min(best, origin.z / -d.z)
            hit += 1 - best / distance
        occlusion.append(1 - strength * hit / samples)
    names = [m.name.split(".")[0] if m else "" for m in mesh.materials] or [""]
    for poly in mesh.polygons:
        if names[min(poly.material_index, len(names) - 1)] in skip:
            continue
        for li in poly.loop_indices:
            k = occlusion[mesh.loops[li].vertex_index]
            c = layer.data[li].color
            layer.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)
    return obj


def box_uv(obj, scale=1.0, only=None):
    """UVs in metres, projected along the dominant axis of each face (for tiling textures)."""
    mesh = obj.data
    uv = mesh.uv_layers[0] if mesh.uv_layers else mesh.uv_layers.new(name="UVMap")
    names = [m.name.split(".")[0] if m else "" for m in mesh.materials] or [""]
    for poly in mesh.polygons:
        if only and names[min(poly.material_index, len(names) - 1)] != only:
            continue
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            p = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                w = (p.x, p.y)
            elif ax >= ay:
                w = (p.y, p.z)
            else:
                w = (p.x, p.z)
            uv.data[li].uv = (w[0] * scale, w[1] * scale)
    return obj


def tidy_uv(objs, keep=()):
    """Takes away texture coordinates that nobody needs. They split the vertices and double the file.

    `keep`: names of the materials that do need them.
    """
    stack = list(objs)
    while stack:
        obj = stack.pop()
        stack.extend(obj.children)
        if obj.type != "MESH":
            continue
        mesh = obj.data
        names = [m.name.split(".")[0] if m else "" for m in mesh.materials] or [""]
        if not any(n in keep for n in names):
            while mesh.uv_layers:
                mesh.uv_layers.remove(mesh.uv_layers[0])
        elif mesh.uv_layers:
            uv = mesh.uv_layers[0]
            for poly in mesh.polygons:
                if names[min(poly.material_index, len(names) - 1)] not in keep:
                    for li in poly.loop_indices:
                        uv.data[li].uv = (0.0, 0.0)
    return objs

# --------------------------------------------------------------------------------- output


def export(path, objs):
    """Writes the objects (with their children) as one GLB into public/models."""
    if not os.path.isabs(path):
        path = os.path.join(MODELS, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")

    def select(o):
        o.select_set(True)
        for c in o.children:
            select(c)

    for o in objs:
        select(o)
    for mesh in bpy.data.meshes:
        if COLOR in mesh.color_attributes:
            mesh.color_attributes.active_color = mesh.color_attributes[COLOR]
            mesh.color_attributes.render_color_index = mesh.color_attributes.find(COLOR)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_image_format="NONE",
    )
    total = sum(triangles(o) for o in bpy.context.selected_objects if o.type == "MESH")
    print(f"EXPORT {os.path.relpath(path, ROOT)}: {len(objs)} assets, {total} triangles, {os.path.getsize(path) / 1024:.0f} KB")
    return path


def bounds(objs):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    stack = list(objs)
    while stack:
        o = stack.pop()
        stack.extend(o.children)
        if o.type != "MESH":
            continue
        for c in o.bound_box:
            p = o.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, p))
            hi = Vector(map(max, hi, p))
    return lo, hi


def preview(name, objs, yaw=35, pitch=15, size=(1000, 800), night=True, zoom=1.0, samples=48, ground=True, target=None, lens=60):
    """Renders the objects into .captures/models/<name>.png. Lights and camera are removed again."""
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    os.makedirs(CAPTURES, exist_ok=True)
    keep = set(objs)
    stack = list(objs)
    while stack:
        o = stack.pop()
        keep.add(o)
        stack.extend(o.children)
    hidden = [o for o in scene.objects if o not in keep and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    lo, hi = bounds(objs)
    centre = Vector(target) if target else (lo + hi) / 2
    radius = max((hi - lo).length / 2, 0.1)
    made = []

    def add(data, location, look):
        obj = link(bpy.data.objects.new(data.name, data))
        obj.location = location
        obj.rotation_euler = (Vector(look) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
        made.append(obj)
        return obj

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = lens
    dist = radius / math.tan(cam_data.angle / 2) * 1.12 / zoom
    a, b = math.radians(yaw), math.radians(pitch)
    eye = centre + Vector((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))) * dist
    scene.camera = add(cam_data, eye, centre)
    cam_data.clip_end = dist * 20

    def area(name_, color, energy, direction, scale):
        light = bpy.data.lights.new(name_, "AREA")
        light.color, light.size = color, radius * scale
        light.energy = energy * radius * radius * 12
        add(light, centre + Vector(direction).normalized() * radius * 3.2, centre)

    if night:
        area("Moon", (0.55, 0.7, 1.0), 9, (-0.7, 0.8, 1.1), 1.2)
        area("Fill", (0.55, 0.45, 1.0), 2.2, (0.4, -1.0, 0.5), 3.0)
        area("Warm", (1.0, 0.7, 0.4), 3.0, (1.0, -0.5, 0.1), 0.8)
    else:
        area("Key", (1, 0.97, 0.92), 9, (-0.6, -0.9, 1.0), 1.6)
        area("Fill", (0.8, 0.88, 1), 4, (0.9, -0.6, 0.5), 3.0)
        area("Rim", (1, 1, 1), 6, (0.2, 1.0, 0.8), 1.4)
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.02, 0.03, 0.09, 1) if night else (0.35, 0.38, 0.45, 1)
    bg.inputs["Strength"].default_value = 1.0
    old_world, scene.world = scene.world, world
    if ground:
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=radius * 14)
        plane = from_bmesh("PreviewGround", bm)
        plane.location.z = min(lo.z, 0) - 0.002
        g = bpy.data.materials.new("PreviewGround")
        g.use_nodes = True
        gb = next(n for n in g.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        gb.inputs["Base Color"].default_value = (0.05, 0.06, 0.12, 1) if night else (0.3, 0.32, 0.36, 1)
        plane.data.materials.append(g)
        made.append(plane)

    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU"
    except Exception as error:  # noqa: BLE001 - the CPU works too
        print("Cycles on CPU:", error)
    scene.view_settings.view_transform = "AgX"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    out = os.path.join(CAPTURES, f"{name}.png")
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    for o in hidden:
        o.hide_render = False
    scene.world = old_world
    print("PREVIEW", os.path.relpath(out, ROOT))
    return out


def sheet(name, objs, columns=4, gap=1.25, **kwargs):
    """A contact sheet: the assets side by side, scaled to the same size."""
    copies = []
    for i, o in enumerate(objs):
        lo, hi = bounds([o])
        s = 2.0 / max((hi - lo).length, 1e-3) * 1.6
        holder = link(bpy.data.objects.new(f"_{o.name}", None))
        copies.append(holder)

        def clone(src, parent):
            c = src.copy()
            link(c)
            c.parent = parent
            c.matrix_parent_inverse = Matrix.Identity(4)
            if parent is holder:
                c.matrix_basis = src.matrix_world.copy()
            for child in src.children:
                clone(child, c)

        clone(o, holder)
        col, row = i % columns, i // columns
        centre = (lo + hi) / 2
        holder.scale = (s, s, s)
        holder.location = Vector((col * 2.6 * gap, row * 3.0 * gap, 0)) - Vector((centre.x * s, centre.y * s, lo.z * s))
    out = preview(name, copies, **{"yaw": 0, "pitch": 38, "size": (1500, 1100), **kwargs})
    for h in copies:
        stack = [h]
        while stack:
            o = stack.pop()
            stack.extend(o.children)
            bpy.data.objects.remove(o, do_unlink=True)
    return out

# ---------------------------------------------------------------------------------------- clay
# Soft bodies out of balls, ovals and rods that melt into each other, given as signed distances. Every lump can name the
# bone that moves it: the skin follows the bones to which it is nearest.


class Clay:
    """`melt`: how softly the lumps flow into each other, unless one of them says something else."""

    def __init__(self, melt=0.06):
        self.melt = melt
        self.lumps = []

    def add(self, field, lo, hi, bone=None, melt=None, cut=False):
        """`field`: places (n, 3) -> distances. A `cut` takes away."""
        self.lumps.append((field, np.array(lo, float), np.array(hi, float), bone, self.melt if melt is None else melt, cut))
        return self

    def oval(self, at, radii, bone=None, turn=(0, 0, 0), melt=None, cut=False):
        """`turn` in degrees."""
        c, r = np.array(at, float), np.array(radii, float)
        axes = np.array(Euler([math.radians(a) for a in turn]).to_matrix())

        def field(p):
            q = (p - c) @ axes
            k0 = np.sqrt(((q / r) ** 2).sum(1))
            k1 = np.sqrt(((q / (r * r)) ** 2).sum(1))
            return np.where(k0 < 1e-6, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

        m = r.max()
        return self.add(field, c - m, c + m, bone, melt, cut)

    def ball(self, at, radius, bone=None, melt=None, cut=False):
        return self.oval(at, (radius,) * 3, bone, melt=melt, cut=cut)

    def rod(self, a, b, ra, rb=None, bone=None, melt=None, cut=False):
        """From `a` to `b`, with a radius at each end."""
        a, b = np.array(a, float), np.array(b, float)
        rb = ra if rb is None else rb
        ba = b - a
        l2 = float(ba @ ba)
        rr = ra - rb
        a2 = l2 - rr * rr
        if a2 <= 1e-9:
            return self.ball(a if ra > rb else b, max(ra, rb), bone, melt, cut)

        def field(p):
            pa = p - a
            y = pa @ ba
            z = y - l2
            v = pa * l2 - np.outer(y, ba)
            x2 = (v * v).sum(1)
            y2, z2 = y * y * l2, z * z * l2
            k = np.sign(rr) * rr * rr * x2
            low = np.sqrt(x2 + z2) / l2 - rb
            high = np.sqrt(x2 + y2) / l2 - ra
            side = (np.sqrt(x2 * a2 / l2) + y * rr) / l2 - ra
            return np.where(np.sign(z) * a2 * z2 > k, low, np.where(np.sign(y) * a2 * y2 < k, high, side))

        m = max(ra, rb)
        return self.add(field, np.minimum(a, b) - m, np.maximum(a, b) + m, bone, melt, cut)

    def chain(self, points, radii, bone=None, melt=None):
        """Rods from point to point; `bone` can be a list with one name for each rod."""
        for i in range(len(points) - 1):
            self.rod(points[i], points[i + 1], radii[i], radii[i + 1], bone[i] if isinstance(bone, (list, tuple)) else bone, melt)
        return self

    def distance(self, p):
        total = None
        for field, _, _, _, k, cut in self.lumps:
            d = field(p)
            if total is None:
                total = d
            elif cut:
                h = np.clip(0.5 - 0.5 * (total + d) / max(k, 1e-6), 0, 1)
                total = total + (-d - total) * h + k * h * (1 - h)
            else:
                h = np.clip(0.5 + 0.5 * (total - d) / max(k, 1e-6), 0, 1)
                total = total + (d - total) * h - k * h * (1 - h)
        return total

    def slope(self, p, e=2e-3):
        out = np.empty_like(p)
        for axis in range(3):
            step = np.zeros(3)
            step[axis] = e
            out[:, axis] = self.distance(p + step) - self.distance(p - step)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)

    def mesh(self, name, voxel=0.03, tris=None, mat=None, relax=6):
        solid = [lump for lump in self.lumps if not lump[5]]
        lo = np.min([lump[1] for lump in solid], axis=0) - 3 * voxel - self.melt
        hi = np.max([lump[2] for lump in solid], axis=0) + 3 * voxel + self.melt
        size = np.ceil((hi - lo) / voxel).astype(int) + 1
        axes = [lo[i] + voxel * np.arange(size[i]) for i in range(3)]
        grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
        field = np.concatenate([self.distance(part) for part in np.array_split(grid, max(1, len(grid) // 400000))])
        verts, quads = surface_net(field.reshape(size), lo, voxel)
        for _ in range(relax):
            verts = smooth_net(verts, quads)
            verts -= self.slope(verts) * self.distance(verts)[:, None]
        obj = from_data(name, verts, quads, mat)
        return decimate(obj, tris) if tris else obj

    def weights(self, places, soft=0.07, sides=True):
        """Which bones move these places, as [{bone: weight}]. `sides`: what ends with _l or _r stays on its side."""
        p = np.array([tuple(v) for v in places], float)
        near = {}
        for field, _, _, bone, _, cut in self.lumps:
            if bone and not cut:
                d = field(p)
                near[bone] = np.minimum(near[bone], d) if bone in near else d
        names = list(near)
        table = np.stack([near[n] for n in names], 1)
        if sides:
            for i, n in enumerate(names):
                if n.endswith(("_l", "_r")):
                    table[:, i] += 4 * np.maximum(0, (-1 if n.endswith("_l") else 1) * p[:, 0] - 0.015)
        w = np.exp(-(table - table.min(1, keepdims=True)) / soft)
        w[w < 0.03] = 0
        w /= w.sum(1, keepdims=True)
        return [{names[i]: float(row[i]) for i in np.argsort(-row)[:4] if row[i] > 0} for row in w]


def surface_net(field, lo, step):
    """The surface where a grid of distances changes its sign: one place for each cell, one quad for each crossed edge."""
    inside = field < 0
    nx, ny, nz = field.shape
    corners = [(x, y, z) for x in (0, 1) for y in (0, 1) for z in (0, 1)]
    count = sum(inside[x : nx - 1 + x, y : ny - 1 + y, z : nz - 1 + z].astype(np.int8) for x, y, z in corners)
    cells = np.argwhere((count > 0) & (count < 8))
    i, j, k = cells.T
    value = {c: field[i + c[0], j + c[1], k + c[2]] for c in corners}
    total, hits = np.zeros((len(cells), 3)), np.zeros(len(cells))
    for a in corners:
        for axis in range(3):
            if a[axis]:
                continue
            b = tuple(1 if n == axis else a[n] for n in range(3))
            cross = (value[a] < 0) != (value[b] < 0)
            t = value[a][cross] / (value[a][cross] - value[b][cross])
            at = np.tile(np.array(a, float), (len(t), 1))
            at[:, axis] = t
            total[cross] += at
            hits[cross] += 1
    verts = np.array(lo) + (cells + total / hits[:, None]) * step
    index = np.full((nx - 1, ny - 1, nz - 1), -1)
    index[i, j, k] = np.arange(len(cells))
    quads = []
    for axis in range(3):
        low = [slice(1, -1)] * 3
        high = [slice(1, -1)] * 3
        low[axis], high[axis] = slice(0, -1), slice(1, None)
        a, b = inside[tuple(low)], inside[tuple(high)]
        at = np.argwhere(a != b) + [0 if n == axis else 1 for n in range(3)]
        out = a[a != b]
        u, v = np.zeros(3, int), np.zeros(3, int)
        u[(axis + 1) % 3] = v[(axis + 2) % 3] = 1
        ring = [index[tuple((at - d).T)] for d in (u + v, v, 0 * u, u)]
        quad = np.stack(ring, 1)
        quad[~out] = quad[~out][:, ::-1]
        quads.append(quad)
    return verts, np.concatenate(quads)


def smooth_net(verts, quads):
    """Every place moves half way to the middle of its neighbours."""
    total, count = np.zeros_like(verts), np.zeros(len(verts))
    for a in range(4):
        one, two = quads[:, a], quads[:, (a + 1) % 4]
        np.add.at(total, one, verts[two])
        np.add.at(total, two, verts[one])
        np.add.at(count, one, 1)
        np.add.at(count, two, 1)
    return verts * 0.5 + total / np.maximum(count, 1)[:, None] * 0.5


# --------------------------------------------------------------------------------------- bones


def tie(obj, weights):
    """Says which bones move a part: one name for all of it, [{bone: weight}] for each place, or f(place) -> {bone: weight}."""
    groups = {}
    for v in obj.data.vertices:
        here = {weights: 1.0} if isinstance(weights, str) else weights(v.co) if callable(weights) else weights[v.index]
        for bone, w in here.items():
            if w > 0.002:
                groups.setdefault(bone, []).append((v.index, w))
    for bone, places in groups.items():
        group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
        for i, w in places:
            group.add([i], w, "REPLACE")
    return obj


def set_hair(obj, length):
    """Length of the hair (0 to 1) in the fourth channel of the colours: a number or f(place, normal) -> number."""
    mesh = obj.data
    layer = mesh.color_attributes[COLOR]
    long = [length(v.co, v.normal) if callable(length) else length for v in mesh.vertices]
    for loop in mesh.loops:
        c = layer.data[loop.index].color
        layer.data[loop.index].color = (c[0], c[1], c[2], max(0.0, min(1.0, long[loop.vertex_index])))
    return obj


def figure(name, bones, parts, ao=None):
    """Joins tied parts into one skin on a skeleton. `bones`: {bone: (place, parent)}, parents first; every bone stands
    upright, so that in the game it turns around the axes of the model. `parts`: a list, or several lists whose parts do
    not darken each other. `ao`: settings for `bake_ao`; the length of the hair stays."""
    skins = []
    for group in parts if isinstance(parts[0], (list, tuple)) else [parts]:
        skin = join(group, f"{name}_skin")
        skin.data.validate()
        if ao is not None:
            mesh = skin.data
            layer = mesh.color_attributes[COLOR]
            before = np.empty(len(mesh.loops) * 4, np.float32)
            layer.data.foreach_get("color", before)
            bake_ao(skin, **ao)
            after = np.empty_like(before)
            layer.data.foreach_get("color", after)
            after[3::4] = before[3::4]
            layer.data.foreach_set("color", after)
        skins.append(skin)
    skin = join(skins, f"{name}_skin") if len(skins) > 1 else skins[0]
    data = bpy.data.armatures.new(name)
    frame = link(bpy.data.objects.new(name, data))
    activate(frame)
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (at, parent) in bones.items():
        b = data.edit_bones.new(bone)
        b.head, b.tail, b.roll = Vector(at), Vector(at) + Vector((0, 0, 0.1)), 0
        if parent:
            b.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for group in list(skin.vertex_groups):
        if group.name not in bones:
            raise ValueError(f"{name}: no bone {group.name}")
        group.name = f"{name}_{group.name}"
    for b in data.bones:
        b.name = f"{name}_{b.name}"
    skin.parent = frame
    skin.modifiers.new("skeleton", "ARMATURE").object = frame
    return frame

"""Previews for town.py: the game's tiling textures on lib.py's materials, contact sheets.

The textures only live in the preview scene (the exported file has none). They show whether the UVs
fit, and faces seen from behind turn magenta, because the game culls them.
"""

import json
import math
import os

import bpy
import numpy as np

import lib
from lib import CAPTURES, ROOT, preview

TEXTURES = os.path.join(ROOT, "public", "textures")
_dressed = False


def _texture(nodes, links, vector, file, color):
    node = nodes.new("ShaderNodeTexImage")
    node.image = bpy.data.images.load(os.path.join(TEXTURES, file), check_existing=True)
    node.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    links.new(vector, node.inputs["Vector"])
    return node.outputs["Color"]


def _dress_tiling(name, entry):
    """2 x texture x vertex colour, normal map and roughness, as in the game."""
    mat = lib.material(name)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    attr = next(n for n in nodes if n.type == "VERTEX_COLOR")
    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    scale = nodes.new("ShaderNodeVectorMath")
    scale.operation = "SCALE"
    scale.inputs["Scale"].default_value = 1 / entry["size"]
    links.new(uv.outputs["UV"], scale.inputs[0])
    files = entry["files"]
    double = nodes.new("ShaderNodeVectorMath")
    double.operation = "SCALE"
    double.inputs["Scale"].default_value = 2.0
    links.new(_texture(nodes, links, scale.outputs[0], files["c"], True), double.inputs[0])
    mult = nodes.new("ShaderNodeVectorMath")
    mult.operation = "MULTIPLY"
    links.new(attr.outputs["Color"], mult.inputs[0])
    links.new(double.outputs[0], mult.inputs[1])
    links.new(mult.outputs[0], bsdf.inputs["Base Color"])
    bump = nodes.new("ShaderNodeNormalMap")
    bump.uv_map = "UVMap"
    links.new(_texture(nodes, links, scale.outputs[0], files["n"], False), bump.inputs["Color"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    split = nodes.new("ShaderNodeSeparateColor")
    links.new(_texture(nodes, links, scale.outputs[0], files["m"], False), split.inputs["Color"])
    links.new(split.outputs["Green"], bsdf.inputs["Roughness"])


def _dress_eye():
    """Iris and pupil from the UVs, as in src/view/gear.ts: u = angle from the gaze, v = pupil size."""
    mat = lib.material("eye")
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    attr = next(n for n in nodes if n.type == "VERTEX_COLOR")
    uv = nodes.new("ShaderNodeUVMap")
    uv.uv_map = "UVMap"
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(uv.outputs["UV"], split.inputs[0])

    def math_(op, a, b, clamp=False):
        node = nodes.new("ShaderNodeMath")
        node.operation, node.use_clamp = op, clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                node.inputs[i].default_value = v
            else:
                links.new(v, node.inputs[i])
        return node.outputs[0]

    def blend(factor, a, b):
        node = nodes.new("ShaderNodeMix")
        node.data_type = "RGBA"
        links.new(factor, node.inputs["Factor"])
        for socket, v in zip([s for s in node.inputs if s.type == "RGBA"], (a, b)):
            if isinstance(v, tuple):
                socket.default_value = (*v, 1)
            else:
                links.new(v, socket)
        return next(s for s in node.outputs if s.type == "RGBA")

    past = math_("SUBTRACT", split.outputs["X"], split.outputs["Y"])
    white = math_("GREATER_THAN", past, 0.42 / math.pi)
    black = math_("LESS_THAN", past, 0.0)
    color = blend(black, blend(white, attr.outputs["Color"], (1.0, 0.92, 0.8)), (0.01, 0.004, 0.01))
    links.new(color, bsdf.inputs["Base Color"])


def dress():
    """Gives the materials of lib.py the textures of the game and marks back faces."""
    global _dressed
    if _dressed:
        return
    _dressed = True
    index = os.path.join(TEXTURES, "textures.json")
    if os.path.exists(index):
        with open(index, encoding="utf-8") as f:
            sets = json.load(f)["sets"]
        for name in ("roof", "stone", "plaster", "wood", "rock"):
            if name in sets:
                _dress_tiling(name, sets[name])
    atlas = os.path.join(TEXTURES, "leaves.webp")
    if os.path.exists(atlas):
        mat = lib.material("leaf")
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
        attr = next(n for n in nodes if n.type == "VERTEX_COLOR")
        uv = nodes.new("ShaderNodeUVMap")
        uv.uv_map = "UVMap"
        color = _texture(nodes, links, uv.outputs["UV"], "leaves.webp", True)
        mult = nodes.new("ShaderNodeVectorMath")
        mult.operation = "MULTIPLY"
        links.new(attr.outputs["Color"], mult.inputs[0])
        links.new(color, mult.inputs[1])
        links.new(mult.outputs[0], bsdf.inputs["Base Color"])
        test = nodes.new("ShaderNodeMath")
        test.operation = "GREATER_THAN"
        test.inputs[1].default_value = 0.5
        links.new(color.node.outputs["Alpha"], test.inputs[0])
        links.new(test.outputs[0], bsdf.inputs["Alpha"])
    _dress_eye()
    for name, power in (("window", 2.0), ("glow", 2.5)):  # as in the game
        node = next(n for n in lib.material(name).node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        node.inputs["Emission Strength"].default_value = power
    for mat in bpy.data.materials:
        if not mat.node_tree or mat.name.startswith("Preview") or mat.name in ("leaf", "cloth", "petal"):
            continue
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        out = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
        bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not out or not bsdf:
            continue
        geo = nodes.new("ShaderNodeNewGeometry")
        path = nodes.new("ShaderNodeLightPath")
        both = nodes.new("ShaderNodeMath")
        both.operation = "MULTIPLY"
        bad = nodes.new("ShaderNodeEmission")
        bad.inputs["Color"].default_value = (1, 0, 0.8, 1)
        choose = nodes.new("ShaderNodeMixShader")
        links.new(geo.outputs["Backfacing"], both.inputs[0])
        links.new(path.outputs["Is Camera Ray"], both.inputs[1])
        links.new(both.outputs[0], choose.inputs[0])
        links.new(bsdf.outputs[0], choose.inputs[1])
        links.new(bad.outputs[0], choose.inputs[2])
        links.new(choose.outputs[0], out.inputs["Surface"])


def montage(files, out, columns=2, keep=False):
    """Puts PNG files side by side."""
    tiles = []
    for f in files:
        img = bpy.data.images.load(f, check_existing=False)
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        tiles.append(px.reshape(h, w, 4))
        bpy.data.images.remove(img)
        if not keep:
            os.remove(f)
    h, w = tiles[0].shape[:2]
    rows = math.ceil(len(tiles) / columns)
    big = np.zeros((rows * h, columns * w, 4), dtype=np.float32)
    big[..., 3] = 1
    for i, t in enumerate(tiles):
        r, c = i // columns, i % columns
        big[(rows - 1 - r) * h : (rows - r) * h, c * w : (c + 1) * w] = t
    img = bpy.data.images.new("Montage", columns * w, rows * h, alpha=False)
    img.pixels.foreach_set(big.ravel())
    img.filepath_raw = os.path.join(CAPTURES, f"{out}.png")
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    print("MONTAGE", out)


# key, yaw, pitch, zoom, night
VIEWS = (("a", 32, 8, 1.35, True), ("b", -28, 38, 1.35, True), ("c", 32, 8, 1.35, False), ("d", -28, 38, 1.35, False))


def review(name, objs, views=VIEWS, size=(600, 520), samples=32, columns=2, **kwargs):
    """A sheet of views: front three-quarter and bat's eye, at night and by day."""
    dress()
    files = []
    for key, yaw, pitch, zoom, night in views:
        files.append(preview(f"_{name}_{key}", objs, yaw=yaw, pitch=pitch, size=size, night=night, zoom=zoom, samples=samples, **kwargs))
    montage(files, f"town-{name}", columns)


def look(name, objs, spec, size=(600, 520), samples=24):
    """Close-ups `yaw,pitch,zoom,x,y,z;...` at night with a touch of day light."""
    dress()
    files = []
    for i, part in enumerate(spec.split(";")):
        yaw, pitch, zoom, x, y, z = (float(v) for v in part.split(","))
        files.append(preview(f"_{name}_look{i}", objs, yaw=yaw, pitch=pitch, size=size, night=False, zoom=zoom, samples=samples, target=(x, y, z)))
    montage(files, f"town-{name}-look", min(2, len(files)))

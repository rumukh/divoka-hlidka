"""Statues for the bridge of town.glb, about 3.6 units tall, facing -Y."""

from town_kit import *  # noqa: F403

GOLD = srgb("#ffc552")
MARBLE = "#cfc6b6"


def robe(m, profile, col, folds=4, n=8, squash=0.72, depth=0.13, seed=0):
    """A draped body: rings with vertical folds."""
    rings, cols = [], []
    for k, (r, z) in enumerate(profile):
        ring = []
        for j in range(n):
            a = 2 * PI * j / n
            f = depth * math.sin(folds * a + seed + z * 0.5) * (1 if k < len(profile) - 2 else 0.2)
            ring.append((math.cos(a) * r * (1 + f), math.sin(a) * r * squash * (1 + f), z))
            cols.append(tint(col, 1 + 1.6 * f))
        rings.append(ring)
    m.loops(rings, "plaster", cols, cap1=True)


def pedestal(m, w, h, col):
    square = ((-w, -w), (w, -w), (w, w), (-w, w))
    m.loops([[(x * k, y * k, z) for x, y in square] for k, z in ((1.2, 0), (1.15, h * 0.2), (0.92, h * 0.28), (0.92, h * 0.78), (1.15, h * 0.86), (1.12, h))], "plaster", col, cap1=True)


def cup(m, inner, rim, r, segments, mat, col):
    """The inside of a horn or a cup: a funnel seen from the open side."""
    a, b = Vector(inner), Vector(rim)
    d = (b - a).normalized()
    s = d.orthogonal().normalized()
    u = d.cross(s)
    ring = [b + (s * math.cos(2 * PI * j / segments) + u * math.sin(2 * PI * j / segments)) * r for j in range(segments)]
    m.fan(a, ring, mat, col, tip_col=tint(col, 0.4))


def saint(m, seed=0):
    """A bridge saint with five golden stars around his head."""
    c = srgb(MARBLE)
    with m.label("statues"):
        robe(m, [(0.62, 0), (0.54, 0.7), (0.46, 1.5), (0.34, 2.6)], c, seed=seed)
        robe(m, [(0.44, 1.12), (0.68, 1.1), (0.6, 1.7), (0.6, 2.42), (0.3, 2.78), (0.14, 2.92)], tint(c, 0.88), seed=seed + 1)
        m.ball((0, -0.06, 3.16), 0.28, "plaster", tint(c, 1.08), 6, 5, (0.9, 1, 1.15))
        m.lathe([(0.27, 3.3), (0.3, 3.42), (0.12, 3.6)], 5, "plaster", tint(c, 0.8), y=-0.03, cap1=True)
        for s, hand in ((-1, (-0.1, -0.64, 1.95)), (1, (0.2, -0.62, 2.2))):
            m.tube([(s * 0.5, -0.05, 2.45), (s * 0.57, -0.38, 1.98), hand], [0.17, 0.16, 0.1], 4, "plaster", tint(c, 0.95))
        m.lathe_between((-0.25, -0.7, 1.5), (0.3, -0.64, 3.0), 0.055, 0.055, 3, "gold", GOLD)
        m.lathe_between((-0.05, -0.66, 2.75), (0.45, -0.66, 2.55), 0.055, 0.055, 3, "gold", GOLD)
        for i in range(5):
            a = PI * (0.08 + 0.21 * i)
            star(m, math.cos(a) * 0.74, 0.0, 3.2 + math.sin(a) * 0.68, 0.22, 0.06, GOLD, 4)
        halo = [PI * (0.08 + 0.168 * i) for i in range(6)]
        m.tube([(math.cos(a) * 0.74, 0.02, 3.2 + math.sin(a) * 0.68) for a in halo], 0.025, 3, "gold", GOLD)


def angel(m, seed=0):
    """An angel blowing a golden horn."""
    c = srgb("#dcd3c4")
    with m.label("statues"):
        robe(m, [(0.7, 0), (0.55, 0.6), (0.42, 1.4), (0.36, 1.8), (0.46, 2.35), (0.26, 2.62), (0.13, 2.78)], c, seed=seed)
        m.ball((0, -0.05, 3.02), 0.26, "plaster", tint(c, 1.06), 6, 5, (0.92, 1, 1.12))
        m.ball((0, 0.05, 3.09), 0.29, "plaster", tint(c, 0.8), 6, 4)
        m.tube([(0.42, -0.05, 2.35), (0.62, -0.45, 2.45), (0.2, -0.85, 2.9)], [0.14, 0.12, 0.08], 4, "plaster", c)
        m.tube([(-0.42, -0.05, 2.35), (-0.6, -0.2, 1.8), (-0.35, -0.5, 1.5)], [0.14, 0.12, 0.08], 4, "plaster", c, caps=True)
        m.tube([(0.0, -0.3, 2.95), (0.12, -1.25, 3.2), (0.16, -1.6, 3.32)], [0.04, 0.07, 0.25], 6, "gold", GOLD)
        cup(m, (0.12, -1.25, 3.2), (0.16, -1.6, 3.32), 0.25, 6, "gold", GOLD)
        for s in (-1, 1):
            tips = [(0.12, 2.5), (0.75, 3.35), (1.25, 3.75), (1.42, 3.3), (1.3, 2.7), (1.05, 2.1), (0.78, 1.55), (0.45, 1.2), (0.16, 1.5)]
            front = [(s * x, 0.24 + 0.3 * x, z) for x, z in tips]
            back = [(x * 0.97, y + 0.12, z) for x, y, z in front]
            cols = [tint(c, 0.8 + 0.3 * (i % 2)) for i in range(len(front))]
            if s > 0:
                front, cols = front[::-1], cols[::-1]
            else:
                back = back[::-1]
            m.fan((s * 0.7, 0.36, 2.5), front, "plaster", cols, tip_col=c)
            m.fan((s * 0.7, 0.62, 2.5), back, "plaster", cols[::-1], tip_col=tint(c, 0.8))


def lion(m, seed=0):
    """The Bohemian lion, sitting, with a crown and a shield."""
    c, mane = srgb("#d3c5ac"), srgb("#b09a7c")
    with m.label("statues"):
        with m.at(0, 0.25, 0.75, rx=-0.5):
            m.ball((0, 0, 0), 0.72, "plaster", c, 7, 5, (0.78, 0.95, 1.25))
        for s in (-1, 1):
            m.ball((s * 0.5, 0.35, 0.42), 0.46, "plaster", tint(c, 0.95), 6, 4, (0.62, 1.1, 0.92))
            m.tube([(s * 0.36, -0.3, 1.45), (s * 0.4, -0.52, 0.8), (s * 0.38, -0.6, 0.1)], [0.25, 0.19, 0.17], 5, "plaster", c)
            m.ball((s * 0.38, -0.72, 0.13), 0.22, "plaster", c, 5, 3, (1, 1.25, 0.7))
            m.ball((s * 0.42, -0.34, 2.52), 0.15, "plaster", tint(c, 0.95), 5, 3)
        # Mane: a ruff of locks around the face, thick in front, falling onto the chest.
        zig = [1.1 if j % 2 else 0.92 for j in range(14)]
        rings = [[(math.cos(2 * PI * j / 14) * r * zig[j], y, 2.0 + dz + math.sin(2 * PI * j / 14) * r * zig[j] * 1.12) for j in range(14)] for r, y, dz in ((0.3, 0.5, 0.0), (0.7, 0.24, -0.08), (0.76, -0.12, -0.08), (0.46, -0.42, 0.0))]
        m.loops(rings, "plaster", [tint(mane, 1.2 if j % 2 else 0.72) for _ in rings for j in range(14)], cap0=True, cap1=True)
        m.ball((0, -0.4, 2.1), 0.4, "plaster", tint(c, 1.05), 8, 5, (0.98, 0.8, 0.95))
        m.ball((0, -0.74, 1.93), 0.23, "plaster", tint(c, 1.16), 7, 4, (1.15, 0.85, 0.72))
        dark = srgb("#4a3c40")
        m.fan((0, -1.0, 1.99), [(-0.11, -0.9, 2.05), (0.0, -0.94, 1.92), (0.11, -0.9, 2.05)], "plaster", dark)
        for s in (-1, 1):
            m.ball((s * 0.17, -0.7, 2.19), 0.055, "plaster", dark, 5, 3)
            m.lathe_between((s * 0.29, -0.66, 2.25), (s * 0.08, -0.76, 2.29), 0.05, 0.04, 4, "plaster", tint(c, 1.1))
        ring = [2 * PI * j / 10 for j in range(10)]
        crown = [(math.cos(a) * (0.34 if j % 2 else 0.4), -0.15 + math.sin(a) * (0.34 if j % 2 else 0.4), 2.62 + (0.0 if j % 2 else 0.36)) for j, a in enumerate(ring)]
        low = [(math.cos(a) * 0.32, -0.15 + math.sin(a) * 0.32, 2.36) for a in ring]
        m.loops([low, crown], "gold", GOLD)
        m.fan((0, -0.15, 2.5), crown, "gold", tint(GOLD, 0.6))
        m.tube([(0.2, 0.95, 0.3), (0.8, 1.05, 0.55), (0.75, 0.8, 1.5), (0.95, 0.75, 2.1)], [0.1, 0.1, 0.08, 0.05], 4, "plaster", c)
        m.ball((1.0, 0.75, 2.25), 0.2, "plaster", mane, 5, 3, (0.9, 0.9, 1.3))
        with m.at(0.3, -0.98, 0.78, rx=0.2, rz=0.2):
            shape = [(-0.46, 0.52), (-0.46, 0.0), (-0.3, -0.38), (0, -0.66), (0.3, -0.38), (0.46, 0.0), (0.46, 0.52)]
            red = srgb("#b03a44")
            wall(m, shape, (), "plaster", red, grid=0, y=-0.08)
            wall(m, shape, (), "plaster", red, grid=0, y=0.05, back=True)
            m.loops([[(p, 0.05, q) for p, q in shape], [(p, -0.08, q) for p, q in shape]], "gold", GOLD)
            star(m, 0, -0.08, 0.02, 0.26, 0.06, GOLD, 5, back=False)


def star_column(m, seed=0):
    """A column with a golden star."""
    with m.label("statues"):
        m.lathe([(0.42, 0), (0.42, 0.25), (0.26, 0.4), (0.22, 2.4), (0.4, 2.65), (0.4, 2.8)], 8, "plaster", srgb(MARBLE), cap1=True)
        star(m, 0, 0, 3.4, 0.62, 0.16, GOLD, 8, inner=0.45)

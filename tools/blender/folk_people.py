"""People for World 2: heads with ears, noses and hair, hands, sleeves, trousers and shoes.

Used by folk_town.py and folk_peaks.py; everything else is in folk_kit.py.
"""

from folk_kit import *  # noqa: F403
from folk_kit import Part, _sided, math, np

# In the shade, in the light, and where the blood is: cheeks, nose, ears.
SKIN = ("#c48a72", "#ebc2aa", "#d4604e")


# ------------------------------------------------------------------------------------- bodies


def ovals(rows):
    """A body of ovals as a shape: (height, half width, half depth, y), ... from below. Clothes lie on it."""
    z, rx, ry, cy = (np.array([r[k] for r in rows], float) for k in range(4))

    def fn(p):
        x, y, h = p
        a, b, c = np.interp(h, z, rx), np.interp(h, z, ry), np.interp(h, z, cy)
        flat = (np.sqrt((x / a) ** 2 + ((y - c) / b) ** 2 + 1e-9) - 1) * np.minimum(a, b)
        return np.maximum(flat, np.maximum(z[0] - h, h - z[-1]))

    wide = max(rx.max(), ry.max() + np.abs(cy).max())
    return Shape(np.array((-wide, -wide, z[0])), np.array((wide, wide, z[-1])), fn)


def gown(rows, tone, *, count=32, folds=0, mat="cloth", start=0.0, turn=TAU, grow=0.0, shade=None):
    """The same ovals as cloth: rows as in `ovals`, a fifth number is the depth of the folds."""
    dark = shade or tone
    deep = np.array([r[4] if len(r) > 4 else 0.0 for r in rows])
    part = bell([(r[0], r[1] + grow, r[2] + grow, r[3], d, dark if i == 0 else tone) for i, (r, d) in enumerate(zip(rows, deep))], count, mat, folds=folds, start=start, turn=turn)
    # The folds are flat, so their shade is painted.
    z, middle = np.array([r[0] for r in rows]), np.array([r[3] for r in rows])
    a = np.arctan2(part.p[..., 0], np.interp(part.p[..., 2], z, middle) - part.p[..., 1])
    valley = 0.5 - 0.5 * np.cos(folds * a)
    part.c = part.c * (1 - np.clip(9 * np.interp(part.p[..., 2], z, deep), 0, 0.5) * valley)[..., None]
    return part


def on(shape, angle, z, lift=0.0):
    """A place on a body, seen from its middle: the angle 0 is in front, 90 on his left. Returns the matrix of something that
    looks along +Z."""
    a = math.radians(angle)
    spot = onto(shape, [(math.sin(a) * 1.3, -math.cos(a) * 1.3, z)], lift)[0]
    # The body may lean back there; the height has to stay.
    spot[2] = z
    spot = onto(shape, [spot], lift)[0]
    return facing(slope(shape, [spot], 0.02)[0], spot)


def star(size, tone, mat="gold", points=5, inner=0.42):
    """A flat star that looks along +Z."""
    a = np.arange(points * 2) / (points * 2) * TAU
    r = np.where(np.arange(points * 2) % 2 == 0, 1.0, inner) * size
    return fan(np.stack([np.sin(a) * r, np.cos(a) * r, np.zeros(points * 2)], -1), mat, (0, 0, 0.16 * size)).facing((0, 0, 1)).paint(tone)


def quilt(grid, tones, mat="cloth"):
    """Cloth with sharp squares: `grid` of points, `tones(i, j)` the colour of every square."""
    g = np.asarray(grid, float)
    v, f, c = [], [], []
    for i in range(g.shape[0] - 1):
        for j in range(g.shape[1] - 1):
            k = len(v)
            v += [g[i, j], g[i, j + 1], g[i + 1, j + 1], g[i + 1, j]]
            f += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
            c += [[lin(tones(i, j))] * 3] * 2
    return Part(np.array(v), np.array(f), mat, None, np.array(c), None).smooth(180)


# -------------------------------------------------------------------------------------- heads


def human(f, H, s, neck, *, wide=1.0, cheek=0.12, chin=1.0, drop=0.0, double=0.0, nose=(0.066, 0.075, 0.06), out=0.0, thin=0.115, eye=(0.112, -0.25, 0.055), ball_=(0.086, 0.076, 0.1), smile=(0.125, 0.05), lashes=0,
          skin=SKIN, blush=1.0, paint=None, rim="#6a3426", ear=0.105, tris=1320, look=0.0):  # fmt: skip
    """The head of a person, about 0.8 * s high. `H`: the middle of the skull, `neck`: where the neck stands on the chest. `nose`:
    half width, half length, half height of its tip, `out`: how far it stands out; `smile`: half width of the mouth and how high
    its corners are; `paint(q, c)`: more colour, q counts from H in heads. Returns the head as a shape."""
    H = np.asarray(H, float)
    at = lambda x, y, z: H + np.array((x, y, z), float) * s  # noqa: E731
    oval = lambda place, radii: ball(at(*place), np.asarray(radii, float) * s)  # noqa: E731
    f.bone("head", at(0, 0.04, -0.36), "chest")
    hinge = f.bone("jaw", at(0, 0.0, -0.1), "head")
    tip = (0, -0.335 - out, -0.065 - 0.25 * out)
    shapes = [
        (oval((0, 0.03, 0.08), (0.32 * wide, 0.33, 0.34)), 0.04 * s), (oval((0, -0.05, -0.1), (0.265 * wide, 0.27, 0.28)), 0.12 * s), (pair(oval((0.15 * wide, -0.15, -0.12), (cheek, cheek, cheek))), 0.13 * s),
        (oval((0, -0.165, -0.262 - drop), (0.12 * chin, 0.115 * chin, 0.095)), 0.12 * s), (cone(neck, at(0, 0.03, -0.12), thin * 1.1 * s, thin * s), 0.09 * s),
        (cone(at(0, -0.27, 0.07), at(*tip), 0.03 * s, 0.8 * min(nose[0], nose[2]) * s), 0.05 * s), (oval(tip, nose), 0.045 * s), (pair(oval((0.78 * nose[0], tip[1] + 0.03, tip[2] - 0.02), (0.55 * nose[0],) * 3)), 0.03 * s),
    ]  # fmt: skip
    if double:
        shapes.append((oval((0, -0.09, -0.33), (0.23 * double * wide, 0.2 * double, 0.14)), 0.14 * s))
    shade, light, red = (lin(c) for c in skin)

    def tone(p, n, _see=None):
        q = (p - H) / s
        side = np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], -1)
        c = blend(shade, light, 0.62 + 0.3 * n[:, 2] - 0.18 * n[:, 1])
        warm = np.maximum(0.6 * near(side, (0.17 * wide, -0.26, -0.11), 0.02, 0.14), 0.62 * near(q, tip, 0.35 * nose[0], 0.12))
        c = blend(c, red, blush * warm)
        return c if paint is None else paint(q, c)

    lips = Mouth(at(0, -0.3, -0.19), smile[0] * s, smile[1] * s, 0.0, 0.2 * s, 0.058 * s, gap=0.006)
    mouth_tone = "#8c2233"
    solid = head(f, shapes, at(*eye), np.asarray(ball_, float) * s, lips, hinge, tone, None, None, turn=(0, 0, look), lid=skin[0], rim=rim, lashes=lashes, brim=0.12, tris=tris, cell=0.0125 * s, reach=0.4 * s, lips=0.007 * s, mat="skin", inside=mouth_tone, lip="#7a3a30")  # fmt: skip
    if ear:
        f.both(human_ear(ear * s, skin).moved(at(0.305 * wide, 0.03, -0.035), (0, 0.12, -0.55)), "head")
    return solid


def human_ear(size, skin=SKIN):
    """A left ear; it looks to +X."""
    s = size
    shade, light, red = (lin(c) for c in skin)
    clay = clay_of([(ball((0.05 * s, 0, 0.1 * s), (0.34 * s, 0.72 * s, 0.95 * s)), 0.1 * s), (ball((0.02 * s, -0.12 * s, -0.75 * s), (0.28 * s, 0.4 * s, 0.38 * s)), 0.25 * s)], s * 0.1)
    hollow = ball((0.42 * s, -0.12 * s, 0.14 * s), (0.34 * s, 0.46 * s, 0.62 * s))
    clay.cut(hollow, 0.14 * s)
    return clay.body(1).paint(lambda p, n: blend(blend(shade, light, 0.6 + 0.3 * n[:, 2]), red, 0.35 + 0.35 * step(0.12 * s, -0.02 * s, hollow.at(p)))).reduce(84, "skin")


def brows(f, solid, H, s, tone, thick=0.02, *, long=1.0, lift=0.0, mat="hair", hair=0.0):
    """Eyebrows; the game lifts them."""
    at = lambda x, y, z: np.asarray(H, float) + np.array((x, y, z), float) * s  # noqa: E731
    f.pairs("brow", at(0.12, -0.29, 0.2 + lift), "head")
    line = curve([at(0.045, -0.36, 0.185 + lift), at(0.045 + 0.07 * long, -0.36, 0.222 + lift), at(0.045 + 0.16 * long, -0.3, 0.175 + lift)], 7)
    line = onto(solid, line, 0.35 * thick * s)
    f.both(sweep(line, np.array((0.62, 0.9, 1.0, 1.0, 0.9, 0.65, 0.2)) * thick * s, 5, mat, caps=(True, False)).paint(tone), "brow_{}", hair, (0.6, -0.3, 0.3))


def hairdo(f, solid, inside, tones, *, lift=0.03, hair=0.5, comb=(0, 0.5, -0.8), tris=420, cell=0.018, bone="head", mat="fur"):
    """Hair that lies on the head, wherever `inside(p)` is below 0."""
    dark, light = lin(tones[0]), lin(tones[1])
    clay = clay_of([(within(grown(solid, lift), inside, k=0.025), 0.01)], cell)
    part = clay.body(1).paint(lambda p, n: blend(dark, light, 0.45 + 0.35 * n[:, 2] + 0.45 * fnoise(p * (1, 1, 0.4), 11, 2, 5))).reduce(tris, mat)
    f.add(cull(part, solid, deep=0.004), bone, hair, comb)


def locks(lines, thick, tones, *, rows=8, sides=5, mat="hair", root=0.5, squash=0.62):
    """Strands of hair that end in a point: every line is a list of places, `thick` one number or one for each."""
    dark, light = lin(tones[0]), lin(tones[1])
    t = np.linspace(0, 1, rows)
    parts = []
    for k, line in enumerate(lines):
        r = (thick[k] if hasattr(thick, "__len__") else thick) * np.interp(t, (0, 0.35, 0.75, 1.0), (root, 1.0, 0.75, 0.04))
        c = blend(dark, light, 0.35 + 0.5 * t + 0.2 * math.sin(k * 2.7))
        parts.append(sweep(curve(line, rows), r, sides, mat, color=c[:, None], caps=(False, False), squash=squash))
    return merge(parts)


# -------------------------------------------------------------------------------- arms and legs


def human_arms(f, shoulder, elbow, wrist, radii, tone, *, mat="cloth", size=0.13, grips=(False, False), skin=SKIN, gloves=None, cuff=None, bare=None, folds=0.03, sides=11, count=8, tris=250, palm=(-1, 0.1, 0.1), parent="chest", seed=3, hem=None):  # fmt: skip
    """Arms in sleeves with hands. `cuff`: colour of the shirt that looks out, `bare`: how far down the forearm the sleeve goes (0 to
    1), the rest is skin. Returns where a stick lies in each hand."""
    s, e, w = f.pairs("arm", shoulder, parent), f.pairs("fore", elbow, "arm_{}"), f.pairs("hand", wrist, "fore_{}")
    share = chain(("arm_{}", s), ("fore_{}", e), ("hand_{}", w), soft=0.7 * radii[1])
    way = w - e
    root = s - (0.75 * radii[0], 0, -0.25 * radii[0])
    if bare is None:
        line, r = [root, s, (s + e) / 2, e, (e + w) / 2, w - unit(way) * 0.12 * size], [radii[0] * 0.9, radii[0], (radii[0] + radii[1]) / 2, radii[1], (radii[1] + radii[2]) / 2, radii[2]]
    else:
        line, r = [root, s, (s + e) / 2, e, e + way * bare], [radii[0] * 0.9, radii[0], (radii[0] + radii[1]) / 2, radii[1], radii[1] * 0.98]
    f.both(sleeve(line, r, tone, mat, sides, count, folds, seed, hem or tone), share)
    shade, light, red = (lin(c) for c in (gloves or skin))
    wrist_r = 0.55 * size
    if cuff:
        d = unit(way)
        f.both(sweep([w - d * 0.3 * size, w - d * 0.05 * size, w + d * 0.12 * size, w + d * 0.12 * size], np.array((0.9, 1.0, 1.0, 0.7)) * radii[2] * 0.92, 11, "cloth", caps=(False, False)).paint(cuff), share)
    out, made = {}, {}
    for side, sign, grip in (("l", 1, grips[0]), ("r", -1, grips[1])):
        if grip not in made:
            shapes, _ = paw(w, way, palm, size, 4, 1.0, 0.45, 0.42, 0.235, True, grip)
            start = w - unit(way) * 0.6 * size if bare is None else e + way * max(bare - 0.12, 0)
            clay = clay_of([(cone(start, w + unit(way) * 0.25 * size, wrist_r if bare is None else radii[1] * 0.86, wrist_r), 0.06), *shapes], size * 0.095)
            body = clay.body()
            fold = 1 + 0.45 * np.minimum(body.ridges(10), 0)
            knuckle = step(0.7 * size, 1.5 * size, (body.v - w) @ unit(way))
            made[grip] = body.paint(lambda p, n, fold=fold, knuckle=knuckle: blend(blend(shade, light, 0.6 + 0.35 * n[:, 2]), red, 0.22 * knuckle) * fold[:, None]).reduce(tris + (90 if bare is not None else 0), "skin" if not gloves else "leather")
        hand = made[grip]
        f.add(hand if sign > 0 else hand.moved(scale=(-1, 1, 1)), _sided(share, side) if bare is not None else f"hand_{side}")
        out[side] = held(w * (sign, 1, 1), way * (sign, 1, 1), np.asarray(palm, float) * (sign, 1, 1), size, side=sign)
    return out


def trousers(f, hip, knee, ankle, radii, tone, *, mat="cloth", folds=0.03, sides=11, count=8, seed=7, hem=None, stripe=None):
    """Both legs. The feet stand still, the upper end goes with the hips. `stripe`: a coloured band down the outside."""
    hip, knee, ankle = (np.asarray(a, float) for a in (hip, knee, ankle))
    f.pairs("foot", (ankle[0], ankle[1], 0.1))
    share = chain(("foot_{}", ankle), ("hips", (hip + ankle) / 2), soft=0.3 * float(hip[2] - ankle[2]))
    line = [hip, (hip + knee) / 2, knee, (knee + ankle) / 2, ankle]
    f.both(sleeve(line, radii, tone, mat, sides, count, folds, seed, hem), share)
    if stripe:
        c = curve(line, 7)
        r = curve(np.array(radii, float), 7)
        f.both(sweep(c + np.stack([r * 0.97, 0 * r, 0 * r], -1), 0.03, 4, "cloth", caps=(False, False), squash=0.5).paint(stripe), share)
    return share


def shoe(s, tone, *, sole="#1d1410", high=0.0, wide=1.0, laces=None, mat="leather", tris=190, toe=1.0):
    """A shoe that stands on the origin and looks to -Y; `high`: how much of the leg it covers. `s` is half its length."""
    dark, light = lin(tone[0]), lin(tone[1])
    k = 0.9
    shapes = [
        (ball((0, -0.52 * s, 0.33 * s), (0.44 * s * wide, 0.5 * s * toe, 0.33 * s)), 0.02), (ball((0, 0.2 * s, 0.34 * s), (0.35 * s * wide, 0.55 * s, 0.33 * s)), 0.15 * s),
        (cone((0, 0.3 * s, 0.4 * s), (0, 0.3 * s, (0.95 + high) * s), 0.33 * s, 0.35 * s), 0.16 * s),
    ]  # fmt: skip
    clay = clay_of(shapes, s * 0.075).keep(low=0.03 * s, k=0.01)
    edge = clay.body(1)
    crease = edge.ridges(12)
    parts = [edge.paint(lambda p, n: blend(dark, light, 0.4 + 0.45 * n[:, 2] + 0.5 * np.maximum(crease, 0) + 0.25 * fnoise(p, 6, 2, 1))).reduce(tris, mat)]
    parts.append(bell([(0.0, 0.37 * s * wide, 0.88 * s, -0.16 * s, 0, sole), (0.02 * s, 0.4 * s * wide, 0.91 * s, -0.16 * s, 0, sole), (0.15 * s, 0.41 * s * wide, 0.92 * s, -0.16 * s, 0, sole), (0.17 * s, 0.36 * s * wide, 0.86 * s, -0.16 * s, 0, sole)], 12, mat))
    if laces:
        for i in range(3):
            z, y = (0.62 + 0.17 * i) * s * k, (-0.2 + 0.09 * i) * s
            for x in (1, -1):
                parts.append(sweep([(x * 0.17 * s, y + 0.02 * s, z), (0, y - 0.07 * s, z + 0.05 * s), (-x * 0.17 * s, y + 0.04 * s, z + 0.12 * s)], 0.022 * s, 3, "cloth", caps=(False, False)).paint(laces))
    return merge(parts)


def shoes(f, at, *args, turn=14, **settings):
    """Both shoes under the bones `foot_l` and `foot_r`; the toes look a little outwards."""
    x, y = at
    f.pairs("foot", (x, y, 0.1))
    f.both(shoe(*args, **settings).moved((x, y, 0), (0, 0, math.radians(turn))), "foot_{}")


def patch(shape, at, side, up, w, h, tone, *, mat="tweed", lift=0.012, seam_tone="#c9a878"):
    """A patch of cloth sewn on a shape, with a few long stitches."""
    side, up = unit(side), unit(up)
    u, v = np.meshgrid(np.linspace(-0.5, 0.5, 4), np.linspace(-0.5, 0.5, 4))
    grid = onto(shape, (np.asarray(at, float) + side * (u * w)[..., None] + up * (v * h)[..., None]).reshape(-1, 3), lift).reshape(4, 4, 3)
    out = slope(shape, grid.mean((0, 1))[None], 0.02)[0]
    parts = [lattice(grid, mat, False, 60).facing(out).paint(tone)]
    for k in range(8):
        a = (k + 0.5) / 8 * 4
        i, t = int(a), a % 1 - 0.5
        spot = np.asarray(at, float) + [side * t * w + up * h / 2, side * w / 2 - up * t * h, -side * t * w - up * h / 2, -side * w / 2 + up * t * h][i]
        way = (up if i % 2 == 0 else side) * 0.028
        parts.append(sweep(onto(shape, [spot - way, spot + way], lift + 0.006), 0.007, 3, "cloth", caps=(False, False)).paint(seam_tone))
    return merge(parts)


# -------------------------------------------------------------------------------------- flowers


def aster(size, petals="#8a5ac8", middle="#f0b020", count=11):
    """A flower that looks along +Z."""
    a = np.arange(count * 2) / (count * 2) * TAU
    r = np.where(np.arange(count * 2) % 2 == 0, 1.0, 0.46) * size
    ring = np.stack([np.cos(a) * r, np.sin(a) * r, np.where(np.arange(count * 2) % 2 == 0, 0.12, 0.03) * size], -1)
    c = np.array([lin(petals) if i % 2 == 0 else lin(petals) * 0.55 for i in range(count * 2)])
    disc = np.stack([np.cos(a[::3]) * 0.3 * size, np.sin(a[::3]) * 0.3 * size, np.full(len(a[::3]), 0.1 * size)], -1)
    return merge(fan(ring, "cloth", (0, 0, 0), color=c).facing((0, 0, 1)), fan(disc, "cloth", (0, 0, 0.22 * size)).facing((0, 0, 1)).paint(middle))


def edelweiss(size):
    """White felt petals of two lengths, a yellow middle."""
    parts = []
    for count, long, z, turn in ((7, 1.0, 0.0, 0.0), (6, 0.66, 0.1, 0.4)):
        for i in range(count):
            a = i / count * TAU + turn
            d, side = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
            tip = d * size * long
            v = np.array([(0, 0, z * size), tip * 0.55 + side * 0.15 * size + (0, 0, (z + 0.12) * size), tip + (0, 0, z * size), tip * 0.55 - side * 0.15 * size + (0, 0, (z + 0.12) * size)])
            parts.append(Part(v, np.array([(0, 1, 2), (0, 2, 3)]), "felt").facing((0, 0, 1)).paint("#efe9da"))
    a = np.arange(6) / 6 * TAU
    parts.append(fan(np.stack([np.cos(a) * 0.2 * size, np.sin(a) * 0.2 * size, np.full(6, 0.12 * size)], -1), "cloth", (0, 0, 0.24 * size)).facing((0, 0, 1)).paint("#d8a02c"))
    return merge(parts)


def sprig(at, way, long, leaves=5):
    """A small twig with leaves."""
    at, d = np.asarray(at, float), unit(way)
    side = unit(np.cross(d, (0.1, 0.2, 1.0)))
    parts = [sweep([at, at + d * long], (0.008, 0.004), 3, "cloth", caps=(False, False)).paint("#4a6a34")]
    for k in range(leaves):
        t = 0.3 + 0.7 * k / (leaves - 1)
        parts.append(feather(at + d * long * t, d + side * (0.8 if k % 2 else -0.8) * (1.2 - t), np.cross(side, d), 0.36 * long, 0.15 * long, tint((0, "#4e7434"), (1, "#8ab45c")), rows=3, point=0.8).mat("cloth"))
    return merge(parts)

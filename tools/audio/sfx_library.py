"""Effects of the Night Library: pages, torn paper, scissors, stamps, ink, bookcases that fall.

Paper has no tone of its own. What makes it paper are hundreds of tiny cracks, close together while it
bends, and the soft flap of air when it lands.
"""

from __future__ import annotations

import numpy as np

from parts import creak, effect, shimmer, sparkle, splash
from sfx_air import breath, crumbs, gravel, torn
from synth import (
    METAL, WOOD, band, boom, bubble, celesta, count, curve, decay, fit, high, low, mix, modal, noise,
    note, reverb, spring, tick, unit,
)

# --- ingredients -------------------------------------------------------------------------------


def rustle(rng, seconds: float, grains: int, freqs=(1700, 9000), when=(1.7, 1.7)) -> np.ndarray:
    """Paper that bends. `when` says how the cracks are spread: the two numbers of a beta distribution."""
    times = [(seconds * rng.beta(*when), rng.uniform(0.05, 1) ** 2.2) for _ in range(grains)]
    return gravel(rng, times, freqs, (0.0004, 0.003), 1.1)


def flap(rng, weight: float) -> np.ndarray:
    """A sheet comes to rest on others: air is pressed out below it. `weight` 1 is a page, 3 a whole book."""
    tau = 0.022 * weight**0.6
    air = unit(low(noise(rng, 9 * tau, -3), 520 / weight**0.55) * decay(9 * tau, tau, 0.003))
    edge = unit(band(noise(rng, 0.08), 2700 / weight**0.3, 0.7) * decay(0.08, 0.011, 0.0008))
    return mix((0, air, 1.0), (0.002, edge, 0.34))


def leaf(rng, seconds: float, grains: int, weight: float, bright: float = 1.0) -> np.ndarray:
    """One page is turned: it is lifted, sails over, and lies down."""
    path = curve(seconds, (0, 800 * bright), (0.55 * seconds, 3100 * bright), (seconds, 1000 * bright), shape="exp")
    sail = band(noise(rng, seconds, -1), path, 0.55) * torn(rng, seconds, 30, 0.6)
    sail *= curve(seconds, (0, 0), (0.45 * seconds, 1), (0.86 * seconds, 0.35), (seconds, 0))
    return mix((0, rustle(rng, seconds, grains, (1500 * bright, 6500)), 0.3), (0, unit(sail), 0.95), (0.84 * seconds, flap(rng, weight), 0.7))


def book(rng, size: float) -> np.ndarray:
    """A closed book lands on its side or on others."""
    body = unit(modal(150 / size, WOOD, 0.018 * size, 0.16 * size, rng, attack=0.002))
    return mix((0, flap(rng, 2.6 * size), 1.0), (0, body, 0.45), (0.012, rustle(rng, 0.07, 26, (1500, 6000)), 0.16))


# --- the Book of Nights ------------------------------------------------------------------------


@effect(-24, vary=0.06)
def leaf_a(rng):
    return leaf(rng, 0.42, 230, 1.0)


@effect(-24, vary=0.06)
def leaf_b(rng):
    return leaf(rng, 0.5, 260, 1.3, 0.86)


@effect(-24, vary=0.06)
def leaf_c(rng):
    # Two fingers at the corner first, and then quickly.
    return mix((0, rustle(rng, 0.09, 40, (2400, 9000)), 0.35), (0.12, leaf(rng, 0.36, 210, 0.9, 1.12), 1.0))


@effect(-21)
def book_open(rng):
    """The cover, then a bundle of pages, and light falls out."""
    cover = unit(low(creak(rng, 0.42, 26, 60, 0.8), 2600))
    glow = shimmer(rng, 1.5, (note("C6"), note("G6"), note("E7")), 0.35, 0.4)
    layers = [(0, cover, 0.32), (0.3, book(rng, 1.25), 0.95), (0.4, leaf(rng, 0.34, 220, 1.1), 0.5), (0.56, leaf(rng, 0.3, 170, 0.9, 1.1), 0.36), (0.34, glow, 0.2)]
    layers += [(0.42 + 0.11 * k, celesta(note(name), 1.0, rng, 0.4), 0.26) for k, name in enumerate(("G4", "C5", "E5", "G5"))]
    return fit(reverb(mix(*layers), 0.9, 0.2, damping=0.4, seed=121), 1.7)


# --- things that break, burst and fall ---------------------------------------------------------


@effect(-19, vary=0.05)
def smash_paper(rng):
    """Somebody flies through a map: it tears from one end to the other, and shreds sail down."""
    seconds = 0.3
    tear = band(noise(rng, seconds), curve(seconds, (0, 1500), (0.1, 3600), (seconds, 5600), shape="exp"), 0.8) * torn(rng, seconds, 210, 2.2)
    tear *= curve(seconds, (0, 0), (0.008, 1), (0.16, 0.75), (seconds, 0))
    layers = [(0, flap(rng, 2.2), 0.8), (0, unit(tear), 1.0), (0, rustle(rng, 0.34, 330, (1900, 9500), (1.1, 2.6)), 0.8)]
    layers += [(at, rustle(rng, 0.16, 60, (2200, 9000)), gain) for at, gain in ((0.36, 0.3), (0.47, 0.2), (0.62, 0.13))]
    return fit(reverb(mix(*layers), 0.4, 0.1, damping=0.5, seed=122), 0.95)


@effect(-19)
def jet_ink(rng):
    """Like the geyser, but thick: it gulps and slaps, and nothing about it is misty."""
    seconds = 0.9
    column = band(noise(rng, seconds, -2.5), curve(seconds, (0, 240), (0.12, 760), (seconds, 330), shape="exp"), 0.7) * torn(rng, seconds, 26, 1.5)
    column *= curve(seconds, (0, 0), (0.07, 1), (0.5, 0.7), (seconds, 0))
    gulps = [(rng.uniform(0, 0.7), bubble(np.exp(rng.uniform(*np.log((150, 620)))), rng.uniform(0.018, 0.05), rng.uniform(0.5, 1.5)), rng.uniform(0.2, 0.75)) for _ in range(26)]
    return fit(reverb(mix((0, boom(130, 52, 0.4, 0.1), 0.7), (0, unit(column), 0.95), (0.5, low(splash(rng, 0.5, 1.3, 9, 0.12, 0.6), 2400), 0.4), *gulps), 0.5, 0.12, damping=0.7, seed=123), 1.15)


@effect(-17)
def topple(rng):
    """A bookcase leans, groans and goes over with everything that stood on it."""
    groan = unit(low(creak(rng, 0.8, 9, 34, 0.42), 1900))
    fall = breath(rng, 0.5, curve(0.5, (0, 260), (0.5, 900), shape="exp"), 0.42, 0.05)
    layers = [(0, groan, 0.6), (0.42, fall, 0.45), (0.88, boom(96, 38, 0.8, 0.2), 1.0), (0.88, crumbs(rng, 26, 0.13, 0.8, WOOD, (110, 620), (0.012, 0.04)), 0.9)]
    layers += [(0.92 + rng.exponential(0.22), book(rng, rng.uniform(0.8, 1.5)), rng.uniform(0.25, 0.7)) for _ in range(15)]
    layers += [(1.0 + 0.13 * k, leaf(rng, rng.uniform(0.25, 0.4), 120, 0.8), 0.22) for k in range(6)]
    return fit(reverb(mix(*layers), 1.2, 0.2, damping=0.6, seed=124), 2.6)


# --- things of paper, steel and rubber ---------------------------------------------------------


@effect(-19)
def page_big(rng):
    """A page as large as a house is turned."""
    seconds = 1.05
    sail = band(noise(rng, seconds, -2.5), curve(seconds, (0, 170), (0.7, 620), (seconds, 240), shape="exp"), 0.7) * torn(rng, seconds, 17, 1.1)
    sail *= curve(seconds, (0, 0), (0.7, 1), (0.95, 0.5), (seconds, 0))
    layers = [(0, unit(sail), 0.9), (0, rustle(rng, 1.0, 420, (650, 5200)), 0.42), (0.94, flap(rng, 9), 1.0), (0.94, boom(82, 40, 0.5, 0.12), 0.55), (0.99, rustle(rng, 0.3, 110, (900, 5200), (1.1, 3)), 0.24)]
    return fit(reverb(mix(*layers), 0.9, 0.16, damping=0.6, seed=125), 1.75)


@effect(-20)
def unfold(rng):
    """A pop-up picture: fold after fold snaps into place, and at last the whole thing stands."""
    layers = []
    for k, at in enumerate((0, 0.09, 0.17, 0.24, 0.3, 0.35)):
        layers += [(at, rustle(rng, 0.1, 60, (1500, 7000)), 0.4), (at + 0.05, flap(rng, 1.5 - 0.12 * k), 0.36 + 0.07 * k), (at + 0.05, tick(rng, 0.005, 2600 + 420 * k), 0.24)]
    layers += [(0.41, flap(rng, 3.2), 0.95), (0.41, spring(196, 0.5, 0.11, 13, 0.2), 0.22), (0.44, sparkle(rng, 0.4, 12, 6, 13, 1.3, 0.07), 0.16)]
    return fit(reverb(mix(*layers), 0.5, 0.13, damping=0.45, seed=126), 1.15)


@effect(-22, vary=0.05)
def snip(rng):
    """Scissors: steel slides along steel, and the points meet."""
    seconds = 0.13
    slide = band(noise(rng, seconds), curve(seconds, (0, 3000), (seconds, 7200), shape="exp"), 1.6) * curve(seconds, (0, 0), (0.03, 0.5), (0.115, 1), (seconds, 0))
    ring = unit(modal(2150, METAL, 0.05, 0.4, rng, attack=0.002))
    bite = mix((0, unit(modal(1180, METAL[:5], 0.012, 0.1, rng)), 0.8), (0, tick(rng, 0.006, 4800), 0.7), (0, boom(210, 120, 0.09, 0.02), 0.4))
    return fit(reverb(mix((0, unit(slide), 0.55), (0.02, ring, 0.15), (seconds - 0.01, bite, 1.0), (seconds, ring, 0.3), (seconds, rustle(rng, 0.09, 45, (2200, 8000)), 0.25)), 0.35, 0.1, damping=0.4, seed=127), 0.55)


@effect(-18, vary=0.04)
def stamp(rng):
    """A rubber stamp as heavy as a piano: the blow, the table under it, and wet ink that lets go."""
    wood = unit(modal(118, WOOD, 0.035, 0.35, rng, attack=0.002))
    slap = unit(band(noise(rng, 0.12, -1), 620, 0.6) * decay(0.12, 0.018, 0.001))
    seconds = 0.12
    smack = band(noise(rng, seconds), curve(seconds, (0, 520), (seconds, 1900), shape="exp"), 2.0) * curve(seconds, (0, 0), (0.07, 0.6), (0.11, 1), (seconds, 0))
    layers = [(0, boom(115, 44, 0.45, 0.11), 1.0), (0, wood, 0.5), (0, slap, 0.55), (0.19, unit(smack), 0.24), (0.3, bubble(480, 0.02, 1.4), 0.2), (0.34, bubble(720, 0.014, 1.2), 0.13)]
    return fit(reverb(mix(*layers), 0.6, 0.14, damping=0.65, seed=128), 0.8)


@effect(-20)
def gush(rng):
    """An inkwell as large as a well falls over: first a gulp, then everything at once."""
    seconds = 1.5
    pour = band(noise(rng, seconds, -2), curve(seconds, (0, 320), (0.45, 760), (seconds, 420), shape="exp"), 0.7) * torn(rng, seconds, 14, 1.2)
    pour *= curve(seconds, (0, 0), (0.4, 1), (0.9, 0.7), (seconds, 0))
    # Glug, glug: air goes in where ink comes out, and every gulp is a little higher than the last one.
    gulps = [(0.05 + 0.135 * k + rng.uniform(0, 0.03), mix((0, bubble(215 * 1.07**k, 0.034, 1.7), 1.0), (0.012, bubble(410 * 1.07**k, 0.02, 1.5), 0.45)), 1.0 - 0.055 * k) for k in range(10)]
    foam = [(rng.uniform(0.2, 1.4), bubble(np.exp(rng.uniform(*np.log((320, 1500)))), rng.uniform(0.006, 0.022), rng.uniform(0.4, 1.4)), rng.uniform(0.08, 0.42)) for _ in range(55)]
    return fit(reverb(mix((0.05, unit(pour), 0.42), (0.05, boom(90, 45, 0.6, 0.14), 0.3), *gulps, *foam), 0.6, 0.12, damping=0.65, seed=129), 1.9)

"""Effects of the Night Library: pages, torn paper, scissors, stamps, ink, bookcases that fall.

Paper has no tone of its own. What makes it paper are hundreds of tiny cracks, close together while it
bends, and the soft flap of air when it lands.
"""

from __future__ import annotations

import numpy as np

from parts import creak, effect, hiccup, shimmer, sparkle, splash
from sfx_air import breath, crumbs, gravel, torn
from synth import (
    METAL, TAU, WOOD, band, boom, bubble, celesta, choir, count, curve, decay, fit, glass, harp, high, low, mix,
    modal, noise, note, penta, reverb, sine, spring, tick, ticks, unit, whoosh,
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


@effect(-19, vary=0.05, only="library")
def smash_paper(rng):
    """Somebody flies through a map: it tears from one end to the other, and shreds sail down."""
    seconds = 0.3
    tear = band(noise(rng, seconds), curve(seconds, (0, 1500), (0.1, 3600), (seconds, 5600), shape="exp"), 0.8) * torn(rng, seconds, 210, 2.2)
    tear *= curve(seconds, (0, 0), (0.008, 1), (0.16, 0.75), (seconds, 0))
    layers = [(0, flap(rng, 2.2), 0.8), (0, unit(tear), 1.0), (0, rustle(rng, 0.34, 330, (1900, 9500), (1.1, 2.6)), 0.8)]
    layers += [(at, rustle(rng, 0.16, 60, (2200, 9000)), gain) for at, gain in ((0.36, 0.3), (0.47, 0.2), (0.62, 0.13))]
    return fit(reverb(mix(*layers), 0.4, 0.1, damping=0.5, seed=122), 0.95)


@effect(-19, only="library")
def jet_ink(rng):
    """Like the geyser, but thick: it gulps and slaps, and nothing about it is misty."""
    seconds = 0.9
    column = band(noise(rng, seconds, -2.5), curve(seconds, (0, 240), (0.12, 760), (seconds, 330), shape="exp"), 0.7) * torn(rng, seconds, 26, 1.5)
    column *= curve(seconds, (0, 0), (0.07, 1), (0.5, 0.7), (seconds, 0))
    gulps = [(rng.uniform(0, 0.7), bubble(np.exp(rng.uniform(*np.log((150, 620)))), rng.uniform(0.018, 0.05), rng.uniform(0.5, 1.5)), rng.uniform(0.2, 0.75)) for _ in range(26)]
    return fit(reverb(mix((0, boom(130, 52, 0.4, 0.1), 0.7), (0, unit(column), 0.95), (0.5, low(splash(rng, 0.5, 1.3, 9, 0.12, 0.6), 2400), 0.4), *gulps), 0.5, 0.12, damping=0.7, seed=123), 1.15)


@effect(-17, only="library")
def topple(rng):
    """A bookcase leans, groans and goes over with everything that stood on it."""
    groan = unit(low(creak(rng, 0.8, 9, 34, 0.42), 1900))
    fall = breath(rng, 0.5, curve(0.5, (0, 260), (0.5, 900), shape="exp"), 0.42, 0.05)
    layers = [(0, groan, 0.6), (0.42, fall, 0.45), (0.88, boom(96, 38, 0.8, 0.2), 1.0), (0.88, crumbs(rng, 26, 0.13, 0.8, WOOD, (110, 620), (0.012, 0.04)), 0.9)]
    layers += [(0.92 + rng.exponential(0.22), book(rng, rng.uniform(0.8, 1.5)), rng.uniform(0.25, 0.7)) for _ in range(15)]
    layers += [(1.0 + 0.13 * k, leaf(rng, rng.uniform(0.25, 0.4), 120, 0.8), 0.22) for k in range(6)]
    return fit(reverb(mix(*layers), 1.2, 0.2, damping=0.6, seed=124), 2.6)


# --- things of paper, steel and rubber ---------------------------------------------------------


@effect(-19, only="library")
def page_big(rng):
    """A page as large as a house is turned."""
    seconds = 1.05
    sail = band(noise(rng, seconds, -2.5), curve(seconds, (0, 170), (0.7, 620), (seconds, 240), shape="exp"), 0.7) * torn(rng, seconds, 17, 1.1)
    sail *= curve(seconds, (0, 0), (0.7, 1), (0.95, 0.5), (seconds, 0))
    layers = [(0, unit(sail), 0.9), (0, rustle(rng, 1.0, 420, (650, 5200)), 0.42), (0.94, flap(rng, 9), 1.0), (0.94, boom(82, 40, 0.5, 0.12), 0.55), (0.99, rustle(rng, 0.3, 110, (900, 5200), (1.1, 3)), 0.24)]
    return fit(reverb(mix(*layers), 0.9, 0.16, damping=0.6, seed=125), 1.75)


@effect(-20, only="library")
def unfold(rng):
    """A pop-up picture: fold after fold snaps into place, and at last the whole thing stands."""
    layers = []
    for k, at in enumerate((0, 0.09, 0.17, 0.24, 0.3, 0.35)):
        layers += [(at, rustle(rng, 0.1, 60, (1500, 7000)), 0.4), (at + 0.05, flap(rng, 1.5 - 0.12 * k), 0.36 + 0.07 * k), (at + 0.05, tick(rng, 0.005, 2600 + 420 * k), 0.24)]
    layers += [(0.41, flap(rng, 3.2), 0.95), (0.41, spring(196, 0.5, 0.11, 13, 0.2), 0.22), (0.44, sparkle(rng, 0.4, 12, 6, 13, 1.3, 0.07), 0.16)]
    return fit(reverb(mix(*layers), 0.5, 0.13, damping=0.45, seed=126), 1.15)


@effect(-22, vary=0.05, only="library")
def snip(rng):
    """Scissors: steel slides along steel, and the points meet."""
    seconds = 0.13
    slide = band(noise(rng, seconds), curve(seconds, (0, 3000), (seconds, 7200), shape="exp"), 1.6) * curve(seconds, (0, 0), (0.03, 0.5), (0.115, 1), (seconds, 0))
    ring = unit(modal(2150, METAL, 0.05, 0.4, rng, attack=0.002))
    bite = mix((0, unit(modal(1180, METAL[:5], 0.012, 0.1, rng)), 0.8), (0, tick(rng, 0.006, 4800), 0.7), (0, boom(210, 120, 0.09, 0.02), 0.4))
    return fit(reverb(mix((0, unit(slide), 0.55), (0.02, ring, 0.15), (seconds - 0.01, bite, 1.0), (seconds, ring, 0.3), (seconds, rustle(rng, 0.09, 45, (2200, 8000)), 0.25)), 0.35, 0.1, damping=0.4, seed=127), 0.55)


@effect(-18, vary=0.04, only="library")
def stamp(rng):
    """A rubber stamp as heavy as a piano: the blow, the table under it, and wet ink that lets go."""
    wood = unit(modal(118, WOOD, 0.035, 0.35, rng, attack=0.002))
    slap = unit(band(noise(rng, 0.12, -1), 620, 0.6) * decay(0.12, 0.018, 0.001))
    seconds = 0.12
    smack = band(noise(rng, seconds), curve(seconds, (0, 520), (seconds, 1900), shape="exp"), 2.0) * curve(seconds, (0, 0), (0.07, 0.6), (0.11, 1), (seconds, 0))
    layers = [(0, boom(115, 44, 0.45, 0.11), 1.0), (0, wood, 0.5), (0, slap, 0.55), (0.19, unit(smack), 0.24), (0.3, bubble(480, 0.02, 1.4), 0.2), (0.34, bubble(720, 0.014, 1.2), 0.13)]
    return fit(reverb(mix(*layers), 0.6, 0.14, damping=0.65, seed=128), 0.8)


@effect(-20, only="library")
def gush(rng):
    """An inkwell as large as a well falls over: first a gulp, then everything at once."""
    seconds = 1.5
    pour = band(noise(rng, seconds, -2), curve(seconds, (0, 320), (0.45, 760), (seconds, 420), shape="exp"), 0.7) * torn(rng, seconds, 14, 1.2)
    pour *= curve(seconds, (0, 0), (0.4, 1), (0.9, 0.7), (seconds, 0))
    # Glug, glug: air goes in where ink comes out, and every gulp is a little higher than the last one.
    gulps = [(0.05 + 0.135 * k + rng.uniform(0, 0.03), mix((0, bubble(215 * 1.07**k, 0.034, 1.7), 1.0), (0.012, bubble(410 * 1.07**k, 0.02, 1.5), 0.45)), 1.0 - 0.055 * k) for k in range(10)]
    foam = [(rng.uniform(0.2, 1.4), bubble(np.exp(rng.uniform(*np.log((320, 1500)))), rng.uniform(0.006, 0.022), rng.uniform(0.4, 1.4)), rng.uniform(0.08, 0.42)) for _ in range(55)]
    return fit(reverb(mix((0.05, unit(pour), 0.42), (0.05, boom(90, 45, 0.6, 0.14), 0.3), *gulps, *foam), 0.6, 0.12, damping=0.65, seed=129), 1.9)


# --- what falls, and how it lands --------------------------------------------------------------


@effect(-24, vary=0.06, only="library")
def drop_down(rng):
    """Something heavy has let go: air, no note."""
    return whoosh(rng, 0.62, 0.42, (260, 1500, 700), 0.8)


@effect(-19, vary=0.06, only="library")
def land_book(rng):
    layers = [(0, book(rng, 1.5), 1.0), (0, boom(120, 58, 0.3, 0.07), 0.6), (0.05, leaf(rng, 0.3, 120, 0.7), 0.24), (0.21, book(rng, 1.0), 0.2)]
    return fit(reverb(mix(*layers), 0.6, 0.14, damping=0.6, seed=130), 0.75)


@effect(-20, vary=0.06, only="library")
def land_wax(rng):
    """A hot drop as large as a cushion: it slaps, spreads, and hisses."""
    slap = unit(low(noise(rng, 0.16, -2), 900) * decay(0.16, 0.022, 0.0015))
    seconds = 0.6
    hiss = high(noise(rng, seconds), 3400) * torn(rng, seconds, 60, 1.4) * curve(seconds, (0, 0), (0.04, 1), (0.25, 0.35), (seconds, 0))
    layers = [(0, slap, 0.9), (0, boom(150, 62, 0.25, 0.05), 0.7), (0.05, bubble(300, 0.03, 0.7), 0.35), (0.11, bubble(430, 0.02, 0.8), 0.22), (0.03, unit(hiss), 0.2)]
    return fit(reverb(mix(*layers), 0.4, 0.1, damping=0.6, seed=131), 0.8)


@effect(-21, vary=0.05, only="library")
def land_point(rng):
    """A quill, a knife or a dart sticks in the ground and trembles."""
    thunk = mix((0, unit(modal(310, WOOD, 0.014, 0.12, rng)), 1.0), (0, tick(rng, 0.004, 3600), 0.6), (0, boom(170, 90, 0.12, 0.03), 0.6))
    return fit(reverb(mix((0, thunk, 1.0), (0.01, spring(240, 0.42, 0.09, 22, 0.16), 0.3)), 0.35, 0.1, damping=0.5, seed=132), 0.55)


@effect(-20, only="library")
def jet_wax(rng):
    """A kettle spits hot wax: thick, with glowing drops behind it."""
    seconds = 0.8
    push = band(noise(rng, seconds, -2.5), curve(seconds, (0, 210), (0.1, 620), (seconds, 300), shape="exp"), 0.8) * torn(rng, seconds, 20, 1.3)
    push *= curve(seconds, (0, 0), (0.05, 1), (0.45, 0.6), (seconds, 0))
    plops = [(rng.uniform(0.05, 0.75), bubble(np.exp(rng.uniform(*np.log((170, 520)))), rng.uniform(0.02, 0.045), rng.uniform(0.4, 1.2)), rng.uniform(0.2, 0.6)) for _ in range(16)]
    embers = gravel(rng, [(rng.uniform(0.1, 0.8), rng.uniform(0.1, 1)) for _ in range(60)], (2600, 7000), (0.0006, 0.003))
    return fit(reverb(mix((0, boom(120, 55, 0.3, 0.07), 0.55), (0, unit(push), 0.8), (0, embers, 0.16), *plops), 0.4, 0.1, damping=0.65, seed=133), 1.0)


# --- moments -----------------------------------------------------------------------------------


@effect(-20, only="library")
def window_open(rng):
    """A window as high as a house flies open: the bolt, the hinges, both wings against the wall, and light."""
    bolt = mix((0, unit(modal(720, METAL[:6], 0.03, 0.25, rng)), 0.8), (0, tick(rng, 0.006, 3000), 0.8))
    panes = [(0.62 + rng.uniform(0, 0.12), glass(rng.uniform(1500, 3400), 0.3, rng, 0.05), rng.uniform(0.05, 0.16)) for _ in range(9)]
    layers = [(0, bolt, 0.5), (0.08, low(creak(rng, 0.55, 14, 48, 0.6), 2600), 0.4), (0.1, whoosh(rng, 0.7, 0.5, (300, 1300, 600), 0.8), 0.45)]
    layers += [(0.6, boom(140, 62, 0.35, 0.08), 0.8), (0.6, unit(modal(135, WOOD, 0.04, 0.4, rng, attack=0.002)), 0.5), (0.72, boom(120, 58, 0.3, 0.07), 0.45)]
    layers += [(0.66, shimmer(rng, 1.3, (note("G5"), note("C6"), note("E6")), 0.3, 0.4), 0.22)]
    return fit(reverb(mix(*layers, *panes), 0.9, 0.18, damping=0.45, seed=134), 2.0)


@effect(-19, only="library")
def stars_on(rng):
    """One star after another lights up in a painted sky, and the lines between them."""
    layers = [(0.075 * k, celesta(penta(k, 4), 1.4, rng, 0.55), 0.5 - 0.012 * k) for k in range(16)]
    layers += [(0.075 * k + 0.03, glass(penta(k + 5, 5), 0.5, rng, 0.12), 0.12) for k in range(0, 16, 2)]
    layers += [(0.2, shimmer(rng, 2.0, (note("C6"), note("E6"), note("G6"), note("D7")), 0.9, 0.5), 0.3), (1.2, celesta(note("C6"), 1.6, rng, 0.8), 0.5), (1.2, celesta(note("G5"), 1.6, rng, 0.8), 0.35)]
    return fit(reverb(mix(*layers), 1.3, 0.24, damping=0.3, seed=135), 2.8)


@effect(-20, only="library")
def tip_over(rng):
    """An inkwell as large as a house loses its balance: it rocks, scrapes, and falls on its side."""
    seconds = 0.75
    scrape = band(noise(rng, seconds, -1), curve(seconds, (0, 420), (seconds, 980), shape="exp"), 3.0) * torn(rng, seconds, 38, 1.3) * curve(seconds, (0, 0), (0.5, 0.8), (seconds, 1))
    # Thick glass full of ink: it hardly rings.
    body = modal(196, ((1, 1, 1), (1.83, 0.6, 0.6), (2.9, 0.3, 0.4), (4.4, 0.1, 0.3)), 0.055, 0.6, rng, attack=0.003)
    layers = [(0, boom(110, 60, 0.25, 0.06), 0.4), (0.02, unit(scrape), 0.55), (0.76, boom(88, 38, 0.8, 0.2), 1.0), (0.76, unit(body), 0.5), (0.78, unit(low(noise(rng, 0.3, -3), 700) * decay(0.3, 0.05, 0.002)), 0.75), (1.04, unit(body), 0.16), (1.04, boom(80, 42, 0.3, 0.08), 0.3)]
    layers += [(0.86 + 0.13 * k, bubble(170 * 1.09**k, 0.04, 1.4), 0.4 - 0.05 * k) for k in range(5)]
    return fit(reverb(mix(*layers), 1.0, 0.18, damping=0.6, seed=136), 2.0)


@effect(-23, only="library")
def hik(rng):
    """Somewhere over there, somebody has drunk too fast."""
    return fit(reverb(mix((0, low(hiccup(rng, 1.0), 3800), 1.0), (0.13, bubble(620, 0.022, 1.6), 0.3), (0.2, bubble(880, 0.016, 1.4), 0.2)), 0.9, 0.3, damping=0.5, seed=137), 1.0)


@effect(-19, only="library")
def whale(rng):
    """A letter as large as a whale breaks through the surface and sings while it sails over the bat. Its dive comes from the scenery."""
    seconds = 3.6
    t = ticks(seconds)
    # Up with the leap, a long look around at the top, and a sigh on the way down.
    path = curve(seconds, (0, 112), (0.9, 224), (1.5, 250), (2.1, 236), (seconds, 126), shape="exp") * (1 + 0.013 * np.sin(TAU * 4.4 * t))
    song = sum(share * sine(k * path, seconds, rng.random()) for k, share in ((1, 1.0), (2, 0.42), (3, 0.2), (5, 0.07)))
    song *= curve(seconds, (0, 0), (0.45, 0.9), (1.4, 1), (1.75, 0.62), (2.2, 0.9), (seconds, 0))
    layers = [(0, unit(low(splash(rng, 1.3, 2.2, 18, 0.22, 0.8), 3200)), 0.85), (0, boom(84, 38, 0.7, 0.2), 0.5), (0.2, unit(song), 0.62)]
    return fit(reverb(mix(*layers), 1.5, 0.28, damping=0.55, seed=138), 4.6)


@effect(-20, only="library")
def clasp(rng):
    """The golden clasp of a book jumps open."""
    snap = mix((0, unit(modal(1320, METAL[:6], 0.05, 0.4, rng)), 0.7), (0, tick(rng, 0.005, 4200), 0.9), (0, boom(230, 120, 0.12, 0.03), 0.6))
    ring = unit(modal(note("E6"), ((1, 1, 1), (2.76, 0.4, 0.5), (5.4, 0.2, 0.3)), 0.24, 1.2, rng))
    return fit(reverb(mix((0, snap, 0.6), (0.13, snap, 1.0), (0.13, spring(420, 0.5, 0.1, 17, 0.2), 0.26), (0.14, ring, 0.3), (0.2, sparkle(rng, 0.5, 14, 7, 15, 1.3, 0.08), 0.2)), 0.7, 0.18, damping=0.35, seed=139), 1.4)


@effect(-17, only="library")
def letters_free(rng):
    """Thousands of letters find out that they are free: a rustle that becomes a wind, then a song."""
    seconds = 3.6
    swarm = band(noise(rng, seconds, -1), curve(seconds, (0, 700), (1.4, 2900), (seconds, 5200), shape="exp"), 0.6) * torn(rng, seconds, 34, 1.0)
    swarm *= curve(seconds, (0, 0), (1.1, 1), (2.4, 0.7), (seconds, 0))
    layers = [(0, unit(low(swarm, 4200)), 0.16), (0, rustle(rng, 3.0, 420, (1500, 5200), (1.4, 1.9)), 0.2)]
    for k in range(3):
        layers += [(0.35 + 0.8 * k + 0.052 * i, harp(penta(i + 2 * k, 4), 1.1, rng, 1.0), 0.32 + 0.04 * k) for i in range(12)]
    layers += [(1.1, choir([note(n) for n in ("C5", "E5", "G5")], 2.3, rng, "a", 0.5, 1.2), 0.5), (1.9, choir([note(n) for n in ("G5", "C6")], 1.7, rng, "a", 0.4, 1.1), 0.36)]
    layers += [(0.4, sparkle(rng, 2.8, 120, 8, 19, 0.9, 0.12), 0.34), (2.3, celesta(note("C6"), 2.0, rng, 1.0), 0.42), (2.3, celesta(note("E5"), 2.0, rng, 1.0), 0.3)]
    return fit(reverb(mix(*layers), 1.6, 0.24, damping=0.3, seed=140), 4.8)


# --- what strikes in a rhythm ------------------------------------------------------------------


@effect(-23, vary=0.06, only="library")
def drawer(rng):
    """A drawer as long as a street shoots back into its cupboard."""
    seconds = 0.2
    slide = band(noise(rng, seconds, -1.5), curve(seconds, (0, 340), (seconds, 760), shape="exp"), 1.4) * torn(rng, seconds, 45, 1.2) * curve(seconds, (0, 0), (0.06, 0.7), (seconds, 1))
    bang = mix((0, boom(135, 64, 0.22, 0.05), 0.9), (0, unit(modal(190, WOOD, 0.022, 0.2, rng, attack=0.001)), 0.8), (0.004, crumbs(rng, 9, 0.05, 0.3, METAL[:6], (900, 2600), (0.01, 0.03)), 0.16))
    return fit(reverb(mix((0, unit(slide), 0.32), (seconds, bang, 1.0)), 0.6, 0.14, damping=0.6, seed=141), 0.75)


@effect(-23, vary=0.05, only="library")
def piston(rng):
    """Brass goes down on ink: a push, and a sigh when it lets go."""
    push = mix((0, boom(105, 52, 0.25, 0.06), 0.9), (0, unit(modal(410, METAL[:6], 0.03, 0.25, rng, attack=0.002)), 0.35), (0.02, bubble(260, 0.04, 1.3), 0.5))
    sigh = breath(rng, 0.4, curve(0.4, (0, 1500), (0.4, 520), shape="exp"), 0.08, 0.1)
    return fit(reverb(mix((0, push, 1.0), (0.24, sigh, 0.24)), 0.5, 0.14, damping=0.6, seed=142), 0.8)

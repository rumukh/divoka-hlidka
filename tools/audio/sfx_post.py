"""Effects of World 2, Letecká pošta: the postwoman on her way, what she takes and throws, and her work at the stops.

They are loaded with that world (`only="post"`). Hunters and animals are in sfx_post_folk.py, the things of single
rounds in sfx_post_places.py. Moments such as "the flag goes up" are those of the pictures (src/view/round).
"""

from __future__ import annotations

from functools import partial

import numpy as np

from parts import chirp_bird, creak, effect, pop, shimmer, sparkle, wing_beat
from parts import splash as water
from sfx_air import breath, clink, crumbs, gravel, horn, torn
from sfx_duel import applause, ocarina
from sfx_library import flap, rustle
from synth import (
    CRYSTAL, METAL, SR, STONE, TAU, WOOD, band, boom, bubble, celesta, choir, count, curve, decay, drive, echoes, fit,
    harp, high, low, marimba, mix, modal, noise, note, penta, reverb, saw, sine, spring, tick, ticks,
    timpani, unit, wander, whoosh,
)

post = partial(effect, only="post")

# --- ingredients -------------------------------------------------------------------------------


def paw(rng, weight: float = 1.0) -> np.ndarray:
    """A soft pad comes down."""
    pad = unit(low(noise(rng, 0.08, -3), 620) * decay(0.08, 0.011 * weight, 0.0022))
    return mix((0, boom(238, 134, 0.09, 0.014 * weight, 0.012), 0.7), (0, pad, 0.7))


def leaves(rng, seconds: float, grains: int, when=(1.6, 2.2), freqs=(900, 5200)) -> np.ndarray:
    """Dry leaves: many soft edges brush along each other in short pushes, and here and there one cracks. `when`: see `rustle`."""
    x = np.clip(ticks(seconds) / seconds, 1e-3, 1 - 1e-3)
    swell = x ** (when[0] - 1) * (1 - x) ** (when[1] - 1)
    air = noise(rng, seconds, -1)
    brush = (band(air, 3000, 0.4) + 0.3 * high(air, 5000)) * torn(rng, seconds, 76, 2.4) * (0.25 + 0.75 * torn(rng, seconds, 14, 1.3)) * swell / swell.max()
    times = [(seconds * rng.beta(*when), rng.uniform(0.05, 1) ** 3) for _ in range(grains)]
    return mix((0, unit(low(brush, 7500)), 0.8), (0, gravel(rng, times, freqs, (0.0006, 0.004), 1.3), 0.3))


def rope(rng, seconds: float, slow: float, fast: float) -> np.ndarray:
    """Hemp under strain: it creaks higher and drier than wood."""
    return unit(high(creak(rng, seconds, slow, fast, 1.7), 350))


def squeak(rng, seconds: float, *points: tuple[float, float], rough: float = 1.0) -> np.ndarray:
    """A hinge, an axle or a cock on a roof wants oil. It sings at the pitches of `points` (time, Hz), and it sticks and slips 122 times a second."""
    f = curve(seconds, *points, shape="exp") * (1 + 0.05 * wander(rng, seconds, 66, False))
    slips = 1 - 0.8 * rough * (0.5 + 0.5 * np.sin(TAU * np.cumsum(122 * (1 + 0.3 * wander(rng, seconds, 12, False))) / SR))
    tone = sine(f, seconds) + 0.5 * sine(3.1 * f, seconds) + 0.22 * sine(4.6 * f, seconds) + 0.32 * unit(band(noise(rng, seconds), 1.64 * f, 2.7))
    return unit(low(tone, 6500) * slips * curve(seconds, (0, 0), (min(0.02, 0.3 * seconds), 1), (0.6 * seconds, 0.7), (seconds, 0)))


def ratchet(rng, seconds: float, *rates: tuple[float, float], size: float = 1.0) -> np.ndarray:
    """A cogwheel and its pawl. `rates`: (time, clicks per second)."""
    rate = curve(seconds, *rates, shape="exp") * 2 ** (0.3 * wander(rng, seconds, 21, False))
    clicks = np.flatnonzero(np.diff(np.floor(np.cumsum(rate) / SR + 0.995)))
    train = np.zeros(count(seconds))
    train[clicks] = rng.uniform(0.75, 1, len(clicks))
    return unit(low(sum(share * band(train, freq / size, 4.8) for freq, share in ((450, 0.7), (800, 0.4), (1350, 0.25), (2200, 0.7), (3550, 0.5))), 6000))


def tin(rng, freq: float, tau: float, seconds: float = 0.4) -> np.ndarray:
    """A box or a lid of thin sheet metal, round at the edges."""
    body = modal(freq, ((1, 1, 1), (1.58, 0.7, 0.8), (2.24, 0.5, 0.6), (3.1, 0.32, 0.42), (4.6, 0.16, 0.3)), tau, seconds, rng, attack=0.0012, detune=0.0018)
    return unit(mix((0, unit(low(body, 4800)), 1.0), (0, tick(rng, 0.004, 3200), 0.3), (0, boom(230, 120, 0.09, 0.02), 0.45)))


def hazelnut(rng, freq: float) -> np.ndarray:
    """A small hollow shell knocks against something."""
    shell = modal(freq, ((1, 1, 1), (2.17, 0.45, 0.5), (3.6, 0.2, 0.3)), 0.0065, 0.07, rng, attack=0.0007)
    return unit(mix((0, unit(shell), 1.0), (0, tick(rng, 0.0025, 4200), 0.22), (0, boom(freq * 0.32, freq * 0.2, 0.04, 0.008, 0.01), 0.3)))


def carton(rng, size: float = 1.0) -> np.ndarray:
    """A knock on a cardboard box: hollow and dull."""
    walls = modal(196 / size, ((1, 1, 1), (1.72, 0.75, 0.7), (2.6, 0.45, 0.5)), 0.026 * size, 0.25, rng, attack=0.003)
    skin = band(noise(rng, 0.12, -1), 460 / size, 0.7) * decay(0.12, 0.017 * size, 0.0015)
    edge = band(noise(rng, 0.06), 1900, 0.7) * decay(0.06, 0.008, 0.001)
    return unit(mix((0, unit(walls), 0.8), (0, unit(skin), 0.75), (0, unit(edge), 0.16), (0, boom(168 / size, 92 / size, 0.16, 0.032 * size, 0.02), 0.45)))


def posthorn(rng, name: str, seconds: float, power: float = 0.75, release: float = 0.06) -> np.ndarray:
    """The small round horn of the post: softer than a trumpet, and more breath than metal."""
    t = ticks(seconds)
    edge = np.clip(t / 0.02, 0, 1) * np.clip((seconds - t) / release, 0, 1)
    tone = low(horn(rng, note(name), seconds, power, release), 3600)
    hum = sine(note(name), seconds) * edge
    air = band(noise(rng, seconds), note(name) * 2.02, 5) * edge
    return unit(tone + 0.42 * hum + 0.05 * unit(air))


# The call of the post: root, fifth, octave - fifth, octave. All music of World 2 is built on it (tools/audio/music). (step, length, note)
CALL = ((0, 1, "C4"), (1, 1, "G4"), (2, 3, "C5"), (5, 1, "G4"), (6, 6, "C5"))


def post_call(rng, step: float, last: float, power: float = 0.85) -> np.ndarray:
    """The call on the horn. `step`: seconds of its shortest note, `last`: of the long one at the end."""
    layers = []
    for at, length, name in CALL:
        seconds = last if at == 6 else length * step * 0.93
        layers.append((at * step, posthorn(rng, name, seconds, power, 0.4 if at == 6 else min(0.05, 0.4 * seconds)), 0.8 if name != "C4" else 0.7))
    return mix(*layers)


def thump(rng, weight: float = 1.0) -> np.ndarray:
    """A rubber stamp comes down on paper, and the counter answers."""
    wood = unit(modal(236 / weight**0.4, WOOD, 0.022 * weight, 0.28, rng, attack=0.002))
    slap = unit(band(noise(rng, 0.1, -1), 780, 0.6) * decay(0.1, 0.015, 0.001))
    return unit(mix((0, boom(150, 66 / weight**0.3, 0.32, 0.058 * weight), 0.8), (0, wood, 0.75), (0, slap, 0.7), (0, flap(rng, 1.4), 0.3)))


def boing(seconds: float, freqs: tuple[float, float], tau: float, wobble: tuple[float, float], depth: float) -> np.ndarray:
    """Something thick and rubbery throws her up: the tone climbs from one pitch to the other and shakes less and less."""
    t = ticks(seconds)
    swing = np.sin(TAU * np.cumsum(curve(seconds, (0, wobble[0]), (seconds, wobble[1]))) / SR) * np.exp(-t / (1.1 * tau))
    f = curve(seconds, (0, freqs[0] * 0.72), (0.09, freqs[0]), (0.26, freqs[1]), (seconds, freqs[1]), shape="exp") * 2 ** (depth * swing / 12)
    body = sum(np.sin(TAU * k * np.cumsum(f) / SR) / k**1.3 for k in range(1, 7))
    # The mouth of the bell opens and closes with the wobble.
    voice = low(body, f * (2.2 + 1.5 * swing + 1.6 * np.exp(-t / 0.05)), 1.4)
    return unit(voice * decay(seconds, tau, 0.004) * np.clip((seconds - t) / 0.05, 0, 1))


# --- on the move -------------------------------------------------------------------------------


def hop(rng, pitch: float, effort: float) -> np.ndarray:
    """A small chest lets go of some air, the coat flicks, and the paws push off."""
    seconds = 0.19
    air = noise(rng, seconds)
    mouth = curve(seconds, (0, 900 * pitch), (0.06, 1700 * pitch), (seconds, 1250 * pitch), shape="exp")
    puff = (band(air, mouth, 1.7) + 0.3 * band(air, mouth * 2.3, 1.5)) * curve(seconds, (0, 0), (0.02, 1), (0.075, 0.45), (seconds, 0))
    coat = band(noise(rng, 0.14, -1), curve(0.14, (0, 800), (0.05, 2600), (0.14, 1300), shape="exp"), 0.8)
    coat *= curve(0.14, (0, 0), (0.035, 1), (0.06, 0.3), (0.085, 0.65), (0.14, 0))
    lift = sine(curve(0.13, (0, 420 * pitch), (0.13, 830 * pitch), shape="exp"), 0.13) * curve(0.13, (0, 0), (0.025, 1), (0.13, 0))
    return mix((0, paw(rng), 0.55), (0.004, unit(puff), 0.6 * effort), (0.03, unit(coat), 0.5), (0.008, lift, 0.34))


@post(-24, vary=0.05)
def jump_a(rng):
    return hop(rng, 1.0, 1.0)


@post(-24, vary=0.05)
def jump_b(rng):
    return hop(rng, 1.12, 0.75)


@post(-24, vary=0.05)
def jump_c(rng):
    return hop(rng, 0.93, 1.15)


@post(-23, vary=0.03)
def jump_high(rng):
    """As high as she can: the same with a run-up and with wind around the ears."""
    air = whoosh(rng, 0.46, 0.13, (420, 2500, 1300), q=0.8, attack_shape=0.9, release_shape=1.7)
    lift = curve(0.32, (0, note("C5") * 0.8), (0.24, note("C6")), (0.32, note("C6")), shape="exp")
    tone = (sine(lift, 0.32) + 0.12 * sine(2 * lift, 0.32)) * curve(0.32, (0, 0), (0.05, 1), (0.18, 0.7), (0.32, 0))
    x = mix((0, hop(rng, 0.9, 1.3), 0.8), (0.0, paw(rng, 1.5), 0.6), (0.02, air, 0.5), (0.015, unit(tone), 0.3))
    return fit(reverb(x, 0.25, 0.08, seed=201), 0.55)


def landing(rng, weight: float, crackle: int, gap: float) -> np.ndarray:
    """Front paws, hind paws, and what lies on the ground."""
    return mix((0, paw(rng, weight), 0.9), (gap, paw(rng, 1.25 * weight), 0.8), (0, leaves(rng, 0.12 * weight, crackle, (1.2, 2.4)), 0.42))


@post(-26, vary=0.06)
def land_soft_a(rng):
    return landing(rng, 1.0, 34, 0.03)


@post(-26, vary=0.06)
def land_soft_b(rng):
    return landing(rng, 1.15, 26, 0.024)


@post(-26, vary=0.06)
def land_soft_c(rng):
    return landing(rng, 0.95, 42, 0.042)


@post(-22, vary=0.05)
def land_hard(rng):
    """From high up: a thud, 'uff', and the leaves fly."""
    seconds = 0.2
    air = noise(rng, seconds)
    mouth = curve(seconds, (0, 1150), (seconds, 520), shape="exp")
    uff = (band(air, mouth, 2.2) + 0.4 * band(air, mouth * 2.6, 2)) * curve(seconds, (0, 0), (0.025, 1), (0.09, 0.5), (seconds, 0))
    x = mix((0, boom(185, 82, 0.24, 0.05, 0.03), 0.8), (0, landing(rng, 1.7, 60, 0.035), 0.9), (0.05, unit(uff), 0.3), (0.02, leaves(rng, 0.34, 90, (1.1, 2.8)), 0.36))
    return fit(reverb(x, 0.22, 0.08, damping=0.7, seed=202), 0.5)


def on_ground(rng) -> np.ndarray:
    earth = unit(band(noise(rng, 0.06, -1), 560, 0.7) * decay(0.06, 0.009, 0.002))
    return mix((0, paw(rng), 0.75), (0, earth, 0.45), (0, leaves(rng, 0.05, 15, (1.2, 2.2), (1100, 4600)), 0.42))


def on_wood(rng) -> np.ndarray:
    board = unit(modal(rng.uniform(330, 450), WOOD, 0.012, 0.1, rng, attack=0.0014))
    claws = [(rng.uniform(0, 0.007), tick(rng, 0.003, rng.uniform(2800, 4200)), 0.1) for _ in range(3)]
    return mix((0, paw(rng), 0.6), (0, board, 0.6), *claws)


def on_snow(rng) -> np.ndarray:
    # Snow does not knock. It is pressed together grain by grain, and squeaks a little while it gives way.
    seconds = 0.08
    grains = [(seconds * k / 44 + rng.uniform(0, 0.002), (0.3 + 0.7 * np.sin(np.pi * k / 44)) * rng.uniform(0.3, 1)) for k in range(44)]
    crunch = low(gravel(rng, grains, (900, 3600), (0.0008, 0.003), 1.4), 4600)
    squeak = band(noise(rng, seconds), curve(seconds, (0, 1300), (seconds, 1900), shape="exp"), 9) * curve(seconds, (0, 0), (0.03, 1), (seconds, 0))
    return mix((0, paw(rng, 1.1), 0.5), (0.002, crunch, 0.7), (0.004, unit(squeak), 0.14))


def on_stone(rng) -> np.ndarray:
    slab = unit(modal(rng.uniform(820, 1180), STONE, 0.005, 0.05, rng, attack=0.001))
    claws = [(rng.uniform(0, 0.009), tick(rng, 0.0025, rng.uniform(3000, 4600)), 0.18) for _ in range(3)]
    return mix((0, paw(rng, 0.9), 0.6), (0, slab, 0.42), *claws)


def on_metal(rng) -> np.ndarray:
    plate = unit(low(modal(rng.uniform(430, 620), METAL[:6], 0.034, 0.24, rng, attack=0.0018, detune=0.002), 3200))
    return mix((0, paw(rng, 0.9), 0.7), (0, plate, 0.42), (rng.uniform(0, 0.005), tick(rng, 0.003, 3400), 0.1))


def pair(rng, ground) -> np.ndarray:
    """She runs in leaps: two paws come down nearly together."""
    return mix((0, ground(rng), 1.0), (rng.uniform(0.011, 0.024), ground(rng), rng.uniform(0.55, 0.85)))


@post(-28, vary=0.07)
def step_ground_a(rng):
    return pair(rng, on_ground)


@post(-28, vary=0.07)
def step_ground_b(rng):
    return pair(rng, on_ground)


@post(-28, vary=0.07)
def step_ground_c(rng):
    return pair(rng, on_ground)


@post(-28, vary=0.07)
def step_ground_d(rng):
    return pair(rng, on_ground)


@post(-28, vary=0.07)
def step_wood_a(rng):
    return pair(rng, on_wood)


@post(-28, vary=0.07)
def step_wood_b(rng):
    return pair(rng, on_wood)


@post(-28, vary=0.07)
def step_wood_c(rng):
    return pair(rng, on_wood)


@post(-28, vary=0.07)
def step_wood_d(rng):
    return pair(rng, on_wood)


@post(-28, vary=0.07)
def step_snow_a(rng):
    return pair(rng, on_snow)


@post(-28, vary=0.07)
def step_snow_b(rng):
    return pair(rng, on_snow)


@post(-28, vary=0.07)
def step_snow_c(rng):
    return pair(rng, on_snow)


@post(-28, vary=0.07)
def step_snow_d(rng):
    return pair(rng, on_snow)


@post(-28, vary=0.07)
def step_stone_a(rng):
    return pair(rng, on_stone)


@post(-28, vary=0.07)
def step_stone_b(rng):
    return pair(rng, on_stone)


@post(-28, vary=0.07)
def step_stone_c(rng):
    return pair(rng, on_stone)


@post(-28, vary=0.07)
def step_stone_d(rng):
    return pair(rng, on_stone)


@post(-28, vary=0.05)
def step_metal_a(rng):
    return pair(rng, on_metal)


@post(-28, vary=0.05)
def step_metal_b(rng):
    return pair(rng, on_metal)


@post(-28, vary=0.05)
def step_metal_c(rng):
    return pair(rng, on_metal)


@post(-23, vary=0.05)
def glide_open(rng):
    """The skin between her paws snaps open like a small kite, and the air is caught."""
    pull = band(noise(rng, 0.05, -1), curve(0.05, (0, 700), (0.05, 2300), shape="exp"), 1.0) * curve(0.05, (0, 0.1), (0.04, 1), (0.05, 0.4))
    snap = band(noise(rng, 0.12, -1), curve(0.12, (0, 2300), (0.12, 900), shape="exp"), 0.6) * decay(0.12, 0.016, 0.0012)
    seconds = 0.4
    trill = 0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 34), (seconds, 17))) / SR + 1.2)
    held = band(noise(rng, seconds, -1.5), curve(seconds, (0, 1700), (0.09, 1050), (seconds, 760), shape="exp"), 0.8) * trill * curve(seconds, (0, 0), (0.02, 1), (0.15, 0.5), (seconds, 0))
    x = mix((0, unit(pull), 0.34), (0.045, unit(snap), 1.0), (0.045, boom(265, 150, 0.12, 0.024, 0.02), 0.5), (0.06, flap(rng, 0.8), 0.3), (0.055, unit(held), 0.62))
    return fit(reverb(x, 0.2, 0.07, seed=203), 0.5)


@post(-27, vary=0.06)
def glide_close(rng):
    """Paws together: the cloth flutters once and lies down."""
    seconds = 0.16
    fall = band(noise(rng, seconds, -1), curve(seconds, (0, 1900), (seconds, 620), shape="exp"), 0.8) * torn(rng, seconds, 60, 1.0) * curve(seconds, (0, 0), (0.02, 1), (seconds, 0))
    return mix((0, unit(fall), 0.7), (0.055, flap(rng, 0.9), 0.8), (0.095, flap(rng, 0.7), 0.35))


@post(-19, vary=0.02)
def bounce_a(rng):
    """A mushroom as large as a table throws her up."""
    x = mix((0, boing(0.62, (note("C4"), note("G4")), 0.17, (8.5, 6.5), 3.2), 0.9), (0, boom(170, 88, 0.2, 0.045, 0.02), 0.8), (0, unit(band(noise(rng, 0.12, -1), 560, 0.7) * decay(0.12, 0.02, 0.002)), 0.45),
            (0.03, spring(132, 0.4, 0.09, 13, 0.25), 0.16), (0.07, whoosh(rng, 0.3, 0.08, (600, 2200, 1200), q=0.8), 0.16))
    return fit(reverb(drive(x, 0.05), 0.3, 0.1, seed=204), 0.72)


@post(-19, vary=0.02)
def bounce_b(rng):
    x = mix((0, boing(0.58, (note("D4"), note("A4")), 0.15, (9.5, 7), 3.6), 0.9), (0, boom(185, 94, 0.2, 0.04, 0.02), 0.8), (0, unit(band(noise(rng, 0.12, -1), 640, 0.7) * decay(0.12, 0.018, 0.002)), 0.45),
            (0.03, spring(148, 0.36, 0.08, 14, 0.25), 0.16), (0.07, whoosh(rng, 0.28, 0.07, (700, 2400, 1300), q=0.8), 0.16))
    return fit(reverb(drive(x, 0.05), 0.3, 0.1, seed=205), 0.68)


@post(-18)
def splash(rng):
    """Plumps! Then only bubbles, until she is back after a second."""
    plunge = low(water(rng, 0.9, 1.5, 110, 0.4, 0.9), curve(0.9, (0, 9000), (0.2, 5200), (0.9, 900), shape="exp"))
    glugs = [(0.3 + 0.085 * k + rng.uniform(0, 0.03), mix((0, bubble(225 * 1.075**k, 0.034, 1.5), 1.0), (0.012, bubble(430 * 1.075**k, 0.018, 1.3), 0.35)), 0.62 - 0.045 * k) for k in range(9)]
    return fit(reverb(mix((0, unit(plunge), 1.0), (0, boom(150, 52, 0.4, 0.09), 0.5), *glugs), 0.5, 0.12, damping=0.6, seed=206), 1.45)


@post(-23, vary=0.06)
def splash_small(rng):
    return fit(reverb(water(rng, 0.45, 0.8, 46, 0.4, 0.4), 0.3, 0.08, damping=0.5, seed=207), 0.55)


@post(-20)
def fall_deep(rng):
    """Over the edge: a whistle that gets smaller and smaller."""
    seconds = 0.95
    t = ticks(seconds)
    f = curve(seconds, (0, 980), (0.12, 1180), (seconds, 330), shape="exp") * (1 + 0.012 * np.sin(TAU * 6.2 * t))
    level = curve(seconds, (0, 0), (0.05, 1), (0.4, 0.7), (seconds, 0))
    pipe = (sine(f, seconds) + 0.1 * sine(2 * f, seconds)) * level
    air = band(noise(rng, seconds, -1), f * 0.8, 1.2) * level
    return fit(reverb(mix((0, unit(pipe), 0.6), (0, unit(air), 0.34), (0, hop(rng, 1.1, 1.0), 0.35)), 0.8, 0.22, damping=0.6, seed=208), 1.25)


@post(-24, vary=0.05)
def hide_in(rng):
    """Head first into a heap of leaves, and then not a sound."""
    return mix((0, paw(rng, 1.3), 0.4), (0, leaves(rng, 0.46, 160, (1.6, 2.5), (700, 4600)), 1.0), (0.05, unit(low(noise(rng, 0.3, -3), 420) * curve(0.3, (0, 0), (0.1, 1), (0.3, 0))), 0.2),
               (0.4, leaves(rng, 0.24, 16, (1.4, 2.5)), 0.3))


@post(-26, vary=0.05)
def hide_out(rng):
    return mix((0, leaves(rng, 0.26, 130, (1.5, 1.9), (900, 5200)), 1.0), (0.13, paw(rng), 0.45), (0.24, leaves(rng, 0.3, 12, (1.1, 1.8)), 0.22))


# --- fast as the wind --------------------------------------------------------------------------


@post(-17)
def express(rng):
    """The horn calls, everybody makes way, and off she goes."""
    seconds = 1.35
    rush = band(noise(rng, seconds, -1), curve(seconds, (0, 320), (0.5, 2300), (0.8, 1500), (seconds, 900), shape="exp"), 0.7) * curve(seconds, (0, 0), (0.46, 1), (0.7, 0.7), (seconds, 0))
    chord = [(0.45, posthorn(rng, name, 0.6, 0.75, 0.32), 0.24) for name in ("E5", "G5")]
    layers = [(0, post_call(rng, 0.075, 0.62, 0.95), 0.68), *chord, (0, unit(rush), 0.4), (0.45, boom(150, 62, 0.3, 0.08), 0.5), (0.47, sparkle(rng, 0.5, 18, 7, 15, 1.3), 0.2)]
    return fit(reverb(mix(*layers), 0.6, 0.15, damping=0.45, seed=209), 1.55)


@post(-23)
def express_end(rng):
    air = whoosh(rng, 0.75, 0.05, (2300, 2100, 260), q=0.8, attack_shape=0.8, release_shape=1.4)
    layers = [(0, air, 0.5), (0.02, posthorn(rng, "G4", 0.13, 0.5, 0.05), 0.5), (0.17, posthorn(rng, "C4", 0.4, 0.45, 0.26), 0.55), (0.2, paw(rng, 1.4), 0.4), (0.31, paw(rng, 1.2), 0.3)]
    return fit(reverb(mix(*layers), 0.4, 0.13, damping=0.5, seed=210), 0.85)


@post(-16)
def race_win(rng):
    """First at the church tower: the horn of the post, and everybody at the windows claps."""
    layers = []
    for at, length, names in ((0, 0.1, ("G4",)), (0.12, 0.1, ("G4", "C5")), (0.24, 0.1, ("C5", "E5")), (0.36, 0.2, ("E5", "G5")), (0.6, 0.1, ("C5", "E5")), (0.72, 0.85, ("C5", "E5", "G5"))):
        for name in names:
            layers += [(at, posthorn(rng, name, length, 0.9, 0.035 if length < 0.3 else 0.4), 0.34), (at, celesta(note(name) * 2, 0.7, rng, 0.3), 0.13)]
    layers += [(0.72, timpani(note("C3"), 0.8, rng, 0.3), 0.5), (0.36, timpani(note("G2"), 0.4, rng, 0.14), 0.34), (0.6, low(applause(rng, 1.3, 24), 3600), 0.32), (0.78, sparkle(rng, 0.7, 24, 7, 16, 1.2), 0.22)]
    layers += [(at, chirp_bird(rng, a, b, 0.14), 0.09) for at, a, b in ((0.86, 1500, 2600), (1.05, 1750, 2500), (1.22, 1500, 2750))]
    return fit(reverb(mix(*layers), 0.8, 0.15, damping=0.45, seed=211), 2.05)


@post(-20)
def race_lose(rng):
    """Never mind. The next race is hers."""
    layers = [(at, ocarina(rng, note(name), length), 0.5) for at, length, name in ((0, 0.24, "E5"), (0.24, 0.24, "D5"), (0.48, 0.42, "C5"))]
    layers += [(at, marimba(note(name), 0.6, rng, 0.17), 0.36) for at, name in ((0, "C4"), (0.24, "G3"), (0.48, "C4"))]
    layers += [(0.98, celesta(note("E5"), 0.8, rng, 0.3), 0.34), (1.12, celesta(note("G5"), 0.9, rng, 0.36), 0.4), (1.12, ocarina(rng, note("G5"), 0.4), 0.26)]
    return fit(reverb(mix(*layers), 0.6, 0.18, damping=0.4, seed=212), 1.7)


# --- what she takes ----------------------------------------------------------------------------


@post(-22)
def nut(rng):
    """C6 like the stardust of World 1, but on a hazelnut. The game climbs the scale from here."""
    freq, seconds = note("C6"), 0.32
    t = ticks(seconds)
    tine = sum(share * sine(k * freq, seconds) * np.exp(-t / tau) for k, share, tau in ((1, 1.0, 0.085), (2, 0.16, 0.05), (3.0, 0.15, 0.024), (5.4, 0.05, 0.01)))
    x = mix((0, unit(tine * np.clip(t / 0.0012, 0, 1)), 0.9), (0, hazelnut(rng, freq * 1.5), 0.55), (0, hazelnut(rng, freq), 0.3))
    return reverb(x, 0.18, 0.08, damping=0.5, seed=213)


@post(-19)
def letter_get(rng):
    """Paper flutters into her bag, and the horn of the post says ta-daa."""
    layers = [(0.043 * k, flap(rng, 0.75), 0.34 - 0.05 * k) for k in range(4)] + [(0, rustle(rng, 0.26, 120, (1700, 7000), (1.2, 2.4)), 0.3)]
    layers += [(0.09, posthorn(rng, "G4", 0.1, 0.75, 0.035), 0.6), (0.2, posthorn(rng, "C5", 0.42, 0.85, 0.26), 0.75), (0.2, posthorn(rng, "E5", 0.4, 0.55, 0.26), 0.2)]
    layers += [(0.09, celesta(note("G5"), 0.5, rng, 0.16), 0.24), (0.2, celesta(note("C6"), 0.8, rng, 0.32), 0.36), (0.24, sparkle(rng, 0.3, 7, 8, 14, 1.3), 0.12)]
    return fit(reverb(mix(*layers), 0.5, 0.16, damping=0.4, seed=214), 0.9)


@post(-17)
def stamp_get(rng):
    """A rare stamp: pressed down once, and then it shines."""
    layers = [(0, thump(rng), 0.85), (0.02, sparkle(rng, 0.25, 9, 9, 16, 1.4), 0.16)]
    for k, name in enumerate(("C5", "G5", "C6", "E6", "G6")):
        stone = unit(modal(note(name), CRYSTAL[:5], 0.3, 1.2, rng, attack=0.002, detune=0.0014))
        layers += [(0.14 + 0.075 * k, stone, 0.32 + 0.05 * k), (0.14 + 0.075 * k, celesta(note(name), 1.2, rng, 0.42), 0.34)]
    layers += [(0.12, choir([note(n) for n in ("C5", "E5", "G5")], 1.3, rng, "a", 0.3, 0.8), 0.15), (0.44, posthorn(rng, "E5", 0.6, 0.5, 0.4), 0.18), (0.44, posthorn(rng, "C5", 0.6, 0.5, 0.4), 0.18)]
    layers += [(0.42, sparkle(rng, 0.8, 34, 9, 18, 1.2, 0.11), 0.34), (0.3, shimmer(rng, 1.1, (note("G6"), note("C7"), note("E7")), 0.25, 0.35), 0.14)]
    return fit(reverb(mix(*layers), 1.0, 0.2, damping=0.3, seed=215), 1.75)


@post(-23, vary=0.03)
def cone_take(rng):
    """Dry scales rattle in her paws: her pockets are full again."""
    rattle = [(0.012 * k + rng.uniform(0, 0.006), unit(modal(980 * 1.055**k * rng.uniform(0.94, 1.06), WOOD[:4], 0.006, 0.06, rng)), rng.uniform(0.35, 0.8)) for k in range(11)]
    return fit(reverb(mix(*rattle, (0.02, leaves(rng, 0.14, 24, (1.4, 1.8), (1500, 5200)), 0.24), (0.08, marimba(note("E5"), 0.3, rng, 0.07), 0.5), (0.15, marimba(note("A5"), 0.35, rng, 0.09), 0.62)), 0.2, 0.08, seed=216), 0.42)


# --- cones -------------------------------------------------------------------------------------


def flakes(rng, grains: int, spread: float) -> np.ndarray:
    """Bits of a cone fly off and fall down."""
    return crumbs(rng, grains, spread, 0.4, WOOD[:4], (1200, 3600), (0.003, 0.008))


@post(-24, vary=0.05)
def cone_throw(rng):
    seconds = 0.24
    t = ticks(seconds)
    # It turns while it flies, and its scales flutter.
    whirr = 0.72 + 0.28 * np.sin(TAU * np.cumsum(curve(seconds, (0, 62), (seconds, 44))) / SR)
    swing = whoosh(rng, seconds, 0.055, (620, 2300, 1000), q=1.0, attack_shape=0.8, release_shape=1.5) * whirr
    tone = sine(curve(seconds, (0, 520), (0.06, 900), (seconds, 640), shape="exp"), seconds) * np.sin(np.pi * t / seconds) ** 2
    return mix((0, unit(swing), 0.85), (0, tone, 0.14), (0, hop(rng, 1.05, 0.8), 0.34))


def on_hat(rng, freq: float, hollow: float) -> np.ndarray:
    """Thock! A hard cone, a stiff hat, and not very much below it."""
    knock = unit(modal(freq, WOOD, 0.013, 0.12, rng, attack=0.0008))
    bend = 1 + 0.16 * np.exp(-ticks(0.35) / 0.03)
    head = unit(modal(hollow, ((1, 1, 1), (2.12, 0.42, 0.5), (3.3, 0.16, 0.3)), 0.06, 0.35, rng, bend, attack=0.0016))
    x = mix((0, knock, 0.8), (0, head, 0.95), (0, tick(rng, 0.005, 2600), 0.3), (0, boom(205, 96, 0.18, 0.04, 0.02), 0.55), (0.05, spring(hollow * 0.72, 0.3, 0.07, 15, 0.26), 0.14), (0.015, flakes(rng, 12, 0.07), 0.2))
    return fit(reverb(drive(x, 0.16), 0.2, 0.09, damping=0.6, seed=217), 0.46)


@post(-18, vary=0.03)
def cone_hit_a(rng):
    return on_hat(rng, 690, 262)


@post(-18, vary=0.03)
def cone_hit_b(rng):
    return on_hat(rng, 610, 233)


@post(-18, vary=0.03)
def cone_hit_c(rng):
    return on_hat(rng, 760, 294)


@post(-26, vary=0.08)
def cone_miss(rng):
    """It hops through the leaves and lies still."""
    layers = []
    for k, at in enumerate((0, 0.15, 0.255, 0.32)):
        layers += [(at, unit(modal(rng.uniform(760, 1050), WOOD[:4], 0.007, 0.07, rng)), 0.7 * 0.62**k), (at, paw(rng, 0.8), 0.6 * 0.6**k), (at, leaves(rng, 0.09, 18 - 3 * k, (1.1, 2.4)), 0.5 * 0.7**k)]
    return mix(*layers)


# --- in the net --------------------------------------------------------------------------------


@post(-20, vary=0.04)
def net_throw(rng):
    """A bundle of ropes flies for half a second and opens on the way; then it lies on the ground."""
    seconds = 0.56
    turns = 0.42 + 0.58 * (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 13), (seconds, 7.5))) / SR)) ** 1.5
    source = noise(rng, seconds, -1.5)
    path = curve(seconds, (0, 420), (0.3, 1250), (seconds, 720), shape="exp")
    ropes = (band(source, path, 0.9) + 0.45 * band(source, path * 2.3, 0.8)) * turns * curve(seconds, (0, 0), (0.05, 0.6), (0.36, 1), (seconds, 0.1))
    beads = [(0.5 + rng.uniform(0, 0.09), hazelnut(rng, rng.uniform(700, 1200)), rng.uniform(0.08, 0.22)) for _ in range(8)]
    x = mix((0, unit(ropes), 0.85), (0, unit(low(noise(rng, 0.2, -3), 330) * curve(0.2, (0, 0), (0.03, 1), (0.2, 0))), 0.45), (0.49, flap(rng, 2.6), 0.6), (0.5, leaves(rng, 0.16, 26, (1.1, 2.6)), 0.2), *beads)
    return fit(reverb(x, 0.22, 0.07, damping=0.6, seed=218), 0.78)


def eek(rng, f0: float, f1: float, seconds: float) -> np.ndarray:
    """The voice of the postwoman without words: small, round and surprised."""
    t = ticks(seconds)
    f = curve(seconds, (0, f0), (0.35 * seconds, f1), (seconds, 0.82 * f1), shape="exp") * (1 + 0.012 * np.sin(TAU * 27 * t))
    level = curve(seconds, (0, 0), (0.012, 1), (0.55 * seconds, 0.75), (seconds, 0))
    tone = sine(f, seconds) + 0.34 * sine(2 * f, seconds) + 0.12 * sine(3 * f, seconds)
    return unit((tone + 0.25 * unit(band(noise(rng, seconds), f * 2, 5))) * level)


@post(-17)
def net_catch(rng):
    """Zip! The ropes close around her."""
    seconds = 0.2
    zip_ = gravel(rng, [(0.2 * (k / 30) ** 0.7, 0.4 + 0.6 * k / 30) for k in range(30)], (900, 2600), (0.001, 0.003), 2.5)
    pull = band(noise(rng, seconds, -1), curve(seconds, (0, 500), (seconds, 1700), shape="exp"), 1.2) * curve(seconds, (0, 0), (0.15, 1), (seconds, 0))
    layers = [(0, zip_, 0.4), (0, unit(pull), 0.5), (0.16, flap(rng, 2.4), 0.6), (0.17, boom(160, 72, 0.3, 0.06), 0.9), (0.17, harp(note("A2") * 2, 0.4, rng, 0.25, 0.5), 0.3), (0.2, eek(rng, 900, 1500, 0.15), 0.3)]
    layers += [(0.26, rope(rng, 0.42, 26, 60), 0.3), (0.32, leaves(rng, 0.2, 24), 0.2)]
    return fit(reverb(mix(*layers), 0.25, 0.09, damping=0.6, seed=219), 0.85)


def struggle(rng, seconds: float, slow: float, fast: float) -> np.ndarray:
    cloth = band(noise(rng, seconds, -1), 1250 * 2 ** (0.6 * np.sin(TAU * 7 * ticks(seconds) + rng.uniform(0, 6))), 0.8) * torn(rng, seconds, 26, 1.5) * np.sin(np.pi * ticks(seconds) / seconds) ** 0.7
    return mix((0, unit(cloth), 0.7), (0.02, rope(rng, seconds * 0.8, slow, fast), 0.42), (rng.uniform(0, 0.08), paw(rng, 0.9), 0.4))


@post(-25, vary=0.06)
def wriggle_a(rng):
    return struggle(rng, 0.26, 40, 80)


@post(-25, vary=0.06)
def wriggle_b(rng):
    return struggle(rng, 0.3, 30, 70)


@post(-25, vary=0.06)
def wriggle_c(rng):
    return struggle(rng, 0.22, 46, 95)


@post(-19)
def net_free(rng):
    """A rope snaps, she shakes herself, and is out with a leap."""
    fray = gravel(rng, [(0.13 * (k / 22) ** 0.6, 0.3 + 0.7 * k / 22) for k in range(22)], (1500, 5200), (0.0006, 0.002), 1.6)
    twang = harp(note("D4"), 0.6, rng, 0.35, 0.6)
    layers = [(0, fray, 0.4), (0.13, tick(rng, 0.006, 2600), 0.6), (0.13, twang, 0.5), (0.13, pop(360, 1.9, 0.08), 0.6), (0.17, struggle(rng, 0.24, 60, 110), 0.5), (0.36, hop(rng, 1.0, 1.0), 0.8), (0.37, whoosh(rng, 0.34, 0.09, (600, 2600, 1300), q=0.8), 0.34)]
    layers += [(0.37, celesta(note("C6"), 0.5, rng, 0.2), 0.26), (0.44, celesta(note("G6"), 0.5, rng, 0.22), 0.26)]
    return fit(reverb(mix(*layers), 0.35, 0.11, seed=220), 0.95)


# --- deliveries --------------------------------------------------------------------------------


@post(-19)
def letterbox(rng):
    """The letter slides in and drops to the bottom, the flap falls shut, and the box hops for joy (at 0.56 and 0.92 s)."""
    slide = band(noise(rng, 0.17), curve(0.17, (0, 1300), (0.17, 2900), shape="exp"), 0.9) * torn(rng, 0.17, 110, 1.2) * curve(0.17, (0, 0.1), (0.11, 1), (0.17, 0))
    layers = [(0, unit(slide), 0.34), (0.18, flap(rng, 1.3), 0.6), (0.185, tin(rng, 262, 0.05), 0.34), (0.235, tin(rng, 540, 0.045), 0.85), (0.265, tin(rng, 560, 0.03), 0.28)]
    layers += [(at, mix((0, boom(150, 74, 0.16, 0.035), 1.0), (0, tin(rng, 262, 0.06), 0.35)), gain) for at, gain in ((0.56, 0.5), (0.92, 0.26))]
    return fit(reverb(mix(*layers), 0.3, 0.1, damping=0.55, seed=221), 1.15)


@post(-21)
def letterbox_flag(rng):
    """The little flag swings up on its hinge: cling!"""
    t = ticks(0.8)
    clicks = [(0.028 * k, unit(modal(1500 + 130 * k, METAL[:5], 0.006, 0.06, rng)), 0.22) for k in range(3)]
    # A bell on a spring: it trembles until it stands still.
    ring = unit(modal(note("G6"), ((0.5, 0.35, 1.3), (1, 1, 1), (2.0, 0.28, 0.6), (3.01, 0.3, 0.4), (4.2, 0.12, 0.25)), 0.2, 0.8, rng, attack=0.001, detune=0.0016)) * (1 - 0.35 * np.exp(-t / 0.2) * (0.5 + 0.5 * np.sin(TAU * 11 * t)))
    return fit(reverb(mix(*clicks, (0.09, ring, 0.9), (0.09, tick(rng, 0.004, 3600), 0.3), (0.09, celesta(note("C6"), 0.7, rng, 0.24), 0.4)), 0.45, 0.14, damping=0.35, seed=222), 0.85)


@post(-20)
def letter_back(rng):
    """The letter goes in, the box quarrels with itself, spits it out (0.42 s), and it gets a stamp: back to the sender (0.76 s)."""
    slide = band(noise(rng, 0.14), curve(0.14, (0, 1300), (0.14, 2600), shape="exp"), 0.9) * torn(rng, 0.14, 110, 1.2) * curve(0.14, (0, 0.2), (0.09, 1), (0.14, 0))
    quarrel = [(0.16 + 0.062 * k, tin(rng, 300 + 45 * (k % 2), 0.02), 0.26) for k in range(4)]
    layers = [(0, unit(slide), 0.3), *quarrel, (0.42, pop(300, 2.1, 0.09), 0.55), (0.42, flap(rng, 1.2), 0.4), (0.44, rustle(rng, 0.24, 110, (1500, 6200), (1.2, 2.6)), 0.3), (0.76, thump(rng), 0.95)]
    layers += [(0.96, marimba(note("G4"), 0.6, rng, 0.17), 0.5), (1.14, marimba(note("E4"), 0.8, rng, 0.24), 0.56), (0.96, ocarina(rng, note("G4"), 0.17), 0.16), (1.14, ocarina(rng, note("E4"), 0.36), 0.18), (1.36, carton(rng, 1.2), 0.26)]
    return fit(reverb(mix(*layers), 0.4, 0.12, damping=0.55, seed=223), 1.75)


@post(-22, vary=0.04)
def parcel_a(rng):
    """She lands on a parcel, and it gives way a little."""
    return fit(reverb(mix((0, carton(rng), 1.0), (0.03, paw(rng), 0.4), (0.15, carton(rng, 0.85), 0.2), (0.02, rustle(rng, 0.12, 26, (1200, 4200)), 0.12)), 0.2, 0.08, damping=0.7, seed=224), 0.4)


@post(-22, vary=0.04)
def parcel_b(rng):
    return fit(reverb(mix((0, carton(rng, 0.88), 1.0), (0.024, paw(rng), 0.4), (0.14, carton(rng, 0.76), 0.2), (0.02, rustle(rng, 0.12, 26, (1200, 4200)), 0.12)), 0.2, 0.08, damping=0.7, seed=225), 0.4)


@post(-22)
def parcel_wrong(rng):
    """It sways to and fro and sinks into the ground with a sigh."""
    layers = [(0, carton(rng, 1.1), 0.8)] + [(0.08 + 0.13 * k, unit(low(creak(rng, 0.13, 40, 90, 0.8 + 0.12 * (k % 2)), 2400)), 0.3) for k in range(4)]
    sigh = breath(rng, 0.42, curve(0.42, (0, 900), (0.42, 300), shape="exp"), 0.06, 0.13)
    layers += [(0.5, sigh, 0.55), (0.52, boom(130, 58, 0.35, 0.08, 0.06), 0.5), (0.55, marimba(note("D4"), 0.5, rng, 0.14), 0.42), (0.68, marimba(note("C4"), 0.6, rng, 0.18), 0.46), (0.72, leaves(rng, 0.2, 26, (1.2, 2.5)), 0.2)]
    return fit(reverb(mix(*layers), 0.3, 0.1, damping=0.65, seed=226), 1.15)


@post(-20)
def airmail(rng):
    """A letter with wings flutters into her bag."""
    beats = [(0.05 * k, flap(rng, 0.7 - 0.03 * k), 0.42 - 0.03 * k) for k in range(8)]
    glide = [(0.06 * k, celesta(note(name), 0.6, rng, 0.2), 0.32 + 0.05 * k) for k, name in enumerate(("G5", "A5", "C6", "E6"))]
    return fit(reverb(mix(*beats, *glide, (0, rustle(rng, 0.4, 90, (1800, 7000)), 0.16), (0.4, flap(rng, 1.5), 0.5)), 0.35, 0.13, damping=0.4, seed=227), 0.85)


@post(-22)
def airmail_wrong(rng):
    """The wind crushes it to a ball, which falls and rolls away."""
    crush = gravel(rng, [(0.32 * rng.beta(1.5, 1.6), rng.uniform(0.05, 1) ** 2) for _ in range(64)], (1500, 7500), (0.0009, 0.002), 2.3)
    layers = [(0, crush, 0.9), (0.02, unit(band(noise(rng, 0.3, -1.3), 3600, 0.6) * torn(rng, 0.3, 170, 1.8) * np.sin(np.pi * ticks(0.3) / 0.3)), 0.3)]
    layers += [(at, mix((0, carton(rng, 0.6), 0.7), (0, rustle(rng, 0.07, 22, (1200, 4600)), 0.4)), gain) for at, gain in ((0.72, 0.42), (0.94, 0.22), (1.07, 0.11))]
    return fit(reverb(mix(*layers), 0.25, 0.09, damping=0.6, seed=228), 1.25)


@post(-19)
def door_wood(rng):
    """Both wings of a round door swing open, and a small bell above them says hello."""
    latch = mix((0, unit(modal(1050, METAL[:6], 0.012, 0.12, rng)), 0.6), (0, unit(modal(330, WOOD, 0.014, 0.12, rng)), 0.8), (0, tick(rng, 0.004, 3000), 0.4))
    hinge = mix((0, unit(low(creak(rng, 0.36, 40, 110, 0.9), 3000)), 0.6), (0.02, squeak(rng, 0.27, (0, 760), (0.12, 930), (0.27, 820)), 0.5))
    layers = [(0, latch, 0.75), (0.03, hinge, 0.36), (0.03, whoosh(rng, 0.5, 0.2, (260, 900, 420), q=0.7), 0.3), (0.33, unit(modal(128, WOOD, 0.035, 0.3, rng, attack=0.003)), 0.45), (0.33, boom(130, 66, 0.25, 0.05), 0.5), (0.37, unit(modal(141, WOOD, 0.03, 0.3, rng, attack=0.003)), 0.3)]
    layers += [(0.12 + 0.1 * k, unit(modal(note(name), ((0.5, 0.2, 1.3), (1, 1, 1), (2.7, 0.3, 0.45), (5.2, 0.12, 0.25)), 0.16, 0.7, rng, detune=0.0014)), 0.2 - 0.03 * k) for k, name in enumerate(("E6", "A6", "E6"))]
    return fit(reverb(mix(*layers), 0.5, 0.13, damping=0.5, seed=229), 1.1)


@post(-21)
def door_wrong(rng):
    """Shut: it rattles in its frame, and gets a stamp that says so (0.44 s)."""
    knocks = [(0.03 + 0.092 * k, unit(modal(268 + 40 * (k % 2), WOOD, 0.017, 0.16, rng, attack=0.002)), 0.62 - 0.08 * k) for k in range(5)]
    bolt = [(0.04 + 0.092 * k, unit(low(modal(820, METAL[:5], 0.008, 0.08, rng), 3000)), 0.2 - 0.03 * k) for k in range(5)]
    return fit(reverb(mix(*knocks, *bolt, (0.44, thump(rng), 0.9), (0.62, marimba(note("G3"), 0.5, rng, 0.16), 0.42)), 0.35, 0.11, damping=0.65, seed=230), 1.05)


def tube(x: np.ndarray, freq: float, ring: float) -> np.ndarray:
    """Inside a hollow log: the wood gives the sound back again and again, a little darker every time."""
    return mix((0, x, 1.0), *[(k / freq, low(x, 2600 * 0.8**k), ring**k) for k in range(1, 9)])


@post(-20)
def log_echo(rng):
    """Four paws patter through a hollow log and out at the other end."""
    steps = [(0.075 * k + rng.uniform(0, 0.012), mix((0, unit(modal(rng.uniform(250, 330), WOOD, 0.016, 0.12, rng, attack=0.0016)), 0.8), (0, paw(rng), 0.6)), 0.5 + 0.4 * np.sin(np.pi * (k + 1) / 9)) for k in range(8)]
    inside = tube(mix(*steps), 136, 0.62)
    out = [(0.62, pop(290, 1.7, 0.09), 0.45), (0.64, leaves(rng, 0.2, 40, (1.1, 2.6)), 0.24)]
    return fit(reverb(mix((0, unit(inside), 0.9), *out), 0.45, 0.17, damping=0.65, seed=231), 1.05)


@post(-21)
def log_wrong(rng):
    """A lid falls into the mouth of the log (0.2 s), and a stamp on it (0.52 s)."""
    lid = tube(mix((0, unit(modal(248, WOOD, 0.026, 0.3, rng, attack=0.002)), 1.0), (0, boom(160, 80, 0.22, 0.045), 0.6)), 118, 0.55)
    layers = [(0, paw(rng, 1.2), 0.3), (0, unit(modal(330, WOOD, 0.012, 0.1, rng)), 0.2), (0.02, whoosh(rng, 0.2, 0.16, (300, 1100, 700), q=0.8), 0.2), (0.2, unit(lid), 0.95), (0.35, unit(lid), 0.24), (0.52, thump(rng), 0.7), (0.7, marimba(note("G3"), 0.5, rng, 0.16), 0.4)]
    return fit(reverb(mix(*layers), 0.4, 0.13, damping=0.7, seed=232), 1.1)


def brass_pan(rng, freq: float, tau: float) -> np.ndarray:
    return unit(modal(freq, ((1, 1, 1), (2.32, 0.4, 0.7), (3.86, 0.26, 0.5), (5.6, 0.12, 0.3)), tau, 0.9, rng, attack=0.0015, detune=0.0016))


@post(-20)
def scales(rng):
    """The pan sinks, the needle swings past its goal and back, and the brass is pleased."""
    layers = [(0, paw(rng, 1.2), 0.5), (0, brass_pan(rng, note("C6"), 0.13), 0.42), (0, spring(196, 0.5, 0.12, 9, 0.12), 0.14)]
    # The needle ticks along its marks: quickly, slowly, and back again.
    at = 0.03
    for k in range(9):
        layers.append((at, unit(modal(1750 + 60 * k, WOOD[:3], 0.004, 0.04, rng)), 0.22))
        at += 0.026 * 1.17**k
    layers += [(0.29 * k + 0.1, brass_pan(rng, note(name), 0.2), 0.46 - 0.06 * k) for k, name in enumerate(("E6", "G6", "C6"))]
    layers += [(0.12, celesta(note("C6"), 0.8, rng, 0.3), 0.3), (0.2, celesta(note("G6"), 0.8, rng, 0.3), 0.3)]
    return fit(reverb(mix(*layers), 0.5, 0.14, damping=0.4, seed=233), 1.25)


@post(-22)
def scales_wrong(rng):
    """The needle shakes its head, and the pans clatter."""
    layers = [(0.02 + 0.1 * k, low(brass_pan(rng, 620 + 70 * (k % 2), 0.035), 2600), 0.6 - 0.07 * k) for k in range(6)]
    layers += [(0.02 + 0.1 * k, unit(modal(230, WOOD, 0.014, 0.12, rng, attack=0.002)), 0.4 - 0.05 * k) for k in range(6)]
    return fit(reverb(mix(*layers, (0.62, marimba(note("E4"), 0.4, rng, 0.12), 0.36), (0.76, marimba(note("C4"), 0.5, rng, 0.17), 0.42)), 0.3, 0.1, damping=0.6, seed=234), 1.1)


@post(-18)
def safe_open(rng):
    """The wheel spins for half a second, three bolts slide back, and the heavy door swings open (0.6 s) on something golden."""
    layers = [(0, ratchet(rng, 0.52, (0, 44), (0.52, 13), size=1.2), 0.66), (0, unit(low(noise(rng, 0.5, -3), 500) * np.sin(np.pi * ticks(0.5) / 0.5) ** 0.5), 0.14)]
    bolt = mix((0, unit(modal(340, METAL, 0.04, 0.3, rng, attack=0.0015)), 0.55), (0, boom(150, 62, 0.25, 0.055), 1.0), (0, tick(rng, 0.006, 2400), 0.4))
    swing = band(noise(rng, 0.7, -3), curve(0.7, (0, 210), (0.7, 330), shape="exp"), 1.5) * curve(0.7, (0, 0), (0.12, 1), (0.7, 0))
    layers += [(0.5, bolt, 0.95), (0.575, bolt, 0.5), (0.62, unit(swing), 0.4), (0.62, unit(low(creak(rng, 0.6, 12, 34, 0.55), 1500)), 0.24), (1.28, boom(110, 52, 0.3, 0.07), 0.4)]
    layers += [(0.72 + 0.07 * k, celesta(note(name), 1.2, rng, 0.45), 0.34 + 0.03 * k) for k, name in enumerate(("C5", "E5", "G5", "C6", "E6", "G6"))]
    layers += [(0.7, choir([note("C5"), note("G5")], 1.3, rng, "a", 0.35, 0.8), 0.15), (0.95, sparkle(rng, 0.8, 30, 8, 17, 1.1, 0.1), 0.28), (0.8, shimmer(rng, 1.2, (note("G6"), note("C7")), 0.35, 0.35), 0.12)]
    return fit(reverb(mix(*layers), 0.9, 0.17, damping=0.4, seed=235), 2.2)


@post(-21)
def safe_wrong(rng):
    """The wheel stops short, and nothing moves."""
    clunk = low(mix((0, unit(modal(290, METAL, 0.035, 0.25, rng, attack=0.0015)), 0.8), (0, boom(170, 82, 0.2, 0.04), 0.8)), 2200)
    return fit(reverb(mix((0, ratchet(rng, 0.15, (0, 40), (0.15, 26), size=1.2), 0.4), (0.15, clunk, 0.95), (0.27, clunk, 0.6), (0.4, marimba(note("E4"), 0.4, rng, 0.12), 0.3), (0.54, marimba(note("C4"), 0.5, rng, 0.17), 0.36)), 0.35, 0.12, damping=0.7, seed=236), 0.9)


def doorbell(rng, freq: float, tau: float, tone: float = 9000) -> np.ndarray:
    """A bell as large as an apple, on a bent spring."""
    ring = modal(freq, ((0.5, 0.25, 1.5), (1, 1, 1), (1.19, 0.28, 0.8), (1.5, 0.3, 0.7), (2.01, 0.55, 0.6), (3.02, 0.32, 0.36), (4.2, 0.16, 0.22)), tau, 0.9, rng, attack=0.001, detune=0.0015)
    return unit(mix((0, unit(low(ring, tone)), 1.0), (0, tick(rng, 0.004, 4200), 0.2)))


@post(-19)
def bell_house(rng):
    """Somebody pulls the bell of a house with all his weight: it swings for more than a second."""
    # The pictures swing it 2.7 times a second and strike it on both sides.
    strokes = [(0.05 + 0.185 * k, doorbell(rng, note("E6") * (1.0 if k % 2 else 0.984), 0.2), 0.95 * (1 - 0.1 * k)) for k in range(8)]
    wire = [(0, rope(rng, 0.12, 60, 110), 0.2), (0.02, unit(modal(520, METAL[:5], 0.02, 0.15, rng)), 0.24)]
    return fit(reverb(mix(*strokes, *wire, (0.1, celesta(note("C6"), 0.9, rng, 0.35), 0.24), (0.2, celesta(note("G6"), 0.9, rng, 0.35), 0.24)), 0.6, 0.15, damping=0.4, seed=237), 1.85)


@post(-22)
def bell_wrong(rng):
    """The bell has a cold: it only clatters."""
    layers = [(0.02 + 0.1 * k, low(doorbell(rng, note("D5") * (1.0 if k % 2 else 0.96), 0.022, 2600), 2400), 0.8 - 0.1 * k) for k in range(5)]
    return fit(reverb(mix(*layers, (0.6, marimba(note("E4"), 0.4, rng, 0.12), 0.4), (0.74, marimba(note("C4"), 0.5, rng, 0.17), 0.46)), 0.3, 0.1, damping=0.6, seed=238), 1.1)


# --- secret hollows ----------------------------------------------------------------------------


@post(-18)
def hollow_in(rng):
    """Into the hollow of an old tree: a small door, a breath of warm air, and somebody has left the light on."""
    door = mix((0, unit(low(creak(rng, 0.34, 40, 100, 1.1), 3000)), 0.7), (0.04, squeak(rng, 0.24, (0, 880), (0.1, 1060), (0.24, 900)), 0.4))
    seconds = 0.7
    pull = band(noise(rng, seconds, -1.5), curve(seconds, (0, 1300), (seconds, 300), shape="exp"), 1.3) * curve(seconds, (0, 0), (0.14, 1), (seconds, 0))
    layers = [(0, unit(modal(250, WOOD, 0.02, 0.15, rng)), 0.5), (0.02, door, 0.36), (0.12, unit(tube(unit(pull), 164, 0.6)), 0.5)]
    layers += [(0.4 + 0.055 * k, harp(penta(step, 3), 1.4, rng, 1.2), 0.4 - 0.012 * k) for k, step in enumerate((5, 6, 7, 8, 9, 10, 11, 12, 13))]
    layers += [(0.4 + 0.11 * k, marimba(penta(step, 4), 0.7, rng, 0.2), 0.26) for k, step in enumerate((0, 2, 3, 5, 7))]
    layers += [(0.5, choir([note(n) for n in ("C4", "G4", "E5")], 1.6, rng, "u", 0.5, 0.9), 0.24), (0.9, sparkle(rng, 0.7, 16, 7, 14, 1.2, 0.1), 0.18)]
    return fit(reverb(mix(*layers), 1.1, 0.22, damping=0.45, seed=239), 2.3)


@post(-20)
def hollow_out(rng):
    """Plop, and out into the daylight again."""
    air = whoosh(rng, 0.26, 0.2, (420, 1500, 1900), q=0.9, attack_shape=1.6, release_shape=1.0)
    layers = [(0, air, 0.4), (0.21, pop(250, 2.3, 0.12), 0.95), (0.21, boom(190, 92, 0.16, 0.035), 0.5), (0.24, leaves(rng, 0.36, 70, (1.1, 2.4)), 0.34)]
    layers += [(0.27 + 0.07 * k, celesta(note(name), 0.8, rng, 0.26), 0.34) for k, name in enumerate(("G5", "C6", "E6"))]
    return fit(reverb(mix(*layers), 0.45, 0.14, damping=0.4, seed=240), 1.0)


# --- in the post office ------------------------------------------------------------------------


@post(-17)
def horn_call(rng):
    """The call of the forest post. The edge of the wood sends it back."""
    step = 0.15
    second = [(at * step, posthorn(rng, name, length * step * 0.93 if at < 6 else 1.0, 0.55, 0.05 if at < 6 else 0.45), 0.3) for at, length, name in ((2, 3, "E4"), (2, 3, "G4"), (6, 6, "G4"), (6, 6, "E5"))]
    dry = mix((0, post_call(rng, step, 1.05), 1.0), *second)
    return fit(reverb(echoes(dry, 0.42, 0.24, 2, 1500, 0.7), 1.2, 0.16, damping=0.6, seed=241), 3.0)


@post(-19, vary=0.04)
def stamp_postmark(rng):
    """Onto the ink pad, and bang: delivered."""
    pad = mix((0, unit(low(noise(rng, 0.1, -3), 600) * decay(0.1, 0.018, 0.002)), 0.8), (0.03, unit(band(noise(rng, 0.06), 1300, 1.6) * np.sin(np.pi * ticks(0.06) / 0.06)), 0.3))
    return fit(reverb(mix((0, pad, 0.3), (0.13, drive(thump(rng), 0.14), 1.0), (0.23, unit(band(noise(rng, 0.07), curve(0.07, (0, 700), (0.07, 1900), shape="exp"), 2.0) * np.sin(np.pi * ticks(0.07) / 0.07)), 0.12)), 0.3, 0.1, damping=0.65, seed=242), 0.55)


@post(-19)
def nuts_pay(rng):
    """A handful of hazelnuts rolls over the counter, and the till says thank you."""
    fall = [(0.4 * rng.beta(1.1, 1.7), hazelnut(rng, rng.uniform(1050, 1900)), rng.uniform(0.3, 0.9)) for _ in range(16)]
    counter = [(0.3 * rng.beta(1.1, 1.8), unit(modal(rng.uniform(230, 320), WOOD, 0.013, 0.1, rng, attack=0.0015)), rng.uniform(0.15, 0.4)) for _ in range(9)]
    till = [(0.4, doorbell(rng, note("C7"), 0.26), 0.42), (0.4, celesta(note("E6"), 0.8, rng, 0.3), 0.36), (0.47, celesta(note("G6"), 0.8, rng, 0.32), 0.36), (0.38, unit(modal(260, WOOD, 0.02, 0.16, rng)), 0.4)]
    return fit(reverb(mix(*fall, *counter, *till), 0.4, 0.12, damping=0.45, seed=243), 1.05)


@post(-20)
def coins(rng):
    """A few coins in a paw."""
    layers = [(at, clink(rng, freq, 0.055), gain) for at, freq, gain in ((0, 2900, 0.6), (0.055, 3480, 0.5), (0.1, 2560, 0.7), (0.17, 3150, 0.55), (0.26, 2740, 0.4))]
    return fit(reverb(mix(*[(at, low(x, 7000), g) for at, x, g in layers], (0, unit(low(noise(rng, 0.14), 900) * decay(0.14, 0.03, 0.004)), 0.25), (0.17, celesta(note("G5"), 0.5, rng, 0.2), 0.45), (0.24, celesta(note("C6"), 0.6, rng, 0.26), 0.55)), 0.35, 0.12, damping=0.35, seed=244), 0.75)


@post(-21)
def sew(rng):
    """The sewing machine of the post office: a short seam, a thread is bitten off, and it fits."""
    layers = []
    for k in range(12):
        # The needle goes down and up 21 times a second; the shuttle clicks behind it.
        stitch = mix((0, unit(band(noise(rng, 0.05), 1100, 0.8) * decay(0.05, 0.008, 0.001)), 0.64), (0, unit(modal(306, WOOD, 0.022, 0.1, rng, attack=0.0015)), 0.4), (0, unit(modal(1030 * (1.0 if k % 2 else 0.92), METAL[:5], 0.01, 0.08, rng)), 0.12), (0.026, tick(rng, 0.004, 5500), 0.12))
        layers.append((0.0465 * k, stitch, rng.uniform(0.8, 1.0)))
    motor = low(saw(129, 0.6) + 0.7 * noise(rng, 0.6, -2), 740) * curve(0.6, (0, 0), (0.05, 1), (0.52, 0.9), (0.6, 0))
    layers += [(0, unit(motor), 0.24), (0.6, unit(modal(1500, METAL[:5], 0.01, 0.1, rng)), 0.4), (0.6, tick(rng, 0.005, 4200), 0.3)]
    layers += [(0.66, pop(400, 1.8), 0.45), (0.67, celesta(note("D6"), 0.5, rng, 0.2), 0.5), (0.73, celesta(note("A6"), 0.5, rng, 0.22), 0.46), (0.72, sparkle(rng, 0.25, 8, 9, 15), 0.2)]
    return fit(reverb(mix(*layers), 0.3, 0.12, damping=0.5, seed=245), 1.1)


@post(-21)
def map_paper(rng):
    """A map as large as a table: three folds, and it lies flat."""
    layers = []
    for at, long, weight in ((0, 0.26, 1.1), (0.24, 0.26, 1.4), (0.5, 0.3, 2.0)):
        sail = band(noise(rng, long, -1.5), curve(long, (0, 520), (0.6 * long, 1700), (long, 700), shape="exp"), 0.6) * torn(rng, long, 32, 0.9) * curve(long, (0, 0), (0.6 * long, 1), (long, 0))
        layers += [(at, rustle(rng, long, 130, (1100, 5200)), 0.34), (at, unit(sail), 0.62), (at + 0.82 * long, flap(rng, weight), 0.55)]
    layers += [(0.76, rustle(rng, 0.2, 40, (1400, 5200), (1.1, 3)), 0.16), (0.76, marimba(note("G4"), 0.4, rng, 0.12), 0.18), (0.84, marimba(note("C5"), 0.5, rng, 0.15), 0.2)]
    return fit(reverb(mix(*layers), 0.35, 0.1, damping=0.55, seed=246), 1.2)


# --- the album and the letters -----------------------------------------------------------------


def sheet(rng, seconds: float, freqs: tuple[float, float], rough: float = 46) -> np.ndarray:
    """A sheet of good paper slides over another one."""
    air = noise(rng, seconds, -1)
    path = curve(seconds, (0, freqs[0]), (seconds, freqs[1]), shape="exp")
    return unit((band(air, path, 0.7) + 0.3 * band(air, 2.4 * path, 0.8)) * torn(rng, seconds, rough, 1.1) * curve(seconds, (0, 0.15), (0.4 * seconds, 1), (0.75 * seconds, 0.7), (seconds, 0)))


def laid(rng, slide: float, weight: float, pitch: float) -> np.ndarray:
    """A small sheet is laid on the desk of the post office."""
    desk = mix((0, unit(modal(pitch, WOOD, 0.014, 0.12, rng, attack=0.002)), 0.5), (0, boom(210, 120, 0.08, 0.016, 0.01), 0.4))
    return mix((0, sheet(rng, slide, (1500, 2600)), 0.42), (0.8 * slide, flap(rng, weight), 0.85), (0.8 * slide + 0.006, desk, 0.5))


@post(-27, vary=0.05)
def post_paper_a(rng):
    return laid(rng, 0.09, 0.9, 262)


@post(-27, vary=0.05)
def post_paper_b(rng):
    return laid(rng, 0.12, 1.05, 294)


@post(-27, vary=0.05)
def post_paper_c(rng):
    return laid(rng, 0.07, 0.8, 330)


@post(-21)
def post_envelope(rng):
    """The flap of an envelope comes loose, and a sheet slides out: good news."""
    loose = gravel(rng, [(0.15 * (k / 26) ** 0.8, (0.35 + 0.65 * k / 26) * rng.uniform(0.5, 1)) for k in range(26)], (1300, 4200), (0.0007, 0.0025), 1.4)
    layers = [(0, loose, 0.45), (0.14, flap(rng, 1.0), 0.6), (0.2, sheet(rng, 0.24, (1100, 2700)), 0.5), (0.42, flap(rng, 1.3), 0.7), (0.44, sheet(rng, 0.1, (2200, 1500)), 0.16)]
    layers += [(0.42, marimba(note("G4"), 0.4, rng, 0.12), 0.26), (0.49, celesta(note("C6"), 0.6, rng, 0.2), 0.26)]
    return fit(reverb(mix(*layers), 0.35, 0.11, damping=0.5, seed=247), 0.8)


@post(-18)
def post_stick(rng):
    """Lick, and press: a new stamp in the album."""
    seconds = 0.13
    tongue = band(noise(rng, seconds, -1), curve(seconds, (0, 620), (0.09, 1700), (seconds, 1100), shape="exp"), 2.4) * curve(seconds, (0, 0), (0.05, 0.8), (0.1, 1), (seconds, 0))
    press = mix((0, unit(low(noise(rng, 0.12, -3), 900) * decay(0.12, 0.02, 0.004)), 0.8), (0, boom(190, 92, 0.14, 0.03, 0.012), 0.8), (0, flap(rng, 1.1), 0.45), (0, unit(modal(220, WOOD, 0.016, 0.14, rng, attack=0.002)), 0.4))
    layers = [(0, unit(tongue), 0.34), (0.1, bubble(640, 0.012, 1.8), 0.3), (0.21, press, 1.0), (0.29, press, 0.24)]
    layers += [(0.3 + 0.055 * k, celesta(note(name), 0.6, rng, 0.24), 0.32) for k, name in enumerate(("G5", "C6", "E6"))] + [(0.34, sparkle(rng, 0.3, 12, 9, 16, 1.2), 0.18)]
    return fit(reverb(mix(*layers), 0.4, 0.13, damping=0.45, seed=248), 0.95)


@post(-18)
def post_door(rng):
    """From one world into the other: a page is turned, wings, and two notes of the horn."""
    seconds = 0.5
    page = band(noise(rng, seconds, -1.5), curve(seconds, (0, 620), (0.3, 2100), (seconds, 900), shape="exp"), 0.6) * torn(rng, seconds, 34, 0.9) * curve(seconds, (0, 0.12), (0.28, 1), (seconds, 0))
    layers = [(0, unit(page), 0.5), (0.36, flap(rng, 1.8), 0.5)]
    layers += [(0.3 + 0.15 * k, wing_beat(rng, 0.22, (200 + 30 * k, 620 + 90 * k), 0.06, 0.4), 0.5 - 0.08 * k) for k in range(4)]
    layers += [(0.42, posthorn(rng, "G4", 0.15, 0.7, 0.04), 0.52), (0.6, posthorn(rng, "C5", 0.7, 0.8, 0.42), 0.66), (0.6, posthorn(rng, "E5", 0.66, 0.5, 0.42), 0.2), (0.6, celesta(note("C6"), 1.0, rng, 0.4), 0.26), (0.66, sparkle(rng, 0.5, 16, 7, 14, 1.2), 0.16)]
    return fit(reverb(mix(*layers), 0.7, 0.17, damping=0.45, seed=249), 1.6)


@post(-17)
def post_new(rng):
    """Ta-daa! A new colleague has come to the post office."""
    layers = [(0, posthorn(rng, "G4", 0.1, 0.9, 0.035), 0.62), (0, posthorn(rng, "E4", 0.1, 0.7, 0.035), 0.3)]
    layers += [(0.14, posthorn(rng, name, 0.8, power, 0.5), gain) for name, power, gain in (("C5", 0.95, 0.62), ("E5", 0.75, 0.32), ("G5", 0.7, 0.24))]
    layers += [(0.14, timpani(note("C3"), 0.6, rng, 0.2), 0.4), (0.14, celesta(note("C6"), 1.0, rng, 0.4), 0.24), (0.24, celesta(note("E6"), 1.0, rng, 0.4), 0.24), (0.34, celesta(note("G6"), 1.0, rng, 0.42), 0.26), (0.2, sparkle(rng, 0.7, 24, 7, 16, 1.2), 0.2)]
    return fit(reverb(mix(*layers), 0.7, 0.16, damping=0.4, seed=250), 1.5)

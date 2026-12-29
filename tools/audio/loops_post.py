"""Loops of World 2: its places, and what goes on as long as the postwoman glides, climbs, rides or runs away.

Rendered by loops.py. Birds, fires and clocks have rests of different lengths, so that nobody notices the lap.
"""

from __future__ import annotations

import numpy as np

from circle import babble, crickets, drip, drops_of, laugh, loop, moving, place, round_trip, space
from parts import creak
from sfx_air import gravel, torn
from sfx_duel import tuba
from sfx_library import flap, leaf
from sfx_post import hazelnut, leaves, paw, posthorn, squeak, thump
from sfx_post_folk import feathers, owl_call, pant, tweet
from sfx_post_places import church, jingle, lumps, pipes, rail_joint
from synth import (
    METAL, SR, TAU, WOOD, band, boom, bubble, celesta, count, curve, decay, high, low, mix, modal, noise,
    note, phase_of, pulse_at, sine, tick, ticks, unit, wander,
)

# --- ingredients -------------------------------------------------------------------------------


def air(rng, seconds: float, freq: float, q: float, slope: float, drift: tuple[float, float], swell: tuple[float, float], top: float = 20000) -> np.ndarray:
    """Wind for both ears: its colour drifts and its strength swells, each as (changes per second, how much)."""
    sides = []
    for _ in range(2):
        path = freq * 2 ** (drift[1] * wander(rng, seconds, drift[0]))
        sides.append(round_trip(lambda x, f: low(band(x, f, q), top), noise(rng, seconds, slope), path) * np.maximum(moving(rng, seconds, *swell), 0))
    return unit(np.stack(sides, axis=1))


def gusts(rng, seconds: float, rate: float, least: float = 0.1) -> np.ndarray:
    """One strength of the wind for everything that it moves."""
    return np.clip(0.5 + 0.55 * wander(rng, seconds, rate), least, 1) ** 1.4


def foliage(rng, seconds: float, strength: np.ndarray, count_: int, freqs=(1100, 5200)) -> list:
    """Every leaf cracks by itself; the wind says how many of them."""
    events = []
    while len(events) < count_:
        at = rng.uniform(0, seconds)
        power = strength[count(at) % len(strength)]
        if rng.random() > power:
            continue
        tau = rng.uniform(0.0007, 0.004)
        crack = unit(band(noise(rng, 8 * tau), np.exp(rng.uniform(*np.log(freqs))), 1.0) * decay(8 * tau, tau, 0.0005))
        events.append((at, crack, rng.uniform(0.05, 1) ** 2 * power, rng.uniform(-0.95, 0.95)))
    return events


def rustling(rng, seconds: float) -> np.ndarray:
    """A whole tree: so many leaves touch each other that nobody can count them."""
    sides = []
    for _ in range(2):
        air_ = round_trip(lambda x: band(x, 3400, 0.5), noise(rng, seconds, -1.5))
        sides.append(air_ * np.maximum(moving(rng, seconds, 38, 0.75), 0) ** 1.5 * np.maximum(moving(rng, seconds, 7, 0.5), 0))
    return unit(np.stack(sides, axis=1))


def phrase(rng, notes) -> np.ndarray:
    """Birdsong: (start, length, pitches at the beginning, in the middle and at the end, loudness)."""
    return mix(*[(at, tweet(rng, *pitch, seconds), gain) for at, seconds, pitch, gain in notes])


def tit(rng, high_note: float = 3300) -> np.ndarray:
    """Ti-da, ti-da, ti-da."""
    f, gap = high_note * rng.uniform(0.94, 1.06), rng.uniform(0.23, 0.29)
    return phrase(rng, [n for k in range(int(rng.integers(3, 6))) for n in ((gap * k, 0.085, (f, 1.02 * f, 0.99 * f), 0.8), (gap * k + 0.105, 0.09, (0.76 * f, 0.78 * f, 0.75 * f), 0.7))])


def robin(rng) -> np.ndarray:
    """A few silver threads, never the same twice."""
    notes, at, f = [], 0.0, rng.uniform(2300, 3000)
    for _ in range(int(rng.integers(6, 11))):
        seconds = rng.choice((0.05, 0.07, 0.1, 0.16))
        to = float(np.clip(f * 2 ** rng.normal(0, 0.28), 1800, 3900))
        notes.append((at, seconds, (f, (f + to) / 2 * rng.uniform(0.95, 1.08), to), rng.uniform(0.45, 1)))
        at += seconds + rng.choice((0.012, 0.03, 0.07))
        f = to
    return phrase(rng, notes)


def nuthatch(rng) -> np.ndarray:
    """Tuit, tuit, tuit."""
    f = rng.uniform(1500, 1750)
    return phrase(rng, [(0.21 * k, 0.12, (f, 1.22 * f, 1.62 * f), 0.8) for k in range(int(rng.integers(3, 6)))])


def thrush(rng) -> np.ndarray:
    """A song for the evening: short flute calls, each of them said two or three times."""
    notes, at = [], 0.0
    for _ in range(3):
        f = rng.uniform(1500, 2300)
        call = [(0.0, 0.13, (f, 1.1 * f, 1.05 * f)), (0.16, 0.2, (1.25 * f, 1.12 * f, 0.94 * f))]
        for _ in range(int(rng.integers(2, 4))):
            notes += [(at + start, seconds, pitch, 0.8) for start, seconds, pitch in call]
            at += 0.5
        at += 0.35
    return phrase(rng, notes)


def woodpecker(rng) -> np.ndarray:
    """A roll on a dead branch: quick, and it dies away."""
    freq, layers, at = rng.uniform(560, 760), [], 0.0
    for k in range(15):
        layers.append((at, unit(modal(freq * rng.uniform(0.99, 1.01), WOOD[:4], 0.011, 0.09, rng, attack=0.001)), 1.0 - 0.055 * k))
        at += 0.05 - 0.0008 * k
    return mix(*layers)


def pigeon(rng) -> np.ndarray:
    """Ru-kuuu-ku. The purr is in the throat: 32 times a second the tone is nearly gone."""
    layers = []
    for at, seconds, gain in ((0, 0.26, 0.7), (0.31, 0.61, 1.0), (0.97, 0.15, 0.7)):
        f = 425 * rng.uniform(0.98, 1.02) * curve(seconds, (0, 0.99), (0.4 * seconds, 0.98), (seconds, 0.72))
        purr = 1 - 0.94 * (0.5 + 0.5 * np.sin(TAU * 32 * ticks(seconds) + rng.uniform(0, 6))) ** 2
        layers.append((at, unit(sine(f, seconds) * purr * curve(seconds, (0, 0), (min(0.068, 0.4 * seconds), 1), (0.7 * seconds, 0.8), (seconds, 0))), gain))
    return mix(*layers)


def embers(rng, seconds: float, cracks: int, pans, tone: float = 1.0) -> list:
    """A wood fire. `cracks` can be heard one by one, some of them have a second one behind them, and six times as many are hardly there."""
    events = []

    def crack(at: float, size: float, pan: float) -> None:
        tau = rng.uniform(0.0004, 0.005)
        events.append((at, unit(band(noise(rng, 7 * tau), tone * np.exp(rng.uniform(*np.log((1900, 8500)))), 0.65) * decay(7 * tau, tau, 0.0003)), size, pan))

    for _ in range(cracks):
        at, size, pan = rng.uniform(0, seconds), rng.uniform(0.15, 1) ** 3.2, float(rng.choice(pans)) + rng.uniform(-0.12, 0.12)
        crack(at, size, pan)
        for _ in range(rng.poisson(1.0)):
            at += rng.exponential(0.04)
            crack(at, size * rng.uniform(0.1, 0.7), pan)
    for _ in range(6 * cracks):
        crack(rng.uniform(0, seconds), 0.09 * rng.uniform(0.05, 1) ** 3, float(rng.choice(pans)) + rng.uniform(-0.2, 0.2))
    return events


def flames(rng, seconds: float, freq: float = 110) -> np.ndarray:
    """The breath of a fire: it flutters, and the wood hisses a little."""
    sides = []
    for _ in range(2):
        breath = round_trip(lambda x: band(x, freq, 0.6), noise(rng, seconds, -3)) * np.maximum(moving(rng, seconds, 9, 0.15), 0) * np.maximum(moving(rng, seconds, 1.2, 0.4), 0)
        sap = round_trip(lambda x: band(x, 3300, 0.5), noise(rng, seconds, -0.9)) * np.maximum(moving(rng, seconds, 2, 0.5), 0)
        sides.append(unit(breath) + 0.5 * unit(sap))
    return unit(np.stack(sides, axis=1))


def snore(rng, pitch: float) -> np.ndarray:
    """In with a saw, out with a whistle: a hunter sleeps."""
    seconds = 1.0
    f = curve(seconds, (0, 30 * pitch), (0.7, 46 * pitch), (seconds, 38 * pitch), shape="exp") * (1 + 0.05 * wander(rng, seconds, 14, False))
    saw_ = pulse_at(phase_of(f, seconds), f, 0.12) + 0.5 * noise(rng, seconds, -1)
    drawn = (band(saw_, 480 * pitch, 2.0) + 0.6 * band(saw_, 1050 * pitch, 2.5) + 0.2 * band(saw_, 2100, 2)) * curve(seconds, (0, 0), (0.55, 1), (0.9, 0.7), (seconds, 0))
    out = 0.9
    blow = band(noise(rng, out, -1), curve(out, (0, 620), (out, 420), shape="exp"), 1.6) * curve(out, (0, 0), (0.12, 1), (out, 0))
    pipe = sine(curve(out, (0, 720), (0.2, 780), (out, 560), shape="exp") * (1 + 0.01 * np.sin(TAU * 6 * ticks(out))), out) * curve(out, (0, 0), (0.2, 1), (out, 0))
    return mix((0, unit(low(drawn, 3000)), 1.0), (1.25, unit(blow), 0.45), (1.25, pipe, 0.16))


def tick_tock(rng, seconds: float, period: float, pitch: float, gain: float, pan: float, tone: float = 6000) -> list:
    """A clock. The pawl falls twice, the wood of the case answers a little, and its two ticks are never quite the same."""
    events = []
    for k in range(int(round(seconds / period))):
        p = 1.0 if k % 2 else 0.95
        beat = mix(*[(lag, mix((0, tick(rng, 0.003, 4100 * p), 1.0), (0, unit(modal(4200 * p, METAL[:5], 0.002, 0.03, rng)), 0.5), (0, unit(modal(pitch * p, WOOD[:4], 0.01, 0.1, rng, attack=0.0006)), 0.24)), share) for lag, share in ((0, 1.0), (0.016, 0.72))])
        events.append((k * period, low(beat, tone), gain * rng.uniform(0.9, 1.0), pan))
    return events


def rain(rng, seconds: float, drops: int = 170, plops: float = 1.6) -> np.ndarray:
    """Rain near by: a soft hiss, and every drop hits something else. `drops` and `plops` (into puddles) are per second."""
    size = count(seconds)
    fine = np.stack([round_trip(lambda x: band(x, 7400, 0.3), noise(rng, seconds, -2.6)) * moving(rng, seconds, 0.6, 0.2) for _ in range(2)], axis=1)
    deep = np.stack([round_trip(lambda x: band(x, 620, 0.6), noise(rng, seconds, -2)) * moving(rng, seconds, 0.5, 0.2) for _ in range(2)], axis=1)
    hits = []
    for _ in range(int(drops * seconds)):
        tau = rng.uniform(0.0006, 0.0043)
        hit = band(noise(rng, 7 * tau), np.exp(rng.uniform(*np.log((1050, 6800)))), 2.8) * decay(7 * tau, tau, 0.0004)
        hits.append((rng.uniform(0, seconds), unit(hit), rng.uniform(0.05, 1) ** 4, rng.uniform(-1, 1)))
    wet = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(*np.log((600, 2200)))), rng.uniform(0.004, 0.012), rng.uniform(0.2, 1)), 0.11 * rng.uniform(0.1, 1) ** 2, rng.uniform(-0.9, 0.9)) for _ in range(int(plops * seconds))]
    return 0.26 * unit(fine) + 0.26 * unit(deep) + 0.78 * place(size, hits + wet)


# --- the forest --------------------------------------------------------------------------------


@loop(28, -36)
def amb_woods(rng):
    """A sunny morning in autumn: the wind counts the leaves, a robin, tits, a nuthatch, and somewhere a woodpecker."""
    seconds, size = 28, count(28)
    strength = gusts(rng, seconds, 0.28, 0.34)
    breeze = air(rng, seconds, 560, 0.7, -3, (0.3, 0.35), (0.5, 0.2), 2600) * strength[:, None]
    crowns = space(0.03 * rustling(rng, seconds) * strength[:, None] ** 1.5 + place(size, foliage(rng, seconds, strength, 420)) * 0.03, 0.6, 0.12, 0.6, 401)
    far = [(2.1, robin(rng), 0.55, -0.7), (11.6, robin(rng), 0.8, 0.45), (21.7, robin(rng), 0.5, -0.35), (6.3, tit(rng), 0.6, 0.75), (16.2, tit(rng), 0.45, -0.85), (24.6, tit(rng, 3600), 0.5, 0.2), (8.9, nuthatch(rng), 0.6, -0.15), (18.8, nuthatch(rng), 0.45, 0.6)]
    birds = space(place(size, [(at, low(song, 5200), gain, pan) for at, song, gain, pan in far]) * 0.03, 1.3, 0.4, 0.6, 402)
    drum = space(place(size, [(4.4, low(woodpecker(rng), 2000), 1.0, 0.55), (14.3, low(woodpecker(rng), 1700), 0.6, 0.6), (26.0, low(woodpecker(rng), 2000), 0.8, 0.5)]) * 0.026, 1.7, 0.7, 0.7, 403)
    falling = []
    for at, pan in ((1.0, 0.3), (9.8, -0.55), (13.1, 0.7), (19.9, -0.2), (25.5, 0.45)):
        falling += [(at, hazelnut(rng, rng.uniform(700, 1100)), 0.5, pan), (at + 0.16, paw(rng, 0.7), 0.7, pan), (at + 0.16, leaves(rng, 0.14, 20, (1.1, 2.5)), 0.6, pan)]
    return 0.075 * breeze + crowns + birds + drum + space(place(size, falling) * 0.05, 0.6, 0.15, 0.6, 404)


@loop(26, -34)
def amb_brook(rng):
    """A ravine full of moss: a brook at her feet, a waterfall around the corner, and everything drips."""
    seconds, size = 26, count(26)
    run = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -1.8)
        for freq, share in ((330, 0.65), (800, 0.25), (1700, 0.92), (3600, 0.06)):
            run[:, channel] += share * unit(round_trip(lambda x: band(x, freq, 0.9), source)) * moving(rng, seconds, 1.5, 0.12)
    ripples = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(*np.log((550, 2500)))), rng.uniform(0.0045, 0.0148), rng.uniform(0.25, 0.82)), rng.uniform(0.1, 1) ** 1.8, rng.uniform(-0.9, 0.6)) for _ in range(75 * seconds)]
    fall = air(rng, seconds, 480, 0.5, -2, (0.8, 0.12), (1.5, 0.2), 2400) * np.array([0.45, 1.0])
    wren = [(5.2, robin(rng), 0.8, -0.6), (15.8, nuthatch(rng), 0.45, 0.2), (21.1, robin(rng), 0.6, -0.75)]
    birds = space(place(size, [(at, low(song, 4600), gain, pan) for at, song, gain, pan in wren]) * 0.035, 1.9, 0.5, 0.6, 405)
    drops = space(place(size, drops_of(rng, seconds, (0.35, 1.3))) * 0.09, 1.3, 0.25, 0.6, 406)
    return 0.1 * unit(run) + space(place(size, ripples) * 0.05, 0.6, 0.12, 0.5, 407) + 0.03 * fall + birds + 0.8 * drops


@loop(26, -36)
def amb_crowns(rng):
    """The tops of the pines at sunset: the wind goes through a million needles, a thrush sings good night, a trunk creaks."""
    seconds, size = 26, count(26)
    strength = gusts(rng, seconds, 0.3, 0.38)[:, None]
    sough = air(rng, seconds, 620, 0.55, -2.5, (0.3, 0.3), (0.6, 0.2), 3000) * strength
    needles = air(rng, seconds, 2700, 0.6, -1, (0.4, 0.15), (3.0, 0.25), 5200) * strength**1.6
    birds = space(place(size, [(at, low(song, 3600), gain, pan) for at, song, gain, pan in ((1.6, thrush(rng), 0.8, -0.6), (10.9, thrush(rng), 1.0, -0.55), (19.4, thrush(rng), 0.7, -0.65), (7.4, tit(rng, 2900), 0.3, 0.8), (16.6, robin(rng), 0.35, 0.7))]) * 0.019, 2.0, 0.7, 0.6, 408)
    trunks = [(at, low(creak(rng, long, 14, 48, big), 1500), gain, pan) for at, long, big, gain, pan in ((4.1, 1.1, 0.5, 0.8, 0.5), (13.6, 0.9, 0.62, 0.55, -0.3), (22.7, 1.3, 0.46, 0.7, 0.2))]
    return 0.11 * sough + 0.028 * needles + birds + space(place(size, trunks) * 0.03, 1.0, 0.4, 0.7, 409) + 0.018 * crickets(rng, seconds, 0, 5, (3400, 4300))


# --- the town ----------------------------------------------------------------------------------


def band_stand(rng) -> np.ndarray:
    """Four bars of a brass band two streets away: um-pa, um-pa, and a tune that everybody knows."""
    beat, layers = 0.5, []
    for bar, (root, fifth, chord) in enumerate((("C3", "G2", ("E4", "G4")), ("C3", "G2", ("E4", "G4")), ("G2", "D3", ("D4", "G4")), ("C3", "G2", ("E4", "G4")))):
        for half, bass in enumerate((root, fifth)):
            at = (4 * bar + 2 * half) * beat / 2
            layers.append((at, tuba(rng, note(bass), 0.2), 0.8))
            layers += [(at + beat / 2, posthorn(rng, name, 0.12, 0.5, 0.05), 0.26) for name in chord]
    for at, long, name in ((0, 1, "E5"), (1, 1, "G5"), (2, 1.8, "C5"), (4, 1, "E5"), (5, 1, "D5"), (6, 1.8, "C5"), (8, 1, "D5"), (9, 1, "E5"), (10, 1.8, "G4"), (12, 1, "E5"), (13, 1, "D5"), (14, 1.8, "C5")):
        layers.append((at * beat / 2, posthorn(rng, name, 0.92 * long * beat / 2, 0.6, 0.06), 0.42))
    return unit(low(mix(*layers), 1300))


@loop(28, -35)
def amb_square(rng):
    """Market day: everybody talks, a cart rolls over the cobbles, pigeons fly up, and two streets away a band is playing."""
    seconds, size = 28, count(28)
    people = []
    for k in range(20):
        child = k % 4 == 0
        voice = babble(rng, seconds, rng.uniform(250, 330) if child else rng.uniform(105, 225), rng.uniform(1.15, 1.3) if child else rng.uniform(0.92, 1.1))
        people.append((rng.uniform(0, seconds), voice, rng.uniform(0.2, 1.0), rng.uniform(-0.95, 0.95)))
    fun = [(at, laugh(rng, pitch, big), gain, pan) for at, pitch, big, gain, pan in ((5.4, 310, 1.25, 0.7, 0.6), (15.7, 170, 0.98, 0.6, -0.4), (22.8, 280, 1.2, 0.7, -0.7))]
    crowd = round_trip(lambda x: high(low(x, 2600), 190), space(place(size, people) * 0.045 + place(size, fun) * 0.06, 0.9, 0.5, 0.7, 411))
    music = space(place(size, [(2.0, band_stand(rng), 1.0, 0.35), (17.0, band_stand(rng), 0.85, 0.35)]) * 0.06, 2.2, 0.7, 0.75, 412)
    cart = []
    for k in range(34):
        near = np.sin(np.pi * k / 33)
        cart.append((9.4 + 0.115 * k + rng.uniform(-0.02, 0.02), low(mix((0, boom(140, 80, 0.12, 0.03), 1.0), (0, unit(modal(rng.uniform(260, 380), WOOD, 0.016, 0.12, rng, attack=0.002)), 0.6)), 2400), near**1.4 * rng.uniform(0.5, 1), -0.8 + 1.6 * k / 33))
    wings = [(at + 0.085 * k, feathers(rng, 0.1, (420, 1300), 0.026), 0.9 * 0.88**k, pan + 0.05 * k) for at, pan in ((7.1, -0.5), (20.4, 0.3)) for k in range(9)]
    small = [(at, unit(modal(rng.uniform(1700, 2700), ((1, 1, 1), (2.32, 0.5, 0.6), (4.25, 0.3, 0.4)), 0.07, 0.5, rng)), rng.uniform(0.3, 0.8), pan) for at, pan in ((3.7, 0.6), (13.2, -0.6), (13.4, -0.55), (25.1, 0.2))]
    return 1.2 * crowd + music + space(place(size, cart) * 0.045, 0.7, 0.2, 0.7, 413) + space(place(size, wings) * 0.045, 0.8, 0.25, 0.6, 414) + space(place(size, small) * 0.016, 0.9, 0.4, 0.5, 415)


@loop(28, -37)
def amb_roofs(rng):
    """The blue hour above the town: a church far away, pigeons that go to bed, a weathercock, and the last train."""
    seconds, size = 28, count(28)
    breeze = air(rng, seconds, 420, 0.7, -3, (0.3, 0.4), (0.35, 0.55), 2000)
    town = air(rng, seconds, 170, 0.8, -3.5, (0.4, 0.2), (0.5, 0.25), 700)
    bells = space(place(size, [(at, low(church(rng, name, 3.6), 2300), gain, -0.5) for at, name, gain in ((6.0, "E4", 0.75), (7.5, "A3", 1.0), (20.6, "E4", 0.6), (22.1, "A3", 0.8))]) * 0.024, 2.8, 0.8, 0.7, 416)
    doves = space(place(size, [(at, low(pigeon(rng), 1600), gain, pan) for at, gain, pan in ((2.4, 0.8, 0.5), (3.7, 1.0, 0.5), (12.7, 0.6, -0.7), (17.4, 0.9, 0.55), (18.7, 0.8, 0.5), (25.6, 0.5, -0.7))]) * 0.034, 0.8, 0.3, 0.6, 417)
    cock = [(at, low(squeak(rng, long, (0, a), (0.5 * long, b), (long, a)), 3000), gain, 0.15) for at, long, a, b, gain in ((10.2, 0.45, 1050, 1290, 0.8), (11.0, 0.3, 1130, 1310, 0.5), (23.9, 0.5, 1020, 1250, 0.7))]
    train = [(14.6, low(pipes(rng, 1.3, ("C5", "E5"), curve(1.3, (0, 0), (0.15, 1), (1.0, 0.9), (1.3, 0)), 0.1), 1300), 1.0, 0.8)]
    chimney = space(place(size, embers(rng, seconds, 14, (-0.3,), 0.8)) * 0.02, 0.4, 0.1, 0.6, 418)
    return 0.075 * breeze + 0.045 * town + bells + doves + space(place(size, cock) * 0.012, 1.2, 0.35, 0.6, 419) + space(place(size, train) * 0.016, 2.8, 0.8, 0.8, 420) + chimney


@loop(26, -34)
def amb_station(rng):
    """Rain on the roof of a platform. An engine breathes, the gutter drips, and a train is on its way somewhere else."""
    seconds, size = 26, count(26)
    drops = []
    for _ in range(26 * 26):
        sheet = modal(np.exp(rng.uniform(*np.log((700, 2600)))), ((1, 1, 1), (1.6, 0.5, 0.6), (2.4, 0.3, 0.4)), rng.uniform(0.003, 0.009), 0.05, rng, attack=0.0008)
        drops.append((rng.uniform(0, seconds), sheet, rng.uniform(0.08, 1) ** 3, rng.uniform(-1, 1)))
    gutter = [(0.42 * k + rng.uniform(-0.06, 0.06), drip(rng), rng.uniform(0.3, 1.0), 0.65) for k in range(62)] + drops_of(rng, seconds, (0.7, 2.2))
    engine = []
    for k in range(20):
        puff = 0.55
        breath = band(noise(rng, puff, -1), curve(puff, (0, 700), (0.15, 1000), (puff, 480), shape="exp"), 0.7) * curve(puff, (0, 0), (0.12, 1), (puff, 0))
        engine.append((1.3 * k, unit(breath), 0.8 if k % 2 else 0.55, -0.6))
    length = 9.0
    t = ticks(length)
    away = np.exp(-(((t - 4.2) / 2.0) ** 2))
    train = unit(low(noise(rng, length, -5), 240)) * (0.55 + 0.45 * np.maximum(np.sin(TAU * 2.4 * t), 0) ** 3) * away
    far = [(11.0, train, 1.0, 0.4), (17.8, low(pipes(rng, 1.1, ("C5", "E5", "G5"), curve(1.1, (0, 0), (0.12, 1), (0.85, 0.9), (1.1, 0)), 0.1), 1500), 0.22, 0.6)]
    gong = [(5.6, low(celesta(note("E5"), 1.4, rng, 0.6), 2200), 1.0, 0.1), (6.15, low(celesta(note("C5"), 1.6, rng, 0.7), 2200), 1.0, 0.1)]
    return 0.085 * rain(rng, seconds) + space(place(size, drops) * 0.045, 0.5, 0.15, 0.6, 421) + space(place(size, gutter) * 0.09, 0.8, 0.2, 0.6, 422) + space(place(size, engine) * 0.028, 0.9, 0.25, 0.7, 423) + space(place(size, far) * 0.075, 2.0, 0.5, 0.8, 424) + space(place(size, gong) * 0.016, 2.0, 0.6, 0.6, 425)


# --- the mountains -----------------------------------------------------------------------------


@loop(26, -39)
def amb_snow(rng):
    """Snow swallows nearly everything. Two tits, a branch that lets go, and the ice on the lake, which stretches itself."""
    seconds, size = 26, count(26)
    hush = air(rng, seconds, 380, 0.7, -3.5, (0.25, 0.35), (0.3, 0.55), 1600)
    birds = [(3.2, tit(rng, 3500), 0.7, -0.6), (9.7, phrase(rng, [(0.11 * k, 0.07, (3700, 3750, 3650), 0.6) for k in range(4)]), 0.5, 0.55), (14.9, tit(rng, 3300), 0.55, 0.7), (22.3, phrase(rng, [(0.11 * k, 0.07, (3500, 3560, 3450), 0.6) for k in range(5)]), 0.5, -0.3)]
    slides = []
    for at, pan, gain in ((6.6, 0.4, 0.9), (18.1, -0.5, 0.7)):
        slip = low(noise(rng, 0.9, -2), 900) * curve(0.9, (0, 0), (0.35, 0.5), (0.5, 1), (0.9, 0))
        slides += [(at, unit(slip), 0.6 * gain, pan), (at + 0.55, low(mix((0, boom(95, 48, 0.3, 0.07), 1.0), (0, unit(low(noise(rng, 0.3, -3), 420) * decay(0.3, 0.06, 0.01)), 0.9)), 900), gain, pan)]
    lake = []
    for at, f, pan in ((11.8, 620, -0.2), (12.5, 480, 0.1), (24.4, 560, 0.3)):
        t = ticks(0.8)
        lake.append((at, sine(f * (1 + 3.2 * np.exp(-t / 0.035)), 0.8) * decay(0.8, 0.16, 0.004), rng.uniform(0.6, 1), pan))
    return 0.05 * hush + space(place(size, [(a, low(s, 5200), g, p) for a, s, g, p in birds]) * 0.03, 0.9, 0.2, 0.85, 426) + space(place(size, slides) * 0.034, 0.4, 0.1, 0.9, 427) + space(place(size, [(a, low(s, 1900), g, p) for a, s, g, p in lake]) * 0.0095, 3.0, 1.0, 0.5, 428)


@loop(24, -35)
def amb_peaks(rng):
    """High above the clouds: the wind has nothing in its way, and the rope of the cable car hums."""
    seconds, size = 24, count(24)
    strength = gusts(rng, seconds, 0.35, 0.36)[:, None]
    wind = air(rng, seconds, 430, 0.8, -3, (0.45, 0.6), (0.6, 0.3), 2600) * strength
    howl = air(rng, seconds, 520, 7, -3, (0.45, 0.55), (0.5, 0.6), 2000) * strength**1.5
    hum = np.zeros((size, 2))
    for freq, share in ((note("G2"), 1.0), (note("D3"), 0.6), (note("G3"), 0.42), (note("D4"), 0.14)):
        for channel in range(2):
            hum[:, channel] += share * sine((round(freq * seconds) + 2 * channel - 1) / seconds, seconds, rng.random()) * moving(rng, seconds, 0.5, 0.45)
    rollers = []
    for at, pan in ((3.8, -0.5), (12.9, 0.4), (20.1, -0.3)):
        # A cabin passes a pylon: the wheels go over the saddle one after the other.
        for k in range(6):
            wheel = low(mix((0, unit(modal(260, METAL[:6], 0.03, 0.25, rng, attack=0.002)), 0.7), (0, boom(130, 74, 0.14, 0.035), 0.8)), 1700)
            rollers.append((at + 0.13 * k + rng.uniform(-0.01, 0.01), wheel, 0.5 + 0.5 * np.sin(np.pi * (k + 1) / 7), pan))
    marmot = [(8.7, phrase(rng, [(0, 0.22, (2100, 2350, 2050), 1.0)]), 0.8, 0.7), (17.3, phrase(rng, [(0.3 * k, 0.17, (2000, 2280, 1950), 1.0) for k in range(2)]), 0.5, -0.8)]
    return 0.12 * wind + 0.03 * howl + 0.011 * unit(hum) + space(place(size, rollers) * 0.03, 1.2, 0.35, 0.7, 430) + space(place(size, [(a, low(s, 3400), g, p) for a, s, g, p in marmot]) * 0.0075, 2.6, 0.9, 0.6, 431)


@loop(28, -37)
def amb_aurora(rng):
    """Night on the glacier. The sky makes no sound at all, but the ice below it sings."""
    seconds, size = 28, count(28)
    dark = air(rng, seconds, 260, 0.9, -4, (0.25, 0.4), (0.3, 0.6), 1100)
    glow = np.zeros((size, 2))
    for name, share in (("C3", 0.8), ("G3", 1.0), ("D4", 0.5), ("G4", 0.4), ("A4", 0.2), ("E5", 0.12)):
        for channel in range(2):
            wave = sine((round(note(name) * seconds) + 2 * channel - 1) / seconds, seconds, rng.random())
            glow[:, channel] += share * wave * np.maximum(moving(rng, seconds, 0.22, 0.95), 0) ** 1.5
    songs = []
    for at, name, gain, pan in ((0.8, "G5", 0.6, -0.6), (3.6, "C5", 1.0, 0.4), (6.9, "E5", 0.7, 0.75), (8.1, "D5", 0.5, 0.6), (12.4, "A5", 0.55, -0.4), (15.1, "G4", 1.0, -0.7), (18.6, "C6", 0.4, 0.3), (20.2, "E5", 0.7, -0.1), (24.3, "D5", 0.8, 0.6), (26.0, "G5", 0.5, 0.0)):
        f, long = note(name), 3.0
        t = ticks(long)
        ring = sine(f * (1 + 4.0 * np.exp(-t / 0.028)), long) + 0.18 * sine(2.003 * f, long) + 0.1 * sine(2.76 * f, long) * np.exp(-t / 0.3)
        songs.append((at, unit(ring * np.exp(-t / 0.8) * np.clip(t / 0.02, 0, 1) * np.clip((long - t) / 0.5, 0, 1)), gain, pan))
    frost = []
    for _ in range(70):
        tau = rng.uniform(0.0006, 0.002)
        frost.append((rng.uniform(0, seconds), unit(band(noise(rng, 0.02), rng.uniform(2300, 5200), 1.6) * decay(0.02, tau, 0.0003)), rng.uniform(0.1, 1) ** 2.5, rng.uniform(-0.9, 0.9)))
    return 0.05 * dark + 0.03 * unit(glow) + space(place(size, songs) * 0.016, 3.4, 0.8, 0.35, 432) + space(place(size, frost) * 0.02, 1.4, 0.3, 0.4, 433)


# --- the hunters -------------------------------------------------------------------------------


@loop(26, -35)
def amb_camp(rng):
    """Two fires in the snow, tents that breathe, an owl, and a hunter who sleeps on his back."""
    seconds, size = 26, count(26)
    fire = space(place(size, embers(rng, seconds, 150, (-0.55, 0.6))) * 0.06, 0.4, 0.1, 0.6, 434)
    night = air(rng, seconds, 300, 0.8, -3.5, (0.3, 0.4), (0.35, 0.5), 1300)
    sleep = space(place(size, [(1.2 + 3.7 * k, low(snore(rng, 1.0 + 0.04 * ((k * 3) % 4)), 1900), rng.uniform(0.8, 1.0), 0.25) for k in range(7)]) * 0.032, 0.5, 0.3, 0.75, 435)
    call = owl_call(rng)
    owl = space(place(size, [(6.4, low(call, 1500), 1.0, -0.8), (19.5, low(call, 1300), 0.6, -0.7)]) * 0.014, 2.2, 0.8, 0.7, 436)
    cloth = [(at, flap(rng, weight), gain, pan) for at, weight, gain, pan in ((3.1, 3.5, 0.7, 0.8), (3.35, 2.6, 0.4, 0.8), (10.8, 3.0, 0.6, -0.7), (15.9, 3.8, 0.8, 0.75), (16.2, 2.5, 0.35, 0.75), (23.6, 3.2, 0.6, -0.75))]
    return fire + 0.01 * flames(rng, seconds) + 0.03 * night + sleep + owl + space(place(size, cloth) * 0.05, 0.5, 0.15, 0.7, 437)


@loop(24, -36)
def amb_lodge(rng):
    """The hall of the hunting lodge: three clocks that do not agree, a fire, old boards, and the wind in the chimney."""
    seconds, size = 24, count(24)
    clocks = tick_tock(rng, seconds, 1.0, 330, 1.0, -0.45, 4600) + tick_tock(rng, seconds, 0.6, 560, 0.36, 0.6) + tick_tock(rng, seconds, 0.375, 760, 0.16, 0.15)
    hearth = space(place(size, embers(rng, seconds, 100, (0.35,), 0.85)) * 0.04, 0.7, 0.2, 0.6, 438)
    boards = [(at, low(creak(rng, long, 11, 38, big), 1700), gain, pan) for at, long, big, gain, pan in ((4.7, 0.9, 0.6, 0.8, -0.7), (11.9, 1.2, 0.5, 0.6, 0.1), (19.2, 0.7, 0.75, 0.7, 0.7))]
    chimney = air(rng, seconds, 210, 3.0, -3.5, (0.4, 0.4), (0.4, 0.7), 900)
    return space(place(size, clocks) * 0.055, 1.1, 0.3, 0.6, 439) + hearth + 0.008 * flames(rng, seconds) + space(place(size, boards) * 0.035, 1.3, 0.4, 0.6, 440) + 0.045 * chimney


@loop(28, -36)
def amb_eve(rng):
    """Christmas Eve: all bells of the valley, far away through the snow; a fire basket; and a sledge that is late."""
    seconds, size = 28, count(28)
    hush = air(rng, seconds, 360, 0.7, -3.5, (0.25, 0.3), (0.3, 0.45), 1500)
    peal = []
    for name, first, gap, gain in (("A3", 0.4, 2.15, 1.0), ("D4", 1.3, 1.75, 0.6), ("E4", 0.9, 1.47, 0.55)):
        rings = int(seconds // gap)
        # The wind brings them and takes them away.
        peal += [((first + seconds * k / rings) % seconds, low(church(rng, name, 3.6), 2300), gain * (0.35 + 0.65 * (0.5 - 0.5 * np.cos(TAU * k / rings)) ** 1.2), -0.35) for k in range(rings)]
    fire = space(place(size, embers(rng, seconds, 110, (0.6,))) * 0.045, 0.4, 0.1, 0.7, 441)
    sledge = []
    for k in range(15):
        near = np.sin(np.pi * (k + 0.5) / 15) ** 1.6
        sledge.append((13.6 + 0.36 * k, low(jingle(rng, 18), 5200), 0.9 * near, 0.8 - 1.6 * k / 14))
        sledge.append((13.6 + 0.36 * k, low(leaves(rng, 0.16, 40, (1.4, 1.6), (900, 3200)), 3600), 0.5 * near, 0.8 - 1.6 * k / 14))
    return 0.04 * hush + space(place(size, peal) * 0.035, 2.8, 0.5, 0.75, 442) + fire + 0.007 * flames(rng, seconds) + space(place(size, sledge) * 0.018, 0.9, 0.25, 0.7, 443)


@loop(26, -37)
def amb_hollow(rng):
    """Inside the old oak: a small stove, a clock, paper, and the postmaster, who stamps something every now and then."""
    seconds, size = 26, count(26)
    stove = space(place(size, [(at, low(crack, 3400), gain, pan) for at, crack, gain, pan in embers(rng, seconds, 95, (-0.5,), 0.75)]) * 0.055, 0.5, 0.2, 0.7, 444)
    clock = tick_tock(rng, seconds, 0.65, 400, 0.9, 0.5, 4600)
    papers = [(at, low(leaf(rng, rng.uniform(0.32, 0.55), 130, 0.8, rng.uniform(0.75, 1.0)), 5200), gain, pan) for at, gain, pan in ((1.7, 0.7, 0.2), (5.1, 0.5, 0.3), (8.8, 0.9, 0.1), (12.6, 0.45, -0.2), (16.4, 0.8, 0.25), (20.3, 0.6, 0.2), (23.9, 0.5, 0.35))]
    desk = [(at, low(thump(rng), 1300), gain, 0.25) for at, gain in ((9.7, 0.9), (10.3, 0.7), (17.3, 0.9), (24.8, 0.8))]
    oak = [(at, low(creak(rng, long, 9, 30, big), 1200), gain, pan) for at, long, big, gain, pan in ((3.6, 1.2, 0.42, 0.8, -0.3), (14.2, 1.5, 0.36, 1.0, 0.0), (21.6, 1.0, 0.5, 0.6, 0.6))]
    outside = air(rng, seconds, 190, 0.9, -4, (0.3, 0.3), (0.35, 0.6), 520)
    return stove + 0.009 * flames(rng, seconds) + space(place(size, clock) * 0.03, 0.6, 0.25, 0.7, 445) + space(place(size, papers) * 0.036, 0.5, 0.15, 0.6, 446) + space(place(size, desk) * 0.04, 0.6, 0.25, 0.7, 447) + space(place(size, oak) * 0.03, 0.9, 0.3, 0.7, 448) + 0.05 * outside


# --- how she moves: the game sets how loud they are --------------------------------------------


@loop(10, -27)
def glide_loop(rng):
    """Soft air under the skin between her paws. It gets louder with the speed."""
    seconds = 10
    rush = air(rng, seconds, 680, 0.6, -2, (0.9, 0.25), (1.6, 0.15), 4200)
    skin = np.stack([round_trip(lambda x: band(x, 1050, 0.8), noise(rng, seconds, -1.5)) * (0.5 + 0.5 * np.sin(TAU * np.cumsum(11 + 3 * wander(rng, seconds, 1.0)) / SR + side)) for side in (0, 1.3)], axis=1)
    seam = np.clip(np.minimum(np.arange(count(seconds)), np.arange(count(seconds))[::-1]) / count(0.08), 0, 1)[:, None]
    press = air(rng, seconds, 210, 0.8, -4, (0.8, 0.2), (1.4, 0.2), 420)
    return 0.8 * rush + 0.2 * unit(skin) * seam + 0.35 * press


@loop(4.5, -27)
def climb_loop(rng):
    """Small claws on bark: ten and a half times a second, two paws at a time, as in the pictures."""
    seconds, events = 4.5, []
    for k in range(48):
        for paw_ in range(2):
            at = (k * seconds / 48 + 0.021 * paw_ + rng.uniform(-0.014, 0.014)) % seconds
            wood = unit(modal(rng.uniform(520, 800), WOOD[:4], 0.009, 0.07, rng, attack=0.0012))
            long = rng.uniform(0.028, 0.054)
            scratch = band(noise(rng, long), rng.uniform(1800, 3400), 1.5) * torn(rng, long, 89, 1.4) * curve(long, (0, 0), (0.2 * long, 1), (long, 0))
            chips = gravel(rng, [(rng.uniform(0, long), rng.uniform(0.1, 1) ** 2) for _ in range(5)], (900, 4200), (0.0006, 0.003), 1.4)
            events.append((at, mix((0, wood, 0.16), (0, paw(rng, 0.8), 0.16), (0.002, unit(low(scratch, 6000)), 1.0), (0.002, chips, 0.13)), (1.0 if k % 2 else 0.8) * rng.uniform(0.4, 1), 0))
    return place(count(seconds), events, False)


@loop(14, -27)
def wind_high(rng):
    """The wind where nothing is in its way: thinner and colder than the one of the storm."""
    seconds = 14
    strength = (0.55 + 0.45 * gusts(rng, seconds, 0.5, 0.2))[:, None]
    rush = air(rng, seconds, 820, 0.6, -2, (0.6, 0.5), (0.9, 0.25), 5200)
    howl = air(rng, seconds, 610, 9, -2.5, (0.6, 0.5), (0.6, 0.6), 3000)
    whistle = air(rng, seconds, 1250, 18, -2, (0.5, 0.35), (0.4, 0.9), 4200)
    press = air(rng, seconds, 120, 0.8, -4, (0.9, 0.2), (1.8, 0.3), 260)
    return (0.75 * rush + 0.24 * howl + 0.08 * whistle) * strength + 0.3 * press


# --- what carries her, and what comes from behind ----------------------------------------------


@loop(6.4, -21)
def chase_post(rng):
    """Something as large as a house rolls behind her: a cheese, a snowball. A little faster or slower, it is another thing."""
    seconds, size = 6.4, count(6.4)
    turns = 8 / seconds
    bumps = lumps(rng, seconds, turns, 5, 0.0)
    out = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -3)
        for freq, q, share, rate in ((58, 0.9, 1.0, 2.0), (125, 0.8, 0.9, 3.5), (290, 0.8, 0.6, 6), (720, 0.8, 0.3, 10)):
            out[:, channel] += share * unit(round_trip(lambda x: band(x, freq, q), source * moving(rng, seconds, rate, 0.35)))
        out[:, channel] *= 0.55 + 0.75 * bumps
    knocks = []
    for turn in range(8):
        for corner, gain in ((0.0, 1.0), (0.31, 0.55), (0.62, 0.75)):
            thud = mix((0, boom(104, 48, 0.35, 0.08, 0.03), 1.0), (0, unit(modal(rng.uniform(120, 165), WOOD, 0.04, 0.35, rng, attack=0.003)), 0.5), (0, unit(low(noise(rng, 0.16, -2), 900) * decay(0.16, 0.03, 0.002)), 0.45))
            knocks.append(((turn + corner) / turns + rng.uniform(-0.015, 0.015), thud, gain * rng.uniform(0.75, 1), rng.uniform(-0.3, 0.3)))
    crumbs = [(rng.uniform(0, seconds), low(mix((0, hazelnut(rng, rng.uniform(420, 900)), 1.0), (0, paw(rng, 1.0), 0.6)), 2600), rng.uniform(0.1, 1) ** 2, rng.uniform(-0.8, 0.8)) for _ in range(46)]
    return 0.3 * unit(out) + space(place(size, knocks) * 0.26, 0.8, 0.15, 0.75, 449) + space(place(size, crumbs) * 0.07, 0.6, 0.15, 0.6, 450)


@loop(6, -25)
def sledge_loop(rng):
    """Two runners on hard snow, boards that rattle, and a few small bells."""
    seconds, size = 6, count(6)
    hiss = air(rng, seconds, 2300, 0.55, -1, (1.5, 0.25), (4, 0.25), 5600)
    groan = air(rng, seconds, 330, 0.9, -3, (1.2, 0.3), (5, 0.4), 900)
    boards = [(rng.uniform(0, seconds), low(unit(modal(rng.uniform(210, 340), WOOD, 0.018, 0.14, rng, attack=0.002)), 2200), rng.uniform(0.15, 1) ** 1.6, rng.uniform(-0.4, 0.4)) for _ in range(42)]
    crust = [(rng.uniform(0, seconds), low(leaves(rng, 0.06, 12, (1.3, 2.0), (1100, 3600)), 4600), rng.uniform(0.2, 1), rng.uniform(-0.7, 0.7)) for _ in range(26)]
    bells = [(0.5 * k + rng.uniform(-0.02, 0.02), jingle(rng, 16), 0.8 if k % 2 else 0.55, 0.2) for k in range(12)]
    return 0.34 * hiss + 0.3 * groan + space(place(size, boards) * 0.13, 0.3, 0.1, 0.6, 451) + space(place(size, crust) * 0.09, 0.2, 0.05, 0.6, 452) + space(place(size, bells) * 0.03, 0.5, 0.15, 0.5, 453)


@loop(7.2, -23)
def train_loop(rng):
    """On the roof of the mail train: wind, wheels over the gaps of the rails, and couplings that talk to each other."""
    seconds, size = 7.2, count(7.2)
    rumble = air(rng, seconds, 130, 0.8, -3.5, (1.5, 0.2), (3, 0.3), 420)
    roar = air(rng, seconds, 820, 0.7, -2.5, (1.2, 0.25), (12, 0.4), 1900)
    wind = air(rng, seconds, 1500, 0.6, -2, (0.9, 0.35), (1.6, 0.25), 5200)
    rails = []
    for car in range(12):
        for wheel, gain in ((0.0, 0.85), (0.127, 1.0), (0.3, 0.42), (0.427, 0.55)):
            joint = rail_joint(rng)
            rails.append((0.6 * car + wheel + rng.uniform(-0.005, 0.005), joint, gain * rng.uniform(0.85, 1), 0.12 if car % 2 else -0.12))
    chains = [(rng.uniform(0, seconds), low(unit(modal(rng.uniform(700, 1300), METAL[:6], 0.025, 0.2, rng)), 3200), rng.uniform(0.1, 0.7) ** 1.5, rng.uniform(-0.6, 0.6)) for _ in range(14)]
    return 0.26 * rumble + 0.12 * roar + 0.1 * wind + space(place(size, rails) * 0.36, 0.5, 0.1, 0.7, 454) + space(place(size, chains) * 0.05, 0.5, 0.15, 0.6, 455)


@loop(3.1, -23)
def cow_loop(rng):
    """Stračena at full gallop with somebody on her back: eight leaps, each of them four hooves in the snow, and a bell that would rather be in the barn."""
    seconds, size = 3.1, count(3.1)
    leap, events, bells = seconds / 8, [], []
    for k in range(8):
        # As in the pictures: two feet nearly together, half a leap later the other two.
        for after, weight, pan in ((0.0, 0.8, -0.2), (0.043, 0.95, 0.2), (0.174, 1.0, -0.2), (0.217, 0.75, 0.2)):
            thud = mix((0, boom(150 * rng.uniform(0.94, 1.06), 74, 0.2, 0.036, 0.02), 0.8), (0, unit(low(noise(rng, 0.12, -2), 900) * decay(0.12, 0.02, 0.003)), 0.75), (0, unit(modal(rng.uniform(250, 340), WOOD[:4], 0.013, 0.1, rng, attack=0.0025)), 0.5))
            crust = [(0.09 * j / 40 + rng.uniform(0, 0.002), (0.3 + 0.7 * np.sin(np.pi * j / 40)) * rng.uniform(0.3, 1)) for j in range(40)]
            snow = low(gravel(rng, crust, (800, 3200), (0.0008, 0.003), 1.4), 4200)
            events.append((k * leap + after + rng.uniform(-0.006, 0.006), mix((0, thud, 1.0), (0.004, snow, 0.6)), weight * rng.uniform(0.85, 1), pan))
        clank = modal(545 * rng.uniform(0.99, 1.01), ((1, 1, 1), (1.48, 0.8, 0.8), (2.3, 0.35, 0.5), (3.6, 0.2, 0.35)), 0.055, 0.35, rng, attack=0.002)
        bells += [(k * leap + 0.06, unit(low(clank, 3600)), rng.uniform(0.6, 1), 0.1), (k * leap + 0.23, unit(low(clank, 2600)), rng.uniform(0.2, 0.5), 0.1)]
        if k % 2:
            puff = noise(rng, 0.2, -1.5)
            events.append((k * leap + 0.1, unit((band(puff, 620, 1.6) + 0.5 * band(puff, 1500, 1.8)) * curve(0.2, (0, 0), (0.05, 1), (0.2, 0))), 0.3, 0.0))
    return space(place(size, events) * 0.3, 0.4, 0.08, 0.75, 460) + space(place(size, bells) * 0.13, 0.5, 0.12, 0.6, 461)


@loop(2.288, -25)
def dog_loop(rng):
    """Buřt runs through the house with her on his back: short legs, long claws on the floor, and he has never been so happy."""
    seconds, size = 2.288, count(2.288)
    leap, events, tag = seconds / 8, [], []
    for k in range(8):
        for after, weight, pan in ((0.0, 0.85, -0.15), (0.02, 1.0, 0.15), (0.143, 0.9, -0.15), (0.166, 0.75, 0.15)):
            board = unit(modal(rng.uniform(250, 350), WOOD, 0.016, 0.13, rng, attack=0.0018))
            claws = [(rng.uniform(0, 0.012), tick(rng, 0.003, rng.uniform(2300, 3700)), rng.uniform(0.08, 0.2)) for _ in range(4)]
            events.append((k * leap + after + rng.uniform(-0.004, 0.004), mix((0, paw(rng, 1.4), 0.7), (0, board, 0.55), *claws), weight * rng.uniform(0.85, 1), pan))
        events.append((k * leap + 0.05, pant(rng, False), 0.34 * rng.uniform(0.85, 1), 0.0))
        events.append((k * leap + 0.18, pant(rng, True), 0.4, 0.0))
        tag.append((k * leap + 0.155, unit(low(modal(rng.uniform(2100, 2500), METAL[:4], 0.03, 0.2, rng, attack=0.001), 5200)), rng.uniform(0.4, 1), 0.05))
    return space(place(size, events) * 0.3, 0.45, 0.12, 0.65, 462) + space(place(size, tag) * 0.022, 0.4, 0.1, 0.55, 463)


@loop(2.4, -24)
def hunter_loop(rng):
    """Nimrod runs after her in his socks: heavy, soft, always a little too late, and out of breath."""
    size, events = count(2.4), []
    for k in range(12):
        sock = unit(low(noise(rng, 0.16, -2), 700) * decay(0.16, 0.026, 0.005))
        events.append((0.2 * k + rng.uniform(-0.008, 0.008), mix((0, boom(136 if k % 2 else 126, 66, 0.24, 0.042, 0.03), 0.8), (0, sock, 0.9), (0.004, unit(modal(rng.uniform(190, 260), WOOD, 0.024, 0.2, rng, attack=0.005)), 0.6)), (1.0 if k % 2 else 0.88) * rng.uniform(0.9, 1), 0.2 if k % 2 else -0.2))
    for at in (0.55, 1.75):
        events.append((at, unit(low(creak(rng, 0.24, 60, 110, 0.62), 1700)), 0.34, rng.uniform(-0.3, 0.3)))
    # Hah - huh, hah - huh.
    for k in range(6):
        air_ = noise(rng, 0.26, -1.6)
        out = k % 2 == 0
        events.append((0.4 * k + 0.06, unit((band(air_, 560 if out else 800, 2.2) + 0.6 * band(air_, 1250 if out else 1750, 2.4)) * curve(0.26, (0, 0), (0.09, 1), (0.26, 0)) ** 1.5), 0.5 if out else 0.26, 0.0))
    return space(place(size, events) * 0.3, 0.5, 0.12, 0.7, 464)


@loop(8, -25)
def engine_loop(rng):
    """The engine house of the cable car. The big cog wheel needs two seconds for one turn, the belt slaps every time its seam passes, and the piston sighs."""
    seconds, size = 8, count(8)
    t = np.arange(size) / SR
    rumble = air(rng, seconds, 105, 0.8, -3.5, (1, 0.12), (3, 0.2), 340)
    belt = air(rng, seconds, 760, 0.7, -2.5, (0.75, 0.2), (2, 0.3), 1900) * (0.6 + 0.4 * np.sin(TAU * t))[:, None]
    # Teeth that glide over teeth: nine for every second, and none is like the other.
    tooth, strength = (9 * t) % 1, rng.uniform(0.45, 1, 72)
    bite = np.minimum(tooth / 0.1, 1) * (1 - tooth) ** 1.8 * strength[(9 * t).astype(int) % 72]
    grind = air(rng, seconds, 540, 1.1, -1.5, (1, 0.1), (2, 0.2), 2400) * bite[:, None]
    cogs, straps, steam = [], [], []
    for k in range(24):
        # Six pins for a turn. One of them has been there since the emperor, and it knocks.
        old = k % 6 == 0
        iron = unit(modal(rng.uniform(330, 372) * (0.8 if old else 1), METAL[:7], 0.03, 0.3, rng, attack=0.0025))
        clack = [(j * 0.03 + rng.uniform(0, 0.004), unit(modal(rng.uniform(380, 520), WOOD, 0.01, 0.09, rng, attack=0.0015)), share) for j, share in ((0, 0.5), (1, 0.4))]
        cogs.append((k / 3 + rng.uniform(-0.008, 0.008), low(mix((0, iron, 1.0), *clack, (0, boom(124, 78, 0.12, 0.022, 0.03), 0.4 if old else 0.1)), 3000), (1.0 if old else 0.55) * rng.uniform(0.85, 1), -0.3))
        # The small wheel that it drives has three teeth for each of its own.
        cogs += [(k / 3 + j / 9 + rng.uniform(-0.005, 0.005), unit(low(modal(rng.uniform(820, 1050), METAL[:5], 0.012, 0.1, rng, attack=0.0015), 3400)), rng.uniform(0.3, 0.55), 0.05) for j in range(3)]
    for k in range(8):
        slap = mix((0, unit(low(noise(rng, 0.14, -2), 1100) * decay(0.14, 0.024, 0.003)), 0.8), (0, low(flap(rng, 1.5), 1700), 0.25), (0.002, unit(modal(rng.uniform(300, 360), WOOD[:4], 0.012, 0.1, rng, attack=0.002)), 0.35))
        straps.append((k + 0.17 + rng.uniform(-0.012, 0.012), slap, rng.uniform(0.75, 1) * (1 if k % 2 else 0.8), 0.4))
    for k in range(4):
        puff = noise(rng, 0.75, -1.5)
        steam.append((2 * k + 0.68 + rng.uniform(-0.02, 0.02), unit((band(puff, curve(0.75, (0, 620), (0.12, 980), (0.75, 480), shape="exp"), 0.9) + 0.3 * band(puff, 2300, 0.7)) * curve(0.75, (0, 0), (0.05, 1), (0.22, 0.5), (0.75, 0)) ** 1.3), rng.uniform(0.8, 1), 0.15))
        hiss = noise(rng, 0.5)
        steam.append((2 * k + 1.62 + rng.uniform(-0.03, 0.03), unit(low(band(hiss, 2900, 0.7), 5200) * curve(0.5, (0, 0), (0.12, 1), (0.5, 0)) ** 1.5), rng.uniform(0.2, 0.34), 0.3))
    axle = [(at, unit(low(creak(rng, 0.7, 24, 58, 0.55), 1300)), gain, -0.3) for at, gain in ((1.1, 0.7), (5.15, 1.0))]
    machine = space(place(size, cogs) * 0.26, 0.9, 0.16, 0.65, 465) + space(place(size, straps) * 0.22, 0.8, 0.15, 0.65, 466) + space(low(place(size, steam), 5600) * 0.23, 1.1, 0.2, 0.6, 467)
    return 0.11 * rumble + 0.08 * belt + 0.17 * grind + machine + space(place(size, axle) * 0.06, 0.9, 0.2, 0.6, 468)


@loop(12, -30)
def rain_loop(rng):
    """Rain as such: on stone, on leaves, on an umbrella."""
    return space(0.3 * rain(rng, 12, 190, 5), 0.35, 0.08, 0.6, 456)


@loop(14, -31)
def campfire_loop(rng):
    """One fire, very near."""
    seconds, size = 14, count(14)
    sigh = [(at, unit(band(noise(rng, 0.5, -1), curve(0.5, (0, 1500), (0.5, 700), shape="exp"), 0.8) * curve(0.5, (0, 0), (0.08, 1), (0.5, 0))), gain, pan) for at, gain, pan in ((2.9, 0.8, -0.2), (8.2, 0.5, 0.3), (11.7, 0.7, 0.0))]
    return space(place(size, embers(rng, seconds, 72, (-0.25, 0.0, 0.3))) * 0.16, 0.25, 0.06, 0.7, 458) + 0.018 * flames(rng, seconds) + space(place(size, sigh) * 0.014, 0.3, 0.06, 0.6, 459)

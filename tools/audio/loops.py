"""Ambiences and other endless sounds. Everything is computed on a circle, so there is no seam.

    python tools\\audio\\loops.py [id ...]

Noise comes from periodic spectra, movements are periodic, single events and reverberation wrap
around the end. MP3 files carry a little of the circle before loopStart and after loopEnd, because
an encoder needs run-in and players differ in how they cut it.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from parts import creak, kvak, mosquito, rolling, splash
from sfx_library import book, flap, leaf
from synth import (
    CRYSTAL, METAL, SR, STONE, TAU, WOOD, _blep_saw, _room, band, bubble, celesta, count, curve, db,
    decay, high, loudness, low, mix, modal, noise, note, penta, pulse, rng_for, sine, ticks, unit,
    vowel, wander,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "audio"
LEAD, TAIL = 0.25, 0.5

LOOPS: dict[str, tuple] = {}


def loop(seconds: float, level: float, kind: str = "mp3"):
    """`level` is the loudness in the game in LUFS."""

    def register(build):
        LOOPS[build.__name__] = (build, seconds, level, kind)
        return build

    return register


# --- working on a circle -----------------------------------------------------------------------


def round_trip(process, *signals):
    """Runs a filter over two laps and keeps the second one: the start state is the end state."""
    size = len(signals[0])
    laps = [np.concatenate([s, s]) if isinstance(s, np.ndarray) else s for s in signals]
    return process(*laps)[size:]


def place(size: int, events, stereo: bool = True) -> np.ndarray:
    """Events are (seconds, sound, gain, pan from -1 to 1); they wrap around the end."""
    out = np.zeros((size, 2))
    for at, sound, gain, pan in events:
        index = (count(at) + np.arange(len(sound))) % size
        angle = (pan + 1) * np.pi / 4
        for channel, share in enumerate((np.cos(angle), np.sin(angle))):
            np.add.at(out[:, channel], index, sound * gain * share * 1.414)
    return out if stereo else out.mean(axis=1)


def space(x: np.ndarray, seconds: float, wet: float, damping: float = 0.5, seed: int = 5) -> np.ndarray:
    """Circular reverberation."""
    size = len(x)
    room = _room(seconds, damping, 0.012, seed, True)
    wrapped = np.zeros((size, 2))
    np.add.at(wrapped, np.arange(len(room)) % size, room)
    tail = np.fft.irfft(np.fft.rfft(x, axis=0) * np.fft.rfft(wrapped, axis=0), size, axis=0)
    return x + wet * 2.2 * tail


def wide(rng, seconds: float, slope: float, shared: float = 0.35) -> np.ndarray:
    """Stereo noise: partly common, partly different for each ear."""
    middle = noise(rng, seconds, slope)
    sides = [noise(rng, seconds, slope) for _ in range(2)]
    return np.stack([shared * middle + (1 - shared) * side for side in sides], axis=1)


def moving(rng, seconds: float, rate: float, depth: float) -> np.ndarray:
    """A slow periodic factor around 1."""
    return 1 + depth * wander(rng, seconds, rate)


def crickets(rng, seconds: float, near: int, far: int, carrier=(4000, 5200), trill: float = 0.0) -> np.ndarray:
    """A summer night: a few crickets close by, many far away, perhaps a thin steady trill."""
    size = count(seconds)
    events = []
    for index in range(near + far):
        distant = index >= near
        pitch = rng.uniform(*carrier)
        chirps = int(round(rng.uniform(2.0, 3.5) * seconds))
        pulses = int(rng.integers(3, 5))
        gap = rng.uniform(0.026, 0.036)
        length = gap * rng.uniform(0.5, 0.62)
        gain = rng.uniform(0.1, 0.26) if distant else rng.uniform(0.6, 1.0)
        pan = rng.uniform(-0.95, 0.95) if distant else (-0.65, 0.6, 0.1)[index % 3]
        t = ticks(length)
        for chirp in range(chirps):
            start = (chirp + rng.uniform(-0.05, 0.05)) * seconds / chirps
            for step in range(pulses):
                f = pitch * (1 - 0.02 * t / length + rng.normal(0, 0.001))
                body = np.sin(TAU * np.cumsum(f) / SR) * np.sin(np.pi * np.minimum(t / length, 1)) ** 0.7
                events.append(((start + step * gap) % seconds, body, gain * (0.55 + 0.45 * step / (pulses - 1)), pan))
    out = place(size, events)
    for pan in (-0.8, 0.0, 0.8) if trill else ():
        rate, pitch = round(rng.uniform(42, 55) * seconds) / seconds, round(rng.uniform(2700, 3300) * seconds) / seconds
        beat = np.maximum(sine(rate, seconds, rng.random()), 0) ** 1.2 * moving(rng, seconds, 0.4, 0.4)
        out += trill * place(size, [(0, sine(pitch, seconds) * beat, 1.0, pan)])
    return unit(space(out, 0.9, 0.13, 0.4, 212))


def drip(rng) -> np.ndarray:
    """A falling drop: the tick of the impact, then two to four bubbles of different size."""
    freq = np.exp(rng.uniform(np.log(900), np.log(2600)))
    layers = [(0, unit(band(noise(rng, 0.02), 5200, 0.8) * decay(0.02, 0.0025, 0.0003)), 0.35)]
    at = 0.006
    for index in range(int(rng.integers(2, 5))):
        layers.append((at, bubble(freq * rng.uniform(0.6, 1.25), rng.uniform(0.006, 0.016), rng.uniform(0.2, 0.9)), rng.uniform(0.4, 1) * 0.75**index))
        at += rng.uniform(0.012, 0.045)
    return mix(*layers)


# --- ambiences ---------------------------------------------------------------------------------


@loop(20, -36)
def amb_cave(rng):
    seconds, size = 20, count(20)
    air = wide(rng, seconds, -4.5)
    drone = np.zeros((size, 2))
    for freq, share in ((note("C2"), 1.0), (note("G2"), 0.8), (note("C3"), 0.55), (note("E3"), 0.22), (note("G3"), 0.25)):
        for channel in range(2):
            source = air[:, channel] * moving(rng, seconds, 0.35, 0.75)
            drone[:, channel] += share * unit(round_trip(lambda x: band(band(x, freq, 16), freq, 10), source))
    breath = np.stack([
        round_trip(lambda x, f: band(x, f, 0.8), air[:, c], 420 * moving(rng, seconds, 0.3, 0.35)) for c in range(2)
    ], axis=1) * moving(rng, seconds, 0.25, 0.5)[:, None]
    drops, at = [], 0.4
    while at < seconds - 0.3:
        drops.append((at, drip(rng), rng.uniform(0.2, 1.0) ** 1.5, rng.uniform(-0.9, 0.9)))
        at += rng.uniform(0.35, 1.3)
    glints = [(rng.uniform(0, seconds), modal(penta(int(rng.integers(6, 13))), CRYSTAL[:4], 0.5, 2.2, rng, attack=0.02), rng.uniform(0.3, 1), rng.uniform(-0.8, 0.8)) for _ in range(2)]
    wetness = space(place(size, drops) * 0.42, 1.4, 0.13, 0.5, 201)
    glow = space(place(size, glints) * 0.012, 2.4, 0.5, 0.3, 202)
    return 0.05 * drone + 0.12 * unit(breath) + wetness + glow


@loop(24, -35)
def amb_pond(rng):
    seconds, size = 24, count(24)
    night = 0.10 * crickets(rng, seconds, 3, 8, (3900, 5000), 0.1)
    water = np.stack([
        round_trip(lambda x, f: band(x, f, 0.9), noise(rng, seconds, -3), 430 * moving(rng, seconds, 1.1, 0.4)) * moving(rng, seconds, 0.9, 0.7)
        for _ in range(2)
    ], axis=1)
    laps = []
    for _ in range(34):
        at = rng.uniform(0, seconds)
        for _ in range(int(rng.integers(1, 4))):
            laps.append((at + rng.uniform(0, 0.25), bubble(rng.uniform(260, 780), rng.uniform(0.015, 0.04), rng.uniform(0.3, 1.0)), rng.uniform(0.15, 0.7), rng.uniform(-0.8, 0.8)))
    frogs = []
    for start, pan, scale, far in (
        (1.2, -0.55, 1.15, 0.8), (2.1, 0.6, 0.95, 1.0), (6.3, 0.15, 1.35, 0.45), (9.4, -0.7, 1.0, 0.8), (10.2, 0.45, 1.2, 0.6),
        (13.8, 0.75, 0.95, 1.0), (17.0, -0.25, 1.25, 0.5), (20.3, -0.6, 1.1, 0.8), (21.4, 0.5, 0.98, 0.9),
    ):
        for repeat in range(int(rng.integers(2, 4))):
            frogs.append((start + repeat * rng.uniform(0.85, 1.0), low(kvak(rng, scale), 3200), far * rng.uniform(0.7, 1.0), pan))
    chorus = space(place(size, frogs) * 0.085, 0.9, 0.2, 0.6, 203)
    return night + 0.045 * unit(water) + space(place(size, laps) * 0.05, 0.6, 0.2, 0.5, 204) + chorus


@loop(28, -37)
def amb_town(rng):
    seconds, size = 28, count(28)
    breeze = np.stack([
        round_trip(lambda x, f: low(band(x, f, 0.7), 1800), noise(rng, seconds, -3), 380 * moving(rng, seconds, 0.35, 0.45)) * moving(rng, seconds, 0.3, 0.6)
        for _ in range(2)
    ], axis=1)
    hum = np.zeros((size, 2))
    for freq, share in ((note("C3"), 1.0), (note("G3"), 0.6), (note("E4"), 0.22), (note("C4"), 0.35)):
        cycles = round(freq * seconds)
        for channel in range(2):
            wave = sine((cycles + (channel * 2 - 1)) / seconds, seconds, rng.random())
            hum[:, channel] += share * wave * moving(rng, seconds, 0.25, 0.5)

    def bark(size_of_dog: float):
        length = 0.19
        f = curve(length, (0, 330), (0.05, 520), (length, 250), shape="exp") * size_of_dog
        voice = pulse(f, length, 0.3) + 0.9 * noise(rng, length)
        mouth = vowel(voice, "a", 0.95 * size_of_dog)
        return unit(mouth * curve(length, (0, 0), (0.012, 1), (0.09, 0.7), (length, 0)))

    def toll(name: str):
        partials = ((0.5, 0.2, 2.0), (1, 1, 1.8), (1.19, 0.5, 1.3), (1.5, 0.3, 1.0), (2, 0.7, 1.0), (2.7, 0.2, 0.5), (4.1, 0.15, 0.3))
        return unit(low(modal(note(name), partials, 1.0, 5.0, rng, attack=0.012, detune=0.001), 1500))

    dog = [(at, low(bark(s), 1500), g, 0.65) for at, s, g in ((5.1, 1.0, 1.0), (5.42, 1.03, 0.85), (6.1, 0.97, 0.9), (17.6, 1.0, 0.8), (17.95, 1.02, 0.9), (18.25, 1.0, 0.7))]
    answer = [(at, low(bark(1.45), 1300), g, -0.8) for at, g in ((7.4, 0.5), (7.7, 0.45), (19.6, 0.4))]
    clock = [(11.5 + 1.15 * k, toll(n), g, -0.35) for k, (n, g) in enumerate((("G4", 0.8), ("C4", 1.0)))]
    tickers = [(k * 1.0, unit(low(modal(640 if k % 2 else 760, ((1, 1, 1), (2.7, 0.5, 0.5)), 0.012, 0.08, rng), 1600)), 0.5, -0.35) for k in range(seconds)]
    far = space(place(size, dog + answer) * 0.05, 1.6, 0.6, 0.7, 205)
    bells = space(place(size, clock) * 0.075, 2.4, 0.6, 0.7, 206)
    house = space(place(size, tickers) * 0.014, 0.9, 0.5, 0.6, 207)
    insects = 0.02 * crickets(rng, seconds, 1, 6)
    return 0.10 * unit(breeze) + 0.016 * unit(hum) + 1.5 * far + 1.2 * bells + 1.6 * house + insects


@loop(24, -32)
def amb_storm(rng):
    seconds, size = 24, count(24)
    wind = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -3)
        gusts = moving(rng, seconds, 0.45, 0.65)
        path = 330 * 2 ** (0.9 * wander(rng, seconds, 0.4))
        howl = round_trip(lambda x, f: band(x, f, 7), source, path) * np.maximum(gusts, 0) ** 1.7
        rush = round_trip(lambda x, f: band(x, f, 0.7), source, path * 1.5) * gusts
        wind[:, channel] = 0.55 * unit(howl) + 0.75 * unit(rush)
    rain = np.stack([
        round_trip(lambda x: band(high(x, 1500), 4200, 0.6), noise(rng, seconds)) * moving(rng, seconds, 0.6, 0.3) for _ in range(2)
    ], axis=1)
    patter = []
    for _ in range(420):
        freq = rng.uniform(1100, 4200)
        patter.append((rng.uniform(0, seconds), modal(freq, ((1, 1, 1), (1.7, 0.5, 0.6)), 0.005, 0.04, rng), rng.uniform(0.1, 1) ** 2, rng.uniform(-1, 1)))
    rolls = []
    for start, pan, power in ((3.0, -0.4, 1.0), (13.2, 0.5, 0.8)):
        length = 5.0
        level = sum(g * np.exp(-((ticks(length) - m) ** 2) / (2 * w * w)) for m, w, g in ((0.7, 0.3, 0.7), (1.5, 0.35, 1.0), (2.4, 0.45, 0.6), (3.3, 0.5, 0.35)))
        rolls.append((start, unit(low(noise(rng, length, -6), 170) * level * np.clip(ticks(length) * 3, 0, 1) * np.clip((length - ticks(length)) * 1.5, 0, 1)), power, pan))
    return 0.34 * unit(wind) + 0.075 * unit(rain) + space(place(size, patter) * 0.05, 0.3, 0.1, 0.5, 208) + space(place(size, rolls) * 0.3, 2.5, 0.3, 0.9, 209)


@loop(24, -38)
def amb_night(rng):
    seconds, size = 24, count(24)
    insects = 0.13 * crickets(rng, seconds, 3, 9, (3900, 5100), 0.12)
    wind = np.stack([
        round_trip(lambda x, f: low(band(x, f, 0.8), 1500), noise(rng, seconds, -3), 330 * moving(rng, seconds, 0.3, 0.5)) * moving(rng, seconds, 0.28, 0.65)
        for _ in range(2)
    ], axis=1)
    leaves = np.stack([
        round_trip(lambda x: band(x, 3000, 0.6), noise(rng, seconds)) * np.maximum(moving(rng, seconds, 0.35, 0.9), 0) ** 2 * moving(rng, seconds, 9, 0.35)
        for _ in range(2)
    ], axis=1)
    return insects + 0.055 * unit(wind) + 0.007 * unit(leaves)


@loop(12, -26)
def waterfall(rng):
    seconds, size = 12, count(12)
    out = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -2)
        for freq, q, share, rate in ((95, 0.8, 0.9, 1.5), (260, 0.8, 0.8, 2.5), (700, 0.8, 0.75, 4), (1700, 0.8, 0.6, 6), (4200, 0.7, 0.42, 8), (8500, 0.7, 0.2, 9)):
            out[:, channel] += share * unit(round_trip(lambda x: band(x, freq, q), source * moving(rng, seconds, rate, 0.32)))
    foam = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(np.log(300), np.log(1900))), rng.uniform(0.006, 0.022), rng.uniform(0.2, 0.9)), rng.uniform(0.1, 1) ** 2, rng.uniform(-0.9, 0.9)) for _ in range(500)]
    return 0.3 * unit(out) + space(place(size, foam) * 0.07, 0.7, 0.2, 0.5, 211)


def drops_of(rng, seconds: float, gap: tuple[float, float]) -> list:
    """Single drops that fall here and there."""
    out, at = [], rng.uniform(0.2, 0.8)
    while at < seconds - 0.3:
        out.append((at, drip(rng), rng.uniform(0.2, 1.0) ** 1.5, rng.uniform(-0.9, 0.9)))
        at += rng.uniform(*gap)
    return out


@loop(24, -36)
def amb_mine(rng):
    seconds, size = 24, count(24)
    air = wide(rng, seconds, -4)
    draft = np.stack([
        round_trip(lambda x, f: band(x, f, 2.2), air[:, c], 210 * 2 ** (0.5 * wander(rng, seconds, 0.3))) * moving(rng, seconds, 0.3, 0.5) for c in range(2)
    ], axis=1)
    deep = np.stack([round_trip(lambda x: band(x, note("A1"), 6), air[:, c]) * moving(rng, seconds, 0.25, 0.6) for c in range(2)], axis=1)

    def pick(pitch: float) -> np.ndarray:
        # Iron on stone, far down in another gallery: a dull crack, chips, hardly any ring.
        iron = unit(modal(760 * pitch, METAL, 0.016, 0.16, rng))
        chips = [(0.03 + rng.exponential(0.05), unit(band(noise(rng, 0.02), rng.uniform(900, 2600), 1.5) * decay(0.02, 0.003, 0.0003)), rng.uniform(0.05, 0.25)) for _ in range(9)]
        return low(mix((0, iron, 0.55), (0, unit(band(noise(rng, 0.09), 1300 * pitch, 0.6) * decay(0.09, 0.013, 0.0006)), 1.0), (0, unit(modal(190, STONE, 0.02, 0.15, rng, attack=0.002)), 0.5), *chips), 3000)

    knocks = []
    for start, pan, far, pitch, times in ((1.3, -0.6, 0.8, 1.0, 4), (7.9, 0.7, 0.55, 0.86, 3), (13.4, -0.35, 1.0, 1.08, 5), (19.6, 0.5, 0.65, 0.94, 3)):
        for k in range(times):
            knocks.append((start + 0.62 * k + rng.uniform(-0.03, 0.03), pick(pitch * rng.uniform(0.985, 1.015)), far * rng.uniform(0.75, 1.0), pan))
    beams = [(at, creak(rng, length, 14, 46, big), gain, pan) for at, length, big, gain, pan in ((4.9, 1.3, 0.8, 1.0, 0.45), (11.2, 0.8, 1.15, 0.6, -0.7), (17.3, 1.6, 0.7, 0.85, -0.2), (22.6, 0.7, 1.0, 0.5, 0.75))]
    # Once a cart rolls by behind the wall, with a wheel that wants oil.
    length = 4.2
    path = curve(length, (0, 0), (2.0, 1), (length, 0))
    cart = unit(low(noise(rng, length, -5), 260) * (0.6 + 0.4 * np.maximum(np.sin(TAU * 7.4 * ticks(length)), 0) ** 3)) * path
    squeal = unit(creak(rng, length, 60, 130, 1.5) * np.maximum(np.sin(TAU * 1.9 * ticks(length)), 0) ** 4) * path
    wetness = space(place(size, drops_of(rng, seconds, (0.8, 2.6))) * 0.17, 0.7, 0.1, 0.7, 221)
    far = space(place(size, knocks) * 0.17, 1.6, 0.5, 0.7, 222)
    wood = space(place(size, beams) * 0.1, 1.0, 0.35, 0.6, 223)
    rolling = space(place(size, [(8.8, cart, 0.12, 0.3), (8.8, squeal, 0.05, 0.3)]), 1.4, 0.5, 0.7, 224)
    return 0.10 * unit(draft) + 0.05 * unit(deep) + wetness + far + wood + rolling


@loop(24, -34)
def amb_mill(rng):
    seconds, size = 24, count(24)
    race = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -2)
        for freq, share, rate in ((420, 0.6, 9), (1100, 0.8, 14), (2600, 0.6, 20), (5200, 0.3, 25)):
            race[:, channel] += share * unit(round_trip(lambda x: band(x, freq, 1.2), source * np.maximum(moving(rng, seconds, rate, 0.75), 0) ** 1.6))
    ripples = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(np.log(380), np.log(2600))), rng.uniform(0.006, 0.02), rng.uniform(0.3, 1.1)), rng.uniform(0.1, 1) ** 2, rng.uniform(-0.8, 0.5)) for _ in range(1100)]
    # Twenty-four paddles a turn, one turn in twelve seconds: every half second one dips in, every second one heavily.
    paddles, turns = [], 48
    for k in range(turns):
        at, heavy = k * seconds / turns + rng.uniform(-0.02, 0.02), 1.0 if k % 2 else 0.55
        length = 0.42
        slosh = band(noise(rng, length, -2), curve(length, (0, 380), (0.12, 900), (length, 420), shape="exp"), 0.8) * curve(length, (0, 0), (0.1, 1), (0.22, 0.45), (length, 0))
        paddles.append((at, unit(slosh), 0.7 * heavy * rng.uniform(0.75, 1.0), rng.uniform(-0.35, 0.1)))
        paddles.append((at + 0.06, unit(modal(rng.uniform(125, 150), ((1, 1, 1), (1.9, 0.6, 0.7), (3.1, 0.3, 0.4)), 0.03, 0.2, rng, attack=0.006)), 0.18 * heavy, -0.15))
        for _ in range(3):
            paddles.append((at + rng.uniform(0.1, 0.4), bubble(np.exp(rng.uniform(np.log(350), np.log(1500))), rng.uniform(0.008, 0.02), rng.uniform(0.3, 1.0)), rng.uniform(0.05, 0.28), rng.uniform(-0.6, 0.4)))
    axle = [(3.0 * k + 0.7 + rng.uniform(-0.1, 0.1), creak(rng, rng.uniform(1.0, 1.7), 18, 75, 0.8 if k % 2 else 1.05), rng.uniform(0.6, 1.0), 0.35) for k in range(8)]
    # The clapper that shakes the grain: klap-klap-klap, inside the house.
    clapper = []
    for k in range(int(seconds * 3)):
        knock = low(modal(430 if k % 3 else 350, ((1, 1, 1), (2.6, 0.4, 0.5), (4.4, 0.2, 0.3)), 0.02, 0.15, rng, attack=0.002), 1500)
        clapper.append((k / 3 + rng.uniform(-0.008, 0.008), unit(knock), (0.6 if k % 3 else 1.0) * rng.uniform(0.85, 1.0), 0.6))
    water = 0.085 * unit(race) + space(place(size, ripples) * 0.085, 0.5, 0.12, 0.5, 237) + space(place(size, paddles) * 0.11, 0.6, 0.15, 0.5, 225)
    house = space(place(size, clapper) * 0.02, 0.6, 0.4, 0.7, 226) + space(place(size, axle) * 0.13, 0.8, 0.3, 0.6, 227)
    return water + house


def babble(rng, seconds: float, pitch: float, size: float) -> np.ndarray:
    """Somebody chats far away: syllables with changing vowels and a melody, but no words."""
    out = np.zeros(count(seconds) + count(0.5))
    at = rng.uniform(0, 1.2)
    while at < seconds - 0.4:
        syllables = int(rng.integers(3, 11))
        pace = rng.uniform(0.85, 1.2)
        for k in range(syllables):
            # Speech never holds a tone: every syllable glides, and hisses and stops cut in between.
            length = rng.uniform(0.08, 0.17) * pace * (1.5 if k == syllables - 1 else 1)
            if at + length > seconds:
                break
            tune = pitch * (1.12 - 0.28 * k / syllables) * 2 ** rng.normal(0, 0.13)
            f = curve(length, (0, tune * 2 ** rng.normal(0.05, 0.12)), (length, tune * 2 ** rng.normal(-0.08, 0.12))) * (1 + 0.02 * wander(rng, length, 60, False))
            first, second = rng.choice(list("aeiou"), 2)
            glide = np.linspace(0, 1, count(length))
            source = pulse(f, length, 0.28) + 0.2 * noise(rng, length)
            voice = vowel(source, first, size) * (1 - glide) + vowel(source, second, size) * glide
            out_at = count(at)
            sound = unit(voice) * curve(length, (0, 0), (0.018, 1), (length * 0.55, 0.75), (length, 0)) * rng.uniform(0.5, 1.0)
            out[out_at : out_at + len(sound)] += sound
            at += length
            if rng.random() < 0.7:
                hiss = rng.uniform(0.03, 0.09)
                air = unit(band(noise(rng, hiss), rng.uniform(1800, 5200), 1.0)) * curve(hiss, (0, 0), (0.01, 1), (hiss, 0)) * rng.uniform(0.15, 0.5)
                out[count(at) : count(at) + len(air)] += air
                at += hiss
        at += rng.uniform(0.3, 1.8)
    return out[: count(seconds)]


def laugh(rng, pitch: float, size: float) -> np.ndarray:
    """Ha-ha-ha."""
    layers = []
    for k in range(int(rng.integers(4, 7))):
        length = 0.13
        f = curve(length, (0, pitch * 1.12 * 0.95**k), (length, pitch * 0.88 * 0.95**k))
        ha = unit(vowel(pulse(f, length, 0.3) + 0.5 * noise(rng, length), "a", size)) * curve(length, (0, 0), (0.025, 1), (length, 0))
        layers.append((0.17 * k, ha, 1 - 0.1 * k))
    return mix(*layers)


@loop(28, -36)
def amb_market(rng):
    seconds, size = 28, count(28)
    people = []
    for k in range(26):
        child = k % 4 == 0
        voice = babble(rng, seconds, rng.uniform(250, 330) if child else rng.uniform(105, 225), rng.uniform(1.15, 1.3) if child else rng.uniform(0.92, 1.1))
        people.append((rng.uniform(0, seconds), voice, rng.uniform(0.2, 1.0), rng.uniform(-0.95, 0.95)))
    fun = [
        (at, laugh(rng, pitch, big), gain, pan)
        for at, pitch, big, gain, pan in (
            (3.6, 230, 1.05, 0.8, -0.5), (9.8, 310, 1.25, 0.9, 0.6), (10.4, 285, 1.2, 0.6, 0.45), (17.5, 150, 0.95, 0.7, -0.2), (23.9, 340, 1.3, 0.7, 0.8),
        )
    ]
    crowd = round_trip(lambda x: high(low(x, 3000), 180), space(place(size, people) * 0.05 + place(size, fun) * 0.07, 0.7, 0.42, 0.7, 228))
    # Paper lanterns: small flames that crackle close by.
    sparks = []
    for _ in range(150):
        tau = rng.uniform(0.0006, 0.0025)
        sparks.append((rng.uniform(0, seconds), unit(band(noise(rng, 0.02), rng.uniform(1800, 6500), 1.5) * decay(0.02, tau, 0.0003)), rng.uniform(0.1, 1) ** 2.5, rng.choice([-0.55, 0.2, 0.7]) + rng.uniform(-0.1, 0.1)))
    flame = np.stack([round_trip(lambda x: band(x, 480, 0.7), noise(rng, seconds, -2)) * np.maximum(moving(rng, seconds, 7, 0.6), 0) for _ in range(2)], axis=1)
    cups = []
    for at, pan in ((5.2, 0.5), (12.9, -0.6), (13.15, -0.55), (20.7, 0.3), (26.2, -0.4)):
        cups.append((at, modal(rng.uniform(1900, 3100), ((1, 1, 1), (2.32, 0.5, 0.6), (4.25, 0.3, 0.4)), 0.09, 0.6, rng), rng.uniform(0.5, 1), pan))
    small = space(place(size, sparks) * 0.045, 0.3, 0.1, 0.5, 229) + space(place(size, cups) * 0.02, 1.0, 0.5, 0.5, 230)
    return 1.25 * crowd + small + 0.012 * unit(flame)


@loop(24, -35)
def amb_clock(rng):
    seconds, size = 24, count(24)

    def swing(pitch: float) -> np.ndarray:
        # The great pendulum: wood, iron, and the whole tower behind it.
        thud = mix((0, unit(low(noise(rng, 0.2, -4), 190 * pitch) * decay(0.2, 0.035, 0.002)), 1.0), (0, unit(modal(97 * pitch, WOOD, 0.03, 0.3, rng, attack=0.003)), 0.6))
        latch = mix((0, unit(modal(830 * pitch, METAL, 0.012, 0.15, rng)), 1.0), (0, unit(band(noise(rng, 0.06), 2100 * pitch, 0.7) * decay(0.06, 0.007, 0.0004)), 1.1))
        return low(mix((0, thud, 0.3), (0, latch, 0.85), (0.048, latch, 0.4)), 5200)

    # Slow, so that it never argues with the beat of the music.
    great = [(1.5 * k, swing(1.0 if k % 2 else 0.9), 1.0 if k % 2 else 0.85, -0.12 if k % 2 else 0.12) for k in range(16)]
    wheels = []
    for rate, pitch, gain, pan in ((4, 2600, 0.34, -0.6), (2.5, 1750, 0.42, 0.55), (0.75, 940, 0.7, 0.25)):
        for k in range(int(round(rate * seconds))):
            click = unit(band(noise(rng, 0.03), pitch * 1.7, 0.9) * decay(0.03, 0.003, 0.0003))
            tooth = mix((0, unit(modal(pitch * rng.uniform(0.97, 1.03), METAL[:6], 0.004 + 4 / pitch, 0.1, rng)), 1.0), (0, click, 0.8))
            wheels.append(((k + rng.uniform(-0.012, 0.012)) / rate, tooth, 0.8 * gain * rng.uniform(0.75, 1.0), pan))
    ropes = [(at, creak(rng, length, 12, 38, big), gain, pan) for at, length, big, gain, pan in ((3.9, 1.5, 0.6, 0.9, -0.5), (14.2, 1.2, 0.75, 0.6, 0.6), (20.1, 1.7, 0.55, 0.8, 0.1))]
    draft = np.stack([round_trip(lambda x, f: band(x, f, 3), noise(rng, seconds, -3), 260 * moving(rng, seconds, 0.3, 0.35)) * moving(rng, seconds, 0.35, 0.6) for _ in range(2)], axis=1)
    # The bells above feel every stroke and hum along.
    hum = np.zeros((size, 2))
    for freq, share in ((note("A2"), 1.0), (note("E3"), 0.5), (note("A3"), 0.35)):
        for channel in range(2):
            hum[:, channel] += share * sine((round(freq * seconds) + channel) / seconds, seconds, rng.random()) * moving(rng, seconds, 0.4, 0.5)
    beat = space(place(size, great) * 0.13, 1.3, 0.3, 0.7, 231)
    train = space(place(size, wheels) * 0.05, 0.8, 0.25, 0.5, 232)
    return beat + train + space(place(size, ropes) * 0.055, 1.3, 0.4, 0.6, 233) + 0.045 * unit(draft) + 0.012 * unit(hum)


@loop(26, -36)
def amb_library(rng):
    """A great hall at night: a clock far away, pages that settle, wood that works, and a book on the wing."""
    seconds, size = 26, count(26)
    draft = np.stack([round_trip(lambda x, f: band(x, f, 2), noise(rng, seconds, -4), 230 * moving(rng, seconds, 0.25, 0.3)) * moving(rng, seconds, 0.3, 0.5) for _ in range(2)], axis=1)

    def beat(pitch: float) -> np.ndarray:
        case = unit(modal(430 * pitch, WOOD, 0.014, 0.12, rng, attack=0.001))
        return low(mix((0, case, 1.0), (0, unit(band(noise(rng, 0.03), 1700 * pitch, 0.8) * decay(0.03, 0.004, 0.0004)), 0.5)), 2600)

    # Slow, so that it never argues with the beat of the music.
    clock = [(1.3 * k, beat(1.0 if k % 2 else 0.88), 0.8, 0.4) for k in range(20)]
    pages = [(rng.uniform(0, seconds), leaf(rng, rng.uniform(0.35, 0.6), 150, 0.8, rng.uniform(0.8, 1.1)), rng.uniform(0.2, 1) ** 1.6, rng.uniform(-0.9, 0.9)) for _ in range(12)]
    for at, side in ((6.2, 1), (18.6, -1)):
        # It comes from one side, passes overhead and is gone.
        for k in range(9):
            near = np.sin(np.pi * (k + 1) / 10)
            pages.append((at + 0.24 * k, mix((0, flap(rng, 1.8), 1.0), (0, leaf(rng, 0.17, 45, 0.4), 0.35)), 0.75 * near**1.5, side * (0.9 - 0.2 * k)))
    boards = [(at, creak(rng, length, 8, 26, big), gain, pan) for at, length, big, gain, pan in ((2.7, 1.3, 0.5, 0.8, -0.6), (12.4, 1.0, 0.7, 0.5, 0.7), (22.9, 1.6, 0.45, 0.7, -0.1))]
    falls = [(at, book(rng, big), gain, pan) for at, big, gain, pan in ((9.9, 1.3, 0.8, -0.8), (15.3, 0.9, 0.5, 0.6))]
    hall = space(place(size, clock) * 0.05, 1.9, 0.55, 0.6, 241) + space(place(size, boards) * 0.03, 1.9, 0.5, 0.6, 242) + space(place(size, falls) * 0.06, 2.1, 0.55, 0.7, 243)
    return hall + space(place(size, pages) * 0.07, 1.6, 0.3, 0.5, 244) + 0.035 * unit(draft)


@loop(24, -35)
def amb_ink(rng):
    """Thick dark water that has all the time in the world."""
    seconds, size = 24, count(24)
    flow = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -3)
        path = 310 * moving(rng, seconds, 0.6, 0.35)
        flow[:, channel] = unit(round_trip(lambda x, f: band(x, f, 0.9), source, path)) * moving(rng, seconds, 1.2, 0.5) + 0.3 * unit(round_trip(lambda x, f: band(x, f * 3.1, 1.4), source, path)) * moving(rng, seconds, 2.4, 0.7)
    gulps = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(np.log(140), np.log(560))), rng.uniform(0.02, 0.06), rng.uniform(0.4, 1.4)), rng.uniform(0.15, 1) ** 1.6, rng.uniform(-0.9, 0.9)) for _ in range(40)]
    waves = [((k + rng.uniform(-0.3, 0.3)) * seconds / 9, low(splash(rng, 1.0, 1.7, 3, 0.04, 0.5), 1300), rng.uniform(0.4, 1), rng.uniform(-0.7, 0.7)) for k in range(9)]
    shore = space(place(size, gulps) * 0.055, 1.1, 0.25, 0.6, 245) + space(place(size, waves) * 0.03, 1.2, 0.25, 0.7, 246)
    return shore + space(place(size, drops_of(rng, seconds, (0.6, 2.2))) * 0.11, 1.7, 0.2, 0.5, 247) + 0.05 * unit(flow)


@loop(24, -35)
def amb_paper(rng):
    """A forest in which every leaf is one: the wind counts them."""
    seconds, size = 24, count(24)
    gust = np.clip(0.5 + 0.55 * wander(rng, seconds, 0.35), 0.08, 1) ** 1.5
    leaves = []
    for _ in range(2600):
        at, tau = rng.uniform(0, seconds), rng.uniform(0.0005, 0.0035)
        crack = unit(band(noise(rng, 8 * tau), np.exp(rng.uniform(np.log(1600), np.log(7500))), 1.1) * decay(8 * tau, tau, 0.0004))
        leaves.append((at, crack, rng.uniform(0.05, 1) ** 2 * gust[count(at) % size], rng.uniform(-0.95, 0.95)))
    sheets = [(rng.uniform(0, seconds), leaf(rng, rng.uniform(0.3, 0.7), 140, rng.uniform(0.5, 1.4), rng.uniform(0.75, 1.1)), rng.uniform(0.2, 1) ** 1.5, rng.uniform(-0.9, 0.9)) for _ in range(11)]
    breeze = np.stack([round_trip(lambda x, f: band(x, f, 0.7), noise(rng, seconds, -2.5), 620 * moving(rng, seconds, 0.4, 0.4)) for _ in range(2)], axis=1) * gust[:, None]
    wood = space(place(size, leaves) * 0.075, 0.5, 0.12, 0.5, 248) + space(place(size, sheets) * 0.05, 0.7, 0.16, 0.5, 249)
    return wood + 0.05 * unit(breeze) + 0.012 * crickets(rng, seconds, 0, 4)


def hiccup(rng, pitch: float) -> np.ndarray:
    """'Hik!': the voice jumps up and is cut off at once."""
    seconds = 0.13
    f = curve(seconds, (0, 190 * pitch), (0.045, 400 * pitch), (seconds, 330 * pitch), shape="exp")
    voice = vowel(pulse(f, seconds, 0.3) + 0.15 * noise(rng, seconds), "i", 0.82)
    return unit(voice * curve(seconds, (0, 0), (0.012, 1), (0.095, 0.75), (0.108, 0), (seconds, 0)))


@loop(26, -36)
def amb_den(rng):
    """Below the library: pipes that gurgle, ink that drips, stamps in another room, and somebody who drinks too fast."""
    seconds, size = 26, count(26)
    warm = np.stack([round_trip(lambda x, f: band(x, f, 1.2), noise(rng, seconds, -4.5), 170 * moving(rng, seconds, 0.3, 0.25)) * moving(rng, seconds, 0.4, 0.4) for _ in range(2)], axis=1)
    glugs = []
    for at, pan, big in ((1.4, -0.7, 1.0), (5.9, 0.5, 1.25), (11.2, -0.3, 0.85), (16.8, 0.8, 1.1), (21.7, -0.6, 0.95)):
        for k in range(int(rng.integers(5, 10))):
            glugs.append((at + 0.17 * k + rng.uniform(0, 0.04), mix((0, bubble(190 * 1.07**k / big, 0.045, 1.5), 1.0), (0.014, bubble(370 * 1.07**k / big, 0.024, 1.4), 0.4)), rng.uniform(0.5, 1), pan))
    # A machine far behind the wall: four blows and a pause.
    blow = low(mix((0, unit(modal(74, WOOD, 0.07, 0.5, rng, attack=0.004)), 1.0), (0, unit(low(noise(rng, 0.2, -4), 160) * decay(0.2, 0.04, 0.004)), 0.8)), 420)
    stamps = [(0.6 + 6.5 * bar + 0.62 * k, blow, 0.85 if k % 2 else 1.0, 0.35) for bar in range(4) for k in range(4)]
    hicks = [(at, low(hiccup(rng, pitch), 2400), gain, pan) for at, pitch, gain, pan in ((8.9, 1.0, 1.0, -0.5), (14.6, 1.08, 0.7, -0.45), (24.4, 0.94, 0.9, -0.55))]
    sparks = []
    for _ in range(90):
        tau = rng.uniform(0.0006, 0.0022)
        sparks.append((rng.uniform(0, seconds), unit(band(noise(rng, 0.02), rng.uniform(1600, 5200), 1.4) * decay(0.02, tau, 0.0003)), rng.uniform(0.1, 1) ** 2.5, rng.choice([-0.8, 0.1, 0.75]) + rng.uniform(-0.1, 0.1)))
    pipes = space(place(size, glugs) * 0.075, 0.9, 0.3, 0.7, 253) + space(place(size, drops_of(rng, seconds, (0.5, 1.9))) * 0.1, 1.2, 0.25, 0.6, 254)
    house = space(place(size, stamps) * 0.09, 1.3, 0.35, 0.8, 255) + space(place(size, hicks) * 0.05, 1.4, 0.6, 0.6, 256)
    return pipes + house + space(place(size, sparks) * 0.03, 0.3, 0.1, 0.5, 257) + 0.05 * unit(warm)


# --- weather and water that come closer: the game sets how loud they are -----------------------


@loop(9, -21)
def avalanche_loop(rng):
    """One bookcase falls against the next, and what stood on it comes along."""
    seconds, size = 9, count(9)
    out = np.zeros((size, 2))
    surge = moving(rng, seconds, 2.0, 0.35)
    for channel in range(2):
        source = noise(rng, seconds, -2.5)
        for freq, q, share, rate in ((46, 0.9, 1.0, 1.6), (105, 0.8, 0.95, 2.6), (240, 0.8, 0.7, 5), (610, 0.8, 0.45, 9), (1500, 0.8, 0.22, 14)):
            out[:, channel] += share * unit(round_trip(lambda x: band(x, freq, q), source * moving(rng, seconds, rate, 0.55)))
        out[:, channel] *= surge
    cases = [((k + rng.uniform(-0.25, 0.25)) * seconds / 11, modal(rng.uniform(62, 120), WOOD, rng.uniform(0.05, 0.09), 0.6, rng, attack=0.003), rng.uniform(0.6, 1), rng.uniform(-0.5, 0.5)) for k in range(11)]
    tumbling = [(rng.uniform(0, seconds), book(rng, rng.uniform(0.7, 1.6)), rng.uniform(0.15, 1) ** 1.4, rng.uniform(-0.85, 0.85)) for _ in range(75)]
    pages = [(rng.uniform(0, seconds), leaf(rng, rng.uniform(0.2, 0.45), 90, 0.6), rng.uniform(0.2, 1) ** 1.5, rng.uniform(-0.9, 0.9)) for _ in range(26)]
    return 0.24 * unit(out) + space(place(size, cases) * 0.12, 1.0, 0.25, 0.7, 250) + space(place(size, tumbling) * 0.1, 0.8, 0.2, 0.6, 251) + space(place(size, pages) * 0.06, 0.6, 0.15, 0.5, 252)


@loop(12, -25)
def wind_loop(rng):
    """Even in loudness; the gusts belong to the flight."""
    seconds, size = 12, count(12)
    out = np.zeros((size, 2))
    for channel in range(2):
        source = noise(rng, seconds, -2)
        path = 560 * 2 ** (0.7 * wander(rng, seconds, 0.9))
        rush = unit(round_trip(lambda x, f: band(x, f * 1.5, 0.7), source, path)) * moving(rng, seconds, 1.4, 0.25)
        howl = unit(round_trip(lambda x, f: band(x, f, 9), source, path)) * moving(rng, seconds, 0.8, 0.5)
        whistle = unit(round_trip(lambda x, f: band(x, f * 2.02, 16), source, path)) * np.maximum(moving(rng, seconds, 0.5, 0.9), 0)
        edge = unit(round_trip(lambda x: band(x, 4300, 0.6), noise(rng, seconds))) * moving(rng, seconds, 5, 0.4)
        press = unit(round_trip(lambda x: low(x, 130), noise(rng, seconds, -4))) * moving(rng, seconds, 2.5, 0.35)
        out[:, channel] = 0.75 * rush + 0.34 * howl + 0.09 * whistle + 0.12 * edge + 0.34 * press
    return out


@loop(10, -22)
def flood_loop(rng):
    """A wall of water that rolls through a tunnel."""
    seconds, size = 10, count(10)
    out = np.zeros((size, 2))
    # It tumbles: slow surges that go through all of its parts.
    surge = moving(rng, seconds, 2.2, 0.3)
    for channel in range(2):
        source = noise(rng, seconds, -2)
        for freq, q, share, rate in ((62, 0.9, 0.8, 1.8), (150, 0.8, 0.95, 2.5), (390, 0.8, 0.85, 4), (980, 0.8, 0.7, 6), (2300, 0.8, 0.5, 9), (5600, 0.7, 0.3, 12)):
            out[:, channel] += share * unit(round_trip(lambda x: band(x, freq, q), source * moving(rng, seconds, rate, 0.45)))
        out[:, channel] *= surge
    gulps = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(np.log(130), np.log(700))), rng.uniform(0.018, 0.05), rng.uniform(0.3, 1.1)), rng.uniform(0.15, 1) ** 1.5, rng.uniform(-0.8, 0.8)) for _ in range(150)]
    foam = [(rng.uniform(0, seconds), bubble(np.exp(rng.uniform(np.log(800), np.log(3400))), rng.uniform(0.004, 0.012), rng.uniform(0.2, 0.9)), rng.uniform(0.1, 1) ** 2, rng.uniform(-0.9, 0.9)) for _ in range(700)]
    knock = ((1, 1, 1), (1.62, 0.8, 0.8), (2.47, 0.6, 0.6))
    stones = [
        (rng.uniform(0, seconds), low(modal(rng.uniform(150, 420), knock, 0.02, 0.2, rng, attack=0.002), 900), rng.uniform(0.2, 1) ** 2, rng.uniform(-0.5, 0.5))
        for _ in range(40)
    ]
    return 0.26 * unit(out) + space(place(size, gulps) * 0.07, 0.8, 0.2, 0.6, 234) + space(place(size, foam) * 0.05, 0.6, 0.15, 0.4, 235) + space(place(size, stones) * 0.05, 1.0, 0.3, 0.7, 236)


# --- mono loops for things in the scene --------------------------------------------------------


@loop(3.0, -24, "wav")
def buzz(rng):
    """Three mosquitoes that keep passing the ear, each with a whole number of wing beats."""
    seconds = 3.0
    t = ticks(seconds)
    out = np.zeros(count(seconds))
    for freq, near, width, power, floor in ((546, 0.4, 0.35, 1.0, 0.05), (708, 1.35, 0.3, 0.8, 0.03), (618, 2.2, 0.35, 0.9, 0.04)):
        distance = (t - near + seconds / 2) % seconds - seconds / 2
        out += mosquito(rng, seconds, freq) * power * (floor + (1 - floor) * np.exp(-((distance / width) ** 2)))
    return round_trip(lambda x: high(x, 260), out)


@loop(2.6, -24)
def turbo_loop(rng):
    seconds = 2.6
    rush = noise(rng, seconds, -1.5)
    path = 1500 * 2 ** (0.55 * wander(rng, seconds, 2.3))
    wind = unit(round_trip(lambda x, f: band(x, f, 0.8) + 0.45 * band(x, f * 2.4, 1.2), rush, path)) * (0.85 + 0.15 * wander(rng, seconds, 8))
    low_end = unit(round_trip(lambda x: low(x, 160), noise(rng, seconds, -4))) * (0.8 + 0.2 * wander(rng, seconds, 5))
    glow = np.zeros(count(seconds))
    for name, share in (("C4", 1.0), ("G4", 0.9), ("D5", 0.55), ("G5", 0.45), ("C6", 0.25)):
        for spread in (-1, 0, 1):
            cycles = round(note(name) * seconds) + spread
            glow += share * _blep_saw(cycles * ticks(seconds) / seconds + rng.random(), np.full(count(seconds), cycles / seconds / SR))
    glow = unit(round_trip(lambda x, f: low(x, f, 1.4), glow, 1500 * 2 ** (0.8 * wander(rng, seconds, 1.6))))
    pulse_beat = 0.8 + 0.2 * np.cos(TAU * 13 * ticks(seconds) / seconds)
    twinkles = place(count(seconds), [(rng.uniform(0, seconds), celesta(penta(int(rng.integers(8, 16))), 0.4, rng, 0.14), rng.uniform(0.2, 1), 0) for _ in range(20)], False)
    return 0.62 * wind + 0.42 * low_end + 0.2 * glow * pulse_beat + 0.13 * unit(twinkles)


def render(ids: list[str]) -> dict[str, dict]:
    (OUT / "loops").mkdir(parents=True, exist_ok=True)
    entries = {}
    for name, (build, seconds, level, kind) in LOOPS.items():
        if ids and name not in ids:
            continue
        circle = build(rng_for(name))
        circle = circle / np.abs(circle).max() * db(-3)
        channels = 1 if circle.ndim == 1 else 2
        target = OUT / "loops" / f"{name}.{kind}"
        if kind == "wav":
            sf.write(target, circle, SR, subtype="PCM_16")
            start = 0.0
        else:
            laps = np.concatenate([circle[-count(LEAD):], circle, circle[: count(TAIL)]])
            raw = laps.astype(np.float32).tobytes()
            subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(channels), "-i", "pipe:0",
                 "-ar", "32000", "-c:a", "libmp3lame", "-abr", "1", "-b:a", "64k" if channels == 2 else "56k", str(target)],
                input=raw, check=True,
            )
            start = LEAD
        entries[name] = {
            "file": f"loops/{target.name}",
            "loopStart": round(start, 4),
            "loopEnd": round(start + len(circle) / SR, 4),
            "gain": round(min(db(level - loudness(circle, 3.0)), 1.0), 3),
        }
    return entries


if __name__ == "__main__":
    for name, item in render(sys.argv[1:]).items():
        size = (OUT / item["file"]).stat().st_size
        print(f"{name:11} {item['loopEnd'] - item['loopStart']:5.1f} s  gain {item['gain']:.3f}  {size / 1000:6.0f} kB")

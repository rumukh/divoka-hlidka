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
from scipy import signal

from sfx import kvak, mosquito
from synth import (
    CRYSTAL, SR, TAU, _blep_saw, _room, band, bubble, celesta, count, curve, db, decay, high, loudness,
    low, mix, modal, noise, note, penta, pulse, rng_for, sine, ticks, unit, vowel, wander,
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
    for start, pan, scale, far in ((1.2, -0.55, 1.15, 0.8), (2.1, 0.6, 0.95, 1.0), (6.3, 0.15, 1.35, 0.45), (9.4, -0.7, 1.0, 0.8), (10.2, 0.45, 1.2, 0.6), (13.8, 0.75, 0.95, 1.0), (17.0, -0.25, 1.25, 0.5), (20.3, -0.6, 1.1, 0.8), (21.4, 0.5, 0.98, 0.9)):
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

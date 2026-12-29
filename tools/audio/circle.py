"""The register of all loops, the tools for working on a circle, and ingredients that several loops share.

Noise comes from periodic spectra, movements are periodic, single events and reverberation wrap around the end: so there is
no seam that would have to be hidden.
"""

from __future__ import annotations

import numpy as np

from synth import (
    SR, TAU, _room, band, bubble, count, curve, decay, mix, noise, pulse, sine, ticks, unit, vowel, wander,
)

# What an MP3 carries of the circle before loopStart and after loopEnd, in seconds.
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


# --- ingredients -------------------------------------------------------------------------------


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


def drops_of(rng, seconds: float, gap: tuple[float, float]) -> list:
    """Single drops that fall here and there."""
    out, at = [], rng.uniform(0.2, 0.8)
    while at < seconds - 0.3:
        out.append((at, drip(rng), rng.uniform(0.2, 1.0) ** 1.5, rng.uniform(-0.9, 0.9)))
        at += rng.uniform(*gap)
    return out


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

"""What can be done with a spoken voice: gravel, wings, a helmet, an old throat, a whisper, breath and echoes."""

from __future__ import annotations

import re

import numpy as np
import parselmouth
from parselmouth.praat import call
from scipy import signal

from synth import (
    SR, TAU, WOOD, band, bubble, buzz, count, curve, db, drive, follow, high, low, mix, modal, noise, rng_for, tick, unit, wander,
)

def pitch_track(x: np.ndarray, fallback: float) -> np.ndarray:
    """Continuous pitch curve, bridged over consonants and pauses."""
    track = parselmouth.Sound(x, SR).to_pitch(0.005, 90, 700)
    f0, times = track.selected_array["frequency"], track.xs()
    voiced = f0 > 0
    if voiced.sum() < 4:
        return np.full(len(x), fallback)
    curve = np.interp(np.arange(len(x)) / SR, times[voiced], f0[voiced])
    return signal.sosfiltfilt(signal.butter(1, 12, fs=SR, output="sos"), curve)


def mosquito(x: np.ndarray, name: str, layer: float, rasp: float, beat: float) -> np.ndarray:
    """Wings that hum along an octave above the voice, and a light ring modulation.

    The hum stays above the vowels and stops with every word, so that the text remains clear."""
    wings = buzz(2 * pitch_track(x, 240), len(x) / SR, rng_for(name), 0.5, 0.004, 0.15)
    wings = high(np.concatenate([wings, np.zeros(max(len(x) - len(wings), 0))])[: len(x)], 1200)
    level = follow(x, 0.006, 0.03)
    level = level * np.clip((level / level.max() - 0.05) / 0.12, 0, 1)
    ring = np.sin(TAU * beat * np.arange(len(x)) / SR)
    return x * (1 - rasp + rasp * ring * 1.25) + layer * wings * level


def growl(x: np.ndarray, depth: float) -> np.ndarray:
    """Gravel: every second swing of the vocal cords is weaker, as in a hoarse, grumbling voice."""
    half = np.cumsum(pitch_track(x, 120)) / SR / 2
    return x * (1 - depth * (0.5 - 0.5 * np.cos(TAU * half[: len(x)])))


def helmet(x: np.ndarray, freq: float, ring: float, tone: float) -> np.ndarray:
    """The hollow sound of a head in a metal pot: the voice comes back from the walls."""
    period = int(SR / freq)
    b, a = signal.butter(1, tone, fs=SR)
    # Feedback through a low-pass filter, written as one recursive filter.
    denominator = np.concatenate([a, np.zeros(period + len(b) - len(a))])
    denominator[period : period + len(b)] -= ring * b
    return signal.lfilter(a, denominator, x)


def gurgle(x: np.ndarray, name: str, depth: float, level: float) -> np.ndarray:
    """Water in the helmet: the voice trembles, and small bubbles rise while he talks."""
    rng = rng_for(name)
    seconds = len(x) / SR
    rate = 19 + 7 * wander(rng, seconds + 0.1, 3, False)[: len(x)]
    wet = x * (1 - depth * (0.5 + 0.5 * np.sin(TAU * np.cumsum(rate) / SR)))
    loud = follow(x, 0.01, 0.12)
    out = np.concatenate([wet, np.zeros(count(0.3))])
    at = 0.03
    while at < seconds:
        start = count(at)
        if start < len(loud) and loud[start] > 0.12 * loud.max():
            blob = bubble(np.exp(rng.uniform(np.log(380), np.log(1500))), rng.uniform(0.007, 0.02), rng.uniform(0.5, 1.3))
            out[start : start + len(blob)] += level * rng.uniform(0.3, 1.0) * loud[start] * blob[: len(out) - start]
        at += rng.exponential(0.07)
    return out


# --- where words begin -------------------------------------------------------------------------


def phrases(x: np.ndarray, gap: float = 0.07) -> list[tuple[int, int]]:
    """The stretches of speech between two pauses, in samples."""
    level = follow(x, 0.002, 0.02)
    loud = level > db(-32) * level.max()
    edges = np.flatnonzero(np.diff(np.concatenate([[0], loud.astype(int), [0]]))).reshape(-1, 2)
    out: list[list[int]] = []
    for start, end in edges:
        if out and start - out[-1][1] < count(gap):
            out[-1][1] = int(end)
        else:
            out.append([int(start), int(end)])
    return [(start, end) for start, end in out if end - start > count(0.04)]


def cries(x: np.ndarray, text: str, word: str) -> list[tuple[int, int]]:
    """Where the speaker cries `word` (a pattern): it stands alone between two marks, so it is a phrase of its own. When marks and pauses do
    not match, only a cry at the very beginning is found; when no pause follows it, it ends at the quietest moment that comes soon."""
    parts = [part for part in re.split(r"(?<=[.!?,…:])\s+", text) if re.search(r"\w", part)]
    found, spoken = [k for k, part in enumerate(parts) if re.match(rf"\W*(?:{word})\W*$", part, re.IGNORECASE)], phrases(x)
    if len(parts) != len(spoken):
        found = [k for k in found if k == 0]
    places = []
    for start, end in [spoken[k] for k in found if k < len(spoken)]:
        if end - start > count(0.9):
            soon = follow(x[start : start + count(0.7)], 0.01, 0.03)[count(0.2) :]
            end = start + count(0.2) + int(np.argmin(soon))
        places.append((start, end))
    return places


def pauses(x: np.ndarray, least: float) -> list[tuple[int, int]]:
    ends = phrases(x)
    return [(a[1], b[0]) for a, b in zip(ends[:-1], ends[1:]) if b[0] - a[1] >= count(least)]


def stretch(x: np.ndarray, factor: float, pitch: float = 1.0) -> np.ndarray:
    """Longer or shorter, higher or lower, with the same mouth."""
    rest = 0.03
    sound = parselmouth.Sound(np.concatenate([np.zeros(count(rest)), x, np.zeros(count(rest))]), SR)
    middle = call(sound.to_pitch(0.01, 60, 700), "Get quantile", 0, 0, 0.5, "Hertz")
    if not middle or np.isnan(middle):
        return x
    out = call(sound, "Change gender", 60, 700, 1.0, middle * pitch, 1.0, factor).values[0]
    return out[count(rest * factor) : len(out) - count(rest * factor)]


def swap_in(x: np.ndarray, start: int, end: int, piece: np.ndarray) -> np.ndarray:
    """Another sound instead of a phrase. Every edge fades, so that nothing clicks."""
    ramp = np.linspace(0, 1, count(0.006))

    def soft(part: np.ndarray, head: bool, tail: bool) -> np.ndarray:
        part = part.copy()
        if head and len(part) > len(ramp):
            part[: len(ramp)] *= ramp
        if tail and len(part) > len(ramp):
            part[-len(ramp) :] *= ramp[::-1]
        return part

    return np.concatenate([soft(x[:start], False, True), soft(piece, True, True), soft(x[end:], True, False)])


# --- throats and rooms -------------------------------------------------------------------------


def tremble(x: np.ndarray, depth: float, rate: float = 5.2) -> np.ndarray:
    """An old throat, or a frightened one: height and strength shake a little."""
    t = np.arange(len(x)) / SR
    x = np.interp(np.cumsum(1 + depth * np.sin(TAU * rate * t)), np.arange(len(x)), x)
    return x * (1 + 7 * depth * np.sin(TAU * rate * t + 1.1))


def whisper(x: np.ndarray, name: str, share: float) -> np.ndarray:
    """The same words without the vocal cords, mixed in: noise takes the shape of the mouth (a vocoder with 20 bands)."""
    rng = rng_for(name)
    hiss, out = rng.standard_normal(len(x)), np.zeros(len(x))
    edges = np.geomspace(280, 9500, 21)
    for a, b in zip(edges[:-1], edges[1:]):
        sos = signal.butter(2, [a, b], "bandpass", fs=SR, output="sos")
        carrier = signal.sosfilt(sos, hiss)
        out += carrier / (carrier.std() + 1e-9) * follow(signal.sosfilt(sos, x), 0.003, 0.02)
    out *= np.sqrt((x**2).mean() / ((out**2).mean() + 1e-12))
    return (1 - share) * x + share * out


def purr(x: np.ndarray, depth: float, rate: float = 25.0) -> np.ndarray:
    t = np.arange(len(x)) / SR
    return x * (1 - depth * (0.5 + 0.5 * np.sin(TAU * rate * t)) ** 2)


def breathless(x: np.ndarray, name: str, level: float) -> np.ndarray:
    """Hh! Air is drawn in before the first word and in every pause."""
    rng = rng_for(name)
    loud = np.sqrt((x**2).mean())

    def gasp(seconds: float) -> np.ndarray:
        air = noise(rng, seconds, -1)
        path = curve(seconds, (0, 1150), (seconds, 2150), shape="exp")
        return unit(band(air, path, 1.6) + 0.5 * band(air, 2.1 * path, 2) + 0.15 * high(air, 5000)) * curve(seconds, (0, 0), (0.6 * seconds, 1), (seconds, 0)) ** 1.3

    first = 0.24
    out = np.concatenate([np.zeros(count(first + 0.03)), x])
    layers = [(0, out, 1.0), (0, gasp(first), 4 * level * loud)]
    for start, end in pauses(out, 0.13):
        long = min((end - start) / SR - 0.02, 0.26)
        layers.append((end / SR - long - 0.01, gasp(long), 4 * level * loud * rng.uniform(0.7, 1)))
    return mix(*layers)


def clatter(x: np.ndarray, name: str, level: float) -> np.ndarray:
    """A stork has no voice, only a long bill: it clatters whenever he thinks."""
    rng = rng_for(name)
    loud = np.sqrt((x**2).mean())
    layers = [(0, np.concatenate([x, np.zeros(count(0.6))]), 1.0)]
    places = [(start + count(0.05), (end - start) / SR - 0.08) for start, end in pauses(x, 0.24)]
    places += [(end + count(0.07), 0.42) for _, end in phrases(x)[-1:]]
    for start, long in places:
        at, gap = 0.0, 0.074
        while at < min(long, 0.5):
            clap = mix((0, unit(modal(rng.uniform(880, 1010), WOOD[:4], 0.009, 0.07, rng, attack=0.0008)), 1.0), (0, unit(modal(430, WOOD[:3], 0.011, 0.07, rng, attack=0.001)), 0.6), (0, tick(rng, 0.004, 2900), 0.3))
            layers.append((start / SR + at, clap, 4.2 * level * loud * rng.uniform(0.7, 1)))
            at += gap
            gap *= 0.93
    return mix(*layers)


def tannoy(x: np.ndarray, share: float = 0.2) -> np.ndarray:
    """The loudspeakers of a station: a narrow tin horn here, and the same one again at the other end of the platform."""
    x = low(high(x, 330, 0.8), 3900, 0.8)
    x = drive(x + 0.7 * band(x, 1500, 1.2), 0.1)
    return mix((0, x, 1.0), (0.105, low(x, 2300), share), (0.23, low(x, 1700), 0.6 * share))


def far_wall(x: np.ndarray, gap: float, level: float) -> np.ndarray:
    """The mountain opposite says it again."""
    return mix((0, x, 1.0), (gap, low(high(x, 300), 1500), level), (2.05 * gap, low(high(x, 300), 1000), 0.42 * level))


def chorus(x: np.ndarray, voices) -> np.ndarray:
    """Several throats say the same: (formants, pitch, delay in seconds, level). They are never quite together."""
    sound = parselmouth.Sound(x, SR)
    middle = call(sound.to_pitch(0.01, 75, 700), "Get quantile", 0, 0, 0.5, "Hertz")
    layers = []
    for k, (formant, pitch, late, level) in enumerate(voices):
        y = call(sound, "Change gender", 75, 700, formant, middle * pitch, 1.0 + 0.12 * k, 1.0).values[0]
        if k:
            # A clock of its own: a little ahead here, a little behind there.
            sway = 0.012 * wander(np.random.default_rng(11 + k), len(y) / SR, 2.2, False)[: len(y)]
            y = np.interp(np.arange(len(y)) + SR * sway, np.arange(len(y)), y)
        layers.append((late, y, level))
    return mix(*layers)

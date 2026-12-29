"""A small sound-design toolkit: sources, resonators, time-varying filters, spaces and mastering.

Everything is deterministic. A sound is a float64 array at 44.1 kHz, mono (n,) or stereo (n, 2).
"""

from __future__ import annotations

import re
import zlib
from functools import lru_cache

import numpy as np
from numba import njit
from scipy import ndimage, signal

SR = 44100
TAU = 2 * np.pi


# --- basics ------------------------------------------------------------------------------------


def rng_for(name: str) -> np.random.Generator:
    """Every effect has its own reproducible random source."""
    return np.random.default_rng(zlib.crc32(name.encode()))


def count(seconds: float) -> int:
    return int(round(seconds * SR))


def ticks(seconds: float) -> np.ndarray:
    return np.arange(count(seconds)) / SR


def db(value: float) -> float:
    return 10 ** (value / 20)


def note(name: str) -> float:
    """'A4' -> 440.0"""
    letter, octave = re.fullmatch(r"([A-G]#?)(-?\d)", name).groups()
    step = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"].index(letter)
    return 440.0 * 2 ** ((step - 9) / 12 + int(octave) - 4)


def penta(step: int, octave: int = 5) -> float:
    """Degrees of the C major pentatonic scale: 0 = C, 1 = D, 2 = E, 3 = G, 4 = A, 5 = next C."""
    return note("CDEGA"[step % 5] + str(octave)) * 2 ** (step // 5)


def curve(seconds: float, *points: tuple[float, float], shape: str = "smooth") -> np.ndarray:
    """Break points (time, value) joined by raised cosines, straight lines or constant ratios."""
    t = ticks(seconds)
    times = np.array([p[0] for p in points], float)
    values = np.array([p[1] for p in points], float)
    if shape == "exp":
        return np.exp(np.interp(t, times, np.log(np.maximum(values, 1e-5))))
    if shape == "lin":
        return np.interp(t, times, values)
    index = np.clip(np.searchsorted(times, t, side="right") - 1, 0, len(times) - 2)
    span = np.maximum(times[index + 1] - times[index], 1e-9)
    x = np.clip((t - times[index]) / span, 0, 1)
    x = 0.5 - 0.5 * np.cos(np.pi * x)
    return values[index] + (values[index + 1] - values[index]) * x


def decay(seconds: float, tau: float, attack: float = 0.0008) -> np.ndarray:
    """Percussive envelope: a very short soft attack, then an exponential decay."""
    t = ticks(seconds)
    rise = np.clip(t / max(attack, 1e-6), 0, 1)
    return (0.5 - 0.5 * np.cos(np.pi * rise)) * np.exp(-t / tau)


def mix(*layers: tuple, seconds: float | None = None) -> np.ndarray:
    """Layers are (offset in seconds, sound, gain); the result is as long as needed."""
    length = max(count(at) + len(sound) for at, sound, _ in layers)
    if seconds:
        length = max(length, count(seconds))
    stereo = any(sound.ndim == 2 for _, sound, _ in layers)
    out = np.zeros((length, 2) if stereo else length)
    for at, sound, gain in layers:
        start = count(at)
        if stereo and sound.ndim == 1:
            sound = sound[:, None]
        out[start : start + len(sound)] += gain * sound
    return out


def fit(sound: np.ndarray, seconds: float) -> np.ndarray:
    size = count(seconds)
    if len(sound) >= size:
        return sound[:size]
    return np.concatenate([sound, np.zeros((size - len(sound),) + sound.shape[1:])])


def unit(sound: np.ndarray) -> np.ndarray:
    """Peak 1: makes layer gains comparable."""
    return sound / max(np.abs(sound).max(), 1e-9)


def taper(sound: np.ndarray, part: float = 0.3) -> np.ndarray:
    """Lets the end of a still ringing sound fade, so that cutting it makes no click."""
    size = max(int(len(sound) * part), 2)
    out = sound.copy()
    out[-size:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, size))
    return out


# --- sources -----------------------------------------------------------------------------------


def phase_of(freq, seconds: float, start: float = 0.0) -> np.ndarray:
    size = count(seconds)
    freq = np.broadcast_to(np.asarray(freq, float), (size,)) if np.ndim(freq) == 0 else freq[:size]
    return start + np.concatenate([[0.0], np.cumsum(freq[:-1])]) / SR


def sine(freq, seconds: float, start: float = 0.0) -> np.ndarray:
    return np.sin(TAU * phase_of(freq, seconds, start))


@njit(cache=True)
def _blep_saw(phase, step):
    out = np.empty(len(phase))
    for i in range(len(phase)):
        p = phase[i] - np.floor(phase[i])
        dt = max(step[i], 1e-9)
        value = 2 * p - 1
        if p < dt:
            x = p / dt
            value -= x + x - x * x - 1
        elif p > 1 - dt:
            x = (p - 1) / dt
            value -= x * x + x + x + 1
        out[i] = value
    return out


def saw(freq, seconds: float, start: float = 0.0) -> np.ndarray:
    size = count(seconds)
    freq = np.full(size, float(freq)) if np.ndim(freq) == 0 else np.asarray(freq, float)[:size]
    return _blep_saw(phase_of(freq, seconds, start), freq / SR)


def pulse(freq, seconds: float, width: float = 0.3, start: float = 0.0) -> np.ndarray:
    return 0.5 * (saw(freq, seconds, start) - saw(freq, seconds, start + width))


def pulse_at(phase: np.ndarray, freq: np.ndarray, width: float) -> np.ndarray:
    """A pulse wave for a phase that was computed elsewhere (in cycles)."""
    return 0.5 * (_blep_saw(phase, freq / SR) - _blep_saw(phase + width, freq / SR))


def noise(rng: np.random.Generator, seconds: float, slope: float = 0.0) -> np.ndarray:
    """Noise with a spectral slope in dB per octave: 0 white, -3 pink, -6 brown."""
    size = count(seconds)
    white = rng.standard_normal(size)
    if not slope:
        return white * 0.3
    spectrum = np.fft.rfft(white)
    freq = np.fft.rfftfreq(size, 1 / SR)
    spectrum *= np.maximum(freq, 20.0) ** (slope / 6.02)
    spectrum[freq < 12] = 0
    shaped = np.fft.irfft(spectrum, size)
    return shaped / (shaped.std() + 1e-12) * 0.3


def wander(rng, seconds: float, rate: float, periodic: bool = True) -> np.ndarray:
    """Smooth random movement around 0 (about -1 to 1) with `rate` changes per second."""
    knots = max(int(round(seconds * rate)), 2)
    values = rng.uniform(-1, 1, knots)
    x = np.arange(count(seconds)) / count(seconds) * knots
    base = np.floor(x).astype(int)
    part = x - base
    wrap = (lambda i: i % knots) if periodic else (lambda i: np.minimum(i, knots - 1))
    p0, p1, p2, p3 = (values[wrap(base + k)] for k in (-1, 0, 1, 2))
    return 0.5 * (
        2 * p1 + (p2 - p0) * part + (2 * p0 - 5 * p1 + 4 * p2 - p3) * part**2
        + (3 * p1 - p0 - 3 * p2 + p3) * part**3
    )


# --- filters -----------------------------------------------------------------------------------


@njit(cache=True)
def _svf(x, g, k, mode):
    out = np.empty(len(x))
    s1 = s2 = 0.0
    for i in range(len(x)):
        a1 = 1.0 / (1.0 + g[i] * (g[i] + k[i]))
        v3 = x[i] - s2
        v1 = a1 * (s1 + g[i] * v3)
        v2 = s2 + g[i] * v1
        s1 = 2 * v1 - s1
        s2 = 2 * v2 - s2
        if mode == 0:
            out[i] = v2
        elif mode == 1:
            out[i] = k[i] * v1
        else:
            out[i] = x[i] - k[i] * v1 - v2
    return out


def _filter(x: np.ndarray, freq, q, mode: int) -> np.ndarray:
    if x.ndim == 2:
        return np.stack([_filter(x[:, c], freq, q, mode) for c in range(2)], axis=1)
    size = len(x)
    freq = np.broadcast_to(np.asarray(freq, float), (size,)) if np.ndim(freq) == 0 else freq
    freq = np.asarray(freq, float)
    if len(freq) < size:
        freq = np.concatenate([freq, np.full(size - len(freq), freq[-1])])
    freq = np.clip(freq[:size], 10.0, SR * 0.47)
    k = 1.0 / np.broadcast_to(np.asarray(q, float), (size,))
    return _svf(np.ascontiguousarray(x), np.tan(np.pi * freq / SR), np.ascontiguousarray(k), mode)


def low(x, freq, q: float = 0.707):
    return _filter(x, freq, q, 0)


def band(x, freq, q: float = 1.0):
    return _filter(x, freq, q, 1)


def high(x, freq, q: float = 0.707):
    return _filter(x, freq, q, 2)


def peak_eq(x: np.ndarray, freq: float, gain_db: float, q: float = 1.0) -> np.ndarray:
    a = 10 ** (gain_db / 40)
    w = TAU * freq / SR
    alpha = np.sin(w) / (2 * q)
    b = [1 + alpha * a, -2 * np.cos(w), 1 - alpha * a]
    c = [1 + alpha / a, -2 * np.cos(w), 1 - alpha / a]
    return signal.lfilter(np.array(b) / c[0], np.array(c) / c[0], x, axis=0)


VOWELS = {
    "a": ((800, 1.0, 9), (1200, 0.6, 10), (2600, 0.25, 12), (3400, 0.15, 12)),
    "o": ((450, 1.0, 9), (800, 0.45, 10), (2600, 0.12, 12), (3300, 0.08, 12)),
    "e": ((550, 1.0, 9), (1900, 0.5, 12), (2600, 0.3, 12), (3500, 0.15, 12)),
    "i": ((320, 1.0, 9), (2300, 0.4, 14), (3000, 0.35, 14), (3700, 0.2, 14)),
    "u": ((330, 1.0, 8), (750, 0.25, 10), (2400, 0.05, 12), (3300, 0.04, 12)),
}


def vowel(x: np.ndarray, name: str, shift: float = 1.0) -> np.ndarray:
    return sum(gain * band(x, freq * shift, q / 2) for freq, gain, q in VOWELS[name])


def drive(x: np.ndarray, amount: float) -> np.ndarray:
    """Warm saturation; `amount` 0 is clean, 1 is dense."""
    if amount <= 0:
        return x
    push = 1 + 6 * amount
    return np.tanh(unit(x) * push) / np.tanh(push) * np.abs(x).max()


# --- instruments -------------------------------------------------------------------------------

# Partials: ratio, level, decay time in relation to the first one.
GLASS = ((1, 1, 1), (2.32, 0.55, 0.6), (4.25, 0.4, 0.4), (6.63, 0.25, 0.28), (9.38, 0.14, 0.2))
BAR = ((1, 1, 1), (2.756, 0.4, 0.45), (5.404, 0.25, 0.25), (8.933, 0.12, 0.15))
CRYSTAL = (
    (1, 1, 1), (2.0, 0.35, 0.8), (3.01, 0.3, 0.6), (4.17, 0.32, 0.5), (5.43, 0.2, 0.4),
    (6.79, 0.16, 0.3), (8.21, 0.1, 0.22),
)
MARIMBA = ((1, 1, 1), (3.94, 0.3, 0.22), (9.6, 0.12, 0.08))
WOOD = ((1, 1, 1), (1.83, 0.6, 0.8), (2.71, 0.45, 0.6), (4.23, 0.3, 0.45), (6.1, 0.2, 0.3))
STONE = ((1, 1, 1), (1.62, 0.8, 0.8), (2.47, 0.6, 0.6), (3.68, 0.5, 0.5), (5.27, 0.35, 0.35))
METAL = (
    (1, 1, 1), (1.47, 0.8, 0.9), (2.09, 0.7, 0.8), (2.56, 0.6, 0.7), (3.39, 0.5, 0.55),
    (4.08, 0.4, 0.45), (5.21, 0.3, 0.4), (6.83, 0.2, 0.3),
)


def modal(
    freq: float, partials, tau: float, seconds: float, rng=None, bend=None, attack: float = 0.0006,
    detune: float = 0.0,
) -> np.ndarray:
    """A struck object: decaying partials, optionally as slowly beating pairs."""
    t = ticks(seconds)
    out = np.zeros(len(t))
    glide = 1.0 if bend is None else bend[: len(t)]
    for ratio, level, length in partials:
        f = freq * ratio
        if f > SR * 0.45:
            continue
        start = rng.random() if rng is not None else 0.0
        envelope = np.exp(-t / (tau * length))
        if detune:
            # Unequal partners: they beat gently instead of cancelling each other.
            for sign, share in ((-1, 0.74), (1, 0.26)):
                out += share * level * envelope * sine(f * (1 + sign * detune) * glide, seconds, start)
        else:
            out += level * envelope * sine(f * glide, seconds, start)
    rise = np.clip(t / attack, 0, 1)
    return taper(out * (0.5 - 0.5 * np.cos(np.pi * rise)))


def tick(rng, seconds: float = 0.006, freq: float = 6000, q: float = 0.8) -> np.ndarray:
    """The tiny noise of a contact: gives plucks and buttons their touch."""
    return unit(band(noise(rng, seconds + 0.02), freq, q) * decay(seconds + 0.02, seconds / 2.5, 0.0003))


def glass(freq: float, seconds: float, rng, tau: float = 0.22, touch: float = 0.18) -> np.ndarray:
    body = modal(freq, GLASS, tau, seconds, rng, detune=0.0009)
    return unit(mix((0, body, 1.0), (0, tick(rng), touch * np.abs(body).max())))[: count(seconds)]


def celesta(freq: float, seconds: float, rng, tau: float = 0.5) -> np.ndarray:
    """Soft struck steel plate over a wooden box: the voice of magic in this game."""
    t = ticks(seconds)
    ring = tau * (880 / freq) ** 0.35
    body = (
        sine(freq, seconds) * np.exp(-t / ring)
        + 0.10 * sine(2 * freq, seconds) * np.exp(-t / (0.6 * ring))
        + 0.30 * sine(4.0 * freq, seconds, 0.2) * np.exp(-t / (0.22 * ring))
        + 0.10 * sine(min(9.1 * freq, 17000), seconds, 0.4) * np.exp(-t / 0.03)
    )
    body = taper(body * np.clip(t / 0.0012, 0, 1))
    knock = band(noise(rng, 0.03), 2600, 1.2) * decay(0.03, 0.005)
    return unit(mix((0, body, 1.0), (0, unit(knock), 0.10)))[: count(seconds)]


def marimba(freq: float, seconds: float, rng, tau: float = 0.28) -> np.ndarray:
    body = modal(freq, MARIMBA, tau, seconds, None, attack=0.0015)
    mallet = low(noise(rng, 0.04), 900) * decay(0.04, 0.007)
    return unit(mix((0, body, 1.0), (0, unit(mallet), 0.22)))[: count(seconds)]


@njit(cache=True)
def _string(excite, period, damp, bright, size):
    line = np.zeros(int(period) + 2)
    out = np.zeros(size)
    length = len(line)
    whole = int(period)
    part = period - whole
    last = 0.0
    write = 0
    for i in range(size):
        a = line[(write - whole) % length]
        b = line[(write - whole - 1) % length]
        value = a + (b - a) * part
        last = bright * value + (1 - bright) * last
        fresh = last * damp + (excite[i] if i < len(excite) else 0.0)
        line[write] = fresh
        out[i] = fresh
        write = (write + 1) % length
    return out


def harp(freq: float, seconds: float, rng, ring: float = 1.2, bright: float = 0.62) -> np.ndarray:
    """Plucked string (Karplus-Strong)."""
    period = SR / freq - (1 - bright) / bright - 0.5
    excite = low(noise(rng, max(period, 20) / SR), min(freq * 7, 9000))
    excite *= np.hanning(len(excite) + 2)[1:-1]
    out = _string(excite, max(period, 2.0), 10 ** (-3 / (ring * freq)), bright, count(seconds))
    return unit(taper(out - low(out, 30)))


def strings(freq: float, seconds: float, rng, attack: float = 0.12, release: float = 0.25,
            bright: float = 2600) -> np.ndarray:
    """Small string section: detuned saws with individual vibrato."""
    out = np.zeros(count(seconds))
    t = ticks(seconds)
    for _ in range(6):
        vibrato = 1 + 0.0035 * np.sin(TAU * (rng.uniform(4.8, 6.0) * t + rng.random())) * np.clip(t / 0.4, 0, 1)
        out += saw(freq * (1 + rng.uniform(-0.0035, 0.0035)) * vibrato, seconds, rng.random())
    out = low(out, bright, 0.6)
    out = peak_eq(peak_eq(out, 320, 2.0, 1.0), 1250, -2.5, 1.2)
    gate = curve(seconds, (0, 0), (attack, 1), (max(seconds - release, attack + 0.01), 0.9), (seconds, 0))
    return unit(out * gate)


def brass(freq: float, seconds: float, rng, attack: float = 0.035, release: float = 0.12,
          power: float = 1.0) -> np.ndarray:
    """Trumpet-like section: brightness follows loudness, notes are scooped a little."""
    out = np.zeros(count(seconds))
    t = ticks(seconds)
    level = curve(
        seconds, (0, 0), (attack, 1), (attack + 0.09, 0.78),
        (max(seconds - release, attack + 0.1), 0.82), (seconds, 0),
    )
    for _ in range(3):
        scoop = 1 - 0.022 * np.exp(-t / 0.028)
        vibrato = 1 + 0.004 * np.sin(TAU * (5.2 * t + rng.random())) * np.clip((t - 0.18) / 0.25, 0, 1)
        out += saw(freq * (1 + rng.uniform(-0.002, 0.002)) * scoop * vibrato, seconds, rng.random())
    out = low(out, 350 + 4300 * power * level**1.6, 0.8)
    out = peak_eq(peak_eq(out, 1250, 5, 1.1), 2600, 3, 1.5)
    return unit(drive(out * level, 0.12))


def choir(freqs, seconds: float, rng, name: str = "a", attack: float = 0.15,
          release: float = 0.5) -> np.ndarray:
    """Airy wordless voices: detuned pulses through moving vowel formants."""
    out = np.zeros(count(seconds))
    t = ticks(seconds)
    for freq in freqs:
        for _ in range(4):
            vibrato = 1 + 0.005 * np.sin(TAU * (rng.uniform(4.6, 5.8) * t + rng.random()))
            out += saw(freq * (1 + rng.uniform(-0.005, 0.005)) * vibrato, seconds, rng.random())
    air = noise(rng, seconds) * 1.4
    voiced = vowel(out + air, name, 1.12)
    gate = curve(seconds, (0, 0), (attack, 1), (max(seconds - release, attack + 0.01), 0.85), (seconds, 0))
    return unit(voiced * gate)


def timpani(freq: float, seconds: float, rng, tau: float = 0.45) -> np.ndarray:
    drum = ((1, 1, 1), (1.5, 0.6, 0.8), (1.98, 0.4, 0.6), (2.44, 0.25, 0.5), (3.0, 0.12, 0.35))
    bend = 1 + 0.03 * np.exp(-ticks(seconds) / 0.05)
    body = modal(freq, drum, tau, seconds, None, bend, attack=0.002)
    thump = low(noise(rng, 0.08), 500) * decay(0.08, 0.016)
    return unit(mix((0, body, 1.0), (0, unit(thump), 0.35)))[: count(seconds)]


def cymbal(seconds: float, rng, tau: float = 0.6, tone: float = 6500) -> np.ndarray:
    t = ticks(seconds)
    wash = high(noise(rng, seconds), 3800) * np.exp(-t / tau)
    metal = np.zeros(len(t))
    for _ in range(26):
        f = rng.uniform(2800, 13500)
        metal += rng.uniform(0.3, 1) * sine(f, seconds, rng.random()) * np.exp(-t / (tau * rng.uniform(0.3, 1.1)))
    return unit(taper(peak_eq(unit(wash) + 0.35 * unit(metal), tone, 3, 0.8) * np.clip(t / 0.002, 0, 1)))


def boom(f0: float, f1: float, seconds: float, tau: float, bend: float = 0.05) -> np.ndarray:
    """Round low hit: a sine that falls from f0 to f1."""
    t = ticks(seconds)
    return taper(sine(f1 + (f0 - f1) * np.exp(-t / bend), seconds) * decay(seconds, tau, 0.002))


def spring(freq: float, seconds: float, tau: float, wobble: float = 9.0, depth: float = 0.35,
           slow: float = 0.5) -> np.ndarray:
    """Cartoon boing: a twanging ruler whose wobble slows down while it dies away."""
    t = ticks(seconds)
    rate = wobble * (slow + (1 - slow) * np.exp(-t / (seconds * 0.4)))
    swing = np.sin(TAU * np.cumsum(rate) / SR)
    f = freq * (1 + depth * swing * np.exp(-t / (tau * 1.6)))
    f *= 1 + 0.5 * np.exp(-t / 0.03)
    body = pulse(f, seconds, 0.35)
    formant = 900 + 700 * swing * np.exp(-t / tau) + 500 * np.exp(-t / 0.08)
    twang = band(body, formant, 3.5) + 0.35 * band(body, 2.6 * formant, 4) + 0.45 * low(body, 500)
    return unit(taper(twang * decay(seconds, tau, 0.0015)))


def buzz(freq, seconds: float, rng, bright: float = 1.0, jitter: float = 0.012,
         rough: float = 0.25) -> np.ndarray:
    """A mosquito: thin wing pulses with jitter, sub-beats and a small nasal body."""
    size = count(seconds)
    freq = np.full(size, float(freq)) if np.ndim(freq) == 0 else np.asarray(freq, float)[:size]
    shake = signal.lfilter([0.01], [1, -0.99], rng.standard_normal(size))
    f = freq * (1 + jitter * shake / (shake.std() + 1e-9))
    phase = phase_of(f, seconds, rng.random())
    wing = _blep_saw(phase, f / SR) - _blep_saw(phase + 0.22, f / SR)
    wing *= 1 - rough + rough * np.sin(np.pi * phase)
    air = noise(rng, seconds) * (0.5 + 0.5 * np.sin(TAU * phase)) * 0.35
    x = wing + air
    body = band(x, 1500, 1.4) + 0.8 * band(x, 3000, 1.8) + 0.45 * bright * band(x, 5600, 1.6)
    return unit(body + 0.12 * wing)


def bubble(freq: float, tau: float, rise: float = 1.2) -> np.ndarray:
    """One air bubble: a decaying sine that rises while it shrinks."""
    seconds = tau * 7
    t = ticks(seconds)
    return sine(freq * (1 + rise * t / seconds * 2), seconds) * decay(seconds, tau, 0.001)


def whoosh(rng, seconds: float, top: float, freqs: tuple[float, float, float], q: float = 1.1,
           attack_shape: float = 1.4, release_shape: float = 1.6) -> np.ndarray:
    """Air rushing past: two noise bands sweep up to the peak (at `top` seconds) and down again."""
    t = ticks(seconds)
    x = np.where(t < top, t / top, np.maximum(1 - (t - top) / (seconds - top), 0))
    level = np.where(t < top, x**attack_shape, x**release_shape)
    sweep = curve(seconds, (0, freqs[0]), (top, freqs[1]), (seconds, freqs[2]), shape="exp")
    source = noise(rng, seconds)
    tone = band(source, sweep, q * 2.2)
    air = band(source, sweep * 1.9, q * 0.6) * 0.6
    return unit((tone + air + 0.3 * low(source, sweep * 0.7)) * level)


# --- spaces ------------------------------------------------------------------------------------


@lru_cache(maxsize=64)
def _room(seconds: float, damping: float, gap: float, seed: int, stereo: bool) -> np.ndarray:
    """Impulse response: a few early reflections, then dense noise whose highs die first."""
    rng = np.random.default_rng(seed)
    size = count(gap + seconds * 1.25)
    t = np.arange(size) / SR
    channels = []
    for _ in range(2 if stereo else 1):
        tail = np.zeros(size)
        for centre, share in ((180, 1.05), (500, 1.0), (1400, 0.9), (3600, 0.7), (8500, 0.45)):
            rt = seconds * (share ** (1 + 2 * damping))
            part = band(rng.standard_normal(size), centre, 0.7)
            tail += part * 10 ** (-3 * t / rt)
        tail *= np.clip(t / 0.012, 0, 1) * (1 - 0.4 * np.exp(-t / 0.03))
        for _ in range(7):
            at = count(rng.uniform(0.004, 0.035))
            tail[at] += rng.choice([-1, 1]) * rng.uniform(1.5, 4)
        shift = count(gap)
        tail = np.concatenate([np.zeros(shift), tail])[:size]
        channels.append(tail / np.sqrt(np.sum(tail**2)))
    return np.stack(channels, axis=1) if stereo else channels[0]


def reverb(x: np.ndarray, seconds: float = 0.5, wet: float = 0.2, damping: float = 0.5,
           gap: float = 0.008, seed: int = 7, stereo: bool = False) -> np.ndarray:
    """Adds a room; the result is longer than the input by its decay."""
    room = _room(seconds, damping, gap, seed, stereo)
    if stereo:
        source = x if x.ndim == 2 else np.stack([x, x], axis=1)
        tail = np.stack([signal.fftconvolve(source[:, c], room[:, c]) for c in range(2)], axis=1)
        return mix((0, source, 1.0), (0, tail, wet * 2.2))
    return mix((0, x, 1.0), (0, signal.fftconvolve(x, room), wet * 2.2))


def echoes(x: np.ndarray, gap: float, feedback: float, repeats: int, tone: float = 3000,
           shrink: float = 0.8) -> np.ndarray:
    """Repeats that get softer and darker."""
    layers, part = [(0.0, x, 1.0)], x
    for index in range(1, repeats + 1):
        part = low(part, tone * shrink**index)
        layers.append((gap * index, part, feedback**index))
    return mix(*layers)


# --- mastering ---------------------------------------------------------------------------------


@njit(cache=True)
def _follow(level, rise, fall):
    out = np.empty(len(level))
    state = level[0]
    for i in range(len(level)):
        state += (rise if level[i] > state else fall) * (level[i] - state)
        out[i] = state
    return out


def follow(x: np.ndarray, attack: float = 0.005, release: float = 0.08) -> np.ndarray:
    """Envelope follower."""
    level = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    return _follow(level, 1 - np.exp(-1 / (attack * SR)), 1 - np.exp(-1 / (release * SR)))


def compress(x: np.ndarray, threshold: float = -24, ratio: float = 2.5, attack: float = 0.006,
             release: float = 0.12) -> np.ndarray:
    """Evens out loudness; `threshold` is in dB below the peak of the sound."""
    level = 20 * np.log10(follow(unit(x), attack, release) + 1e-6)
    over = np.maximum(level - threshold, 0)
    gain = 10 ** (-over * (1 - 1 / ratio) / 20)
    return x * (gain if x.ndim == 1 else gain[:, None])


def limit(x: np.ndarray, ceiling: float = -1.5, look: float = 0.004, hold: float = 0.05) -> np.ndarray:
    """Look-ahead limiter that also catches peaks between the samples."""
    x2 = x[:, None] if x.ndim == 1 else x
    dense = np.abs(signal.resample_poly(x2, 4, 1, axis=0)).max(axis=1)
    level = dense[: len(x2) * 4].reshape(len(x2), 4).max(axis=1)
    level = np.maximum(level, np.maximum(np.roll(level, 1), np.roll(level, -1)))
    need = np.minimum(1.0, db(ceiling) / np.maximum(level, 1e-9))
    if need.min() >= 1.0:
        return x
    size = 2 * count(look) + 1
    gain = ndimage.minimum_filter1d(need, size + count(hold), mode="nearest")
    window = np.hanning(size + 2)[1:-1]
    gain = ndimage.convolve1d(gain, window / window.sum(), mode="nearest")
    return x * (gain if x.ndim == 1 else gain[:, None])


@lru_cache(maxsize=4)
def _k_weighting(rate: int) -> np.ndarray:
    """ITU-R BS.1770 pre-filter as second-order sections."""
    def shelf():
        gain, q, fc = 3.999843853973347, 0.7071752369554196, 1681.974450955533
        k, vh = np.tan(np.pi * fc / rate), 10 ** (gain / 20)
        vb = vh**0.4996667741545416
        a0 = 1 + k / q + k * k
        return [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0,
                (vh - vb * k / q + k * k) / a0, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]

    def cut():
        q, fc = 0.5003270373238773, 38.13547087602444
        k = np.tan(np.pi * fc / rate)
        a0 = 1 + k / q + k * k
        return [1, -2, 1, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]

    return np.array([shelf(), cut()])


def loudness(x: np.ndarray, window: float = 0.2, rate: int = SR) -> float:
    """Loudest moment in LUFS over `window` seconds: how loud a short effect feels."""
    x = x[:, None] if x.ndim == 1 else x
    size = max(int(window * rate), 1)
    padded = np.concatenate([np.zeros((size, x.shape[1])), x, np.zeros((size, x.shape[1]))])
    power = (signal.sosfilt(_k_weighting(rate), padded, axis=0) ** 2).sum(axis=1)
    total = np.concatenate([[0.0], np.cumsum(power)])
    return -0.691 + 10 * np.log10(max(((total[size:] - total[:-size]) / size).max(), 1e-12))


def integrated(x: np.ndarray, rate: int = SR) -> float:
    """Programme loudness in LUFS (ITU-R BS.1770-4 with both gates)."""
    x = x[:, None] if x.ndim == 1 else x
    size, hop = int(0.4 * rate), int(0.1 * rate)
    if len(x) < size + hop:
        x = np.concatenate([x, np.zeros((size + hop - len(x), x.shape[1]))])
    power = (signal.sosfilt(_k_weighting(rate), x, axis=0) ** 2).sum(axis=1)
    total = np.concatenate([[0.0], np.cumsum(power)])
    starts = np.arange(0, len(x) - size + 1, hop)
    blocks = (total[starts + size] - total[starts]) / size
    level = -0.691 + 10 * np.log10(np.maximum(blocks, 1e-12))
    kept = blocks[level > -70]
    if not len(kept):
        return -70.0
    gate = -0.691 + 10 * np.log10(kept.mean()) - 10
    return -0.691 + 10 * np.log10(blocks[(level > -70) & (level > gate)].mean())


def true_peak(x: np.ndarray) -> float:
    """Peak in dBTP, measured with four times oversampling."""
    return 20 * np.log10(max(np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(), 1e-9))


def level_to(x: np.ndarray, lufs: float, ceiling: float) -> np.ndarray:
    """Sets the programme loudness; peaks above the ceiling are limited."""
    for _ in range(4):
        x = limit(x * db(lufs - integrated(x)), ceiling)
        if abs(integrated(x) - lufs) < 0.1:
            break
    return x


def finish(x: np.ndarray, peak: float = -3.0, fade: float | None = None, floor: float = -52.0,
           max_seconds: float | None = None, lowcut: float = 28.0, whole: bool = False) -> np.ndarray:
    """Removes rumble and dead air, starts within a millisecond, ends softly, sets the peak.
    `whole`: the sound is a circle that the game plays as a loop, so nothing is cut or faded."""
    rumble = signal.butter(2, lowcut, "high", fs=SR, output="sos")
    if whole:
        return unit(signal.sosfilt(rumble, np.concatenate([x, x]), axis=0)[len(x) :]) * db(peak)
    if fade is None:
        fade = min(0.2 * len(x) / SR, 0.3)
    x = signal.sosfilt(rumble, x, axis=0)
    x = unit(x)
    level = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    loud = np.flatnonzero(level > db(-40))
    first = max(loud[0] - count(0.0008), 0)
    last = min(np.flatnonzero(level > db(floor))[-1] + count(0.01), len(x))
    x = x[first:last]
    if max_seconds:
        x = x[: count(max_seconds)]
    ramp = min(count(0.0006), len(x) // 4)
    shape = (slice(None),) + (None,) * (x.ndim - 1)
    x = x.copy()
    x[:ramp] *= np.linspace(0, 1, ramp)[shape]
    size = min(count(fade), len(x) // 3)
    x[-size:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, size)))[shape]
    return unit(x) * db(peak)

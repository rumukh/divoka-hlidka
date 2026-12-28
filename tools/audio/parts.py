"""The register of all sound effects, and ingredients that several of them share."""

from __future__ import annotations

import numpy as np
from scipy import signal

from synth import (
    CRYSTAL, GLASS, SR, TAU, band, boom, brass, bubble, buzz, celesta, count, curve, decay, high,
    low, mix, modal, noise, note, penta, pulse, pulse_at, sine, strings, ticks, unit, vowel, wander,
)

EFFECTS: dict[str, tuple] = {}
# The game plays these a little faster or slower every time, by up to this share.
VARY: dict[str, float] = {}
# Effects that are heard in one place only. The game loads them when somebody goes there.
ONLY: dict[str, str] = {}


def effect(level: float, peak: float = -3.0, vary: float = 0.0, only: str | None = None, **options):
    """Registers an effect. `level` is its loudness in the game, in LUFS over 200 ms. `vary` is for noises
    that come often; what has a melody or a beat must keep its pitch. `only` names the place that needs it."""

    def register(build):
        EFFECTS[build.__name__] = (build, level, peak, options)
        if vary:
            VARY[build.__name__] = vary
        if only:
            ONLY[build.__name__] = only
        return build

    return register


def sparkle(rng, seconds: float, grains: int, low_step: int = 5, high_step: int = 14,
            early: float = 1.0, tau: float = 0.09) -> np.ndarray:
    """A cloud of tiny glass grains on the pentatonic scale. early > 1: most of them at the start."""
    layers = []
    for _ in range(grains):
        at = seconds * rng.random() ** early
        freq = penta(int(rng.integers(low_step, high_step + 1)), 5)
        grain = modal(freq, GLASS[:3], tau * rng.uniform(0.6, 1.4), 0.4, rng)
        layers.append((at, grain, rng.uniform(0.25, 1.0) * (1 - 0.5 * at / seconds)))
    return unit(mix(*layers))


def shimmer(rng, seconds: float, freqs, attack: float, tau: float) -> np.ndarray:
    """Soft beating cluster of high sines: moonlight."""
    t = ticks(seconds)
    out = np.zeros(len(t))
    for freq in freqs:
        for _ in range(3):
            rate, start = rng.uniform(3, 9), rng.random()
            flicker = 0.6 + 0.4 * np.sin(TAU * (rate * t + start))
            out += flicker * sine(freq * (1 + rng.uniform(-0.004, 0.004)), seconds, rng.random())
    return unit(out * np.clip(t / attack, 0, 1) ** 1.5 * np.exp(-np.maximum(t - attack, 0) / tau))


def shards(rng, seconds: float, grains: int, spread: float = 0.35, low_f: float = 1800,
           high_f: float = 9500) -> np.ndarray:
    """Falling splinters of glass."""
    layers = []
    for _ in range(grains):
        at = min(rng.exponential(spread), seconds * 0.92)
        freq = np.exp(rng.uniform(np.log(low_f), np.log(high_f)))
        tau = rng.uniform(0.012, 0.075) * (2600 / freq) ** 0.3
        layers.append((at, modal(freq, CRYSTAL[:5], tau, tau * 7, rng), rng.uniform(0.15, 1) * np.exp(-at / spread * 0.5)))
    return unit(mix(*layers))


def chirp_bird(rng, f0: float, f1: float, seconds: float) -> np.ndarray:
    """One cheeky cartoon bird tweet."""
    f = curve(seconds, (0, f0), (seconds * 0.35, f1), (seconds, f0 * 0.85), shape="exp")
    trill = 1 + 0.06 * np.sin(TAU * 38 * ticks(seconds))
    level = curve(seconds, (0, 0), (0.012, 1), (seconds * 0.6, 0.7), (seconds, 0))
    return (sine(f * trill, seconds) + 0.18 * sine(2 * f * trill, seconds)) * level


def bite(rng, pitch: float) -> np.ndarray:
    """'Nom': a soft mouth closing."""
    seconds = 0.085
    source = pulse(curve(seconds, (0, 210 * pitch), (seconds, 120 * pitch), shape="exp"), seconds, 0.4)
    source = 0.6 * source + 1.1 * noise(rng, seconds)
    mouth = curve(seconds, (0, 1500 * pitch), (0.03, 900 * pitch), (seconds, 320 * pitch), shape="exp")
    voice = band(source, mouth, 2.2) + 0.4 * band(source, mouth * 2.6, 3)
    return unit(voice * curve(seconds, (0, 0), (0.004, 1), (0.03, 0.7), (seconds, 0)))


def pop(freq: float, rise: float = 1.9, seconds: float = 0.07) -> np.ndarray:
    f = curve(seconds, (0, freq), (seconds * 0.6, freq * rise), (seconds, freq * rise), shape="exp")
    return unit(sine(f, seconds) * decay(seconds, seconds / 4.5, 0.0012))


def squeak(rng, f0: float, f1: float, f2: float, seconds: float) -> np.ndarray:
    """A mosquito says 'eek'."""
    f = curve(seconds, (0, f0), (seconds * 0.3, f1), (seconds, f2), shape="exp")
    level = curve(seconds, (0, 0), (0.008, 1), (seconds * 0.55, 0.8), (seconds, 0))
    tone = buzz(f, seconds, rng, bright=0.6, jitter=0.008, rough=0.15)
    voice = vowel(pulse(f, seconds, 0.3), "i", 1.5)
    return unit((0.6 * tone + 0.8 * unit(voice) + 0.3 * sine(f * 2, seconds)) * level)


def wing_beat(rng, seconds: float, freqs: tuple[float, float], attack: float, skin: float):
    """Soft leather pushing air: no hard attack anywhere."""
    f = curve(seconds, (0, freqs[0] * 1.3), (seconds * 0.35, freqs[1]), (seconds, freqs[0]), shape="exp")
    air = band(noise(rng, seconds, -1.5), f, 0.7) * curve(seconds, (0, 0), (attack, 1), (seconds * 0.5, 0.45), (seconds, 0))
    body = low(noise(rng, seconds, -4), 170) * curve(seconds, (0, 0), (attack * 0.8, 1), (seconds * 0.6, 0.2), (seconds, 0))
    return mix((0, unit(air), 1.0), (0, unit(body), skin))


def mosquito(rng, seconds: float, freq: float) -> np.ndarray:
    """One mosquito: restless pitch, uneven wing beats, a thin nasal body. Its end fits its start."""
    size = count(seconds)
    t = np.arange(size) / SR

    def restless(slow: float, fast: float) -> np.ndarray:
        spectrum = np.fft.rfft(rng.standard_normal(size))
        rate = np.fft.rfftfreq(size, 1 / SR)
        spectrum[(rate < slow) | (rate > fast)] = 0
        movement = np.fft.irfft(spectrum, size)
        return movement / movement.std()

    nervous = restless(18, 100)
    bend = 1 + 0.02 * restless(0.3, 7) + 0.006 * nervous
    cycles = 2 * round(freq * seconds / 2)
    f = cycles / seconds * bend / bend.mean()
    phase = np.concatenate([[0.0], np.cumsum(f[:-1])]) / SR
    wing = 2 * pulse_at(phase, f, 0.18) * (1 + 0.17 * nervous + 0.14 * np.sin(np.pi * phase))
    x = wing + 0.3 * rng.standard_normal(size) * (0.5 + 0.5 * np.sin(TAU * phase))
    laps = np.concatenate([x, x])
    return unit((band(laps, 1500, 1.2) + 0.8 * band(laps, 3000, 1.5) + 0.45 * band(laps, 5600, 1.4) + 0.3 * laps)[size:])


def splash(rng, seconds: float, size: float, drops: int, spray: float, body: float):
    """Water: a slap, foamy noise that breaks up into drops, and many small bubbles."""
    t = ticks(seconds)
    foam = signal.sosfiltfilt(signal.butter(1, 45, fs=SR, output="sos"), np.abs(rng.standard_normal(len(t))))
    foam = np.maximum(foam / foam.mean(), 0)
    slap = band(noise(rng, 0.3), 1100 / size, 0.5) * decay(0.3, 0.03 * size, 0.002)
    sweep = curve(seconds, (0, 900 / size), (0.15 * size, 3000), (seconds, 2000 / size), shape="exp")
    wash = band(noise(rng, seconds, -1.5), sweep, 0.5) * (0.4 + 0.6 * foam**1.5)
    wash *= curve(seconds, (0, 0), (0.03 * size, 1), (0.35 * seconds, 0.4), (seconds, 0)) ** 1.2
    mist = high(noise(rng, seconds), 3500) * (0.3 + 0.7 * foam**2)
    mist *= curve(seconds, (0, 0), (0.05 * size, 1), (0.4 * seconds, 0.35), (seconds, 0)) ** 1.4
    layers = [(0, unit(slap), 0.6), (0, unit(wash), 0.8), (0.01, unit(mist), spray),
              (0, boom(140 / size, 60 / size**0.4, 0.4 * size, 0.06 * size), 0.45 * body * size**0.5)]
    for _ in range(drops):
        at = 0.04 * size + rng.exponential(0.22 * seconds)
        if at < seconds * 0.95:
            freq = np.exp(rng.uniform(np.log(500), np.log(3500))) / size**0.3
            layers.append((at, bubble(freq, rng.uniform(0.004, 0.016) * size**0.3, rng.uniform(0.15, 0.8)), rng.uniform(0.06, 0.4)))
    return mix(*layers)


def croak(rng, seconds: float, rate: float, throat: tuple[float, float], ring: float, opening: float = 1.3,
          lowcut: float = 300):
    """Frog call: single clicks of the vocal cords ring in two resonances of throat and mouth."""
    out = np.zeros(count(seconds) + 3500)
    t = np.arange(3500) / SR
    at = 0.0
    while at < seconds:
        x = at / seconds
        wide = 1 + (opening - 1) * np.sin(np.pi * min(1.1 * x, 1))
        click = np.exp(-t / ring) * np.sin(TAU * (throat[0] * wide * t + 0.08 * rng.random()))
        click += 0.8 * np.exp(-t / (0.7 * ring)) * np.sin(TAU * (throat[1] * wide * t + rng.random()))
        click += 0.25 * np.exp(-t / (0.5 * ring)) * np.sin(TAU * 1.62 * throat[1] * wide * t)
        click += 0.35 * rng.standard_normal(len(t)) * np.exp(-t / 0.0015)
        start = count(at)
        swell = np.interp(x, (0, 0.5, 1), (0.2, 1, 0)) * (1 + rng.normal(0, 0.15))
        out[start : start + len(t)] += swell * click[: len(out) - start]
        at += (1 + rng.normal(0, 0.03)) / (rate * (0.92 + 0.16 * x))
    return unit(high(out, lowcut))


def kvak(rng, scale: float):
    """The Czech frog says 'kvák': a short run-up and a wide open syllable."""
    return mix(
        (0, croak(rng, 0.09, 72, (700 * scale, 1700 * scale), 0.0055 / scale, 1.2), 0.7),
        (0.12, croak(rng, 0.26, 59, (780 * scale, 1700 * scale), 0.006 / scale, 1.4), 1.0),
    )


def rolling(rng, seconds: float, strokes, tone: tuple[float, float], middle: float, crack: float, grain: float):
    """Thunder: overlapping strokes of brown noise, torn by fast random swells, darker with time."""
    t = ticks(seconds)
    level = np.zeros(len(t))
    for at, power, length in strokes:
        level += power * np.clip((t - at) / 0.012, 0, 1) * np.exp(-np.maximum(t - at, 0) / length) * (t >= at)
    torn = signal.sosfiltfilt(signal.butter(1, grain, fs=SR, output="sos"), np.abs(rng.standard_normal(len(t))))
    level *= 0.35 + 0.65 * (torn / torn.mean()) ** 2.2
    path = curve(seconds, (0, tone[0]), (seconds, tone[1]), shape="exp")
    body = low(noise(rng, seconds, -5), path, 0.6) * level
    edge = band(noise(rng, seconds, -2), path * 2.1, 0.5) * level**1.4
    snap = high(noise(rng, seconds), 1200) * level**2.4 * np.exp(-t / 0.25)
    return mix((0, unit(body), 1.0), (0, unit(edge), middle), (0, unit(snap), crack))


def creak(rng, seconds: float, slow: float, fast: float, size: float = 1.0) -> np.ndarray:
    """Old wood that rubs on wood: it sticks and slips, from `slow` to `fast` times a second."""
    rate = slow * (fast / slow) ** (0.5 + 0.5 * wander(rng, seconds, 4, False))
    slips = np.flatnonzero(np.diff(np.floor(np.cumsum(rate) / SR)))
    train = np.zeros(count(seconds))
    train[slips] = rng.uniform(0.35, 1, len(slips))
    ringing = sum(share * band(train, freq * size, 22) for freq, share in ((290, 1.0), (520, 0.8), (870, 0.7), (1420, 0.45), (2300, 0.25)))
    return unit(ringing * curve(seconds, (0, 0), (0.3 * seconds, 1), (0.75 * seconds, 0.7), (seconds, 0)))


def hiccup(rng, pitch: float) -> np.ndarray:
    """'Hik!': the voice jumps up and is cut off at once."""
    seconds = 0.13
    f = curve(seconds, (0, 190 * pitch), (0.045, 400 * pitch), (seconds, 330 * pitch), shape="exp")
    voice = vowel(pulse(f, seconds, 0.3) + 0.15 * noise(rng, seconds), "i", 0.82)
    return unit(voice * curve(seconds, (0, 0), (0.012, 1), (0.095, 0.75), (0.108, 0), (seconds, 0)))


def field(rng, freq: float, seconds: float, tau: float, depth: float):
    """Energy shield: FM metal with a falling index."""
    t = ticks(seconds)
    index = depth * np.exp(-t / (tau * 0.5))
    tone = np.sin(TAU * freq * t + index * np.sin(TAU * freq * 1.41 * t)) + 0.6 * np.sin(TAU * freq * 1.5 * t + index * np.sin(TAU * freq * 0.71 * t))
    return unit(tone * decay(seconds, tau, 0.001) * (1 + 0.25 * np.sin(TAU * 17 * t)))


def fanfare(rng, melody, chords, size: float):
    """melody: (start, length, note); chords: (start, length, notes). `size` adds players."""
    layers = []
    for at, length, name in melody:
        layers.append((at, brass(note(name), length, rng, 0.022, 0.09, 0.85 + 0.15 * size), 0.52))
        layers.append((at, celesta(note(name) * 2, 0.8, rng, 0.35), 0.2 + 0.1 * size))
        layers.append((at, strings(note(name), length + 0.05, rng, 0.04, 0.12), 0.16 * size))
    for at, length, names in chords:
        for name in names:
            layers.append((at, brass(note(name), length, rng, 0.03, 0.3, 0.6), 0.2))
            layers.append((at, strings(note(name), length + 0.15, rng, 0.06, 0.4), 0.15 + 0.08 * size))
            layers.append((at, celesta(note(name) * 2, 1.2, rng, 0.6), 0.16))
    return layers

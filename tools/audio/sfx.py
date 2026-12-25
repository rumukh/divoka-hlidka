"""All sound effects of Divoká hlídka, synthesised from scratch and deterministic.

    python tools\\audio\\sfx.py [id ...]      renders everything, or only the listed effects

Pitched effects are in C major pentatonic, so the game may shift them along that scale with
playbackRate. The number in @effect is the mix: how loud each effect should feel. The gain in the
manifest follows from it, because every file is stored at the same peak.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

from synth import (
    BAR, CRYSTAL, GLASS, METAL, SR, STONE, TAU, WOOD, band, boom, brass, bubble, buzz, celesta,
    choir, count, curve, cymbal, db, decay, drive, echoes, finish, fit, glass, harp, high, loudness,
    low, marimba, mix, modal, noise, note, peak_eq, penta, pulse, pulse_at, reverb, rng_for, saw, sine,
    spring, strings, tick, ticks, timpani, unit, vowel, wander, whoosh,
)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "audio" / "sfx"

EFFECTS: dict[str, tuple] = {}


def effect(level: float, peak: float = -3.0, **options):
    """Registers an effect. `level` is its loudness in the game, in LUFS over 200 ms."""

    def register(build):
        EFFECTS[build.__name__] = (build, level, peak, options)
        return build

    return register


# --- shared ingredients ------------------------------------------------------------------------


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


# --- flying and catching -----------------------------------------------------------------------


@effect(-22)
def dust(rng):
    # Base note C6; the game climbs the scale from here.
    freq = note("C6")
    pluck = glass(freq, 0.3, rng, tau=0.062, touch=0.35)
    air = band(noise(rng, 0.2), 9000, 1.2) * decay(0.2, 0.03, 0.002)
    return reverb(mix((0, pluck, 1), (0.001, sine(freq * 2, 0.2) * decay(0.2, 0.035), 0.25), (0, unit(air), 0.05)),
                  0.18, 0.09, seed=3)


def catch(rng, pitch: float, notes: tuple[float, float, float]):
    x = mix(
        (0, bite(rng, pitch), 0.8),
        (0, boom(230 * pitch, 95 * pitch, 0.12, 0.035, 0.02), 0.55),
        (0.078, bite(rng, pitch * 1.15), 0.55),
        (0.122, pop(430 * pitch, 2.1), 1.0),
        (0.135, squeak(rng, *notes, 0.13), 0.34),
        (0.128, glass(note("G6") * pitch, 0.18, rng, tau=0.035), 0.16),
    )
    return reverb(drive(x, 0.08), 0.16, 0.08, seed=5)


@effect(-20)
def catch_a(rng):
    return catch(rng, 1.0, (900, 1500, 760))


@effect(-20)
def catch_b(rng):
    return catch(rng, 1.12, (1150, 1250, 620))


@effect(-20)
def catch_c(rng):
    return catch(rng, 0.9, (780, 1650, 1300))


@effect(-20)
def dash(rng):
    air = whoosh(rng, 0.42, 0.085, (500, 3600, 700), q=0.9, attack_shape=0.7, release_shape=1.8)
    push = boom(190, 62, 0.25, 0.07, 0.045)
    stars = sparkle(rng, 0.24, 11, 7, 14, 1.2, 0.05)
    tone = curve(0.3, (0, note("C5")), (0.12, note("C6")), (0.3, note("C6") * 1.05), shape="exp")
    voice = (sine(tone, 0.3) + 0.4 * sine(tone * 1.5, 0.3)) * curve(0.3, (0, 0), (0.05, 1), (0.3, 0))
    x = mix((0, air, 1.0), (0, push, 0.75), (0.07, stars, 0.32), (0, unit(voice), 0.16))
    return fit(reverb(x, 0.25, 0.1, seed=4), 0.5)


@effect(-27, max_seconds=0.6)
def pass_(rng):
    air = whoosh(rng, 0.58, 0.25, (260, 1250, 210), q=1.0, attack_shape=2.2, release_shape=2.0)
    flutter = 1 + 0.18 * np.sin(TAU * 24 * ticks(0.58))
    return air * flutter


@effect(-19)
def ring(rng):
    layers = [(0, boom(120, 48, 0.7, 0.2, 0.07), 0.9), (0, low(noise(rng, 0.4), 260) * decay(0.4, 0.09), 1.1)]
    for step in range(11):
        at = 0.012 + 0.034 * step ** 0.96
        layers.append((at, glass(penta(step, 5), 0.55, rng, tau=0.11), 0.2 + 0.022 * step))
    rise = whoosh(rng, 0.62, 0.4, (700, 7000, 4200), q=0.8, attack_shape=1.6, release_shape=1.4)
    halo = shimmer(rng, 1.1, (note("C7"), note("G7"), note("E7")), 0.38, 0.22)
    layers += [(0, rise, 0.3), (0, halo, 0.2)]
    return fit(reverb(mix(*layers), 0.9, 0.2, damping=0.35, seed=11), 1.35)


@effect(-18)
def turbo_on(rng):
    seconds = 1.0
    f = curve(seconds, (0, note("C3")), (0.5, note("C5")), (seconds, note("C5")), shape="exp")
    engine = low(saw(f, seconds) + saw(f * 1.006, seconds) + 0.7 * saw(f * 1.5, seconds),
                 curve(seconds, (0, 300), (0.5, 5200), (seconds, 1500), shape="exp"), 1.6)
    engine = unit(engine) * curve(seconds, (0, 0), (0.03, 0.4), (0.46, 1), (seconds, 0))
    air = whoosh(rng, seconds, 0.47, (300, 5200, 1400), q=0.8, attack_shape=1.7, release_shape=1.5)
    burst = [(0.47, celesta(note(n), 0.6, rng, 0.3), 0.32) for n in ("C5", "G5", "C6", "E6")]
    x = mix((0, engine, 0.42), (0, air, 0.75), (0, boom(95, 45, 0.3, 0.08), 0.5),
            (0.47, boom(150, 52, 0.45, 0.13), 0.75), *burst, (0.48, sparkle(rng, 0.4, 14, 8, 15), 0.25))
    return fit(reverb(drive(x, 0.12), 0.6, 0.14, seed=12), 1.15)


@effect(-22)
def turbo_off(rng):
    seconds = 0.6
    f = curve(seconds, (0, note("C5")), (seconds, note("C3") * 0.9), shape="exp")
    wind_down = low(saw(f, seconds) + saw(f * 1.008, seconds), curve(seconds, (0, 3800), (seconds, 260), shape="exp"), 1.8)
    level = curve(seconds, (0, 0), (0.012, 1), (0.35, 0.6), (seconds, 0))
    sputter = 1 - 0.45 * (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 26), (seconds, 9))) / SR)) ** 3
    air = whoosh(rng, seconds, 0.03, (3500, 3500, 250), q=0.8, release_shape=1.3)
    puff = band(noise(rng, 0.2), 700, 0.7) * decay(0.2, 0.05, 0.01)
    x = mix((0, unit(wind_down) * level * sputter, 0.6), (0, air, 0.55), (0.56, pop(260, 0.6, 0.09), 0.5), (0.56, unit(puff), 0.28))
    return fit(reverb(x, 0.35, 0.12, seed=13), 0.85)


@effect(-19)
def echo(rng):
    seconds = 0.4
    t = ticks(seconds)
    f = note("C6") * (1 + 0.35 * np.exp(-t / 0.02))
    ping = sine(f, seconds) + 0.45 * sine(f * 1.5, seconds, 0.3) + 0.22 * sine(f * 2.76, seconds) * np.exp(-t / 0.04)
    ping *= decay(seconds, 0.062, 0.002)
    chatter = mix(*[(0.017 * k, sine(curve(0.014, (0, 5400), (0.014, 2700), shape="exp"), 0.014) * decay(0.014, 0.0045), 0.85**k) for k in range(5)])
    wave = whoosh(rng, 0.95, 0.06, (900, 3300, 240), q=1.5, attack_shape=0.8, release_shape=1.8)
    core = mix((0, unit(ping), 1.0), (0, unit(chatter), 0.22))
    x = mix((0, echoes(core, 0.19, 0.58, 5, 5200, 0.78), 1.0), (0, wave, 0.3), (0, boom(240, 90, 0.3, 0.07), 0.3))
    return fit(reverb(x, 0.9, 0.13, damping=0.4, seed=14), 1.45)


@effect(-19)
def echo_found(rng):
    layers = [(0.055 * k, celesta(note(n), 0.8, rng, 0.34), 0.6 + 0.1 * k) for k, n in enumerate(("G5", "C6", "E6", "G6"))]
    layers += [(0.2, sparkle(rng, 0.5, 20, 8, 16, 1.3), 0.4), (0, shimmer(rng, 0.9, (note("C7"), note("E7")), 0.2, 0.2), 0.18)]
    return fit(reverb(mix(*layers), 0.8, 0.2, damping=0.3, seed=15), 1.0)


@effect(-21)
def stun(rng):
    layers = [(0, spring(150, 0.55, 0.17, 12, 0.3), 0.75), (0, unit(modal(420, WOOD, 0.03, 0.2, rng)), 0.45)]
    for k in range(6):
        up = 2400 + 420 * (k % 3)
        tweet = chirp_bird(rng, up, up * 1.5, 0.085)
        orbit = 0.55 + 0.45 * np.sin(TAU * k / 3.0)
        layers.append((0.24 + 0.125 * k, tweet, (0.26 + 0.2 * orbit) * (1 - 0.09 * k)))
    return fit(reverb(mix(*layers), 0.4, 0.13, seed=16), 1.05)


@effect(-20)
def sting(rng):
    seconds = 0.14
    f = curve(seconds, (0, 2900), (0.05, 900), (seconds, 330), shape="exp")
    zap = pulse(f, seconds, 0.3) * (0.6 + 0.4 * np.sign(np.sin(TAU * 95 * ticks(seconds))))
    zap = band(zap + 0.8 * noise(rng, seconds), f * 1.8, 1.0) * curve(seconds, (0, 0), (0.002, 1), (0.08, 0.7), (seconds, 0))
    x = mix((0, unit(zap), 0.8), (0.0, tick(rng, 0.004, 7000), 0.35), (0.085, spring(205, 0.42, 0.12, 15, 0.42), 0.95),
            (0.09, pop(520, 0.45, 0.09), 0.3))
    return fit(reverb(drive(x, 0.1), 0.25, 0.1, seed=17), 0.55)


def bonk(rng, material, freq: float, tau: float, bright: float, crumbs: int):
    fur = band(noise(rng, 0.16), 620, 0.7) * curve(0.16, (0, 0), (0.006, 1), (0.16, 0), shape="smooth") ** 1.5
    knock = modal(freq, material, tau, 0.3, rng, attack=0.0012)
    layers = [(0, boom(170, 72, 0.22, 0.05, 0.025), 1.0), (0, unit(knock), bright), (0, unit(fur), 0.5)]
    for _ in range(crumbs):
        at = 0.05 + rng.exponential(0.06)
        layers.append((at, modal(rng.uniform(1500, 4200), STONE[:3], 0.008, 0.06, rng), rng.uniform(0.02, 0.09)))
    return fit(reverb(mix(*layers), 0.22, 0.1, damping=0.7, seed=18), 0.42)


@effect(-22)
def bonk_a(rng):
    return bonk(rng, WOOD, 265, 0.038, 0.62, 0)


@effect(-22)
def bonk_b(rng):
    return bonk(rng, STONE, 430, 0.02, 0.42, 9)


def wing_beat(rng, seconds: float, freqs: tuple[float, float], attack: float, skin: float):
    """Soft leather pushing air: no hard attack anywhere."""
    f = curve(seconds, (0, freqs[0] * 1.3), (seconds * 0.35, freqs[1]), (seconds, freqs[0]), shape="exp")
    air = band(noise(rng, seconds, -1.5), f, 0.7) * curve(seconds, (0, 0), (attack, 1), (seconds * 0.5, 0.45), (seconds, 0))
    body = low(noise(rng, seconds, -4), 170) * curve(seconds, (0, 0), (attack * 0.8, 1), (seconds * 0.6, 0.2), (seconds, 0))
    return mix((0, unit(air), 1.0), (0, unit(body), skin))


@effect(-29)
def flap(rng):
    return wing_beat(rng, 0.18, (300, 950), 0.045, 0.12)


@effect(-24)
def flap_big(rng):
    return mix((0, wing_beat(rng, 0.34, (230, 800), 0.07, 0.3), 1.0), (0.06, wing_beat(rng, 0.22, (500, 1700), 0.05, 0.0), 0.25))


# --- captains ----------------------------------------------------------------------------------


@effect(-21)
def captain_in(rng):
    def toot(freq, seconds):
        t = ticks(seconds)
        f = freq * (1 - 0.05 * np.exp(-t / 0.022)) * (1 + 0.011 * np.sin(TAU * 7 * t) * np.clip((t - 0.12) / 0.1, 0, 1))
        level = curve(seconds, (0, 0), (0.012, 1), (0.05, 0.8), (max(seconds - 0.04, 0.06), 0.85), (seconds, 0))
        horn = pulse(f, seconds, 0.22) + 0.5 * saw(f * 1.004, seconds)
        horn = peak_eq(band(horn, 1350, 0.9) + 0.5 * band(horn, 2900, 1.6), 1300, 5, 1.4)
        wings = buzz(f, seconds, rng, 0.8, 0.01, 0.4)
        return unit((0.75 * unit(horn) + 0.5 * wings) * level * (1 - 0.25 * (0.5 + 0.5 * np.sin(TAU * f[0] / 4 * t))))

    x = mix((0, toot(note("G4"), 0.1), 0.8), (0.115, toot(note("G4"), 0.075), 0.65), (0.2, toot(note("G4"), 0.075), 0.7),
            (0.29, toot(note("C5"), 0.16), 0.9), (0.46, toot(note("E5"), 0.46), 1.0),
            (0.46, toot(note("C5"), 0.46), 0.35))
    return fit(reverb(drive(x, 0.1), 0.3, 0.1, seed=20), 1.05)


@effect(-23)
def captain_out(rng):
    seconds = 1.0
    t = ticks(seconds)
    f = curve(seconds, (0, 760), (0.12, 980), (seconds, 230), shape="exp") * (1 + 0.05 * np.sin(TAU * np.cumsum(curve(seconds, (0, 7), (seconds, 13))) / SR))
    flutter = (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 34), (seconds, 15))) / SR)) ** 1.5
    voice = buzz(f, seconds, rng, 0.7, 0.02, 0.3)
    raspberry = band(noise(rng, seconds) + 0.6 * pulse(f / 4, seconds, 0.3), curve(seconds, (0, 1500), (seconds, 420), shape="exp"), 1.3)
    level = curve(seconds, (0, 0), (0.01, 1), (0.3, 0.75), (seconds, 0))
    x = (0.7 * voice + 0.75 * unit(raspberry)) * (0.25 + 0.75 * flutter) * level
    x = low(x, curve(seconds, (0, 9000), (seconds, 900), shape="exp"))
    return fit(reverb(mix((0, x, 1), (0, pop(900, 0.4, 0.06), 0.4)), 0.5, 0.16, seed=21), 1.05)


@effect(-24)
def target(rng):
    return reverb(mix((0, glass(note("E6"), 0.12, rng, 0.018, 0.5), 0.7), (0.034, glass(note("A6"), 0.14, rng, 0.026, 0.3), 1.0)), 0.12, 0.06, seed=22)


# --- answers -----------------------------------------------------------------------------------


@effect(-17)
def correct(rng):
    chord = ("C4", "G4", "C5", "E5", "G5", "D6")
    layers = [(0.013 * k, celesta(note(n), 1.2, rng, 0.42), 0.62 - 0.03 * k) for k, n in enumerate(chord)]
    layers += [(0.013 * k, harp(note(n), 1.1, rng, 1.0), 0.24) for k, n in enumerate(("C4", "G4", "E5"))]
    voices = choir([note(n) for n in ("C5", "E5", "G5")], 1.1, rng, "a", 0.09, 0.7)
    layers += [(0, voices, 0.17), (0.06, sparkle(rng, 0.55, 22, 7, 15, 1.4), 0.34), (0, boom(130, 65, 0.4, 0.11), 0.32)]
    return fit(reverb(mix(*layers), 0.9, 0.2, damping=0.3, seed=31), 1.2)


@effect(-15.5)
def correct_big(rng):
    layers = []
    for k, n in enumerate(("C4", "E4", "G4", "C5", "E5", "G5", "C6")):
        layers += [(0.045 * k, celesta(note(n), 1.4, rng, 0.6), 0.5), (0.045 * k, harp(note(n), 1.2, rng, 1.2), 0.22)]
    hit = 0.36
    for n in ("C4", "G4", "C5", "E5", "G5", "C6", "D6"):
        layers.append((hit, celesta(note(n), 1.6, rng, 0.8), 0.42))
    layers += [
        (hit, brass(note("C4"), 0.85, rng, 0.04, 0.5, 0.7), 0.24), (hit, brass(note("G4"), 0.85, rng, 0.04, 0.5, 0.7), 0.22),
        (hit, brass(note("E5"), 0.85, rng, 0.04, 0.5, 0.6), 0.2),
        (0, choir([note(n) for n in ("C5", "E5", "G5", "C6")], 1.7, rng, "a", 0.38, 0.9), 0.2),
        (hit, timpani(note("C2") * 2, 0.9, rng), 0.5), (hit, cymbal(1.4, rng, 0.4), 0.16),
        (hit, sparkle(rng, 1.1, 46, 7, 17, 1.2, 0.11), 0.4),
    ]
    return fit(reverb(mix(*layers), 1.2, 0.2, damping=0.3, seed=32), 2.05)


@effect(-23)
def wrong(rng):
    seconds = 0.5
    f = curve(seconds, (0, 1500), (0.08, 1150), (seconds, 330), shape="exp")
    lips = (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 44), (seconds, 17))) / SR)) ** 1.3
    air = noise(rng, seconds)
    puff = band(air, f, 1.2) + 0.5 * band(air, f * 2.3, 1.2)
    puff *= curve(seconds, (0, 0), (0.014, 1), (0.16, 0.62), (seconds, 0)) * (0.4 + 0.6 * lips)
    x = mix((0, unit(puff), 0.55), (0.0, marimba(note("G3"), 0.6, rng, 0.17), 0.8), (0.17, marimba(note("E3"), 0.8, rng, 0.24), 0.95))
    return fit(reverb(x, 0.4, 0.13, seed=33), 0.95)


@effect(-19)
def light(rng):
    layers, at = [], 0.0
    for step in range(16):
        layers.append((at, celesta(penta(step, 4), 0.7, rng, 0.3), 0.36 + 0.02 * step))
        layers.append((at, glass(penta(step + 5, 4), 0.5, rng, 0.1), 0.12))
        at += 0.085 * 0.94**step
    seconds = 1.5
    glide = curve(seconds, (0, note("C5")), (1.0, note("C6")), (seconds, note("C6")), shape="exp")
    beam = sum(sine(glide * r * (1 + d), seconds, rng.random()) for r in (1, 1.5, 2) for d in (-0.003, 0.003))
    beam = unit(beam) * curve(seconds, (0, 0), (0.6, 0.9), (1.0, 1), (seconds, 0))
    air = whoosh(rng, seconds, 0.95, (900, 8500, 6000), q=0.8, attack_shape=1.5, release_shape=1.6)
    layers += [(0, beam, 0.2), (0, air, 0.16), (0.8, sparkle(rng, 0.6, 26, 9, 17, 1.3), 0.4)]
    return fit(reverb(mix(*layers), 1.2, 0.24, damping=0.25, seed=34), 1.7)


@effect(-21)
def star(rng):
    layers = [(0, celesta(note("G6"), 0.9, rng, 0.36), 0.8), (0.07, celesta(note("C7"), 0.9, rng, 0.42), 1.0),
              (0.02, shimmer(rng, 0.9, (note("G7"), note("C7")), 0.12, 0.25), 0.26), (0.1, sparkle(rng, 0.35, 9, 11, 17), 0.25)]
    return fit(reverb(mix(*layers), 0.9, 0.22, damping=0.25, seed=35), 0.95)


@effect(-19)
def gem(rng):
    layers = []
    for k, n in enumerate(("C5", "E5", "G5", "C6", "E6")):
        stone = modal(note(n), CRYSTAL, 0.3, 1.0, rng, detune=0.0016)
        layers.append((0.082 * k, unit(stone), 0.6 + 0.08 * k))
        layers.append((0.082 * k, tick(rng, 0.006, 5200), 0.1))
    layers += [(0.33, sparkle(rng, 0.6, 24, 9, 17, 1.4), 0.36), (0, choir([note("C5"), note("G5")], 1.0, rng, "o", 0.3, 0.6), 0.12)]
    return fit(reverb(mix(*layers), 1.0, 0.22, damping=0.25, seed=36), 1.2)


@effect(-22)
def hint(rng):
    layers = [(0.1 * k, celesta(note(n), 0.9, rng, 0.3), g) for k, (n, g) in enumerate((("E5", 0.7), ("G5", 0.8), ("C6", 1.0)))]
    layers += [(0.0, choir([note("C5"), note("E5")], 0.8, rng, "u", 0.2, 0.5), 0.12), (0.2, sparkle(rng, 0.3, 7, 9, 14), 0.16)]
    return fit(reverb(mix(*layers), 0.7, 0.2, damping=0.35, seed=37), 0.95)


@effect(-20)
def slowmo_in(rng):
    seconds = 0.85
    t = ticks(seconds)
    slow = curve(seconds, (0, 1), (0.12, 0.94), (seconds, 0.22), shape="exp")
    chord = sum(saw(note(n) * slow * (1 + d), seconds, rng.random()) for n in ("C4", "G4", "C5", "E5") for d in (-0.004, 0.004))
    chord = low(chord, curve(seconds, (0, 5200), (seconds, 240), shape="exp"), 1.3)
    chord = unit(chord) * curve(seconds, (0, 0), (0.01, 1), (0.4, 0.7), (seconds, 0))
    air = whoosh(rng, seconds, 0.06, (5000, 4200, 200), q=0.9, attack_shape=0.8, release_shape=1.4)
    layers = [(0, chord, 0.5), (0, air, 0.6), (0.05, sine(curve(0.8, (0, 105), (0.8, 40), shape="exp"), 0.8) * curve(0.8, (0, 0), (0.1, 1), (0.8, 0)), 0.65)]
    at, gap = 0.03, 0.045
    while at < 0.8:
        layers.append((at, unit(modal(1900 * (1 - 0.55 * at / 0.8), WOOD, 0.012, 0.08, rng)), 0.34))
        at += gap
        gap *= 1.42
    return fit(reverb(mix(*layers), 0.7, 0.2, damping=0.6, seed=38), 1.0)


@effect(-21)
def slowmo_out(rng):
    seconds = 0.6
    quick = curve(seconds, (0, 0.25), (seconds * 0.85, 1), (seconds, 1), shape="exp")
    chord = sum(saw(note(n) * quick * (1 + d), seconds, rng.random()) for n in ("C4", "G4", "C5", "E5") for d in (-0.004, 0.004))
    chord = unit(low(chord, curve(seconds, (0, 260), (seconds, 5600), shape="exp"), 1.3)) * curve(seconds, (0, 0), (0.03, 0.4), (0.48, 1), (seconds, 0))
    air = whoosh(rng, seconds + 0.1, 0.5, (240, 5200, 2500), q=0.9, attack_shape=1.8, release_shape=1.2)
    layers = [(0, chord, 0.42), (0, air, 0.7)]
    at, gap = 0.0, 0.15
    while at < 0.5:
        layers.append((at, unit(modal(900 + 1900 * at, WOOD, 0.012, 0.08, rng)), 0.36))
        at += gap
        gap *= 0.74
        gap = max(gap, 0.022)
    layers += [(0.5, celesta(note("C6"), 0.4, rng, 0.2), 0.36), (0.5, celesta(note("G6"), 0.4, rng, 0.2), 0.26), (0.49, boom(150, 60, 0.2, 0.06), 0.45)]
    return fit(reverb(mix(*layers), 0.4, 0.14, seed=39), 0.85)


# --- lock, gate, world -------------------------------------------------------------------------


@effect(-22)
def key(rng):
    x = mix((0, unit(modal(note("A5"), WOOD, 0.014, 0.09, rng)), 0.8), (0, glass(note("A6"), 0.1, rng, 0.016, 0.4), 0.35), (0, boom(300, 160, 0.05, 0.012), 0.3))
    return reverb(x, 0.1, 0.05, seed=41)


@effect(-23)
def key_del(rng):
    bend = curve(0.12, (0, 1.0), (0.12, 0.7), shape="exp")
    x = mix((0, unit(modal(note("E5"), WOOD, 0.018, 0.12, rng, bend)), 0.9), (0.0, band(noise(rng, 0.07), 1800, 0.8) * decay(0.07, 0.016), 0.9))
    return reverb(x, 0.1, 0.05, seed=42)


@effect(-18)
def lock_ok(rng):
    def clack(freq, tau, gain_low):
        return mix((0, unit(modal(freq, METAL, tau, 0.25, rng)), 0.6), (0, tick(rng, 0.005, 3200), 0.5), (0, boom(210, 90, 0.12, 0.03), gain_low))

    slide = band(noise(rng, 0.17), curve(0.17, (0, 1400), (0.17, 2700), shape="exp"), 1.6) * curve(0.17, (0, 0), (0.05, 1), (0.17, 0))
    layers = [(0, clack(980, 0.02, 0.2), 0.55), (0.075, clack(1130, 0.02, 0.2), 0.6), (0.15, clack(1290, 0.022, 0.2), 0.65),
              (0.19, unit(slide), 0.24), (0.35, clack(410, 0.05, 1.1), 1.0)]
    for k, n in enumerate(("C5", "G5", "C6", "E6", "G6")):
        layers.append((0.4 + 0.03 * k, celesta(note(n), 0.8, rng, 0.28), 0.4))
    layers.append((0.45, sparkle(rng, 0.4, 16, 8, 16, 1.3), 0.3))
    return fit(reverb(mix(*layers), 0.7, 0.17, damping=0.4, seed=43), 1.1)


@effect(-23)
def lock_no(rng):
    def thunk(freq, gain):
        return low(mix((0, unit(modal(freq, METAL, 0.03, 0.2, rng)), 0.5), (0, boom(165, 78, 0.18, 0.045), 1.0)), 1500) * gain

    rattle = mix(*[(0.02 + 0.021 * k, unit(modal(720 + 60 * k, METAL[:4], 0.008, 0.05, rng)), 0.7**k) for k in range(4)])
    return fit(reverb(mix((0, thunk(300, 1.0), 1), (0.115, thunk(260, 0.75), 1), (0, low(rattle, 2200), 0.16)), 0.2, 0.1, damping=0.8, seed=44), 0.42)


@effect(-18)
def gate_open(rng):
    seconds = 2.2
    weight = 0.5 + 0.5 * np.abs(wander(rng, seconds, 8, False))
    rumble = low(noise(rng, seconds, -5), 220) * weight
    grains = np.zeros(count(seconds) + count(0.1))
    at = 0.0
    while at < seconds:
        piece = modal(np.exp(rng.uniform(np.log(260), np.log(1500))), STONE[:4], rng.uniform(0.004, 0.016), 0.09, rng)
        start = count(at)
        grains[start : start + len(piece)] += rng.uniform(0.2, 1) * piece
        at += rng.exponential(0.0045)
    grit = 0.3 + 0.7 * np.abs(wander(rng, seconds, 60, False))
    scrape = band(noise(rng, seconds), 850 * 2 ** (0.5 * wander(rng, seconds, 4, False)), 1.4) * grit * weight
    level = curve(seconds, (0, 0.3), (0.22, 1), (1.8, 0.9), (seconds, 0))
    body = (0.85 * unit(rumble) + 0.6 * unit(grains[: count(seconds)]) + 0.38 * unit(scrape)) * level
    stop = mix((0, boom(120, 42, 0.6, 0.15), 1.0), (0, low(noise(rng, 0.3), 700) * decay(0.3, 0.05), 1.0))
    x = mix((0, body, 0.75), (0, boom(105, 50, 0.4, 0.1), 0.7), (0, unit(modal(230, STONE, 0.03, 0.2, rng)), 0.35), (2.0, stop, 0.9))
    return fit(reverb(drive(x, 0.12), 0.9, 0.16, damping=0.65, seed=45), 2.3)


@effect(-19)
def crystal_break(rng):
    crack = high(noise(rng, 0.12), 2400) * decay(0.12, 0.016, 0.0004)
    chord = mix(*[(0.004 * k, unit(modal(note(n), CRYSTAL, 0.11, 0.6, rng)), 0.7) for k, n in enumerate(("G5", "C6", "E6"))])
    x = mix((0, unit(crack), 0.75), (0, chord, 0.42), (0.004, shards(rng, 0.75, 64, 0.13), 0.9), (0, boom(210, 80, 0.2, 0.05), 0.5))
    return fit(reverb(x, 0.6, 0.15, damping=0.2, seed=46), 0.95)


@effect(-19)
def crystal_fall(rng):
    seconds = 0.95
    t = ticks(seconds)
    f = curve(seconds, (0, 2350), (seconds, 560), shape="exp") * (1 + (0.006 + 0.02 * t) * np.sin(TAU * 6.5 * t))
    whistle = sine(f, seconds) + 0.12 * sine(2 * f, seconds) + 1.6 * band(noise(rng, seconds), f, 9)
    whistle = unit(whistle) * curve(seconds, (0, 0), (0.05, 0.35), (0.85, 1), (seconds, 0.4))
    hit = mix((0, boom(170, 50, 0.5, 0.1), 1.0), (0, unit(high(noise(rng, 0.12), 2000) * decay(0.12, 0.018, 0.0004)), 0.6),
              (0, unit(modal(note("C5"), CRYSTAL, 0.16, 0.7, rng)), 0.4), (0.01, shards(rng, 0.7, 56, 0.14), 0.75))
    return fit(reverb(mix((0, whistle, 0.36), (seconds - 0.02, hit, 1.0)), 0.7, 0.16, damping=0.3, seed=47), 1.5)


def splash(rng, seconds: float, size: float, drops: int, spray: float, body: float):
    """Water: a slap, foamy noise that breaks up into drops, and many small bubbles."""
    t = ticks(seconds)
    foam = signal.sosfiltfilt(signal.butter(1, 45, fs=SR, output="sos"), np.abs(rng.standard_normal(len(t))))
    foam /= foam.mean()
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


@effect(-22)
def splash_s(rng):
    return fit(reverb(splash(rng, 0.6, 1.0, 75, 0.65, 0.35), 0.35, 0.08, damping=0.4, seed=48), 0.68)


@effect(-17)
def splash_l(rng):
    second = splash(rng, 1.0, 1.4, 90, 0.8, 0.2)
    x = mix((0, splash(rng, 1.6, 2.1, 240, 0.75, 0.7), 1.0), (0.42, second, 0.4))
    return fit(reverb(drive(x, 0.06), 0.8, 0.12, damping=0.5, seed=49), 1.65)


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


@effect(-23)
def frog_a(rng):
    return fit(reverb(kvak(np.random.default_rng(7), 1.3), 0.4, 0.1, damping=0.5, seed=50), 0.5)


@effect(-23)
def frog_b(rng):
    return fit(reverb(kvak(np.random.default_rng(7), 1.05), 0.4, 0.1, damping=0.5, seed=51), 0.52)


@effect(-17, fade=0.9)
def bell(rng):
    # Strike note A3: hum A2, prime A3, minor third C4, fifth E4, nominal A4. All in the scale.
    strike = note("A3")
    partials = (
        (0.5, 0.75, 3.4), (1.0, 0.8, 2.0), (1.189, 0.85, 1.7), (1.498, 0.38, 1.1), (2.0, 1.0, 1.25),
        (2.51, 0.32, 0.7), (2.66, 0.3, 0.6), (3.01, 0.42, 0.55), (4.17, 0.36, 0.38), (5.43, 0.26, 0.26),
        (6.79, 0.18, 0.18), (8.21, 0.12, 0.12), (9.7, 0.08, 0.09),
    )
    seconds = 4.0
    ringing = modal(strike, partials, 1.0, seconds, rng, attack=0.003, detune=0.0011)
    clapper = mix((0, unit(modal(1450, METAL, 0.02, 0.2, rng)), 0.4), (0, low(noise(rng, 0.1), 2600) * decay(0.1, 0.012), 1.0), (0, boom(120, 70, 0.2, 0.05), 0.5))
    return fit(reverb(mix((0, unit(ringing), 1.0), (0, clapper, 0.3)), 1.6, 0.15, damping=0.6, seed=52), 4.0)


@effect(-24)
def gear(rng):
    def tooth(ratio, gain):
        return mix((0, unit(modal(3300 * ratio, METAL, 0.008, 0.1, rng)), 0.5), (0, unit(modal(1100 * ratio, WOOD, 0.01, 0.1, rng)), 0.45),
                   (0, tick(rng, 0.003, 6000), 0.6), (0, boom(240 * ratio, 120, 0.06, 0.012), 0.35)) * gain

    return fit(reverb(mix((0, tooth(1.0, 1.0), 1), (0.042, tooth(0.87, 0.55), 1)), 0.18, 0.08, seed=53), 0.2)


# --- storm and boss ----------------------------------------------------------------------------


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


@effect(-18, fade=0.7)
def thunder_a(rng):
    strokes = [(0, 1.0, 0.3), (0.25, 0.8, 0.4), (0.6, 1.0, 0.5), (1.2, 0.7, 0.6), (1.8, 0.35, 0.4)]
    x = mix((0, rolling(rng, 2.6, strokes, (1300, 260), 0.55, 0.28, 45), 1.0), (0, boom(95, 36, 0.9, 0.25, 0.06), 0.4))
    return fit(reverb(drive(x, 0.08), 2.6, 0.32, damping=0.8, gap=0.02, seed=54), 2.25)


@effect(-21, fade=0.9)
def thunder_b(rng):
    strokes = [(0, 0.5, 0.5), (0.3, 0.8, 0.5), (0.7, 1.0, 0.6), (1.2, 0.8, 0.6), (1.8, 0.6, 0.5)]
    return fit(reverb(rolling(rng, 2.7, strokes, (700, 200), 0.6, 0.06, 30), 3.0, 0.42, damping=0.8, gap=0.03, seed=55), 2.3)


@effect(-18)
def lightning(rng):
    seconds = 0.42
    size = count(seconds)
    train = np.zeros(size)
    at = 0.0
    while at < 0.36:
        train[count(at)] = rng.uniform(0.4, 1) * rng.choice([-1, 1]) * np.exp(-at / 0.16)
        at += rng.exponential(0.0024 + 0.012 * at)
    crackle = high(signal.lfilter([1], [1, -0.72], train), 1100) + 0.4 * band(train, 3800, 1.5)
    tear = high(noise(rng, seconds), 1500) * decay(seconds, 0.045, 0.0006)
    f = curve(0.16, (0, 4200), (0.16, 380), shape="exp")
    zap = band(pulse(f, 0.16, 0.2) + 0.5 * noise(rng, 0.16), f, 1.4) * decay(0.16, 0.05)
    x = mix((0, unit(crackle), 0.8), (0, unit(tear), 0.75), (0, unit(zap), 0.35), (0.012, boom(130, 42, 0.6, 0.13, 0.05), 0.8), (0.03, rolling(rng, 0.9, [(0, 1, 0.2), (0.25, 0.5, 0.25)], (900, 300), 0.5, 0.2, 45), 0.5))
    return fit(reverb(drive(x, 0.2), 0.8, 0.16, damping=0.5, seed=56), 0.85)


def field(rng, freq: float, seconds: float, tau: float, depth: float):
    """Energy shield: FM metal with a falling index."""
    t = ticks(seconds)
    index = depth * np.exp(-t / (tau * 0.5))
    tone = np.sin(TAU * freq * t + index * np.sin(TAU * freq * 1.41 * t)) + 0.6 * np.sin(TAU * freq * 1.5 * t + index * np.sin(TAU * freq * 0.71 * t))
    return unit(tone * decay(seconds, tau, 0.001) * (1 + 0.25 * np.sin(TAU * 17 * t)))


@effect(-19)
def shield_hit(rng):
    x = mix((0, field(rng, note("A3"), 0.7, 0.16, 5), 0.7), (0, boom(210, 74, 0.25, 0.06), 0.8), (0, tick(rng, 0.01, 2600), 0.4),
            (0.01, unit(modal(note("E6"), CRYSTAL, 0.09, 0.5, rng, detune=0.003)), 0.28), (0.02, unit(band(noise(rng, 0.4), curve(0.4, (0, 4500), (0.4, 900), shape="exp"), 2) * decay(0.4, 0.09)), 0.2))
    return fit(reverb(x, 0.6, 0.16, damping=0.3, seed=57), 0.8)


@effect(-16)
def shield_break(rng):
    fall = curve(0.8, (0, 1.0), (0.8, 0.25), shape="exp")
    drone = sum(saw(note(n) * fall, 0.8, rng.random()) for n in ("A3", "E4", "C5"))
    drone = unit(low(drone, curve(0.8, (0, 5000), (0.8, 300), shape="exp"), 1.4)) * decay(0.8, 0.25)
    chord = [(0.02 + 0.02 * k, celesta(note(n), 1.0, rng, 0.5), 0.3) for k, n in enumerate(("C5", "E5", "G5", "C6"))]
    x = mix((0, field(rng, note("A3"), 0.6, 0.12, 8), 0.4), (0, unit(high(noise(rng, 0.2), 1900) * decay(0.2, 0.03, 0.0005)), 0.65), (0, drone, 0.28),
            (0.0, boom(165, 40, 0.7, 0.18), 1.0), (0.015, shards(rng, 1.2, 120, 0.24, 1500), 0.85), *chord)
    return fit(reverb(drive(x, 0.12), 1.0, 0.18, damping=0.25, seed=58), 1.45)


@effect(-18)
def boss_hit(rng):
    cry = curve(0.42, (0, 700), (0.09, 1350), (0.2, 1050), (0.42, 520), shape="exp") * (1 + 0.035 * np.sin(TAU * 19 * ticks(0.42)))
    shriek = 0.6 * buzz(cry, 0.42, rng, 0.8, 0.01, 0.3) + 0.8 * unit(vowel(pulse(cry, 0.42, 0.3), "a", 1.6))
    shriek *= curve(0.42, (0, 0), (0.02, 1), (0.26, 0.8), (0.42, 0))
    x = mix((0, boom(190, 58, 0.35, 0.09), 1.0), (0, unit(modal(330, WOOD, 0.035, 0.25, rng)), 0.6), (0, tick(rng, 0.012, 2200), 0.35),
            (0.07, unit(shriek), 0.5), (0.05, spring(118, 0.5, 0.15, 11, 0.32), 0.3), (0, cymbal(0.6, rng, 0.12), 0.18))
    return fit(reverb(drive(x, 0.12), 0.5, 0.14, seed=59), 0.8)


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


@effect(-21)
def swarm_in(rng):
    """They come one after another. Many at the same time would only sound like a siren."""
    seconds = 1.9
    t = ticks(seconds)
    out = np.zeros(count(seconds))
    passes = ((500, 0.3, 0.15, 0.35), (640, 0.6, 0.14, 0.5), (560, 0.9, 0.15, 0.65), (690, 1.15, 0.13, 0.75), (520, 1.38, 0.14, 0.9), (610, 1.6, 0.15, 1.0))
    for freq, near, width, power in passes:
        out += mosquito(rng, seconds, freq) * power * np.exp(-(((t - near) / width) ** 2))
    return fit(reverb(out * curve(seconds, (0, 0.6), (1.2, 1), (1.78, 1), (seconds, 0)), 0.4, 0.06, seed=60), 1.85)


# --- interface ---------------------------------------------------------------------------------


@effect(-27)
def ui_move(rng):
    return mix((0, glass(note("G6"), 0.07, rng, 0.012, 0.5), 0.8), (0, unit(modal(note("G5"), WOOD, 0.007, 0.05, rng)), 0.5))


@effect(-22)
def ui_ok(rng):
    x = mix((0, celesta(note("G5"), 0.3, rng, 0.09), 0.75), (0.062, celesta(note("C6"), 0.4, rng, 0.13), 1.0), (0.062, glass(note("C7"), 0.25, rng, 0.05), 0.2))
    return fit(reverb(x, 0.3, 0.12, seed=61), 0.4)


@effect(-24)
def ui_back(rng):
    x = mix((0, marimba(note("C6"), 0.2, rng, 0.05), 0.8), (0.055, marimba(note("G5"), 0.25, rng, 0.07), 1.0))
    return fit(reverb(x, 0.22, 0.1, seed=62), 0.28)


@effect(-23)
def ui_open(rng):
    air = whoosh(rng, 0.32, 0.12, (500, 3000, 1500), q=0.8)
    layers = [(0, air, 0.42)] + [(0.035 * k, celesta(note(n), 0.5, rng, 0.17), 0.5) for k, n in enumerate(("C5", "G5", "D6"))]
    return fit(reverb(mix(*layers), 0.4, 0.15, seed=63), 0.55)


@effect(-20)
def coin(rng):
    def clink(freq, tau):
        ratios = ((1, 1, 1), (1.29, 0.7, 0.9), (1.71, 0.55, 0.7), (2.36, 0.5, 0.6), (3.05, 0.3, 0.4))
        return unit(modal(freq, ratios, tau, 0.35, rng, detune=0.001))

    x = mix((0, clink(3150, 0.05), 0.6), (0, tick(rng, 0.004, 7000), 0.3), (0.062, clink(3720, 0.07), 0.75), (0.1, clink(2890, 0.05), 0.4),
            (0.06, celesta(note("E6"), 0.4, rng, 0.2), 0.5), (0.12, celesta(note("A6"), 0.5, rng, 0.28), 0.55), (0, unit(low(noise(rng, 0.12), 900) * decay(0.12, 0.03, 0.004)), 0.25))
    return fit(reverb(x, 0.35, 0.12, damping=0.3, seed=64), 0.6)


@effect(-22)
def equip(rng):
    rustle = band(noise(rng, 0.26), curve(0.26, (0, 1500), (0.12, 3800), (0.26, 2200), shape="exp"), 0.8)
    rustle *= curve(0.26, (0, 0.25), (0.045, 1), (0.13, 0.35), (0.18, 0.8), (0.26, 0)) * (0.55 + 0.45 * np.abs(wander(rng, 0.26, 90, False)))
    x = mix((0, unit(rustle), 0.5), (0.2, pop(380, 1.8), 0.7), (0.21, celesta(note("C6"), 0.4, rng, 0.2), 0.5), (0.25, celesta(note("G6"), 0.4, rng, 0.2), 0.42), (0.24, sparkle(rng, 0.2, 7, 9, 15), 0.22))
    return fit(reverb(x, 0.3, 0.12, seed=65), 0.62)


@effect(-23)
def page(rng):
    seconds = 0.38
    sweep = curve(seconds, (0, 1700), (0.17, 4200), (seconds, 2300), shape="exp")
    grit = 0.45 + 0.55 * np.abs(wander(rng, seconds, 150, False))
    sheet = (band(noise(rng, seconds), sweep, 0.7) + 0.4 * band(noise(rng, seconds), 850, 0.8)) * grit
    sheet *= curve(seconds, (0, 0), (0.02, 0.5), (0.17, 1), (0.27, 0.4), (seconds, 0))
    slap = band(noise(rng, 0.12), 750, 0.7) * decay(0.12, 0.022, 0.002)
    x = mix((0, unit(sheet), 0.75), (0.265, unit(slap), 0.55), (0.265, boom(190, 95, 0.1, 0.025), 0.35), (0.27, glass(note("C6"), 0.2, rng, 0.05), 0.07))
    return fit(reverb(x, 0.22, 0.09, seed=66), 0.5)


@effect(-25)
def count_(rng):
    x = mix((0, glass(note("C7"), 0.06, rng, 0.012, 0.35), 0.7), (0, unit(modal(note("C6"), WOOD, 0.008, 0.05, rng)), 0.6))
    return x


@effect(-18)
def unlock(rng):
    click = mix((0, unit(modal(1250, METAL, 0.014, 0.12, rng)), 0.5), (0, boom(240, 110, 0.1, 0.025), 0.6), (0, tick(rng, 0.005, 3600), 0.4))
    layers = [(0, click, 0.8), (0.03, whoosh(rng, 0.5, 0.3, (700, 6000, 3500), q=0.8), 0.22)]
    for k, n in enumerate(("G4", "C5", "E5", "G5", "C6", "E6")):
        layers.append((0.09 + 0.05 * k, celesta(note(n), 1.0, rng, 0.36), 0.42 + 0.03 * k))
    layers += [(0.12, choir([note("C5"), note("E5"), note("G5")], 1.1, rng, "a", 0.22, 0.7), 0.17), (0.36, sparkle(rng, 0.6, 26, 8, 17, 1.3), 0.36)]
    return fit(reverb(mix(*layers), 0.9, 0.2, damping=0.3, seed=67), 1.25)


# --- medals ------------------------------------------------------------------------------------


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


@effect(-18)
def medal_1(rng):
    layers = fanfare(rng, [(0, 0.15, "G4"), (0.17, 0.75, "C5")], [(0.17, 0.75, ("C4", "E4", "G4"))], 0.2)
    layers += [(0.17, timpani(note("C3"), 0.7, rng, 0.25), 0.4), (0.2, sparkle(rng, 0.4, 8, 6, 12), 0.14)]
    return fit(reverb(mix(*layers), 0.9, 0.18, damping=0.4, seed=71), 1.3)


@effect(-17)
def medal_2(rng):
    layers = fanfare(rng, [(0, 0.13, "G4"), (0.15, 0.13, "C5"), (0.3, 0.85, "E5")], [(0.3, 0.85, ("C4", "G4", "C5"))], 0.5)
    layers += [(0, timpani(note("G2"), 0.4, rng, 0.2), 0.3), (0.3, timpani(note("C3"), 0.8, rng, 0.3), 0.46), (0.3, cymbal(0.8, rng, 0.2), 0.12), (0.34, sparkle(rng, 0.6, 18, 7, 14), 0.24)]
    return fit(reverb(mix(*layers), 1.0, 0.18, damping=0.4, seed=72), 1.4)


@effect(-16)
def medal_3(rng):
    melody = [(0, 0.12, "G4"), (0.14, 0.12, "C5"), (0.28, 0.12, "E5"), (0.42, 0.26, "G5"), (0.7, 0.12, "E5"), (0.84, 0.95, "G5")]
    chords = [(0.42, 0.26, ("C4", "G4", "C5")), (0.84, 0.95, ("C4", "G4", "C5", "E5"))]
    layers = fanfare(rng, melody, chords, 0.8)
    layers += [(0.42, timpani(note("G2"), 0.5, rng, 0.2), 0.42), (0.84, timpani(note("C3"), 1.0, rng, 0.36), 0.55), (0.84, cymbal(1.2, rng, 0.35), 0.18), (0.88, sparkle(rng, 0.8, 36, 7, 16, 1.2), 0.32)]
    return fit(reverb(mix(*layers), 1.2, 0.18, damping=0.4, seed=73), 1.9)


@effect(-15)
def medal_4(rng):
    melody = [
        (0.0, 0.11, "G4"), (0.13, 0.11, "C5"), (0.26, 0.11, "E5"), (0.39, 0.22, "G5"), (0.63, 0.11, "E5"),
        (0.76, 0.3, "A5"), (1.08, 0.11, "G5"), (1.21, 0.11, "A5"), (1.34, 1.2, "C6"),
    ]
    chords = [(0.39, 0.24, ("C4", "G4", "C5")), (0.76, 0.3, ("F3", "C4", "F4", "A4")), (1.08, 0.24, ("G3", "D4", "G4", "B4")), (1.34, 1.2, ("C3", "G3", "C4", "E4", "G4"))]
    layers = fanfare(rng, melody, chords, 1.0)
    for k in range(13):
        layers.append((1.0 + 0.027 * k, harp(penta(k, 4), 0.9, rng, 1.0), 0.16))
    roll = mix(*[(0.055 * k, timpani(note("G2"), 0.3, rng, 0.12), 0.4 + 0.1 * k) for k in range(6)])
    layers += [
        (1.0, unit(roll), 0.3), (1.34, timpani(note("C3"), 1.4, rng, 0.5), 0.6), (1.34, cymbal(1.8, rng, 0.55), 0.24),
        (1.3, choir([note(n) for n in ("C5", "E5", "G5", "C6")], 1.5, rng, "a", 0.15, 0.9), 0.22), (1.4, sparkle(rng, 1.2, 70, 7, 18, 1.1, 0.12), 0.36),
    ]
    return fit(reverb(mix(*layers), 1.4, 0.19, damping=0.35, seed=74), 2.6)


def render(ids: list[str]) -> dict[str, dict]:
    """Writes the files and returns their manifest entries."""
    OUT.mkdir(parents=True, exist_ok=True)
    entries = {}
    for name, (build, level, peak, options) in EFFECTS.items():
        name = name.rstrip("_")
        if ids and name not in ids:
            continue
        sound = finish(build(rng_for(name)), peak, **options)
        sf.write(OUT / f"{name}.wav", sound, SR, subtype="PCM_16")
        entries[name] = {
            "file": f"sfx/{name}.wav",
            "gain": round(min(db(level - loudness(sound)), 1.0), 2),
            "duration": round(len(sound) / SR, 3),
        }
    return entries


if __name__ == "__main__":
    done = render(sys.argv[1:])
    size = sum((OUT / Path(item["file"]).name).stat().st_size for item in done.values())
    for name, item in done.items():
        print(f"{name:14} {item['duration']:6.3f} s  gain {item['gain']:.2f}")
    print(f"{len(done)} effects, {sum(i['duration'] for i in done.values()):.1f} s, {size / 1e6:.2f} MB")

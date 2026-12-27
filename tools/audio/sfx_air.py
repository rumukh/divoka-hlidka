"""Effects of the flight: close passes, golden mosquitoes, drops, jets, breaking things, secret doors.

What is heard often is short and soft and comes in variants (`name_a`, `name_b`, ...). The game plays
`name` and gets another one every time.
"""

from __future__ import annotations

import numpy as np
from scipy import signal

from parts import effect, mosquito, pop, rolling, shards, shimmer, sparkle
from synth import (
    GLASS, METAL, SR, STONE, TAU, WOOD, band, boom, bubble, celesta, choir, count, curve, decay,
    drive, fit, glass, harp, high, low, marimba, mix, modal, noise, note, penta, phase_of, pulse,
    pulse_at, reverb, saw, sine, spring, tick, ticks, unit, wander, whoosh,
)

# --- ingredients -------------------------------------------------------------------------------


def torn(rng, seconds: float, rate: float, power: float = 1.5) -> np.ndarray:
    """A restless level around 1: noise that breaks up into spray, crumbs or flames."""
    level = signal.sosfiltfilt(signal.butter(1, rate, fs=SR, output="sos"), np.abs(rng.standard_normal(count(seconds))))
    return np.maximum(level / level.mean(), 0) ** power


def crumbs(rng, grains: int, spread: float, seconds: float, material, freqs, taus) -> np.ndarray:
    """Splinters and pebbles: many small knocks that become rarer and softer."""
    layers = []
    for _ in range(grains):
        at = min(rng.exponential(spread), seconds * 0.95)
        tau = rng.uniform(*taus)
        knock = modal(np.exp(rng.uniform(*np.log(freqs))), material, tau, tau * 8 + 0.01, rng)
        layers.append((at, knock, rng.uniform(0.15, 1) * np.exp(-0.6 * at / spread)))
    return unit(mix(*layers))


def gravel(rng, times, freqs, taus, q: float = 1.6) -> np.ndarray:
    """Many tiny bursts of noise, each with a colour of its own: stones on stones, embers, sparks.
    `times` are pairs (seconds, loudness)."""
    out = np.zeros(count(max(at for at, _ in times) + 8 * max(taus)) + 8)
    for at, level in times:
        tau = rng.uniform(*taus)
        burst = band(noise(rng, 7 * tau), np.exp(rng.uniform(*np.log(freqs))), q) * decay(7 * tau, tau, 0.0003)
        start = count(at)
        out[start : start + len(burst)] += level * unit(burst)
    return unit(out)


def breath(rng, seconds: float, path, attack: float, tau: float) -> np.ndarray:
    """Air that is let out: soft, without a knock at the start."""
    air = noise(rng, seconds, -1)
    t = ticks(seconds)
    level = (0.5 - 0.5 * np.cos(np.pi * np.clip(t / attack, 0, 1))) * np.exp(-np.maximum(t - attack, 0) / tau)
    return unit((band(air, path, 0.8) + 0.45 * band(air, path * 3.1, 0.8)) * level * np.clip((seconds - t) / 0.05, 0, 1))


def flyby(rng, seconds: float, at: float, width: float, freq: float, bend: float, body: float = 0.3) -> np.ndarray:
    """Air torn by something that passes the ear: it swells like 1/distance and drops in pitch as it goes by."""
    way = (ticks(seconds) - at) / width
    near = 1 / (1 + way**2)
    centre = freq * 2 ** (-bend * way / np.sqrt(1 + way**2))
    source = noise(rng, seconds, -1.5)
    air = band(source, centre, 1.7) + 0.5 * band(source, centre * 2.4, 1.1) + 0.22 * high(source, 5200)
    press = low(noise(rng, seconds, -4), 230)
    edge = np.clip(ticks(seconds) / 0.02, 0, 1) * np.clip((seconds - ticks(seconds)) / 0.06, 0, 1)
    return (unit(air) * near**1.1 + body * unit(press) * near**2) * edge


# --- skill -------------------------------------------------------------------------------------


@effect(-26, vary=0.08)
def near_a(rng):
    return flyby(rng, 0.42, 0.16, 0.056, 1800, 0.85)


@effect(-26, vary=0.08)
def near_b(rng):
    return flyby(rng, 0.5, 0.19, 0.07, 1350, 0.8, 0.45)


@effect(-26, vary=0.08)
def near_c(rng):
    # Two edges, one right after the other.
    return mix((0, flyby(rng, 0.34, 0.12, 0.038, 2200, 0.7), 0.6), (0.09, flyby(rng, 0.42, 0.14, 0.05, 1600, 0.9, 0.4), 1.0))


@effect(-25)
def pass_(rng):
    def chime(name: str, tau: float) -> np.ndarray:
        partials = ((1, 1, 1), (2.0, 0.1, 0.6), (3.93, 0.14, 0.22), (9.2, 0.03, 0.08))
        return unit(modal(note(name), partials, tau, 0.6, rng, attack=0.003, detune=0.0012))

    air = whoosh(rng, 0.24, 0.06, (900, 3200, 1600), q=0.7)
    return fit(reverb(mix((0, chime("A5", 0.1), 0.75), (0.09, chime("E6", 0.15), 1.0), (0, air, 0.09)), 0.45, 0.14, damping=0.3, seed=81), 0.55)


def horn(rng, freq: float, seconds: float, power: float = 1.0, release: float = 0.05) -> np.ndarray:
    """A small brass note. Its envelope also fits very short ones."""
    t = ticks(seconds)
    level = np.clip(t / 0.012, 0, 1) * np.clip((seconds - t) / release, 0, 1) * (0.8 + 0.2 * np.exp(-t / 0.05))
    scoop = 1 - 0.02 * np.exp(-t / 0.02)
    tone = sum(saw(freq * (1 + d) * scoop, seconds, rng.random()) for d in (-0.002, 0.0, 0.0023))
    tone = low(tone, 450 + 4800 * power * level**1.5, 0.8)
    return unit((tone + 0.9 * band(tone, 1250, 1.1) + 0.5 * band(tone, 2700, 1.5)) * level)


@effect(-18)
def formation(rng):
    layers = []
    for at, length, name in ((0, 0.075, "G4"), (0.09, 0.075, "C5"), (0.18, 0.075, "E5"), (0.27, 0.36, "G5")):
        layers += [(at, horn(rng, note(name), length, release=0.03 if length < 0.1 else 0.2), 0.5), (at, celesta(note(name) * 2, 0.5, rng, 0.2), 0.32)]
    layers += [(0.27, horn(rng, note("C5"), 0.36, 0.7, 0.2), 0.22), (0.27, horn(rng, note("E5"), 0.36, 0.7, 0.2), 0.18)]
    layers += [(0.29, sparkle(rng, 0.35, 14, 8, 15, 1.3, 0.06), 0.24), (0.27, boom(150, 74, 0.25, 0.06), 0.3)]
    return fit(reverb(mix(*layers), 0.5, 0.15, damping=0.35, seed=82), 0.9)


# --- golden mosquitoes -------------------------------------------------------------------------


def clink(rng, freq: float, tau: float) -> np.ndarray:
    """A coin that falls on others."""
    ratios = ((1, 1, 1), (1.29, 0.7, 0.9), (1.71, 0.55, 0.7), (2.36, 0.5, 0.6), (3.05, 0.3, 0.4))
    return unit(modal(freq, ratios, tau, tau * 7, rng, detune=0.001))


@effect(-20)
def gold_start(rng):
    seconds = 1.0
    layers = [(0.042 * k, glass(note("E6" if k % 2 else "G6"), 0.3, rng, 0.06, 0.1), 0.2 + 0.045 * k) for k in range(10)]
    wings = low(mosquito(rng, seconds, note("C5")), 3800) * curve(seconds, (0, 0), (0.35, 1), (0.6, 0.5), (seconds, 0))
    layers += [(0, unit(wings), 0.2), (0, shimmer(rng, 1.2, (note("C7"), note("E7"), note("G7")), 0.44, 0.26), 0.22)]
    layers += [(0.42, celesta(note("G6"), 0.7, rng, 0.3), 0.7), (0.54, celesta(note("C7"), 0.9, rng, 0.42), 0.95), (0.54, celesta(note("E6"), 0.9, rng, 0.4), 0.5)]
    layers += [(0.54, clink(rng, 3420, 0.06), 0.3), (0.56, sparkle(rng, 0.4, 16, 10, 18, 1.3, 0.07), 0.26)]
    return fit(reverb(mix(*layers), 0.8, 0.18, damping=0.25, seed=83), 1.25)


@effect(-17)
def gold_won(rng):
    layers = [(0.05 * k, celesta(note(n), 1.2, rng, 0.45), 0.34) for k, n in enumerate(("C5", "E5", "G5", "C6", "E6", "G6"))]
    layers += [(0, boom(170, 80, 0.2, 0.05), 0.3), (0, unit(low(noise(rng, 0.16), 1200) * decay(0.16, 0.04, 0.004)), 0.2)]
    at = 0.0
    while at < 1.0:
        # They pour out, then the last ones roll in.
        flow = np.interp(at, (0, 0.1, 0.5, 1.0), (0.7, 1.0, 0.7, 0.3))
        layers += [(at, clink(rng, rng.uniform(2600, 5200), rng.uniform(0.03, 0.075)), 0.75 * flow * rng.uniform(0.4, 1)), (at, tick(rng, 0.003, 7500), 0.2 * flow)]
        at += rng.exponential(0.03 / flow) + 0.01
    layers.append((0.3, sparkle(rng, 0.6, 18, 9, 17, 1.2), 0.2))
    return fit(reverb(mix(*layers), 0.6, 0.13, damping=0.3, seed=84), 1.4)


@effect(-22)
def gold_lost(rng):
    layers, at = [], 0.0
    for k, step in enumerate(range(12, 0, -1)):
        layers.append((at, harp(penta(step, 4), 0.8, rng, 0.7, 0.6), 0.6 - 0.02 * k))
        at += 0.045 * 1.075**k
    seconds = 1.0
    glide = curve(seconds, (0, penta(12, 4)), (0.7, penta(3, 4)), (seconds, penta(2, 4)), shape="exp") * (1 + 0.006 * np.sin(TAU * 6 * ticks(seconds)))
    sigh = (sine(glide, seconds) + 0.2 * sine(2 * glide, seconds)) * curve(seconds, (0, 0), (0.1, 1), (0.7, 0.6), (seconds, 0))
    wings = low(mosquito(rng, 0.7, 640), 3000) * curve(0.7, (0, 1), (0.7, 0), shape="lin") ** 2
    layers += [(0, unit(sigh), 0.2), (0, unit(wings), 0.12), (at + 0.03, marimba(note("C4"), 0.5, rng, 0.16), 0.6)]
    return fit(reverb(mix(*layers), 0.6, 0.18, damping=0.4, seed=85), 1.3)


# --- drops and shields -------------------------------------------------------------------------


def spit(rng, pitch: float, wet: float) -> np.ndarray:
    """'Pt!': pressed lips open, a little air, a drop."""
    seconds = 0.08
    puff = band(noise(rng, seconds), curve(seconds, (0, 3300 * pitch), (0.02, 1700 * pitch), (seconds, 700 * pitch), shape="exp"), 1.1)
    puff *= curve(seconds, (0, 0), (0.003, 1), (0.018, 0.4), (seconds, 0))
    return mix((0, unit(puff), 0.6), (0, pop(430 * pitch, 1.9, 0.05), 0.75), (0.02, bubble(1150 * pitch, 0.011, 0.9), 0.55 * wet), (0.042, bubble(1650 * pitch, 0.007, 0.7), 0.3 * wet))


@effect(-26, vary=0.08)
def shot_a(rng):
    return spit(rng, 1.0, 1.0)


@effect(-26, vary=0.08)
def shot_b(rng):
    return spit(rng, 1.16, 1.3)


@effect(-26, vary=0.08)
def shot_c(rng):
    return spit(rng, 0.88, 0.8)


def clang(rng, freq: float, bounce: float) -> np.ndarray:
    """A drop hits a hard little wing: metal, rubber and a splash."""
    plate = unit(modal(freq, METAL, 0.1, 0.5, rng, attack=0.0006, detune=0.0025))
    drops = [(0.012 + 0.014 * k, bubble(rng.uniform(900, 2400), 0.007, 0.8), 0.22) for k in range(4)]
    return mix((0, plate, 0.85), (0, tick(rng, 0.006, 5200), 0.4), (0, boom(300, 150, 0.1, 0.022), 0.3), (0.028, spring(bounce, 0.26, 0.06, 17, 0.32), 0.3), *drops)


@effect(-20, vary=0.04)
def parry_a(rng):
    return fit(reverb(clang(rng, 1180, 330), 0.25, 0.1, seed=86), 0.36)


@effect(-20, vary=0.04)
def parry_b(rng):
    return fit(reverb(clang(rng, 1330, 392), 0.25, 0.1, seed=87), 0.36)


@effect(-20, vary=0.04)
def parry_c(rng):
    return fit(reverb(clang(rng, 1050, 294), 0.25, 0.1, seed=88), 0.36)


@effect(-19)
def parry_back(rng):
    seconds = 0.55
    t = ticks(seconds)
    f = curve(seconds, (0, 1000), (0.07, 2300), (seconds, 900), shape="exp")
    away = 1 / (1 + (t / 0.16) ** 2) * np.clip(t / 0.03, 0, 1) * np.clip((seconds - t) / 0.1, 0, 1)
    whizz = (sine(f, seconds) + 0.35 * sine(1.5 * f, seconds) + 1.3 * band(noise(rng, seconds), f, 6)) * away
    air = whoosh(rng, 0.5, 0.08, (900, 4200, 900), q=0.8, attack_shape=0.7, release_shape=2.0)
    return fit(reverb(mix((0, clang(rng, 1240, 350), 0.9), (0.05, unit(whizz), 0.42), (0.04, air, 0.45)), 0.4, 0.14, seed=89), 0.62)


@effect(-19)
def shield_lost(rng):
    skin = high(noise(rng, 0.06), 2600) * decay(0.06, 0.009, 0.0003)
    ringing = mix(*[(0.004 * k, glass(note(n), 0.5, rng, 0.07, 0.25), 0.6) for k, n in enumerate(("A6", "E6", "D7"))])
    drops = [(0.03 + rng.exponential(0.1), bubble(np.exp(rng.uniform(np.log(1100), np.log(3600))), rng.uniform(0.006, 0.014), 0.9), rng.uniform(0.15, 0.5)) for _ in range(22)]
    x = mix((0, pop(560, 2.6, 0.085), 1.0), (0, unit(skin), 0.62), (0.006, ringing, 0.3), (0.012, shards(rng, 0.45, 30, 0.1, 3200), 0.34), *drops)
    return fit(reverb(x, 0.5, 0.16, damping=0.25, seed=90), 0.7)


@effect(-24)
def shield_back(rng):
    seconds = 0.62
    f = curve(seconds, (0, 240), (0.5, 620), (seconds, 640), shape="exp") * (1 + 0.07 * np.sin(TAU * np.cumsum(curve(seconds, (0, 11), (seconds, 24))) / SR))
    blow = (sine(f, seconds) + 0.25 * sine(2.02 * f, seconds)) * curve(seconds, (0, 0), (0.08, 0.6), (0.5, 1), (seconds, 0))
    air = band(noise(rng, seconds), f * 3.2, 2) * curve(seconds, (0, 0), (0.1, 0.7), (0.48, 1), (seconds, 0))
    layers = [(0, unit(blow), 0.42), (0, unit(air), 0.3)]
    # It fills with small bubbles until it is round and rings.
    layers += [(0.05 + 0.032 * k, bubble(430 * 1.055**k * rng.uniform(0.93, 1.07), 0.016, 0.9), 0.3 + 0.012 * k) for k in range(14)]
    layers += [(0.5, glass(note("E6"), 0.6, rng, 0.16, 0.05), 0.46), (0.55, glass(note("A6"), 0.6, rng, 0.18, 0.05), 0.4), (0.5, pop(520, 1.5, 0.08), 0.3)]
    return fit(reverb(mix(*layers), 0.6, 0.18, damping=0.3, seed=91), 1.0)


@effect(-19)
def warn(rng):
    def knock(freq: float) -> np.ndarray:
        # A hollow temple block.
        bend = 1 + 0.05 * np.exp(-ticks(0.2) / 0.008)
        wood = modal(freq, ((1, 1, 1), (2.41, 0.3, 0.4), (3.9, 0.16, 0.2)), 0.034, 0.2, rng, bend, attack=0.0012)
        return unit(mix((0, unit(wood), 1.0), (0, tick(rng, 0.004, 2800), 0.16)))

    return fit(reverb(mix((0, knock(note("E5")), 0.75), (0.105, knock(note("A5")), 1.0)), 0.18, 0.08, damping=0.6, seed=92), 0.3)


# --- jets --------------------------------------------------------------------------------------


@effect(-20, vary=0.08)
def jet_geyser(rng):
    seconds = 1.5
    level = curve(seconds, (0, 0), (0.06, 1), (0.8, 0.62), (seconds, 0))
    foam = torn(rng, seconds, 40, 1.4)
    source = noise(rng, seconds, -2)
    climb = curve(seconds, (0, 0.55), (0.22, 1.3), (seconds, 0.7), shape="exp")
    column = sum(share * unit(band(source, freq * climb, 0.8)) for freq, share in ((115, 0.9), (340, 0.8), (920, 0.75), (2300, 0.5)))
    spray = unit(high(noise(rng, seconds), 3400) * foam)
    rain = [(rng.uniform(0.3, 1.45), bubble(np.exp(rng.uniform(np.log(600), np.log(3200))), rng.uniform(0.004, 0.014), rng.uniform(0.2, 0.8)), rng.uniform(0.05, 0.3)) for _ in range(90)]
    x = mix((0, unit(column * level * (0.45 + 0.55 * foam)), 0.8), (0, spray * level**1.3, 0.34), (0, boom(125, 48, 0.5, 0.11), 0.7), *rain)
    return fit(reverb(drive(x, 0.05), 0.7, 0.12, damping=0.5, seed=93), 1.65)


@effect(-24, vary=0.08)
def jet_steam(rng):
    seconds = 1.1
    source = noise(rng, seconds)
    hiss = band(source, 3500, 1.3) + 0.8 * band(source, 7000, 0.9) + 0.35 * high(source, 9000)
    kettle = band(source, curve(seconds, (0, 1900), (0.12, 2500), (seconds, 2050), shape="exp"), 13)
    level = curve(seconds, (0, 0), (0.022, 1), (0.13, 0.66), (0.7, 0.5), (seconds, 0)) * (0.7 + 0.3 * torn(rng, seconds, 50, 1.0))
    push = unit(band(noise(rng, 0.3, -2), 430, 0.7) * decay(0.3, 0.06, 0.01))
    return fit(reverb(mix((0, unit(hiss) * level, 0.75), (0, unit(kettle) * level, 0.2), (0, push, 0.45)), 0.4, 0.1, damping=0.4, seed=94), 1.2)


@effect(-23, vary=0.04)
def jet_spores(rng):
    seconds = 0.75
    puff = breath(rng, seconds, curve(seconds, (0, 420), (0.12, 760), (seconds, 330), shape="exp"), 0.1, 0.17)
    layers = [(0, puff, 0.8)]
    for k in range(18):
        # Light dust that floats upwards.
        at = 0.08 + 0.042 * k + rng.uniform(-0.015, 0.015)
        layers.append((at, celesta(penta(6 + k // 3 + int(rng.integers(0, 4)), 5), 0.45, rng, 0.12), rng.uniform(0.1, 0.27) * (1 - 0.035 * k)))
    return fit(reverb(mix(*layers), 0.8, 0.22, damping=0.3, seed=95), 1.15)


@effect(-23, vary=0.08)
def jet_bubbles(rng):
    layers = []
    for _ in range(75):
        at = rng.triangular(0, 0.22, 1.15)
        freq = np.exp(rng.uniform(np.log(260), np.log(1500))) * (1 + 0.35 * at)
        layers.append((at, bubble(freq, rng.uniform(0.012, 0.034) * (500 / freq) ** 0.3, rng.uniform(0.4, 1.3)), rng.uniform(0.15, 1) ** 1.5))
    seconds = 1.1
    gurgle = band(noise(rng, seconds, -3), curve(seconds, (0, 210), (seconds, 420), shape="exp"), 2.5) * torn(rng, seconds, 11, 1.6)
    layers.append((0, unit(gurgle * curve(seconds, (0, 0), (0.06, 1), (0.5, 0.6), (seconds, 0))), 0.5))
    return fit(reverb(mix(*layers), 0.4, 0.12, damping=0.6, seed=96), 1.25)


@effect(-23, vary=0.08)
def jet_sparks(rng):
    seconds = 1.3
    times, at = [], 0.0
    while at < seconds:
        burn = np.interp(at, (0, 0.08, 0.7, seconds), (0.35, 1, 0.8, 0.12))
        times.append((at, burn * rng.uniform(0.15, 1) ** 2))
        at += rng.exponential(0.0042 / burn)
    level = curve(seconds, (0, 0), (0.05, 1), (0.75, 0.7), (seconds, 0))
    fizz = high(noise(rng, seconds), 5200) * torn(rng, seconds, 90, 1.3) * level
    lift = whoosh(rng, 0.5, 0.1, (900, 3600, 1700), q=0.8, attack_shape=0.8)
    glints = sparkle(rng, 1.0, 20, 11, 18, 1.0, 0.05)
    x = mix((0, gravel(rng, times, (3600, 12500), (0.0008, 0.0026)), 0.95), (0, unit(fizz), 0.36), (0, lift, 0.34), (0.08, glints, 0.2))
    return fit(reverb(x, 0.4, 0.1, damping=0.3, seed=97), 1.4)


@effect(-25, vary=0.08)
def jet_smoke(rng):
    def puff(size: float) -> np.ndarray:
        return breath(rng, 0.5, curve(0.5, (0, 330 * size), (0.1, 620 * size), (0.5, 260), shape="exp"), 0.09, 0.11)

    x = mix((0, puff(1.0), 1.0), (0.26, puff(1.2), 0.6), (0.48, puff(0.9), 0.75))
    return fit(reverb(x, 0.45, 0.12, damping=0.8, seed=98), 1.15)


@effect(-20, vary=0.1)
def jet_bolt(rng):
    seconds = 0.34
    train, at = np.zeros(count(seconds)), 0.0
    while at < 0.26:
        train[count(at)] = rng.uniform(0.35, 1) * rng.choice([-1, 1]) * np.exp(-at / 0.1)
        at += rng.exponential(0.0014 + 0.018 * at)
    crackle = high(signal.lfilter([1], [1, -0.55], train), 1300) + 0.6 * band(train, 3600, 1.2)
    f = curve(0.14, (0, 5200), (0.14, 620), shape="exp")
    zap = band(pulse(f, 0.14, 0.2) + 0.6 * noise(rng, 0.14), f, 1.5) * decay(0.14, 0.04)
    tear = unit(high(noise(rng, 0.2), 1800) * decay(0.2, 0.026, 0.0004))
    roll = rolling(rng, 0.75, [(0, 1, 0.13), (0.17, 0.45, 0.18)], (1300, 420), 0.7, 0.2, 45)
    x = mix((0, unit(crackle), 1.0), (0, tear, 0.6), (0, unit(zap), 0.34), (0.008, boom(180, 80, 0.25, 0.05), 0.3), (0.02, roll, 0.3))
    return fit(reverb(drive(x, 0.08), 0.6, 0.14, damping=0.4, seed=99), 0.8)


@effect(-24, vary=0.08)
def jet_gust(rng):
    seconds = 1.3
    path = curve(seconds, (0, 280), (0.48, 980), (seconds, 330), shape="exp") * (1 + 0.12 * wander(rng, seconds, 5, False))
    source = noise(rng, seconds, -2)
    level = curve(seconds, (0, 0), (0.36, 1), (0.6, 0.75), (seconds, 0))
    howl, rush = band(source, path, 7), band(source, path * 2.1, 0.8)
    leaves = unit(band(noise(rng, seconds), 4300, 0.8) * torn(rng, seconds, 28, 2.2))
    return (0.5 * unit(howl) + 0.7 * unit(rush) + 0.1 * leaves) * level


# --- breaking things ---------------------------------------------------------------------------


@effect(-18, vary=0.06)
def smash_wood(rng):
    def crack(freq: float, tau: float) -> np.ndarray:
        fibres = band(noise(rng, 0.12), freq * 5, 0.6) * decay(0.12, tau * 0.6, 0.0003)
        return unit(mix((0, unit(modal(freq, WOOD, tau, 0.25, rng)), 0.6), (0, unit(fibres), 0.9)))

    tear = unit(band(noise(rng, 0.26), curve(0.26, (0, 3000), (0.26, 1000), shape="exp"), 0.7) * decay(0.26, 0.06) * torn(rng, 0.26, 90, 1.8))
    x = mix((0, crack(340, 0.03), 1.0), (0.024, crack(520, 0.02), 0.75), (0.066, crack(430, 0.024), 0.62), (0.12, crack(700, 0.014), 0.45), (0.19, crack(560, 0.012), 0.25), (0, tear, 0.55),
            (0, boom(170, 74, 0.25, 0.05), 0.42), (0.03, crumbs(rng, 60, 0.15, 0.8, WOOD[:4], (800, 3800), (0.004, 0.012)), 0.6))
    return fit(reverb(drive(x, 0.08), 0.35, 0.1, damping=0.6, seed=101), 0.85)


@effect(-18, vary=0.08)
def smash_rock(rng):
    def falling(grains: int, spread: float) -> list:
        return [(min(rng.exponential(spread), 0.95), rng.uniform(0.2, 1) ** 1.5 * np.exp(-0.35 * k / grains)) for k in range(grains)]

    crunch = band(noise(rng, 0.7, -1.5), curve(0.7, (0, 1900), (0.7, 520), shape="exp"), 0.5) * decay(0.7, 0.17, 0.0008) * torn(rng, 0.7, 38, 2.2)
    x = mix((0, unit(crunch), 0.75), (0, boom(130, 52, 0.35, 0.07), 0.6), (0, unit(modal(280, STONE, 0.024, 0.2, rng)), 0.4), (0.05, unit(modal(410, STONE, 0.016, 0.2, rng)), 0.3),
            (0, gravel(rng, falling(150, 0.22), (350, 2600), (0.003, 0.016), 1.3), 0.85), (0.08, crumbs(rng, 50, 0.24, 1.0, STONE[:4], (450, 2400), (0.004, 0.012)), 0.4))
    return fit(reverb(drive(x, 0.1), 0.5, 0.11, damping=0.7, seed=102), 1.1)


@effect(-20, vary=0.04)
def smash_web(rng):
    seconds = 0.32
    # Threads give way one after another, faster and faster.
    teeth = (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 70), (seconds, 200), shape="exp")) / SR)) ** 3
    source = noise(rng, seconds)
    path = curve(seconds, (0, 1300), (seconds, 4200), shape="exp")
    rip = (band(source, path, 0.7) + 0.4 * high(source, 5000)) * (0.12 + 0.88 * teeth) * curve(seconds, (0, 0.6), (0.04, 0.85), (0.27, 1), (seconds, 0))
    ping = unit(modal(note("A6"), ((1, 1, 1), (2.003, 0.4, 0.6), (3.01, 0.2, 0.4)), 0.12, 0.6, rng, attack=0.0008))
    x = mix((0, unit(rip), 1.0), (0.28, ping, 0.16), (0.28, harp(note("A5"), 0.5, rng, 0.4, 0.75), 0.24))
    return fit(reverb(x, 0.4, 0.12, damping=0.35, seed=103), 0.8)


@effect(-19, vary=0.05)
def smash_glass(rng):
    crack = high(noise(rng, 0.08), 3000) * decay(0.08, 0.011, 0.0003)
    pane = mix(*[(0.002 * k, unit(modal(f, GLASS, 0.05, 0.4, rng)), 0.6) for k, f in enumerate((1180, 1730, 2540))])
    x = mix((0, unit(crack), 0.7), (0, pane, 0.4), (0.004, shards(rng, 0.7, 60, 0.1, 2300, 11000), 0.8), (0.17, shards(rng, 0.7, 44, 0.12, 1900, 8000), 0.5),
            (0, boom(260, 120, 0.12, 0.03), 0.4))
    return fit(reverb(x, 0.5, 0.13, damping=0.25, seed=104), 1.0)


# --- the cow of the storm ----------------------------------------------------------------------


@effect(-19)
def moo(rng):
    # A hum through the nose, then the mouth opens. The throat is long, so its resonances lie low and close
    # together. The numbers were searched until a classifier that knows real cows was sure (0.8 of 1).
    seconds = 1.55
    pitch = curve(seconds, (0, 120), (0.3, 140), (0.54, 174), (0.96, 165), (1.33, 125), (seconds, 91))
    pitch = pitch * (1 + 0.004 * wander(rng, seconds, 45, False) + 0.006 * wander(rng, seconds, 9, False))
    phase = phase_of(pitch, seconds)
    cords = pulse_at(phase, pitch, 0.28 + 0.06 * wander(rng, seconds, 14, False))
    cords = low(cords * (0.95 - 0.05 * np.cos(np.pi * phase) + 0.18 * wander(rng, seconds, 60, False)), 1840, 0.6)
    cords = cords + 0.39 * noise(rng, seconds, -3) * (0.35 + np.clip(np.sin(TAU * phase), 0, 1))
    mouth = curve(seconds, (0, 0), (0.25, 0.04), (0.64, 1), (0.96, 0.95), (1.4, 0.25), (seconds, 0))
    hum = band(cords, 206, 2.4) + 0.2 * band(cords, 958, 3)
    call = (band(cords, 220 + 368 * mouth, 4) + 0.62 * band(cords, 537 + 307 * mouth, 5.6) + (0.12 + 0.22 * mouth) * band(cords, 1581, 7.4)
            + (0.05 + 0.16 * mouth) * band(cords, 2396, 8.7) + 0.09 * mouth * band(cords, 3354, 8.7))
    level = curve(seconds, (0, 0), (0.1, 0.57), (0.34, 0.65), (0.67, 1), (0.96, 0.92), (1.36, 0.45), (seconds, 0))
    x = (unit(hum) * (1 - mouth) + unit(call) * (0.25 + 0.75 * mouth)) * level
    return fit(reverb(drive(x, 0.15), 0.6, 0.08, damping=0.6, seed=75), 1.75)


# --- secret doors ------------------------------------------------------------------------------


@effect(-18)
def door_open(rng):
    seconds = 1.05
    weight = curve(seconds, (0, 0), (0.12, 1), (0.8, 0.8), (seconds, 0)) * (0.6 + 0.4 * np.abs(wander(rng, seconds, 9, False)))
    slab = unit(low(noise(rng, seconds, -5), 240)) + 0.55 * unit(band(noise(rng, seconds), 760 * 2 ** (0.4 * wander(rng, seconds, 5, False)), 1.3) * (0.3 + 0.7 * np.abs(wander(rng, seconds, 55, False))))
    layers = [(0, slab * weight, 0.42), (0.04, crumbs(rng, 60, 0.3, 1.0, STONE[:4], (320, 1700), (0.004, 0.014)), 0.24), (0, boom(130, 62, 0.3, 0.08), 0.4), (0.98, boom(120, 48, 0.4, 0.1), 0.5)]
    # Light falls through the crack while it opens.
    for k, n in enumerate(("A4", "C5", "E5", "G5", "D6", "E6")):
        layers.append((0.3 + 0.1 * k, celesta(note(n), 1.2, rng, 0.5), 0.3 + 0.03 * k))
    layers += [(0.2, choir([note("A4"), note("E5")], 1.6, rng, "u", 0.6, 0.7), 0.17), (0.25, shimmer(rng, 1.5, (note("A6"), note("E7"), note("G7")), 0.7, 0.3), 0.16), (0.8, sparkle(rng, 0.6, 20, 8, 17, 1.3), 0.24)]
    return fit(reverb(mix(*layers), 1.1, 0.2, damping=0.35, seed=105), 2.0)


@effect(-18)
def door_enter(rng):
    seconds = 0.62
    t = ticks(seconds)
    pull = (t / seconds) ** 2.2 * np.clip((seconds - t) / 0.02, 0, 1)
    f = curve(seconds, (0, 260), (seconds, 5200), shape="exp")
    flutter = 0.72 + 0.28 * np.sin(TAU * np.cumsum(curve(seconds, (0, 7), (seconds, 34), shape="exp")) / SR)
    suck = unit(band(noise(rng, seconds), f, 1.5) + 0.5 * band(noise(rng, seconds), f * 0.4, 1.0)) * pull * flutter
    tone = curve(seconds, (0, note("C4")), (seconds, note("C6")), shape="exp")
    swirl = sum(sine(tone * r * (1 + d), seconds, rng.random()) for r in (1, 1.5) for d in (-0.006, 0.006))
    layers = [(0, suck, 0.9), (0, unit(swirl) * pull * flutter, 0.32), (0.61, boom(190, 60, 0.35, 0.09), 0.6)]
    layers += [(0.63 + 0.036 * k, harp(penta(k, 4), 1.2, rng, 1.1), 0.3 - 0.008 * k) for k in range(13)]
    layers += [(0.6, choir([note(n) for n in ("C5", "G5", "D6")], 1.3, rng, "a", 0.12, 1.0), 0.24), (0.7, shimmer(rng, 1.1, (note("G6"), note("D7")), 0.15, 0.3), 0.14)]
    return fit(reverb(mix(*layers), 1.4, 0.26, damping=0.3, seed=106), 2.0)


@effect(-19)
def door_leave(rng):
    air = whoosh(rng, 0.3, 0.24, (5200, 1500, 500), q=0.9, attack_shape=1.6, release_shape=1.0)
    slide = curve(0.24, (0, note("C6")), (0.24, note("C5")), shape="exp")
    swirl = (sine(slide, 0.24) + 0.5 * sine(slide * 1.5, 0.24)) * curve(0.24, (0, 0), (0.18, 1), (0.24, 0))
    f = curve(0.16, (0, 210), (0.07, 620), (0.16, 640), shape="exp")
    plop = unit(sine(f, 0.16) * decay(0.16, 0.035, 0.0012))
    x = mix((0, air, 0.6), (0, unit(swirl), 0.2), (0.235, plop, 1.0), (0.235, boom(180, 80, 0.2, 0.05), 0.4), (0.29, bubble(1350, 0.014, 0.9), 0.3), (0.34, bubble(1900, 0.009, 0.8), 0.2),
            (0.27, sparkle(rng, 0.35, 12, 8, 15, 1.3, 0.07), 0.26))
    return fit(reverb(x, 0.5, 0.15, damping=0.35, seed=107), 0.9)

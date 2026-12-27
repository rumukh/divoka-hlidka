"""Effects of fights, races and chases, and of everything that is won: badges, feats, friends, animals."""

from __future__ import annotations

import numpy as np

from sfx_air import crumbs, horn, torn
from parts import chirp_bird, effect, pop, shimmer, sparkle, splash, squeak
from synth import (
    CRYSTAL, METAL, SR, TAU, WOOD, band, boom, brass, bubble, buzz, celesta, choir, curve, cymbal,
    decay, drive, fit, glass, harp, low, marimba, mix, modal, noise, note, pulse, reverb, saw, sine,
    spring, strings, tick, ticks, timpani, unit, whoosh,
)

# --- captains ----------------------------------------------------------------------------------


def tuba(rng, freq: float, seconds: float, sag: float = 0.0) -> np.ndarray:
    """Fat, comic low brass. `sag` lets the note droop at its end, in semitones."""
    t = ticks(seconds)
    level = np.clip(t / 0.022, 0, 1) * np.clip((seconds - t) / 0.05, 0, 1) * (0.78 + 0.22 * np.exp(-t / 0.06))
    f = freq * (1 - 0.035 * np.exp(-t / 0.025)) * 2 ** (-sag / 12 * np.clip((t - 0.55 * seconds) / (0.45 * seconds), 0, 1) ** 1.6)
    tone = saw(f, seconds, rng.random()) + saw(f * 1.004, seconds, rng.random()) + 0.6 * pulse(f, seconds, 0.35)
    tone = low(tone, 260 + 1900 * level**1.4, 0.9)
    return unit((tone + 0.8 * band(tone, 420, 1.2) + 0.45 * band(tone, 1100, 1.4)) * level)


@effect(-17)
def foe_enter(rng):
    layers = []
    for at, length, high_note, deep_note, sag in ((0, 0.13, "A4", "A2", 0), (0.16, 0.08, "A4", "A2", 0), (0.27, 0.08, "A4", "E3", 0), (0.38, 0.15, "C5", "C3", 0), (0.58, 0.68, "E5", "A2", 2.2)):
        t = ticks(length)
        droop = 2 ** (-sag / 12 * np.clip((t - 0.5 * length) / (0.5 * length), 0, 1) ** 1.8)
        # Every trumpet is really a mosquito with a megaphone.
        wings = buzz(note(high_note) * droop, length, rng, 0.7, 0.012, 0.35) * np.clip(t / 0.02, 0, 1) * np.clip((length - t) / 0.04, 0, 1)
        layers += [(at, horn(rng, note(high_note), length, 0.9, 0.05), 0.42), (at, tuba(rng, note(deep_note), length, sag), 0.7), (at, wings, 0.3)]
    layers += [(0.58, horn(rng, note("C5"), 0.6, 0.7, 0.2), 0.2), (0.58, cymbal(0.7, rng, 0.16), 0.2), (0.58, timpani(note("A2"), 0.6, rng, 0.2), 0.4)]
    return fit(reverb(drive(mix(*layers), 0.08), 0.5, 0.13, damping=0.5, seed=121), 1.5)


@effect(-20)
def foe_shoot(rng):
    draw = band(noise(rng, 0.13), curve(0.13, (0, 700), (0.13, 2100), shape="exp"), 1.6) * curve(0.13, (0, 0), (0.1, 1), (0.13, 0))
    seconds = 0.26
    lips = (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 68), (seconds, 34))) / SR)) ** 1.5
    source = noise(rng, seconds) + 0.9 * pulse(curve(seconds, (0, 210), (seconds, 105), shape="exp"), seconds, 0.3)
    blow = band(source, curve(seconds, (0, 2800), (0.06, 1500), (seconds, 560), shape="exp"), 1.1)
    blow *= curve(seconds, (0, 0), (0.008, 1), (0.1, 0.6), (seconds, 0)) * (0.25 + 0.75 * lips)
    drops = [(0.14 + rng.exponential(0.04), bubble(rng.uniform(800, 2300), rng.uniform(0.006, 0.013), 0.9), rng.uniform(0.15, 0.4)) for _ in range(7)]
    x = mix((0, unit(draw), 0.35), (0.125, pop(330, 2.2, 0.07), 0.55), (0.125, unit(blow), 1.0), *drops)
    return fit(reverb(x, 0.25, 0.1, seed=122), 0.5)


@effect(-17)
def foe_charge(rng):
    # The sign lasts 0.85 s, then he needs about as long to reach the hero (src/game/duel.ts).
    sign, rush = 0.85, 1.05
    rev = curve(sign, (0, 210), (0.12, 250), (sign, 760), shape="exp") * (1 + 0.03 * np.sin(TAU * np.cumsum(curve(sign, (0, 9), (sign, 26))) / SR))
    motor = buzz(rev, sign, rng, 0.8, 0.012, 0.3) + 0.4 * unit(band(pulse(rev, sign, 0.3), 900, 1.2))
    motor = unit(motor * curve(sign, (0, 0), (0.05, 0.3), (0.8, 1), (sign, 0.9)))
    t = ticks(rush)
    way = (t - 0.86) / 0.13
    near = 1 / (1 + np.where(way < 0, 0.45, 1.6) * way**2)
    doppler = 2 ** (-0.5 * way / np.sqrt(1 + way**2)) * 2 ** 0.35
    dive = unit(buzz(700 * doppler, rush, rng, 0.8, 0.012, 0.3)) * near
    air = unit(band(noise(rng, rush, -1.5), 1100 * doppler**2, 0.9)) * near**1.15
    press = unit(low(noise(rng, rush, -5), 190)) * near**1.6
    edge = np.clip(t / 0.03, 0, 1) * np.clip((rush - t) / 0.06, 0, 1)
    x = mix((0, motor, 0.6), (sign - 0.03, dive * edge, 0.6), (sign - 0.03, air * edge, 0.75), (sign - 0.03, press * edge, 0.5), (sign - 0.02, pop(380, 2.0, 0.09), 0.3))
    return fit(reverb(x, 0.35, 0.09, seed=123), 1.95)


@effect(-17)
def foe_parried(rng):
    # A helmet is hollow: a round knock with a tin rim.
    helmet = unit(modal(410, ((1, 1, 1), (1.52, 0.6, 0.8), (2.31, 0.5, 0.6), (3.4, 0.35, 0.4), (5.2, 0.2, 0.3)), 0.055, 0.4, rng, detune=0.002))
    seconds = 0.85
    turns = curve(seconds, (0, 13), (seconds, 4.5))
    spin = 0.5 + 0.5 * np.sin(TAU * np.cumsum(turns) / SR)
    f = curve(seconds, (0, 980), (seconds, 430), shape="exp") * (1 + 0.16 * (spin - 0.5))
    whirl = (sine(f, seconds) + 0.25 * sine(2 * f, seconds)) * (0.25 + 0.75 * spin**1.5) * curve(seconds, (0, 0), (0.03, 1), (seconds, 0))
    air = unit(band(noise(rng, seconds), f * 1.8, 2.5)) * spin**2 * curve(seconds, (0, 0), (0.03, 1), (seconds, 0))
    x = mix((0, boom(210, 74, 0.3, 0.07), 1.0), (0, helmet, 0.75), (0, unit(modal(300, WOOD, 0.03, 0.2, rng)), 0.4), (0, tick(rng, 0.008, 2600), 0.3),
            (0.06, unit(whirl), 0.42), (0.06, air, 0.26), (0.03, squeak(rng, 700, 1250, 560, 0.2), 0.26))
    return fit(reverb(drive(x, 0.08), 0.4, 0.13, seed=124), 1.0)


def rattle(rng, seconds: float, knocks: int, freqs: tuple[float, float], spread: float) -> np.ndarray:
    """Tin plates that knock against each other."""
    return crumbs(rng, knocks, spread, seconds, METAL[:6], freqs, (0.01, 0.035))


@effect(-17)
def foe_hit(rng):
    x = mix((0, boom(195, 74, 0.28, 0.06), 0.7), (0, unit(modal(560, METAL[:6], 0.06, 0.35, rng, detune=0.002)), 0.5), (0, tick(rng, 0.012, 2300), 0.45),
            (0.05, squeak(rng, 560, 1150, 400, 0.36), 0.62), (0.02, rattle(rng, 0.6, 26, (700, 3000), 0.14), 0.62), (0.05, spring(150, 0.45, 0.13, 12, 0.3), 0.3), (0, cymbal(0.5, rng, 0.1), 0.14))
    return fit(reverb(drive(x, 0.1), 0.45, 0.13, seed=125), 0.85)


@effect(-17)
def foe_down(rng):
    seconds = 2.1
    t = ticks(seconds)
    wobble = np.sin(TAU * np.cumsum(curve(seconds, (0, 5), (seconds, 8.5))) / SR)
    f = curve(seconds, (0, 1150), (0.16, 2050), (0.4, 1900), (seconds, 330), shape="exp") * (1 + (0.012 + 0.035 * t / seconds) * wobble)
    level = curve(seconds, (0, 0), (0.05, 0.8), (0.4, 1), (1.7, 0.7), (seconds, 0.15))
    # Slide whistle: nearly a sine, with breath.
    pipe = (sine(f, seconds) + 0.1 * sine(2 * f, seconds) + 0.16 * sine(3 * f, seconds)) * level
    breath = unit(band(noise(rng, seconds), f, 7)) * level
    tumble = (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 6), (seconds, 11))) / SR)) ** 1.4
    wings = buzz(np.maximum(f * 0.4, 170), seconds, rng, 0.6, 0.02, 0.35) * tumble * curve(seconds, (0, 0.8), (1.2, 0.6), (seconds, 0))
    poof = unit(band(noise(rng, 0.35, -2), curve(0.35, (0, 900), (0.35, 260), shape="exp"), 0.7)) * curve(0.35, (0, 0), (0.012, 1), (0.1, 0.4), (0.35, 0))
    # His helmet comes down after him and takes its time to lie still.
    lid, at, gap = [], 2.24, 0.15
    while gap > 0.018:
        lid.append((at, unit(modal(760 * (1.0 if len(lid) % 2 else 1.13), METAL[:6], 0.035, 0.25, rng)), 0.34 * (gap / 0.15) ** 0.4))
        at += gap
        gap *= 0.77
    x = mix((0, boom(190, 62, 0.35, 0.08), 0.8), (0, rattle(rng, 0.4, 12, (600, 2400), 0.09), 0.3), (0.1, unit(pipe), 0.6), (0.1, breath, 0.09), (0.1, wings, 0.2),
            (2.14, poof, 0.62), (2.14, boom(130, 52, 0.4, 0.1), 0.7), *lid, (2.3, sparkle(rng, 0.5, 14, 7, 14, 1.2), 0.14))
    return fit(reverb(x, 0.7, 0.15, damping=0.5, seed=126), 3.1)


# --- race --------------------------------------------------------------------------------------


@effect(-17)
def race_start(rng):
    def block(freq: float) -> np.ndarray:
        wood = modal(freq, ((1, 1, 1), (2.7, 0.35, 0.4), (5.1, 0.15, 0.2)), 0.03, 0.18, rng, attack=0.001)
        return unit(mix((0, unit(wood), 1.0), (0, tick(rng, 0.004, 3600), 0.2)))

    layers = [(0.24 * k, block(note("G5")), 0.62) for k in range(3)]
    seconds = 0.62
    t = ticks(seconds)
    blare = np.clip(t / 0.015, 0, 1) * np.clip((seconds - t) / 0.12, 0, 1)
    for name, share in (("C5", 0.5), ("E5", 0.42), ("G5", 0.36)):
        layers.append((0.72, unit(horn(rng, note(name), seconds, 1.0, 0.14) * blare), share))
    layers += [(0.72, block(note("C6")), 0.5), (0.72, boom(150, 70, 0.25, 0.06), 0.4), (0.74, whoosh(rng, 0.6, 0.2, (500, 3800, 1100), q=0.8), 0.32)]
    return fit(reverb(mix(*layers), 0.45, 0.12, damping=0.5, seed=127), 1.45)


def applause(rng, seconds: float, people: int) -> np.ndarray:
    """A few dozen small hands."""
    layers = []
    for _ in range(people):
        rate, tone = rng.uniform(5.2, 7.6), rng.uniform(900, 2400)
        clap = unit(band(noise(rng, 0.05), tone, 1.5) * decay(0.05, rng.uniform(0.005, 0.011), 0.0005))
        at = rng.uniform(0, 0.16)
        while at < seconds - 0.06:
            layers.append((at, clap, rng.uniform(0.3, 1.0) * np.interp(at / seconds, (0, 0.12, 0.6, 1), (0.5, 1, 0.8, 0.1))))
            at += rng.uniform(0.92, 1.08) / rate
    return unit(mix(*layers))


@effect(-16)
def race_won(rng):
    layers = []
    for at, length, names in ((0, 0.1, ("G4", "C5", "D5")), (0.13, 0.1, ("G4", "C5", "D5")), (0.26, 0.2, ("A4", "C5", "F5")), (0.5, 0.85, ("C5", "E5", "G5"))):
        for name in names:
            layers += [(at, horn(rng, note(name), length, 0.95, 0.04 if length < 0.3 else 0.35), 0.34), (at, celesta(note(name) * 2, 0.7, rng, 0.3), 0.13)]
    layers += [(0.5, timpani(note("C3"), 0.8, rng, 0.3), 0.5), (0.26, timpani(note("F2") * 2, 0.3, rng, 0.12), 0.3), (0.5, cymbal(0.9, rng, 0.25), 0.15)]
    layers += [(0.42, applause(rng, 1.25, 26), 0.4), (0.55, sparkle(rng, 0.7, 26, 7, 16, 1.2), 0.24)]
    for at, low_f, top in ((0.62, 1500, 2700), (0.86, 1700, 2500)):
        layers.append((at, chirp_bird(rng, low_f, top, 0.16), 0.1))
    return fit(reverb(mix(*layers), 0.8, 0.15, damping=0.4, seed=128), 1.85)


@effect(-20)
def race_lost(rng):
    layers = []
    for at, length, name in ((0, 0.2, "E4"), (0.23, 0.2, "D4"), (0.46, 0.42, "C4")):
        t = ticks(length)
        # A plunger in front of the trumpet says "wah".
        tone = horn(rng, note(name), length, 0.7, 0.08)
        wah = 0.5 * band(tone, 500 + 900 * np.sin(np.pi * np.clip(t / length, 0, 1)) ** 1.5, 2.2) + 0.35 * low(tone, 700)
        layers += [(at, unit(wah), 0.62), (at, tuba(rng, note(name) / 2, length), 0.3)]
    for at, name in ((0.92, "G5"), (1.03, "C6")):
        layers += [(at, marimba(note(name), 0.5, rng, 0.11), 0.42), (at, celesta(note(name), 0.6, rng, 0.2), 0.26)]
    return fit(reverb(mix(*layers), 0.45, 0.14, damping=0.5, seed=129), 1.45)


# --- chase -------------------------------------------------------------------------------------


@effect(-17)
def chase_start(rng):
    seconds = 1.35
    swell = curve(seconds, (0, 0), (0.1, 0.3), (1.2, 1), (seconds, 0.85))
    rumble = unit(low(noise(rng, seconds, -5), curve(seconds, (0, 120), (seconds, 420), shape="exp"))) * swell
    roll, at, gap = [], 0.0, 0.17
    while at < 1.2:
        roll.append((at, timpani(note("A2") if len(roll) % 2 else note("E3"), 0.3, rng, 0.11), 0.2 + 0.4 * at))
        at += gap
        gap = max(gap * 0.9, 0.055)
    bows = []
    for k, name in enumerate(("A4", "C5", "D5", "E5", "G5", "A5")):
        # Short bow strokes that climb.
        for beat in range(2):
            start = 0.2 * k + 0.1 * beat
            bows.append((start, strings(note(name), 0.11, rng, 0.012, 0.05, 3600), 0.2 + 0.05 * k))
    hit = 1.22
    layers = [(0, rumble, 0.5), *roll, *bows, (0.3, whoosh(rng, 1.1, 0.92, (260, 2600, 1500), q=0.8, attack_shape=2.0), 0.3)]
    layers += [(hit, timpani(note("A2"), 0.7, rng, 0.25), 0.7), (hit, horn(rng, note("A4"), 0.4, 0.9, 0.2), 0.3), (hit, horn(rng, note("E5"), 0.4, 0.9, 0.2), 0.26), (hit, cymbal(0.6, rng, 0.15), 0.18)]
    return fit(reverb(mix(*layers), 0.8, 0.14, damping=0.6, seed=130), 1.95)


@effect(-16)
def chase_caught(rng):
    wave = splash(rng, 1.3, 1.9, 170, 0.75, 0.75)
    roll = whoosh(rng, 0.9, 0.16, (300, 2300, 380), q=0.7, attack_shape=0.8, release_shape=1.3)
    seconds = 0.7
    f = curve(seconds, (0, 700), (seconds, 260), shape="exp") * (1 + 0.2 * np.sin(TAU * np.cumsum(curve(seconds, (0, 9), (seconds, 5))) / SR))
    tumble = sine(f, seconds) * curve(seconds, (0, 0), (0.05, 1), (seconds, 0))
    x = mix((0, roll, 0.75), (0.03, unit(wave), 0.9), (0.12, unit(tumble), 0.2), (0.1, spring(150, 0.5, 0.14, 10, 0.3), 0.18))
    return fit(reverb(drive(x, 0.06), 0.7, 0.12, damping=0.5, seed=131), 1.5)


@effect(-17)
def chase_escaped(rng):
    seconds = 0.9
    t = ticks(seconds)
    fade = 1 / (1 + (t / 0.28) ** 2) * np.clip(t / 0.04, 0, 1) * np.clip((seconds - t) / 0.2, 0, 1)
    path = curve(seconds, (0, 2400), (0.25, 1300), (seconds, 420), shape="exp")
    air = unit(band(noise(rng, seconds, -1.5), path, 0.9)) * fade
    layers = [(0, air, 0.62), (0, boom(120, 48, 0.4, 0.1), 0.35)]
    layers += [(0.14 + 0.032 * k, harp(note(n), 1.1, rng, 1.0), 0.26) for k, n in enumerate(("C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5", "A5", "C6"))]
    for n in ("C4", "G4", "C5", "E5"):
        layers.append((0.52, brass(note(n), 0.85, rng, 0.04, 0.5, 0.65), 0.17))
    layers += [(0.52, celesta(note(n), 1.2, rng, 0.5), 0.34) for n in ("C5", "E5", "G5", "C6")]
    layers += [(0.52, timpani(note("C3"), 0.7, rng, 0.25), 0.35), (0.56, sparkle(rng, 0.8, 26, 8, 16, 1.2), 0.3)]
    return fit(reverb(mix(*layers), 0.9, 0.18, damping=0.4, seed=132), 1.75)


# --- things that are won -----------------------------------------------------------------------


@effect(-18)
def badge(rng):
    pin = mix((0, unit(modal(1900, METAL, 0.012, 0.12, rng)), 0.5), (0, tick(rng, 0.004, 5200), 0.4), (0.055, unit(modal(2450, METAL, 0.016, 0.15, rng)), 0.6), (0.055, boom(260, 130, 0.08, 0.02), 0.6))
    layers = [(0, pin, 0.62)]
    for k, n in enumerate(("G5", "C6", "E6")):
        plate = unit(modal(note(n), CRYSTAL[:5], 0.26, 0.9, rng, detune=0.0014))
        layers += [(0.14 + 0.09 * k, plate, 0.4 + 0.08 * k), (0.14 + 0.09 * k, celesta(note(n), 0.8, rng, 0.3), 0.34)]
    layers.append((0.34, sparkle(rng, 0.4, 14, 9, 17, 1.3, 0.07), 0.26))
    return fit(reverb(mix(*layers), 0.7, 0.18, damping=0.3, seed=133), 1.15)


@effect(-16)
def feat(rng):
    layers = []
    for at, length, name in ((0, 0.13, "C5"), (0.16, 0.13, "D5"), (0.32, 0.13, "E5"), (0.48, 0.2, "G5"), (0.72, 1.05, "C6")):
        layers += [(at, horn(rng, note(name), length, 1.0, 0.05 if length < 0.5 else 0.5), 0.36), (at, celesta(note(name) * 2, 0.8, rng, 0.35), 0.24)]
    for name in ("C4", "G4", "E5"):
        layers += [(0.72, brass(note(name), 1.05, rng, 0.03, 0.55, 0.65), 0.2), (0.72, strings(note(name), 1.2, rng, 0.05, 0.5), 0.16)]
    layers += [(0.48, brass(note(name), 0.22, rng, 0.02, 0.06, 0.6), 0.14) for name in ("B3", "D4", "G4")]
    # Little bells ring at the end: somebody has earned them.
    layers += [(0.76 + 0.085 * k, glass(note(("E6", "G6", "C7", "G6", "E6", "G6", "C7")[k]), 0.5, rng, 0.12, 0.08), 0.24 - 0.018 * k) for k in range(7)]
    layers += [(0.72, timpani(note("C3"), 1.0, rng, 0.35), 0.5), (0.72, cymbal(1.1, rng, 0.3), 0.15), (0.78, sparkle(rng, 0.9, 32, 7, 16, 1.2), 0.24)]
    return fit(reverb(mix(*layers), 1.0, 0.18, damping=0.4, seed=134), 2.15)


def ocarina(rng, freq, seconds: float, attack: float = 0.05) -> np.ndarray:
    """A round clay flute: nearly a sine, with breath and a slow vibrato."""
    t = ticks(seconds)
    f = freq * (1 + 0.006 * np.sin(TAU * 5.1 * t) * np.clip((t - 0.15) / 0.2, 0, 1))
    level = curve(seconds, (0, 0), (attack, 1), (max(seconds - 0.12, attack + 0.02), 0.8), (seconds, 0))
    tone = sine(f, seconds) + 0.09 * sine(2 * f, seconds) + 0.05 * sine(3 * f, seconds)
    return unit((tone + 0.35 * unit(band(noise(rng, seconds), freq * 1.02, 12))) * level)


@effect(-17)
def join(rng):
    layers = []
    for k, n in enumerate(("C4", "G4", "C5", "E5", "G5")):
        layers.append((0.07 * k, harp(note(n), 1.6, rng, 1.3), 0.32))
    for n in ("C4", "G4", "E5"):
        layers.append((0, strings(note(n), 2.0, rng, 0.35, 0.8, 1900), 0.2))
    for at, length, name in ((0.36, 0.24, "E5"), (0.6, 0.24, "G5"), (0.84, 0.95, "C6")):
        layers += [(at, ocarina(rng, note(name), length + 0.08), 0.4), (at, celesta(note(name), 1.0, rng, 0.4), 0.3)]
    layers += [(0.84, choir([note("C5"), note("E5"), note("G5")], 1.2, rng, "a", 0.15, 0.9), 0.14), (0.95, sparkle(rng, 0.7, 20, 8, 16, 1.2), 0.18)]
    return fit(reverb(mix(*layers), 1.0, 0.22, damping=0.4, seed=135), 2.3)


@effect(-20)
def album(rng):
    def click(freq: float, weight: float) -> np.ndarray:
        return mix((0, unit(modal(freq, METAL, 0.006, 0.08, rng)), 0.6), (0, tick(rng, 0.004, 4800), 0.8), (0, boom(320, 170, 0.04, 0.009), weight))

    # Shutter: mirror up, mirror down, then the film moves on.
    whirr = unit(band(pulse(curve(0.24, (0, 190), (0.06, 260), (0.24, 235)), 0.24, 0.3) + 0.6 * noise(rng, 0.24), 2300, 1.4)) * curve(0.24, (0, 0), (0.03, 1), (0.19, 0.8), (0.24, 0))
    layers = [(0, click(1650, 0.35), 0.9), (0.085, click(1320, 0.5), 1.0), (0.14, whirr, 0.34)]
    at = 0.48
    for stroke, (length, up) in enumerate(((0.1, True), (0.085, False), (0.1, True), (0.13, False))):
        # Graphite on paper: grainy, brighter when the hand goes up.
        tone = curve(length, (0, 2400), (length, 3900)) if up else curve(length, (0, 3700), (length, 2300))
        scratch = band(noise(rng, length), tone, 1.1) * torn(rng, length, 170, 1.3) * curve(length, (0, 0), (0.3 * length, 1), (length, 0))
        layers.append((at, unit(scratch), 0.6 - 0.04 * stroke))
        at += length + 0.025
    layers += [(at + 0.02, celesta(note("G5"), 0.6, rng, 0.24), 0.22), (at + 0.1, celesta(note("E6"), 0.7, rng, 0.3), 0.28)]
    return fit(reverb(mix(*layers), 0.35, 0.12, damping=0.5, seed=136), 1.6)


@effect(-19)
def learn(rng):
    layers = []
    for k in range(10):
        # A hand bell: the clapper strikes both sides in turn.
        freq = note("A6") * (1.0 if k % 2 else 0.985)
        bell = modal(freq, ((0.5, 0.3, 1.4), (1, 1, 1), (1.19, 0.3, 0.8), (1.51, 0.35, 0.7), (2.02, 0.6, 0.6), (3.02, 0.4, 0.35), (4.2, 0.24, 0.22)), 0.15, 0.8, rng, detune=0.0016)
        layers += [(0.076 * k + rng.uniform(0, 0.008), unit(bell), (0.7 + 0.3 * (k % 2)) * (1 - 0.05 * k)), (0.076 * k, tick(rng, 0.004, 5600), 0.22)]
    layers += [(0.78, celesta(note("C6"), 0.8, rng, 0.32), 0.42), (0.86, celesta(note("E6"), 0.8, rng, 0.32), 0.42), (0.94, celesta(note("G6"), 0.9, rng, 0.36), 0.48), (0.84, sparkle(rng, 0.5, 20, 8, 17, 1.2), 0.36)]
    return fit(reverb(mix(*layers), 0.6, 0.15, damping=0.3, seed=137), 1.65)


@effect(-21)
def resume(rng):
    warm = low(strings(note("C4"), 1.0, rng, 0.3, 0.5, 1500) + 0.8 * strings(note("G4"), 1.0, rng, 0.3, 0.5, 1500), 1900)
    layers = [(0, whoosh(rng, 0.6, 0.36, (300, 1900, 900), q=0.8, attack_shape=1.8), 0.26), (0, unit(warm), 0.3)]
    layers += [(0.12 * k, harp(note(n), 1.1, rng, 1.0), 0.5) for k, n in enumerate(("G4", "C5", "E5"))]
    layers += [(0.36, celesta(note("G5"), 0.9, rng, 0.4), 0.6), (0.4, sparkle(rng, 0.3, 7, 7, 13, 1.2), 0.12)]
    return fit(reverb(mix(*layers), 0.7, 0.18, damping=0.4, seed=138), 1.2)


@effect(-20)
def mode(rng):
    lever = mix((0, unit(modal(880, WOOD, 0.014, 0.1, rng)), 0.7), (0, tick(rng, 0.005, 3000), 0.35), (0, boom(230, 110, 0.09, 0.022), 0.6))
    layers = [(0, lever, 0.7)]
    for k, n in enumerate(("D5", "A5", "E6", "A5", "D6")):
        layers.append((0.06 + 0.07 * k, glass(note(n), 0.7, rng, 0.16, 0.1), 0.42 - 0.03 * k))
        # The same again from the other side of the mirror.
        layers.append((0.13 + 0.07 * k, celesta(note(n) * 0.997, 0.7, rng, 0.25), 0.17))
    layers += [(0.05, shimmer(rng, 0.9, (note("A6"), note("E7")), 0.22, 0.22), 0.15), (0.03, whoosh(rng, 0.5, 0.2, (600, 4200, 1400), q=0.9), 0.24)]
    return fit(reverb(mix(*layers), 0.7, 0.2, damping=0.3, seed=139), 1.05)

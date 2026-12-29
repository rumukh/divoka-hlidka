"""Effects of World 2: those who hunt the postwoman, and those who help her.

Nobody says a word here. The hunters talk through a bassoon and a trombone; dog, marten, owl and jay have throats of their
own: vocal cords (`pulse_at`), breath, and the resonances of a mouth that opens and closes.
"""

from __future__ import annotations

import numpy as np

from parts import chirp_bird, creak, sparkle, wing_beat
from sfx_air import gravel, torn
from sfx_library import flap
from sfx_post import leaves, paw, post, rope, squeak
from synth import (
    METAL, SR, TAU, WOOD, band, boom, celesta, count, curve, cymbal, decay, drive, fit, high, low, mix, modal,
    noise, note, phase_of, pulse_at, reverb, saw, sine, spring, tick, ticks, timpani, unit, wander, whoosh,
)

# --- hunters -----------------------------------------------------------------------------------


def melody(seconds: float, *points: tuple[float, str]) -> np.ndarray:
    """A pitch that slides through notes: (time, note)."""
    return curve(seconds, *[(at, note(name)) for at, name in points], shape="exp")


def blown(seconds: float, *points: tuple[float, float]) -> np.ndarray:
    """How hard somebody blows, 0 to 1. It begins and ends with silence."""
    return curve(seconds, (0, 0), *points, (seconds, 0))


def bassoon(rng, path: np.ndarray, level: np.ndarray, mouth: np.ndarray | float = 1.0) -> np.ndarray:
    """The reed and the long wooden throat of a bassoon. `mouth` opens it further: a question becomes a bright one."""
    seconds = len(path) / SR
    t = ticks(seconds)
    f = path * (1 + 0.007 * np.sin(TAU * 5.4 * t) * np.clip((t - 0.12) / 0.15, 0, 1) + 0.0015 * wander(rng, seconds, 40, False))
    reed = pulse_at(phase_of(f, seconds, rng.random()), f, 0.16) + 0.03 * noise(rng, seconds)
    reed = low(reed, 700 + 2300 * level**1.3, 0.8)
    wide = np.broadcast_to(np.asarray(mouth, float), (len(path),))
    tone = band(reed, 470 * wide, 2.3) + 0.5 * band(reed, 1120 * wide, 3.0) + 0.2 * band(reed, 2150 * wide, 3.0) + 0.5 * low(reed, 330)
    return unit(tone * level)


def trombone(rng, path: np.ndarray, level: np.ndarray, growl: float = 0.0) -> np.ndarray:
    """Brass that can slide. `growl`: the player hums along, and the tone gets hair on its teeth."""
    seconds = len(path) / SR
    t = ticks(seconds)
    f = path * (1 + 0.008 * np.sin(TAU * 5.8 * t) * np.clip((t - 0.15) / 0.12, 0, 1))
    tone = saw(f, seconds, rng.random()) + saw(f * 1.0035, seconds, rng.random()) + 0.5 * saw(f * 0.997, seconds, rng.random())
    tone *= 1 - growl * (0.5 + 0.5 * np.sin(TAU * 31 * t))
    tone = low(tone, 280 + 2700 * level**1.5, 0.8)
    return unit((tone + 0.8 * band(tone, 560, 1.2) + 0.42 * band(tone, 1300, 1.4)) * level)


@post(-20)
def hunter_huh_a(rng):
    """Nimrod: 'Hm? Hmmm?' with a long neck."""
    first = bassoon(rng, melody(0.11, (0, "D3"), (0.11, "D3")), blown(0.11, (0.02, 0.8), (0.07, 0.7)), 0.85)
    second = bassoon(rng, melody(0.42, (0, "E3"), (0.12, "G3"), (0.34, "D4"), (0.42, "E4")), blown(0.42, (0.035, 0.75), (0.28, 1), (0.35, 0.8)), curve(0.42, (0, 0.8), (0.42, 1.35)))
    return fit(reverb(mix((0, first, 0.7), (0.15, second, 1.0)), 0.3, 0.1, damping=0.6, seed=251), 0.72)


@post(-20)
def hunter_huh_b(rng):
    """Pytlík: rounder and more careful."""
    tone = bassoon(rng, melody(0.5, (0, "C3"), (0.16, "C3"), (0.38, "A3"), (0.5, "G3")), blown(0.5, (0.05, 0.6), (0.2, 0.62), (0.36, 0.95), (0.42, 0.7)), curve(0.5, (0, 0.72), (0.38, 1.12), (0.5, 0.95)))
    soft = low(trombone(rng, melody(0.5, (0, "C3"), (0.16, "C3"), (0.38, "A3"), (0.5, "G3")), blown(0.5, (0.05, 0.5), (0.36, 0.7), (0.42, 0.5))), 900)
    return fit(reverb(mix((0, tone, 1.0), (0, soft, 0.45)), 0.3, 0.1, damping=0.6, seed=252), 0.68)


@post(-20)
def hunter_huh_c(rng):
    """Three little steps up, and the last one stays open."""
    layers = [(0.105 * k, bassoon(rng, melody(0.085, (0, name), (0.085, name)), blown(0.085, (0.015, 0.75), (0.055, 0.65)), 0.9), 0.7) for k, name in enumerate(("C3", "E3"))]
    last = bassoon(rng, melody(0.34, (0, "G3"), (0.14, "A3"), (0.34, "D4")), blown(0.34, (0.03, 0.8), (0.22, 1), (0.28, 0.75)), curve(0.34, (0, 0.85), (0.34, 1.3)))
    return fit(reverb(mix(*layers, (0.21, last, 1.0)), 0.3, 0.1, damping=0.6, seed=253), 0.7)


def alarm(rng, notes, seed: int) -> np.ndarray:
    """notes: (start, length, points of the melody, growl)"""
    layers = []
    for at, length, points, growl in notes:
        level = blown(length, (0.018, 0.95), (0.06, 0.8), (0.72 * length, 1.0))
        layers.append((at, trombone(rng, melody(length, *points), level, growl), 0.7 + 0.3 * min(length / 0.3, 1)))
    at = notes[-1][0]
    layers += [(at, timpani(note("G2"), 0.4, rng, 0.12), 0.4), (at, cymbal(0.4, rng, 0.07), 0.08)]
    return fit(reverb(drive(mix(*layers), 0.06), 0.35, 0.1, damping=0.6, seed=seed), 0.8)


@post(-17)
def hunter_hey_a(rng):
    """There she is! A rip upwards, straight from the boots."""
    return alarm(rng, [(0, 0.1, ((0, "G3"), (0.1, "G3")), 0.1), (0.125, 0.42, ((0, "C3"), (0.09, "D4"), (0.42, "E4")), 0.3)], 254)


@post(-17)
def hunter_hey_b(rng):
    return alarm(rng, [(0, 0.09, ((0, "E3"), (0.09, "E3")), 0.1), (0.11, 0.09, ((0, "E3"), (0.09, "E3")), 0.1), (0.22, 0.4, ((0, "A3"), (0.05, "C4"), (0.27, "C4"), (0.4, "A3")), 0.35)], 255)


@post(-17)
def hunter_hey_c(rng):
    return alarm(rng, [(0, 0.15, ((0, "D3"), (0.08, "A3"), (0.15, "A3")), 0.15), (0.17, 0.44, ((0, "A3"), (0.07, "D4"), (0.32, "D4"), (0.44, "G4")), 0.3)], 256)


@post(-20)
def hunter_dizzy(rng):
    """The hat is over his eyes, his knees are of rubber, and birds and stars go round his head."""
    layers = [(0, spring(118, 0.8, 0.26, 7, 0.34), 0.5), (0, unit(modal(230, WOOD, 0.02, 0.15, rng)), 0.3)]
    for k in range(9):
        # They fly in a circle: near and high in front of him, far and low behind.
        orbit = 0.5 + 0.5 * np.sin(TAU * k / 4.5)
        up = 1750 + 520 * orbit
        layers.append((0.22 + 0.155 * k, chirp_bird(rng, up, up * 1.42, 0.09), (0.1 + 0.16 * orbit) * (1 - 0.06 * k)))
    layers += [(0.3 + 0.31 * k, celesta(note(name), 0.8, rng, 0.26), 0.3 - 0.04 * k) for k, name in enumerate(("E6", "C6", "G6", "D6"))]
    sway = trombone(rng, melody(1.1, (0, "A3"), (0.25, "E3"), (0.5, "G3"), (0.8, "D3"), (1.1, "C3")), blown(1.1, (0.06, 0.6), (0.8, 0.4)))
    layers.append((0.1, low(sway, 1300), 0.42))
    return fit(reverb(mix(*layers), 0.5, 0.14, damping=0.5, seed=257), 1.85)


def boot(rng, heel: float) -> np.ndarray:
    """A heavy boot on the ground of the wood: heel, sole, leaves, and a little leather."""
    layers = [(0, boom(125 * heel, 58 * heel, 0.2, 0.04, 0.02), 1.0), (0.055, boom(150 * heel, 74 * heel, 0.16, 0.028, 0.02), 0.45), (0, unit(low(noise(rng, 0.12, -3), 520) * decay(0.12, 0.02, 0.003)), 0.5)]
    layers += [(0.01, leaves(rng, 0.17, 46, (1.4, 1.9), (700, 3800)), 0.5), (0.03, unit(band(creak(rng, 0.12, 50, 90, 1.5), 900, 1.2)), 0.1)]
    return mix(*layers)


@post(-30, vary=0.06)
def hunter_step_a(rng):
    return boot(rng, 1.0)


@post(-30, vary=0.06)
def hunter_step_b(rng):
    return boot(rng, 1.12)


@post(-18, vary=0.03)
def trap_snap(rng):
    """Clack! Two wooden jaws and a spring; then the net falls together."""
    jaws = mix((0, unit(modal(410, WOOD, 0.018, 0.16, rng, attack=0.0008)), 1.0), (0, unit(modal(930, METAL[:6], 0.02, 0.2, rng)), 0.4), (0, tick(rng, 0.006, 2700), 0.55), (0, boom(210, 92, 0.18, 0.04, 0.02), 0.7))
    zip_ = band(noise(rng, 0.16, -1), curve(0.16, (0, 700), (0.16, 2100), shape="exp"), 1.2) * curve(0.16, (0, 0), (0.09, 1), (0.16, 0))
    layers = [(0, jaws, 1.0), (0.014, jaws, 0.4), (0.02, spring(210, 0.42, 0.09, 16, 0.22), 0.28), (0.05, unit(zip_), 0.34), (0.19, flap(rng, 2.2), 0.4), (0.2, leaves(rng, 0.2, 26, (1.1, 2.6)), 0.22)]
    return fit(reverb(drive(mix(*layers), 0.36), 0.3, 0.1, damping=0.6, seed=258), 0.65)


@post(-26)
def trap_creak(rng):
    """Something is under tension here. Better go around it."""
    return fit(reverb(mix((0, rope(rng, 0.42, 14, 44), 0.7), (0.3, unit(low(creak(rng, 0.5, 9, 30, 0.75), 2200)), 0.8), (0.72, unit(modal(520, WOOD, 0.01, 0.1, rng)), 0.24)), 0.3, 0.1, damping=0.6, seed=259), 0.95)


# --- the dachshund -----------------------------------------------------------------------------


def bark(rng, pitch: float, seconds: float = 0.176, rough: float = 0.4, jaw: float = 1.0, up: float = 1.09, end: float = 0.95) -> np.ndarray:
    """Vaf! The voice jumps up into it, every second swing of the cords is weaker, the jaw opens and shuts, and then it is over at once."""
    f = pitch * curve(seconds, (0, 0.64), (0.33 * seconds, up), (seconds, end), shape="exp") * (1 + 0.074 * wander(rng, seconds, 150, False))
    phase = phase_of(f, seconds, rng.random())
    cords = pulse_at(phase, f, 0.277) * (1 - rough * (0.5 + 0.5 * np.cos(np.pi * phase)))
    source = cords + 0.1 * rng.standard_normal(count(seconds)) * (0.3 + 0.7 * np.clip(np.sin(TAU * phase), 0, 1))
    mouth = jaw * curve(seconds, (0, 0.57), (0.33 * seconds, 1.0), (seconds, 0.57))
    voice = band(source, 1100 * mouth, 3.5) + 0.73 * band(source, 1306 * mouth, 4.8) + 0.67 * band(source, 2634 * mouth, 5.0) + 0.13 * band(source, 3900 * mouth, 4.0) + 0.45 * low(source, 420)
    t = ticks(seconds)
    level = np.clip(t / 0.003, 0, 1) * np.exp(-np.maximum(t - 0.45 * seconds, 0) / (0.12 * seconds)) * np.clip((seconds - t) / 0.015, 0, 1)
    return unit(low(voice, 3600) * level)


@post(-19, vary=0.03)
def dog_bark_a(rng):
    """Vaf! Vaf! The pictures open his mouth every 0.34 seconds."""
    return fit(reverb(mix((0, bark(rng, 473), 1.0), (0.34, bark(rng, 490), 0.95)), 0.35, 0.1, damping=0.55, seed=260), 0.72)


@post(-19, vary=0.03)
def dog_bark_b(rng):
    """Vaf-vaf ... vaf!"""
    return fit(reverb(mix((0, bark(rng, 455, 0.14), 0.85), (0.17, bark(rng, 500), 1.0), (0.51, bark(rng, 470), 0.85)), 0.35, 0.1, damping=0.55, seed=261), 0.9)


@post(-19, vary=0.03)
def dog_bark_c(rng):
    """With a small growl to begin with. He is a very large dog, as far as he knows."""
    seconds = 0.26
    f = 132 * curve(seconds, (0, 0.85), (seconds, 1.12)) * (1 + 0.05 * wander(rng, seconds, 60, False))
    phase = phase_of(f, seconds)
    cords = pulse_at(phase, f, 0.3) * (1 - 0.5 * (0.5 + 0.5 * np.cos(np.pi * phase))) + 0.12 * noise(rng, seconds)
    growl_ = unit((band(cords, 520, 2.0) + 0.6 * band(cords, 1150, 3.0)) * curve(seconds, (0, 0.06), (0.03, 0.6), (0.2, 1), (seconds, 0.2)) * (0.7 + 0.3 * np.sin(TAU * 27 * ticks(seconds))))
    return fit(reverb(mix((0, low(growl_, 2200), 0.4), (0.24, bark(rng, 485), 1.0), (0.58, bark(rng, 465), 0.9)), 0.35, 0.1, damping=0.55, seed=262), 0.96)


def sniff(rng, seconds: float, tone: float = 1.0) -> np.ndarray:
    """Air goes into a wet nose, faster and faster, and stops."""
    air = noise(rng, seconds, -2.2)
    path = tone * curve(seconds, (0, 2170), (seconds, 1330), shape="exp")
    drawn = 1.1 * band(air, 400 * tone, 1.2) + band(air, path, 4.0) + 0.16 * band(air, 2530 * tone, 1.5) + 0.2 * high(air, 6000)
    wet = 1 - 0.43 * (0.5 + 0.5 * np.sin(TAU * 42 * ticks(seconds)))
    return unit(drawn * wet * curve(seconds, (0, 0.05), (0.62 * seconds, 1), (0.72 * seconds, 0.7), (seconds, 0)))


@post(-24)
def dog_sniff(rng):
    """Along the trail: here, here, here, and there!"""
    layers, at = [], 0.0
    for seconds, tone, level, rest in ((0.13, 1.0, 0.7, 0.05), (0.11, 1.06, 0.7, 0.05), (0.12, 1.02, 0.8, 0.05), (0.15, 1.1, 0.9, 0.16), (0.11, 1.06, 0.7, 0.05), (0.24, 0.94, 1.0, 0)):
        layers.append((at, sniff(rng, seconds, tone), level))
        at += seconds + rest
    return fit(reverb(mix(*layers), 0.25, 0.07, damping=0.6, seed=263), 1.3)


def pant(rng, inward: bool) -> np.ndarray:
    """Hh. The tongue is out."""
    seconds = 0.15
    air = noise(rng, seconds, -1.6)
    f = 770 if inward else 1000
    breath_ = band(air, f, 2.6) + 0.65 * band(air, 2 * f, 2.9) + 0.08 * high(air, 4500)
    return unit(breath_ * curve(seconds, (0, 0), (0.31 * seconds, 1), (seconds, 0)) ** 1.7) * (0.35 if inward else 1.0)


@post(-20)
def dog_happy(rng):
    """He has got something! Two yips, panting, and the tail beats on the ground."""
    layers = [(0, bark(rng, 640, 0.12, 0.3, 1.1, 1.2, 1.0), 0.85), (0.16, bark(rng, 700, 0.14, 0.3, 1.15, 1.25, 1.05), 1.0)]
    layers += [(0.36 + 0.115 * k, pant(rng, k % 2 == 0), 0.62) for k in range(7)]
    layers += [(0.33 + 0.125 * k, mix((0, paw(rng, 1.2), 1.0), (0, leaves(rng, 0.05, 9, (1.2, 2.4)), 0.3)), 0.2) for k in range(7)]
    layers.append((1.2, bark(rng, 660, 0.13, 0.3, 1.12, 1.2, 1.0), 0.8))
    return fit(reverb(mix(*layers), 0.3, 0.09, damping=0.55, seed=264), 1.5)


@post(-20)
def dog_howl(rng):
    """A-uuuu! He means it very seriously, but he is only this small."""
    seconds = 1.49
    t = ticks(seconds)
    f = 449 * curve(seconds, (0, 0.57), (0.12, 1.0), (0.7 * seconds, 0.92), (seconds, 0.735), shape="exp") * (1 + 0.014 * np.sin(TAU * 4.3 * t) * np.clip((t - 0.3) / 0.4, 0, 1) + 0.008 * wander(rng, seconds, 40, False))
    phase = phase_of(f, seconds)
    cords = pulse_at(phase, f, 0.36) * (1 - 0.18 * (0.5 + 0.5 * np.cos(np.pi * phase))) + 0.28 * rng.standard_normal(count(seconds))
    mouth = curve(seconds, (0, 1.62), (0.16, 1.0), (seconds, 0.85))
    voice = band(cords, 630 * mouth, 1.5) + 0.06 * band(cords, 2700, 4) + 0.21 * low(cords, 500)
    level = curve(seconds, (0, 0), (0.04, 0.7), (0.2, 1), (0.7 * seconds, 0.6), (seconds, 0))
    return fit(reverb(unit(low(voice, 2350) * level), 0.9, 0.2, damping=0.6, seed=265), 1.95)


# --- marten and owl ----------------------------------------------------------------------------


@post(-21)
def marten_hiss(rng):
    """Khhhh! And then a very short one, because she thinks it is funny."""
    def hiss(seconds: float, colour: float) -> np.ndarray:
        air = noise(rng, seconds, -2.3)
        path = colour * curve(seconds, (0, 1280), (0.3 * seconds, 5000), (seconds, 3700), shape="exp")
        spit = (band(air, path, 2.6) + band(air, 1.7 * path, 1.4)) * (0.83 + 0.17 * np.sin(TAU * 67 * ticks(seconds)))
        return unit(low(spit, 8000) * curve(seconds, (0, 0), (0.05, 1), (0.6 * seconds, 0.9), (seconds, 0)))

    return fit(reverb(mix((0, hiss(0.6, 1.0), 1.0), (0.7, hiss(0.13, 0.9), 0.55), (0.87, hiss(0.16, 1.0), 0.6)), 0.3, 0.09, damping=0.55, seed=266), 1.15)


@post(-26, whole=True)
def marten_run(rng):
    """She gallops over bark: a circle of 1.2 seconds, for `Sound.loop`. It begins between two leaps."""
    seconds = 1.2
    out = np.zeros(count(seconds))
    for leap in range(4):
        for claw, (after, weight) in enumerate(((0.0, 1.0), (0.022, 0.8), (0.1, 0.75), (0.128, 0.65))):
            at = 0.06 + 0.3 * leap + after + rng.uniform(-0.006, 0.006)
            wood = unit(modal(rng.uniform(420, 620), WOOD[:4], 0.007, 0.06, rng, attack=0.001))
            scratch = gravel(rng, [(rng.uniform(0, 0.03), rng.uniform(0.2, 1)) for _ in range(7)], (1500, 4200), (0.0006, 0.002), 1.4)
            step = mix((0, wood, 0.6), (0, paw(rng, 0.9), 0.55), (0.002, scratch, 0.34)) * weight * rng.uniform(0.85, 1.0)
            index = (count(at) + np.arange(len(step))) % len(out)
            np.add.at(out, index, step)
            del claw
    return out


def feathers(rng, seconds: float, freqs: tuple[float, float], attack: float, rustle: float = 0.3) -> np.ndarray:
    """One beat of feathered wings: softer than leather, with the whisper of many quills."""
    air = noise(rng, seconds, -2)
    path = curve(seconds, (0, 0.6 * freqs[1]), (attack, freqs[1]), (seconds, 0.45 * freqs[1]), shape="exp")
    sweep = band(air, path, 0.7) * curve(seconds, (0, 0), (attack, 1), (0.6 * seconds, 0.35), (seconds, 0)) ** 1.4
    whisper = band(noise(rng, seconds, -1), 2.8 * freqs[1], 0.6) * torn(rng, seconds, 60, 1.0) * curve(seconds, (0, 0), (1.15 * attack, 1), (0.6 * seconds, 0.3), (seconds, 0))
    return mix((0, wing_beat(rng, seconds, freqs, attack, 0.2), 0.55), (0, unit(sweep), 0.75), (0, unit(whisper), rustle))


@post(-26)
def owl_wings(rng):
    """Four slow beats high above, each a little nearer. Her shadow is on the ground for two seconds."""
    beats = [(0.05 + 0.5 * k, feathers(rng, 0.46, (150, 430 + 40 * k), 0.13), 0.34 + 0.22 * k) for k in range(4)]
    return fit(reverb(mix(*beats), 0.5, 0.12, damping=0.7, seed=267), 2.1)


@post(-19)
def owl_swoop(rng):
    """Down with narrow wings; the air is torn, and she is gone again."""
    seconds = 0.75
    t = ticks(seconds)
    way = (t - 0.13) / 0.075
    near = 1 / (1 + np.where(way < 0, 1.0, 0.32) * way**2)
    path = curve(seconds, (0, 1500), (0.13, 1250), (0.32, 520), (seconds, 330), shape="exp")
    source = noise(rng, seconds, -1.5)
    air = (band(source, path, 1.1) + 0.4 * band(source, 2.3 * path, 0.9)) * near
    press = low(noise(rng, seconds, -4), 210) * near**1.6
    edge = np.clip(t / 0.02, 0, 1) * np.clip((seconds - t) / 0.12, 0, 1)
    beats = [(0.24 + 0.17 * k, feathers(rng, 0.17, (180, 620), 0.045), 0.4 - 0.12 * k) for k in range(3)]
    return fit(reverb(mix((0, unit(air) * edge, 0.95), (0, unit(press) * edge, 0.6), *beats), 0.5, 0.11, damping=0.6, seed=268), 0.95)


def hoot(rng, f0: float, seconds: float, attack: float = 0.028) -> np.ndarray:
    """Huu: nearly a pure tone, blown into the hollow of two hands."""
    t = ticks(seconds)
    f = f0 * curve(seconds, (0, 0.8), (0.4 * seconds, 1.0), (0.75 * seconds, 0.93), (seconds, 0.89)) * (1 + 0.004 * np.sin(TAU * 14 * t))
    level = curve(seconds, (0, 0), (min(attack, 0.4 * seconds), 1), (0.6 * seconds, 0.85), (seconds, 0)) ** 1.4
    air = unit(band(noise(rng, seconds), f, 9))
    return unit((sine(f, seconds) + 0.18 * sine(2 * f, seconds) + 0.06 * sine(3 * f, seconds) + 0.05 * air) * level)


def owl_call(rng) -> np.ndarray:
    """Huu! ... hu, hu-huuu."""
    return mix((0, hoot(rng, 363, 0.35), 0.9), (0.87, hoot(rng, 352, 0.16), 0.55), (1.12, hoot(rng, 363, 0.16), 0.7), (1.38, hoot(rng, 363, 0.45), 1.0))


@post(-23)
def owl_hoot(rng):
    return fit(reverb(owl_call(rng), 0.9, 0.2, damping=0.65, gap=0.03, seed=269), 2.5)


# --- the jay -----------------------------------------------------------------------------------


def caw(rng, pitch: float, seconds: float, bend: tuple[float, float, float] = (1.08, 1.4, 0.93), purr: float = 0.35, nose: float = 1.0, air: float = 0.16) -> np.ndarray:
    """One syllable of a jay who is in a good mood: a small nasal trumpet with a purr in it. Real ones are three times as rough."""
    t = ticks(seconds)
    f = pitch * curve(seconds, (0, bend[0]), (0.6 * seconds, bend[1]), (seconds, bend[2]), shape="exp") * (1 + 0.038 * wander(rng, seconds, 90, False))
    cords = (pulse_at(phase_of(f, seconds, rng.random()), f, 0.32) + air * rng.standard_normal(count(seconds))) * (1 - purr * (0.5 + 0.5 * np.sin(TAU * 59 * t + rng.uniform(0, 6))))
    beak = nose * curve(seconds, (0, 0.7), (0.4 * seconds, 1.0), (seconds, 0.7))
    voice = band(cords, 1660 * beak, 4.2) + 1.2 * band(cords, 1800 * beak, 5.9) + 0.35 * band(cords, 4200 * beak, 4.5)
    return unit(low(voice, 3600) * curve(seconds, (0, 0), (0.009, 1), (0.6 * seconds, 0.8), (seconds, 0)))


def tweet(rng, f0: float, f1: float, f2: float, seconds: float) -> np.ndarray:
    """A round whistle, which jays borrow from other birds."""
    f = curve(seconds, (0, f0), (0.4 * seconds, f1), (seconds, f2), shape="exp")
    level = curve(seconds, (0, 0), (0.014, 1), (0.65 * seconds, 0.75), (seconds, 0))
    return unit((sine(f, seconds) + 0.12 * sine(2 * f, seconds) + 0.12 * unit(band(noise(rng, seconds), f, 8))) * level)


def chatter(rng, *layers, seed: int, length: float) -> np.ndarray:
    return fit(reverb(mix(*layers), 0.4, 0.1, damping=0.5, seed=seed), length)


@post(-21, vary=0.03)
def jay_a(rng):
    """Kja, kja!"""
    return chatter(rng, (0, caw(rng, 1090, 0.13), 0.85), (0.18, caw(rng, 1200, 0.17), 1.0), seed=271, length=0.52)


@post(-21, vary=0.03)
def jay_b(rng):
    """Krrr-ik?"""
    trill = [(0.04 * k, caw(rng, 960 + 24 * k, 0.036, (1.0, 1.15, 1.0), 0.1), 0.6 + 0.05 * k) for k in range(6)]
    return chatter(rng, *trill, (0.27, caw(rng, 1180, 0.15, (0.85, 1.15, 1.6), 0.15, 1.1), 1.0), seed=272, length=0.6)


@post(-21, vary=0.03)
def jay_c(rng):
    """Kek-kek-kek-kja: she has a lot to tell."""
    layers = [(0.095 * k, caw(rng, pitch, 0.065, (1.05, 1.3, 1.0), 0.2), 0.8) for k, pitch in enumerate((1200, 1130, 1260, 1170))]
    return chatter(rng, *layers, (0.41, caw(rng, 1090, 0.19), 1.0), seed=273, length=0.78)


@post(-21, vary=0.03)
def jay_d(rng):
    """Piii-uu, kjak!"""
    return chatter(rng, (0, tweet(rng, 1500, 2050, 1280, 0.26), 0.62), (0.32, caw(rng, 1160, 0.11), 1.0), seed=274, length=0.62)


@post(-21, vary=0.03)
def jay_e(rng):
    """Fi-fi-fiu, kja-kja: a song that belongs to somebody else."""
    layers = [(0.1 * k, tweet(rng, f, f * 1.12, f * 0.98, 0.075), 0.5) for k, f in enumerate((1568, 1760, 2093))]
    return chatter(rng, *layers, (0.31, tweet(rng, 1760, 1720, 1175, 0.13), 0.55), (0.49, caw(rng, 1090, 0.1), 0.8), (0.62, caw(rng, 1230, 0.15), 1.0), seed=275, length=0.92)


@post(-18)
def jay_warn(rng):
    """Krraa! Krraa! Krraa! The whole wood knows it now: somebody is coming."""
    layers = [(0.225 * k, caw(rng, 980 + 40 * k, 0.19, (1.0, 1.25, 0.9), 0.75, 1.1, 0.5), 0.9 + 0.05 * k) for k in range(3)]
    return fit(reverb(mix(*layers), 0.6, 0.13, damping=0.5, seed=276), 0.98)


@post(-20)
def carry(rng):
    """Hop on! The jay takes her by the collar and carries her over, with wings that have a lot to do."""
    beats, at = [], 0.0
    for k in range(8):
        # Down with all her strength, and up a little lighter.
        beats += [(at, feathers(rng, 0.17, (190 + 8 * k, 680 + 40 * k), 0.055), (0.95 - 0.04 * k) * (1.0 if k % 2 else 0.88)), (at + 0.095, feathers(rng, 0.09, (260, 1050), 0.035), 0.3)]
        at += 0.165 - 0.004 * k + 0.008 * ((k * 3) % 4 - 1.5)
    lift = whoosh(rng, 1.2, 0.6, (260, 1000, 1300), q=0.8, attack_shape=1.2)
    layers = [*beats, (0.03, caw(rng, 1090, 0.13), 0.36), (0.0, lift, 0.24), (1.02, caw(rng, 1180, 0.1), 0.28), (1.15, caw(rng, 1250, 0.15, (0.95, 1.25, 1.5)), 0.32)]
    return fit(reverb(mix(*layers), 0.4, 0.1, damping=0.55, seed=277), 1.6)


@post(-18)
def freed(rng):
    """A latch, a small door, and whoever sat there is off and away."""
    latch = mix((0, unit(modal(1180, METAL[:6], 0.014, 0.14, rng)), 0.7), (0, tick(rng, 0.004, 3200), 0.5), (0, boom(240, 120, 0.1, 0.022), 0.5))
    hinge = squeak(rng, 0.24, (0, 1150), (0.11, 1420), (0.24, 1200))
    layers = [(0, latch, 0.7), (0.05, hinge, 0.3), (0.3, unit(modal(420, METAL[:5], 0.03, 0.2, rng)), 0.24)]
    at = 0.3
    for k in range(9):
        layers.append((at, feathers(rng, 0.12, (300 + 25 * k, 900 + 70 * k), 0.036), 0.8 * 0.87**k * (1.0 if k % 2 else 0.85)))
        at += 0.088 + 0.006 * ((k * 3) % 4 - 1.5)
    layers += [(0.42 + 0.13 * k, tweet(rng, f, f * 1.2, f * 1.05, 0.09), 0.28 - 0.03 * k) for k, f in enumerate((1568, 1760, 2093, 2349))]
    layers += [(0.36 + 0.08 * k, celesta(note(name), 1.0, rng, 0.36), 0.42) for k, name in enumerate(("C5", "E5", "G5", "C6", "E6"))]
    layers.append((0.7, sparkle(rng, 0.5, 14, 8, 15, 1.2), 0.16))
    return fit(reverb(mix(*layers), 0.7, 0.16, damping=0.4, seed=278), 1.7)

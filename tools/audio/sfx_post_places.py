"""Effects of World 2: the things of its rounds. Forest and ravine, town, station, mountains, the camp of the hunters, their
lodge, and Christmas Eve.
"""

from __future__ import annotations

import numpy as np

from parts import creak, pop, rolling, shimmer, sparkle
from parts import splash as water
from sfx_air import crumbs, gravel, torn
from sfx_library import flap
from sfx_post import boing, carton, doorbell, hazelnut, leaves, paw, post, ratchet, rope, squeak, thump, tin
from synth import (
    CRYSTAL, METAL, SR, STONE, TAU, WOOD, band, boom, bubble, count, curve, cymbal, decay, drive, fit, harp, high, low,
    mix, modal, noise, note, reverb, saw, sine, spring, tick, ticks, unit, wander, whoosh,
)

# --- ingredients -------------------------------------------------------------------------------


def snap(rng, freq: float, tau: float) -> np.ndarray:
    """Wood breaks: a knock, and fibres that tear."""
    fibres = unit(band(noise(rng, 0.12), freq * 4.4, 0.6) * decay(0.12, 0.6 * tau, 0.0004))
    return unit(mix((0, unit(modal(freq, WOOD, tau, 0.25, rng)), 0.7), (0, fibres, 0.7)))


def drone(rng, freq: np.ndarray) -> np.ndarray:
    """Something heavy turns in its bearings: a hum that is made of rumble."""
    seconds = len(freq) / SR
    return unit(sum(share * band(noise(rng, seconds, -1), k * freq, q) for k, share, q in ((1, 1.0, 9), (2, 0.7, 11), (3, 0.5, 13), (5, 0.35, 15))))


def lumps(rng, seconds: float, turns: float, corners: int, restless: float = 0.35) -> np.ndarray:
    """The level of something heavy that rolls: every turn has the same bumps, and the ground adds its own."""
    phase = ticks(seconds) * turns
    ring = np.random.default_rng(int(rng.integers(1 << 30))).uniform(0.2, 1, corners)
    at = (phase % 1) * corners
    own = ring[at.astype(int) % corners] * np.sin(np.pi * (at % 1)) ** 2
    return (1 - restless) * own / ring.max() + restless * np.clip(0.5 + 0.6 * wander(rng, seconds, 9, False), 0, 1)


def rail_joint(rng) -> np.ndarray:
    """A wheel of a railway carriage falls over the gap between two rails: tons of iron, and not one clear tone in it."""
    iron = sum(rng.uniform(0.4, 1) * modal(np.exp(rng.uniform(*np.log((330, 2700)))), ((1, 1, 1),), rng.uniform(0.012, 0.034), 0.2, rng, attack=0.0012) for _ in range(9))
    clack = band(noise(rng, 0.07), 1900, 0.6) * decay(0.07, 0.009, 0.0006)
    return mix((0, boom(120, 56, 0.2, 0.045), 0.75), (0, unit(iron), 0.5), (0, unit(clack), 0.55), (0, unit(low(noise(rng, 0.12, -3), 420) * decay(0.12, 0.028, 0.003)), 0.5))


def church(rng, name: str, seconds: float) -> np.ndarray:
    """A bell in a tower: the clapper is hard, and the high partials make it a bell and not a piano. Its minor third stays in
    the scale when the strike note is A, D or E."""
    partials = ((0.5, 0.3, 3.0), (1.0, 0.3, 1.9), (1.189, 0.26, 1.5), (1.498, 0.4, 1.0), (2.0, 1.0, 1.1), (2.51, 0.12, 0.6), (3.01, 0.95, 0.5), (4.17, 0.75, 0.34), (5.43, 0.62, 0.24), (6.79, 0.34, 0.18), (8.21, 0.2, 0.13))
    ring = modal(note(name), partials, 0.9, seconds, rng, attack=0.002, detune=0.0025)
    clapper = mix((0, unit(modal(974, METAL, 0.02, 0.2, rng)), 1.0), (0, unit(low(noise(rng, 0.09), 3000) * decay(0.09, 0.012)), 0.8), (0, boom(130, 74, 0.2, 0.045), 0.4))
    return unit(mix((0, unit(low(ring, 6500)), 1.0), (0, unit(clapper), 0.34)))


# --- in the forest and in the ravine -----------------------------------------------------------


@post(-18, vary=0.05)
def crate_break(rng):
    """Thin boards give way. There was only straw inside."""
    layers = [(0, snap(rng, 370, 0.026), 1.0), (0.026, snap(rng, 540, 0.017), 0.7), (0.07, snap(rng, 455, 0.02), 0.58), (0.135, snap(rng, 690, 0.012), 0.34), (0, boom(185, 84, 0.22, 0.045), 0.5)]
    layers += [(0.02, crumbs(rng, 42, 0.12, 0.6, WOOD[:4], (700, 2900), (0.004, 0.012)), 0.5), (0.04, leaves(rng, 0.42, 80, (1.1, 2.4), (1500, 5600)), 0.24)]
    layers += [(at, unit(modal(freq, WOOD, 0.022, 0.2, rng, attack=0.0015)), gain) for at, freq, gain in ((0.27, 330, 0.32), (0.36, 410, 0.22), (0.44, 365, 0.13))]
    return fit(reverb(drive(mix(*layers), 0.06), 0.35, 0.1, damping=0.6, seed=281), 0.8)


@post(-20, vary=0.05)
def branch_crack(rng):
    """The branch groans under her, and then it has had enough."""
    groan = unit(low(creak(rng, 0.22, 46, 130, 0.75), 2600))
    layers = [(0, groan, 0.5), (0.19, snap(rng, 285, 0.03), 1.0), (0.225, snap(rng, 420, 0.02), 0.6), (0.29, snap(rng, 610, 0.012), 0.3), (0.19, boom(160, 78, 0.2, 0.045), 0.5), (0.22, leaves(rng, 0.42, 70, (1.2, 2.4)), 0.34)]
    return fit(reverb(drive(mix(*layers), 0.12), 0.4, 0.11, damping=0.6, seed=282), 0.8)


@post(-23)
def chestnut_roll(rng):
    """A chestnut as large as she is rolls by through the leaves."""
    seconds = 1.8
    near = curve(seconds, (0, 0), (0.75, 1), (seconds, 0))
    bumps = lumps(rng, seconds, 1.35, 5)
    body = unit(low(noise(rng, seconds, -4), 190) * bumps) + 0.55 * unit(band(noise(rng, seconds, -2), 380, 1.0) * bumps**1.5)
    knocks, at = [], 0.05
    while at < seconds - 0.2:
        knocks.append((at, unit(modal(rng.uniform(150, 215), WOOD, 0.02, 0.18, rng, attack=0.003)), 0.34 * near[count(at)] * rng.uniform(0.5, 1)))
        at += rng.uniform(0.1, 0.19)
    crunch = unit(leaves(rng, seconds, 260, (1.5, 1.6), (900, 4200)))
    return fit(reverb(mix((0, body * near, 0.6), (0, crunch, 0.42), *knocks), 0.3, 0.08, damping=0.7, seed=283), 1.95)


@post(-19)
def chestnut_drop(rng):
    """Tick, it lets go; it falls for 0.7 seconds (that is what the engine needs for 11 units); bump."""
    fall = whoosh(rng, 0.74, 0.69, (330, 1250, 900), q=0.9, attack_shape=1.7, release_shape=0.6)
    husk = gravel(rng, [(rng.exponential(0.03), rng.uniform(0.2, 1)) for _ in range(34)], (1300, 4600), (0.0008, 0.003), 1.4)
    layers = [(0, tick(rng, 0.005, 2600), 0.3), (0, unit(modal(620, WOOD[:4], 0.008, 0.08, rng)), 0.3), (0.01, leaves(rng, 0.3, 40, (1.1, 2.2)), 0.26), (0.0, fall, 0.3)]
    for at, gain in ((0.707, 1.0), (1.0, 0.3), (1.16, 0.12)):
        layers += [(at, boom(150, 60, 0.3, 0.06, 0.03), gain), (at, unit(modal(192, WOOD, 0.022, 0.2, rng, attack=0.002)), 0.5 * gain), (at, husk, 0.36 * gain), (at, leaves(rng, 0.18, 34, (1.1, 2.6)), 0.34 * gain)]
    return fit(reverb(mix(*layers), 0.3, 0.09, damping=0.65, seed=284), 1.4)


@post(-20, vary=0.04)
def shutter(rng):
    """The wind throws both wings of a shutter against the wall. It bounces twice."""
    slam = mix((0, unit(modal(172, WOOD, 0.03, 0.3, rng, attack=0.0018)), 0.8), (0, unit(modal(415, WOOD, 0.014, 0.16, rng)), 0.5), (0, boom(145, 70, 0.25, 0.05), 0.8), (0, unit(low(modal(760, METAL[:6], 0.02, 0.18, rng), 3000)), 0.24))
    layers = [(0, unit(low(creak(rng, 0.09, 90, 170, 1.2), 3600)), 0.3), (0, whoosh(rng, 0.4, 0.06, (500, 1700, 420), q=0.8, attack_shape=0.7), 0.3), (0.055, slam, 1.0), (0.085, slam, 0.4), (0.24, slam, 0.24), (0.34, slam, 0.1)]
    layers.append((0.12, unit(low(creak(rng, 0.34, 120, 50, 1.2), 3200)), 0.16))
    return fit(reverb(mix(*layers), 0.4, 0.12, damping=0.6, seed=285), 0.8)


@post(-21)
def log_roll(rng):
    """A log as long as the way is wide: hollow, slow, and not to be stopped."""
    seconds = 2.1
    near = curve(seconds, (0, 0), (0.85, 1), (seconds, 0))
    bumps = lumps(rng, seconds, 0.95, 4, 0.3)
    rumble = unit(low(noise(rng, seconds, -5), 150) * bumps) + 0.5 * unit(band(noise(rng, seconds, -3), 260, 1.6) * bumps**1.4)
    bark = unit(band(noise(rng, seconds, -1), 1100, 0.7) * torn(rng, seconds, 40, 1.8) * bumps)
    knocks, at = [], 0.08
    while at < seconds - 0.25:
        hollow = modal(rng.choice((98, 112, 131)), ((1, 1, 1), (1.9, 0.6, 0.7), (3.1, 0.35, 0.5), (4.7, 0.2, 0.35)), 0.05, 0.4, rng, attack=0.004)
        knocks.append((at, unit(hollow), 0.55 * near[count(at)] * rng.uniform(0.5, 1)))
        at += rng.uniform(0.17, 0.3)
    return fit(reverb(mix((0, rumble * near, 0.6), (0, bark * near, 0.2), *knocks), 0.5, 0.12, damping=0.7, seed=286), 2.3)


@post(-19)
def waterfall_hit(rng):
    """A whole waterfall on the head; afterwards it drips."""
    pour = band(noise(rng, 0.8, -1.5), curve(0.8, (0, 700), (0.1, 1500), (0.8, 850), shape="exp"), 0.5) * torn(rng, 0.8, 34, 1.0) * curve(0.8, (0, 0), (0.03, 1), (0.36, 0.6), (0.8, 0))
    drops = [(0.7 + 0.13 * k + rng.uniform(0, 0.05), bubble(np.exp(rng.uniform(*np.log((700, 1700)))), rng.uniform(0.008, 0.016), rng.uniform(0.4, 1.0)), rng.uniform(0.12, 0.3)) for k in range(5)]
    x = mix((0, unit(low(water(rng, 0.8, 1.8, 90, 0.35, 0.8), 5200)), 0.8), (0, unit(low(pour, 5200)), 0.7), (0, boom(140, 56, 0.35, 0.08), 0.5), *drops)
    return fit(reverb(x, 0.6, 0.13, damping=0.55, seed=287), 1.5)


@post(-19, vary=0.05)
def hammer_fall(rng):
    """The hammer of an old mill comes down. The brook has lifted it, and nobody has told it to stop."""
    anvil = unit(low(modal(430, METAL, 0.05, 0.5, rng, attack=0.0012, detune=0.002), 3000))
    beam = unit(modal(236, WOOD, 0.028, 0.4, rng, attack=0.002))
    layers = [(0, boom(88, 62, 0.35, 0.06, 0.05), 0.7), (0, beam, 0.6), (0, anvil, 0.42), (0, unit(low(noise(rng, 0.16, -2), 1700) * decay(0.16, 0.03, 0.001)), 0.9), (0.13, beam, 0.16), (0.2, unit(low(creak(rng, 0.5, 45, 90, 0.7), 2200)), 0.2)]
    layers += [(0.12 + rng.exponential(0.14), bubble(np.exp(rng.uniform(*np.log((600, 1900)))), rng.uniform(0.006, 0.014), rng.uniform(0.3, 1)), rng.uniform(0.05, 0.16)) for _ in range(9)]
    return fit(reverb(drive(mix(*layers), 0.12), 0.6, 0.13, damping=0.6, seed=316), 0.95)


# --- in the town -------------------------------------------------------------------------------


@post(-20, vary=0.03)
def cymbals(rng):
    """Tschin! He has waited for this moment since the morning."""
    plates = mix((0, cymbal(1.1, rng, 0.3, 3200), 1.0), (0.012, cymbal(1.1, rng, 0.24, 2500), 0.8), (0, unit(modal(410, METAL, 0.05, 0.5, rng, attack=0.002, detune=0.003)), 0.3), (0, boom(230, 130, 0.12, 0.03), 0.4))
    return fit(reverb(low(plates, 6200), 0.6, 0.12, damping=0.5, seed=317), 1.2)


@post(-19, vary=0.03)
def awning(rng):
    """The canvas over a market stall is as good as a trampoline."""
    slap = unit(band(noise(rng, 0.12, -1), 620, 0.6) * decay(0.12, 0.018, 0.002))
    seconds = 0.42
    flutter = band(noise(rng, seconds, -1), 1050, 0.7) * (0.5 + 0.5 * np.sin(TAU * np.cumsum(curve(seconds, (0, 32), (seconds, 17))) / SR)) * curve(seconds, (0, 0), (0.05, 1), (seconds, 0))
    layers = [(0, boing(0.6, (note("A3"), note("E4")), 0.14, (7.5, 6), 2.6), 0.75), (0, boom(150, 80, 0.2, 0.045, 0.02), 0.8), (0, slap, 0.6), (0.02, unit(flutter), 0.34), (0.03, rope(rng, 0.2, 40, 90), 0.14), (0.08, whoosh(rng, 0.3, 0.08, (500, 1900, 1100), q=0.8), 0.18)]
    return fit(reverb(mix(*layers), 0.3, 0.1, damping=0.6, seed=288), 0.72)


@post(-19)
def cheese_roll(rng):
    """A cheese as large as a mill wheel rumbles over the cobbles. It is soft, and it squeaks a little."""
    seconds = 2.3
    near = curve(seconds, (0, 0), (0.95, 1), (seconds, 0))
    bumps = lumps(rng, seconds, 1.6, 4, 0.25)
    rumble = unit(low(noise(rng, seconds, -5), 170) * bumps) + 0.45 * unit(band(noise(rng, seconds, -3), 310, 1.2) * bumps**1.3)
    layers = [(0, rumble * near, 0.75)]
    at = 0.06
    while at < seconds - 0.2:
        level = near[count(at)] * rng.uniform(0.5, 1)
        layers += [(at, boom(150, 78, 0.18, 0.04, 0.02), 0.5 * level), (at, unit(modal(rng.uniform(380, 640), STONE[:4], 0.009, 0.08, rng, attack=0.002)), 0.36 * level)]
        if rng.random() < 0.4:
            f = curve(0.1, (0, 330), (0.1, 330 * rng.uniform(1.2, 1.5)), shape="exp")
            layers.append((at + 0.03, sine(f, 0.1) * np.sin(np.pi * ticks(0.1) / 0.1), 0.12 * level))
        at += rng.uniform(0.12, 0.18)
    return fit(reverb(mix(*layers), 0.5, 0.11, damping=0.7, seed=289), 2.5)


@post(-23)
def weathercock(rng):
    """A rusty cock turns in the wind and squeaks as if he wanted to crow: ki-ki-ri-kiii."""
    layers = []
    for at, seconds, a, b, c in ((0, 0.13, 1180, 1390, 1300), (0.17, 0.12, 1260, 1460, 1370), (0.32, 0.11, 1340, 1540, 1450), (0.46, 0.55, 1420, 1850, 1240)):
        layers.append((at, squeak(rng, seconds, (0, a), (0.4 * seconds, b), (seconds, c)), 0.75))
    clack = mix((0, unit(low(modal(560, METAL[:6], 0.05, 0.3, rng, detune=0.002), 3000)), 0.8), (0, boom(200, 110, 0.12, 0.03), 0.5))
    return fit(reverb(mix(*layers, (1.08, clack, 0.5), (0.2, whoosh(rng, 0.9, 0.4, (320, 900, 420), q=0.9), 0.24)), 0.5, 0.14, damping=0.6, seed=290), 1.45)


@post(-22)
def washing_line(rng):
    """The line hums under her paws, the pegs rattle, and a wet shirt says flap, flap."""
    twang = harp(note("A2"), 0.9, rng, 0.6, 0.45) + 0.5 * harp(note("A2") * 2.01, 0.9, rng, 0.4, 0.5)
    layers = [(0, unit(twang), 0.6), (0, spring(98, 0.5, 0.14, 8, 0.12), 0.2), (0, paw(rng), 0.6)]
    layers += [(rng.uniform(0.01, 0.3), hazelnut(rng, rng.uniform(900, 1500)), rng.uniform(0.1, 0.26)) for _ in range(6)]
    for at, weight, gain in ((0.13, 2.2, 0.75), (0.36, 1.8, 0.55), (0.56, 1.5, 0.3)):
        sail = band(noise(rng, 0.17, -2), curve(0.17, (0, 380), (0.09, 900), (0.17, 420), shape="exp"), 0.8) * np.sin(np.pi * ticks(0.17) / 0.17) ** 1.3
        layers += [(at - 0.09, unit(sail), 0.5 * gain), (at, flap(rng, weight), gain)]
    return fit(reverb(mix(*layers), 0.35, 0.1, damping=0.6, seed=291), 1.0)


# --- at the station ----------------------------------------------------------------------------


def pipes(rng, seconds: float, names, level: np.ndarray, steam: float) -> np.ndarray:
    """The whistle of a steam engine: a few organ pipes, all of them a little impatient."""
    t = ticks(seconds)
    push = 1 - 0.07 * (1 - np.clip(level, 0, 1)) ** 1.5
    tone = np.zeros(len(t))
    for k, name in enumerate(names):
        f = note(name) * push * (1 + 0.004 * np.sin(TAU * (5.1 + 0.6 * k) * t + k))
        start = rng.random()
        tone += (0.95 - 0.12 * k) * (sine(f, seconds, start) + 0.3 * sine(2 * f, seconds, start) + 0.14 * sine(3 * f, seconds, start) + 0.3 * unit(band(noise(rng, seconds), f, 14)))
    hiss = band(noise(rng, seconds), 3300, 0.6)
    return unit(unit(tone) + steam * unit(hiss)) * level


@post(-18)
def train_horn(rng):
    """Hu-huuuu! The mail train is ready."""
    names = ("C5", "E5", "G5")
    layers = [(0, pipes(rng, 0.24, names, curve(0.24, (0, 0), (0.05, 1), (0.17, 0.9), (0.24, 0)), 0.16), 0.75), (0.32, pipes(rng, 1.05, names, curve(1.05, (0, 0), (0.09, 1), (0.8, 0.92), (1.05, 0)), 0.14), 1.0)]
    puff = band(noise(rng, 0.5, -1), 1500, 0.5) * curve(0.5, (0, 0), (0.05, 1), (0.5, 0))
    return fit(reverb(mix(*layers, (1.3, unit(puff), 0.2)), 1.2, 0.22, damping=0.6, gap=0.02, seed=292), 2.4)


@post(-19)
def train_pass(rng):
    """A train goes by: wheels over the gaps of the rails, ta-dam, ta-dam."""
    seconds = 3.2
    t = ticks(seconds)
    near = np.exp(-(((t - 1.35) / 0.85) ** 2))
    rumble = unit(low(noise(rng, seconds, -4), 300)) + 0.6 * unit(band(noise(rng, seconds, -2), 820, 0.7) * torn(rng, seconds, 38, 1.0))
    layers = [(0, rumble * near, 0.3)]
    for car in range(7):
        for wheel, gain in ((0.0, 0.85), (0.127, 1.0)):
            at = 0.1 + 0.42 * car + wheel
            level = float(np.exp(-(((at - 1.35) / 0.9) ** 2))) * gain
            joint = rail_joint(rng)
            layers.append((at, joint, 0.9 * level))
    return fit(reverb(mix(*layers), 0.6, 0.12, damping=0.65, seed=293), 3.2)


@post(-21, vary=0.05)
def steam_puff(rng):
    """Pffff: a warm white cloud."""
    seconds = 0.75
    source = noise(rng, seconds, -1)
    body = band(source, curve(seconds, (0, 520), (0.06, 900), (seconds, 420), shape="exp"), 0.6)
    hiss = band(noise(rng, seconds), curve(seconds, (0, 3600), (seconds, 2300), shape="exp"), 0.7)
    level = curve(seconds, (0, 0), (0.03, 1), (0.16, 0.6), (seconds, 0)) * (0.8 + 0.2 * torn(rng, seconds, 40, 1.0))
    return fit(reverb(mix((0, unit(body * level), 0.8), (0, unit(hiss * level**1.3), 0.4), (0, boom(130, 70, 0.2, 0.05), 0.4)), 0.4, 0.1, damping=0.6, seed=294), 0.9)


@post(-20)
def signal(rng):
    """A wire is pulled, the arm of the signal drops into its new place, and the bell of the station answers."""
    clunk = mix((0, unit(low(modal(330, METAL, 0.05, 0.35, rng, attack=0.0015, detune=0.002), 3000)), 0.6), (0, boom(170, 80, 0.2, 0.045), 0.8), (0, unit(modal(240, WOOD, 0.02, 0.15, rng)), 0.5), (0, tick(rng, 0.005, 2400), 0.3))
    layers = [(0, unit(low(harp(note("D3"), 0.35, rng, 0.2, 0.7), 3200)), 0.4), (0.02, squeak(rng, 0.15, (0, 1040), (0.15, 1420)), 0.2), (0.18, clunk, 1.0), (0.29, clunk, 0.34), (0.36, clunk, 0.14)]
    layers += [(0.44, doorbell(rng, note("E6"), 0.24), 0.42), (0.62, doorbell(rng, note("E6"), 0.24), 0.36)]
    return fit(reverb(mix(*layers), 0.5, 0.13, damping=0.5, seed=295), 1.3)


@post(-19, vary=0.04)
def stamper(rng):
    """Ka-chunk! A machine that stamps parcels, as large as a door. Pssst, and up it goes again."""
    clack = mix((0, unit(low(modal(520, METAL[:6], 0.02, 0.2, rng, attack=0.0012), 3400)), 0.6), (0, tick(rng, 0.005, 2600), 0.4))
    air_ = unit(band(noise(rng, 0.34), curve(0.34, (0, 3400), (0.34, 1800), shape="exp"), 0.7) * curve(0.34, (0, 0), (0.02, 1), (0.1, 0.5), (0.34, 0)))
    layers = [(0, clack, 0.6), (0.055, drive(thump(rng, 1.4), 0.12), 1.0), (0.055, clack, 0.6), (0.32, air_, 0.24), (0.34, clack, 0.24), (0.4, unit(low(modal(300, METAL[:5], 0.04, 0.25, rng), 2400)), 0.2)]
    return fit(reverb(mix(*layers), 0.5, 0.12, damping=0.6, seed=318), 0.9)


@post(-21, vary=0.04)
def luggage(rng):
    """An old suitcase with two buckles lands on its side."""
    buckles = [(rng.uniform(0.004, 0.09), unit(low(modal(rng.uniform(1100, 1900), METAL[:5], 0.016, 0.12, rng), 4200)), rng.uniform(0.12, 0.26)) for _ in range(5)]
    layers = [(0, carton(rng, 1.45), 1.0), (0, boom(125, 62, 0.25, 0.05), 0.5), (0.012, unit(band(creak(rng, 0.12, 60, 120, 1.0), 700, 1.0)), 0.16), (0.13, carton(rng, 1.25), 0.3), *buckles]
    return fit(reverb(mix(*layers), 0.35, 0.1, damping=0.65, seed=296), 0.6)


@post(-20)
def turntable(rng):
    """A turntable for engines: it starts with a jerk, growls round, and locks with a clunk."""
    seconds = 2.1
    speed = curve(seconds, (0, 0.15), (0.6, 1), (1.6, 0.9), (seconds, 0.2))
    grind = unit(low(noise(rng, seconds, -4), 240) * (0.7 + 0.3 * np.sin(TAU * np.cumsum(9 * speed) / SR)) * speed)
    motor = drone(rng, curve(seconds, (0, 82), (0.6, 146), (1.6, 140), (seconds, 96))) * speed
    layers = [(0, grind, 0.5), (0, unit(motor), 0.26)]
    layers.append((0, ratchet(rng, seconds, (0, 4), (0.6, 24), (1.6, 21), (seconds, 6), size=1.5), 0.5))
    lock = mix((0, unit(low(modal(210, METAL, 0.09, 0.5, rng, attack=0.002, detune=0.002), 2200)), 0.6), (0, boom(120, 54, 0.35, 0.08), 1.0), (0, tick(rng, 0.008, 1900), 0.3))
    layers += [(0, lock, 0.45), (seconds - 0.06, lock, 1.0), (0.62, squeak(rng, 0.12, (0, 1500), (0.12, 1750)), 0.1), (1.0, squeak(rng, 0.14, (0, 1420), (0.14, 1640)), 0.08)]
    return fit(reverb(mix(*layers), 0.7, 0.13, damping=0.65, seed=297), 2.7)


# --- in the mountains --------------------------------------------------------------------------


@post(-20)
def snow_drop(rng):
    """A branch lets go of its snow; after 0.7 seconds (11 units) it lands: whumpf."""
    slip = band(noise(rng, 0.28, -1), curve(0.28, (0, 2600), (0.28, 1200), shape="exp"), 0.7) * curve(0.28, (0, 0), (0.08, 1), (0.28, 0))
    fall = low(whoosh(rng, 0.74, 0.69, (260, 800, 600), q=0.7, attack_shape=1.8, release_shape=0.6), 2600)
    soft = unit(low(noise(rng, 0.45, -3), curve(0.45, (0, 620), (0.45, 180), shape="exp")) * curve(0.45, (0, 0), (0.018, 1), (0.1, 0.5), (0.45, 0)))
    powder = unit(band(noise(rng, 0.6), 3000, 0.6) * torn(rng, 0.6, 50, 1.2) * curve(0.6, (0, 0), (0.05, 1), (0.6, 0)) ** 1.4)
    layers = [(0, unit(slip), 0.3), (0.02, spring(170, 0.5, 0.14, 7, 0.1), 0.08), (0, fall, 0.24), (0.7, soft, 1.0), (0.7, boom(105, 50, 0.35, 0.08, 0.04), 0.75), (0.71, powder, 0.22)]
    layers += [(0.82 + rng.uniform(0, 0.4), paw(rng, 0.9), rng.uniform(0.08, 0.2)) for _ in range(5)]
    return fit(reverb(mix(*layers), 0.3, 0.07, damping=0.8, seed=298), 1.45)


@post(-22, vary=0.06)
def snow_blow(rng):
    """Pfffff: a hole in the drift blows snow into her face."""
    seconds = 1.0
    path = curve(seconds, (0, 700), (0.12, 1900), (seconds, 900), shape="exp")
    source = noise(rng, seconds, -1.5)
    plume = (band(source, path, 0.7) + 0.35 * band(source, 2.3 * path, 0.8)) * (0.6 + 0.4 * torn(rng, seconds, 24, 1.0)) * curve(seconds, (0, 0), (0.05, 1), (0.6, 0.7), (seconds, 0))
    grains = [(rng.uniform(0.1, 0.95), rng.uniform(0.1, 1) ** 2) for _ in range(70)]
    return fit(reverb(mix((0, unit(low(plume, 6500)), 1.0), (0, low(gravel(rng, grains, (1500, 4200), (0.0005, 0.0018), 1.4), 5500), 0.12), (0, unit(low(noise(rng, 0.2, -3), 420) * curve(0.2, (0, 0), (0.02, 1), (0.2, 0))), 0.3)), 0.25, 0.06, damping=0.8, seed=319), 1.05)


@post(-20)
def sledge_start(rng):
    """Two steps in the snow, a push, and the runners begin to sing."""
    crunch = lambda: low(gravel(rng, [(0.1 * k / 40 + rng.uniform(0, 0.003), rng.uniform(0.3, 1)) for k in range(40)], (900, 3600), (0.0008, 0.003), 1.4), 4600)  # noqa: E731
    seconds = 1.0
    hiss = band(noise(rng, seconds, -0.5), curve(seconds, (0, 1400), (0.5, 3000), (seconds, 3300), shape="exp"), 0.7) * curve(seconds, (0, 0), (0.5, 1), (seconds, 0)) * (0.8 + 0.2 * torn(rng, seconds, 30, 1.0))
    wood = [(0.42 + 0.1 * k, unit(modal(rng.uniform(230, 300), WOOD, 0.018, 0.14, rng, attack=0.002)), 0.24) for k in range(5)]
    layers = [(0, crunch(), 0.5), (0, paw(rng, 1.3), 0.5), (0.2, crunch(), 0.6), (0.2, paw(rng, 1.4), 0.6), (0.36, unit(low(creak(rng, 0.2, 60, 120, 0.9), 2600)), 0.24), (0.36, unit(hiss), 0.5), *wood]
    layers += [(at, jingle(rng, 9, 0.05), gain) for at, gain in ((0.38, 0.3), (0.6, 0.2), (0.82, 0.13))]
    return fit(reverb(mix(*layers), 0.35, 0.09, damping=0.55, seed=299), 1.5)


@post(-19, vary=0.04)
def icicle_break(rng):
    """Ice is glass that does not ring: it cracks and clinks, and slides away in pieces."""
    crack = unit(band(noise(rng, 0.06), 2600, 0.6) * decay(0.06, 0.008, 0.0003))
    rods = mix(*[(0.012 * k, unit(modal(f, CRYSTAL[:5], 0.045, 0.4, rng)), 0.6 - 0.06 * k) for k, f in enumerate((980, 1420, 1960, 2540))])
    bits = [(min(rng.exponential(0.16), 0.85), unit(modal(np.exp(rng.uniform(*np.log((1300, 4600)))), CRYSTAL[:4], rng.uniform(0.012, 0.04), 0.25, rng)), rng.uniform(0.06, 0.34)) for _ in range(34)]
    x = mix((0, crack, 0.6), (0, rods, 0.6), (0, boom(250, 120, 0.12, 0.028), 0.45), *bits)
    return fit(reverb(low(x, 8500), 0.5, 0.14, damping=0.35, seed=300), 1.05)


@post(-19, fade=0.9)
def avalanche_far(rng):
    """Whumm. Far above, a whole slope of snow has begun to move."""
    seconds = 3.6
    strokes = [(0.15, 0.5, 0.35), (0.6, 0.8, 0.6), (1.2, 1.0, 0.8), (1.9, 0.8, 0.8), (2.6, 0.45, 0.6)]
    x = mix((0, boom(74, 34, 0.9, 0.24, 0.05), 0.7), (0.1, rolling(rng, seconds, strokes, (300, 170), 0.45, 0.03, 14), 1.0), (0.3, unit(low(noise(rng, 3.0, -2), 900) * curve(3.0, (0, 0), (1.3, 1), (3.0, 0)) * torn(rng, 3.0, 12, 1.0)), 0.2))
    return fit(reverb(x, 2.4, 0.3, damping=0.85, gap=0.03, seed=301), 4.2)


@post(-21)
def cabin_bell(rng):
    """Ding-ding: please hold on, the cabin is leaving."""
    layers = [(at, doorbell(rng, note("A5"), 0.34), gain) for at, gain in ((0, 0.85), (0.24, 1.0))]
    return fit(reverb(mix(*layers, (0, unit(modal(300, WOOD, 0.014, 0.1, rng)), 0.2)), 0.6, 0.15, damping=0.45, seed=302), 1.25)


@post(-22, vary=0.06)
def wind_gust(rng):
    """A gust comes down from the ridge and takes some snow along."""
    seconds = 1.7
    path = curve(seconds, (0, 260), (0.65, 820), (seconds, 300), shape="exp") * (1 + 0.1 * wander(rng, seconds, 5, False))
    source = noise(rng, seconds, -2)
    level = curve(seconds, (0, 0), (0.55, 1), (0.85, 0.7), (seconds, 0))
    howl, rush = band(source, path, 6), band(source, path * 2.0, 0.7)
    grains = band(noise(rng, seconds), 3800, 0.7) * torn(rng, seconds, 34, 1.6)
    return (0.5 * unit(howl) + 0.7 * unit(rush) + 0.12 * unit(grains)) * level


def singing_ice(rng, name: str) -> np.ndarray:
    """Ice sings: high tones run faster through it than low ones, so every note begins with a drop: tiuuu."""
    freq, seconds = note(name), 2.2
    t = ticks(seconds)
    chirp = sine(freq * (1 + 5.5 * np.exp(-t[: count(0.2)] / 0.022)), 0.2) * decay(0.2, 0.045, 0.002)
    tone = np.zeros(len(t))
    for ratio, level, tau in ((1, 1.0, 0.75), (2.0, 0.2, 0.5), (2.76, 0.14, 0.3), (4.07, 0.07, 0.2)):
        for off, share in ((-0.0012, 0.7), (0.0013, 0.3)):
            tone += share * level * sine(freq * ratio * (1 + off), seconds, rng.random()) * np.exp(-t / tau)
    tone *= (0.5 - 0.5 * np.cos(np.pi * np.clip(t / 0.03, 0, 1))) * (1 + 0.12 * np.sin(TAU * 4.3 * t))
    glow = shimmer(rng, 1.4, (2 * freq, 3 * freq), 0.2, 0.4)
    return fit(reverb(mix((0, chirp, 0.3), (0.01, unit(tone), 0.9), (0, glow, 0.1)), 1.8, 0.28, damping=0.3, seed=303), 2.6)


@post(-21)
def ice_note_a(rng):
    return singing_ice(rng, "C5")


@post(-21)
def ice_note_b(rng):
    return singing_ice(rng, "D5")


@post(-21)
def ice_note_c(rng):
    return singing_ice(rng, "E5")


@post(-21)
def ice_note_d(rng):
    return singing_ice(rng, "G5")


@post(-21)
def ice_note_e(rng):
    return singing_ice(rng, "A5")


# --- with the hunters --------------------------------------------------------------------------


@post(-22)
def searchlight(rng):
    """Klack! A big switch, and a lamp that needs a moment to wake up."""
    seconds = 1.1
    switch = mix((0, unit(modal(520, METAL[:6], 0.016, 0.16, rng)), 0.6), (0, unit(modal(260, WOOD, 0.016, 0.14, rng)), 0.7), (0, boom(210, 100, 0.12, 0.028), 0.7), (0, tick(rng, 0.005, 2800), 0.4))
    f = curve(seconds, (0, 38), (0.32, 100), (seconds, 100), shape="exp")
    hum = low(saw(f, seconds) + 0.6 * saw(2 * f, seconds), curve(seconds, (0, 220), (0.35, 900), (seconds, 420), shape="exp")) * curve(seconds, (0, 0), (0.06, 0.5), (0.35, 1), (0.6, 0.55), (seconds, 0))
    return fit(reverb(mix((0, switch, 0.9), (0.045, switch, 0.3), (0.05, unit(hum), 0.4)), 0.4, 0.1, damping=0.6, seed=304), 1.3)


@post(-17)
def goulash_cannon(rng):
    """The field kitchen of the hunters shoots dumplings: foomp, a long moment, splat."""
    blast = unit(low(noise(rng, 0.4, -2), curve(0.4, (0, 900), (0.4, 220), shape="exp")) * decay(0.4, 0.075, 0.004))
    pot = unit(low(modal(236, METAL, 0.16, 0.9, rng, attack=0.003, detune=0.002), 2400))
    whistle = sine(curve(0.4, (0, 900), (0.4, 520), shape="exp"), 0.4) * np.sin(np.pi * ticks(0.4) / 0.4)
    splat = low(water(rng, 0.45, 1.5, 12, 0.12, 0.7), 2400)
    layers = [(0, boom(104, 38, 0.6, 0.13, 0.05), 1.0), (0, blast, 0.7), (0, pop(190, 1.6, 0.12), 0.5), (0.005, pot, 0.3), (0.12, whistle, 0.1), (0.52, unit(splat), 0.62), (0.52, boom(150, 72, 0.2, 0.045), 0.4)]
    layers += [(0.58 + 0.08 * k, bubble(250 * 1.12**k, 0.03, 1.2), 0.26 - 0.05 * k) for k in range(4)] + [(0.3, tin(rng, 300, 0.06), 0.24)]
    return fit(reverb(drive(mix(*layers), 0.08), 0.6, 0.13, damping=0.65, seed=305), 1.35)


@post(-19)
def armour_clank(rng):
    """A knight who has stood still for four hundred years turns his head. There is nobody inside."""
    plates = [(0, 330, 0.06, 0.9), (0.07, 470, 0.045, 0.6), (0.2, 285, 0.09, 1.0), (0.26, 540, 0.04, 0.5), (0.41, 390, 0.055, 0.6), (0.5, 610, 0.035, 0.3), (0.57, 350, 0.05, 0.2)]
    layers = [(at, mix((0, unit(low(modal(f, METAL, tau, 0.6, rng, attack=0.0014, detune=0.0025), 3600)), 0.8), (0, boom(200, 110, 0.12, 0.03), 0.3), (0, tick(rng, 0.004, 2600), 0.16)), gain) for at, f, tau, gain in plates]
    neck = squeak(rng, 0.32, (0, 1020), (0.2, 1380), (0.32, 1250))
    return fit(reverb(mix(*layers, (0.68, neck, 0.16)), 0.7, 0.16, damping=0.5, seed=306), 1.3)


@post(-20, fade=0.9)
def clock_strike(rng):
    """The clock in the hall takes a breath, and strikes once."""
    works = [(0.045 * k, unit(modal(1250 + 90 * (k % 2), METAL[:5], 0.006, 0.06, rng)), 0.1) for k in range(5)]
    rod = modal(note("C4"), ((0.5, 0.42, 1.5), (1, 1, 1), (2.0, 0.34, 0.7), (2.74, 0.4, 0.55), (4.1, 0.16, 0.3), (5.4, 0.12, 0.2)), 0.95, 3.2, rng, attack=0.004, detune=0.0013)
    hammer = unit(low(noise(rng, 0.05), 1400) * decay(0.05, 0.009))
    return fit(reverb(mix(*works, (0.26, unit(rod), 1.0), (0.26, hammer, 0.22)), 1.1, 0.17, damping=0.6, seed=307), 3.4)


@post(-28)
def gramophone_crackle(rng):
    """The needle comes down and looks for the music."""
    seconds = 2.2
    t = ticks(seconds)
    pops = [(rng.uniform(0.1, seconds - 0.1), rng.uniform(0.05, 1) ** 2.5) for _ in range(75)] + [(at, 0.8) for at in np.arange(0.24, seconds - 0.1, 0.77)]
    crackle = low(gravel(rng, pops, (1100, 4600), (0.0005, 0.0018), 1.2), 6000)
    hiss = band(noise(rng, seconds), 1900, 0.5) * (0.8 + 0.2 * np.sin(TAU * 1.3 * t)) * curve(seconds, (0, 0), (0.12, 1), (1.7, 1), (seconds, 0))
    needle = mix((0, boom(160, 85, 0.14, 0.03), 1.0), (0, unit(band(noise(rng, 0.09), 1300, 0.8) * decay(0.09, 0.014)), 0.6))
    return mix((0, needle, 0.7), (0.05, crackle, 0.8), (0.03, unit(hiss), 0.13))


@post(-22)
def lift_motor(rng):
    """The lift for the soup: a jerk, a rope over a wheel, and a jerk again."""
    seconds = 1.7
    speed = curve(seconds, (0, 0.3), (0.35, 1), (1.4, 1), (seconds, 0.35))
    motor = drone(rng, 104 * (0.6 + 0.4 * speed)) * speed
    jerk = mix((0, unit(low(modal(290, METAL[:6], 0.04, 0.3, rng, attack=0.002), 2400)), 0.5), (0, boom(150, 72, 0.2, 0.05), 0.9), (0, unit(modal(210, WOOD, 0.02, 0.16, rng)), 0.4))
    layers = [(0, jerk, 0.8), (0.04, unit(motor), 0.36), (0.1, rope(rng, 1.4, 22, 46), 0.2), (seconds, jerk, 1.0)]
    layers.append((0.04, ratchet(rng, seconds, (0, 6), (0.35, 17), (1.4, 17), (seconds, 7), size=1.3), 0.5))
    return fit(reverb(mix(*layers), 0.5, 0.12, damping=0.65, seed=308), 2.15)


@post(-20)
def camera_click(rng):
    """Pytlík takes his first photograph: klick-klack, and a flash that goes poof."""
    def blade(freq: float, weight: float) -> np.ndarray:
        return mix((0, unit(modal(freq, METAL[:6], 0.007, 0.08, rng)), 0.6), (0, unit(modal(freq * 0.42, WOOD, 0.007, 0.07, rng)), 0.5), (0, tick(rng, 0.0035, 3800), 0.4), (0, boom(300, 160, 0.05, 0.01), weight))

    poof = unit(band(noise(rng, 0.32, -1), curve(0.32, (0, 1700), (0.32, 480), shape="exp"), 0.6) * curve(0.32, (0, 0), (0.012, 1), (0.08, 0.4), (0.32, 0)))
    return fit(reverb(drive(mix((0, blade(1450, 0.4), 0.9), (0.075, blade(1180, 0.5), 1.0), (0.02, poof, 0.5), (0.02, boom(170, 82, 0.18, 0.04), 0.3)), 0.2), 0.3, 0.1, damping=0.5, seed=309), 0.65)


# --- on Christmas Eve --------------------------------------------------------------------------


def jingle(rng, bells: int = 26, spread: float = 0.095) -> np.ndarray:
    """One shake of a leather strap with small round bells."""
    layers = []
    for _ in range(bells):
        f = 3300 * np.exp(rng.uniform(0, 0.26))
        layers.append((rng.uniform(0, spread), unit(modal(f, ((1, 1, 1), (2.46, 0.4, 0.6)), rng.uniform(0.06, 0.2), 0.5, rng, attack=0.0006)), rng.uniform(0.2, 1)))
    leather = unit(band(noise(rng, 0.12), 1020, 0.8) * decay(0.12, 0.02, 0.002))
    return unit(mix((0, unit(low(mix(*layers), 7500)), 1.0), (0, leather, 0.08)))


@post(-24)
def sleigh_bells(rng):
    """Eight shakes, and in front of them a horse with frost in its beard."""
    layers = [(0.19 * k, jingle(rng), (1.0, 0.6, 0.85, 0.55)[k % 4]) for k in range(8)]
    return fit(reverb(mix(*layers), 0.4, 0.1, damping=0.45, seed=310), 1.9)


def firework(rng, rise: tuple[float, float], burst: float, crackle, glitter: int, seed: int) -> np.ndarray:
    """A small rocket goes up, and far above it opens. Nobody has to be afraid of it. `crackle`: (begin, spread, grains)."""
    seconds = 0.54
    f = curve(seconds, (0, rise[0]), (seconds, rise[1]), shape="exp")
    tail = (0.45 * sine(f * (1 + 0.01 * np.sin(TAU * 21 * ticks(seconds))), seconds) + unit(band(noise(rng, seconds), f * 1.3, 0.9))) * curve(seconds, (0, 0), (0.05, 0.8), (0.43, 0.5), (seconds, 0))
    bang = mix((0, boom(112, 43, 0.9, 0.12, 0.04), 0.45), (0, unit(low(noise(rng, 0.9, -2.4), curve(0.9, (0, 1550), (0.9, 600), shape="exp")) * decay(0.9, 0.15, 0.0015)), 1.0), (0, unit(high(noise(rng, 0.1), 1500) * decay(0.1, 0.012, 0.0004)), 0.12))
    layers = [(0, unit(tail), 0.14), (0.56, bang, burst)]
    if crackle:
        begin, spread, grains = crackle
        times = [(begin + spread * rng.beta(1.3, 2.0), rng.uniform(0.1, 1) ** 2.4) for _ in range(grains)]
        layers.append((0.56, low(gravel(rng, times, (1010, 4100), (0.0008, 0.0019), 1.0), 7000), 0.8))
    if glitter:
        layers.append((0.66, sparkle(rng, 0.9, glitter, 7, 15, 0.9, 0.12), 0.13))
    return fit(reverb(mix(*layers), 1.8, 0.17, damping=0.65, gap=0.03, seed=seed), 2.6)


@post(-18)
def firework_a(rng):
    """One round golden flower."""
    return firework(rng, (1240, 1570), 1.0, (0.28, 1.4, 200), 0, 311)


@post(-18)
def firework_b(rng):
    """Two small ones, one after the other."""
    return mix((0, firework(rng, (1100, 2200), 0.75, None, 26, 312), 0.8), (0.3, firework(rng, (1100, 1500), 0.8, (0.2, 1.0, 110), 0, 313), 0.8))


@post(-18)
def firework_c(rng):
    """A willow that crackles all the way down."""
    return firework(rng, (1000, 1400), 0.85, (0.25, 1.6, 300), 18, 314)


@post(-18, fade=1.6)
def church_bells(rng):
    """Three bells in the tower, each with a swing of its own."""
    layers = []
    for name, first, gap, times, gain in (("A3", 0.0, 1.5, 4, 1.0), ("D4", 0.45, 1.25, 4, 0.8), ("E4", 0.85, 1.1, 4, 0.7)):
        layers += [(first + gap * k, church(rng, name, 3.4), gain * (1.0 if k % 2 == 0 else 0.86)) for k in range(times)]
    return fit(reverb(mix(*layers), 1.8, 0.32, damping=0.5, gap=0.02, seed=315), 6.4)

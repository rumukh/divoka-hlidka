"""Effects of World 2: single great moments, which the scenes of the rounds (src/view/round/scenes) call by name. A dam that
breaks, a cheese that runs away, ice that wakes up.
"""

from __future__ import annotations

import numpy as np

from parts import creak, pop, rolling, shimmer, sparkle
from parts import splash as water
from sfx_air import crumbs, torn
from sfx_air import moo as cow
from sfx_library import flap
from sfx_post import boing, carton, doorbell, eek, leaves, paw, post, post_call, posthorn, ratchet, rope, tin
from sfx_post_folk import feathers, tweet
from sfx_post_places import church, singing_ice, snap
from synth import (
    CRYSTAL, METAL, STONE, TAU, WOOD, band, boom, bubble, celesta, choir, count, curve, decay, drive, echoes, fit, high, low, mix,
    modal, noise, note, pulse, reverb, rng_for, sine, spring, tick, ticks, timpani, unit, whoosh,
)

# --- ice and snow ------------------------------------------------------------------------------


@post(-20)
def ice_note(rng):
    """The note of the crystals on the way: G. The scene plays its tune with the rate (G, E, G, A ...)."""
    return singing_ice(rng, "G5")


def whumpf(rng, size: float, seconds: float) -> np.ndarray:
    """Snow falls on snow: soft, wide, and it takes every other sound along."""
    body = unit(low(noise(rng, seconds, -3), curve(seconds, (0, 680 / size), (seconds, 170 / size), shape="exp")) * curve(seconds, (0, 0), (0.034 * size**0.5, 1), (0.25 * seconds, 0.5), (seconds, 0)))
    powder = unit(band(noise(rng, seconds), 2900, 0.6) * torn(rng, seconds, 50, 1.2) * curve(seconds, (0, 0), (0.05 * size, 1), (seconds, 0)) ** 1.4)
    return mix((0, body, 1.0), (0.008, boom(105 / size**0.6, 66 / size**0.6, 0.35 * size, 0.06 * size, 0.05), 0.4), (0.01, powder, 0.3))


@post(-20, vary=0.05)
def snow_thud(rng):
    layers = [(0, whumpf(rng, 1.0, 0.5), 1.0)] + [(0.14 + rng.uniform(0, 0.35), paw(rng, 0.9), rng.uniform(0.08, 0.2)) for _ in range(4)]
    return fit(reverb(mix(*layers), 0.3, 0.07, damping=0.8, seed=321), 0.7)


@post(-17)
def snowball_crash(rng):
    """A snowball as large as a house runs into the slope, and is a cloud."""
    layers = [(0, whumpf(rng, 2.4, 1.6), 1.0), (0.05, whumpf(rng, 1.5, 0.9), 0.5), (0.02, unit(modal(150, WOOD, 0.03, 0.3, rng, attack=0.004)), 0.16)]
    fall = band(noise(rng, 1.9, -1), 1500, 0.6) * torn(rng, 1.9, 24, 1.3) * curve(1.9, (0, 0), (0.5, 1), (1.9, 0))
    layers += [(0.2, unit(fall), 0.2)] + [(0.45 + 1.3 * rng.beta(1.2, 2.0), whumpf(rng, rng.uniform(0.5, 0.9), 0.3), rng.uniform(0.1, 0.34)) for _ in range(9)]
    return fit(reverb(drive(mix(*layers), 0.08), 0.9, 0.12, damping=0.85, seed=322), 2.6)


def shards(rng, bits: int, spread: float) -> list:
    return [(min(rng.exponential(spread), 0.8), unit(modal(np.exp(rng.uniform(*np.log((1300, 4400)))), CRYSTAL[:4], rng.uniform(0.01, 0.034), 0.2, rng)), rng.uniform(0.06, 0.32)) for _ in range(bits)]


@post(-20, vary=0.05)
def ice_break(rng):
    """An icicle lands on its nose."""
    crack = unit(band(noise(rng, 0.05), 2300, 0.6) * decay(0.05, 0.007, 0.0003))
    rods = [(0.01 * k, unit(modal(f, CRYSTAL[:5], 0.035, 0.3, rng)), 0.55 - 0.08 * k) for k, f in enumerate((1120, 1610, 2240))]
    return fit(reverb(low(mix((0, crack, 0.6), (0, boom(230, 120, 0.1, 0.024), 0.4), *rods, *shards(rng, 20, 0.1)), 8000), 0.4, 0.12, damping=0.4, seed=323), 0.75)


@post(-19)
def ice_crack(rng):
    """The ice under her has had enough of it. High tones run faster through it than low ones: k-tiuu!"""
    seconds = 0.5
    t = ticks(seconds)
    run = sine(430 * (1 + 7.5 * np.exp(-t / 0.024)), seconds) * decay(seconds, 0.09, 0.001)
    split = unit(modal(760, STONE, 0.012, 0.12, rng)) + 0.7 * unit(band(noise(rng, 0.12), 2400, 0.6) * decay(0.12, 0.01, 0.0003))
    layers = [(0, unit(split), 0.9), (0.006, unit(run), 0.5), (0, boom(150, 74, 0.25, 0.05), 0.5), (0.09, unit(split), 0.3), (0.1, unit(run), 0.18), *[(0.05 + at, x, 0.4 * gain) for at, x, gain in shards(rng, 12, 0.14)]]
    return fit(reverb(echoes(mix(*layers), 0.34, 0.2, 2, 1600, 0.6), 1.4, 0.2, damping=0.5, seed=324), 1.5)


@post(-18)
def ice_wake(rng):
    """Light runs through the ice, and it answers with everything that it has."""
    layers = [(0.1 * k, singing_ice(rng, name), 0.42 + 0.05 * k) for k, name in enumerate(("C4", "G4", "C5", "E5", "G5", "C6"))]
    layers += [(0, choir([note(n) for n in ("C4", "G4", "D5")], 2.4, rng, "u", 0.9, 1.0), 0.3), (0.3, shimmer(rng, 2.2, (note("G6"), note("C7"), note("E7")), 0.6, 0.4), 0.16), (0.35, sparkle(rng, 1.2, 40, 7, 17, 0.8, 0.12), 0.24), (0, whoosh(rng, 1.4, 0.7, (300, 1500, 900), q=0.7), 0.16)]
    return fit(reverb(mix(*layers), 1.8, 0.24, damping=0.35, seed=325), 3.2)


@post(-17, fade=0.8)
def home_letter(rng):
    """A letter from home. Very far away, somebody plays the horn of the post."""
    call = low(post_call(rng, 0.19, 1.4, 0.45), 2200)
    layers = [(0, flap(rng, 0.9), 0.3), (0.06, flap(rng, 0.8), 0.2), (0.12, reverb(call, 1.6, 0.4, damping=0.6, seed=326), 0.5)]
    layers += [(0.12 + 0.19 * k, celesta(note(name), 1.6, rng, 0.6), 0.36) for k, name in ((0, "C5"), (1, "G5"), (2, "C6"), (3, "E6"), (5, "G5"), (6, "C6"), (7, "E6"), (8, "G6"))]
    layers += [(0.5, choir([note(n) for n in ("C4", "G4", "E5")], 2.8, rng, "a", 0.8, 1.2), 0.24), (1.26, posthorn(rng, "E5", 1.3, 0.35, 0.8), 0.14), (1.2, sparkle(rng, 1.1, 30, 8, 17, 1.0, 0.1), 0.2)]
    return fit(reverb(mix(*layers), 1.5, 0.22, damping=0.4, seed=327), 3.8)


@post(-21, fade=0.9)
def moon_out(rng):
    """The clouds let go of the moon, and everything turns to silver."""
    seconds = 2.6
    swell = curve(seconds, (0, 0), (1.15, 1), (seconds, 0)) ** 1.5
    silver = shimmer(rng, seconds, [note(n) for n in ("C6", "E6", "G6", "D7")], 1.2, 0.6)
    voices = choir([note(n) for n in ("C5", "G5", "E5")], seconds, rng, "a", 1.0, 1.0)
    glow = unit(band(noise(rng, seconds), curve(seconds, (0, 2100), (1.2, 5200), (seconds, 3600), shape="exp"), 0.9) * torn(rng, seconds, 9, 0.8) * swell)
    layers = [(0, low(silver, 5600), 0.5), (0, voices * swell, 0.34), (0, glow, 0.12), (0.2, shimmer(rng, 2.2, [note("G7")], 1.1, 0.5), 0.07)]
    layers += [(at, celesta(note(name), 1.7, rng, 0.35), gain) for at, name, gain in ((0.42, "C6", 0.16), (0.68, "G6", 0.21), (0.92, "E6", 0.26), (1.16, "C7", 0.32), (1.5, "G6", 0.16))]
    return fit(reverb(mix(*layers), 1.9, 0.3, damping=0.35, seed=351), 2.9)


# --- the dam -----------------------------------------------------------------------------------


@post(-20)
def dam_creak(rng):
    """Something as large as a barn leans against old logs."""
    seconds = 1.5
    groan = unit(low(creak(rng, seconds, 40, 66, 0.46), 1700))
    second = unit(low(creak(rng, 0.8, 70, 48, 0.66), 2100))
    weight = unit(low(noise(rng, seconds, -4), 180) * curve(seconds, (0, 0), (0.6, 1), (seconds, 0)))
    layers = [(0, groan, 0.8), (0.42, second, 0.5), (0, weight, 0.4), (0.25, rope(rng, 0.8, 26, 52), 0.16), (0.9, unit(modal(182, WOOD, 0.03, 0.3, rng, attack=0.003)), 0.5), (1.06, unit(modal(236, WOOD, 0.02, 0.2, rng, attack=0.002)), 0.26)]
    return fit(reverb(mix(*layers), 0.8, 0.16, damping=0.65, seed=328), 1.8)


@post(-18)
def dam_crack(rng):
    """The first log gives way, and the water finds the hole at once."""
    seconds = 0.9
    jet = band(noise(rng, seconds, -1), curve(seconds, (0, 900), (0.12, 2300), (seconds, 1500), shape="exp"), 0.7) * (0.65 + 0.35 * torn(rng, seconds, 40, 1.0)) * curve(seconds, (0, 0), (0.06, 1), (0.3, 0.6), (seconds, 0))
    layers = [(0, snap(rng, 262, 0.034), 1.0), (0.03, snap(rng, 384, 0.022), 0.6), (0.12, snap(rng, 540, 0.014), 0.34), (0, boom(150, 72, 0.3, 0.06), 0.6), (0.03, crumbs(rng, 34, 0.12, 0.5, WOOD[:4], (600, 2600), (0.004, 0.012)), 0.4), (0.1, unit(jet), 0.42)]
    return fit(reverb(drive(mix(*layers), 0.08), 0.7, 0.14, damping=0.6, seed=329), 1.3)


@post(-16, fade=0.9)
def dam_break(rng):
    """Everything at once: logs that jump like matches, and behind them the whole lake."""
    seconds = 3.6
    roar = np.zeros(count(seconds))
    for freq, share, rate in ((140, 0.9, 5), (380, 1.0, 9), (950, 0.7, 14), (2300, 0.3, 22)):
        roar += share * unit(band(noise(rng, seconds, -2), freq, 0.7) * (0.55 + 0.45 * torn(rng, seconds, rate, 0.8)))
    roar *= curve(seconds, (0, 0), (0.12, 0.35), (0.7, 1), (1.6, 0.8), (seconds, 0))
    layers = [(0, unit(roar), 0.8), (0, boom(118, 46, 0.7, 0.15, 0.04), 0.9), (0, snap(rng, 230, 0.04), 0.8), (0.07, snap(rng, 310, 0.03), 0.6)]
    for _ in range(26):
        at = 0.08 + 2.0 * rng.beta(1.0, 2.2)
        log_ = modal(rng.uniform(120, 330), ((1, 1, 1), (1.9, 0.7, 0.7), (3.1, 0.45, 0.5), (4.7, 0.25, 0.35)), rng.uniform(0.025, 0.055), 0.35, rng, attack=0.002)
        layers.append((at, unit(log_), rng.uniform(0.15, 0.6) * np.exp(-0.4 * at)))
    return fit(reverb(drive(mix(*layers), 0.1), 1.3, 0.15, damping=0.65, seed=330), 4.0)


# --- the cheese --------------------------------------------------------------------------------


@post(-20)
def cheese_rock(rng):
    """It rocks to and fro on its stand, three times a second, and a little more every time (it falls after 0.95 s)."""
    layers = []
    for k in range(6):
        layers += [(0.166 * k, unit(modal(262 if k % 2 else 214, WOOD, 0.024, 0.2, rng, attack=0.003)), 0.3 + 0.12 * k), (0.166 * k + 0.02, unit(low(creak(rng, 0.13, 80, 130, 0.9), 2600)), 0.12 + 0.05 * k)]
    return fit(reverb(mix(*layers), 0.4, 0.11, damping=0.6, seed=331), 1.15)


@post(-19, vary=0.05)
def cheese_thump(rng):
    """Two hundredweight of cheese on cobbles: heavy, and soft at the same time."""
    layers = [(0, boom(132, 66, 0.35, 0.065, 0.03), 1.0), (0, unit(low(noise(rng, 0.16, -2), 900) * decay(0.16, 0.026, 0.003)), 0.7), (0.004, unit(modal(395, STONE[:4], 0.012, 0.1, rng, attack=0.002)), 0.6), (0.03, unit(modal(520, STONE[:4], 0.009, 0.08, rng, attack=0.002)), 0.36)]
    return fit(reverb(drive(mix(*layers), 0.1), 0.45, 0.12, damping=0.65, seed=332), 0.55)


@post(-18)
def cheese_crash(rng):
    """Straight through a stall: boards, baskets, and a pot that goes on turning for a while."""
    layers = [(0, snap(rng, 330, 0.03), 1.0), (0.03, snap(rng, 480, 0.02), 0.7), (0.09, snap(rng, 610, 0.014), 0.5), (0, boom(150, 72, 0.3, 0.06), 0.7), (0.02, crumbs(rng, 60, 0.18, 0.7, WOOD[:4], (600, 2700), (0.004, 0.013)), 0.5), (0.05, carton(rng, 1.3), 0.5), (0.03, leaves(rng, 0.4, 50, (1.2, 2.4)), 0.3)]
    pot = [(0.3 + 0.115 * k - 0.0055 * k * k, unit(low(modal(640 + 26 * (k % 2), METAL[:6], 0.03, 0.2, rng, attack=0.001), 3800)), 0.24 * 0.86**k) for k in range(8)]
    return fit(reverb(drive(mix(*layers, *pot), 0.08), 0.5, 0.12, damping=0.55, seed=333), 1.35)


@post(-20)
def cheese_feathers(rng):
    """Straight through the feather beds."""
    seconds = 1.0
    down = band(noise(rng, seconds, -1), curve(seconds, (0, 1300), (seconds, 2600), shape="exp"), 0.6) * torn(rng, seconds, 26, 1.0) * curve(seconds, (0, 0), (0.08, 1), (0.4, 0.45), (seconds, 0))
    layers = [(0, unit(low(noise(rng, 0.4, -3), 620) * curve(0.4, (0, 0), (0.045, 1), (0.4, 0))), 0.9), (0.01, boom(120, 80, 0.3, 0.05, 0.05), 0.35), (0.02, flap(rng, 2.4), 0.3), (0.08, flap(rng, 1.8), 0.26), (0.0, unit(down), 0.6)]
    layers += [(0.12 + 0.07 * k, feathers(rng, 0.12, (330, 1000), 0.04), 0.24 * 0.86**k) for k in range(7)]
    return fit(reverb(mix(*layers), 0.35, 0.09, damping=0.7, seed=334), 1.15)


@post(-18)
def cheese_home(rng):
    """It fits exactly into the door of the dairy: whump, a cloud of flour, and the bell says thank you."""
    frame = mix((0, boom(140, 62, 0.4, 0.08, 0.03), 1.0), (0, unit(modal(208, WOOD, 0.035, 0.3, rng, attack=0.002)), 0.8), (0, unit(modal(340, WOOD, 0.02, 0.2, rng)), 0.5))
    seconds = 0.7
    flour = unit(band(noise(rng, seconds, -1), curve(seconds, (0, 2400), (seconds, 900), shape="exp"), 0.6) * curve(seconds, (0, 0), (0.03, 1), (0.2, 0.4), (seconds, 0)))
    layers = [(0, frame, 1.0), (0.02, flour, 0.4), (0.1, pop(230, 1.7, 0.12), 0.5), (0.13, frame, 0.2)]
    layers += [(0.36 + 0.17 * k, doorbell(rng, note("E6") * (1.0 if k % 2 else 0.984), 0.2), 0.3 * 0.8**k) for k in range(5)]
    layers += [(0.42, posthorn(rng, "G4", 0.11, 0.8, 0.035), 0.4), (0.57, posthorn(rng, "C5", 0.7, 0.85, 0.42), 0.5), (0.57, posthorn(rng, "E5", 0.68, 0.6, 0.42), 0.28), (0.57, timpani(note("C3"), 0.6, rng, 0.2), 0.36), (0.62, sparkle(rng, 0.6, 18, 7, 15, 1.2), 0.18)]
    return fit(reverb(mix(*layers), 0.7, 0.15, damping=0.45, seed=335), 1.9)


# --- the camp of the hunters, and their lodge --------------------------------------------------


@post(-21)
def siren(rng):
    """A siren with a crank. Pytlík turns it as fast as he can, and then somebody calls him to dinner."""
    seconds = 2.6
    t = ticks(seconds)
    arm = 1 + 0.014 * np.sin(TAU * 2.6 * t) * np.clip((t - 0.4) / 0.4, 0, 1)
    f = curve(seconds, (0, 150), (0.9, 318), (1.5, 326), (seconds, 165), shape="exp") * arm
    # Two rows of holes in the drum let the air through, and the horn in front of it has a voice of its own.
    drum = pulse(f, seconds, 0.35) + 0.76 * pulse(1.466 * f, seconds, 0.35)
    puffs = band(noise(rng, seconds), 4 * f, 1.5) * (0.5 + 0.5 * sine(f, seconds)) ** 1.5
    howl = low(unit(drum) + 0.77 * unit(puffs), curve(seconds, (0, 500), (0.9, 2600), (1.5, 2600), (seconds, 500), shape="exp"), 0.8)
    howl = (howl + 1.2 * band(howl, 860, 2.0)) * curve(seconds, (0, 0), (0.4, 0.55), (0.95, 1), (1.6, 0.9), (seconds, 0))
    crank = ratchet(rng, 1.5, (0, 4), (0.7, 13), (1.5, 11), size=1.3)
    return fit(reverb(mix((0, unit(howl), 1.0), (0, crank, 0.13), (0, unit(modal(420, METAL[:5], 0.02, 0.2, rng, attack=0.002)), 0.12)), 0.9, 0.11, damping=0.65, seed=340), 2.9)


@post(-19, vary=0.05)
def splat(rng):
    """A dumpling has arrived."""
    wet = low(water(rng, 0.4, 1.6, 10, 0.1, 0.7), 2300)
    slap = unit(low(noise(rng, 0.12, -2), 1000) * decay(0.12, 0.02, 0.0025))
    layers = [(0, boom(185, 76, 0.22, 0.045, 0.02), 0.8), (0, slap, 0.75), (0.004, pop(205, 1.5, 0.1), 0.5), (0.012, unit(wet), 0.55)]
    layers += [(0.1 + 0.075 * k, bubble(270 * 1.14**k, 0.026, 1.2), 0.24 - 0.05 * k) for k in range(4)]
    return fit(reverb(mix(*layers), 0.25, 0.08, damping=0.7, seed=341), 0.6)


@post(-16)
def cannon(rng):
    """Bumm! This time it is no dumpling that flies out of it, and she whistles on her way up."""
    blast = unit(low(noise(rng, 0.7, -2), curve(0.7, (0, 1700), (0.12, 640), (0.7, 170), shape="exp")) * decay(0.7, 0.11, 0.004))
    pot = unit(low(modal(196, METAL, 0.2, 1.1, rng, attack=0.003, detune=0.002), 2200))
    seconds = 0.95
    t = ticks(seconds)
    f = curve(seconds, (0, 430), (0.7, 1450), (seconds, 1570), shape="exp") * (1 + 0.012 * np.sin(TAU * 7 * t) * np.clip((t - 0.45) / 0.3, 0, 1))
    slide = (sine(f, seconds) + 0.12 * sine(2 * f, seconds) + 0.3 * unit(band(noise(rng, seconds), f, 9))) * curve(seconds, (0, 0), (0.1, 1), (0.7, 0.7), (seconds, 0))
    layers = [(0, boom(124, 36, 0.9, 0.19, 0.045), 1.0), (0, blast, 0.75), (0, pop(180, 1.6, 0.12), 0.4), (0.006, pot, 0.32), (0.1, unit(slide), 0.24), (0.06, whoosh(rng, 0.8, 0.2, (420, 1900, 900), q=0.7), 0.26)]
    # What was left in the pot comes down again.
    layers += [(0.6 + rng.uniform(0, 0.7), bubble(rng.uniform(420, 1100), rng.uniform(0.01, 0.022), 1.1), rng.uniform(0.08, 0.2)) for _ in range(9)] + [(1.18, tin(rng, 330, 0.07), 0.3), (1.34, tin(rng, 370, 0.05), 0.16)]
    return fit(reverb(drive(mix(*layers), 0.1), 0.9, 0.15, damping=0.65, seed=342), 2.0)


@post(-19, vary=0.02)
def tent_bounce(rng):
    """The roof of a tent is a slack trampoline. The ropes hum, and somewhere a peg thinks about its future."""
    slap = unit(band(noise(rng, 0.16, -1.5), 480, 0.6) * decay(0.16, 0.026, 0.003))
    layers = [(0, boing(0.72, (note("G3"), note("D4")), 0.17, (7.0, 5.2), 3.0), 0.8), (0, boom(138, 72, 0.3, 0.06, 0.03), 0.8), (0, slap, 0.6), (0.02, flap(rng, 3.0), 0.5), (0.09, flap(rng, 2.2), 0.24)]
    layers += [(0.05, rope(rng, 0.4, 20, 52), 0.16), (0.1, whoosh(rng, 0.36, 0.1, (460, 1800, 1000), q=0.8), 0.2), (0.3, unit(modal(470, WOOD, 0.012, 0.12, rng)), 0.14)]
    return fit(reverb(mix(*layers), 0.3, 0.1, damping=0.65, seed=343), 0.85)


@post(-17)
def stampede(rng):
    """All cages fly open at the same moment: iron doors, forty paws, four hooves, wings, and one very happy cow."""
    doors = [(at, mix((0, unit(low(modal(f, METAL, 0.05, 0.5, rng, attack=0.0014, detune=0.002), 3000)), 0.8), (0, unit(modal(0.8 * f, WOOD, 0.02, 0.2, rng)), 0.5), (0, boom(180, 84, 0.2, 0.04), 0.5)), gain) for at, f, gain in ((0, 410, 0.9), (0.09, 330, 0.7), (0.2, 520, 0.6), (0.33, 370, 0.7), (0.47, 460, 0.4))]
    seconds = 2.7
    run = []
    for start, gap, weight, loud in ((0.35, 0.386, 2.6, 0.8), (0.3, 0.23, 1.1, 0.34), (0.42, 0.27, 1.3, 0.4), (0.38, 0.19, 0.9, 0.3), (0.5, 0.31, 1.5, 0.4)):
        at = start
        while at < seconds:
            swell = np.interp(at, (0.3, 0.9, 1.6, seconds), (0.35, 1, 0.9, 0.12))
            for after in (0, 0.13 * gap, 0.45 * gap, 0.58 * gap):
                run.append((at + after + rng.uniform(-0.008, 0.008), paw(rng, weight), loud * swell * rng.uniform(0.7, 1)))
            run.append((at, leaves(rng, 0.09, 12, (1.3, 2.2), (900, 3000)), 0.36 * loud * swell))
            at += gap * rng.uniform(0.94, 1.06)
    joy = [(at, eek(rng, f, up, long), 0.2) for at, f, up, long in ((0.3, 620, 1050, 0.13), (0.52, 780, 1240, 0.1), (0.66, 700, 1180, 0.12), (1.0, 560, 900, 0.16), (1.24, 820, 1350, 0.1), (1.36, 860, 1400, 0.1))]
    call = unit(cow(rng_for("moo")))[: count(1.6)]
    wings = [(0.4 + 0.085 * k, feathers(rng, 0.14, (330, 1050), 0.045), 0.2 * 0.93**k) for k in range(12)]
    return fit(reverb(mix(*doors, *run, *joy, *wings, (0.24, call, 0.62)), 0.7, 0.14, damping=0.6, seed=344), 3.0)


@post(-16)
def gate_crash(rng):
    """The gate was shut. Boards sail through the air, and the last one takes its time."""
    layers = [(0, boom(128, 44, 0.6, 0.13, 0.035), 1.0), (0, snap(rng, 210, 0.045), 1.0), (0.025, snap(rng, 300, 0.034), 0.8), (0.07, snap(rng, 420, 0.022), 0.6), (0.13, snap(rng, 350, 0.026), 0.5), (0.02, crumbs(rng, 70, 0.22, 0.9, WOOD[:4], (420, 2400), (0.004, 0.014)), 0.45), (0.02, whumpf(rng, 1.3, 0.9), 0.4)]
    for _ in range(15):
        at = 0.16 + 0.95 * rng.beta(1.2, 1.8)
        board = modal(rng.uniform(190, 460), WOOD, rng.uniform(0.018, 0.036), 0.3, rng, attack=0.0016)
        layers += [(at, unit(board), rng.uniform(0.2, 0.6)), (at, paw(rng, 1.4), 0.2)]
    chain = [(0.1 + 0.055 * k, unit(low(modal(rng.uniform(900, 1700), METAL[:5], 0.02, 0.15, rng), 4200)), 0.16 * 0.86**k) for k in range(9)]
    # Klap ... klap, klap-klap-klap.
    last = [(1.42 + at, unit(modal(282 + 9 * k, WOOD, 0.026, 0.25, rng, attack=0.0014)), gain) for k, (at, gain) in enumerate(((0, 0.5), (0.2, 0.34), (0.31, 0.24), (0.375, 0.17), (0.415, 0.12)))]
    return fit(reverb(drive(mix(*layers, *chain, *last), 0.1), 0.8, 0.13, damping=0.65, seed=345), 2.4)


@post(-19)
def piano_key(rng):
    """The old piano of the lodge, for somebody who stands on its keys: felt, a big box, and three strings that do not quite agree. A C4;
    the scene plays the song with the rate (E4 to A4)."""
    seconds, f0 = 1.8, note("C4")
    partials = [(k * np.sqrt((1 + 0.00018 * k * k) / 1.00018), (abs(np.sin(np.pi * k * 0.166)) + 0.05) * k**-1.2 * np.exp(-k / 7), 1 / (1 + 0.35 * (k - 1))) for k in range(1, 20)]
    wires = sum(share * modal(f0 * off, partials, 1.6, seconds, rng, attack=0.0013) for off, share in ((1.0, 1.0), (1.0009, 0.5), (0.9992, 0.4)))
    t = ticks(seconds)
    # It sings loudly at first and softly for long. When she jumps off, the felt comes back.
    wires = unit(wires * (0.55 * np.exp(-t / 0.1) + 0.45)) * np.clip((seconds - t) / 0.8, 0, 1)
    felt = unit(low(noise(rng, 0.08, -1), 2600) * decay(0.08, 0.008, 0.001))
    case = mix((0, boom(180, 139, 0.3, 0.05, 0.02), 0.7), (0, unit(modal(264, WOOD, 0.028, 0.25, rng, attack=0.002)), 0.6))
    return fit(reverb(mix((0, wires, 1.0), (0, case, 0.1), (0, felt, 0.05), (0.012, paw(rng, 1.1), 0.1)), 0.7, 0.18, damping=0.55, seed=346), 2.1)


# --- up in the mountains -----------------------------------------------------------------------


@post(-16, fade=0.9)
def avalanche(rng):
    """The slope lets go right behind her: a crack from one side to the other, and then half a mountain clears its throat."""
    seconds = 3.9
    crack = mix((0, snap(rng, 190, 0.04), 0.9), (0.05, snap(rng, 260, 0.03), 0.6), (0.11, snap(rng, 330, 0.024), 0.45), (0, boom(150, 52, 0.6, 0.12, 0.04), 1.0))
    strokes = [(0.12, 0.5, 0.4), (0.5, 0.9, 0.7), (1.1, 1.0, 0.9), (1.9, 0.75, 0.9), (2.7, 0.4, 0.7)]
    roar = rolling(rng, seconds, strokes, (430, 230), 0.5, 0.05, 16)
    powder = unit(band(noise(rng, 3.4, -1), curve(3.4, (0, 900), (1.2, 2300), (3.4, 1200), shape="exp"), 0.6) * torn(rng, 3.4, 18, 1.1) * curve(3.4, (0, 0), (1.1, 1), (3.4, 0)))
    layers = [(0, crack, 0.9), (0.08, roar, 1.0), (0.1, whumpf(rng, 2.6, 1.6), 0.7), (0.25, powder, 0.24)]
    layers += [(0.3 + 2.2 * rng.beta(1.3, 1.8), whumpf(rng, rng.uniform(0.7, 1.3), 0.4), rng.uniform(0.15, 0.4)) for _ in range(12)]
    return fit(reverb(drive(mix(*layers), 0.1), 1.6, 0.18, damping=0.8, seed=347), 4.6)


@post(-18, fade=1.2)
def bell_big(rng):
    """The three bells of the chapel, which somebody has pulled once: they swing less and less, each at its own pace, as in the picture."""
    layers = []
    for name, swing, gain in (("A3", 4.2, 1.0), ("D4", 4.9, 0.6), ("E4", 5.6, 0.5)):
        for k in range(6):
            at = (k + 0.5) * np.pi / swing
            layers.append((at - 0.27, church(rng, name, 3.0), gain * np.exp(-0.45 * at)))
    return fit(reverb(mix(*layers), 1.6, 0.26, damping=0.5, gap=0.02, seed=348), 6.0)


@post(-21)
def bell_small(rng):
    """She pulls the cord: ding-ding, and the cabin leaves."""
    layers = [(at, doorbell(rng, note("C6"), 0.26), gain) for at, gain in ((0, 0.8), (0.17, 1.0))]
    return fit(reverb(mix(*layers, (0, unit(modal(420, WOOD, 0.01, 0.1, rng)), 0.2)), 0.5, 0.14, damping=0.45, seed=349), 1.0)


@post(-21, vary=0.05)
def board_crack(rng):
    """A board of the old bridge has carried people for ninety years. Today it does not feel like it."""
    groan = unit(low(creak(rng, 0.2, 60, 150, 1.1), 3000))
    layers = [(0, groan, 0.45), (0.15, snap(rng, 430, 0.022), 1.0), (0.18, snap(rng, 610, 0.014), 0.55), (0.15, boom(190, 96, 0.16, 0.035), 0.4), (0.17, crumbs(rng, 24, 0.09, 0.4, WOOD[:4], (800, 3000), (0.003, 0.01)), 0.34)]
    layers += [(0.42, unit(modal(350, WOOD, 0.02, 0.2, rng, attack=0.0016)), 0.2), (0.55, unit(modal(385, WOOD, 0.016, 0.2, rng, attack=0.0016)), 0.1)]
    return fit(reverb(drive(mix(*layers), 0.08), 0.7, 0.14, damping=0.6, seed=350), 0.95)


# --- what throws her up, gives way or comes down, by its look -----------------------------------


@post(-19, vary=0.02)
def bough_boing(rng):
    """A bough has got rid of its load and shoots up: a ruler on the edge of a table, only as thick as an arm."""
    twang = spring(172, 0.5, 0.11, 13, 0.3)
    layers = [(0, boing(0.55, (note("E3"), note("B3")), 0.13, (11.0, 7.5), 2.6), 0.62), (0, unit(low(twang, 2600)), 0.42), (0, boom(150, 84, 0.22, 0.04, 0.02), 0.7), (0, unit(low(creak(rng, 0.16, 70, 160, 0.8), 2400)), 0.34)]
    layers += [(0.0, unit(modal(232, WOOD, 0.024, 0.2, rng, attack=0.002)), 0.4), (0.02, leaves(rng, 0.4, 60, (1.2, 2.2)), 0.3), (0.06, whoosh(rng, 0.3, 0.09, (520, 2000, 1100), q=0.8), 0.2)]
    return fit(reverb(mix(*layers), 0.3, 0.09, damping=0.65, seed=351), 0.75)


@post(-20, vary=0.02)
def bed_boing(rng):
    """Feather beds, pillows, a basket full of laundry: first the feathers, then the springs below them."""
    seconds = 0.4
    down = unit(low(noise(rng, seconds, -3), 760) * curve(seconds, (0, 0), (0.03, 1), (0.16, 0.35), (seconds, 0)))
    coils = mix(*[(0.012 * k, unit(low(spring(f, 0.42, 0.09, 11 + k, 0.24), 3200)), 0.5) for k, f in enumerate((262, 330, 393))])
    layers = [(0, down, 0.9), (0, boom(124, 74, 0.26, 0.05, 0.04), 0.6), (0.03, boing(0.55, (note("F3") * 1.12, note("D4")), 0.13, (8.5, 6.0), 2.8), 0.62), (0.03, unit(coils), 0.2), (0.02, flap(rng, 2.4), 0.36), (0.12, flap(rng, 1.8), 0.16)]
    return fit(reverb(mix(*layers), 0.25, 0.07, damping=0.75, seed=352), 0.7)


@post(-20, vary=0.04)
def peck(rng):
    """The beak of a woodpecker comes out of its hole. Tok-tok-tok, and it is gone again."""
    trunk = rng.uniform(500, 560)
    layers = [(at, mix((0, unit(modal(trunk * bend, WOOD[:4], 0.016, 0.14, rng, attack=0.001)), 1.0), (0, boom(210, 130, 0.09, 0.02), 0.4), (0, tick(rng, 0.003, 2600), 0.2)), gain) for at, bend, gain in ((0, 1.0, 1.0), (0.075, 1.02, 0.85), (0.15, 0.985, 0.7))]
    return fit(reverb(mix(*layers), 0.5, 0.14, damping=0.6, seed=353), 0.5)


@post(-20)
def pot_drop(rng):
    """A flower pot lets go of its window sill, and lands after two thirds of a second. The geranium is all right."""
    seconds = 0.68
    t = ticks(seconds)
    fall = sine(curve(seconds, (0, note("G5")), (seconds, note("G4")), shape="exp") * (1 + 0.006 * np.sin(TAU * 9 * t)), seconds) * curve(seconds, (0, 0), (0.12, 0.6), (0.5, 1), (seconds, 0))
    land = 0.667
    pot = [(land + 0.004 * k, unit(modal(f, STONE, 0.02, 0.2, rng, attack=0.0008)), 0.7 - 0.12 * k) for k, f in enumerate((640, 905, 1270))]
    layers = [(0, unit(modal(520, STONE[:4], 0.012, 0.1, rng)), 0.3), (0.02, unit(fall), 0.2), (land, boom(150, 72, 0.24, 0.05, 0.025), 0.8), *pot, (land, unit(low(noise(rng, 0.16, -2), 1300) * decay(0.16, 0.028, 0.002)), 0.6)]
    layers += [(land + 0.01, crumbs(rng, 34, 0.1, 0.5, STONE[:4], (700, 2600), (0.004, 0.014)), 0.5), (land + 0.03, leaves(rng, 0.25, 30, (1.2, 2.4)), 0.24), (land + 0.33, unit(modal(720, STONE[:4], 0.012, 0.1, rng)), 0.2), (land + 0.45, unit(modal(760, STONE[:4], 0.01, 0.1, rng)), 0.1)]
    return fit(reverb(mix(*layers), 0.5, 0.12, damping=0.6, seed=354), 1.45)


@post(-21, vary=0.04)
def flap_clack(rng):
    """A flap in the floor opens below her: klack, and down it goes."""
    plate = unit(low(modal(330, METAL[:6], 0.035, 0.26, rng, attack=0.0014, detune=0.002), 3000))
    layers = [(0, plate, 0.6), (0, unit(modal(410, WOOD, 0.016, 0.14, rng)), 0.8), (0, boom(190, 92, 0.16, 0.036), 0.6), (0, tick(rng, 0.004, 2600), 0.24), (0.03, unit(low(creak(rng, 0.2, 60, 140, 1.4), 3000)), 0.24), (0.19, unit(modal(300, WOOD, 0.02, 0.16, rng, attack=0.0016)), 0.42), (0.2, plate, 0.2)]
    return fit(reverb(mix(*layers), 0.4, 0.12, damping=0.6, seed=355), 0.55)


@post(-21, vary=0.05)
def tile_crack(rng):
    """A tile of the roof is loose. It slides, knocks at its neighbours, and stays there."""
    seconds = 0.32
    grit = band(noise(rng, seconds, -1), curve(seconds, (0, 1300), (seconds, 2300), shape="exp"), 0.9) * torn(rng, seconds, 60, 1.6) * curve(seconds, (0, 0), (0.05, 1), (seconds, 0.1))
    layers = [(0, unit(modal(870, STONE, 0.012, 0.1, rng, attack=0.001)), 0.8), (0, boom(200, 120, 0.1, 0.022), 0.4), (0.03, unit(grit), 0.4)]
    layers += [(at, unit(modal(f, STONE, 0.011, 0.1, rng, attack=0.001)), gain) for at, f, gain in ((0.14, 960, 0.5), (0.25, 790, 0.6), (0.33, 1040, 0.34), (0.44, 910, 0.18))]
    return fit(reverb(mix(*layers), 0.45, 0.12, damping=0.55, seed=356), 0.75)


# --- on the market -----------------------------------------------------------------------------


@post(-19, vary=0.02)
def awning_boing(rng):
    """Like `awning`, two stalls further on."""
    slap = unit(band(noise(rng, 0.12, -1), 680, 0.6) * decay(0.12, 0.017, 0.002))
    layers = [(0, boing(0.6, (note("C4"), note("G4")), 0.14, (8.5, 6.5), 2.8), 0.78), (0, boom(165, 88, 0.2, 0.042, 0.02), 0.75), (0, slap, 0.6), (0.02, flap(rng, 2.2), 0.4), (0.06, flap(rng, 1.7), 0.2), (0.08, whoosh(rng, 0.3, 0.08, (560, 2100, 1200), q=0.8), 0.2)]
    return fit(reverb(mix(*layers), 0.3, 0.1, damping=0.6, seed=336), 0.72)


@post(-18, vary=0.02)
def drum_boing(rng):
    """The big drum of the band is a trampoline as well. The drummer is not quite sure about it."""
    skin = modal(98, ((1, 1, 1), (1.5, 0.6, 0.7), (1.98, 0.45, 0.6), (2.44, 0.3, 0.45), (3.4, 0.2, 0.3)), 0.16, 0.7, rng, attack=0.002)
    slap = unit(band(noise(rng, 0.1, -1), 900, 0.6) * decay(0.1, 0.012, 0.001))
    layers = [(0, unit(skin), 0.8), (0, boom(150, 78, 0.35, 0.07, 0.03), 0.6), (0, slap, 0.55), (0.01, boing(0.62, (note("C4"), note("C5")), 0.15, (9.5, 7), 3.4), 0.7), (0.36, unit(skin), 0.12), (0.09, whoosh(rng, 0.3, 0.08, (560, 2200, 1200), q=0.8), 0.16)]
    return fit(reverb(drive(mix(*layers), 0.05), 0.45, 0.12, damping=0.6, seed=337), 0.85)


@post(-20)
def pigeons(rng):
    """Thirty pigeons have the same idea at the same moment."""
    seconds, layers = 1.9, []
    t = ticks(seconds)
    for _ in range(12):
        # Each has a beat of its own; the air says so, not the feathers.
        start, rate = rng.exponential(0.09), rng.uniform(8.4, 11.6)
        beat = np.clip(np.sin(TAU * (rate * t * (1 - 0.06 * t) + rng.random())), 0, 1) ** 1.4
        path = rng.uniform(620, 1150) * (1 + 0.5 * t / seconds)
        wings = (band(noise(rng, seconds, -1.5), path, 0.8) + 0.3 * band(noise(rng, seconds), 2.7 * path, 0.7)) * beat
        level = np.clip((t - start) / 0.04, 0, 1) * np.exp(-np.maximum(t - start - 0.2, 0) / rng.uniform(0.35, 0.6)) * np.clip((seconds - t) / 0.2, 0, 1)
        layers.append((0, unit(wings * level), rng.uniform(0.35, 0.8)))
    layers += [(at, tweet(rng, 430, 520, 400, 0.12), 0.12) for at in (0.02, 0.1, 0.27)] + [(0, low(high(noise(rng, 1.4, -2), 300), 1500) * curve(1.4, (0, 0), (0.25, 1), (1.4, 0)), 0.5)]
    return fit(reverb(mix(*layers), 0.7, 0.14, damping=0.6, seed=338), 2.0)


@post(-24, vary=0.04)
def shake_bells(rng):
    """Something that is hung with small tins and bells is touched."""
    layers = [(rng.uniform(0, 0.14), unit(low(modal(rng.uniform(1500, 3000), METAL[:5], 0.05, 0.3, rng), 6000)), rng.uniform(0.2, 0.7)) for _ in range(9)]
    return fit(reverb(mix(*layers, (0, tick(rng, 0.004, 2600), 0.2)), 0.4, 0.12, damping=0.45, seed=339), 0.6)

"""The cast of World 2, Letecká pošta: who lends whom a voice, and what is done to it.

The fields of `CAST_POST` are those of `CAST` in voices.py. `acts`: a voice of the MAI family with acting styles of its own; directions
for its lines have to use these names (happy, excited, determined, embarrassed, softvoice ...). `TIMBRE` says what comes after the
shaping: `cut` = what is deeper is gone (Hz), `tone` = equaliser (Hz, dB, Q), `press` = compressor (dB below the peak, ratio), `gravel` =
depth of the growl, `old` = trembling of an old throat, `breath` = share of whisper, `room` = (seconds, wet, damping). Whoever needs more
than that has a function of his own (`HABITS`).
"""

from __future__ import annotations

import numpy as np

from circle import laugh
from sfx_air import moo as cow
from synth import SR, WOOD, compress, count, follow, mix, modal, high, peak_eq, reverb, rng_for, taper, unit
from voice_tools import breathless, chorus, clatter, cries, far_wall, growl, phrases, purr, stretch, swap_in, tannoy, tremble, whisper

OMNI, OMNI2, MAI = "DragonHDOmniLatestNeural", "DragonHDOmniV2Neural", "MAI-Voice-2.1"


def role(voice: str, styles: str, takes: int, formant: float, pitch: float, lively: float, speed: float, gap: float, rate: int = 0, pull: float = 0.65, drama: float = 1.2) -> dict:
    return {
        "voice": voice, "styles": styles.split() or [""], "takes": takes, "formant": formant, "pitch": pitch, "lively": lively, "speed": speed, "gap": gap,
        "rate": rate, "pull": pull, "drama": drama, "acts": voice.endswith(MAI) and bool(styles),
    }


CAST_POST = {
    # The colleagues of the postwoman.
    "razitko": role("ur-PK-Ghalib:DragonLatestNeural", "", 6, 0.96, 106, 4.0, 1.0, 0.5, drama=0.8),
    "krikla": role(f"en-US-Phoebe:{OMNI}", "excited happy ecstatic", 6, 1.09, 318, 5.2, 1.14, 0.18, 4),
    "vlocka": role(f"ro-RO-Elena:{MAI}", "", 3, 1.15, 326, 4.0, 1.04, 0.36),
    "babicka": role(f"en-US-Iris:{MAI}", "", 5, 1.02, 214, 4.6, 0.98, 0.5, drama=1.0),
    "zrzka": role(f"zh-HK-HiuMaan:{OMNI2}", "joking confident excited", 6, 1.03, 268, 5.2, 1.1, 0.24),
    # The hunters, and somebody who hunts on her own.
    "nimrod": role(f"de-DE-Klaus:{MAI}", "determined excited happy", 6, 0.95, 138, 6.2, 1.0, 0.42, drama=1.6),
    "pytlik": role(f"es-MX-Alejo:{MAI}", "embarrassed hopeful fearful", 6, 1.05, 178, 4.6, 1.04, 0.42),
    "kuna": role(f"en-AU-Cyanspark:{OMNI}", "sarcastic secretive amused", 6, 0.98, 172, 4.4, 0.98, 0.5),
    # In the wood.
    "jezek": role(f"hu-HU-Levente:{MAI}", "", 4, 1.03, 128, 4.4, 0.98, 0.5),
    "snek": role(f"pt-BR-Rafael:{MAI}", "determined happy", 5, 0.95, 100, 4.4, 0.84, 0.75, -17),
    "mysky": role(f"en-US-Jelly:{OMNI}", "laughing excited", 6, 1.06, 420, 5.0, 1.0, 0.24),
    "strakapoud": role(f"zh-CN-Yunqi:{OMNI}", "confident fast serious", 6, 1.02, 154, 4.6, 1.06, 0.18),
    "vyr": role(f"en-GB-Harry:{MAI}", "educational narrator", 4, 0.88, 94, 4.6, 0.93, 0.8),
    "bobr": role("ja-JP-Masaru:DragonHDLatestNeural", "", 4, 0.87, 92, 4.4, 1.0, 0.42),
    "rosnicka": role(f"en-US-Serena:{OMNI2}", "optimistic confident", 6, 1.03, 228, 5.4, 1.08, 0.26),
    "vydra": role(f"es-MX-Valeria:{MAI}", "joyful happy determined", 6, 1.05, 270, 5.6, 1.06, 0.22),
    # In the town and at the station.
    "pekarka": role(f"ru-RU-Masha:{MAI}", "friendlycheerful excited", 6, 0.9, 232, 5.6, 1.0, 0.35),
    "kvetinarka": role(f"en-US-Dana:{OMNI}", "calm sympathetic hopeful", 6, 1.02, 222, 3.8, 0.92, 0.6),
    "kapelnik": role(f"it-IT-Luca:{MAI}", "excited determined happy", 6, 0.95, 156, 6.8, 1.02, 0.34, drama=1.6),
    "cap": role(f"en-US-Sage:{MAI}", "narrator educational", 4, 0.95, 118, 3.0, 1.0, 0.62),
    "kominice": role(f"en-US-Blushzephyr:{OMNI}", "happy joking laughing", 6, 1.05, 230, 5.4, 1.03, 0.3),
    "hvezdar": role(f"en-US-Davis:{OMNI}", "amazed whispering excited", 6, 1.09, 172, 5.8, 1.06, 0.42),
    "vypravci": role("zh-CN-YunxiaoMultilingualNeural", "", 1, 1.0, 132, 3.8, 1.0, 0.4),
    # In the mountains.
    "zajic": role(f"en-US-Andrew:{OMNI}", "panting panicked excited", 6, 1.12, 206, 5.4, 1.1, 0.3),
    "hajny": role(f"en-US-Grant:{MAI}", "", 5, 0.93, 98, 3.4, 0.96, 0.55, drama=0.8),
    "kamzik": role(f"tr-TR-Aydin:{MAI}", "serious encouraging", 4, 0.98, 120, 2.4, 1.0, 0.45),
    "svist": role(f"pt-PT-Rui:{MAI}", "softvoice regretful", 5, 1.06, 134, 3.8, 0.86, 0.8),
    "bernardyn": role("es-MX-JorgeMultilingualNeural", "", 1, 0.78, 72, 3.2, 0.9, 0.6),
    "rys": role(f"fr-FR-Marc:{MAI}", "softvoice", 5, 0.95, 112, 3.6, 0.94, 0.6),
    "stracena": role("es-ES-ArabellaMultilingualNeural", "", 1, 0.86, 158, 5.0, 1.0, 0.45),
}

TIMBRE = {
    # Dry wood, old paper, a cup of tea.
    "razitko": {"cut": 65, "tone": ((180, 2.5, 0.9), (420, -1.0, 1.0), (3300, 1.0, 1.0)), "gravel": 0.1, "old": 0.0008, "press": (-22, 2.0), "room": (0.45, 0.025, 0.6)},
    # A small beak: all brightness, a little nose.
    "krikla": {"cut": 180, "tone": ((430, -2.0, 0.9), (1250, 1.5, 1.4), (3000, 2.0, 1.1)), "press": (-20, 2.4), "room": (0.2, 0.025, 0.35)},
    "vlocka": {"cut": 160, "tone": ((400, -1.0, 0.9), (5200, 1.0, 0.8)), "press": (-20, 2.0), "room": (0.25, 0.028, 0.4)},
    # A letter that is read a long way off, in a room with a stove.
    "babicka": {"cut": 110, "tone": ((240, 2.0, 0.9), (3400, -1.5, 0.9)), "old": 0.0015, "press": (-22, 2.0), "room": (0.9, 0.05, 0.55)},
    "zrzka": {"cut": 150, "tone": ((900, 1.5, 1.0), (2600, 2.0, 1.2)), "gravel": 0.08, "press": (-20, 2.3), "room": (0.22, 0.025, 0.4)},
    # A chest like a wardrobe. He thinks that he is on a stage.
    "nimrod": {"cut": 65, "tone": ((165, 3.0, 0.9), (520, -2.0, 1.1), (2700, 3.0, 1.3)), "press": (-22, 2.4), "room": (0.8, 0.04, 0.5)},
    "pytlik": {"cut": 130, "tone": ((330, -2.0, 0.9), (1900, 1.0, 1.0), (5000, -1.5, 0.8)), "old": 0.0011, "press": (-20, 2.0), "room": (0.22, 0.025, 0.5)},
    # Velvet, very near to the ear.
    "kuna": {"cut": 85, "tone": ((210, 2.0, 0.9), (1200, -1.5, 1.0), (5600, 2.0, 0.8)), "breath": 0.16, "press": (-24, 2.6), "room": (0.25, 0.012, 0.6)},
    "jezek": {"cut": 85, "tone": ((230, 1.5, 0.9), (900, 2.0, 1.1), (4200, -2.0, 0.8)), "gravel": 0.42, "press": (-22, 2.2), "room": (0.3, 0.025, 0.7)},
    "snek": {"cut": 60, "tone": ((160, 2.0, 0.9), (2600, 1.0, 1.0)), "old": 0.0007, "press": (-22, 2.0), "room": (0.6, 0.035, 0.6)},
    "mysky": {"cut": 260, "tone": ((3200, 1.5, 1.0),), "press": (-20, 2.4), "room": (0.4, 0.05, 0.45)},
    "strakapoud": {"cut": 110, "tone": ((520, -2.0, 1.0), (1500, 2.0, 1.3), (3000, 2.0, 1.2)), "press": (-20, 2.6), "room": (0.3, 0.03, 0.5)},
    # He lives in a hollow tree, and he is very old.
    "vyr": {"cut": 55, "tone": ((150, 3.0, 0.9), (480, 1.5, 1.2), (3000, -2.0, 0.9)), "old": 0.0016, "press": (-22, 2.2), "room": (1.1, 0.06, 0.65)},
    "bobr": {"cut": 55, "tone": ((140, 3.0, 0.9), (600, -1.5, 1.0), (2400, 1.5, 1.0)), "gravel": 0.16, "press": (-22, 2.4), "room": (0.5, 0.03, 0.6)},
    # The weather forecast on a small radio.
    "rosnicka": {"cut": 260, "tone": ((520, -2.0, 1.0), (2300, 3.0, 1.0), (7000, -4.0, 0.7)), "press": (-24, 3.4), "room": (0.18, 0.02, 0.5)},
    "vydra": {"cut": 150, "tone": ((450, -1.0, 1.0), (3400, 1.5, 1.0)), "press": (-20, 2.3), "room": (0.35, 0.035, 0.35)},
    # A bakery full of people, and she is louder than all of them.
    "pekarka": {"cut": 95, "tone": ((250, 3.0, 0.9), (1500, 2.0, 1.0)), "press": (-24, 3.2), "room": (0.5, 0.035, 0.55)},
    "kvetinarka": {"cut": 120, "tone": ((300, 1.0, 0.9), (6500, 2.0, 0.7)), "breath": 0.14, "press": (-22, 1.8), "room": (0.7, 0.045, 0.45)},
    "kapelnik": {"cut": 75, "tone": ((190, 2.0, 0.9), (900, 2.0, 1.4), (2900, 3.0, 1.3)), "press": (-22, 2.6), "room": (0.7, 0.045, 0.45)},
    # Bone dry, and everything comes out of a long bill.
    "cap": {"cut": 100, "tone": ((260, -2.0, 1.0), (1050, 4.0, 1.6), (2700, 2.0, 1.3)), "press": (-22, 2.2), "room": (0.3, 0.02, 0.6)},
    # Soot in the throat.
    "kominice": {"cut": 120, "tone": ((950, 1.5, 1.0), (6000, -2.0, 0.8)), "gravel": 0.16, "press": (-20, 2.2), "room": (0.4, 0.035, 0.6)},
    "hvezdar": {"cut": 120, "tone": ((300, -1.0, 0.9), (3000, 1.5, 1.0)), "old": 0.0019, "breath": 0.34, "press": (-24, 2.6), "room": (1.2, 0.05, 0.5)},
    "vypravci": {"cut": 0, "tone": (), "press": (-24, 3.0), "room": (1.3, 0.05, 0.6)},
    "zajic": {"cut": 140, "tone": ((400, -1.0, 1.0), (3000, 1.5, 1.0)), "breath": 0.12, "press": (-20, 2.2), "room": (0.2, 0.02, 0.5)},
    "hajny": {"cut": 50, "tone": ((130, 3.0, 0.9), (2600, 1.0, 1.0)), "press": (-22, 2.0), "room": (0.6, 0.02, 0.75)},
    "kamzik": {"cut": 85, "tone": ((520, -1.5, 1.0), (1700, 2.0, 1.2)), "press": (-22, 2.2), "room": (0.4, 0.02, 0.6)},
    "svist": {"cut": 90, "tone": ((260, 2.0, 0.9), (3200, -2.5, 0.9), (6500, -3.0, 0.7)), "breath": 0.12, "press": (-22, 1.9), "room": (0.35, 0.03, 0.7)},
    # A cave with a fire in it.
    "bernardyn": {"cut": 45, "tone": ((110, 4.0, 0.9), (420, 1.0, 1.0), (4500, -2.0, 0.8)), "press": (-22, 2.0), "room": (0.6, 0.03, 0.75)},
    # So polite that everybody looks for the door.
    "rys": {"cut": 65, "tone": ((170, 2.5, 0.9), (3000, -2.0, 1.0), (6000, 1.5, 0.8)), "breath": 0.2, "press": (-24, 2.6), "room": (0.3, 0.015, 0.7)},
    "stracena": {"cut": 75, "tone": ((290, 3.0, 1.0), (1000, 2.0, 1.4), (4200, -2.0, 0.8)), "press": (-22, 2.4), "room": (0.6, 0.03, 0.65)},
}


# --- habits ------------------------------------------------------------------------------------


def mice(x: np.ndarray, line: dict) -> np.ndarray:
    """A school class of three. One of them always laughs."""
    x = chorus(x, ((1.0, 1.0, 0.0, 1.0), (1.08, 1.12, 0.03, 0.22), (0.94, 0.9, 0.05, 0.24)))
    rng = rng_for(line["id"])
    giggle = high(laugh(rng, 560, 1.7), 500)
    loud = np.sqrt((x**2).mean())
    end = phrases(x)[-1][1] / SR
    return mix((0, x, 1.0), (end - 0.05, unit(giggle), 1.5 * loud), (end + 0.09, unit(high(laugh(rng, 690, 1.9), 600)), 0.9 * loud))


def croak(x: np.ndarray, line: dict) -> np.ndarray:
    """Kvá! She cannot help it, not even on the radio."""
    for start, end in reversed(cries(x, line["cs"], "kv[aá]+k?")):
        piece = stretch(x[start:end], 1.1, 0.72)
        t = np.arange(len(piece)) / SR
        x = swap_in(x, start, end, piece * (1 - 0.86 * (0.5 + 0.5 * np.sin(2 * np.pi * 41 * t)) ** 1.5) * 1.35)
    return x


def knock(x: np.ndarray, line: dict) -> np.ndarray:
    """Ťuk, ťuk: he says it, and his beak does it."""
    rng = rng_for(line["id"])
    loud = np.abs(x).max()
    layers = [(0, x, 1.0)]
    for start, end in cries(x, line["cs"], "(?:ťuk\\W*)+"):
        level = follow(x[start:end], 0.002, 0.03)
        # One beat for every word of the cry.
        rises = np.flatnonzero(np.diff((level > 0.4 * level.max()).astype(int)) == 1)
        for at in [0, *[r for r in rises if r > count(0.09)]][:4]:
            layers.append(((start + at) / SR, unit(modal(640, WOOD, 0.014, 0.12, rng, attack=0.0008)), 0.7 * loud))
    return mix(*layers)


def hoot(x: np.ndarray, line: dict) -> np.ndarray:
    """Húúú. It takes him longer than others."""
    for start, end in reversed(cries(x, line["cs"], "h[uú]+")):
        x = swap_in(x, start, end, stretch(x[start:end], 1.7, 1.12))
    return x


def moo(x: np.ndarray, line: dict) -> np.ndarray:
    """Bú! Nobody says that as well as a cow, so the word makes room for the moo of World 1's storm. She is that cow."""
    call = taper(cow(rng_for("moo"))[: count(1.55)], 0.2)
    call *= 1.5 * np.sqrt((x**2).mean() / (call**2).mean())
    for start, end in reversed(cries(x, line["cs"], "b[uúů]+")):
        x = swap_in(x, start, end, call)
    return x


# Words that a voice reads in its own way, and how they have to be written for it: a cry that it would spell out letter by letter, a name with
# a hard "ni", a word that it "improves" ("alespoň"). Single lines have a `say` in directions.json.
HARD_NIMROD = (r"\bNimrod", "Nymrod")
RESPELL = {
    "krikla": (
        HARD_NIMROD, (r"\b([Oo])cas", r"\1tsas"), (r"\bAspoň", "Ašpoň"), (r"\baspoň", "ašpoň"), (r"\bMaple\b", "Mejpl"),
        # Left alone, it sings this one: "pružijí".
        (r"\b([Pp])ruží jako\b", r"\1ružíjako"), (r"\b([Pp])ruží\b", r"\1ru-ží"),
    ),
    "razitko": (HARD_NIMROD, (r"\bA teď\b", "Ateď"), (r"\bDvě\b", "Dvje"), (r"\bdiriguj", "dyriguj"), (r"\bPlatin", "Platyn")),
    "pekarka": ((r"\baspoň", "ašpoň"),),
    "stracena": ((r"\bB[uúů]+\b", "Mú"), (r"\bStračena\b", "Stratšena")),
}

HABITS = {
    "mysky": mice,
    "rosnicka": croak,
    "strakapoud": knock,
    "vyr": hoot,
    "stracena": moo,
    "cap": lambda x, line: clatter(x, line["id"], 0.32),
    "zajic": lambda x, line: breathless(x, line["id"], 0.5),
    "vypravci": lambda x, line: tannoy(x),
    "kamzik": lambda x, line: far_wall(x, 0.36, 0.14),
    "rys": lambda x, line: purr(x, 0.2),
}


def timbre(x: np.ndarray, line: dict) -> np.ndarray:
    """Everything that happens to a voice of World 2 after its shaping."""
    who = line["who"]
    # Directions can ask for more breath or a smaller room.
    look = TIMBRE[who] | line.get("timbre", {})
    if look["cut"]:
        x = high(x, look["cut"])
    if "breath" in look:
        x = whisper(x, line["id"], look["breath"])
    if "gravel" in look:
        x = growl(x, look["gravel"])
    if "old" in look:
        x = tremble(x, look["old"])
    for freq, gain, q in look["tone"]:
        x = peak_eq(x, freq, gain, q)
    x = compress(x, *look["press"])
    if who in HABITS:
        x = HABITS[who](x, line)
    seconds, wet, damping = look["room"]
    return reverb(x, seconds, wet, damping=damping, gap=0.012, seed=100 + list(TIMBRE).index(who))

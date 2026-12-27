"""Speaks every line of the game: Azure Speech, character shaping, loudness, and a listening check.

    python tools\\audio\\voices.py               all lines that are new or changed, then the manifest
    python tools\\audio\\voices.py --list        only shows what is new or changed
    python tools\\audio\\voices.py l1.start ...  only these lines, or all lines of a character (bodec)
    python tools\\audio\\voices.py --retry       more readings of the lines that nobody understood
    python tools\\audio\\voices.py --force ...   again, with fresh takes; needs lines or a character
    python tools\\audio\\voices.py --shape ...   the best takes, processed again (offline)
    python tools\\audio\\voices.py --check ...   only listens to the finished files again

Reads content/voice-lines.json, the lines of the chapters in content/voice-lines-*.json, and how they
are acted from directions.json. spoken.json remembers which text every file says: finished lines are
left alone, on every machine. Takes, the index and the report live in .captures/audio/voice;
public/audio/voice gets the MP3s.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from pathlib import Path
from xml.sax.saxutils import escape

import numpy as np
import parselmouth
import soundfile as sf
from parselmouth.praat import call
from scipy import signal

from speech_api import Speech, ssml, to_16k, tokens
from synth import (
    SR, TAU, bubble, buzz, compress, count, db, drive, follow, high, integrated, level_to, peak_eq,
    reverb, rng_for, taper, wander,
)

ROOT = Path(__file__).resolve().parents[2]
SOURCES = [ROOT / "content" / "voice-lines.json", *sorted((ROOT / "content").glob("voice-lines-*.json"))]
OUT = ROOT / "public" / "audio" / "voice"
WORK = ROOT / ".captures" / "audio" / "voice"
TAKES = WORK / "takes"
HERE = Path(__file__).resolve().parent
SPOKEN = HERE / "spoken.json"

LOUDNESS, CEILING = -16.0, -1.5
SHAPE_VERSION = 2
QUALITY = "5"  # LAME VBR, about 50 kbit/s for this mono speech

# The cast. `styles` compete for a line together with the number of `takes`, `rate` is the speaking
# rate in percent, `drama` says how much a lively melody counts in that competition, `gap` is the
# longest pause in seconds. The rest is the character shaping: `formant` is the size of the mouth,
# the median of the melody is pulled towards `pitch` (Hz) with the strength `pull`, a flat melody is
# stretched until it moves by `lively` semitones, `speed` is the pace.
OMNI, OMNI2 = "DragonHDOmniLatestNeural", "DragonHDOmniV2Neural"
CAST = {
    "echo": {
        "voice": "cs-CZ-Harper:MAI-Voice-2.1", "styles": ["audiobook"], "rate": -4, "takes": 3,
        "drama": 0.6, "gap": 0.6, "formant": 0.985, "pitch": 158, "pull": 0.6, "lively": 3.4,
        "speed": 0.98,
    },
    "jiskra": {
        "voice": f"en-US-Jelly:{OMNI}", "styles": ["excited", "happy", "ecstatic"], "rate": 0,
        "takes": 6, "drama": 1.0, "gap": 0.32, "formant": 1.07, "pitch": 365, "pull": 0.5,
        "lively": 4.6, "speed": 1.05,
    },
    "komarula": {
        "voice": f"en-US-Ava:{OMNI}", "styles": ["angry", "sarcastic", "shouting"], "rate": 0,
        "takes": 6, "drama": 2.2, "gap": 0.45, "formant": 1.04, "pitch": 250, "pull": 0.4,
        "lively": 5.6, "speed": 1.0,
    },
    "kapitan": {
        "voice": f"en-US-Lewis:{OMNI}", "styles": ["proud", "shouting", "angry"], "rate": 0,
        "takes": 6, "drama": 1.5, "gap": 0.28, "formant": 1.2, "pitch": 250, "pull": 0.72,
        "lively": 5.6, "speed": 1.06,
    },
    # A grumpy old miner: big chest, gravel in the throat.
    "bodec": {
        "voice": "cs-CZ-Grant:MAI-Voice-2.1", "styles": ["audiobook"], "rate": 0,
        "takes": 5, "drama": 1.6, "gap": 0.4, "formant": 0.96, "pitch": 122, "pull": 0.6,
        "lively": 5.6, "speed": 0.98,
    },
    # A round, chatty diver who talks through a brass helmet and cannot stop.
    "splouch": {
        "voice": f"en-US-Brian:{OMNI}", "styles": ["excited", "joking", "happy"], "rate": 0,
        "takes": 6, "drama": 1.6, "gap": 0.25, "formant": 0.97, "pitch": 184, "pull": 0.55,
        "lively": 6.5, "speed": 1.09,
    },
    # A vain knight who declaims through his nose.
    "kudla": {
        "voice": f"en-US-Andrew:{OMNI2}", "styles": ["proud", "defiant", "shouting"], "rate": -3,
        "takes": 6, "drama": 2.0, "gap": 0.5, "formant": 1.05, "pitch": 172, "pull": 0.55,
        "lively": 6.4, "speed": 0.96,
    },
    # A cheeky young bat, half boy, half teenager.
    "rezek": {
        "voice": f"en-US-Goldenspark:{OMNI}", "styles": ["joking", "excited", "confident"], "rate": 0,
        "takes": 6, "drama": 1.6, "gap": 0.26, "formant": 0.94, "pitch": 206, "pull": 0.9,
        "lively": 5.8, "speed": 1.1,
    },
    # A round glutton full of ink: soft, slow and good-natured, his belly wobbles while he talks.
    "kanka": {
        "voice": f"en-US-Adam:{OMNI}", "styles": ["joking", "cheerful", "excited"], "rate": 0,
        "takes": 6, "drama": 1.6, "gap": 0.42, "formant": 0.88, "pitch": 136, "pull": 0.6,
        "lively": 6.2, "speed": 0.98,
    },
}

DIRECTIONS: dict[str, dict] = json.loads((HERE / "directions.json").read_text(encoding="utf-8"))["lines"]

# For lines without directions: words that give away how they are meant. Only for voices that can act.
MOODS = (
    (r"\b(uhni|pozor|rychle|rychleji|honem|padá|leť, leť)\b", ["urgent", "excited", "shouting"]),
    (r"\b(pst|pšt|potichu|tiše)\b", ["secretive", "whispering"]),
    (r"\b(fuj|ble)\b", ["disgusted", "annoyed"]),
    (r"\b(au|jau|moje helma)\b", ["shocked", "upset", "angry"]),
    (r"^uf\b|\buf!", ["relieved", "happy"]),
    (r"^[^!]*\?$", ["curious", "surprised"]),
)


# --- text --------------------------------------------------------------------------------------


def load_lines() -> list[dict]:
    lines = []
    for source in SOURCES:
        if source.exists():
            lines += json.loads(source.read_text(encoding="utf-8-sig"))["lines"]
    ids = [line["id"] for line in lines]
    twice = {name for name in ids if ids.count(name) > 1}
    if twice:
        raise SystemExit(f"Line ids used twice: {', '.join(sorted(twice))}")
    return lines


SIGNS = (
    (r"\s*[·×*]\s*", " krát "), (r"\s*[−–]\s*(?=[\d□?])", " minus "), (r"(?<=\d)\s*-\s*(?=\d)", " minus "),
    (r"\s*\+\s*", " plus "), (r"(?<=[\d□)])\s*:\s*(?=[\d□(])", " děleno "), (r"\s*=\s*", " rovná se "),
    (r"\s*□\s*", " kolik "),
)


def verbal(text: str) -> str:
    """Mathematical signs as words. Times such as 7:30 stay as they are."""
    text = re.sub(r"\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*=)", r"\1§\2", text)
    for sign, word in SIGNS:
        text = re.sub(sign, word, text)
    return re.sub(r" +", " ", text).replace("§", ":").replace(" .", ".").replace(" ?", "?").strip()


ONES = (
    "nula jedna dva tři čtyři pět šest sedm osm devět deset jedenáct dvanáct třináct čtrnáct patnáct "
    "šestnáct sedmnáct osmnáct devatenáct"
).split()
TENS = "- - dvacet třicet čtyřicet padesát šedesát sedmdesát osmdesát devadesát".split()


def number(value: int) -> str:
    """Czech cardinal, 0 to 9999."""
    if value < 20:
        return ONES[value]
    if value < 100:
        head, rest = TENS[value // 10], value % 10
    elif value < 1000:
        head = {1: "sto", 2: "dvě stě", 3: "tři sta", 4: "čtyři sta"}.get(value // 100, f"{ONES[value // 100]} set")
        rest = value % 100
    else:
        head = {1: "tisíc", 2: "dva tisíce", 3: "tři tisíce", 4: "čtyři tisíce"}.get(value // 1000, f"{ONES[value // 1000]} tisíc")
        rest = value % 1000
    return f"{head} {number(rest)}" if rest else head


def spoken(line: dict) -> str:
    """The text for the voice. Words in capitals would be spelled out letter by letter, and a number
    before a full stop would become an ordinal ("13." is "thirteenth" in Czech)."""
    text = verbal(readable(line))
    text = re.sub(r"\b(\d{1,4})\.(?=\s+[^\W\d_a-záčďéěíňóřšťúůýž]|\s*$)", lambda m: number(int(m.group(1))) + ".", text)
    return re.sub(r"\b[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]{2,}\b", lambda m: m.group().lower(), text)


INFLECTED = {
    form: base
    for base, forms in {
        # Recognisers also write "2" for "druhý" and "0" for "žádný".
        "nula": "žádný žádná žádné žádnou",
        "jedna": "jeden jedno jedné jednu jednou jednoho jedním první prvního", "dva": "dvě dvou dvěma druhý druhá druhé druhou druhým druhého druhém",
        "tři": "tří třem třemi třetí", "čtyři": "čtyř čtyřem čtvrtý čtvrtá", "pět": "pěti pátý pátá", "šest": "šesti šestý šestá",
        "sedm": "sedmi sedmý sedmá", "osm": "osmi osmý osmá", "devět": "devíti devátý devátá", "deset": "deseti desátý desátá",
        "cha": "chá",
    }.items()
    for form in forms.split()
}


def canon(text: str) -> list[str]:
    """Words in a form in which two texts can be compared, however numbers and signs are written."""
    text = re.sub(r"([^\W\d_])\1{2,}", r"\1", text)
    text = re.sub(r"\b0?0:00\b", " půlnoc ", text)
    text = re.sub(r"(?<=\d)\s*/\s*(?=\d)", " děleno ", text)
    text = re.sub(r"(?<![\w\d])-(?=\d)", " minus ", text)
    text = re.sub(r"\d{1,4}", lambda m: f" {number(int(m.group()))} ", verbal(text))
    return [INFLECTED.get(word, word) for word in tokens(text)]


# Cries. A recogniser writes them down in many ways, and nobody has to understand them.
NOISES = set("au jau ou ó oh ach uf brr fí fíí fú fu jú ju júú hepčí hepčík pst pšt ps pss psss blub bub bum duc he hm hmm jupí ha hik hyk hic".split())


def understood(heard: str, text: str) -> bool:
    """Every real word at its place; what was heard besides is no more than the cries in the text."""
    said, got = canon(text), [word for word in canon(heard) if word not in NOISES]
    core = [word for word in said if word not in NOISES]
    same = sum(block.size for block in SequenceMatcher(None, core, got, autojunk=False).get_matching_blocks())
    return same == len(core) and len(got) - len(core) <= len(said) - len(core)


def sounds(text: str) -> str:
    """Spelling reduced to what can be heard: 'vyšly' and 'vyšli' are the same to the ear."""
    s = "".join(word for word in canon(text) if word not in NOISES)
    s = re.sub("jse|jsi|jso", lambda m: m.group()[1:], s)
    s = re.sub("[dtn](?=[iíě])", lambda m: {"d": "ď", "t": "ť", "n": "ň"}[m.group()], s)
    s = re.sub("mě", "mňe", s)
    s = re.sub("(?<=[bpvf])ě", "je", s)
    for old, new in (("ě", "e"), ("y", "i"), ("ý", "í"), ("ů", "ú"), ("ch", "x"), ("w", "v")):
        s = s.replace(old, new)
    voiced, voiceless = "bdďgzžh", "ptťksšx"
    out: list[str] = []
    following = ""
    for letter in reversed(s):
        if letter in voiced + "v" and (not following or following in voiceless + "fcč"):
            letter = (voiceless + "f")[(voiced + "v").index(letter)]
        elif letter in voiceless and following and following in voiced:
            letter = voiced[voiceless.index(letter)]
        if letter != following:
            out.append(letter)
        following = letter
    return "".join(reversed(out))


# --- takes -------------------------------------------------------------------------------------


def role_of(line: dict) -> dict:
    cast, directions = CAST[line["who"]], DIRECTIONS.get(line["id"], {})
    role = cast | directions
    if "HDOmni" not in cast["voice"]:
        # This voice cannot act; it finds the tone by itself.
        role["styles"] = cast["styles"]
    elif "styles" not in directions:
        role["styles"] = next((styles for words, styles in MOODS if re.search(words, line["cs"].lower())), cast["styles"])
    return role


def readable(line: dict) -> str:
    """The text as the voice gets it: some words need another spelling to sound right."""
    return DIRECTIONS.get(line["id"], {}).get("say", line["cs"])


def request_for(line: dict, style: str | None) -> str:
    role = role_of(line)
    body = escape(spoken(line))
    if role["rate"]:
        body = f'<prosody rate="{role["rate"]:+d}%">{body}</prosody>'
    if style:
        body = f'<mstts:express-as style="{style}">{body}</mstts:express-as>'
    return ssml(role["voice"], body)


def melody(samples: np.ndarray, rate: int) -> tuple[float, float]:
    """Median pitch in Hz and its spread in semitones."""
    f0 = parselmouth.Sound(samples, rate).to_pitch(0.01, 75, 700).selected_array["frequency"]
    f0 = f0[f0 > 0]
    if len(f0) < 5:
        return 0.0, 0.0
    middle = float(np.median(f0))
    return middle, float(np.std(np.clip(12 * np.log2(f0 / middle), -14, 14)))


def judge(speech: Speech, audio: bytes | Path, line: dict) -> dict:
    """An unbiased recogniser listens, then the pronunciation is scored against the text."""
    small, texts = to_16k(audio), {line["cs"], readable(line)}
    heard = speech.transcribe(small)
    scores = speech.assess(small, verbal(line["cs"]))
    marks = [mark for _, mark, _ in scores["words"] if mark is not None]
    return {
        "heard": heard,
        "exact": any(understood(heard, text) for text in texts),
        "same_sounds": any(sounds(heard) == sounds(text) for text in texts),
        "accuracy": scores["accuracy"] or 0,
        "worst": min(marks or [0]),
        "weak": [word for word, mark, _ in scores["words"] if (mark or 0) < 75],
    }


def rate_take(verdict: dict, spread: float, seconds: float, letters: int, drama: float) -> float:
    heard = 26 if verdict["exact"] else 24 if verdict["same_sounds"] else 0
    pace = letters / max(seconds, 0.2)
    hurried = 6 * max(pace - 17, 0) + 4 * max(6 - pace, 0)
    return (
        heard + verdict["accuracy"] + 0.35 * verdict["worst"]
        + drama * min(spread, 7.0) * 2 - hurried
    )


def take_line(speech: Speech | None, line: dict, fresh: bool, more: int = 0) -> list[tuple[Path, dict]]:
    """Synthesises the competing takes (or finds them in the cache), best first."""
    role = role_of(line)
    folder = TAKES / line["id"]
    folder.mkdir(parents=True, exist_ok=True)
    if fresh:
        for old in folder.glob("*"):
            old.unlink()
    takes = []
    for number in range(role["takes"] + more):
        style = role["styles"][number % len(role["styles"])]
        markup = request_for(line, style)
        stem = f"{hashlib.sha1(markup.encode()).hexdigest()[:14]}-{style}-{number // len(role['styles'])}"
        audio, note = folder / f"{stem}.wav", folder / f"{stem}.json"
        if not note.exists():
            if speech is None:
                continue
            if not audio.exists():
                audio.write_bytes(speech.synthesize(markup))
            samples, rate = sf.read(audio, dtype="float64")
            pitch, spread = melody(samples, rate)
            verdict = judge(speech, audio, line)
            loud = np.flatnonzero(np.abs(samples) > 0.02 * np.abs(samples).max())
            seconds = (loud[-1] - loud[0]) / rate
            score = rate_take(verdict, spread, seconds, len(re.sub(r"\W", "", line["cs"])), role["drama"])
            note.write_text(
                json.dumps(verdict | {"pitch": pitch, "spread": spread, "seconds": seconds, "score": score}, ensure_ascii=False),
                encoding="utf-8",
            )
        takes.append((audio, json.loads(note.read_text(encoding="utf-8"))))
    if not takes:
        raise RuntimeError(f"{line['id']}: no take in the cache")
    return sorted(takes, key=lambda take: -take[1]["score"])


# --- shaping -----------------------------------------------------------------------------------


def tighten(x: np.ndarray, longest: float) -> np.ndarray:
    """Shortens pauses: the game does not wait."""
    level = follow(x, 0.002, 0.03)
    quiet = level < db(-38) * level.max()
    edges = np.flatnonzero(np.diff(np.concatenate([[0], quiet.astype(int), [0]])))
    pieces, position = [], 0
    for start, end in edges.reshape(-1, 2):
        extra = (end - start) - count(longest)
        if start == 0 or end == len(x) or extra <= 0:
            continue
        cut = start + count(longest * 0.45)
        pieces.append(x[position:cut])
        position = cut + extra
    pieces.append(x[position:])
    out = pieces[0]
    fade = count(0.006)
    ramp = np.linspace(0, 1, fade)
    for piece in pieces[1:]:
        joint = out[-fade:] * (1 - ramp) + piece[:fade] * ramp
        out = np.concatenate([out[:-fade], joint, piece[fade:]])
    return out


def reshape(x: np.ndarray, role: dict) -> np.ndarray:
    """Praat's PSOLA: size of the mouth, height and liveliness of the melody, pace."""
    middle, spread = melody(x, SR)
    if not middle:
        return x
    # Only pulls: an excited reading stays higher than a calm one.
    target = middle ** (1 - role["pull"]) * role["pitch"] ** role["pull"]
    stretch = float(np.clip(role["lively"] / max(spread, 0.5), 0.9, 1.4))
    sound = parselmouth.Sound(x, SR)
    changed = call(
        sound, "Change gender", 75, 700, role["formant"], target, stretch, 1 / role["speed"]
    )
    return changed.values[0]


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


def character(x: np.ndarray, line: dict) -> np.ndarray:
    who = line["who"]
    if who == "echo":
        # An old voice in a cosy wooden room.
        drift = 1 + 0.0009 * np.sin(TAU * 4.6 * np.arange(len(x)) / SR)
        x = np.interp(np.cumsum(drift), np.arange(len(x)), x)
        x = peak_eq(peak_eq(high(x, 75), 210, 2.0, 0.8), 3300, -1.5, 0.9)
        x = compress(x, -22, 2.0)
        return reverb(x, 0.5, 0.022, damping=0.6, gap=0.016, seed=91)
    if who == "jiskra":
        x = peak_eq(peak_eq(high(x, 170), 420, -1.5, 0.9), 5200, 1.5, 0.8)
        x = compress(x, -20, 2.2)
        return reverb(x, 0.22, 0.03, damping=0.3, seed=92)
    if who == "komarula":
        # Talks through her long nose: hollow at 550 Hz, honking at 1.1 kHz.
        x = high(x, 150)
        for freq, gain, q in ((270, 2.0, 1.2), (560, -4.0, 1.1), (1120, 4.0, 1.5), (2500, 2.5, 1.4)):
            x = peak_eq(x, freq, gain, q)
        x = mosquito(compress(x, -22, 2.2), line["id"], 0.14, 0.05, 92)
        return reverb(x, 0.6, 0.022, damping=0.5, gap=0.02, seed=93)
    if who == "bodec":
        # Coal dust in the throat, and heavy wings.
        x = growl(peak_eq(peak_eq(high(x, 60), 190, 3.0, 0.9), 520, -2.0, 1.0), 0.42)
        x = peak_eq(peak_eq(drive(x, 0.06), 1900, 3.0, 1.0), 3400, 2.0, 1.2)
        x = mosquito(compress(x, -22, 2.4), line["id"], 0.1, 0.03, 64)
        return reverb(x, 0.45, 0.028, damping=0.7, gap=0.012, seed=95)
    if who == "splouch":
        x = peak_eq(peak_eq(high(x, 140), 480, -2.0, 1.0), 2600, 3.5, 1.1)
        x = helmet(compress(x, -20, 2.2), 610, 0.3, 2600)
        x = gurgle(x, line["id"], 0.24, 0.5)
        return reverb(x, 0.3, 0.03, damping=0.5, seed=96)
    if who == "kudla":
        # The nose of a lord, in a helmet with the visor half down.
        x = high(x, 110)
        for freq, gain, q in ((240, 1.5, 1.0), (540, -3.5, 1.2), (1080, 3.8, 1.8), (2500, 3.5, 1.4)):
            x = peak_eq(x, freq, gain, q)
        x = helmet(compress(x, -22, 2.2), 940, 0.18, 3800)
        return reverb(mosquito(x, line["id"], 0.1, 0.03, 88), 0.7, 0.032, damping=0.4, gap=0.02, seed=97)
    if who == "rezek":
        # More chest and less glitter than Jiskra, who is about as young.
        x = high(x, 110)
        for freq, gain, q in ((215, 2.5, 0.9), (950, 1.5, 1.0), (5200, -2.0, 0.8)):
            x = peak_eq(x, freq, gain, q)
        return reverb(compress(x, -20, 2.2), 0.24, 0.028, damping=0.45, seed=98)
    if who == "kanka":
        # A big soft barrel: warm at the bottom, dull at the top, and it wobbles like jelly.
        wobble = 1 + 0.013 * np.sin(TAU * 5.3 * np.arange(len(x)) / SR)
        x = np.interp(np.cumsum(wobble), np.arange(len(x)), x)
        x = high(x, 65)
        for freq, gain, q in ((175, 3.5, 0.9), (430, 2.0, 1.1), (900, -2.5, 1.0), (2300, 2.0, 1.2), (6000, -3.0, 0.7)):
            x = peak_eq(x, freq, gain, q)
        x = mosquito(compress(x, -21, 2.3), line["id"], 0.06, 0.02, 48)
        return reverb(x, 0.35, 0.03, damping=0.65, gap=0.01, seed=99)
    # kapitan: a tin soldier with a tiny megaphone.
    x = high(x, 260)
    for freq, gain, q in ((520, -3.0, 1.0), (1500, 4.0, 1.2), (3000, 2.5, 1.4)):
        x = peak_eq(x, freq, gain, q)
    x = compress(x, -20, 2.4)
    return reverb(mosquito(x, line["id"], 0.17, 0.06, 118), 0.25, 0.02, damping=0.4, seed=94)


def trim(x: np.ndarray, before: float = 0.04, after: float = 0.12) -> np.ndarray:
    level = follow(x, 0.001, 0.02)
    loud = np.flatnonzero(level > db(-36) * level.max())
    start, end = loud[0] - count(before), loud[-1] + count(after)
    x = np.concatenate([np.zeros(max(-start, 0)), x, np.zeros(max(end - len(x), 0))])
    x = x[max(start, 0) : max(start, 0) + end - start]
    ramp = count(0.01)
    x[:ramp] *= np.linspace(0, 1, ramp)
    return taper(x, count(after * 0.8) / len(x))


def shape(raw: Path, line: dict) -> np.ndarray:
    role = role_of(line)
    samples, rate = sf.read(raw, dtype="float64")
    x = signal.resample_poly(samples, SR // 300, rate // 300)
    x = trim(high(x, 55), 0.05, 0.15)
    x = character(reshape(tighten(x, role["gap"]), role), line)
    return level_to(trim(x), LOUDNESS, CEILING)


def encode(x: np.ndarray, target: Path) -> None:
    buffer = io.BytesIO()
    sf.write(buffer, x, SR, format="WAV", subtype="FLOAT")
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-i", "pipe:0", "-ac", "1", "-ar", "24000",
            "-c:a", "libmp3lame", "-q:a", QUALITY, str(target),
        ],
        input=buffer.getvalue(), check=True,
    )


# --- the batch ---------------------------------------------------------------------------------


def clear(verdict: dict | None) -> bool:
    return bool(verdict) and (verdict["exact"] or verdict["same_sounds"])


def points(final: dict) -> float:
    return 40 * clear(final) + final["accuracy"] + 0.35 * final["worst"]


def produce(speech: Speech | None, line: dict, old: dict | None, fresh: bool, retry: bool = False) -> dict:
    """Shapes the best take. When it is no longer understood afterwards, the next ones get a try, and
    when nobody understands any of them, the voice has to read the line some more times."""
    takes = take_line(speech, line, fresh)
    settings = [[take[0].stem for take in takes], sorted((k, str(v)) for k, v in role_of(line).items()), SHAPE_VERSION, QUALITY]
    key = hashlib.sha1(json.dumps(settings).encode()).hexdigest()[:14]
    target = OUT / f"{line['id']}.mp3"
    if old and old.get("key") == key and target.exists() and not fresh and not retry:
        return old
    if speech is None and old:
        takes = [take for take in takes if take[0].name == old["take"]] or takes
    best, tried, rounds = None, set(), (0, 6)
    if retry and old:
        # The reading that is there now has to be beaten.
        kept = TAKES / line["id"] / old["take"]
        best, tried = (points(old["final"]), old, shape(kept, line)), {kept}
        rounds = (max(len(list(kept.parent.glob("*.json"))) - role_of(line)["takes"], 0) + 6,)
    for more in rounds:
        if more:
            takes = [take for take in take_line(speech, line, False, more) if take[0] not in tried]
        for audio, verdict in takes[: 6 if retry else 4]:
            tried.add(audio)
            x = shape(audio, line)
            encode(x, target)
            entry = {
                "key": key, "who": line["who"], "text": line["cs"], "take": audio.name,
                "duration": round(len(x) / SR, 3), "lufs": round(integrated(x), 1), "raw": verdict,
            }
            if speech is None:
                return entry | ({"final": old["final"]} if old and "final" in old else {})
            final = entry["final"] = judge(speech, target, line)
            if best is None or points(final) > best[0]:
                best = (points(final), entry, x)
            if clear(final) and final["accuracy"] >= 85 and final["worst"] >= 60:
                break
        if clear(best[1]["final"]):
            break
    encode(best[2], target)
    return best[1]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*", help="lines or characters")
    parser.add_argument("--list", action="store_true", help="only show what is new or changed")
    parser.add_argument("--retry", action="store_true", help="more takes of lines that were not understood")
    parser.add_argument("--force", action="store_true", help="new takes from the service")
    parser.add_argument("--shape", action="store_true", help="work offline from cached takes")
    parser.add_argument("--check", action="store_true", help="recognise the finished files again")
    args = parser.parse_args()
    if args.force and not args.ids:
        parser.error("--force replaces good takes: name the lines or a character")
    TAKES.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    index_file = WORK / "index.json"
    index = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {}
    spoken_texts = json.loads(SPOKEN.read_text(encoding="utf-8")) if SPOKEN.exists() else {}
    lines = load_lines()

    def settled(line: dict) -> bool:
        return spoken_texts.get(line["id"]) == [line["who"], line["cs"]] and (OUT / f"{line['id']}.mp3").exists()

    chosen = [line for line in lines if not args.ids or line["id"] in args.ids or line["who"] in args.ids]
    wanted = [line for line in chosen if args.force or args.shape or args.check or not settled(line)]
    if args.shape or args.check:
        # Lines from another machine have no takes here; what is finished stays as it is.
        wanted = [line for line in wanted if line["id"] in index]
    if args.retry:
        wanted += [line for line in chosen if line not in wanted and "final" in index.get(line["id"], {}) and not clear(index[line["id"]]["final"])]
    if args.list:
        for line in wanted:
            print(f"{line['id']:18} {line['who']:9} {', '.join(role_of(line)['styles']):36} {line['cs']}")
        print(f"{len(wanted)} of {len(chosen)} lines are new or changed")
        return
    speech = None if args.shape or not wanted else Speech()

    def work(line: dict) -> tuple[dict, dict | str]:
        try:
            if args.check:
                return line, index[line["id"]] | {"final": judge(speech, OUT / f"{line['id']}.mp3", line)}
            return line, produce(speech, line, index.get(line["id"]), args.force, args.retry and settled(line))
        except Exception as error:  # one bad line must not stop the batch
            return line, f"{type(error).__name__}: {error}"

    def remember() -> None:
        index_file.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
        order = [line["id"] for line in lines if line["id"] in spoken_texts]
        rows = [f"  {json.dumps(name)}: {json.dumps(spoken_texts[name], ensure_ascii=False)}" for name in order]
        SPOKEN.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8", newline="\n")

    failures = []
    with ThreadPoolExecutor(5) as pool:
        for number, (line, entry) in enumerate(pool.map(work, wanted), 1):
            name = line["id"]
            if isinstance(entry, str):
                failures.append(f"{name}: {entry}")
                continue
            index[name] = entry
            spoken_texts[name] = [line["who"], line["cs"]]
            remember()
            final = entry.get("final")
            doubt = "" if not final or clear(final) else f"   heard: {final['heard']}"
            print(f"{number:3}/{len(wanted)} {name:18} {line['who']:9} {entry['take'].split('-')[1]:12} {line['cs']}{doubt}", flush=True)
    print(f"{len(wanted) - len(failures)} lines ready, {len(failures)} failed")
    for failure in failures:
        print("  FAILED", failure)
    if not args.ids:
        # Lines that were taken out of the texts lose their file. The texts are read again: others edit them.
        lines = load_lines()
        known = {line["id"] for line in lines}
        for path in OUT.glob("*.mp3"):
            if path.stem not in known:
                print("  no longer in the texts:", path.name)
                path.unlink()
                spoken_texts.pop(path.stem, None)
        remember()
    from manifest import write_manifest

    problems = write_manifest()
    for problem in problems:
        print("PROBLEM", problem)
    sys.exit(bool(failures or problems))


if __name__ == "__main__":
    main()

"""Speaks every line of the game: Azure Speech, character shaping, loudness, and two listeners who check it.

    python tools\\audio\\voices.py               all lines that are new or changed, then the manifest
    python tools\\audio\\voices.py --list        only shows what is new or changed
    python tools\\audio\\voices.py l1.start ...  only these lines, all lines of a character (bodec) or of a round (oak.*)
    python tools\\audio\\voices.py --retry ...   more readings of the lines that a listener had doubts about
    python tools\\audio\\voices.py --force ...   again, with fresh takes; needs lines or a character
    python tools\\audio\\voices.py --shape ...   the best takes, processed again (offline)
    python tools\\audio\\voices.py --check ...   only listens to the finished files again

Reads content/voice-lines.json, the lines of the chapters and rounds in content/voice-lines-*.json, and how
they are acted from directions.json. spoken.json remembers how every file was made (who, which text, which
directions): finished lines are left alone, on every machine. Takes, the index and the report live in
.captures/audio/voice; public/audio/voice gets the MP3s.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from fnmatch import fnmatch
from pathlib import Path
from xml.sax.saxutils import escape

import numpy as np
import parselmouth
import soundfile as sf
from parselmouth.praat import call
from scipy import signal

from cast_post import CAST_POST, RESPELL, timbre
from czech import compare
from speech_api import Speech, ssml, to_16k, tokens
from synth import SR, TAU, compress, count, db, drive, follow, high, integrated, level_to, peak_eq, reverb, taper
from voice_tools import growl, gurgle, helmet, mosquito

ROOT = Path(__file__).resolve().parents[2]
SOURCES = [ROOT / "content" / "voice-lines.json", *sorted((ROOT / "content").glob("voice-lines-*.json"))]
OUT = ROOT / "public" / "audio" / "voice"
WORK = ROOT / ".captures" / "audio" / "voice"
TAKES = WORK / "takes"
HERE = Path(__file__).resolve().parent
SPOKEN = HERE / "spoken.json"
# A Python with PyTorch, for the strict listener. Without it only the recogniser of Azure listens.
LISTENER = Path(os.environ.get("HLIDKA_LISTENER", r"C:\AI\ACE-Step-1.5\.venv\Scripts\python.exe"))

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

# World 2 has a cast of its own.
CAST |= CAST_POST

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
    for line in lines:
        # Another spelling and the parts of a play repeat the words of a line. When an author has changed them since, they are not for this line any more.
        direction = DIRECTIONS.get(line["id"], {})
        if direction.get("text", line["cs"]) != line["cs"]:
            print(f"  {line['id']}: the text is new, its spelling in directions.json is left out")
            parts = [style for play in direction.pop("play", []) for style, _ in play]
            direction.pop("say", None)
            direction.pop("text")
            if parts:
                direction["styles"] = list(dict.fromkeys(parts))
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


def spoken(text: str) -> str:
    """The text for the voice. Words in capitals would be spelled out letter by letter, a number before a full
    stop would become an ordinal ("13." is "thirteenth" in Czech), and quotation marks are heard as an "s"."""
    text = re.sub("[„“”]", "", verbal(text))
    text = re.sub(r"\b(\d{1,4})\.(?=\s+[^\W\d_a-záčďéěíňóřšťúůýž]|\s*$)", lambda m: number(int(m.group(1))) + ".", text)
    return re.sub(r"\b[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]{2,}\b", lambda m: m.group().lower(), text)


INFLECTED = {
    form: base
    for base, forms in {
        # Recognisers also write "2" for "druhý" and "0" for "žádný".
        "nula": "žádný žádná žádné žádnou",
        "jedna": "jeden jedno jedné jednu jednou jednoho jedním první", "dva": "dvě dvou dvěma",
        "tři": "tří třem třemi třetí", "čtyři": "čtyř čtyřem", "pět": "pěti", "šest": "šesti",
        "sedm": "sedmi", "osm": "osmi", "devět": "devíti", "deset": "deseti",
        "cha": "chá",
    }.items()
    for form in forms.split()
}
# "Na tom prvním" is written "1." by a recogniser.
INFLECTED |= {stem + ending: ONES[k] for k, stem in ((1, "první"), (3, "třetí")) for ending in ("ho", "mu", "m", "ch", "mi")}
INFLECTED |= {
    stem + ending: ONES[k] for k, stem in ((2, "druh"), (4, "čtvrt"), (5, "pát"), (6, "šest"), (7, "sedm"), (8, "osm"), (9, "devát"), (10, "desát"))
    for ending in ("ý", "á", "é", "ého", "ému", "ém", "ou", "ým", "ých", "ými")
}

# Words with two spellings, or two lengths of a vowel, that are both right.
INFLECTED |= {"vagón": "vagon", "vagónu": "vagonu", "vagóny": "vagony", "balkón": "balkon", "tamhle": "támhle", "třídící": "třídicí"}


def canon(text: str) -> list[str]:
    """Words in a form in which two texts can be compared, however numbers and signs are written."""
    text = re.sub(r"([^\W\d_])\1{2,}", r"\1", text)
    text = re.sub(r"\b0?0:00\b", " půlnoc ", text)
    text = re.sub(r"(?<=\d)\s*/\s*(?=\d)", " děleno ", text)
    text = re.sub(r"(?<=\d)\s*km\b", " kilometrů", text)
    text = re.sub(r"(?<![\w\d])-(?=\d)", " minus ", text)
    text = re.sub(r"\d{1,4}", lambda m: f" {number(int(m.group()))} ", verbal(text))
    return [INFLECTED.get(word, word) for word in tokens(text)]


# Cries. A recogniser writes them down in many ways, and nobody has to understand them.
NOISES = set("á jé haf chrr ťuk buch hahó haho ehm ajaj chá cha ch kvá kva qua hú hů bú bu bů bůů bůh boo mú uá uáá au jau ou ó oh ach uf brr fí fíí fú fu jú ju júú hepčí hepčík pst pšt ps pss psss blub bub bum duc he hm hmm jupí boing boeing ha hik hyk hic".split())


def understood(heard: str, text: str) -> bool:
    """Every real word at its place; what was heard besides is no more than the cries in the text."""
    said, got = canon(text), [word for word in canon(heard) if word not in NOISES]
    core = [word for word in said if word not in NOISES]
    same = sum(block.size for block in SequenceMatcher(None, core, got, autojunk=False).get_matching_blocks())
    return same == len(core) and len(got) - len(core) <= len(said) - len(core)


def sounds(text: str) -> str:
    """Spelling reduced to what can be heard: 'vyšly' and 'vyšli' are the same to the ear."""
    s = "|".join(word for word in canon(text) if word not in NOISES)
    s = re.sub("jse|jsi|jso", lambda m: m.group()[1:], s)
    s = re.sub("[dtn](?=[iíě])", lambda m: {"d": "ď", "t": "ť", "n": "ň"}[m.group()], s)
    s = re.sub("mě", "mňe", s)
    s = re.sub("(?<=[bpvf])ě", "je", s)
    for old, new in (("ě", "e"), ("y", "i"), ("ý", "í"), ("ů", "ú"), ("ch", "x"), ("w", "v")):
        s = s.replace(old, new)
    voiced, voiceless = "bdďgzžh", "ptťksšx"
    # A word ends voiceless ("Nimrod" is "nimrot"), unless the next one begins with a voiced sound.
    s = re.sub(r"\|(?=[bdďgzžhptťksšxfcč])", "", s)
    out: list[str] = []
    following = ""
    for letter in reversed(s):
        if letter == "|":
            following = ""
            continue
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
    if "play" in directions:
        role["styles"] = [f"play{n}" for n in range(len(directions["play"]))]
    elif "HDOmni" not in cast["voice"]:
        # This voice finds the tone by itself, or it has styles with names of their own.
        if not (cast.get("acts") and "styles" in directions):
            role["styles"] = cast["styles"]
    elif "styles" not in directions:
        role["styles"] = next((styles for words, styles in MOODS if re.search(words, line["cs"].lower())), cast["styles"])
    return role


def respell(text: str, who: str | None) -> str:
    """Some voices need another spelling of a word to say it right."""
    for word, spelling in RESPELL.get(who, ()):
        text = re.sub(word, spelling, text)
    return text


def readable(line: dict) -> str:
    """The text as the voice gets it."""
    return respell(DIRECTIONS.get(line["id"], {}).get("say", line["cs"]), line.get("who"))


def request_for(line: dict, style: str | None) -> str:
    role = role_of(line)
    # Somebody may change his mind in the middle of a line: `play` gives every part a style of its own.
    parts = role["play"][int(style[4:])] if style and style.startswith("play") else [(style, readable(line))]
    body = ""
    for mood, text in parts:
        part = escape(spoken(respell(text, line["who"])))
        if role["rate"]:
            part = f'<prosody rate="{role["rate"]:+d}%">{part}</prosody>'
        body += f'<mstts:express-as style="{mood}">{part}</mstts:express-as>' if mood else part
    return ssml(role["voice"], body)


def melody(samples: np.ndarray, rate: int) -> tuple[float, float]:
    """Median pitch in Hz and its spread in semitones."""
    f0 = parselmouth.Sound(samples, rate).to_pitch(0.01, 75, 700).selected_array["frequency"]
    f0 = f0[f0 > 0]
    if len(f0) < 5:
        return 0.0, 0.0
    middle = float(np.median(f0))
    return middle, float(np.std(np.clip(12 * np.log2(f0 / middle), -14, 14)))


def same(line: dict, heard: str) -> dict:
    """Is that what stands in the text, word for word or at least to the ear?"""
    texts = {line["cs"], readable(line)}
    return {"exact": any(understood(heard, text) for text in texts), "same_sounds": any(sounds(heard) == sounds(text) for text in texts)}


def judge(speech: Speech, audio: bytes | Path, line: dict) -> dict:
    """An unbiased recogniser listens, then the pronunciation is scored against the text."""
    small = to_16k(audio)
    heard = speech.transcribe(small)
    scores = speech.assess(small, verbal(line["cs"]))
    marks = {word: mark for word, mark, _ in scores["words"] if mark is not None and not set(canon(word)) <= NOISES}
    return {
        "heard": heard,
        **same(line, heard),
        "accuracy": scores["accuracy"] or 0,
        "worst": min(marks.values(), default=100 if scores["words"] else 0),
        "weak": [word for word, mark in marks.items() if mark < 75],
    }


def clear(verdict: dict | None) -> bool:
    return bool(verdict) and (verdict["exact"] or verdict["same_sounds"])


# Names, and words that a child may never have heard: here a mistake counts twice.
PRECIOUS = re.compile(r"razítk|křikl|nimrod|pytlík|buřt|zrzk|kaňk|stračen|strakapoud|vločk|expres|echo|hráz|pepík|ježíš|sibiř|maple|sakur|eukalypt|tvarůž|kanón|podvlékač|veverkol", re.IGNORECASE)
# How `strange` counts. Older notes are counted again.
RULES = 8


def strange(line: dict, letters: list[str]) -> list[tuple[str, str, float]]:
    """Words of which the strict listener wrote down something else: (word, letters, wrong sounds). Cries may sound as they like."""
    words = [word for word in re.split(r"[\s…]+", verbal(line["cs"])) if re.search(r"\w", word)]
    wrong = []
    for word, *heard in zip(words, *(compare(words, once) for once in letters)):
        # It listens more than once, and what it has misheard only once does not weigh much.
        share = sum(bad for _, _, bad in heard) / len(heard) * (2 if PRECIOUS.search(word) else 1)
        wrong.append((word, max(heard, key=lambda one: one[2])[1], round(share, 2)))
    return [(word, said, share) for word, said, share in wrong if share > 0.35 and not set(canon(word)) <= NOISES]


def sum_up(line: dict, letters: list[str]) -> dict:
    return {"letters": letters, "strange": round(sum(wrong for _, _, wrong in strange(line, letters)), 2), "rules": RULES}


def rate_take(note: dict, line: dict, drama: float) -> float:
    """Marks for a reading: understood, well pronounced, lively, not hurried, and every sound as it is written."""
    heard = 26 if note["exact"] else 24 if note["same_sounds"] else 20 if note.get("strange") == 0 else 0
    pace = len(re.sub(r"\W", "", line["cs"])) / max(note["seconds"], 0.2)
    hurried = 6 * max(pace - 17, 0) + 4 * max(6 - pace, 0)
    # Some voices are switched on while they already speak, or switched off too early.
    cut = 1.2 * max(note.get("begins", -99) + 34, 0) + 1.2 * max(note.get("ends", -99) + 38, 0)
    return heard + note["accuracy"] + 0.35 * note["worst"] + drama * min(note["spread"], 7.0) * 2 - hurried - cut - 12 * note.get("strange", 0)


def doubt(marks: dict | None) -> float:
    """0 for a line that both listeners understood in every sound; from 3 on it should be read again."""
    if not marks:
        return 99.0
    # The recogniser guesses when a sentence is unusual ("Čichni si!"). Then it is enough that the other one heard every sound.
    known = clear(marks) or (marks.get("strange") == 0 and marks["accuracy"] >= 92)
    return (0 if known else 12) + max(92 - marks["accuracy"], 0) + 0.2 * max(70 - marks["worst"], 0) + 5 * max(marks.get("strange", 0) - 0.35, 0)


def request_ids(line: dict) -> dict[str, tuple[str, str]]:
    """What the service is asked for, by style, and a short name for it. Readings of another text or direction are never mixed up."""
    return {style: (hashlib.sha1((markup := request_for(line, style)).encode()).hexdigest()[:14], markup) for style in role_of(line)["styles"]}


def always_the_same(line: dict) -> bool:
    """The older voices read a text twice in exactly the same way."""
    return CAST[line["who"]]["voice"].endswith("MultilingualNeural")


def takes_of(line: dict) -> list[tuple[Path, dict]]:
    """All readings of this text with these directions that are in the cache, best first."""
    asked, takes = request_ids(line), []
    drama = role_of(line)["drama"]
    for style, (name, _) in asked.items():
        for note in (TAKES / line["id"]).glob(f"{name}-{style}-*.json"):
            takes.append((note.with_suffix(".wav"), json.loads(note.read_text(encoding="utf-8"))))
    return sorted(takes, key=lambda take: -rate_take(take[1], line, drama))


def read_line(speech: Speech, line: dict, wanted: int) -> None:
    """Has the line read until there are so many readings. The styles take turns."""
    folder = TAKES / line["id"]
    folder.mkdir(parents=True, exist_ok=True)
    asked = list(request_ids(line).items())
    for number in range(wanted):
        style, (name, markup) = asked[number % len(asked)]
        audio = folder / f"{name}-{style}-{number // len(asked)}.wav"
        note = audio.with_suffix(".json")
        if note.exists():
            continue
        if not audio.exists():
            audio.write_bytes(speech.synthesize(markup))
        samples, rate = sf.read(audio, dtype="float64")
        pitch, spread = melody(samples, rate)
        loud = np.flatnonzero(np.abs(samples) > 0.02 * np.abs(samples).max())
        verdict = judge(speech, audio, line) | {"pitch": pitch, "spread": spread, "seconds": (loud[-1] - loud[0]) / rate}
        note.write_text(json.dumps(verdict, ensure_ascii=False), encoding="utf-8")


def ask_listener(files: list[Path]) -> dict[Path, list[str]]:
    """The letters that listen.py writes down for these files."""
    if not files or not LISTENER.exists():
        return {}
    # Somebody else may be asking at the same time.
    jobs, answer = (WORK / f"listen-{os.getpid()}-{part}.json" for part in ("jobs", "heard"))
    jobs.write_text(json.dumps([str(file) for file in files]), encoding="utf-8")
    try:
        done = subprocess.run([str(LISTENER), str(HERE / "listen.py"), str(jobs), str(answer)], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if done.returncode:
            print("The strict listener has failed:", done.stderr[-300:])
            return {}
        heard = json.loads(answer.read_text(encoding="utf-8"))
        return {file: heard[str(file)] for file in files}
    finally:
        jobs.unlink(missing_ok=True)
        answer.unlink(missing_ok=True)


def edges(audio: Path) -> dict:
    """How loud the first and the last moments are, in dB below the peak."""
    samples, rate = sf.read(audio, dtype="float64")
    size, top = int(0.012 * rate), np.abs(samples).max()
    first, last = (20 * np.log10(np.sqrt((part**2).mean()) / top + 1e-5) for part in (samples[:size], samples[-size:]))
    return {"begins": round(float(first), 1), "ends": round(float(last), 1)}


def hear_takes(lines: list[dict]) -> None:
    """Writes into the notes of all new readings what the strict listener says, and whether they are complete."""
    new = {audio: (line, note) for line in lines for audio, note in takes_of(line) if note.get("rules") != RULES or "begins" not in note}
    heard = ask_listener([audio for audio, (_, note) in new.items() if not isinstance(note.get("letters"), list)])
    for audio, (line, note) in new.items():
        if "begins" not in note:
            note |= edges(audio)
        letters = heard.get(audio, note.get("letters"))
        if isinstance(letters, list):
            note |= same(line, note["heard"]) | sum_up(line, letters)
        audio.with_suffix(".json").write_text(json.dumps(note, ensure_ascii=False), encoding="utf-8")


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
    # A stretched melody must not reach zero where the voice creaks: there Praat would look for the end of a wave for ever.
    f0 = sound.to_pitch(0.8 / 75, 75, 700).selected_array["frequency"]
    deepest = float(f0[f0 > 0].min()) / middle
    if deepest < 1:
        stretch = min(stretch, max((1 - 50 / target) / (1 - deepest), 0.3))
    for lowest, highest in ((75, 700), (85, 800), (65, 600)):
        try:
            return call(sound, "Change gender", lowest, highest, role["formant"], target, stretch, 1 / role["speed"]).values[0]
        except parselmouth.PraatError as error:
            # Now and then Praat loses the melody at a place where the voice breaks, and finds it with other limits.
            problem = error
    raise problem


def character(x: np.ndarray, line: dict) -> np.ndarray:
    who = line["who"]
    if who in CAST_POST:
        return timbre(x, line)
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
    # Some voices click or begin to laugh when they have finished: a short sound that stands alone behind the last word is not part of it.
    for pause in np.flatnonzero(np.diff(loud) > count(0.13))[::-1]:
        gap, size = loud[pause + 1] - loud[pause], loud[-1] - loud[pause + 1]
        if size > count(0.1 if gap < count(0.35) else 0.19):
            break
        loud = loud[: pause + 1]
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
    x = trim(character(reshape(tighten(x, role["gap"]), role), line | {"timbre": role.get("timbre", {})}))
    done = level_to(x, LOUDNESS, CEILING)
    # A few words with high peaks cannot become as loud as the others without some help.
    return done if integrated(done) > LOUDNESS - 0.4 else level_to(compress(x, -26, 3.5), LOUDNESS, CEILING)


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


def recipe(line: dict) -> str:
    """How a line is made, besides its text: the voice, the directions, the spelling. When that changes, it is spoken again."""
    return hashlib.sha1(json.dumps([CAST[line["who"]]["voice"], DIRECTIONS.get(line["id"], {}), readable(line)], ensure_ascii=False).encode()).hexdigest()[:10]


def entry_of(line: dict, audio: Path, note: dict, x: np.ndarray) -> dict:
    return {"who": line["who"], "text": line["cs"], "take": audio.name, "duration": round(len(x) / SR, 3), "lufs": round(integrated(x), 1), "raw": note}


def finish(speech: Speech | None, line: dict, old: dict | None) -> dict:
    """Shapes the best reading. When it is no longer understood afterwards, the next ones get a try."""
    takes, target = takes_of(line), OUT / f"{line['id']}.mp3"
    if speech is None:
        # Offline: the same reading as before.
        takes = [take for take in takes if old and take[0].name == old["take"]] or takes
    if not takes:
        raise RuntimeError("no reading in the cache")
    best = None
    for audio, note in takes[:4]:
        x = shape(audio, line)
        encode(x, target)
        entry = entry_of(line, audio, note, x)
        if speech is None:
            return entry | ({"final": old["final"]} if old and "final" in old else {})
        entry["final"] = judge(speech, target, line)
        if best is None or doubt(entry["final"] | {"strange": note.get("strange", 0)}) < doubt(best[0]["final"] | {"strange": best[0]["raw"].get("strange", 0)}):
            best = (entry, x)
        if clear(entry["final"]) and entry["final"]["accuracy"] >= 90 and entry["final"]["worst"] >= 60:
            break
    encode(best[1], target)
    return best[0]


def compete(speech: Speech, lines: list[dict], index: dict, workers: int) -> None:
    """Shaping can cost clarity. Where a finished file has become doubtful, the next readings are finished as well, and the best file stays."""
    drafts = WORK / "finals"
    drafts.mkdir(exist_ok=True)
    jobs = []
    for line in lines:
        # The worse a file is, the more readings may try.
        now = doubt(index[line["id"]]["final"])
        rivals = [take for take in takes_of(line)[: 20 if now >= 5 else 8] if take[0].name != index[line["id"]]["take"] and doubt(take[1]) < max(6, now + 1)]
        jobs += [(line, take, drafts / f"{line['id']}-{k}.mp3") for k, take in enumerate(rivals)]

    def make(job) -> dict | None:
        line, (audio, note), target = job
        try:
            x = shape(audio, line)
            encode(x, target)
            return entry_of(line, audio, note, x) | {"final": judge(speech, target, line)}
        except Exception as error:
            print(f"  {line['id']}: {audio.name} cannot be finished ({type(error).__name__})")
            return None

    with ThreadPoolExecutor(workers) as pool:
        entries = list(pool.map(make, jobs))
    heard = ask_listener([target for (_, _, target), entry in zip(jobs, entries) if entry])
    changed = 0
    for line in lines:
        marks = lambda entry: rate_take(entry["raw"] | {key: entry["final"][key] for key in ("exact", "same_sounds", "accuracy", "worst", "strange") if key in entry["final"]}, line, role_of(line)["drama"])
        best, file = index[line["id"]], None
        for (owner, _, target), entry in zip(jobs, entries):
            if owner is not line or not entry:
                continue
            if target in heard:
                entry["final"] |= sum_up(line, heard[target])
            if marks(entry) > marks(best):
                best, file = entry, target
        if file:
            (OUT / f"{line['id']}.mp3").write_bytes(file.read_bytes())
            index[line["id"]] = best
            changed += 1
    for _, _, target in jobs:
        target.unlink(missing_ok=True)
    print(f"  {changed} of {len(lines)} doubtful lines are clearer now", flush=True)


def report(line: dict, entry: dict) -> str:
    final = entry.get("final") or {}
    words = ", ".join(f"{word} = {said}" for word, said, _ in strange(line, final.get("letters", ""))) if final.get("letters") else ""
    heard = "" if not final or clear(final) else f"   heard: {final['heard']}"
    weak = f"   weak: {', '.join(final['weak'])}" if final.get("weak") else ""
    return f"{line['id']:22} {line['who']:10} {entry['take'].split('-')[1]:14} {line['cs']}{heard}{weak}{'   letters: ' + words if words else ''}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*", help="lines, characters, or lines with a star: oak.*")
    parser.add_argument("--list", action="store_true", help="only show what is new or changed")
    parser.add_argument("--read", action="store_true", help="only collect the readings, finish them later")
    parser.add_argument("--retry", action="store_true", help="more readings of lines that a listener had doubts about")
    parser.add_argument("--force", action="store_true", help="new takes from the service")
    parser.add_argument("--shape", action="store_true", help="work offline from cached takes")
    parser.add_argument("--check", action="store_true", help="listen to the finished files again")
    parser.add_argument("--workers", type=int, default=4, help="how many lines are read at the same time")
    args = parser.parse_args()
    if args.force and not args.ids:
        parser.error("--force replaces good takes: name the lines or a character")
    TAKES.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    index_file = WORK / "index.json"
    index = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {}
    memory = json.loads(SPOKEN.read_text(encoding="utf-8")) if SPOKEN.exists() else {}
    lines = load_lines()
    for line in lines:
        # An entry from the time when only the text was remembered is taken as it is.
        if memory.get(line["id"]) == [line["who"], line["cs"]]:
            memory[line["id"]].append(recipe(line))

    def settled(line: dict) -> bool:
        return memory.get(line["id"]) == [line["who"], line["cs"], recipe(line)] and (OUT / f"{line['id']}.mp3").exists()

    chosen = [line for line in lines if not args.ids or line["who"] in args.ids or any(fnmatch(line["id"], name) for name in args.ids)]
    wanted = [line for line in chosen if args.force or args.shape or args.check or not settled(line)]
    if args.shape or args.check:
        # Lines from another machine have no takes here; what is finished stays as it is.
        wanted = [line for line in wanted if line["id"] in index]
    if args.retry:
        wanted += [line for line in chosen if line not in wanted and doubt(index.get(line["id"], {}).get("final") or {"exact": True, "accuracy": 100, "worst": 100}) >= 3]
    if args.list:
        for line in wanted:
            print(f"{line['id']:18} {line['who']:9} {', '.join(role_of(line)['styles']):36} {line['cs']}")
        print(f"{len(wanted)} of {len(chosen)} lines are new or changed")
        return
    speech = None if args.shape or not wanted else Speech()
    failures: dict[str, str] = {}

    def everybody(job, those: list[dict], workers: int):
        """One bad line must not stop the batch."""

        def safely(line: dict):
            try:
                return line, job(line)
            except Exception as error:
                failures[line["id"]] = f"{type(error).__name__}: {error}"
                return line, None

        with ThreadPoolExecutor(workers) as pool:
            yield from pool.map(safely, those)

    def remember() -> None:
        index_file.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
        rows = [f"  {json.dumps(line['id'])}: {json.dumps(memory[line['id']], ensure_ascii=False)}" for line in lines if line["id"] in memory]
        SPOKEN.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8", newline="\n")

    def read_all(those: list[dict], number) -> None:
        for n, (line, _) in enumerate(everybody(lambda line: read_line(speech, line, number(line)), those, args.workers), 1):
            if n % 20 == 0 or n == len(those):
                print(f"  read {n} of {len(those)} lines", flush=True)
        hear_takes(those)

    if speech and not args.check:
        if args.force:
            for line in wanted:
                for old in (TAKES / line["id"]).glob("*"):
                    old.unlink()
        ready = {line["id"]: len(takes_of(line)) for line in wanted}
        read_all(wanted, lambda line: max(role_of(line)["takes"], ready[line["id"]] + 6 if args.retry and settled(line) else 0))
        # Whoever has not been understood in every sound reads some more times.
        for _ in range(3):
            poor = [line for line in wanted if (takes := takes_of(line)) and doubt(takes[0][1]) >= 3 and len(takes) < 24 and not always_the_same(line)]
            if not poor:
                break
            print(f"{len(poor)} lines are read again", flush=True)
            read_all(poor, lambda line: len(takes_of(line)) + 6)
        if args.read:
            for name, failure in failures.items():
                print("  FAILED", name, failure)
            return
    job = (lambda line: index[line["id"]] | {"final": judge(speech, OUT / f"{line['id']}.mp3", line)}) if args.check else (lambda line: finish(speech, line, index.get(line["id"])))
    for n, (line, entry) in enumerate(everybody(job, wanted, args.workers), 1):
        if entry is None:
            continue
        index[line["id"]] = entry
        if not args.check:
            memory[line["id"]] = [line["who"], line["cs"], recipe(line)]
        if n % 10 == 0 or n == len(wanted):
            remember()
            print(f"  finished {n} of {len(wanted)} lines", flush=True)
    finals = {OUT / f"{line['id']}.mp3": line for line in wanted if line["id"] in index and line["id"] not in failures and "final" in index[line["id"]]}
    for file, letters in ask_listener(list(finals)).items():
        line = finals[file]
        index[line["id"]]["final"] |= sum_up(line, letters)
    remember()
    unclear = [line for line in finals.values() if doubt(index[line["id"]]["final"]) >= 2]
    if speech and unclear:
        compete(speech, unclear, index, args.workers)
        remember()
    doubtful = sorted((line for line in finals.values() if doubt(index[line["id"]]["final"]) >= 3), key=lambda line: -doubt(index[line["id"]]["final"]))
    print(f"{len(wanted) - len(failures)} lines ready, {len(failures)} failed, {len(doubtful)} doubtful" + (":" if doubtful else ""))
    for line in doubtful:
        print(f"  {doubt(index[line['id']]['final']):5.1f}  {report(line, index[line['id']])}")
    for name, failure in failures.items():
        print("  FAILED", name, failure)
    if not args.ids:
        # Lines that were taken out of the texts lose their file. The texts are read again: others edit them.
        lines = load_lines()
        known = {line["id"] for line in lines}
        for path in OUT.glob("*.mp3"):
            if path.stem not in known:
                print("  no longer in the texts:", path.name)
                path.unlink()
                memory.pop(path.stem, None)
        remember()
    from manifest import write_manifest

    problems = write_manifest()
    for problem in problems:
        print("PROBLEM", problem)
    sys.exit(bool(failures or problems))


if __name__ == "__main__":
    main()

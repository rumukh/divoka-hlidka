"""Speaks every line of the game: Azure Speech, character shaping, loudness, and a listening check.

    python tools\\audio\\voices.py               what is missing or changed
    python tools\\audio\\voices.py l1.start ...  only these lines
    python tools\\audio\\voices.py --force ...   again, with fresh takes
    python tools\\audio\\voices.py --shape       the chosen takes, processed again (offline)
    python tools\\audio\\voices.py --check       only listens to the finished files again

Reads content/voice-lines.json and the lines of the chapters, content/voice-lines-*.json.
Takes, the index and the report live in .captures/audio/voice; public/audio/voice gets the MP3s.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.sax.saxutils import escape

import numpy as np
import parselmouth
import soundfile as sf
from parselmouth.praat import call
from scipy import signal

from speech_api import Speech, ssml, to_16k, tokens
from synth import (
    SR, buzz, compress, count, db, follow, high, integrated, level_to, low, peak_eq, reverb,
    rng_for, taper, ticks, TAU,
)

ROOT = Path(__file__).resolve().parents[2]
SOURCES = [ROOT / "content" / "voice-lines.json", *sorted((ROOT / "content").glob("voice-lines-*.json"))]
OUT = ROOT / "public" / "audio" / "voice"
WORK = ROOT / ".captures" / "audio" / "voice"
TAKES = WORK / "takes"

LOUDNESS, CEILING = -16.0, -1.5
SHAPE_VERSION = 2
QUALITY = "5"  # LAME VBR, about 50 kbit/s for this mono speech

# The cast. `styles` compete for a line together with the number of `takes`, `rate` is the speaking
# rate in percent, `drama` says how much a lively melody counts in that competition, `gap` is the
# longest pause in seconds. The rest is the character shaping: `formant` is the size of the mouth,
# the median of the melody is pulled towards `pitch` (Hz) with the strength `pull`, a flat melody is
# stretched until it moves by `lively` semitones, `speed` is the pace.
OMNI = "DragonHDOmniLatestNeural"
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
}

# Acting directions for single lines. `say` replaces the text when a voice needs another spelling.
DIRECTIONS: dict[str, dict] = {
    "l1.steer": {"styles": ["happy", "joking", "excited"], "takes": 9},
    "l1.captain2": {"styles": ["encouraging", "happy"], "takes": 9},
    "l1.rings": {"styles": ["ecstatic", "amazed", "excited"], "takes": 9},
    "l1.armor": {"styles": ["urgent", "excited", "determined"]},
    "l1.chain": {"styles": ["curious", "happy"]},
    "l1.fall": {"styles": ["urgent", "shouting", "panicked"]},
    "l2.start": {"takes": 9},
    "l2.frogs": {"styles": ["happy", "joking", "ecstatic"]},
    "l2.fish1": {"styles": ["secretive", "suspicious", "fearful"]},
    "l2.fish2": {"styles": ["shouting", "panicked", "urgent"], "takes": 9},
    "l3.shapes": {"styles": ["curious", "encouraging", "happy"], "takes": 9},
    "l3.bells": {"styles": ["laughing", "joking", "ecstatic"], "takes": 9},
    "l4.storm": {"styles": ["urgent", "determined", "shouting"]},
    "l4.free": {"styles": ["ecstatic", "amazed", "laughing"]},
    "wrong.1": {"styles": ["encouraging", "reassuring", "sympathetic"], "takes": 9},
    "wrong.2": {"styles": ["sympathetic", "encouraging", "reassuring"]},
    "crash.1": {"styles": ["surprised", "shocked", "excited", "panicked"], "takes": 12},
    "crash.2": {"styles": ["relieved", "laughing", "joking"]},
    "crash.3": {"styles": ["relieved", "happy", "determined"]},
    "combo.1": {"styles": ["joking", "laughing", "happy"]},
    "gem.1": {"styles": ["amazed", "impressed", "excited"], "takes": 9},
    "streak.8": {"styles": ["amazed", "ecstatic", "impressed"]},
    "shop.new": {"styles": ["excited", "happy", "impressed"], "takes": 9},
    "shop.wear": {"styles": ["impressed", "happy", "amazed"]},
    "intro.3": {"styles": ["laughing", "proud", "angry", "defiant"], "takes": 12},
    "l2.captains": {"styles": ["annoyed", "sarcastic", "angry"]},
    "l3.komarula": {"styles": ["shouting", "angry", "shocked"]},
    "l4.meet": {"styles": ["sarcastic", "proud", "amused"]},
    "l4.hit1": {"styles": ["shocked", "shouting", "angry"], "takes": 12},
    "l4.phase2": {"styles": ["angry", "determined", "shouting"]},
    "l4.hit2": {"styles": ["shocked", "shouting", "confused"]},
    "l4.phase3": {"styles": ["shouting", "angry", "determined"]},
    "l4.win": {"styles": ["shouting", "shocked", "upset"], "takes": 9},
    "outro.3": {"styles": ["defiant", "angry", "proud"], "takes": 9},
    "cap.in1": {"styles": ["shouting", "angry", "determined"]},
    "cap.in2": {"styles": ["proud", "sarcastic", "joking"]},
    "cap.in3": {"styles": ["sarcastic", "laughing", "joking"]},
    "cap.ouch1": {"styles": ["shocked", "panicked", "upset"], "takes": 9},
    "cap.ouch2": {"styles": ["confused", "shocked", "skeptical"]},
    "cap.ouch3": {"styles": ["upset", "angry", "annoyed"]},
    "cap.ouch4": {"styles": ["panicked", "shouting", "urgent"]},
    "cap.ha1": {"styles": ["laughing", "joking", "excited"]},
    "cap.ha2": {"styles": ["laughing", "joking", "excited"], "takes": 9},
    "cap.ha3": {"styles": ["laughing", "joking", "sarcastic"]},
}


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
    text = verbal(DIRECTIONS.get(line["id"], {}).get("say", line["cs"]))
    text = re.sub(r"\b(\d{1,4})\.(?=\s+[^\W\d_a-záčďéěíňóřšťúůýž]|\s*$)", lambda m: number(int(m.group(1))) + ".", text)
    return re.sub(r"\b[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]{2,}\b", lambda m: m.group().lower(), text)


INFLECTED = {
    form: base
    for base, forms in {
        "jedna": "jeden jedno jedné jednu jednou jednoho", "dva": "dvě dvou dvěma", "tři": "tří třem třemi",
        "čtyři": "čtyř čtyřem", "pět": "pěti", "šest": "šesti", "sedm": "sedmi", "osm": "osmi",
        "devět": "devíti", "deset": "deseti", "cha": "chá",
    }.items()
    for form in forms.split()
}


def canon(text: str) -> list[str]:
    """Words in a form in which two texts can be compared, however numbers and signs are written."""
    text = re.sub(r"(?<=\d)\s*/\s*(?=\d)", " děleno ", text)
    text = re.sub(r"(?<![\w\d])-(?=\d)", " minus ", text)
    text = re.sub(r"\d{1,4}", lambda m: f" {number(int(m.group()))} ", verbal(text))
    return [INFLECTED.get(word, word) for word in tokens(text)]


def sounds(text: str) -> str:
    """Spelling reduced to what can be heard: 'vyšly' and 'vyšli' are the same to the ear."""
    s = "".join(canon(text))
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
    return CAST[line["who"]] | DIRECTIONS.get(line["id"], {})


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
    small = to_16k(audio)
    heard = speech.transcribe(small)
    scores = speech.assess(small, verbal(line["cs"]))
    marks = [mark for _, mark, _ in scores["words"] if mark is not None]
    return {
        "heard": heard,
        "exact": canon(heard) == canon(line["cs"]),
        "same_sounds": sounds(heard) == sounds(line["cs"]),
        "accuracy": scores["accuracy"] or 0,
        "worst": min(marks or [0]),
        "weak": [word for word, mark, _ in scores["words"] if (mark or 0) < 75],
    }


def rate_take(verdict: dict, spread: float, seconds: float, letters: int, drama: float) -> float:
    understood = 26 if verdict["exact"] else 24 if verdict["same_sounds"] else 0
    pace = letters / max(seconds, 0.2)
    hurried = 6 * max(pace - 17, 0) + 4 * max(6 - pace, 0)
    return (
        understood + verdict["accuracy"] + 0.35 * verdict["worst"]
        + drama * min(spread, 7.0) * 2 - hurried
    )


def take_line(speech: Speech | None, line: dict, fresh: bool) -> list[tuple[Path, dict]]:
    """Synthesises the competing takes (or finds them in the cache), best first."""
    role = role_of(line)
    folder = TAKES / line["id"]
    folder.mkdir(parents=True, exist_ok=True)
    if fresh:
        for old in folder.glob("*"):
            old.unlink()
    takes = []
    for number in range(role["takes"]):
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


def produce(speech: Speech | None, line: dict, old: dict | None, fresh: bool) -> dict:
    """Shapes the best take. When it is no longer understood afterwards, the next ones get a try."""
    takes = take_line(speech, line, fresh)
    settings = [[take[0].stem for take in takes], sorted((k, str(v)) for k, v in role_of(line).items()), SHAPE_VERSION, QUALITY]
    key = hashlib.sha1(json.dumps(settings).encode()).hexdigest()[:14]
    target = OUT / f"{line['id']}.mp3"
    if old and old.get("key") == key and target.exists() and not fresh:
        return old
    if speech is None and old:
        takes = [take for take in takes if take[0].name == old["take"]] or takes
    best = None
    for audio, verdict in takes[:4]:
        x = shape(audio, line)
        encode(x, target)
        entry = {
            "key": key, "who": line["who"], "text": line["cs"], "take": audio.name,
            "duration": round(len(x) / SR, 3), "lufs": round(integrated(x), 1), "raw": verdict,
        }
        if speech is None:
            return entry | ({"final": old["final"]} if old and "final" in old else {})
        final = entry["final"] = judge(speech, target, line)
        understood = final["exact"] or final["same_sounds"]
        points = 40 * understood + final["accuracy"] + 0.35 * final["worst"]
        if best is None or points > best[0]:
            best = (points, entry, x)
        if understood and final["accuracy"] >= 85 and final["worst"] >= 60:
            break
    encode(best[2], target)
    return best[1]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*")
    parser.add_argument("--force", action="store_true", help="new takes from the service")
    parser.add_argument("--shape", action="store_true", help="work offline from cached takes")
    parser.add_argument("--check", action="store_true", help="recognise the finished files again")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    TAKES.mkdir(parents=True, exist_ok=True)
    index_file = WORK / "index.json"
    index = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {}
    lines = load_lines()
    known = {line["id"] for line in lines}
    for name in [name for name in index if name not in known]:
        del index[name]
        (OUT / f"{name}.mp3").unlink(missing_ok=True)
    wanted = [line for line in lines if not args.ids or line["id"] in args.ids or line["who"] in args.ids]
    speech = None if args.shape else Speech()

    def work(line: dict) -> tuple[str, dict | str]:
        try:
            if args.check:
                return line["id"], index[line["id"]] | {"final": judge(speech, OUT / f"{line['id']}.mp3", line)}
            return line["id"], produce(speech, line, index.get(line["id"]), args.force)
        except Exception as error:  # one bad line must not stop the batch
            return line["id"], f"{type(error).__name__}: {error}"

    failures = []
    with ThreadPoolExecutor(5) as pool:
        for name, entry in pool.map(work, wanted):
            if isinstance(entry, str):
                failures.append(f"{name}: {entry}")
                continue
            index[name] = entry
            index_file.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(wanted) - len(failures)} lines ready, {len(failures)} failed")
    for failure in failures:
        print("  FAILED", failure)
    for line in wanted:
        entry = index.get(line["id"], {})
        final = entry.get("final")
        if final and not (final["exact"] or final["same_sounds"]):
            print(f"  {line['id']:16} {line['cs']}\n{'':19}heard: {final['heard']}  (accuracy {final['accuracy']:.0f}, weak: {', '.join(final['weak']) or 'none'})")


if __name__ == "__main__":
    main()

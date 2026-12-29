"""The call of the forest post: writes it into the takes of world 2, as an arranger would.

    python tools\\audio\\music\\posthorn.py [id ...]

A rising fifth and the octave, C G C, is the theme of world 2. The model that makes the music does not keep to notes that are
asked for in words, so they are put in here. `calls` of a track in tracks.json says how; `take` becomes the take `use`:

1. The take is turned upright (`flip`) and moved to a better key at the same speed (`shift`, semitones).
2. A small additive horn plays the call at each of the `places`, in tune with the take, and the music makes a little room.
   `grid` holds the seconds of the first bar and of a beat. `before`: the horn begins alone, the others come in so many beats later.
3. The diffusion model plays the mixture once more with little freedom (compose.py, `hold`: how much of it stays), so that horn,
   hall and band become one recording, and what the new key has cost is repaired.
4. `whole`: this version is used everywhere, otherwise only around the calls.

A place reads "bar+beat shape loudness room: instrument note, share instrument note", for example
"40+3 slow +0 far: alphorn C3, 0.5 horn C4". Loudness is in dB against the whole take. Bars count from 0; "duck 0" behind the room
leaves the music as loud as it is. Work in progress lies in .captures\\audio\\music\\mixed and \\again.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
import soxr
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from analyse import beats_in_bar, upright  # noqa: E402
from synth import note  # noqa: E402

HERE = Path(__file__).parent
MUSIC = Path(__file__).resolve().parents[3] / ".captures" / "audio" / "music"
ACE_PYTHON = r"C:\AI\ACE-Step-1.5\.venv\Scripts\python.exe"
RATE, SEED = 48000, 77

# (semitones above the root, start, length), in beats.
SHAPES = {
    "full": ((0, 0, 0.5), (7, 0.5, 0.5), (12, 1.0, 1.5), (7, 2.5, 0.5), (12, 3.0, 4.5)),
    "two": ((0, 0, 0.5), (7, 0.5, 0.5), (12, 1.0, 1.5), (7, 2.5, 0.5), (12, 3.0, 1.0)),
    "bar": ((0, 0, 0.5), (7, 0.5, 0.5), (12, 1.0, 2.6)),
    "up": ((0, -1.0, 0.5), (7, -0.5, 0.5), (12, 0, 2.6)),
    "slow": ((0, 0, 1.0), (7, 1.0, 1.0), (12, 2.0, 5.0)),
    "gallop": ((0, 0, 0.5), (7, 0.5, 0.25), (7, 0.75, 0.25), (12, 1.0, 1.0), (7, 2.0, 0.5), (12, 2.5, 1.3)),
    "waltz": ((0, 0, 0.5), (7, 0.5, 0.5), (12, 1.0, 1.9), (7, 3.0, 0.5), (7, 3.5, 0.5), (12, 4.0, 1.9)),
}
# Seconds of echo, how much of it, and a single echo from the edge of the wood.
ROOMS = {"near": (1.1, 0.4, 0.1), "wide": (1.7, 0.6, 0.16), "far": (2.6, 1.3, 0.3)}
# Attack, release, brightness, formants (Hz, share, width).
HORNS = {
    "posthorn": (0.028, 0.09, 0.62, ((900, 1.0, 500), (1700, 0.7, 700))),
    "alphorn": (0.07, 0.14, 0.34, ((420, 1.0, 260), (900, 0.4, 400))),
    "horn": (0.05, 0.12, 0.42, ((480, 1.0, 300), (1100, 0.4, 500))),
    "muted": (0.022, 0.07, 0.66, ((1500, 1.4, 500), (3000, 0.8, 900))),
    "reed": (0.03, 0.06, 0.5, ((500, 1.0, 260), (1150, 0.6, 420))),
}
# Seconds of ringing, partials (ratio, share, decay).
BELLS = {
    "celesta": (1.2, ((1, 1.0, 1.0), (4.0, 0.35, 0.35), (3.0, 0.12, 0.2))),
    "vibes": (2.2, ((1, 1.0, 1.0), (4.0, 0.12, 0.35), (9.9, 0.12, 0.2))),
}


def tone(freq: float, seconds: float, rng: np.random.Generator, kind: str, power: float) -> np.ndarray:
    if kind in BELLS:
        ring, partials = BELLS[kind]
        t = np.arange(int(ring * RATE)) / RATE
        return sum(a * np.sin(2 * np.pi * freq * k * t) * np.exp(-t / (0.45 * ring * d)) for k, a, d in partials) * np.clip(t / 0.003, 0, 1)
    rise, release, bright, formants = HORNS[kind]
    size = int((seconds + release + 0.02) * RATE)
    t = np.arange(size) / RATE
    level = np.clip(t / rise, 0, 1) ** 0.8 * np.clip((seconds + release - t) / release, 0, 1) ** 1.3
    level *= 0.86 + 0.14 * np.exp(-t / 0.06) + 0.05 * np.clip(t / 0.5, 0, 1)
    vibrato = 0.0022 * np.sin(2 * np.pi * 5.1 * t + rng.uniform(0, 6)) * np.clip((t - 0.35) / 0.4, 0, 1)
    scoop = -0.018 * np.exp(-t / 0.02) - 0.006 * np.clip((t - seconds) / release, 0, 1)
    drift = np.interp(t, np.linspace(0, size / RATE, 12), rng.normal(0, 0.0011, 12))
    phase = 2 * np.pi * np.cumsum(freq * (1 + vibrato + scoop + drift)) / RATE
    out = np.zeros(size)
    # As in real brass, a louder note has more overtones.
    slope = bright * (0.35 + 0.65 * power * level**1.4)
    for k in range(1, int(9500 / freq) + 1):
        body = 0.35 + sum(share * np.exp(-(((k * freq - middle) / width) ** 2)) for middle, share, width in formants)
        out += slope ** (k - 1) * body * np.sin(k * phase + rng.uniform(0, 0.5))
    breath = signal.sosfilt(signal.butter(2, [freq * 1.5, min(freq * 6, 9000)], "band", fs=RATE, output="sos"), rng.normal(0, 1, size))
    out = out * level + 0.02 * breath * level + 0.05 * breath * np.exp(-t / 0.018)
    return out / (np.abs(out).max() + 1e-9)


def space(x: np.ndarray, room: tuple, rng: np.random.Generator) -> np.ndarray:
    seconds, wet, echo = room
    size = int(seconds * RATE)
    t = np.arange(size) / RATE
    out = np.zeros((len(x) + size + int(0.6 * RATE), 2))
    for side in range(2):
        tail = rng.normal(0, 1, size) * np.exp(-6.9 * t / seconds) * np.clip(t / 0.03, 0, 1)
        tail = signal.sosfilt(signal.butter(1, [180, 4200], "band", fs=RATE, output="sos"), tail)
        tail /= np.sqrt((tail**2).sum())
        for _ in range(7):
            at = int(rng.uniform(0.012, 0.09) * RATE)
            tail[at] += rng.uniform(0.1, 0.3) * rng.choice((-1, 1))
        wetted = signal.fftconvolve(x, tail)
        out[: len(x), side] += x
        out[: len(wetted), side] += wet * wetted
        late = int((0.36 + 0.03 * side) * RATE)
        out[late : late + len(x), side] += echo * signal.sosfilt(signal.butter(1, 1800, "low", fs=RATE, output="sos"), x)
    return out


def call(root: str, beat: float, kind: str, shape: tuple, swing: float, seed: int, room: tuple, tune: float) -> np.ndarray:
    rng = np.random.default_rng(seed)
    lead = -min(start for _, start, _ in shape)
    dry = np.zeros(int(((max(start + size for _, start, size in shape) + lead) * beat + 2.4) * RATE))
    for step, start, size in shape:
        long = size > 0.6
        if swing and abs(start % 1 - 0.5) < 0.01:
            start, size = start + swing * 0.5, size - swing * 0.5
        sound = tone(note(root) * 2 ** ((step + tune) / 12), size * beat * (0.93 if size > 0.6 else 0.86), rng, kind, 1.0 if long else 0.85)
        at = int((start + lead) * beat * RATE)
        sound = sound[: len(dry) - at]
        dry[at : at + len(sound)] += sound * (1.0 if long else 0.8)
    return space(dry, room, rng)


def transpose(x: np.ndarray, steps: float) -> np.ndarray:
    """Another key at the same speed, with Rubber Band in ffmpeg."""
    wish = f"rubberband=pitch={2 ** (steps / 12):.8f}:transients=mixed:channels=together"
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f64le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0", "-af", wish, "-f", "f64le", "-ar", str(RATE), "-ac", "2", "pipe:1"],
        input=x.astype(np.float64).tobytes(), capture_output=True, check=True,
    ).stdout
    y = np.frombuffer(raw, np.float64).reshape(-1, 2)[: len(x)]
    y = np.concatenate([y, np.zeros((len(x) - len(y), 2))])
    # The filter may answer a little late: compare how the loudness rises, in steps of 5 ms.
    a, b = (np.diff(np.sqrt((z.mean(axis=1)[: len(z) // 240 * 240].reshape(-1, 240) ** 2).mean(axis=1)), prepend=0) for z in (x, y))
    late = max(range(-30, 31), key=lambda k: float((a[40:-40] * b[40 + k : len(b) - 40 + k]).sum()))
    return np.roll(y, -late * 240, axis=0)


def loud(x: np.ndarray) -> float:
    return float(np.sqrt((x**2).mean() + 1e-12))


def read(path: Path) -> np.ndarray:
    x, rate = sf.read(path, always_2d=True)
    return x if rate == RATE else soxr.resample(x, rate, RATE, "VHQ")


def places(track: dict) -> list[dict]:
    """The notation above, with the times in beats."""
    out = []
    for text in track["calls"]["places"]:
        bar, beat, shape, gain, room, duck, band = re.fullmatch(r"(-?\d+)(?:\+([\d.]+))? (\w+) ([+-][\d.]+) (\w+)(?: duck ([\d.]+))?: (.+)", text).groups()
        players = [re.fullmatch(r"(?:([\d.]+) )?(\w+) (\S+)", player).groups() for player in band.split(", ")]
        out.append({
            "beat": int(bar) * beats_in_bar(track) + float(beat or 0), "shape": SHAPES[shape], "gain": float(gain), "room": ROOMS[room],
            "duck": float(duck or 2.5), "players": [(kind, root, float(share or 1)) for share, kind, root in players],
        })
    return out


def mix(track: dict) -> tuple[np.ndarray, list[tuple[float, float]]]:
    """The take with the horn in it, and where one hears it (seconds)."""
    plan = track["calls"]
    x = read(MUSIC / "takes" / f"dh-{track['id']}-{plan['take']}.flac")
    zero, beat = plan["grid"]
    if "flip" in plan:
        x = soxr.resample(upright(soxr.resample(x, RATE, 44100, "VHQ"), plan["flip"]), 44100, RATE, "VHQ")
    if "shift" in plan:
        x = transpose(x, plan["shift"])
    if "before" in plan:
        x = np.concatenate([np.zeros((int(plan["before"] * beat * RATE), 2)), x])
        zero += plan["before"] * beat
    out, windows, tune, whole = x.copy(), [], 0.0, loud(x)
    if len(x) > 80 * RATE:
        whole = loud(x[20 * RATE : -10 * RATE])
        tune = float(librosa.estimate_tuning(y=librosa.resample(x[20 * RATE : 80 * RATE].mean(axis=1).astype(np.float32), orig_sr=RATE, target_sr=22050), sr=22050))
    for i, place in enumerate(places(track)):
        shape = place["shape"]
        lead = -min(start for _, start, _ in shape)
        at = zero + (place["beat"] - lead) * beat
        length = (max(start + size for _, start, size in shape) + lead) * beat
        sound = sum(share * call(root, beat, kind, shape, plan.get("swing", 0), 11 + i + 3 * k, place["room"], tune) for k, (kind, root, share) in enumerate(place["players"]))
        size, first = int(length * RATE), int(at * RATE)
        sound *= whole * 10 ** (place["gain"] / 20) / loud(sound[:size])
        if first < 0:
            sound, first = sound[-first:], 0
        soft = int(0.12 * RATE)
        curve = np.full(size + 2 * soft, 10 ** (-place["duck"] / 20))
        curve[:soft] = np.linspace(1, curve[soft], soft)
        curve[-soft:] = np.linspace(curve[soft], 1, soft)
        begin = max(first - soft, 0)
        part = out[begin : begin + len(curve)]
        part *= curve[: len(part), None]
        part = out[first : first + len(sound)]
        part += sound[: len(part)]
        windows.append((at - 0.25, at + length + 1.6))
    peak = np.abs(out).max()
    return (out / peak * 0.89 if peak > 0.89 else out), windows


def join(plain: np.ndarray, again: np.ndarray, windows: list[tuple[float, float]]) -> np.ndarray:
    size, soft = min(len(plain), len(again)), int(0.5 * RATE)
    plain, again = plain[:size], again[:size]
    share = np.zeros(size)
    for begin, end in windows:
        share[max(int(begin * RATE), 0) : int(end * RATE)] = 1
    fade = np.hanning(2 * soft + 1)
    share = np.clip(signal.fftconvolve(share, fade / fade.sum(), mode="same"), 0, 1)[:, None]
    inside = share[:, 0] > 0.9
    out = plain * (1 - share) + again * loud(plain[inside]) / loud(again[inside]) * share
    return out / np.abs(out).max() * 0.89


def main() -> None:
    tracks = [track for track in json.loads((HERE / "tracks.json").read_text(encoding="utf-8"))["tracks"] if "calls" in track]
    wanted = sys.argv[1:]
    jobs, work = [], []
    for track in tracks:
        name = f"dh-{track['id']}-{track['use']}"
        target = MUSIC / "takes" / f"{name}.flac"
        if track["id"] not in wanted if wanted else target.exists():
            continue
        mixture, windows = mix(track)
        source, again = MUSIC / "mixed" / f"{name}.wav", MUSIC / "again" / f"{name}.flac"
        source.parent.mkdir(parents=True, exist_ok=True)
        sf.write(source, mixture, RATE, subtype="PCM_24")
        about = {key: track[key] for key in ("caption", "bpm", "key", "time")}
        jobs.append({"name": name, "source": str(source), "target": str(again), "hold": track["calls"]["hold"], "seconds": round(len(mixture) / RATE, 2), "seed": SEED} | about)
        work.append((target, mixture, windows, again, track["calls"].get("whole", False)))
        print(name, "calls at", ", ".join(f"{begin + 0.25:.1f} s" for begin, _ in windows), flush=True)
    if not jobs:
        return
    order = MUSIC / "again.json"
    order.write_text(json.dumps(jobs, ensure_ascii=False), encoding="utf-8")
    subprocess.run([ACE_PYTHON, str(HERE / "compose.py"), "again", str(order)], check=True)
    for target, mixture, windows, again, whole in work:
        sf.write(target, read(again) if whole else join(mixture, read(again), windows), RATE, subtype="PCM_24")
        print(target.name, "is ready", flush=True)


if __name__ == "__main__":
    main()

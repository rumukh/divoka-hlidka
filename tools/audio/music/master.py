"""Turns the chosen takes into finished tracks: a loop without a seam, one loudness, MP3.

    python tools\\audio\\music\\master.py [id ...]

tracks.json says for each track which take to `use` and roughly where the loop lies (`loop`:
start and end in seconds, at bars that sound alike; see analyse.py). `then` continues with another
take from a common chord on. `tune` plays a take so many semitones higher or lower, like a tape that
runs faster or slower: for a key that goes better with the effects. `entrances` is for a take that
never repeats itself: start and end are two entrances after a breath. `flip`: in some takes one channel
is upside down above so many Hz (0: everywhere; analyse.py says so). On one loudspeaker the two would
cancel each other, so it is turned over. `bars`: so many bars long is the loop of a take whose beat runs
like a clock; then the end follows from the tempo, also where nothing repeats literally. This script

1. aligns both places to the exact sample by comparing their rhythm and waveform,
2. blends the last moments before the end into the music that leads to the start, and repeats the
   start after the end, so that jumping back is inaudible with and without a crossfade,
3. sets -18 LUFS and at most -1.5 dBTP and writes public/audio/music/<id>.mp3,
4. measures the finished file and stores loop points and measurements in finished.json.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
import soxr
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from analyse import beats_in_bar, tempo_of, upright  # noqa: E402
from synth import integrated, level_to, true_peak  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
TAKES = ROOT / ".captures" / "audio" / "music" / "takes"
OUT = ROOT / "public" / "audio" / "music"
HERE = Path(__file__).parent
RATE = 44100
LOUDNESS, CEILING = -18.0, -1.5
BLEND, TAIL = 0.45, 1.2


def load(path: Path, speed: float = 1.0) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "pipe:1"],
        capture_output=True, check=True,
    ).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    return x if speed == 1 else soxr.resample(x, RATE * speed, RATE, "VHQ")


def pulse(onset: np.ndarray, begin: int, beats: int, period: float) -> float:
    """Where within one beat the attacks fall, seen over several beats from `begin` on."""
    phases = np.arange(0, period)
    grid = begin + phases[:, None] + period * np.arange(beats)[None, :]
    grid = np.clip(np.round(grid).astype(int), 0, len(onset) - 1)
    return float(np.argmax(librosa.util.localmax(onset)[grid].sum(axis=1) * 1e-6 + onset[grid].sum(axis=1)))


def align(x: np.ndarray, start: float, end: float, bpm: float, play: float = 0.12) -> tuple[int, int, dict]:
    """Moves the end, `play` seconds at most, so that the rhythm around it runs exactly like the rhythm around the start."""
    mono = x.mean(axis=1).astype(np.float32)
    hop = 64
    onset = librosa.onset.onset_strength(y=mono, sr=RATE, hop_length=hop, n_fft=1024, aggregate=np.median)
    half, reach = int(3.5 * RATE / hop), int(play * RATE / hop)
    a = int(start * RATE / hop)
    b = int(end * RATE / hop)
    left = min(half, a)
    pattern = onset[a - left : a + half]
    pattern = pattern - pattern.mean()
    scores = []
    for shift in range(-reach, reach + 1):
        other = onset[b + shift - left : b + shift + half]
        other = other - other.mean()
        scores.append(float((pattern * other).sum() / (np.linalg.norm(pattern) * np.linalg.norm(other) + 1e-9)))
    shift = int(np.argmax(scores)) - reach
    if max(scores) < 0.3 and play > 0.05:
        # Nothing repeats literally: let the beat run on instead.
        period = 60 / bpm * RATE / hop
        soft = np.convolve(onset, np.hanning(13), mode="same")
        after = pulse(soft, a, 8, period)
        before = pulse(soft, int(round(b - 8 * period)), 8, period)
        shift = int(round((before - after + period / 2) % period - period / 2))
    first, last = a * hop, (b + shift) * hop
    # Where the performance really repeats, even the waveforms agree: use them for the last step.
    smooth = signal.sosfiltfilt(signal.butter(2, [60, 1500], "band", fs=RATE, output="sos"), x.mean(axis=1))
    size, fine = int(0.25 * RATE), int(0.006 * RATE)
    piece = smooth[first : first + size]
    waves = [
        float((piece * smooth[last + k : last + k + size]).sum() / (np.linalg.norm(piece) * np.linalg.norm(smooth[last + k : last + k + size]) + 1e-9))
        for k in range(-fine, fine + 1)
    ]
    wave = max(waves)
    if wave > 0.5:
        last += int(np.argmax(waves)) - fine
    return first, last, {"rhythm": round(max(scores), 3), "waveform": round(wave, 3), "moved_ms": round(1000 * (last / RATE - end), 1)}


def to_attack(x: np.ndarray, seconds: float) -> float:
    """A few milliseconds before the strongest attack close to the given beat."""
    mono = x.mean(axis=1).astype(np.float32)
    reach = int(0.08 * RATE)
    left = max(int(seconds * RATE) - reach, 0)
    onset = librosa.onset.onset_strength(y=mono[left : left + 2 * reach], sr=RATE, hop_length=32, n_fft=1024, n_mels=40)
    return (left + max(int(np.argmax(onset)) * 32 - int(0.012 * RATE), 0)) / RATE


def join(x: np.ndarray, other: np.ndarray, at: float, start: float, gain: float) -> np.ndarray:
    """Lands on a chord of another take: both attacks fall together, then the first take fades."""
    a, b = int(to_attack(x, at) * RATE), int(to_attack(other, start) * RATE)
    rest = other[b:] * 10 ** (gain / 20)
    rest[: int(0.006 * RATE)] *= np.linspace(0, 1, int(0.006 * RATE))[:, None]
    size = int(0.3 * RATE)
    out = np.concatenate([x[:a], rest])
    out[a : a + size] += x[a : a + size] * (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, size)))[:, None]
    return out


def seamless(x: np.ndarray, first: int, last: int) -> np.ndarray:
    size, tail = min(int(BLEND * RATE), first), int(TAIL * RATE)
    leaving, arriving = x[last - size : last], x[first - size : first]
    likeness = float((leaving * arriving).sum() / (np.linalg.norm(leaving) * np.linalg.norm(arriving) + 1e-9))
    fade = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, size))[:, None]
    # Keeps the loudness of the blend constant whether the two sides are alike or not.
    power = np.sqrt(fade**2 + (1 - fade) ** 2 + 2 * max(likeness, 0) * fade * (1 - fade))
    blend = (leaving * (1 - fade) + arriving * fade) / power
    out = np.concatenate([x[: last - size], blend, x[first : first + tail]])
    out[-int(0.05 * RATE) :] *= np.linspace(1, 0, int(0.05 * RATE))[:, None]
    return out


def seam_quality(y: np.ndarray, start: float, end: float) -> dict:
    """The decoded file, played over the jump: the step must not stand out from the music."""
    a, b = int(start * RATE), int(end * RATE)
    played = np.concatenate([y[b - RATE : b], y[a : a + RATE]]).mean(axis=1)
    flux = librosa.onset.onset_strength(y=played.astype(np.float32), sr=RATE, hop_length=128, n_fft=512)
    middle = len(flux) // 2
    step = np.abs(np.diff(played))
    same = float((y[b : b + RATE // 2] * y[a : a + RATE // 2]).sum() / (np.linalg.norm(y[b : b + RATE // 2]) * np.linalg.norm(y[a : a + RATE // 2]) + 1e-9))
    return {
        "flux_rank": round(float((flux < flux[middle - 2 : middle + 3].max()).mean()), 2),
        "step_ratio": round(float(step[RATE - 3 : RATE + 3].max() / (np.percentile(step, 99) + 1e-9)), 2),
        "tail_match": round(same, 4),
    }


def finish_track(track: dict) -> dict:
    speed = 2 ** (track.get("tune", 0) / 12)
    x = load(TAKES / f"dh-{track['id']}-{track['use']}.flac", speed)
    if "flip" in track:
        x = upright(x, track["flip"])
    if "then" in track:
        then = track["then"]
        x = join(x, load(TAKES / f"dh-{track['id']}-{then['use']}.flac"), then["at"], then["from"], then["gain"])
    begin = int(track.get("begin", 0) / speed * RATE)
    tempo = tempo_of(x.mean(axis=1), track["bpm"] * speed)
    report: dict = {"take": track["use"]}
    if "loop" in track:
        start, end = (seconds / speed for seconds in track["loop"])
        if track.get("entrances"):
            first, last = (int(to_attack(x, seconds) * RATE) for seconds in (start, end))
        elif "bars" in track:
            start = to_attack(x, start)
            first, last, report["match"] = align(x, start, start + track["bars"] * beats_in_bar(track) * 60 / tempo, tempo, 0.015)
        else:
            first, last, report["match"] = align(x, to_attack(x, start), end, tempo)
        y = seamless(x, first, last)[begin:]
        first, last = first - begin, last - begin
        body = y[first:last]
    else:
        stop = int(track.get("end", len(x) / RATE) * RATE)
        y = x[begin:stop].copy()
        fade = int(track.get("fade", 0.5) * RATE)
        y[-fade:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fade)))[:, None]
        first = last = 0
        body = y
    ramp = int(track.get("rise", 0.01) * RATE)
    y[:ramp] *= np.linspace(0, 1, ramp)[:, None]
    # The loop decides the level, not the intro.
    gain = LOUDNESS - integrated(body, RATE)
    y = level_to(y * 10 ** (gain / 20), integrated(y, RATE) + gain, CEILING - 0.3)
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f"{track['id']}.mp3"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0",
         "-c:a", "libmp3lame", "-q:a", str(track.get("quality", 4)), "-metadata", f"title=Divoká hlídka: {track['id']}", str(target)],
        input=y.astype(np.float32).tobytes(), check=True,
    )
    z = load(target)
    start, end = first / RATE, last / RATE
    beats = beats_in_bar(track)
    bars = round((end - start) * tempo / 60 / beats) if last else 0
    report |= {
        "loopStart": round(start, 4), "loopEnd": round(end, 4), "duration": round(len(z) / RATE, 3),
        # The performance is a little off the tempo that was asked for; the loop knows the real one.
        "bpm": round(60 * beats * bars / (end - start), 2) if last else round(tempo, 2), "bars": bars,
        "lufs": round(integrated(z[first:last] if last else z, RATE), 2), "peak_dbtp": round(true_peak(z), 2),
        "bytes": target.stat().st_size, "kbps": round(target.stat().st_size * 8 / (len(z) / RATE) / 1000),
        "offset_samples": len(z) - len(y),
    }
    if last:
        report["seam"] = seam_quality(z, start, end)
    return report


def main() -> None:
    config = json.loads((HERE / "tracks.json").read_text(encoding="utf-8"))
    store = HERE / "finished.json"
    finished = json.loads(store.read_text(encoding="utf-8")) if store.exists() else {}
    for track in config["tracks"]:
        if "use" not in track or (sys.argv[1:] and track["id"] not in sys.argv[1:]):
            continue
        finished[track["id"]] = finish_track(track)
        print(track["id"], json.dumps(finished[track["id"]]), flush=True)
        store.write_text(json.dumps(finished, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"music: {sum(item['bytes'] for item in finished.values()) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()

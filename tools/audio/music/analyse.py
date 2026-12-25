"""Measures the takes: level, dropouts, tempo, steadiness, key, and where a loop could be cut.

    python tools\\audio\\music\\analyse.py [take ...]

Writes one picture per take to .captures/audio/music/analysis and prints a comparison.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import librosa
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from synth import integrated, true_peak  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
WORK = ROOT / ".captures" / "audio" / "music"
CONFIG = {track["id"]: track for track in json.loads((Path(__file__).parent / "tracks.json").read_text(encoding="utf-8"))["tracks"]}
RATE, HOP = 44100, 512
KEYS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]


def load(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "pipe:1"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def tempo_of(mono: np.ndarray, bpm: float) -> float:
    """The real tempo near the one that was asked for: how well the music repeats after 4 to 128 beats."""
    hop = 128
    onset = librosa.onset.onset_strength(y=mono.astype(np.float32), sr=RATE, hop_length=hop, n_fft=1024)
    onset = onset - onset.mean()
    size = len(onset)
    match = np.fft.irfft(np.abs(np.fft.rfft(onset, 2 * size)) ** 2)[:size] / np.arange(size, 0, -1)
    beats = np.arange(4, 129, 4)
    beats = beats[beats * 60 / bpm * RATE / hop < size * 0.8]
    tempi = np.arange(bpm * 0.975, bpm * 1.025, 0.02)
    return float(max(tempi, key=lambda t: np.interp(beats * 60 / t * RATE / hop, np.arange(size), match).mean()))


def beats_of(mono: np.ndarray, bpm: float) -> tuple[np.ndarray, np.ndarray, float]:
    """Beat times that follow the performance, the onset curve, and the measured tempo."""
    onset = librosa.onset.onset_strength(y=mono.astype(np.float32), sr=RATE, hop_length=HOP, aggregate=np.median)
    tempo = tempo_of(mono, bpm)
    _, frames = librosa.beat.beat_track(onset_envelope=onset, sr=RATE, hop_length=HOP, start_bpm=tempo, tightness=400, trim=False)
    return librosa.frames_to_time(frames, sr=RATE, hop_length=HOP), onset, tempo


def key_of(chroma: np.ndarray) -> str:
    major = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
    minor = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
    profile = chroma.mean(axis=1)
    scores = [(np.corrcoef(np.roll(shape, root), profile)[0, 1], KEYS[root] + name) for root in range(12) for shape, name in ((major, " major"), (minor, " minor"))]
    first, second = sorted(scores, reverse=True)[:2]
    return f"{first[1]} ({first[0]:.2f}; {second[1]} {second[0]:.2f})"


def features(mono: np.ndarray, beats: np.ndarray) -> np.ndarray:
    """One column per beat: harmony, timbre and loudness, each scaled to similar weight."""
    frames = librosa.time_to_frames(beats, sr=RATE, hop_length=HOP)
    mono = mono.astype(np.float32)
    chroma = librosa.feature.chroma_cqt(y=mono, sr=RATE, hop_length=HOP)
    timbre = librosa.feature.mfcc(y=mono, sr=RATE, hop_length=HOP, n_mfcc=14)
    parts = []
    for part, weight in ((chroma, 1.0), (timbre, 0.8)):
        synced = librosa.util.sync(part, frames, aggregate=np.mean)
        synced = (synced - synced.mean(axis=1, keepdims=True)) / (synced.std(axis=1, keepdims=True) + 1e-9)
        parts.append(weight * synced / np.sqrt(len(part)))
    return np.concatenate(parts)


def loops(feature: np.ndarray, beats: np.ndarray, bars: tuple[int, int], last: float, context: int = 8) -> list[tuple]:
    """Pairs of beats whose surroundings sound alike: (score, start beat, end beat). Whole bars only."""
    found = []
    total = min(feature.shape[1], len(beats))
    for start in range(2, total):
        for length in range(bars[0], bars[1] + 1, 2):
            end = start + 4 * length
            if end + context >= total or beats[end] > last:
                break
            before = min(context, start)
            a, b = feature[:, start - before : start + context], feature[:, end - before : end + context]
            score = float((a * b).sum() / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))
            found.append((score, start, end))
    return sorted(found, reverse=True)


def analyse(path: Path) -> dict:
    name = path.stem.split("-")[1]
    track = CONFIG[name]
    x = load(path)
    mono = x.mean(axis=1)
    seconds = len(x) / RATE
    level = 20 * np.log10(np.sqrt(ndimage.uniform_filter1d(mono**2, RATE // 5))[:: RATE // 10] + 1e-9)
    beats, onset, tempo = beats_of(mono, track["bpm"])
    gaps = np.diff(beats)
    steady = float(np.std(gaps[2:-2]) / np.mean(gaps[2:-2])) if len(gaps) > 8 else 1.0
    chroma = librosa.feature.chroma_cqt(y=mono.astype(np.float32), sr=RATE, hop_length=HOP * 4)
    loud = np.flatnonzero(level > level.max() - 45)
    inner = level[loud[0] + 5 : loud[-1] - 20]
    result = {
        "take": path.stem, "seconds": seconds, "lufs": integrated(x, RATE), "peak": true_peak(x),
        "tempo": tempo, "nominal": track["bpm"], "steady": steady, "key": key_of(chroma),
        "lowest": float(inner.min() - np.median(inner)), "range": float(np.percentile(inner, 95) - np.percentile(inner, 10)),
        "ends": loud[-1] / 10, "width": float(np.std(x[:, 0] - x[:, 1]) / (np.std(x[:, 0] + x[:, 1]) + 1e-9)),
    }
    figure, axes = plt.subplots(4, 1, figsize=(20, 13), gridspec_kw={"height_ratios": [1, 2.2, 1.2, 1.2]})
    axes[0].plot(np.arange(len(level)) / 10, level, lw=0.8)
    axes[0].set_xlim(0, seconds)
    axes[0].set_ylim(level.max() - 50, level.max() + 3)
    axes[0].set_title(f"{path.stem}: {tempo:.2f} BPM (asked {track['bpm']}), {result['key']}, {result['lufs']:.1f} LUFS", loc="left")
    mel = librosa.power_to_db(librosa.feature.melspectrogram(y=mono.astype(np.float32), sr=RATE, hop_length=HOP * 4, n_mels=160, fmin=35, fmax=16000))
    axes[1].imshow(mel, origin="lower", aspect="auto", cmap="magma", vmax=mel.max(), vmin=mel.max() - 75, extent=(0, seconds, 0, 160))
    axes[1].set_yticks([librosa.hz_to_mel(f) / (librosa.hz_to_mel(16000)) * 160 for f in (100, 200, 500, 1000, 2000, 4000, 8000)], ["100", "200", "500", "1k", "2k", "4k", "8k"])
    axes[2].imshow(chroma, origin="lower", aspect="auto", cmap="viridis", extent=(0, seconds, 0, 12))
    axes[2].set_yticks(np.arange(12) + 0.5, KEYS)
    axes[3].plot(beats[1:], 60 / gaps, ".-", lw=0.6)
    axes[3].set_xlim(0, seconds)
    axes[3].set_ylim(tempo * 0.9, tempo * 1.1)
    if seconds > 60:
        shortest = 14 if seconds < 100 else 30
        for score, start, end in loops(features(mono, beats), beats, (shortest, 66), min(result["ends"] - 4, seconds - 6))[:1]:
            result |= {"loop": [round(float(beats[start]), 2), round(float(beats[end]), 2)], "bars": (end - start) // 4, "score": score}
            for place in (start, end):
                axes[0].axvline(beats[place], color="crimson")
    plt.tight_layout()
    (WORK / "analysis").mkdir(parents=True, exist_ok=True)
    plt.savefig(WORK / "analysis" / f"{path.stem}.png", dpi=55)
    plt.close(figure)
    return result


def main() -> None:
    wanted = sys.argv[1:]
    for path in sorted((WORK / "takes").glob("dh-*.flac")):
        if wanted and not any(word in path.stem for word in wanted):
            continue
        r = analyse(path)
        print(
            f"{r['take']:17} {r['seconds']:5.1f} s  {r['lufs']:5.1f} LUFS  peak {r['peak']:4.1f}  tempo {r['tempo']:6.2f}/{r['nominal']}  wobble {100 * r['steady']:4.1f}%"
            f"  {r['key']:40} lowest {r['lowest']:5.1f} dB  range {r['range']:4.1f} dB  ends {r['ends']:5.1f}  width {r['width']:.2f}"
            + (f"  loop {r['loop']} {r['bars']} bars, score {r['score']:.2f}" if "loop" in r else ""),
            flush=True,
        )


if __name__ == "__main__":
    main()

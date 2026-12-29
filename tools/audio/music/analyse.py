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
from scipy import ndimage, signal

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from synth import integrated, true_peak  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
WORK = ROOT / ".captures" / "audio" / "music"
CONFIG = {track["id"]: track for track in json.loads((Path(__file__).parent / "tracks.json").read_text(encoding="utf-8"))["tracks"]}
RATE, HOP = 44100, 512
KEYS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
# How long the loop of a track should be, in seconds. The files stay small enough for a slow line.
SHORTEST, LONGEST = 100.0, 134.0


def beats_in_bar(track: dict) -> int:
    return int(track["time"].split("/")[0])


def load(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(RATE), "pipe:1"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def upright(x: np.ndarray, corner: float) -> np.ndarray:
    """Turns the right channel over above `corner` Hz (0: everywhere), with an all-pass that leaves the bass as it is."""
    if not corner:
        return x * (1, -1)
    a = (np.tan(np.pi * corner / RATE) - 1) / (np.tan(np.pi * corner / RATE) + 1)
    return np.stack([x[:, 0], signal.lfilter([a, 1], [1, a], x[:, 1])], axis=1)


def alone(x: np.ndarray) -> float:
    """What a single loudspeaker leaves of the music, in dB: 0 is all, -3 is normal for a wide recording."""
    return float(10 * np.log10((x.mean(axis=1) ** 2).mean() / ((x**2).mean() + 1e-12) + 1e-9))


def upside_down(x: np.ndarray) -> int | None:
    """Some takes have one channel upside down: from which frequency on? (`flip` in tracks.json)"""
    best, corner = max((alone(upright(x, corner)), corner) for corner in (0, 100, 150, 200, 280, 400, 600))
    return corner if best > alone(x) + 0.8 else None


def tempo_of(mono: np.ndarray, bpm: float) -> float:
    """The real tempo near the one that was asked for: how well the music repeats after 4 to 128 beats."""
    hop = 128
    onset = librosa.onset.onset_strength(y=mono.astype(np.float32), sr=RATE, hop_length=hop, n_fft=1024)
    onset = onset - onset.mean()
    size = len(onset)
    match = np.fft.irfft(np.abs(np.fft.rfft(onset, 2 * size)) ** 2)[:size] / np.arange(size, 0, -1)
    beats = np.arange(4, 129, 4)
    beats = beats[beats * 60 / bpm * RATE / hop < size * 0.8]

    def best(tempi: np.ndarray) -> float:
        return float(max(tempi, key=lambda t: np.interp(beats * 60 / t * RATE / hop, np.arange(size), match).mean()))

    # Fast pieces may be up to 7 % off what was ordered.
    rough = best(np.arange(bpm * 0.93, bpm * 1.07, 0.05))
    return best(np.arange(rough - 0.2, rough + 0.2, 0.01))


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


def downbeat(mono: np.ndarray, beats: np.ndarray, bar: int) -> int:
    """Which of the first beats is a "one": there the bass moves and the harmony changes."""
    deep = librosa.onset.onset_strength(y=mono.astype(np.float32), sr=RATE, hop_length=HOP, fmax=180, n_mels=12)
    chroma = librosa.feature.chroma_cqt(y=mono.astype(np.float32), sr=RATE, hop_length=HOP)
    frames = librosa.time_to_frames(beats, sr=RATE, hop_length=HOP)
    # The first column is what comes before the first beat, unless the music begins with it.
    synced = librosa.util.sync(chroma, frames, aggregate=np.mean)
    change = np.linalg.norm(np.diff(synced, axis=1), axis=0)
    change = np.concatenate([np.zeros(int(frames[0] == 0)), change, np.zeros(2)])[: len(frames)]
    hit = np.array([deep[max(f - 2, 0) : f + 3].max() for f in np.minimum(frames, len(deep) - 1)])
    weight = hit / (hit.mean() + 1e-9) + change / (change.mean() + 1e-9)
    return int(np.argmax([weight[phase::bar].mean() for phase in range(bar)]))


def loops(feature: np.ndarray, beats: np.ndarray, bars: tuple[int, int], last: float, bar: int = 4, first: int = 0) -> list[tuple]:
    """Pairs of beats between which the music can jump: (score, start beat, end beat). What leads to the
    end should sound like what leads to the start, for there the listener is handed over; what follows
    counts less. Only phrases of four bars, better of eight, and only from a "one" on."""

    def alike(a: np.ndarray, b: np.ndarray) -> float:
        return float((a * b).sum() / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))

    found = []
    context = 2 * bar
    total = min(feature.shape[1], len(beats))
    for start in range(first + bar, total, bar):
        for length in range(-(-bars[0] // 4) * 4, bars[1] + 1, 4):
            end = start + bar * length
            if end + context >= total or beats[end] > last:
                break
            before = min(context, start)
            lead = alike(feature[:, start - before : start], feature[:, end - before : end])
            follow = alike(feature[:, start : start + context], feature[:, end : end + context])
            found.append((0.6 * lead + 0.4 * follow + (0.04 if length % 8 == 0 else 0), start, end))
    return sorted(found, reverse=True)


def analyse(path: Path) -> dict:
    name = path.stem.split("-")[1]
    track = CONFIG[name]
    x = load(path)
    single, flip = alone(x), upside_down(x)
    if flip is not None:
        x = upright(x, flip)
    mono = x.mean(axis=1)
    seconds = len(x) / RATE
    level = 20 * np.log10(np.sqrt(ndimage.uniform_filter1d(mono**2, RATE // 5))[:: RATE // 10] + 1e-9)
    beats, onset, tempo = beats_of(mono, track["bpm"])
    gaps = np.diff(beats)
    steady = float(np.std(gaps[2:-2]) / np.mean(gaps[2:-2])) if len(gaps) > 8 else 1.0
    chroma = librosa.feature.chroma_cqt(y=mono.astype(np.float32), sr=RATE, hop_length=HOP * 4)
    # Notes that rub against the pentatonic scale of the effects: C#, D# and G#.
    share = chroma.mean(axis=1) / chroma.mean(axis=1).sum()
    loud = np.flatnonzero(level > level.max() - 45)
    inner = level[loud[0] + 5 : loud[-1] - 20]
    result = {
        "take": path.stem, "seconds": seconds, "lufs": integrated(x, RATE), "peak": true_peak(x),
        "tempo": tempo, "nominal": track["bpm"], "steady": steady, "key": key_of(chroma),
        "lowest": float(inner.min() - np.median(inner)), "range": float(np.percentile(inner, 95) - np.percentile(inner, 10)),
        "foreign": float(share[[1, 3, 8]].sum()), "ends": loud[-1] / 10, "width": float(np.std(x[:, 0] - x[:, 1]) / (np.std(x[:, 0] + x[:, 1]) + 1e-9)),
        "alone": single, "flip": flip,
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
        bar = beats_in_bar(track)
        length = 60 * bar / tempo
        found = loops(features(mono, beats), beats, (round(SHORTEST / length), round(LONGEST / length)), min(result["ends"] - 4, seconds - 6), bar, downbeat(mono, beats, bar))
        # The best ones that are really different.
        result["loops"] = []
        for score, start, end in found:
            if all(abs(beats[start] - other[0]) + abs(beats[end] - other[1]) > 2 for other in result["loops"]):
                result["loops"].append([round(float(beats[start]), 2), round(float(beats[end]), 2), (end - start) // bar, round(score, 2)])
            if len(result["loops"]) == 4:
                break
        for start, end, _, _ in result["loops"][:1]:
            for place in (start, end):
                axes[0].axvline(place, color="crimson")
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
            f"  {r['key']:40} foreign {100 * r['foreign']:2.0f}%  lowest {r['lowest']:5.1f} dB  range {r['range']:4.1f} dB  ends {r['ends']:5.1f}  width {r['width']:.2f}"
            + (f"  alone {r['alone']:.1f} dB, better with flip {r['flip']}" if r["flip"] is not None else "")
            + "".join(f"\n{'':19}loop {start:6.2f} to {end:6.2f}: {end - start:5.1f} s, {bars} bars, likeness {score:.2f}" for start, end, bars, score in r.get("loops", [])),
            flush=True,
        )


if __name__ == "__main__":
    main()

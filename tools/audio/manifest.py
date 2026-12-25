"""Writes src/audio/manifest.json from the files in public/audio and checks the whole pack.

    python tools\\audio\\manifest.py

Everything is measured on the files as they are delivered: durations, loudness, peaks, sizes.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np

from loops import LOOPS, LEAD
from sfx import EFFECTS
from synth import db, integrated, loudness, true_peak
from voices import load_lines

ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / "public" / "audio"
RATE = 44100
MUSIC_LIMIT, REST_LIMIT = 14.0, 9.0

# Level of each track in the game. All files have the same loudness; under speech less is more.
MUSIC_GAIN = {"title": 0.8, "cave": 0.7, "pond": 0.7, "town": 0.7, "boss": 0.75, "victory": 0.9, "story": 0.55}


def decode(path: Path) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(RATE), "pipe:1"],
        capture_output=True, check=True,
    ).stdout
    channels = int(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=channels", "-of", "csv=p=0", str(path)],
        capture_output=True, check=True, text=True,
    ).stdout.strip().split()[0])
    return np.frombuffer(raw, np.float32).reshape(-1, channels).astype(np.float64)


def main() -> None:
    problems: list[str] = []
    table: list[str] = []

    def measure(path: Path, kind: str) -> tuple[np.ndarray, float]:
        x = decode(path)
        peak = true_peak(x)
        if np.isnan(x).any() or np.abs(x).max() < 0.05:
            problems.append(f"{path.name}: silent or broken")
        if np.abs(x).max() >= 0.999:
            problems.append(f"{path.name}: clips")
        level = loudness(x) if kind == "sfx" else integrated(x)
        table.append(f"{path.relative_to(AUDIO).as_posix():28} {len(x) / RATE:7.2f} s  {path.stat().st_size / 1000:7.0f} kB  {level:6.1f} LUFS  {peak:5.1f} dBTP")
        return x, level

    music = {}
    finished = json.loads((ROOT / "tools/audio/music/finished.json").read_text(encoding="utf-8"))
    for name in MUSIC_GAIN:
        path = AUDIO / "music" / f"{name}.mp3"
        if name not in finished or not path.exists():
            problems.append(f"music {name} is missing")
            continue
        track = finished[name]
        x, _ = measure(path, "music")
        music[name] = {
            "file": f"music/{name}.mp3", "loopStart": track["loopStart"], "loopEnd": track["loopEnd"],
            "bpm": track["bpm"], "gain": MUSIC_GAIN[name], "duration": round(len(x) / RATE, 3),
        }
        if track["loopEnd"] and len(x) / RATE < track["loopEnd"] + 1:
            problems.append(f"music {name}: no music left behind loopEnd for a crossfade")

    loops = {}
    for name, (_, seconds, level, kind) in LOOPS.items():
        path = AUDIO / "loops" / f"{name}.{kind}"
        x, _ = measure(path, "loop")
        start = LEAD if kind == "mp3" else 0.0
        lap = x[int(start * RATE) : int((start + seconds) * RATE)]
        loops[name] = {
            "file": f"loops/{path.name}", "loopStart": start, "loopEnd": round(start + seconds, 4),
            "gain": round(min(db(level - loudness(lap, 3.0)), 1.0), 3),
        }
        if len(x) / RATE < start + seconds - 0.001:
            problems.append(f"loop {name} is shorter than its loop")

    sfx = {}
    for name, (_, level, _, _) in EFFECTS.items():
        name = name.rstrip("_")
        path = AUDIO / "sfx" / f"{name}.wav"
        x, loud = measure(path, "sfx")
        sfx[name] = {"file": f"sfx/{name}.wav", "gain": round(min(db(level - loud), 1.0), 2), "duration": round(len(x) / RATE, 3)}

    voice = {}
    for line in load_lines():
        path = AUDIO / "voice" / f"{line['id']}.mp3"
        if not path.exists():
            problems.append(f"voice {line['id']} is missing")
            continue
        x, level = measure(path, "voice")
        if abs(level + 16) > 0.6:
            problems.append(f"voice {line['id']}: {level:.1f} LUFS")
        voice[line["id"]] = {"file": f"voice/{line['id']}.mp3", "duration": round(len(x) / RATE, 3), "who": line["who"]}

    known = {AUDIO / item["file"] for group in (music, loops, sfx, voice) for item in group.values()}
    for path in AUDIO.rglob("*.*"):
        if path not in known:
            problems.append(f"{path.relative_to(AUDIO).as_posix()} is not in the manifest")
    target = ROOT / "src" / "audio" / "manifest.json"
    target.parent.mkdir(parents=True, exist_ok=True)

    def block(items: dict) -> str:
        rows = [f"    {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}" for key, value in items.items()]
        return "{\n" + ",\n".join(rows) + "\n  }"

    groups = (("music", music), ("loops", loops), ("sfx", sfx), ("voice", voice))
    target.write_text("{\n" + ",\n".join(f'  "{key}": {block(items)}' for key, items in groups) + "\n}\n", encoding="utf-8")
    json.loads(target.read_text(encoding="utf-8"))

    sizes = {key: sum((AUDIO / item["file"]).stat().st_size for item in items.values()) / 1e6 for key, items in groups}
    rest = sum(size for key, size in sizes.items() if key != "music")
    if sizes["music"] > MUSIC_LIMIT:
        problems.append(f"music is {sizes['music']:.2f} MB, more than {MUSIC_LIMIT}")
    if rest > REST_LIMIT:
        problems.append(f"everything else is {rest:.2f} MB, more than {REST_LIMIT}")
    report = ROOT / ".captures" / "audio" / "pack.txt"
    report.write_text("\n".join(table) + "\n", encoding="utf-8")
    print(", ".join(f"{key}: {len(items)} files, {sizes[key]:.2f} MB" for key, items in groups))
    print(f"measurements in {report.relative_to(ROOT)}")
    for problem in problems:
        print("PROBLEM", problem)
    sys.exit(bool(problems))


if __name__ == "__main__":
    main()

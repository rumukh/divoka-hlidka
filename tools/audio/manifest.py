"""Writes src/audio/manifest.json from the files in public/audio and checks the whole pack.

    python tools\audio\manifest.py

Everything is measured on the files as they are delivered: durations, loudness, peaks, sizes.
Measurements of files that did not change are taken from .captures/audio/measured.json.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

# First: the order in which the effects are registered is their order in the manifest.
from sfx import EFFECTS  # isort: skip
from loops import LEAD, LOOPS
from parts import ONLY, VARY
from synth import db, integrated, loudness, true_peak
from voices import load_lines

ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / "public" / "audio"
WORK = ROOT / ".captures" / "audio"
RATE = 44100
# Megabytes. Music and voices are loaded one by one when they are needed, effects at the start or with their place.
MUSIC_LIMIT, EFFECTS_LIMIT, VOICE_LIMIT = 78.0, 24.0, 40.0

# Level of each track in the game. All files have the same loudness; under speech less is more.
MUSIC_GAIN = {
    "title": 0.8, "cave": 0.7, "pond": 0.7, "town": 0.7, "boss": 0.75, "victory": 0.9, "story": 0.55,
    "grove": 0.7, "river": 0.7, "mine": 0.7, "reeds": 0.7, "mill": 0.7, "market": 0.7, "clock": 0.68, "castle": 0.7,
    "isles": 0.7, "thunder": 0.72, "duel": 0.75, "chase": 0.75, "patrol": 0.7,
    "library": 0.7, "ink": 0.7, "paper": 0.7, "den": 0.7,
    # World 2.
    "post_title": 0.78, "oak": 0.7, "brook": 0.7, "crowns": 0.7, "square": 0.7, "roofs": 0.68, "station": 0.7, "snow": 0.68, "cable": 0.7, "aurora": 0.68,
    "camp": 0.7, "lodge": 0.7, "eve": 0.7, "post_chase": 0.74, "post_race": 0.74, "daily": 0.7, "post_story": 0.55, "post_victory": 0.9,
}
# The others go on where they were when they come back soon.
MUSIC_FRESH = {"duel", "chase", "post_chase", "post_race"}


def decode(path: Path) -> np.ndarray:
    """Samples as (n, channels). MP3 goes through ffmpeg, which cuts the run-in of the encoder like a browser."""
    if path.suffix != ".mp3":
        return sf.read(path, dtype="float64", always_2d=True)[0]
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(RATE), "pipe:1"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, sf.info(path).channels).astype(np.float64)


def measure(path: Path) -> dict:
    x = decode(path)
    result = {"seconds": len(x) / RATE, "peak": float(np.abs(x).max()), "true_peak": true_peak(x), "broken": bool(np.isnan(x).any())}
    group = path.parent.name
    if group == "sfx":
        return result | {"level": loudness(x)}
    if group == "loops":
        _, seconds, _, kind = LOOPS[path.stem]
        start = LEAD if kind == "mp3" else 0.0
        result["lap"] = loudness(x[int(start * RATE) : int((start + seconds) * RATE)], 3.0)
    return result | {"level": integrated(x)}


def measure_all(paths: list[Path]) -> dict[Path, dict]:
    store = WORK / "measured.json"
    known = json.loads(store.read_text(encoding="utf-8")) if store.exists() else {}
    keys = {path: f"{path.relative_to(AUDIO).as_posix()} {hashlib.sha1(path.read_bytes()).hexdigest()[:16]}" for path in paths}
    fresh = [path for path in paths if keys[path] not in known]
    with ThreadPoolExecutor(4) as pool:
        for path, result in zip(fresh, pool.map(measure, fresh)):
            known[keys[path]] = result
    known = {key: known[key] for key in keys.values()}
    WORK.mkdir(parents=True, exist_ok=True)
    store.write_text(json.dumps(known), encoding="utf-8")
    return {path: known[key] for path, key in keys.items()}


def write_manifest() -> list[str]:
    """Returns what is wrong with the pack."""
    problems: list[str] = []
    finished = json.loads((ROOT / "tools/audio/music/finished.json").read_text(encoding="utf-8"))
    lines = load_lines()
    wanted = (
        [("music", name, f"music/{name}.mp3") for name in MUSIC_GAIN if name in finished]
        + [("loops", name, f"loops/{name}.{kind}") for name, (_, _, _, kind) in LOOPS.items()]
        + [("sfx", name.rstrip("_"), f"sfx/{name.rstrip('_')}.flac") for name in EFFECTS]
        + [("voice", line["id"], f"voice/{line['id']}.mp3") for line in lines]
    )
    missing = [item for item in wanted if not (AUDIO / item[2]).exists()]
    problems += [f"{group} {name} is missing" for group, name, _ in missing if group != "voice"]
    silent = [name for group, name, _ in missing if group == "voice"]
    if silent:
        problems.append(f"{len(silent)} lines have no voice yet (voices.py makes them): {', '.join(silent[:8])}{' ...' if len(silent) > 8 else ''}")
    wanted = [item for item in wanted if item not in missing]
    measured = measure_all([AUDIO / file for _, _, file in wanted])

    groups: dict[str, dict] = {"music": {}, "loops": {}, "sfx": {}, "voice": {}}
    levels = {name.rstrip("_"): level for name, (_, level, _, _) in EFFECTS.items()}
    who = {line["id"]: line["who"] for line in lines}
    table = []
    for group, name, file in wanted:
        path, m = AUDIO / file, measured[AUDIO / file]
        table.append(f"{file:28} {m['seconds']:7.2f} s  {path.stat().st_size / 1000:7.0f} kB  {m['level']:6.1f} LUFS  {m['true_peak']:5.1f} dBTP")
        if m["broken"] or m["peak"] < 0.05:
            problems.append(f"{file}: silent or broken")
        if m["peak"] >= 0.999:
            problems.append(f"{file}: clips")
        seconds = round(m["seconds"], 3)
        if group == "music":
            track = finished[name]
            entry = {
                "file": file, "loopStart": track["loopStart"], "loopEnd": track["loopEnd"], "bpm": track["bpm"], "bars": track["bars"],
                "gain": MUSIC_GAIN[name], "duration": seconds,
            } | ({"fresh": True} if name in MUSIC_FRESH else {})
            if track["loopEnd"] and m["seconds"] < track["loopEnd"] + 1:
                problems.append(f"{file}: no music left behind loopEnd for a crossfade")
        elif group == "loops":
            _, length, level, kind = LOOPS[name]
            start = LEAD if kind == "mp3" else 0.0
            entry = {"file": file, "loopStart": start, "loopEnd": round(start + length, 4), "gain": round(min(db(level - m["lap"]), 1.0), 3)}
            if m["seconds"] < start + length - 0.001:
                problems.append(f"{file} is shorter than its loop")
        elif group == "sfx":
            entry = {"file": file, "gain": round(min(db(levels[name] - m["level"]), 1.0), 2), "duration": seconds}
            if name in VARY:
                entry["vary"] = VARY[name]
            if name in ONLY:
                entry["only"] = ONLY[name]
        else:
            entry = {"file": file, "duration": seconds, "who": who[name]}
            if abs(m["level"] + 16) > 0.6:
                problems.append(f"{file}: {m['level']:.1f} LUFS")
        groups[group][name] = entry

    known = {AUDIO / file for _, _, file in wanted}
    problems += [f"{path.relative_to(AUDIO).as_posix()} is not in the manifest" for path in AUDIO.rglob("*.*") if path not in known]

    def block(items: dict) -> str:
        rows = [f"    {json.dumps(key)}: {json.dumps(value, ensure_ascii=False)}" for key, value in items.items()]
        return "{\n" + ",\n".join(rows) + "\n  }"

    text = "{\n" + ",\n".join(f'  "{key}": {block(items)}' for key, items in groups.items()) + "\n}\n"
    json.loads(text)
    (ROOT / "src" / "audio" / "manifest.json").write_text(text, encoding="utf-8", newline="\n")

    sizes = {key: sum((AUDIO / item["file"]).stat().st_size for item in items.values()) / 1e6 for key, items in groups.items()}
    for what, size, limit in (("music", sizes["music"], MUSIC_LIMIT), ("effects and loops", sizes["sfx"] + sizes["loops"], EFFECTS_LIMIT), ("voices", sizes["voice"], VOICE_LIMIT)):
        if size > limit:
            problems.append(f"{what}: {size:.2f} MB, more than {limit}")
    report = WORK / "pack.txt"
    report.write_text("\n".join(table) + "\n", encoding="utf-8")
    print(", ".join(f"{key}: {len(items)} files, {sizes[key]:.2f} MB" for key, items in groups.items()))
    print(f"measurements in {report.relative_to(ROOT)}")
    coming = [name for name in MUSIC_GAIN if name not in finished]
    if coming:
        print("music still to come:", ", ".join(coming))
    return problems


def main() -> None:
    problems = write_manifest()
    for problem in problems:
        print("PROBLEM", problem)
    sys.exit(bool(problems))


if __name__ == "__main__":
    main()

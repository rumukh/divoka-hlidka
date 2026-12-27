"""Listening material for people, in .captures/audio: everything at the levels of the manifest.

    python tools\\audio\\demo.py

voice-demo.mp3, sfx-montage.mp3, music-seams.mp3 and scene.mp3, each with a cue list (.txt).
"""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import numpy as np

from manifest import AUDIO, RATE, ROOT, decode
from synth import db, integrated, limit
from voices import load_lines

OUT = ROOT / ".captures" / "audio"
MANIFEST = json.loads((ROOT / "src" / "audio" / "manifest.json").read_text(encoding="utf-8"))
TEXT = {line["id"]: line["cs"] for line in load_lines()}

ABOUT = {
    "dust": "stardust; here climbing the scale with playbackRate", "catch_a": "chomp, pop, squeak", "catch_b": "variant", "catch_c": "variant",
    "dash": "attack dash", "ring": "moon ring", "turbo_on": "turbo starts", "turbo_off": "turbo ends",
    "echo": "sonar", "echo_found": "echo uncovered something", "stun": "dizzy birds", "sting": "stung", "bonk_a": "bump, wood", "bonk_b": "bump, stone",
    "captain_in": "captain's trumpet", "captain_out": "captain deflates", "target": "aim locks on", "correct": "right answer", "correct_big": "right answer, big",
    "wrong": "wrong answer, kind", "light": "moonlight flies up", "star": "a star lights up", "gem": "moonstone", "slowmo_in": "time slows down",
    "slowmo_out": "time speeds up", "hint": "hint", "key": "number key", "key_del": "delete", "lock_ok": "lock opens", "lock_no": "lock stays shut",
    "gate_open": "stone gate", "crystal_break": "crystal breaks", "crystal_fall": "crystal falls", "splash_s": "small splash", "splash_l": "giant catfish",
    "frog_a": "small frog", "frog_b": "big frog", "bell": "church bell", "gear": "clockwork", "thunder_a": "thunder, near", "thunder_b": "thunder, far",
    "lightning": "lightning", "shield_hit": "shield hit", "shield_break": "shield breaks", "boss_hit": "the countess is hit", "swarm_in": "swarm approaches",
    "flap": "wing beat", "flap_big": "big wing beat", "ui_move": "menu: move", "ui_ok": "menu: confirm", "ui_back": "menu: back", "ui_open": "menu: open",
    "coin": "buying", "equip": "putting on", "page": "comic page", "medal_1": "bronze", "medal_2": "silver", "medal_3": "gold", "medal_4": "platinum",
    "count": "score counting", "unlock": "new item",
    "near_a": "a close pass", "near_b": "variant", "near_c": "variant", "pass": "cleanly through an opening", "formation": "a whole swarm caught",
    "gold_start": "a golden mosquito appears", "gold_won": "caught", "gold_lost": "got away", "shot_a": "a drop is spat", "shot_b": "variant", "shot_c": "variant",
    "parry_a": "a drop is knocked away", "parry_b": "variant", "parry_c": "variant", "parry_back": "sent back", "shield_lost": "the shield took it", "shield_back": "a new shield",
    "warn": "something starts to move", "jet_geyser": "geyser", "jet_steam": "steam", "jet_spores": "puffball", "jet_bubbles": "bubbles", "jet_sparks": "firework fountain",
    "jet_smoke": "chimney", "jet_bolt": "small lightning", "jet_gust": "gust", "smash_wood": "boards break", "smash_rock": "rock breaks", "smash_web": "web tears", "smash_glass": "glass breaks",
    "door_open": "a secret door shows itself", "door_enter": "into the passage", "door_leave": "and back", "foe_enter": "a big captain appears", "foe_shoot": "he spits a volley",
    "foe_charge": "he revs up (0.85 s) and charges", "foe_parried": "he is thrown back", "foe_hit": "he is hit", "foe_down": "he is beaten", "race_start": "race: go", "race_won": "race won",
    "race_lost": "race lost", "chase_start": "something comes from behind", "chase_caught": "it caught us", "chase_escaped": "we got away", "badge": "badge", "feat": "feat",
    "join": "a new friend", "album": "a new animal in the album", "learn": "flight school", "resume": "a flight goes on", "mode": "another way to fly",
}


def stereo(x: np.ndarray) -> np.ndarray:
    return np.repeat(x, 2, axis=1) if x.shape[1] == 1 else x


def sound(group: str, name: str, rate: float = 1.0) -> np.ndarray:
    item = MANIFEST[group][name]
    x = stereo(decode(AUDIO / item["file"])) * item.get("gain", 1.0)
    if rate != 1.0:
        at = np.arange(0, len(x) - 1, rate)
        x = np.stack([np.interp(at, np.arange(len(x)), x[:, c]) for c in range(2)], axis=1)
    return x


def looped(group: str, name: str, seconds: float, start: float = 0.0) -> np.ndarray:
    """Plays a loop the way AudioBufferSourceNode does."""
    item, x = MANIFEST[group][name], sound(group, name)
    first, last = int(item["loopStart"] * RATE), int(item["loopEnd"] * RATE)
    index = int(start * RATE) + np.arange(int(seconds * RATE))
    return x[np.where(index < last, index, first + (index - first) % (last - first))]


class Tape:
    def __init__(self) -> None:
        self.parts: list[tuple[float, np.ndarray]] = []
        self.cues: list[str] = []
        self.now = 0.0

    def put(self, x: np.ndarray, at: float) -> None:
        self.parts.append((at, x))

    def add(self, x: np.ndarray, label: str, gap: float) -> None:
        tenths = round(self.now * 10)
        self.cues.append(f"{tenths // 600}:{tenths % 600 / 10:04.1f}  {label}")
        self.put(x, self.now)
        self.now += len(x) / RATE + gap

    def save(self, name: str, gain_db: float = 0.0) -> None:
        out = np.zeros((max(int(at * RATE) + len(x) for at, x in self.parts) + RATE // 2, 2))
        for at, x in self.parts:
            out[int(at * RATE) : int(at * RATE) + len(x)] += x
        out = limit(out * db(gain_db), -1.0)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "pipe:0", "-b:a", "192k", str(OUT / f"{name}.mp3")],
            input=out.astype(np.float32).tobytes(), check=True,
        )
        if self.cues:
            (OUT / f"{name}.txt").write_text("\n".join(self.cues) + "\n", encoding="utf-8")
        print(f"{name}.mp3  {len(out) / RATE:.0f} s  {integrated(out):.1f} LUFS")


def faded(x: np.ndarray, seconds: float = 0.4) -> np.ndarray:
    ramp = np.linspace(0, 1, int(seconds * RATE))[:, None]
    x = x.copy()
    x[: len(ramp)] *= ramp
    x[-len(ramp) :] *= ramp[::-1]
    return x


def voice_demo() -> None:
    tape = Tape()
    for ids in (
        ("intro.1", "l1.echo", "wrong.4", "medal.gold"), ("l1.steer", "l2.fish1", "l1.rings", "praise.3", "l3.bells"),
        ("intro.3", "l4.meet", "l4.hit1", "l4.win"), ("cap.in1", "cap.in2", "cap.ouch3", "cap.ha2", "cap.ouch4"),
        *([name for name, clip in MANIFEST["voice"].items() if clip["who"] == who][:6] for who in ("bodec", "splouch", "kudla", "rezek")),
    ):
        for name in ids:
            tape.add(sound("voice", name), f"{MANIFEST['voice'][name]['who']:9} {name:11} {TEXT[name]}", 0.45)
        tape.now += 0.8
    tape.save("voice-demo")


def sfx_montage() -> None:
    tape = Tape()
    scale = [2 ** (step / 12) for step in (0, 2, 4, 7, 9, 12, 14, 16)]
    for name in MANIFEST["sfx"]:
        label = f"{name:14} {ABOUT.get(name, '')}"
        if name == "dust":
            row = np.zeros((int(1.6 * RATE), 2))
            for index, rate in enumerate(scale):
                x = sound("sfx", name, rate)
                row[int(0.13 * index * RATE) :][: len(x)] += x
            tape.add(row, label, 0.4)
        elif name in ("flap", "ui_move", "count", "key", "gear"):
            x, row = sound("sfx", name), np.zeros((int(1.0 * RATE), 2))
            for index in range(4):
                row[int(0.2 * index * RATE) :][: len(x)] += x[: len(row) - int(0.2 * index * RATE)]
            tape.add(row, label + " (four times)", 0.4)
        elif name.startswith("shot"):
            continue
        else:
            tape.add(sound("sfx", name), label, 0.55)
    row = np.zeros((int(2.2 * RATE), 2))
    for index in range(14):
        x = sound("sfx", f"shot_{'abc'[(index * 2) % 3]}")
        row[int(0.12 * index * RATE) :][: len(x)] += x
    tape.add(row, "shot_a, _b, _c  a spiral of fourteen drops", 0.5)
    for name, item in MANIFEST["loops"].items():
        length = item["loopEnd"] - item["loopStart"]
        tape.add(faded(looped("loops", name, 7.0, item["loopStart"] + max(length - 3.5, 0))) * db(6), f"{name:14} loop, 6 dB louder than in the game; the seam is in the middle", 0.4)
    tape.save("sfx-montage", 4.0)


def seams() -> None:
    tape = Tape()
    for name, item in MANIFEST["music"].items():
        if item["loopEnd"]:
            tape.add(faded(looped("music", name, 14.0, item["loopEnd"] - 7.0)), f"{name:8} jumps from loopEnd to loopStart after 7 seconds", 0.8)
    tape.save("music-seams", 3.0)


def scene() -> None:
    """Forty seconds of level 1: does the voice stay clear, do the effects sit in the music?"""
    tape = Tape()
    music = looped("music", "cave", 44.0)
    quiet = np.ones(len(music))
    speech = ((0.8, "l1.start"), (10.5, "l1.mosquito"), (17.5, "l1.captain"), (27.6, "cap.in2"), (33.4, "praise.3"), (34.0, "cap.ouch1"))
    for at, name in speech:
        length = MANIFEST["voice"][name]["duration"]
        t = np.arange(len(music)) / RATE
        quiet = np.minimum(quiet, 1 - 0.5 * np.clip(np.minimum((t - at + 0.25) / 0.25, (at + length + 0.4 - t) / 0.4), 0, 1))
        tape.put(sound("voice", name), at)
        tape.cues.append(f"0:{at:04.1f}  {MANIFEST['voice'][name]['who']}: {TEXT[name]}")
    tape.put(faded(music * quiet[:, None], 1.0), 0)
    tape.put(faded(looped("loops", "amb_cave", 44.0), 1.0), 0)
    for index in range(14):
        tape.put(sound("sfx", "dust", 2 ** ((0, 2, 4, 7, 9)[index % 5] / 12 + index // 5)), 8.0 + 0.16 * index)
    effects = [(13.6, "catch_a"), (14.1, "catch_c"), (14.5, "catch_b"), (15.2, "ring"), (16.6, "dash"), (17.2, "captain_in"), (25.8, "slowmo_in"), (30.4, "target"), (31.0, "dash"),
               (31.35, "correct"), (31.5, "light"), (32.2, "slowmo_out"), (35.7, "captain_out"), (36.8, "turbo_on"), (41.2, "turbo_off"), (38.6, "catch_a"), (39.1, "catch_b"), (39.5, "catch_c")]
    for at, name in effects:
        tape.put(sound("sfx", name), at)
        tape.cues.append(f"0:{at:04.1f}  {name}")
    tape.put(faded(looped("loops", "turbo_loop", 4.6), 0.3), 37.0)
    tape.cues.sort()
    tape.save("scene")


if __name__ == "__main__":
    voice_demo()
    sfx_montage()
    seams()
    scene()

"""Voice audition: every candidate reads the same difficult Czech lines and is measured.

    python tools\\audio\\audition.py [name-filter]

Prints, best first: how many lines an unbiased recogniser understood word for word, pronunciation
accuracy (mean, worst word), median pitch, pitch movement in semitones and speaking rate. The clips
stay in .captures/audio/voice/audition for listening.
"""

from __future__ import annotations

import io
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

from speech_api import Speech, ssml, to_16k, tokens

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".captures" / "audio" / "voice" / "audition"

# Full of ř, ě, long vowels and consonant clusters.
LINES = [
    "Vítej v Křišťálové jeskyni! Nejdřív si protáhneme křídla. Leť za hvězdným prachem.",
    "Ti v červených helmách štípou! Dej jim výpad, nebo je omrač echem.",
    "Kdo mi to tu rozsvěcí město? Jen počkej, až přiletíš do mého zámku!",
    "To si budu stěžovat hraběnce!",
]

NATIVE = [
    "cs-CZ-VlastaNeural",
    "cs-CZ-AntoninNeural",
    "cs-CZ-Vlasta:DragonLatestNeural",
    "cs-CZ-Harper:MAI-Voice-2.1",
    "cs-CZ-Grant:MAI-Voice-2.1",
    "cs-CZ-Harper:MAI-Voice-2.1-Flash",
    "cs-CZ-Grant:MAI-Voice-2.1-Flash",
]

MULTILINGUAL = [
    "zh-CN-XiaoshuangMultilingualNeural",
    "zh-CN-Xiaoshuang:DragonLatestNeural",
    "zh-CN-XiaoyouMultilingualNeural",
    "en-US-Jelly:DragonHDOmniLatestNeural",
    "en-US-Ava:DragonHDOmniLatestNeural",
    "en-US-Phoebe:DragonHDOmniLatestNeural",
    "en-US-Dana:DragonHDOmniLatestNeural",
    "en-US-Lewis:DragonHDOmniLatestNeural",
    "en-US-Ava:DragonHDLatestNeural",
    "en-US-Emma:DragonHDLatestNeural",
    "en-US-Aria:DragonHDLatestNeural",
    "en-US-Jane:DragonHDLatestNeural",
    "en-US-Bree:DragonHDLatestNeural",
    "en-US-Nova:DragonHDLatestNeural",
    "en-US-Steffan:DragonHDLatestNeural",
    "de-DE-Seraphina:DragonHDLatestNeural",
    "en-US-AvaMultilingualNeural",
    "en-US-EmmaMultilingualNeural",
    "en-US-PhoebeMultilingualNeural",
    "en-US-SerenaMultilingualNeural",
    "en-US-NancyMultilingualNeural",
    "en-US-LolaMultilingualNeural",
    "en-US-CoraMultilingualNeural",
    "en-US-DerekMultilingualNeural",
    "en-US-DavisMultilingualNeural",
    "en-US-ShimmerMultilingualNeuralHD",
    "en-US-FableMultilingualNeuralHD",
    "en-US-NovaMultilingualNeuralHD",
    "de-DE-SeraphinaMultilingualNeural",
    "de-DE-FlorianMultilingualNeural",
    "fr-FR-VivienneMultilingualNeural",
    "it-IT-IsabellaMultilingualNeural",
]


def pitch(samples: np.ndarray, rate: int) -> tuple[float, float]:
    """Median pitch in Hz and its spread in semitones."""
    small = librosa.resample(samples, orig_sr=rate, target_sr=16000)
    f0, _, _ = librosa.pyin(small, fmin=70, fmax=700, sr=16000, frame_length=1024)
    f0 = f0[~np.isnan(f0)]
    if len(f0) < 5:
        return 0.0, 0.0
    middle = float(np.median(f0))
    return middle, float(np.std(12 * np.log2(f0 / middle)))


def audition(speech: Speech, voice: str) -> dict:
    result = {"voice": voice, "exact": 0, "lines": []}
    accuracies, worst, pitches, spreads, rates = [], [], [], [], []
    for index, text in enumerate(LINES):
        path = OUT / f"{re.sub(r'[^A-Za-z0-9.-]+', '_', voice)}-{index}.wav"
        try:
            if not path.exists():
                path.write_bytes(speech.synthesize(ssml(voice, text)))
            samples, rate = sf.read(io.BytesIO(path.read_bytes()), dtype="float32")
            small = to_16k(path)
            heard = speech.transcribe(small)
            scores = speech.assess(small, text)
        except RuntimeError as error:
            result["error"] = str(error)[:160]
            continue
        exact = tokens(heard) == tokens(text)
        result["exact"] += exact
        accuracies.append(scores["accuracy"] or 0)
        worst += [word[1] for word in scores["words"] if word[1] is not None]
        middle, spread = pitch(samples, rate)
        voiced = librosa.effects.split(samples, top_db=35)
        spoken = sum(end - start for start, end in voiced) / rate
        pitches.append(middle)
        spreads.append(spread)
        rates.append(len(re.sub(r"\W", "", text)) / max(spoken, 0.1))
        result["lines"].append(
            {"text": text, "heard": heard, "exact": exact, "accuracy": scores["accuracy"],
             "weak": [word for word in scores["words"] if (word[1] or 0) < 80]}
        )
    if accuracies:
        result |= {
            "accuracy": float(np.mean(accuracies)), "worst": float(min(worst or [0])),
            "pitch": float(np.mean(pitches)), "spread": float(np.mean(spreads)),
            "rate": float(np.mean(rates)),
        }
    return result


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    pattern = sys.argv[1] if len(sys.argv) > 1 else ""
    speech = Speech()
    voices = [voice for voice in NATIVE + MULTILINGUAL if pattern.lower() in voice.lower()]
    with ThreadPoolExecutor(5) as pool:
        results = list(pool.map(lambda voice: audition(speech, voice), voices))
    results.sort(key=lambda item: (-item["exact"], -item.get("accuracy", 0)))
    for item in results:
        if "accuracy" not in item:
            print(f"{item['voice']:42} {item.get('error')}")
            continue
        print(
            f"{item['voice']:42} {item['exact']}/{len(LINES)}  acc {item['accuracy']:5.1f}"
            f"  worst {item['worst']:4.0f}  {item['pitch']:4.0f} Hz  ±{item['spread']:3.1f} st"
            f"  {item['rate']:4.1f} letters/s"
        )
    (OUT / "report.json").write_text(
        json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8"
    )


if __name__ == "__main__":
    main()

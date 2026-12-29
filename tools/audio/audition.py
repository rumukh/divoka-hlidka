"""Voice audition: every candidate reads the same Czech lines and is measured.

    python tools\audio\audition.py [name-filter]      who can speak Czech at all?
    python tools\audio\audition.py --part bodec       who suits this character? (see PARTS)

Prints, best first: how many lines an unbiased recogniser understood (the same words or the same
sounds), pronunciation accuracy (mean, worst word), median pitch, pitch movement in semitones,
harmonicity (low = rough voice) and speaking rate. The clips stay in .captures/audio/voice/audition
for listening.
"""

from __future__ import annotations

import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.sax.saxutils import escape

import numpy as np
import parselmouth
import soundfile as sf

from audition_post import PARTS_POST
from speech_api import Speech, ssml
from synth import db, follow
from voices import judge, melody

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

# Lines and acting styles for single characters. Only the DragonHDOmni voices can act.
OMNI, OMNI2 = "DragonHDOmniLatestNeural", "DragonHDOmniV2Neural"
PARTS = {
    "bodec": {
        "styles": ["annoyed", "angry"],
        "lines": [
            "Kdo mi to tu lítá? Tady se nelítá, tady se maká!",
            "Tak. Tohle je ten větší krumpáč. A teď se ukaž!",
            "Au! Moje helma! Tu mi koupila maminka! Vozíky, na ně!",
            "Dávám výpověď! Slyšíte? Výpověď!",
        ],
        "voices": [
            f"en-US-Andrew:{OMNI}", f"en-US-Andrew:{OMNI2}", f"en-US-Brian:{OMNI}", f"en-US-Brian:{OMNI2}", f"en-US-Caleb:{OMNI}",
            f"en-US-Lewis:{OMNI}", f"zh-CN-Yunqi:{OMNI}", f"en-AU-William:{OMNI2}", "en-US-Davis:DragonHDLatestNeural", "en-US-Adam:DragonHDLatestNeural",
            "ur-PK-Ghalib:DragonLatestNeural", "en-US-OnyxMultilingualNeuralHD", "cs-CZ-Grant:MAI-Voice-2.1", "cs-CZ-AntoninNeural",
        ],
    },
    "splouch": {
        "styles": ["excited", "joking"],
        "lines": [
            "Blub, blub! Kapitán Šplouch! Potápěč, rybář a nejhezčí knír pod vodou!",
            "Víš, že kapr nemluví? Nikdy! A já nevydržím mlčet ani minutu! Blub!",
            "Au! V přilbě mi zvoní jako ve zvonici!",
            "Kde mám kruh? Já přece neumím plavat!",
        ],
        "voices": [
            f"en-US-Brian:{OMNI}", f"en-US-Brian:{OMNI2}", f"en-US-Andrew:{OMNI}", f"en-US-Goldenspark:{OMNI}", f"en-US-Caleb:{OMNI}", f"zh-CN-Yunqi:{OMNI}",
            "en-US-Tyler:DragonHDV3Neural", "en-US-Jimmie:DragonHDLatestNeural", "en-US-Steffan:DragonHDLatestNeural", "en-US-FableMultilingualNeuralHD",
        ],
    },
    "kudla": {
        "styles": ["proud", "defiant"],
        "lines": [
            "Já jsem Kudla, rytíř statný, kdo se bojí, ten je... špatný!",
            "Moje nové brnění! Víš, jak dlouho jsem ho leštil?",
            "Stůj, netopýře! Mé kopí je dlouhé jako večeře!",
            "Vzdávám se! Ale krásně! Všimli jste si, jak krásně?",
        ],
        "voices": [
            f"en-US-Andrew:{OMNI}", f"en-US-Andrew:{OMNI2}", f"en-US-Brian:{OMNI}", f"en-US-Caleb:{OMNI}", f"en-US-Lewis:{OMNI}", f"zh-CN-Yunqi:{OMNI}", f"en-AU-William:{OMNI2}",
            "en-US-Steffan:DragonHDLatestNeural", "en-GB-Ollie:DragonHDLatestNeural", "en-US-FableMultilingualNeuralHD", "cs-CZ-Grant:MAI-Voice-2.1",
        ],
    },
    "kanka": {
        "styles": ["joking", "cheerful"],
        "lines": [
            "Já jsem kapitán Kaňka! Nejkulatější kapitán na světě! Hik!",
            "Písmenka? Samé háčky a čárky! Kaňka, to je krása!",
            "Kdo mi chodí do spíže? Modrý, černý, fialový… Hik! Nechybí tu něco?",
            "Dost! Vzdávám se! Já totiž… já neumím číst. Hik.",
        ],
        "voices": [
            f"en-US-Brian:{OMNI2}", f"en-US-Andrew:{OMNI}", f"en-US-Caleb:{OMNI}", f"en-US-Lewis:{OMNI}", f"zh-CN-Yunqi:{OMNI}", f"en-AU-William:{OMNI2}", f"en-US-Davis:{OMNI}", f"en-US-Adam:{OMNI}",
            "en-US-Adam:DragonHDLatestNeural", "en-US-Davis:DragonHDLatestNeural", "en-US-Jimmie:DragonHDLatestNeural", "en-US-OnyxMultilingualNeuralHD", "cs-CZ-AntoninNeural", "cs-CZ-Grant:MAI-Voice-2.1",
        ],
    },
    "rezek": {
        "styles": ["joking", "excited"],
        "lines": [
            "Čau! Já jsem Rezek. Nejrychlejší netopýr v celém kraji. A skromný taky!",
            "Kdo bude u hradu druhý, ten leští zvony!",
            "Ty jo! Tohle bylo fakt rychlé!",
            "No tak, přidej! Nebo mi tady usneš!",
        ],
        "voices": [
            f"en-US-Goldenspark:{OMNI}", f"en-US-Jelly:{OMNI}", f"en-US-Phoebe:{OMNI}", f"en-US-Emma:{OMNI}", f"en-US-Brian:{OMNI}", f"en-US-Andrew:{OMNI}",
            "en-US-Tyler:DragonHDV3Neural", "en-US-Jimmie:DragonHDLatestNeural", "zh-CN-XiaoshuangMultilingualNeural",
        ],
    },
}
# The candidates for World 2 bring their own styles.
PARTS |= PARTS_POST


def roughness(samples: np.ndarray, rate: int) -> float:
    """Harmonics to noise ratio in dB: above 15 is a clear voice, below 8 a gravelly one."""
    values = parselmouth.Sound(samples, rate).to_harmonicity_cc().values
    values = values[values > -100]
    return float(values.mean()) if len(values) else 0.0


def audition(speech: Speech, voice: str, style: str | None, lines: list[str]) -> dict:
    name = f"{voice}/{style}" if style else voice
    result = {"voice": name, "understood": 0, "lines": []}
    accuracies, worst, pitches, spreads, rough, rates = [], [], [], [], [], []
    for text in lines:
        path = OUT / f"{re.sub(r'[^A-Za-z0-9.-]+', '_', name)}-{re.sub(r'[^a-z]+', '', text.lower())[:24]}.wav"
        body = f'<mstts:express-as style="{style}">{escape(text)}</mstts:express-as>' if style else escape(text)
        try:
            if not path.exists():
                path.write_bytes(speech.synthesize(ssml(voice, body)))
            verdict = judge(speech, path, {"id": name, "cs": text})
        except RuntimeError as error:
            result["error"] = str(error)[:160]
            continue
        samples, rate = sf.read(path, dtype="float64")
        understood = verdict["exact"] or verdict["same_sounds"]
        result["understood"] += understood
        accuracies.append(verdict["accuracy"])
        worst.append(verdict["worst"])
        middle, spread = melody(samples, rate)
        pitches.append(middle)
        spreads.append(spread)
        rough.append(roughness(samples, rate))
        spoken = np.count_nonzero(follow(samples, 0.002, 0.05) > db(-35) * np.abs(samples).max()) / rate
        rates.append(len(re.sub(r"\W", "", text)) / max(spoken, 0.1))
        result["lines"].append({"text": text, "heard": verdict["heard"], "understood": understood, "accuracy": verdict["accuracy"], "weak": verdict["weak"]})
    if accuracies:
        result |= {
            "accuracy": float(np.mean(accuracies)), "worst": float(min(worst)), "pitch": float(np.mean(pitches)), "spread": float(np.mean(spreads)),
            "rough": float(np.mean(rough)), "rate": float(np.mean(rates)),
        }
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("filter", nargs="?", default="")
    parser.add_argument("--part", choices=PARTS)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    speech = Speech()
    if args.part:
        part = PARTS[args.part]
        lines = part["lines"]
        voices = [voice if isinstance(voice, tuple) else (voice, part["styles"] if "HDOmni" in voice else [None]) for voice in part["voices"]]
        tries = [(voice, style) for voice, styles in voices for style in styles]
    else:
        lines = LINES
        tries = [(voice, None) for voice in NATIVE + MULTILINGUAL]
    tries = [(voice, style) for voice, style in tries if args.filter.lower() in voice.lower()]
    with ThreadPoolExecutor(5) as pool:
        results = list(pool.map(lambda item: audition(speech, *item, lines), tries))
    results.sort(key=lambda item: (-item["understood"], -item.get("accuracy", 0)))
    for item in results:
        if "accuracy" not in item:
            print(f"{item['voice']:48} {item.get('error')}")
            continue
        print(
            f"{item['voice']:48} {item['understood']}/{len(lines)}  acc {item['accuracy']:5.1f}  worst {item['worst']:4.0f}  {item['pitch']:4.0f} Hz"
            f"  ±{item['spread']:3.1f} st  hnr {item['rough']:4.1f} dB  {item['rate']:4.1f} letters/s"
        )
    (OUT / f"report-{args.part or 'all'}.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()

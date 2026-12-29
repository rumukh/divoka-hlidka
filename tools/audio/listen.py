"""A strict listener: it knows no words and writes down, letter by letter, what it hears.

    python tools\\audio\\listen.py jobs.json heard.json

The recogniser of Azure knows Czech so well that it understands what was meant. This one (wav2vec 2.0, trained on Czech, Apache licence)
only knows sounds. When a voice says "snih" instead of "sníh", it writes "snih". voices.py asks it about every reading and lays the letters
beside the text (czech.py).

Even good ears are wrong sometimes. So it listens three times, once to a slightly bigger and once to a slightly smaller version of the
speaker: what is heard every time was really said.

`jobs.json` is a list of sound files, `heard.json` becomes {file: [letters, letters, letters]}. It needs PyTorch and transformers, so
voices.py runs it with another Python (LISTENER there). The model is fetched once: comodoro/wav2vec2-xls-r-300m-cs-250.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402
from huggingface_hub import snapshot_download  # noqa: E402
from scipy import signal  # noqa: E402
from transformers import AutoModelForCTC, Wav2Vec2FeatureExtractor  # noqa: E402

MODEL = "comodoro/wav2vec2-xls-r-300m-cs-250"
HOME = Path(__file__).resolve().parents[2] / ".captures" / "audio" / "hf" / "cs250"
# The sizes of the speaker, as a ratio of two sampling rates.
SIZES = ((1, 1), (50, 47), (47, 50))
SILENT = {"[PAD]", "<pad>", "<s>", "</s>", "[UNK]", "<unk>"}


@torch.no_grad()
def main() -> None:
    jobs, answer = Path(sys.argv[1]), Path(sys.argv[2])
    if not (HOME / "model.safetensors").exists():
        snapshot_download(MODEL, local_dir=HOME, allow_patterns=["*.json", "model.safetensors"])
    device = "cuda" if torch.cuda.is_available() else "cpu"
    if device == "cuda":
        # The graphics card belongs to everybody.
        torch.cuda.set_per_process_memory_fraction(0.16)
    torch.set_num_threads(2)
    kind = torch.float16 if device == "cuda" else torch.float32
    model = AutoModelForCTC.from_pretrained(HOME).eval().to(device, kind)
    extract = Wav2Vec2FeatureExtractor(feature_size=1, sampling_rate=16000, padding_value=0.0, do_normalize=True, return_attention_mask=True)
    signs = {number: sign for sign, number in json.loads((HOME / "vocab.json").read_text(encoding="utf-8")).items()}
    heard = {}
    for file in json.loads(jobs.read_text(encoding="utf-8")):
        samples, rate = sf.read(file, dtype="float32", always_2d=True)
        small = signal.resample_poly(samples.mean(axis=1), 16000 // 100, rate // 100).astype(np.float32)
        heard[file] = []
        for up, down in SIZES:
            speaker = small if up == down else signal.resample_poly(small, up, down).astype(np.float32)
            values = extract(speaker, sampling_rate=16000, return_tensors="pt").input_values.to(device, kind)
            best = model(values).logits[0].argmax(-1).tolist()
            spelled = [signs[k] for n, k in enumerate(best) if (n == 0 or k != best[n - 1]) and signs.get(k, "[UNK]") not in SILENT]
            heard[file].append("".join(spelled).replace("|", " ").strip())
    answer.write_text(json.dumps(heard, ensure_ascii=False, indent=0), encoding="utf-8")
    print(f"{len(heard)} files heard")


if __name__ == "__main__":
    main()

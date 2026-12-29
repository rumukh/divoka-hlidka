"""Renders takes with ACE-Step 1.5 XL-SFT without its service: about a minute for a take instead of seven.

    C:\\AI\\ACE-Step-1.5\\.venv\\Scripts\\python tools\\audio\\music\\compose.py take [id[:seed] ...]
    C:\\AI\\ACE-Step-1.5\\.venv\\Scripts\\python tools\\audio\\music\\compose.py again jobs.json

The service (generate.ps1) holds both models in memory and moves them to the graphics card and back for every take. Here the
planner, the language model that writes the score, writes up to six scores at once and leaves. Then the diffusion model plays
them, with the settings of the service: 50 steps, guidance 7, shift 3, instrumental. All of it needs 12 GB of video memory and
about 15 GB of memory. The dice are thrown for each score alone, so a seed gives other music here than in generate.ps1.

`take` renders the takes of tracks.json (of world 2, or those that are named) whose files are missing. `again` plays sounds once
more with little freedom; posthorn.py asks for it. Scores and takes are in .captures\\audio\\music.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

ACE = Path(r"C:\AI\ACE-Step-1.5")
ROOT = Path(__file__).resolve().parents[3]
MUSIC = ROOT / ".captures" / "audio" / "music"
os.environ["ACESTEP_COMPILE_MODEL"] = "true"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
# Others use the graphics card, too: decode in small pieces, and do not give up on a slow moment.
os.environ["ACESTEP_VAE_DECODE_CHUNK_SIZE"] = "64"
os.environ["ACESTEP_GENERATION_TIMEOUT"] = "3000"
sys.path.insert(0, str(ACE))
SCORES_AT_ONCE, ROOM = 6, 11500


def log(*words) -> None:
    print(time.strftime("%H:%M:%S"), *words, flush=True)


def free_video() -> int:
    """Megabytes."""
    query = ["nvidia-smi", "--query-gpu=memory.free", "--format=csv,noheader,nounits"]
    return int(subprocess.run(query, capture_output=True, text=True, check=True).stdout.split()[0])


def wait_for_room() -> None:
    while free_video() < ROOM:
        log(f"waiting: {free_video()} MB of video memory are free")
        time.sleep(30)


# --- the planner --------------------------------------------------------------------------------


def write_scores(jobs: list[dict]) -> None:
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer

    from acestep.llm_inference import LLMHandler

    folder = ACE / "checkpoints" / "acestep-5Hz-lm-1.7B"
    helper = LLMHandler()
    helper.llm_tokenizer = AutoTokenizer.from_pretrained(folder, use_fast=True)
    wait_for_room()
    model = AutoModelForCausalLM.from_pretrained(folder, trust_remote_code=True, dtype=torch.bfloat16).to("cuda").eval()
    vocabulary = helper.llm_tokenizer.get_vocab()
    codes = torch.tensor([vocabulary[f"<|audio_code_{i}|>"] for i in range(64000)], device="cuda")
    jobs = sorted(jobs, key=lambda job: -job["seconds"])
    for first in range(0, len(jobs), SCORES_AT_ONCE):
        write_group(jobs[first : first + SCORES_AT_ONCE], helper, model, codes)
    del model
    torch.cuda.empty_cache()


def write_group(jobs: list[dict], helper, model, codes) -> None:
    """Samples like the service: guidance 2.5, the most likely 90 %, temperature 0.85."""
    import torch

    count, prompts, blanks = len(jobs), [], []
    for job in jobs:
        about = {"bpm": job["bpm"], "keyscale": job["key"], "timesignature": job["time"], "duration": job["seconds"]}
        plan = helper._format_metadata_as_cot(about)
        prompts.append(helper.build_formatted_prompt_with_cot(job["caption"], "[Instrumental]", plan))
        blanks.append(helper.build_formatted_prompt_with_cot(job["caption"], "[Instrumental]", plan, is_negative_prompt=True))
    tokenizer = helper.llm_tokenizer
    tokenizer.padding_side = "left"
    batch = tokenizer(prompts + blanks, return_tensors="pt", padding=True).to("cuda")
    mask, current, past = batch["attention_mask"], batch["input_ids"], None
    places = (mask.cumsum(1) - 1).clamp(min=0)
    dice = [torch.Generator("cuda").manual_seed(job["seed"]) for job in jobs]
    length = max(job["seconds"] * 5 for job in jobs)
    score = torch.zeros((count, length), dtype=torch.long)
    with torch.inference_mode():
        for step in range(length):
            answer = model(input_ids=current, attention_mask=mask, position_ids=places if past is None else places[:, -1:], past_key_values=past, use_cache=True, logits_to_keep=1)
            past = answer.past_key_values
            logits = answer.logits[:, -1, :].index_select(1, codes).float()
            logits = logits[count:] + 2.5 * (logits[:count] - logits[count:])
            order = torch.sort(logits, descending=True)
            unlikely = torch.cumsum(torch.softmax(order.values, dim=-1), dim=-1) > 0.9
            unlikely[:, 1:] = unlikely[:, :-1].clone()
            unlikely[:, 0] = False
            chance = torch.softmax(order.values.masked_fill(unlikely, float("-inf")) / 0.85, dim=-1)
            picks = [int(order.indices[row, torch.multinomial(chance[row], 1, generator=dice[row])]) for row in range(count)]
            score[:, step] = torch.tensor(picks)
            current = codes[torch.tensor(picks + picks, device="cuda")][:, None]
            mask = torch.cat([mask, torch.ones((2 * count, 1), dtype=mask.dtype, device="cuda")], dim=1)
            places = torch.cat([places, places[:, -1:] + 1], dim=1)
    (MUSIC / "scores").mkdir(parents=True, exist_ok=True)
    for row, job in enumerate(jobs):
        (MUSIC / "scores" / f"{job['name']}.json").write_text(json.dumps({"job": job, "codes": score[row, : job["seconds"] * 5].tolist()}), encoding="utf-8")
    log(f"{count} scores written")


# --- the diffusion model ------------------------------------------------------------------------


def make_room(player, needed: int) -> None:
    """The model leaves the card when a big step needs the room; it comes back by itself."""
    import torch

    if free_video() < needed:
        player._recursive_to_device(player.model, "cpu")
        player.silence_latent = player.silence_latent.to("cpu")
        torch.cuda.empty_cache()


def load_player():
    from acestep.handler import AceStepHandler

    wait_for_room()
    player = AceStepHandler()
    status, good = player.initialize_service(
        project_root=str(ACE), config_path="acestep-v15-xl-sft", device="cuda", use_flash_attention=player.is_flash_attention_available("cuda"),
        compile_model=True, offload_to_cpu=True, offload_dit_to_cpu=False, quantization="int8_weight_only", prefer_source="huggingface",
    )
    if not good:
        raise SystemExit(status)
    decode = player._decode_generate_music_pred_latents

    def with_room(*arguments, **more):
        """Without room the decoder would go to the processor and need half an hour."""
        make_room(player, 3000)
        return decode(*arguments, **more)

    player._decode_generate_music_pred_latents = with_room
    return player


def play(player, job: dict, target: Path, **more) -> None:
    from acestep.inference import GenerationConfig, GenerationParams, generate_music

    begun = time.time()
    parameters = GenerationParams(
        caption=job["caption"], lyrics="[Instrumental]", instrumental=True, vocal_language="en", bpm=job["bpm"], keyscale=job["key"], timesignature=job["time"],
        duration=float(job["seconds"]), inference_steps=50, seed=job["seed"], guidance_scale=7.0, shift=3.0, infer_method="ode",
        thinking=False, use_cot_metas=False, use_cot_caption=False, use_cot_language=False, **more,
    )
    result = generate_music(player, None, parameters, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[job["seed"]], audio_format="flac"), save_dir=str(MUSIC / "raw"))
    if not result.success:
        raise SystemExit(f"{job['name']}: {result.error}")
    target.parent.mkdir(parents=True, exist_ok=True)
    Path(result.audios[0]["path"]).replace(target)
    target.with_suffix(".json").write_text(json.dumps({"job": job}, ensure_ascii=False), encoding="utf-8")
    log(f"{target.stem} rendered in {time.time() - begun:.0f} s")


def missing_takes(wanted: list[str]) -> list[dict]:
    tracks = json.loads((Path(__file__).parent / "tracks.json").read_text(encoding="utf-8"))["tracks"]
    jobs = []
    for track in tracks:
        words = [word for word in wanted if word.partition(":")[0] == track["id"]]
        if not words and (wanted or track.get("world") != 2):
            continue
        for seed in [int(word.partition(":")[2]) for word in words if ":" in word] or track["takes"]:
            job = {"name": f"dh-{track['id']}-{seed}", "seed": seed} | {key: track[key] for key in ("caption", "bpm", "key", "time", "seconds")}
            if not (MUSIC / "takes" / f"{job['name']}.flac").exists():
                jobs.append(job)
    return jobs


def main() -> None:
    from loguru import logger

    logger.remove()
    logger.add(sys.stderr, level="ERROR")
    if sys.argv[1:2] == ["take"]:
        jobs = missing_takes(sys.argv[2:])
        write = [job for job in jobs if not (MUSIC / "scores" / f"{job['name']}.json").exists()]
        if write:
            write_scores(write)
        player = load_player() if jobs else None
        for job in jobs:
            codes = json.loads((MUSIC / "scores" / f"{job['name']}.json").read_text(encoding="utf-8"))["codes"]
            play(player, job, MUSIC / "takes" / f"{job['name']}.flac", task_type="text2music", audio_codes="".join(f"<|audio_code_{code}|>" for code in codes))
    elif sys.argv[1:2] == ["again"]:
        jobs = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
        player = load_player() if jobs else None
        for job in jobs:
            # First the sound has to be read, which takes room, too.
            make_room(player, 6000)
            play(player, job, Path(job["target"]), task_type="cover", src_audio=job["source"], cover_noise_strength=job["hold"])
    else:
        raise SystemExit(__doc__)
    log("done")


if __name__ == "__main__":
    main()

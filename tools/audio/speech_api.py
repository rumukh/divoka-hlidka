"""Azure Speech over REST: synthesis, recognition and pronunciation assessment.

The key is never written anywhere. It comes from AZURE_SPEECH_KEY + AZURE_SPEECH_REGION, or from the
Azure CLI that is already signed in (kept in memory only).
"""

from __future__ import annotations

import base64
import http.client
import io
import json
import math
import os
import re
import shutil
import subprocess
import threading
import time
import unicodedata
import urllib.error
import urllib.request
from functools import lru_cache
from xml.sax.saxutils import escape

import numpy as np
import soundfile as sf
from scipy import signal

LANGUAGE = "cs-CZ"
RETRY = {429, 500, 502, 503, 504}
NO_MATCH = {"NoMatch", "InitialSilenceTimeout", "BabbleTimeout"}


def _az(*arguments: str):
    executable = shutil.which("az.cmd") or shutil.which("az")
    if not executable:
        raise RuntimeError("Azure CLI is not installed.")
    done = subprocess.run(
        [executable, *arguments, "-o", "json"], capture_output=True, text=True, encoding="utf-8"
    )
    if done.returncode:
        raise RuntimeError("Azure CLI request failed: sign in with `az login` first.")
    return json.loads(done.stdout)


@lru_cache(maxsize=None)
def _key_of(region: str) -> str:
    accounts = [
        account
        for account in _az("cognitiveservices", "account", "list")
        if account["kind"] in ("AIServices", "SpeechServices") and account["location"] == region
    ]
    # Several resources offer the same voices; an audio one is the natural choice.
    accounts.sort(key=lambda account: ("audio" not in account["name"], account["name"]))
    if not accounts:
        raise RuntimeError(f"No Azure Speech resource in {region}.")
    keys = _az(
        "cognitiveservices", "account", "keys", "list",
        "-g", accounts[0]["resourceGroup"], "-n", accounts[0]["name"],
    )
    return keys["key1"]


class Speech:
    """One Azure AI Services / Speech resource."""

    def __init__(self, region: str = "swedencentral"):
        # When the service has had enough, everybody waits a little between two questions, and less and less when it is well again.
        self._rest, self._next, self._gate = 0.0, 0.0, threading.Lock()
        key, env_region = os.environ.get("AZURE_SPEECH_KEY"), os.environ.get("AZURE_SPEECH_REGION")
        if key and env_region:
            self.region, self._key = env_region, key
            return
        self.region, self._key = region, _key_of(region)

    def _post(self, url: str, data: bytes, headers: dict[str, str], timeout: int = 120) -> bytes:
        headers = {"Ocp-Apim-Subscription-Key": self._key, "User-Agent": "divoka-hlidka", **headers}
        last = 9
        for attempt in range(last + 1):
            with self._gate:
                wait = self._next - time.monotonic()
                self._next = max(self._next, time.monotonic()) + self._rest
            time.sleep(max(wait, 0))
            request = urllib.request.Request(url, data=data, headers=headers, method="POST")
            try:
                with urllib.request.urlopen(request, timeout=timeout) as response:
                    answer = response.read()
                self._rest = 0.96 * self._rest if self._rest > 0.05 else 0.0
                return answer
            except urllib.error.HTTPError as error:
                if error.code in RETRY and attempt < last:
                    if error.code == 429:
                        self._rest = min(max(2 * self._rest, 0.3), 6.0)
                    asked = error.headers.get("Retry-After", "")
                    time.sleep(min(max(float(asked) if asked.isdigit() else 0, 2 * (attempt + 1)), 60))
                    continue
                body = error.read().decode("utf-8", errors="replace")
                raise RuntimeError(f"HTTP {error.code}: {body[:300]}") from error
            except (urllib.error.URLError, http.client.HTTPException, TimeoutError, ConnectionError):
                if attempt == last:
                    raise
                time.sleep(2 * (attempt + 1))
        raise RuntimeError("unreachable")

    def synthesize(self, ssml: str) -> bytes:
        """Returns a 48 kHz mono WAV file."""
        wav = self._post(
            f"https://{self.region}.tts.speech.microsoft.com/cognitiveservices/v1",
            ssml.encode("utf-8"),
            {
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "riff-48khz-16bit-mono-pcm",
            },
        )
        if len(wav) < 2000 or wav[:4] != b"RIFF":
            raise RuntimeError("The service returned no audio.")
        return wav

    def recognize(self, wav16k: bytes, reference: str | None = None) -> dict:
        headers = {
            "Accept": "application/json",
            "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        }
        if reference is not None:
            assessment = {
                "ReferenceText": reference,
                "GradingSystem": "HundredMark",
                "Granularity": "Phoneme",
                "Dimension": "Comprehensive",
                "EnableMiscue": True,
            }
            headers["Pronunciation-Assessment"] = base64.b64encode(
                json.dumps(assessment, ensure_ascii=False).encode("utf-8")
            ).decode("ascii")
        url = (
            f"https://{self.region}.stt.speech.microsoft.com/speech/recognition/conversation/"
            f"cognitiveservices/v1?language={LANGUAGE}&format=detailed"
        )
        return json.loads(self._post(url, wav16k, headers, timeout=60))

    def transcribe(self, wav16k: bytes) -> str:
        """What an unbiased listener hears."""
        result = self.recognize(wav16k)
        if result.get("RecognitionStatus") in NO_MATCH:
            return ""
        return str(result.get("DisplayText", ""))

    def assess(self, wav16k: bytes, reference: str) -> dict:
        """Pronunciation scores against the text: accuracy, fluency, completeness, words, and when every letter
        of a word was heard: (start in seconds, length in seconds, score)."""
        result = self.recognize(wav16k, reference)
        best = (result.get("NBest") or [{}])[0]
        scores = best.get("PronunciationAssessment") or best
        words, sounds = [], []
        for word in best.get("Words", []):
            detail = word.get("PronunciationAssessment") or word
            words.append((word.get("Word"), detail.get("AccuracyScore"), detail.get("ErrorType")))
            sounds.append([
                (p.get("Offset", 0) / 1e7, p.get("Duration", 0) / 1e7, (p.get("PronunciationAssessment") or p).get("AccuracyScore"))
                for p in word.get("Phonemes", [])
            ])
        return {
            "accuracy": scores.get("AccuracyScore"),
            "fluency": scores.get("FluencyScore"),
            "completeness": scores.get("CompletenessScore"),
            "words": words,
            "sounds": sounds,
        }


def ssml(voice: str, body: str, language: str = LANGUAGE) -> str:
    """Wraps SSML content. Voices of another locale are switched to Czech with <lang>."""
    if not voice.startswith(language):
        body = f'<lang xml:lang="{language}">{body}</lang>'
    return (
        '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
        'xmlns:mstts="https://www.w3.org/2001/mstts" '
        f'xml:lang="{language}"><voice name="{escape(voice)}">{body}</voice></speak>'
    )


def to_16k(path_or_bytes) -> bytes:
    """Any audio file (path or bytes) as the 16 kHz mono WAV that recognition wants."""
    source = io.BytesIO(path_or_bytes) if isinstance(path_or_bytes, (bytes, bytearray)) else path_or_bytes
    samples, rate = sf.read(source, dtype="float64", always_2d=True)
    share = math.gcd(rate, 16000)
    small = signal.resample_poly(samples.mean(axis=1), 16000 // share, rate // share)
    out = io.BytesIO()
    sf.write(out, np.clip(small, -1, 1), 16000, format="WAV", subtype="PCM_16")
    return out.getvalue()

_NUMBERS = {
    "0": "nula", "1": "jedna", "2": "dva", "3": "tři", "4": "čtyři", "5": "pět", "6": "šest",
    "7": "sedm", "8": "osm", "9": "devět", "10": "deset",
}


def tokens(text: str) -> list[str]:
    """Words without case and punctuation. Diacritics stay: they are different Czech sounds."""
    text = unicodedata.normalize("NFC", text.lower())
    words = re.sub(r"[^\w]+", " ", text).split()
    return [_NUMBERS.get(word, word) for word in words]

"""Does it sound as it is written? Czech writes its sounds as they are spoken: "pas" is not "pás", and "sníh" is not "snih".

listen.py has a listener that knows no words. It writes down letter by letter what it hears, so it also writes down every mistake of a
voice that comes from another language. Here its letters are laid beside those of the text.
"""

from __future__ import annotations

import re
import unicodedata

LONG = dict(zip("áéíóú", "aeiou"))
VOWELS = set("aeiou") | set(LONG)
PAIRS = {frozenset(pair) for pair in ("bp", "dt", "ďť", "gk", "zs", "žš", "xh", "vf", "cd", "čd", "cz", "čž")}
SOFT = {frozenset(pair) for pair in ("dď", "tť", "nň", "ji", "jí")}
# Words from elsewhere: "di", "ti" and "ni" are hard in most of them.
FOREIGN = {
    "nimrod": "nymrod", "maple": "mejpl", "geniá": "genyá", "dirig": "dyrig", "platin": "platyn", "lokomotiv": "lokomotyv", "vanil": "vanyl", "minus": "mynus",
    "vagon": "vagón", "medic": "medyc", "radi": "rady", "komedi": "komedy", "studi": "study",
}
SHORTENED = {"dr": "doktor", "d": "doktor", "prof": "profesor", "p": "pan", "č": "číslo"}


def letters(word: str) -> str:
    """The sounds of one word, a letter for each. What people do not hear (i and y, ů and ú) is the same here."""
    s = unicodedata.normalize("NFC", word.lower())
    for stem, spelled in FOREIGN.items():
        s = s.replace(stem, spelled)
    s = s.replace("ch", "\0").replace("x", "ks").replace("\0", "x").replace("w", "v").replace("qu", "kv").replace("ů", "ú")
    s = re.sub("(?<=[bpvf])ě", "je", s.replace("mě", "mňe"))
    s = re.sub("[dtn](?=[iíě])", lambda m: {"d": "ď", "t": "ť", "n": "ň"}[m.group()], s)
    s = re.sub("[td]š|[td]č|dž", "č", re.sub("[td]s", "c", s.replace("ě", "e").replace("y", "i").replace("ý", "í")))
    # "Kufr", "vítr" and "kýbl" end with a syllable of their own.
    s = re.sub(r"(?<=[^aeiouáéíóúrlj])([rl])(?=\W*$)", r"e\1", s)
    # A long vowel with a wave in it is written twice by the listener: "šňuúra".
    s = re.sub("[aá]{2,}", "á", re.sub("[eé]{2,}", "é", re.sub("[oó]{2,}", "ó", re.sub("[uú]{2,}", "ú", s))))
    return re.sub(r"[^\w]", "", re.sub(r"([^aeiouáéíóú])\1", r"\1", s))


def cost(a: str, b: str) -> float:
    if a == b:
        return 0.0
    if LONG.get(a) == b or LONG.get(b) == a:
        return 0.6
    pair = frozenset((a, b))
    if pair in PAIRS:
        return 0.15
    if pair in SOFT:
        return 0.35
    if (a in VOWELS) == (b in VOWELS):
        return 1.0
    return 1.4


def missing(a: str, following: str = "") -> float:
    # "Jsem" and "sem": nobody hears the difference. And where one says "teplo stoupá", the listener is fond of "teplo vstoupá".
    return 0.3 if a in "jh" or (a == "v" and following == "s") else 1.0


def compare(words: list[str], heard: str) -> list[tuple[str, str, float]]:
    """Lays both beside each other: every word of the text, the letters that were heard for it, and how many sounds of it were wrong."""
    wanted = [(letter, n) for n, word in enumerate(words) for letter in letters(word)]
    got = [letter for word in heard.split() for letter in letters(SHORTENED.get(word, word))]
    extra = [missing(letter, following) for letter, following in zip(got, [*got[1:], ""])]
    rows, columns = len(wanted) + 1, len(got) + 1
    table = [[0.0] * columns for _ in range(rows)]
    for i in range(1, rows):
        table[i][0] = table[i - 1][0] + missing(wanted[i - 1][0])
    for j in range(1, columns):
        table[0][j] = table[0][j - 1] + extra[j - 1]
    for i in range(1, rows):
        above, row, letter = table[i - 1], table[i], wanted[i - 1][0]
        for j in range(1, columns):
            row[j] = min(above[j - 1] + cost(letter, got[j - 1]), above[j] + missing(letter), row[j - 1] + extra[j - 1])
    wrong, said = [0.0] * len(words), [""] * len(words)
    i, j = rows - 1, columns - 1
    while words and (i or j):
        here = table[i][j]
        if i and j and abs(here - table[i - 1][j - 1] - cost(wanted[i - 1][0], got[j - 1])) < 1e-9:
            i, j = i - 1, j - 1
            wrong[wanted[i][1]] += cost(wanted[i][0], got[j])
            said[wanted[i][1]] = got[j] + said[wanted[i][1]]
        elif i and abs(here - table[i - 1][j] - missing(wanted[i - 1][0])) < 1e-9:
            i -= 1
            wrong[wanted[i][1]] += missing(wanted[i][0])
        else:
            j -= 1
            word = wanted[i - 1][1] if i else 0
            wrong[word] += extra[j]
            said[word] = got[j] + said[word]
    return [(word, said[n], round(wrong[n], 2)) for n, word in enumerate(words)]

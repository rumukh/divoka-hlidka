"""Checks the Czech material of the game with the morphological dictionary MorfFlex CZ 2.0.

Run by hand after a change of tools/czech/source.mjs, content/words.json or content/pages.json. It needs
`pip install ufal.morphodita` and the model for MorphoDiTa (http://hdl.handle.net/11234/1-4794, CC BY-NC-SA).
The model is only a tool: it is never committed, and nothing from it is copied into the game.

    python tools/czech/check.py <path to czech-morfflex2.0-220710.dict>

It reports words the dictionary does not know, gaps in which another letter also makes a word (those belong
into `TWINS` and are asked only in a sentence), words that can be of another class than ours, and unknown
words in sentences and pages. It ends with an error when something has to be repaired.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
from ufal.morphodita import Morpho, TaggedLemmas  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
morpho = Morpho.load(sys.argv[1])
if morpho is None:
    sys.exit(f"cannot load {sys.argv[1]}")

#: Names of the game that no dictionary knows.
NAMES = {"Vlnka", "Rezek", "Jiskra", "Kaňka", "Komárula", "Vousáč", "Tlapka", "Vrápek", "Fousek", "Šiška", "Kaňko", "Kaňky", "Rezku", "Rezka", "Hůkalka", "Hůkalky", "Jiskřina", "Jiskřin"}
CLASSES = {"noun": "N", "adj": "A", "pron": "P", "num": "C", "verb": "V", "adv": "D", "prep": "R", "conj": "J", "part": "T", "interj": "I"}
#: Czech schools and the dictionary put these into different classes; the school decides.
SCHOOL = {("num", "D"), ("num", "A"), ("pron", "A"), ("interj", "N"), ("interj", "T"), ("adv", "T"), ("conj", "T"), ("adv", "J"), ("prep", "D")}
VOWELS = {"i": "iíyý", "í": "iíyý", "y": "iíyý", "ý": "iíyý", "u": "uúů", "ú": "uúů", "ů": "uúů"}


def tags(form):
    """Tags of a form, without old, rare and colloquial variants."""
    found = TaggedLemmas()
    if morpho.analyze(form, Morpho.NO_GUESSER, found) < 0:
        return []
    return [(item.lemma, item.tag) for item in found]


def known(form):
    return bool(tags(form) or (form[:1].isupper() and tags(form[0].lower() + form[1:])))


def words_of(text):
    return re.findall(r"[^\W\d_]+", text)


#: What has been looked at by hand: other words that are too rare, and words whose class is plain at school.
reviewed = json.loads(subprocess.run(["node", "--input-type=module", "-e", "import { PLAIN, RARE } from './tools/czech/source.mjs'; console.log(JSON.stringify({ PLAIN, RARE }))"], cwd=ROOT, capture_output=True, check=True).stdout.decode("utf-8"))
RARE = set(reviewed["RARE"].split())
PLAIN = set(reviewed["PLAIN"].split())

data = json.loads((ROOT / "content/words.json").read_text(encoding="utf-8"))
faults, notes = [], []

twins = []
for entry in data["spelled"]:
    word = entry["w"].replace("_", entry["l"])
    if not known(word):
        faults.append(f'"{word}" is unknown')
    others = [x for x in VOWELS.get(entry["l"], "") if x != entry["l"]] or entry.get("no", [])
    real = [other for other in (entry["w"].replace("_", x) for x in others) if tags(other) and other not in RARE]
    if real and not entry.get("twin"):
        about = "; ".join(f"{r} = {', '.join(sorted({re.split('[_`-]', lemma)[0] + ' ' + tag[:5] + tag[14] for lemma, tag in tags(r)})[:3])}" for r in real)
        twins.append(f'{entry["w"]} ({word}): also {about}')
    if entry.get("twin") and not real:
        notes.append(f'{entry["w"]} is marked as a twin, but nothing else fits')
if twins:
    faults.append("other letters fit as well:\n    " + "\n    ".join(twins))

for entry in data["sentences"]:
    for word in words_of(entry["s"].replace("_", entry["l"])):
        if not known(word) and word not in NAMES:
            faults.append(f'"{word}" is unknown in "{entry["s"]}"')

for family in data["families"]:
    for word in [family["word"], *family["kin"], *family["like"], *family["far"]]:
        if not known(word.replace("*", "")):
            faults.append(f'"{word}" of the family {family["word"]} is unknown')
for part in ("opposites", "same"):
    for entry in data[part]:
        for word in [entry["word"], entry["right"], *entry["wrong"]]:
            if not known(word):
                faults.append(f'"{word}" is unknown ({part})')
        first = {tag[0] for _, tag in tags(entry["word"])}
        for word in [entry["right"], *entry["wrong"]]:
            if not first & {tag[0] for _, tag in tags(word)}:
                notes.append(f'{part}: "{word}" is of another class than "{entry["word"]}"')
for group in data["groups"]:
    for word in [group["name"], *group["members"], *group["near"], *group.get("also", [])]:
        if not known(word):
            faults.append(f'"{word}" of the group {group["name"]} is unknown')


def classes(word, kind):
    """Classes of the word besides ours, as far as a school would see them."""
    mine = CLASSES[kind]
    found = {tag[0] for _, tag in tags(word) if tag[14] in "-1"}
    if mine not in found and not any((kind, other) in SCHOOL for other in found):
        faults.append(f'"{word}" is no {kind}: {sorted(found)}')
    return [] if word in PLAIN else sorted(other for other in found if other != mine and (kind, other) not in SCHOOL and other not in "BFSQX")


for kind, words in data["kinds"].items():
    for word in words:
        more = classes(word, kind)
        if more:
            faults.append(f'"{word}" ({kind}) can also be {more}: {[(l, t) for l, t in tags(word) if t[0] in more][:3]}')
for root in data["roots"]:
    for kind, word in root.items():
        more = classes(word, kind)
        if more and word not in data["together"]:
            faults.append(f'"{word}" ({kind}) of the roots can also be {more}: it belongs into TOGETHER')
for entry in data["marked"]:
    text = entry["s"].replace("*", "")
    for word in words_of(text):
        if not known(word) and word not in NAMES:
            faults.append(f'"{word}" is unknown in "{text}"')
    classes(re.search(r"\*(.+?)\*", entry["s"]).group(1).lower(), entry["kind"])

pages = json.loads((ROOT / "content/pages.json").read_text(encoding="utf-8"))["pages"]
for page in pages:
    texts = [page["title"]["cs"], *page["text"], *page["word"]["answers"]]
    for fact in page["facts"]:
        texts += [fact["cs"], fact["why"]["cs"]]
    for ask in page["whole"]:
        texts += [ask["cs"], ask["why"]["cs"]]
        for answer in ask["answers"]:
            texts += [answer[0], *answer[2:3]]
    for text in texts:
        for word in words_of(text):
            if not known(word) and word not in NAMES:
                faults.append(f'"{word}" is unknown on the page {page["id"]}: "{text}"')
for note in notes:
    print("note  ", note)
for fault in faults:
    print("REPAIR", fault)
print(f'{len(data["spelled"])} words with gaps, {len(data["sentences"])} sentences, {len(pages)} pages: {len(faults)} things to repair, {len(notes)} notes')
sys.exit(1 if faults else 0)

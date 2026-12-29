"""Checks the Czech material of the game with the morphological dictionary MorfFlex CZ 2.0.

Run by hand after a change of tools/czech/source.mjs or source-post.mjs, content/pages.json or
content/letters.json. It needs `pip install ufal.morphodita` and the model for MorphoDiTa
(http://hdl.handle.net/11234/1-4794, CC BY-NC-SA). The model is only a tool: it is never committed, and
nothing from it is copied into the game.

    python tools/czech/check.py <path to czech-morfflex2.0-220710.dict>

It reports words the dictionary does not know, gaps in which another letter also makes a word (those belong
into `TWINS` and are asked only in a sentence), words that can be of another class than ours, and unknown
words in sentences and pages. For world 2 it looks up gender, number and case of every noun, person, number and
tense of every verb, and other words that a missing capital letter would make. Forms that only their sentence
decides are listed: somebody has to read them. It ends with an error when something has to be repaired.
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
NAMES = {"Vlnka", "Rezek", "Jiskra", "Kaňka", "Komárula", "Vousáč", "Tlapka", "Vrápek", "Fousek", "Šiška", "Kaňko", "Kaňky", "Rezku", "Rezka", "Hůkalka", "Hůkalky", "Jiskřina", "Jiskřin", "Bodlík", "hik"}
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


def marked_in(text):
    return re.search(r"\*(.+?)\*", text).group(1)


def check_words(text):
    for word in words_of(text):
        if not known(word) and word not in NAMES:
            faults.append(f'"{word}" is unknown in "{text}"')


def shapes(form):
    """What a form tells of number, case, person and tense; adverbs and the like tell nothing."""
    return {(tag[0], tag[2] if tag[0] in "AV" else "", tag[3:5], tag[7:9]) if tag[0] in "NAVPC" else ("",) for _, tag in tags(form)}


def lists_of(source, *names):
    """Lists from one of the source files: what has been looked at by hand."""
    script = f"import {{ {', '.join(names)} }} from './tools/czech/{source}'; console.log(JSON.stringify({{ {', '.join(names)} }}))"
    found = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, check=True)
    return {name: set(text.split()) for name, text in json.loads(found.stdout.decode("utf-8")).items()}


#: Other words that are too rare, and words whose class is plain at school.
RARE, PLAIN = lists_of("source.mjs", "RARE", "PLAIN").values()
RARE_NAMES = lists_of("source-post.mjs", "RARE_NAMES")["RARE_NAMES"]

data = json.loads((ROOT / "content/words.json").read_text(encoding="utf-8"))
#: `looked_at`: forms that only the sentence decides, for somebody to read through.
faults, notes, looked_at = [], [], []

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

pages = [page for name in ("pages", "letters") for page in json.loads((ROOT / f"content/{name}.json").read_text(encoding="utf-8"))["pages"]]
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
    # A word that may take the place of another one has the same form.
    for answer in page["word"]["answers"]:
        if " " not in page["word"]["of"] + answer and not shapes(page["word"]["of"]) & shapes(answer):
            looked_at.append(f'"{answer}" has another form than "{page["word"]["of"]}": {page["id"]}')

# ------------------------------------------------------------------------------------ world 2

ALPHABET = [*"aábcčdďeéěfghiíjklmnňoópqrřsštťuúůvwxyýzž", "ch"]
post = json.loads((ROOT / "content/post-words.json").read_text(encoding="utf-8"))
capitals, nouns, verbs, sentences = (post[part] for part in ("capitals", "nouns", "verbs", "sentences"))


def usual(form):
    """Tags of a form without old, rare and colloquial ones, and without parts of compounds."""
    return [(lemma, tag) for lemma, tag in tags(form) if tag[14] in "-1" and tag[:2] != "S2"]


def fault(condition, message):
    if condition:
        faults.append(message)


# A capital letter must be the answer whatever other letter one reads into the gap.
for entry in capitals["names"]:
    big = entry["l"] != entry["l"].lower()
    clash = set()
    for letter in ALPHABET:
        word = entry["w"].replace("_", letter)
        other = word if big else word[0].upper() + word[1:]
        clash |= {other for lemma, _ in usual(other) if lemma[0].isupper() != big and other not in RARE_NAMES}
    word = entry["w"].replace("_", entry["l"])
    fault(clash, f'{entry["w"]} ({word}) could also be {sorted(clash)}')
    fault(not any(lemma[0].isupper() == big for lemma, _ in usual(word)), f'"{word}" is not known as {"a name" if big else "a word"}')
for entry in capitals["pairs"]:
    first, second = entry["l"]
    check_words(entry["s"].replace("_", first, 1).replace("_", second, 1))

GENDER = {"ma": "M", "mi": "I", "f": "F", "n": "N"}
SCHOOL_GENDER = {"M": "m", "I": "m", "F": "f", "N": "n"}


def genders(word):
    return {SCHOOL_GENDER.get(tag[2], tag[2]) for _, tag in usual(word) if tag[:2] == "NN" and tag[3:5] == "S1"}


for gender, listed in nouns["genders"].items():
    for word in listed:
        fault(genders(word) != {gender}, f'"{word}" is {sorted(genders(word))}, not {gender}')
for trio in nouns["trios"]:
    fault([genders(word) for word in trio] != [{"m"}, {"f"}, {"n"}], f"{trio} are {[sorted(genders(word)) for word in trio]}")
for noun in nouns["forms"]:
    letter = GENDER[noun["g"]]
    mine = {}
    for count, forms in (("S", noun["sg"]), ("P", noun["pl"])):
        for kase, form in enumerate(forms, 1):
            mine.setdefault(form, set()).add(kase)
            fault(not any(tag[:5] == f"NN{letter}{count}{kase}" for _, tag in usual(form)), f'"{form}" is not case {kase} {count} of {noun["w"]}')
    for form, kase in noun.get("also", []):
        mine[form].add(kase)
    for form, known_cases in mine.items():
        others = {int(tag[4]) for _, tag in usual(form) if tag[:2] == "NN" and tag[4].isdigit()} - known_cases
        fault(others, f'"{form}" of {noun["w"]} can also be case {sorted(others)}: it belongs in ALSO')
for entry in nouns["inSentences"]:
    check_words(entry["s"].replace("*", ""))
    word = marked_in(entry["s"]).lower()
    count = "S" if entry["number"] == "one" else "P"
    found = {(tag[3], int(tag[4])) for _, tag in usual(word) if tag[:2] == "NN" and SCHOOL_GENDER.get(tag[2]) == entry["g"] and tag[4].isdigit()}
    fault((count, entry["kase"]) not in found, f'"{word}" is {sorted(found)} in "{entry["s"]}"')
    before = words_of(entry["s"].split("*")[0])
    governed = {int(tag[4]) for _, tag in usual(before[-1].lower()) if tag[0] == "R" and tag[4].isdigit()} if before else set()
    left = {form for form in found if form[1] in governed} if governed else found
    if len(left) > 1:
        looked_at.append(f'case {entry["kase"]} {count}, by form also {sorted(left - {(count, entry["kase"])})}: {entry["s"]}')


def tense(form):
    """Tenses of a verb as a school sees them: "napíše" is the future."""
    return {"past" if tag[1] == "p" else "inf" if tag[1] == "f" else "later" if tag[8] == "F" or tag[12] == "P" else "now" for _, tag in usual(form) if tag[0] == "V" and tag[1] in "Bpf"}


def persons(form):
    return {(int(tag[7]), "one" if tag[3] == "S" else "many") for _, tag in usual(form) if tag[:2] == "VB"}


for verb in verbs["times"]:
    for time, form in verb.items():
        fault(tense(form) != {time}, f'"{form}" is {sorted(tense(form))}, not {time}')
for verb in verbs["persons"]:
    fault(tense(verb["inf"]) != {"inf"}, f'"{verb["inf"]}" is no infinitive')
    for at, form in enumerate(verb["forms"]):
        wanted = {(place % 3 + 1, "one" if place < 3 else "many") for place, other in enumerate(verb["forms"]) if other == form}
        fault(persons(form) != wanted or tense(form) != {"now"}, f'"{form}" is {sorted(persons(form))} {sorted(tense(form))}')
for entry in verbs["tenses"]:
    check_words(entry["s"].replace("*", ""))
    names = tense(marked_in(entry["s"]).lower())
    fault(names != {entry["time"]}, f'{sorted(names)}, not {entry["time"]}: {entry["s"]}')
for entry in verbs["inSentences"]:
    check_words(entry["s"].replace("*", ""))
    form = marked_in(entry["s"]).lower().split()
    if entry.get("inf"):
        fault(tense(form[0]) != {"inf"} or len(form) > 1, f'no infinitive: {entry["s"]}')
        continue
    helper = next((word for word in form if any(tag[:2] == "VB" for _, tag in usual(word))), None)
    main = next((word for word in form if word != helper), helper)
    names = tense(helper) if len(form) == 2 and tense(main) == {"inf"} else tense(main)
    fault(names != {entry["time"]}, f'{sorted(names)}, not {entry["time"]}: {entry["s"]}')
    who = persons(helper) if helper else {(3, "one" if tag[3] in "SW" else "many") for _, tag in usual(main) if tag[:2] == "Vp"}
    if (entry["person"], entry["number"]) not in who:
        faults.append(f'{sorted(who)}, not {entry["person"]} {entry["number"]}: {entry["s"]}')
    elif len(who) > 1:
        looked_at.append(f'{entry["person"]} {entry["number"]}, by form also others {sorted(who)}: {entry["s"]}')
for time, listed in verbs["twoWords"].items():
    for form in listed:
        main, helper = form.split() if time == "past" else reversed(form.split())
        fault(tense(main) != {"past" if time == "past" else "inf"} or tense(helper) != {"now" if time == "past" else "later"}, f'"{form}" is not {time}')
for word in verbs["infinitives"]:
    fault(tense(word) != {"inf"}, f'"{word}" is {sorted(tense(word))}, not an infinitive')
for word in verbs["like"]:
    fault(not usual(word) or tense(word), f'"{word}" is a verb')

for entry in sentences["kinds"]:
    check_words(entry["s"])
for entry in sentences["clauses"]:
    check_words(entry["s"].replace("*", ""))
    for word in words_of(re.sub(r"\*.+?\*", " ", entry["s"])):
        found = usual(word.lower())
        fault(found and all(tag[:2] in ("VB", "Vp", "Vi") for _, tag in found), f'"{word}" is a verb that is not marked: {entry["s"]}')
for entry in sentences["joins"]:
    check_words(entry["s"].replace("_", entry["right"]))
    # "aby" needs a past participle, so it does not fit anywhere else.
    behind = entry["s"].split("_")[1]
    fault("aby" in entry["wrong"] and any(tag[:2] == "Vp" for word in words_of(behind) for _, tag in usual(word.lower())), f'"aby" would fit: {entry["s"]}')
for entry in sentences["commas"]:
    check_words(entry["s"].replace("_", ""))

for line in looked_at:
    print("by the sentence:", line)
for note in notes:
    print("note  ", note)
for fault in faults:
    print("REPAIR", fault)
print(f'{len(data["spelled"])} words with gaps, {len(data["sentences"])} sentences, {len(pages)} pages: {len(faults)} things to repair, {len(notes)} notes')
sys.exit(1 if faults else 0)

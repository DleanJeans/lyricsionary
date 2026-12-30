# Builds src/data/knownWords.json, which tells names and words of another language in lyrics
# (src/utils/automaticIgnores.ts, LYR-641), from the lists in src/data/vocabTest:
#   keep[L][N]  words on N's list that aren't on L's but may still be L's: L's dictionary has them, or L's
#               subtitles use them about as often as N's do (la, ma). Not ignored in L
#   drop[L][N]  words on L's list that are N's there: next to no use in L's subtitles for how common they are in
#               N's, as little as you or the, which are only there in English lines (just, put, these in German)
#   names       names of people and places: words that at least two of the dictionaries only have capitalized
#   notNames[L] those that are words in L: in its dictionary in lower case, or on its list (Rose, Wolf, Stein)
#   russian     words the Russian dictionary only has capitalized, since Russian keeps capitals for names
# Sources (not shipped): <lang>.50k from hermitdave/FrequencyWords (content/2018, pt_br for Portuguese) and the npm
# packages dictionary-<lang> unpacked as <lang>/, both in the folder it's run in; needs the hunspell command.
# Usage: python3 scripts/build-known-words.py <repo folder>
import collections, json, os, re, subprocess, sys

repo = sys.argv[1]
LANGS = ['de', 'fr', 'es', 'it', 'pt', 'en']
NAME = {'de': 'german', 'fr': 'french', 'es': 'spanish', 'it': 'italian', 'pt': 'portuguese', 'en': 'english'}
# you, the, and and what are this much rarer in another language's subtitles than in English ones
LEAKED = 0.003
# A word no dictionary of L has is still L's own (slang, a sound) when it's this common there
OWN, OWN_SHORT = 0.5, 0.1

lists = {l: [w.lower() for w in json.load(open(f'{repo}/src/data/vocabTest/{l}.json', encoding='utf8'))['words']] for l in LANGS}
own = {l: set(ws) for l, ws in lists.items()}

def rates(l):
    counts = dict(line.split() for line in open(f'{"pt_br" if l == "pt" else l}.50k', encoding='utf8'))
    total = sum(map(int, counts.values()))
    return {w: int(c) / total for w, c in counts.items()}
rate = {l: rates(l) for l in LANGS + ['ru']}

def misspelled(l, words):
    left = list(words)
    for d in (['en', 'en-gb'] if l == 'en' else [l]):
        out = subprocess.run(['hunspell', '-d', f'{d}/index', '-i', 'utf-8', '-l'], input='\n'.join(left), capture_output=True, text=True, check=True).stdout
        bad = set(out.split('\n'))
        left = [w for w in left if w in bad]
    return set(left)

def capital_only(l, words):
    lower, upper = misspelled(l, words), misspelled(l, [w.capitalize() for w in words])
    return {w for w in words if w in lower and w.capitalize() not in upper}

common = sorted({w for l in LANGS for w in rate[l] if w.isalpha() and len(w) > 2})
capitals = {l: capital_only(l, common) for l in LANGS}
# German capitalizes nouns too, so its dictionary says nothing about names
found = collections.Counter(w for l in LANGS if l != 'de' for w in capitals[l])
names = {w for w, n in found.items() if n >= 2}
# Common first names (and Paris) that are words in one language, so only one dictionary has them just capitalized
names |= set('''frank charlie tom max paris harry ben henry billy richard maria robert roger louis robin joseph jean teddy
tara willy merlin doris dolly maxwell dirk franco gaston felix melanie elisabeth oskar markus karin sonja jens axel'''.split())
# German nouns that are surnames elsewhere, which capitals can't tell apart; alia and hal are for Alias and Hals
GERMAN_NOUNS = set('''adler april bach bart engels faust fischer fuchs geiger grimm hahn horn jude kiel klee krebs richter roth
turner zorn alia hal'''.split())

keep, drop, not_names = {}, {}, {}
for l in LANGS:
    keep[NAME[l]], drop[NAME[l]] = {}, {}
    wrong = misspelled(l, names)
    not_names[NAME[l]] = sorted(w for w in names if w not in wrong or (w in own[l] and w not in capitals[l]) or (l == 'de' and w in GERMAN_NOUNS))
    for n in LANGS:
        if n == l: continue
        bad = misspelled(l, lists[n])
        if l == 'de':
            up = misspelled(l, [w.capitalize() for w in lists[n]])
            bad = {w for w in bad if w.capitalize() in up or (w in names and w not in not_names[NAME[l]])}
        kept, dropped = [], []
        for w in lists[n]:
            here, there = rate[l].get(w, 0), rate[n].get(w, 0)
            ratio = here / there if there else (1 if here else 0)
            foreign = ratio < (OWN_SHORT if len(w) <= 3 else OWN) if w in bad else bool(there) and ratio < LEAKED
            if len(w) == 1: foreign = False
            if w in own[l]:
                if foreign: dropped.append(w)
            elif not foreign: kept.append(w)
        keep[NAME[l]][NAME[n]], drop[NAME[l]][NAME[n]] = kept, dropped
        print(l, n, 'keep', len(kept), 'drop', len(dropped), file=sys.stderr)

russian = sorted(capital_only('ru', [w for w in rate['ru'] if re.fullmatch('[а-яё]{3,}', w)]) - {w.lower() for w in json.load(open(f'{repo}/src/data/vocabTest/ru.json', encoding='utf8'))['words']})
join = lambda ws: ' '.join(ws)
data = {
    'keep': {l: {n: join(ws) for n, ws in v.items()} for l, v in keep.items()},
    'drop': {l: {n: join(ws) for n, ws in v.items()} for l, v in drop.items()},
    'names': join(sorted(names)), 'notNames': {l: join(ws) for l, ws in not_names.items()}, 'russian': join(russian),
}
json.dump(data, open(f'{repo}/src/data/knownWords.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

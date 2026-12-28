# Builds src/data/vocabTest/<lang>.json for the vocabulary test and Review's "Most common" (src/utils/vocabTest.ts)
# for languages other than French (French: scripts/build-vocab-test-list.py):
#   words: the 20,000 most common words in film and TV subtitles that the language's spelling dictionary has in
#          lower case (so names drop out); German nouns keep their capital, and a German word that is only
#          capitalized is dropped when another language's dictionary capitalizes it too (a name like Peter)
#   fakes: 3,000 made-up words from a letter 3-gram chain over the dictionary, none of them real words
# Sources (not shipped, only read here):
#   <lang>_50k.txt  https://github.com/hermitdave/FrequencyWords content/2018/<lang> (OpenSubtitles, CC BY-SA 4.0);
#                   Portuguese uses pt_br
#   dictionary      the LibreOffice Hunspell dictionary from npm dictionary-<lang> (wooorm/dictionaries), expanded
#                   to every word form with `unmunch index.dic index.aff > <lang>_dict.txt` (hunspell-tools).
#                   German: expand the lower-case stems without the o (only in compounds) and h (needs an affix)
#                   flags, and the capitalized stems keeping only their capitalized forms, then join the two, else
#                   compounding gives lower-case nouns (haus, theater) and every noun loses its capital
#                   English: dictionary-en and dictionary-en-gb expanded and joined, so both spellings stay
# Usage: python3 scripts/build-vocab-test-lists.py <lang> <freq.txt> <lang>_dict.txt out.json [other_dict.txt ...]
#   (other dictionaries, e.g. es, it, en, fr expanded the same way, only matter for German's name check)
import json, random, sys, collections

lang, freq_path, dict_path, out_path = sys.argv[1:5]
others = sys.argv[5:]
N_WORDS, N_FAKES = 20000, 3000
# Single letters that are words
SINGLES = {
    'de': set(), 'es': {'a', 'y', 'o', 'e', 'u'}, 'it': {'a', 'e', 'i', 'o'}, 'pt': {'a', 'e', 'o', 'à', 'é'},
    'ru': {'а', 'в', 'и', 'к', 'о', 'с', 'у', 'я'}, 'en': {'a'},
}[lang]
# Halves of English contractions, which subtitles split off (don't as "don" and "t")
STUBS = {
    'en': {'ain', 'aren', 'couldn', 'didn', 'doesn', 'don', 'hadn', 'hasn', 'haven', 'isn', 'll', 'mustn', 'needn',
           'shouldn', 've', 'wasn', 'weren', 'wouldn'},
}.get(lang, set())
key = (lambda w: w.lower().replace('ё', 'е')) if lang == 'ru' else (lambda w: w.lower())

freq = []
for line in open(freq_path, encoding='utf8'):
    parts = line.split()
    if parts: freq.append(parts[0])
wanted = {key(w) for w in freq}

lower = set()        # keys the dictionary has in lower case
capital = {}         # keys it has only capitalized: key -> spelling
elided = set()       # starts like l' and dell' (Italian)
sample = []          # plain words to train the made-up words on
seen_plain = 0
random.seed(7)
for line in open(dict_path, encoding='utf8', errors='ignore'):
    w = line.strip().split('/')[0]
    if not w: continue
    k = key(w)
    if "'" in w and lang == 'it':
        elided.add(k[: k.index("'") + 1])
    if k in wanted:
        if w == w.lower(): lower.add(k)
        elif w[0].isupper() and w[1:] == w[1:].lower(): capital.setdefault(k, w)
    ok_case = w == w.lower() or (lang == 'de' and w[0].isupper() and w[1:] == w[1:].lower())
    if ok_case and w.isalpha() and 5 <= len(w) <= 9:
        seen_plain += 1
        if len(sample) < 300000: sample.append(w)
        else:
            j = random.randrange(seen_plain)
            if j < 300000: sample[j] = w

# A German word only capitalized is a name when two other languages' dictionaries capitalize it too (Peter,
# Paris); one isn't enough, since English has Mann and Frau as surnames
names = set()
if lang == 'de' and others:
    found = collections.Counter()
    cands = {w for k, w in capital.items() if k not in lower}
    for path in others:
        here = set()
        for line in open(path, encoding='utf8', errors='ignore'):
            w = line.strip().split('/')[0]
            if w in cands: here.add(w)
        found.update(here)
    names = {w for w, n in found.items() if n >= 2}

def spelling(w):
    k = key(w)
    if (len(w) < 2 and w not in SINGLES) or k in STUBS: return None
    if not all(c.isalpha() or c == "'" for c in w): return None
    if w.endswith("'"): return w if w in elided else None
    if k in lower: return w
    if lang == 'de' and k in capital and capital[k] not in names: return capital[k]
    return None

words, seen = [], set()
for w in freq:
    s = spelling(w)
    if s and key(s) not in seen:
        words.append(s); seen.add(key(s))
    if len(words) == N_WORDS: break

# Made-up words: letter 3-gram chain over the dictionary's plain words
chain = collections.defaultdict(collections.Counter)
for w in sample:
    s = '^^' + w + '$'
    for i in range(len(s) - 2): chain[s[i:i + 2]][s[i + 2]] += 1
cands = set()
while len(cands) < N_FAKES * 3:
    s = '^^'
    while len(s) <= 13:
        c = chain[s[-2:]]
        ch = random.choices(list(c), weights=c.values())[0]
        if ch == '$': break
        s += ch
    w = s[2:]
    if 5 <= len(w) <= 9: cands.add(w)
# Near forms (a plural or feminine of a real word) read as real, so they go too
near = lambda w: {key(w), key(w).rstrip('s'), key(w)[:-1], key(w) + 's', key(w) + 'e', key(w) + 'a', key(w) + 'n'}
check = set().union(*(near(w) for w in cands))
real = set(wanted) & check
for line in open(dict_path, encoding='utf8', errors='ignore'):
    k = key(line.strip().split('/')[0])
    if k in check: real.add(k)
fakes = sorted(w for w in cands if not (near(w) & real))
random.shuffle(fakes)
fakes = sorted(fakes[:N_FAKES])

json.dump({'words': words, 'fakes': fakes}, open(out_path, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(lang, len(words), len(fakes), 'names dropped:', len(names))
print('top:', words[:30])
print('fakes:', random.sample(fakes, 25))

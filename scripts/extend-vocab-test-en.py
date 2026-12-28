# Lengthens src/data/vocabTest/en.json past its 20,000 subtitle words with 10,000 more, for words met in
# books and articles more than in films (connectivity, facets), and hyphenated ones (well-being). The first
# 20,000 stay as they are, since saved test answers refer to words by their place. Run after
# build-vocab-test-lists.py.
# Sources (not shipped, only read here):
#   large_en.msgpack.gz  wordfreq 3.1.1 from PyPI (Wikipedia, books, news, web, subtitles...; data CC BY-SA 4.0)
#   en_50k.txt, en_dict.txt  as for build-vocab-test-lists.py; wordfreq splits hyphenated words, so those come
#                            from the subtitles, when each part is a dictionary word
# Usage: python3 scripts/extend-vocab-test-en.py large_en.msgpack.gz en_50k.txt en_dict.txt src/data/vocabTest/en.json
import gzip, json, sys
import msgpack

written_path, freq_path, dict_path, out_path = sys.argv[1:5]
KEPT, ADDED = 20000, 10000
# Halves of contractions and abbreviations the dictionary has in lower case
SKIP = {'ain', 'aren', 'couldn', 'didn', 'doesn', 'don', 'hadn', 'hasn', 'haven', 'isn', 'll', 'mustn', 'needn',
        'shouldn', 've', 'wasn', 'weren', 'wouldn', 'fl', 'gov', 'lb', 'lbs', 'pp', 'rt', 'sci', 'tho', 'vol'}

with open(out_path, encoding='utf8') as f:
    data = json.load(f)
words = data['words'][:KEPT]
have = {w.lower() for w in words} | {f.lower() for f in data['fakes']}
lower = set()
for line in open(dict_path, encoding='utf8', errors='ignore'):
    w = line.strip().split('/')[0]
    if w == w.lower(): lower.add(w)

# Buckets of equally frequent words, the most common first
buckets = msgpack.load(gzip.open(written_path), raw=False)[1:]
written = [w for b in buckets for w in sorted(b)
           if len(w) > 2 and w.isalpha() and w in lower and w not in have and w not in SKIP]

def compound(w):
    parts = w.split('-')
    # Not stutters and noises said twice (it-it, ha-ha)
    return len(parts) > 1 and len(set(parts)) == len(parts) and all(len(p) > 1 and p in lower for p in parts)

hyphened = []
for line in open(freq_path, encoding='utf8'):
    w = line.split()[0]
    if compound(w) and w not in have: hyphened.append(w)

# The two spread evenly through each other, each still in its own order
written = written[:ADDED - len(hyphened)]
mixed = sorted([(i / len(written), w) for i, w in enumerate(written)] + [(i / len(hyphened), w) for i, w in enumerate(hyphened)])
data['words'] = words + [w for _, w in mixed]
assert len(data['words']) == KEPT + ADDED
with open(out_path, 'w', encoding='utf8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
print(len(data['words']), 'hyphenated:', len(hyphened), [w for _, w in mixed][:60])

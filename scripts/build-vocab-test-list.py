# Builds src/data/vocabTest/fr.json for the vocabulary test (src/utils/vocabTest.ts):
#   words: the 15,000 most common French words in film and TV subtitles that a French dictionary has
#          (names, English and slang drop out), plus the common elided starts like j' and qu'
#   fakes: 3,000 made-up words from a letter 3-gram chain over the dictionary, none of them real words
# Sources (not shipped, only read here):
#   fr_50k.txt   https://github.com/hermitdave/FrequencyWords content/2018/fr (OpenSubtitles, CC BY-SA 4.0)
#   index.json   npm an-array-of-french-words@2.0.0 (MIT), ~336,000 French words
# Usage: python3 scripts/build-vocab-test-list.py index.json fr_50k.txt src/data/vocabTest/fr.json
import json, random, sys, collections, unicodedata
dict_path, freq_path, out_path = sys.argv[1:4]
d=set(json.load(open(dict_path,encoding='utf8')))
d_oe={w.replace('oe','œ') for w in d}
freq=[l.split()[0] for l in open(freq_path,encoding='utf8')]
extra={"aujourd'hui","ok","c'","l'","j'","d'","qu'","n'","t'","m'","s'","quelqu'","jusqu'","lorsqu'","puisqu'"}
def ok(w):
    if len(w)<2 and w not in ('a','à','y','ô'): return False
    if any(c.isdigit() for c in w) or '-' in w or (w.endswith("'") and w not in extra): return False
    return w in d or w in d_oe or w in extra
words=[]
seen=set()
for w in freq:
    if w in seen: continue
    if ok(w): words.append(w); seen.add(w)
    if len(words)==15000: break
# Made-up words: letter 3-gram chain over the dictionary's plain words, none a real word
random.seed(7)
train=[w for w in d if w.isalpha() and 5<=len(w)<=9 and w==w.lower()]
chain=collections.defaultdict(collections.Counter)
for w in train:
    s='^^'+w+'$'
    for i in range(len(s)-2): chain[s[i:i+2]][s[i+2]]+=1
real=d|set(freq)|d_oe
fakes=set()
while len(fakes)<3000:
    s='^^'
    while True:
        c=chain[s[-2:]]
        ch=random.choices(list(c),weights=c.values())[0]
        if ch=='$': break
        s+=ch
        if len(s)>13: break
    w=s[2:]
    if 5<=len(w)<=9 and w not in real and not any(w.startswith(r) and len(r)>=len(w)-1 for r in ()) :
        # skip near-plurals/feminines of real words, which read as real
        if w.rstrip('s') in real or w[:-1] in real or (w+'s') in real or (w+'e') in real: continue
        fakes.add(w)
fakes=sorted(fakes)
json.dump({'words':words,'fakes':fakes},open(out_path,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
print(len(words),len(fakes)); print(random.sample(fakes,40))

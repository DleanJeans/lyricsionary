# Builds src/features/cefrlex/data/<lang>.json (LYR-490) from a CEFRLex list:
#   words: each base word's frequency per level, A1 on (ELELex and EFLLex stop at C1), added up over its parts of speech
#   levels: where the list names a level itself (FLELex's Beacco one), the lowest among its parts of speech
#   forms: the other forms of those words that come up in film and TV subtitles, to their base word
# Sources (not shipped, only read here):
#   list      https://cental.uclouvain.be/cefrlex/download/ (FleLex_TT_Beacco, ELELex, EFLLex), CC BY-NC-SA 4.0
#   freq.txt  https://github.com/hermitdave/FrequencyWords content/2018/<lang>/<lang>_50k.txt
#   dict      the Hunspell dictionary from npm dictionary-<lang>: the folder's index, without .aff/.dic
# Needs the hunspell program (apt install hunspell), which names each form's base word (-s)
# Usage: python3 scripts/build-cefrlex.py <source name> <list.tsv> <freq.txt> <dict> out.json
import csv, json, re, subprocess, sys

source, list_path, freq_path, dictionary, out_path = sys.argv[1:6]
LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2']

# Forms of the commonest irregular words, which the dictionaries don't tie to their base word
IRREGULAR = {
    'FLELex': {
        'oeil': 'yeux', 'le': 'la les', 'ce': 'cet cette ces', 'mon': 'ma mes', 'ton': 'ta tes', 'son': 'sa ses',
        'notre': 'nos', 'votre': 'vos', 'il': 'ils', 'elle': 'elles', 'au': 'aux', 'un': 'une des',
    },
    'ELELex': {
        'ser': 'soy eres es somos sois son era eras éramos eran fui fuiste fue fuimos fueron seré serás será seremos serán sea seas sean sería sido siendo',
        'ir': 'voy vas va vamos vais van iba ibas íbamos iban vaya vayas vayan ido yendo',
        'estar': 'estoy estás está estamos estáis están estaba estaban estuve estuvo esté estés estén',
        'haber': 'he has ha hemos han había habían hay haya hubo hubiera habría',
        'poder': 'puedo puedes puede pueden podría podrías podía pueda', 'hacer': 'hizo hice', 'decir': 'dicho',
        'él': 'ella ellos ellas', 'tu': 'tus', 'su': 'sus',
    },
    'EFLLex': {
        'be': 'am is are was were been being', 'have': 'has had having', 'do': 'does did done doing',
        'go': 'goes went gone', 'say': 'said', 'get': 'got gotten', 'make': 'made', 'know': 'knew known',
        'take': 'took taken', 'see': 'saw seen', 'come': 'came', 'think': 'thought', 'give': 'gave given',
        'find': 'found', 'tell': 'told', 'feel': 'felt', 'leave': 'left', 'man': 'men', 'woman': 'women',
        'child': 'children', 'foot': 'feet',
    },
}[source]

def normalize(word):
    return word.strip().lower().replace('\u2019', "'").replace('\u0153', 'oe').replace('_', ' ')

with open(list_path, encoding='utf-8-sig', newline='') as f:
    sample = f.readline()
    f.seek(0)
    rows = csv.DictReader(f, delimiter='\t' if '\t' in sample else ',', quoting=csv.QUOTE_NONE if '\t' in sample and not sample.lstrip().startswith('"') else csv.QUOTE_MINIMAL)
    names = rows.fieldnames
    word_column = next(n for n in names if n.strip().lower() in ('word', 'lemma'))
    # The column of a level's frequency: the one naming the level, apart from the total's
    columns = []
    for level in LEVELS:
        # freq_A1 or level_freq@a1, not nb_doc@a1 or a book's column
        found = [n for n in names if re.fullmatch(rf'(level_)?freq[_@]{level}', n.lower())]
        if not found:
            break
        columns.append(found[0])
    if len(columns) < 5:
        sys.exit(f'No frequency columns for A1 to C1 in {names}')
    words, levels = {}, {}
    for row in rows:
        word = normalize(row[word_column] or '')
        if not word:
            continue
        freqs = [float(row[c]) if row[c] not in (None, '', '-') else 0.0 for c in columns]
        level = (row.get('level') or '').lower()
        if level in LEVELS:
            levels[word] = min(levels.get(word, 5), LEVELS.index(level))
        kept = words.setdefault(word, [0.0] * len(columns))
        words[word] = [a + b for a, b in zip(kept, freqs)]
# A decimal is enough for the chart, and a tiny frequency must not round to "never"
words = {w: [round(f, 1) or (0.1 if f > 0 else 0) for f in freqs] for w, freqs in words.items() if any(freqs)}

levels = {w: n for w, n in levels.items() if w in words}

with open(freq_path, encoding='utf-8') as f:
    seen = [normalize(line.split()[0]) for line in f if line.strip()]
asked = [w for w in seen if w not in words and ' ' not in w]
out = subprocess.run(['hunspell', '-d', dictionary, '-i', 'utf-8', '-s'], input='\n'.join(asked), capture_output=True, text=True, check=True).stdout
forms = {}
for line in out.splitlines():
    parts = line.split()
    if len(parts) != 2:
        continue
    form, stem = normalize(parts[0]), normalize(parts[1])
    if form in words or stem not in words:
        continue
    # Of two base words (suis: être, suivre), the more used one
    if form not in forms or sum(words[stem]) > sum(words[forms[form]]):
        forms[form] = stem

for stem, spelled in IRREGULAR.items():
    for form in spelled.split():
        if stem in words and form not in words:
            forms[form] = stem

with open(out_path, 'w', encoding='utf-8') as f:
    json.dump({'source': source, 'words': words, **({'levels': levels} if levels else {}), 'forms': forms}, f, ensure_ascii=False, separators=(',', ':'))
print(f'{len(words)} words, {len(forms)} forms')

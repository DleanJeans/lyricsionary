# Looks words up on English Wiktionary and keeps each one's categories for a language, to tell which
# words have an entry in that language (and as what: noun, verb form, proper noun...).
# Usage: python3 check-wiktionary.py words.txt French out.json
# words.txt has one word per line. out.json maps each word to its categories for the language
# ("Category:French nouns" -> "nouns"), or to null when Wiktionary has no page for it at all.
import json, sys, time, urllib.parse, urllib.request
words_path, language, out_path = sys.argv[1:4]
words = [l.strip() for l in open(words_path, encoding='utf8') if l.strip()]
UA = 'LyricsionaryBuild/1.0 (vocabulary test word list; one-off batch)'
prefix = 'Category:' + language + ' '
try:
    out = json.load(open(out_path, encoding='utf8'))
except Exception:
    out = {}
todo = [w for w in dict.fromkeys(words) if w not in out]
print(len(words), 'words,', len(todo), 'to look up', flush=True)
for i in range(0, len(todo), 50):
    batch = todo[i:i + 50]
    params = {'action': 'query', 'format': 'json', 'formatversion': '2', 'prop': 'categories',
              'cllimit': 'max', 'clshow': '!hidden', 'titles': '|'.join(batch)}
    pages, normalized = {}, {}
    while True:
        url = 'https://en.wiktionary.org/w/api.php?' + urllib.parse.urlencode(params)
        for attempt in range(5):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': UA})
                data = json.load(urllib.request.urlopen(req, timeout=60))
                break
            except Exception as e:
                print('retry', attempt, e, flush=True); time.sleep(5 * (attempt + 1))
        else:
            raise SystemExit('Wiktionary not reachable')
        q = data.get('query', {})
        for n in q.get('normalized', []): normalized[n['from']] = n['to']
        for p in q.get('pages', []):
            entry = pages.setdefault(p['title'], None if p.get('missing') or p.get('invalid') else [])
            if entry is not None:
                entry += [c['title'][len(prefix):] for c in p.get('categories', []) if c['title'].startswith(prefix)]
        if 'continue' not in data: break
        params.update(data['continue'])
    for w in batch:
        out[w] = pages.get(normalized.get(w, w))
    json.dump(out, open(out_path, 'w', encoding='utf8'), ensure_ascii=False)
    print(i + len(batch), '/', len(todo), flush=True)
    time.sleep(0.5)
print('done')

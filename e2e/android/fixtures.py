"""Made-up songs, words and books. The repository and the run's results are public: never put real data here."""
import json
import time
import zipfile

BOOK_TITLE = 'Emulator Testbuch'
FIRST_CHAPTER = 'Kapitel 1: Der lange Weg in den Garten'
FIRST_SENTENCE = 'Der alte Hund rennt heute schnell durch meinen Garten.'
SONG_TITLE = 'Lied vom Testgarten'
NEW_MARKER = 'Dies ist die zweite Fassung.'


def make_epub(path, second=False, chapters=120, paragraphs=300, title=BOOK_TITLE):
    """A big German book. `second` is the same book with a paragraph more in each chapter, for a reimport."""
    names = [f'c{i}' for i in range(chapters)]
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('mimetype', 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
        z.writestr('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        items = ''.join(f'<item id="{n}" href="{n}.xhtml" media-type="application/xhtml+xml"/>' for n in names)
        spine = ''.join(f'<itemref idref="{n}"/>' for n in names)
        z.writestr('content.opf', f'<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>{title}</dc:title><dc:creator>Test Autor</dc:creator><dc:language>de</dc:language></metadata><manifest>{items}</manifest><spine>{spine}</spine></package>')
        for i, name in enumerate(names):
            heading = FIRST_CHAPTER if i == 0 else f'Kapitel {i + 1}'
            body = [f'<p>{FIRST_SENTENCE}</p>'] if i == 0 else []
            body += [f'<p>Am Morgen {i} {p} liest die Frau ein Buch. Der Junge spielt mit dem Ball im Hof. Alle warten auf den Sommer.</p>' for p in range(paragraphs)]
            if second:
                body.append(f'<p>{NEW_MARKER}</p>')
            z.writestr(f'{name}.xhtml', f'<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>{heading}</title></head><body><h1>{heading}</h1>{"".join(body)}</body></html>')


def _word(index, context):
    now = int(time.time() * 1000)
    letters = 'abcdefghijklmnoprstu'
    word = 'Test' + ''.join(letters[(index // 20 ** k) % 20] for k in range(3))
    return {'id': f'word-{index}', 'word': word, 'language': 'German', 'pronunciation': '', 'savedAt': now, 'lastLookedUp': now,
            'contexts': [{'context': f'{word} {FIRST_SENTENCE}', 'definition': f'made-up meaning {index}', 'fromSong': True, **context}]}


def song_storage():
    now = int(time.time() * 1000)
    lyrics = '\n'.join(['Die Sonne scheint im Garten', 'Der Hund rennt durch das Gras', 'Wir singen heute leise', 'Und morgen wieder laut'] * 3)
    song = {'id': 'song-1', 'songName': SONG_TITLE, 'artistName': 'Die Emulatoren', 'originalLyrics': lyrics, 'originalLanguages': ['German'],
            'translations': [], 'createdAt': now, 'updatedAt': now, 'lastOpenedAt': now, 'openCount': 1}
    return {
        '@lyricsionary_songs': json.dumps([song]),
        '@lyricsionary_words': json.dumps([_word(i, {'songId': 'song-1', 'songName': SONG_TITLE}) for i in range(20)]),
        # Books mode starts without the launch review, which would cover the screens
        '@lyricsionary_app_mode': 'books',
    }


# About the size of a real user's library, for the loading times
LOAD_TITLE = 'Emulator Lastbuch'


def load_storage():
    """2,300 saved words and 116 songs, with the loading timer on and its list emptied."""
    now = int(time.time() * 1000)
    lines = [' '.join(f'wort{(line * 7 + i) % 900}' for i in range(7)) for line in range(40)]
    songs = [{'id': f'song-{n}', 'songName': f'Testlied {n}', 'artistName': 'Die Emulatoren', 'originalLyrics': '\n'.join(lines[n % 10:] + lines[:n % 10]),
              'originalLanguages': ['German'], 'translations': [], 'createdAt': now, 'updatedAt': now} for n in range(116)]
    return {
        '@lyricsionary_songs': json.dumps(songs),
        '@lyricsionary_words': json.dumps([_word(i, {'songId': f'song-{i % 116}', 'songName': f'Testlied {i % 116}'}) for i in range(2300)]),
        '@lyricsionary_load_timer': '1',
        '@lyricsionary_load_log': '[]',
    }


def big_words(book_id, count=6000):
    """Enough saved words from one book to pass 2 MB, Android's usual limit for one saved value (LYR-475)."""
    return json.dumps([_word(i, {'bookId': book_id, 'bookTitle': BOOK_TITLE, 'bookAt': {'chapter': i % 50, 'paragraph': i % 200}}) for i in range(count)])


# Inflected words whose Wiktionary pages only say what they are forms of (LYR-500)
FORMS = {'fragt': 'German', 'gegangen': 'German', 'Kinder': 'German', 'veux': 'French', 'amies': 'French'}
UNSAVED_FORMS = [('sagt', 'German'), ('mangeons', 'French')]


def form_storage():
    """The forms saved without a base form, and the Word Editor on its Word tab."""
    now = int(time.time() * 1000)
    words = [{'id': f'form-{i}', 'word': word, 'language': language, 'pronunciation': '', 'savedAt': now - i, 'lastLookedUp': now - i, 'contexts': []}
             for i, (word, language) in enumerate(FORMS.items())]
    return {'@lyricsionary_words': json.dumps(words), '@lyricsionary_word_tab': json.dumps('word')}


def tab_storage():
    """12 listed books (no text) and 150 snippets, to time switching between them (LYR-493)."""
    now = int(time.time() * 1000)
    books = [{'id': f'probe-{i}', 'title': f'Probebuch {i}', 'author': 'Test Autor', 'format': 'epub', 'fileHash': f'probe-{i}',
              'languages': ['German'], 'chapters': [{'title': 'Kapitel 1', 'paragraphs': 10}], 'wordCount': 60000,
              'importedAt': now - i * 1000, 'position': {'chapter': 0, 'paragraph': 0}} for i in range(12)]
    snippets = [{'id': f'snippet-{i}', 'text': f'{i}. {FIRST_SENTENCE} Der Junge spielt mit dem Ball im Hof. Alle warten auf den Sommer.',
                 'language': 'German', 'sourceKind': 'comment', 'sourceName': 'jemand', 'createdAt': now - i * 1000, 'updatedAt': now}
                for i in range(150)]
    return {'@lyricsionary_books': json.dumps(books), '@lyricsionary_snippets': json.dumps(snippets), '@lyricsionary_app_mode': 'books'}


# LYR-515: a library like a real one, where the lyrics and the book are made of the saved words
PERF_SONG = 'Leistungslied'
PERF_BOOK = 'Leistungsbuch'


def perf_library():
    """Storage and book text: 2,000 saved words with progress, 114 songs and a 110,000-word book made of them."""
    import random
    rnd = random.Random(5)
    day = 86_400_000
    now = int(time.time() * 1000)
    parts = ['ba', 'le', 'mi', 'ro', 'tus', 'ken', 'ga', 'fel', 'no', 'wer', 'sa', 'dil', 'hu', 'mer', 'pro', 'ti', 'lan', 'ge']
    vocabulary = []
    while len(vocabulary) < 4000:
        word = ''.join(rnd.choice(parts) for _ in range(rnd.choice((1, 2, 2, 3, 3))))
        if word not in vocabulary:
            vocabulary.append(word)
    # Three languages, each with its own third of the words, like a learner of several
    languages = ['German', 'French', 'Spanish']
    pick = lambda k: vocabulary[min(1332, int(rnd.paretovariate(0.55)) + rnd.randrange(12) - 1) * 3 + k]
    line = lambda low, high, k=0: ' '.join(pick(k) for _ in range(rnd.randint(low, high))).capitalize()
    songs = []
    for n in range(114):
        lines = [line(5, 9, n % 3) for _ in range(44)]
        songs.append({'id': f'song-{n}', 'songName': f'{PERF_SONG} {n}', 'artistName': 'Die Emulatoren', 'originalLyrics': '\n'.join(lines),
                      'originalLanguages': [languages[n % 3]], 'translations': [{'id': f'tr-{n}', 'language': 'English', 'lyrics': '\n'.join(line(5, 9) for _ in lines)}],
                      'createdAt': now - n * day, 'updatedAt': now - n * day, 'lastOpenedAt': now - n * day, 'openCount': 1})
    types = ['meaning', 'lyric', 'lyric-blind', 'meaning-ipa', 'lyric-typed', 'lyric-ipa']
    words = []
    for i, word in enumerate(vocabulary[:2000]):
        song = songs[(i % 38) * 3 + i % 3]
        at = now - rnd.randint(1, 60) * day
        words.append({'id': f'word-{i}', 'word': word, 'language': languages[i % 3], 'pronunciation': f'/{word}/', 'savedAt': at, 'lastLookedUp': at, **({'emoji': '🌱'} if i % 3 == 0 else {}),
                      'quizTypes': {t: {'correct': rnd.random() < 0.7, 'at': at} for t in types if rnd.random() < 0.5},
                      'masteryLevel': ['Seen', 'Recognized', 'Recalled', 'Known'][i % 4],
                      'history': [{'at': at + k * 1000, 'kind': 'quiz', 'correct': k % 3 != 0} for k in range(8)],
                      'contexts': [{'context': song['originalLyrics'].split('\n')[i % 44], 'definition': f'meaning {i}', 'fromSong': True, 'songId': song['id'], 'songName': song['songName']} for _ in range(1 + i % 2)]})
    chapters = [{'title': f'Kapitel {c + 1}', 'paragraphs': [[line(6, 18) + '.' for _ in range(rnd.randint(1, 5))] for _ in range(110)]} for c in range(30)]
    book = {'id': 'perf-book', 'title': PERF_BOOK, 'author': 'Test Autor', 'format': 'epub', 'fileHash': 'perf', 'languages': ['German'], 'parser': 2,
            'chapters': [{'title': c['title'], 'paragraphs': len(c['paragraphs'])} for c in chapters], 'wordCount': 110000, 'importedAt': now - 90 * day, 'lastOpenedAt': now - 89 * day,
            'position': {'chapter': 2, 'paragraph': 20}}
    return {
        '@lyricsionary_songs': json.dumps(songs), '@lyricsionary_words': json.dumps(words), '@lyricsionary_books': json.dumps([book]),
        '@lyricsionary_perf_log': '1', '@lyricsionary_skills_migrated': '1', '@lyricsionary_senses_migrated': '1', '@lyricsionary_case_twins_merged': '1',
    }, json.dumps({'bookId': 'perf-book', 'chapters': chapters})

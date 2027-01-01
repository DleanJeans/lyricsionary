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


def guess_word():
    """A word of the first sentence and of the song, saved a day ago with a meaning at 0%, so its card asks to guess it."""
    before = int(time.time() * 1000) - 86_400_000
    return {'id': 'word-guess', 'word': 'Hund', 'language': 'German', 'pronunciation': '', 'savedAt': before, 'lastLookedUp': before,
            'contexts': [{'context': FIRST_SENTENCE, 'definition': 'dog', 'fromSong': True}]}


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


def list_storage():
    """40 songs in four languages, a list long enough to scroll under the Library's filter rows (LYR-553)."""
    now = int(time.time() * 1000)
    languages = ['German', 'French', 'Italian', 'Spanish']
    songs = [{'id': f'list-{n}', 'songName': f'Listenlied {n}', 'artistName': 'Die Emulatoren', 'originalLyrics': 'la la', 'originalLanguages': [languages[n % 4]],
              'translations': [], 'createdAt': now - n * 1000, 'updatedAt': now} for n in range(40)]
    return {'@lyricsionary_songs': json.dumps(songs)}


def bar_words():
    """Words enough to scroll, and one with lines enough to scroll in the Word Editor (LYR-566)."""
    now = int(time.time() * 1000)
    hund = {'id': 'word-bars', 'word': 'Hund', 'language': 'German', 'pronunciation': '/hʊnt/', 'savedAt': now, 'lastLookedUp': now,
            'contexts': [{'context': f'{FIRST_SENTENCE} Zeile {n}', 'definition': 'dog', 'songName': SONG_TITLE} for n in range(8)]}
    return json.dumps([hund, *(_word(i, {'songId': 'song-1', 'songName': SONG_TITLE}) for i in range(40))])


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


def suggest_storage():
    """A French word whose meaning is one of Wiktionary's, and the Word Editor on its Meanings tab (LYR-563)."""
    now = int(time.time() * 1000)
    word = {'id': 'word-suggest', 'word': 'éternel', 'language': 'French', 'pronunciation': '', 'savedAt': now, 'lastLookedUp': now,
            'contexts': [{'context': 'Un amour éternel', 'definition': 'eternal', 'partOfSpeech': 'adjective'}]}
    return {'@lyricsionary_words': json.dumps([word]), '@lyricsionary_word_tab': json.dumps('meanings')}


def shake_storage():
    """A saved French word whose long line holds an unsaved one, so opening that adds a row over the line's card (LYR-564)."""
    now = int(time.time() * 1000)
    line = ('Nous faisons de notre mieux pour rester en forme : nous prenons des vitamines, nous nous inscrivons à des cours de danse, '
            'nous changeons de menu encore et encore, nous payons des tests, et nous nous tournons vers des conseils ou des thérapies '
            'alternatives pour le corps et la tête.')
    english = ('We do our best to stay in shape: we take vitamins, we sign up for dance classes, we change menus again and again, '
               'we shell out for tests, and we turn to advice or alternative therapies for the body and the head.')
    song = {'id': 'song-shake', 'songName': 'Essai', 'artistName': 'Die Emulatoren', 'originalLyrics': f'{line}\nEncore', 'originalLanguages': ['French'],
            'translations': [{'language': 'English', 'lyrics': f'{english}\nAgain'}], 'createdAt': now, 'updatedAt': now}
    word = {'id': 'word-shake', 'word': 'payons', 'language': 'French', 'pronunciation': '/x/', 'savedAt': now, 'lastLookedUp': now,
            'contexts': [{'context': line, 'definition': 'shell out', 'partOfSpeech': 'verb', 'fromSong': True, 'songId': 'song-shake', 'songName': 'Essai',
                          'occurrence': 1, 'translation': english}]}
    return {'@lyricsionary_songs': json.dumps([song]), '@lyricsionary_words': json.dumps([word]), '@lyricsionary_word_tab': json.dumps('meanings')}


SYNONYM_SONG = 'Synonymlied'


def synonym_storage():
    """A song with two saved French verbs at 0%: one to guess by another meaning's synonym, one with synonyms to follow (LYR-568)."""
    before = int(time.time() * 1000) - 86_400_000
    lines = ['nous inscrivons nos noms', 'elle humilie son ami']
    song = {'id': 'song-syn', 'songName': SYNONYM_SONG, 'artistName': 'Die Emulatoren', 'originalLyrics': '\n'.join(lines), 'originalLanguages': ['French'],
            'translations': [], 'createdAt': before, 'updatedAt': before, 'lastOpenedAt': before, 'openCount': 1}
    words = [{'id': f'word-{word}', 'word': word, 'language': 'French', 'pronunciation': '/x/', 'savedAt': before, 'lastLookedUp': before,
              'contexts': [{'context': line, 'definition': definition, 'partOfSpeech': 'verb', 'fromSong': True, 'songId': 'song-syn', 'songName': SYNONYM_SONG}]}
             for word, definition, line in (('inscrivons', 'inscribe', lines[0]), ('humilie', 'humiliate', lines[1]))]
    return {'@lyricsionary_songs': json.dumps([song]), '@lyricsionary_words': json.dumps(words), '@lyricsionary_word_tab': json.dumps('meanings')}


def quiz_storage():
    """Due words in three languages, each with a translated line, for the sidebar's Quick quiz (LYR-658)."""
    now = int(time.time() * 1000)
    sets = {'French': (('porte', 'door'), ('chat', 'cat'), ('chien', 'dog'), ('pomme', 'apple'), ('lune', 'moon'), ('fleur', 'flower')),
            'German': (('Haus', 'house'), ('Baum', 'tree'), ('Brot', 'bread'), ('Tisch', 'table'), ('Stuhl', 'chair'), ('Buch', 'book')),
            'Italian': (('casa', 'home'), ('gatto', 'kitten'), ('cane', 'puppy'), ('tavolo', 'desk'), ('pane', 'loaf'), ('libro', 'volume'))}
    songs, words = [], []
    for language, pairs in sets.items():
        lines = [f'{word} stands in this long enough line of the made up {language} song' for word, _ in pairs]
        songs.append({'id': f'quiz-{language}', 'songName': f'{language} Testlied', 'artistName': 'Die Emulatoren', 'originalLyrics': '\n'.join(lines),
                      'originalLanguages': [language], 'createdAt': now, 'updatedAt': now,
                      'translations': [{'language': 'English', 'lyrics': '\n'.join(f'The line about the {meaning}, translated' for _, meaning in pairs)}]})
        words += [{'id': f'{language}-{word}', 'word': word, 'language': language, 'pronunciation': '', 'savedAt': now - 86_400_000, 'lastLookedUp': now,
                   'contexts': [{'context': line, 'definition': meaning, 'songId': f'quiz-{language}', 'songName': f'{language} Testlied'}]}
                  for (word, meaning), line in zip(pairs, lines)]
    return {'@lyricsionary_songs': json.dumps(songs), '@lyricsionary_words': json.dumps(words), '@lyricsionary_app_mode': 'books'}


def streak_storage():
    """12 words quizzed on different days in each of 3 languages, so their calendars share no pattern (LYR-577)."""
    now = int(time.time() * 1000)
    words = []
    for language, met, some in (('French', range(20), ()), ('German', (1, 2, 3, 4, 8, 9, 14, 21), (0, 5, 10)), ('Italian', (2, 6, 7), (0, 1, 3, 4, 12))):
        for i in range(12):
            # Every word on a goal day, 3 of them on a day with only some words
            days = sorted({*met, *(some if i < 3 else ())}, reverse=True)
            history = [{'at': now - day * 86_400_000 - 60_000, 'kind': 'meaning', 'correct': True} for day in days]
            words.append({**_word(i, {}), 'id': f'{language}-{i}', 'language': language, 'history': history})
    return {'@lyricsionary_words': json.dumps(words), '@lyricsionary_app_mode': 'books'}


# Long enough, in the bigger text of one line alone, that the menu would cover its end
MENU_LINE = 'Der Junge spielt heute mit dem Ball im Hof und alle Kinder warten schon lange auf den warmen Sommer mit viel Sonne'
MENU_TRANSLATION = 'The boy is playing with the ball in the yard today and all the children have long been waiting for the warm summer with much sunshine'


def menu_storage():
    """A translated song long enough to scroll, whose line in the middle is held for its menu (LYR-585)."""
    now = int(time.time() * 1000)
    rows = [(f'Zeile {i} vom Garten', f'Row {i} of the garden') for i in range(24)]
    rows[12] = (MENU_LINE, MENU_TRANSLATION)
    song = {'id': 'song-1', 'songName': SONG_TITLE, 'artistName': 'Die Emulatoren', 'originalLyrics': '\n'.join(a for a, _ in rows), 'originalLanguages': ['German'],
            'translations': [{'language': 'English', 'lyrics': '\n'.join(b for _, b in rows)}], 'createdAt': now, 'updatedAt': now, 'lastOpenedAt': now, 'openCount': 1}
    return {'@lyricsionary_songs': json.dumps([song])}


LEVEL_SONG = 'Chanson du test'
LEVEL_WORD, LEVEL_MEANING = 'marteau', 'hammer'


def _skilled(word, meaning, points, line=None):
    """A French word with these points (0, 25, 50 or 100) in each skill, answered just now, so it isn't due."""
    now = int(time.time() * 1000)
    before = now - 86_400_000
    song = {'songId': 'song-level', 'songName': LEVEL_SONG} if line else {}
    carry = {skill: {'easy': min(2, n // 25), 'hard': max(0, n - 50) // 25} for skill, n in points.items()}
    return {'id': f'word-{word}', 'word': word, 'language': 'French', 'pronunciation': '/x/', 'savedAt': before, 'lastLookedUp': before, 'skillCarry': carry,
            'quiz': {'correct': 1, 'wrong': 0, 'streak': 1, 'lastAnsweredAt': now, 'lastCorrectAt': now},
            'contexts': [{'context': line or f'voici {word} encore', 'definition': meaning, 'fromSong': bool(line), **song}]}


def level_storage(average=False, review=False):
    """One French word from A1, 500 words, in Meaning, and in the average too when asked: listed words, and one to answer.
    Only that one is due for a review; for a guess they all are, so the review asks how many and leaves the song open (LYR-580)."""
    now = int(time.time() * 1000)
    lines = ['le marteau tombe dans la nuit', 'le vent chante sur la colline', 'nous marchons vers la mer', 'et le jour revient']
    song = {'id': 'song-level', 'songName': LEVEL_SONG, 'artistName': 'Die Emulatoren', 'originalLyrics': '\n'.join(lines), 'originalLanguages': ['French'],
            'translations': [], 'createdAt': now, 'updatedAt': now, 'lastOpenedAt': now, 'openCount': 1}
    letters = 'abcdefghijklmnoprstu'
    made_up = lambda i: 'mot' + ''.join(letters[(i // 20 ** k) % 20] for k in range(3))
    others = [('bougie', 'candle'), ('fenetre', 'window'), ('montagne', 'mountain'), ('chapeau', 'hat'), ('fromage', 'cheese'), ('lanterne', 'lantern')]
    rows = [_skilled(word, meaning, {'meaning': 100, 'writing': 100, 'speaking': 100}) for word, meaning in others]
    if average:
        # Listening stays at 0 without recordings, so Writing and Speaking make up for it: 499 + 749 + 749 of the 1,998 it takes
        rows += [_skilled(made_up(i), f'made-up meaning {i}', {'meaning': 100 if i < 499 - len(others) else 0, 'writing': 100, 'speaking': 100}) for i in range(748 - len(others))]
    asked = _skilled(LEVEL_WORD, LEVEL_MEANING, {'meaning': 25 if review else 0, **({'writing': 100, 'speaking': 100} if average else {})}, lines[0])
    for word in [asked] if review else [asked, *rows]:
        del word['quiz']
    listed = [] if average else [made_up(i) for i in range(499 - len(others))]
    return {
        '@lyricsionary_songs': json.dumps([song]),
        '@lyricsionary_words': json.dumps([asked, *rows]),
        '@lyricsionary_known_lists': json.dumps({'french': listed}),
        '@lyricsionary_levels_reached': '{}',
        '@lyricsionary_review_progress': '{}',
        '@lyricsionary_review_skills': json.dumps(['Meaning']),
        '@lyricsionary_review_source': 'all',
        '@lyricsionary_app_mode': 'books',
    }


def step_storage(review=False):
    """One French word from A0.3, 150 words, in Meaning, with A0.2 reached before (LYR-583)."""
    storage = level_storage(review=review)
    listed = json.loads(storage['@lyricsionary_known_lists'])['french']
    return {**storage, '@lyricsionary_known_lists': json.dumps({'french': listed[:143]}), '@lyricsionary_levels_reached': json.dumps({'french|meaning|step': 2})}



def reach_storage():
    """step_storage's word one right answer from A0.3, with the other words and some Italian ones due too, so Review shows its setup and not the word itself (LYR-591)."""
    storage = step_storage(review=True)
    words = json.loads(storage['@lyricsionary_words'])
    for word in words:
        word.pop('quiz', None)
    italian = [{**_skilled(word, meaning, {}), 'language': 'Italian', 'quiz': None} for word, meaning in (('finestra', 'window'), ('formaggio', 'cheese'), ('cappello', 'hat'), ('montagna', 'mountain'), ('lanterna', 'lantern'), ('candela', 'candle'))]
    for word in italian:
        del word['quiz']
    # Meaning alone, as several skills show and go for their average
    return {**storage, '@lyricsionary_words': json.dumps([*words, *italian]), '@lyricsionary_review_skills': json.dumps(['meaning'])}


def beginner_storage(asked_before=()):
    """One French word due in a language below A1, its Meaning quizzes in `asked_before` answered right already (LYR-592)."""
    storage = level_storage(review=True)
    words = json.loads(storage['@lyricsionary_words'])
    words[0]['skillCarry'] = {}
    words[0]['contexts'][0]['translation'] = 'the hammer falls in the night'
    words[0]['quizTypes'] = {quiz: {'correct': True, 'at': words[0]['savedAt']} for quiz in asked_before}
    return {**storage, '@lyricsionary_words': json.dumps(words), '@lyricsionary_known_lists': '{}'}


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

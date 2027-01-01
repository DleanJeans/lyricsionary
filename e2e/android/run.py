"""
The emulator test: opens the main screens with made-up data, then the Read header, a dragged phrase and a big
book's reimport. Run with an emulator up and the app installed; screenshots, the log and summary.md go to
e2e-results/. Exits 1 when a check fails or the app crashes.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import traceback

import device
import fixtures
import press
from device import find, screen, shell, tap, wait

notes = []


def note(text):
    print(text, flush=True)
    notes.append(f'  - {text}')


def alive(where):
    assert device.pid(), f'the app is not running after {where}'
    crashed = find(r'(Something went wrong|The app crashed last time|.*keeps stopping|.*isn\'t responding)')
    assert not crashed, f'crash screen after {where}: {crashed[0]}'


def seed():
    # The empty app opens on the setup of a new profile (LYR-610)
    device.launch()
    wait(r"What's your native language\?", 120)
    device.screenshot('00-setup')
    time.sleep(5)
    device.stop()
    device.write_storage(fixtures.song_storage())


def push_books():
    with tempfile.TemporaryDirectory() as folder:
        for name, second in (('testbuch-eins.epub', False), ('testbuch-zwei.epub', True)):
            path = os.path.join(folder, name)
            fixtures.make_epub(path, second)
            device.adb('push', path, f'/sdcard/Download/{name}')
    shell('content call --uri content://media --method scan_volume --arg external_primary', check=False)


def pick_file(name):
    """Picks a file in Android's own file picker, going to Downloads when it opens elsewhere."""
    end = time.time() + 60
    while time.time() < end:
        nodes = screen()
        files = find(re.escape(name), nodes)
        if files:
            device.tap_at(*files[0].center)
            time.sleep(2)
            return
        roots = find(r'Show roots', nodes)
        if roots:
            device.tap_at(*roots[0].center)
            time.sleep(1)
            tap(r'Downloads', 10)
        time.sleep(1)
    raise AssertionError(f'{name} not found in the file picker')


# A book's card on the phone is one button, read as its title, author and place together
BOOK_CARD = rf'.*{fixtures.BOOK_TITLE}, Test Autor.*'


def open_book():
    tap(r'Books')
    tap(BOOK_CARD, 30)
    wait(r'Chapters', 90)
    time.sleep(3)


def open_library():
    """From closed to the Library's books. A cold start lands on Learn whatever address opened it (LYR-494)."""
    device.stop()
    device.launch()
    wait(r'Library', 120)
    time.sleep(3)
    device.launch('lyricsionary://books')


def seconds_until_drawn(url):
    """From closed to something on screen. A blank screen's picture is small; reading the screen's text would slow the app."""
    device.stop()
    started = time.time()
    shell(f"am start -a android.intent.action.VIEW -d '{url}' {device.PACKAGE}")
    time.sleep(1)
    while len(device.adb('exec-out', 'screencap', '-p')) < 50_000:
        assert time.time() - started < 180, f'{url} still blank after 3 minutes'
        time.sleep(1)
    return time.time() - started


def test_screens():
    # The app opens on Learn with its launch review (LYR-494), whatever address opened it; the Library opens after
    device.launch()
    wait(r'Library', 120)
    time.sleep(3)
    device.screenshot('00-start')
    alive('the start')
    device.launch('lyricsionary://books')
    wait(r'No books yet.*', 60)
    device.screenshot('01-books-empty')
    alive('the start')
    # The Library's lists are kept built, the others hidden (LYR-493, LYR-494): each switch must show only its own
    tap(r'Snippets')
    wait(r'Nothing here yet.*', 30)
    device.screenshot('01b-snippets-empty')
    tap(r'Books')
    wait(r'No books yet.*', 30)
    device.screenshot('01c-books-again')
    alive('Books and Snippets')
    for url, name, shows in (('songs', '02-songs', fixtures.SONG_TITLE), ('words', '03-words', r'Test[a-z]{3}.*')):
        device.launch(f'lyricsionary://{url}')
        wait(shows, 60)
        device.screenshot(name)
        alive(name)
    # LYR-492: the filter row scrolls away on the way down and comes back on the way up, and still opens its menus
    width, height = device.size()
    device.swipe(width // 2, height * 3 // 4, width // 2, height // 4, 300)
    time.sleep(3)
    device.screenshot('03-words-scrolled')
    device.swipe(width // 2, height // 2, width // 2, height * 6 // 10, 600)
    time.sleep(3)
    device.screenshot('03-words-scrolled-back')
    # Tapped as a finger does, moving a little: a button that measures itself in the wrong place drops such a tap
    for button, shows, name in ((r'(?s).*Filters.*', r'(?is).*show only.*', '03-words-filters'),
                                (r'(?s).*(All songs|Filter by song).*', r'(?is).*words from a song.*', '03-words-songs')):
        x, y = wait(button, 30).center
        device.swipe(x, y, x + 8, y + 8, 90)
        wait(shows, 30)
        device.screenshot(name)
        device.back()
        time.sleep(2)
    alive('the scrolled Words list')
    device.launch('lyricsionary://songs')
    tap(rf'.*{fixtures.SONG_TITLE}.*')
    time.sleep(5)
    device.screenshot('04-learn-song')
    alive('a song in Learn')
    note(f'from closed on Words, the first screen was drawn after {seconds_until_drawn("lyricsionary://words"):.0f} s with 20 saved words')
    width, height = device.size()
    time.sleep(2)
    # The sidebar is on the right. A swipe from the very edge is Android's Back, so it starts a little inside
    device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
    wait(r'(?s).*Today.*', 30)
    device.screenshot('05-sidebar')
    alive('the sidebar')
    device.back()


def test_import():
    push_books()
    open_library()
    tap(r'Add')
    tap(r'(?s).*Import a book.*')
    pick_file('testbuch-eins.epub')
    wait(r'Import and open', 120)
    device.screenshot('06-import-dialog')
    started = time.time()
    tap(r'Import and open')
    wait(r'Chapters', 180)
    note(f'importing the big book took about {time.time() - started:.0f} s')
    time.sleep(5)
    device.screenshot('07-read')
    alive('the import')


def test_read_header():
    """LYR-479: the chapter button kept no width on phones and stretched the header over the screen."""
    button = wait(r'Chapters', 30)
    width, height = device.size()
    device.screenshot('08-read-header')
    note(f'chapter button {button.width}x{button.height} px on a {width}x{height} screen')
    assert button.width > width * 0.2, f'the chapter button is a sliver: {button}'
    assert button.height < height * 0.12, f'the chapter button is stretched: {button}'


def locate(word):
    found = device.word_at(word)
    assert found, f'"{word}" not read off the screen: {[w for w, _, _ in device.words_on_screen()][:60]}'
    return found


def test_phrase():
    """LYR-471: holding a word of a dragged phrase leaves it out, and holding it again puts it back."""
    start, middle, end = locate('Hund'), locate('rennt'), locate('schnell')
    device.swipe(*start, *end, 900)
    time.sleep(6)
    device.screenshot('09-phrase-dragged')
    alive('dragging a phrase')
    phrase = r'(?i).*hund rennt heute schnell.*'
    wait(phrase, 60)
    # The word may have moved, with the phrase's meaning now drawn above the line
    device.hold_at(*locate('rennt'))
    time.sleep(4)
    device.screenshot('10-phrase-word-left-out')
    left_out = r'(?i).*hund\s*…\s*heute\s*…\s*schnell.*'
    wait(left_out, 60)
    device.hold_at(*locate('rennt'))
    time.sleep(4)
    device.screenshot('11-phrase-word-back')
    wait(phrase, 60)
    device.back()
    alive('holding a word')


def test_frame():
    """LYR-463: a tapped word's frame clears the letters and the next words, and isn't cut off at the page margin."""
    # The first word of the book's second line, at the margin, then a capital between two words
    for name, word in (('17-frame-at-margin', 'meinen'), ('17b-frame-between-words', 'Hund')):
        x, y = locate(word)
        device.tap_at(x, y)
        time.sleep(5)
        note(f'tapped "{word}", at {x},{y}')
        device.screenshot(name)
        alive('tapping a word')
        device.back()
        time.sleep(2)


def test_drag():
    """LYR-498: the frame of words dragged across justified text, up to the line's end and past it, to look at."""
    device.stop()
    rows = device.read_storage()
    keys = [key for key in rows if key.startswith('@lyricsionary_book_settings')] or ['@lyricsionary_book_settings']
    device.write_storage({key: json.dumps({**json.loads(rows.get(key, '{}')), 'justifyText': True}) for key in keys})
    device.launch('lyricsionary://books')
    open_book()
    start, end, below = locate('alte'), locate('durch'), locate('meinen')

    def finger(action, at):
        shell(f'input motionevent {action} {at[0]} {at[1]}')

    def move(a, b):
        for step in range(1, 9):
            finger('MOVE', (a[0] + (b[0] - a[0]) * step // 8, a[1] + (b[1] - a[1]) * step // 8))
        time.sleep(3)

    finger('DOWN', start)
    move(start, end)
    device.screenshot('20-drag-to-line-end')
    move(end, below)
    device.screenshot('21-drag-next-line')
    move(below, end)
    device.screenshot('22-drag-back-to-line-end')
    finger('UP', end)
    time.sleep(5)
    device.screenshot('23-drag-released')
    alive('dragging across justified words')
    device.back()


def sidebar_open():
    """The sidebar is drawn beside the screen while it's closed, so only a button of it inside the screen counts."""
    width, _ = device.size()
    end = time.time() + 40
    nodes = screen()
    # Nothing is read while something moves, which says neither open nor closed
    while not find(r'(?s).+', nodes):
        assert time.time() < end, 'the screen could not be read'
        time.sleep(1)
        nodes = screen()
    return any(n.x1 >= 0 and n.x2 <= width and n.width > 0 for n in find(r'(?s).*(Check updates|Restart).*', nodes))


def test_edge():
    """LYR-609: a slanted swipe by the right edge opens the sidebar over a book's words; drags, scrolls and Back stay theirs."""
    device.launch('lyricsionary://books')
    open_book()
    width, height = device.size()
    dp = int(re.findall(r'\d+', shell('wm density'))[-1]) / 160
    middle = height // 2

    def closed(where):
        time.sleep(2)
        assert not sidebar_open(), f'the sidebar opened after {where}'

    # A thumb's arc, slow and quick, up and down. It starts inside Android's own Back strip
    for name, ms, down in (('slow', 500, 90), ('quick', 90, 110), ('quick-up', 90, -110), ('short', 120, 30)):
        far = 60 if name == 'short' else 210
        device.swipe(int(width - 48 * dp), middle, int(width - (48 + far) * dp), int(middle + down * dp), ms)
        time.sleep(2)
        device.screenshot(f'60-edge-{name}')
        assert sidebar_open(), f'a {name} swipe by the edge did not open the sidebar: {[n.text or n.desc for n in screen() if n.text or n.desc][:40]}'
        note(f'edge swipe, {name}: the sidebar opened')
        device.swipe(int(width - 230 * dp), middle, int(width - 20 * dp), int(middle + 40 * dp), 200)
        closed('a swipe right to close it')
    device.tap(r'Open sidebar')
    time.sleep(2)
    device.screenshot('61-edge-button')
    assert sidebar_open(), 'the button did not open the sidebar'
    device.back()
    closed('Back closed it')
    # A steep scroll that starts by the edge and drifts left
    before = device.words_on_screen()[:40]
    device.swipe(int(width - 48 * dp), height * 7 // 10, int(width - 110 * dp), height * 4 // 10, 250)
    closed('a scroll by the edge')
    device.screenshot('62-edge-scrolled')
    assert device.words_on_screen()[:40] != before, 'the scroll by the edge did not move the book'
    device.swipe(width // 2, height * 3 // 10, width // 2, height * 8 // 10, 250)
    time.sleep(3)
    # To the right by the edge the words still have the finger
    device.swipe(int(width - 64 * dp), middle, int(width - 34 * dp), middle, 500)
    closed('a drag right by the edge')
    device.screenshot('63-edge-drag-right')
    alive('a drag right by the edge')
    device.back()
    time.sleep(2)
    device.launch('lyricsionary://books')
    open_book()
    # Away from the edge a drag to the left is the words' too
    start, end = locate('schnell'), locate('Hund')
    note(f'dragging left from {start[0] / dp:.0f} to {end[0] / dp:.0f} of {width / dp:.0f} dp')
    device.swipe(*start, *end, 900)
    time.sleep(6)
    device.screenshot('64-edge-drag-left-in-the-middle')
    if width - start[0] > 72 * dp:
        assert not sidebar_open(), 'a drag in the middle opened the sidebar'
        wait(r'(?i).*hund rennt heute schnell.*', 60)
    device.back()
    time.sleep(2)
    # Android's own Back, from the very edge: never both
    device.swipe(width - 2, middle, width // 2, middle, 200)
    time.sleep(3)
    device.screenshot('65-edge-android-back')
    assert not sidebar_open(), 'Android\'s Back swipe opened the sidebar too'
    alive('swipes by the edge')


def guess_shots(where, name, answer):
    """Shoots the saved word's card guessing, with the keyboard up, then, with motion on, the answer's result."""
    spots = {}

    def press(key, pattern, pause):
        # With motion on, Android can't read the screen, so the second pass taps where the first one did
        if key not in spots:
            spots[key] = wait(pattern, 120).center
        device.tap_at(*spots[key])
        time.sleep(pause)

    def open_guess():
        # A cold start lands on Learn whatever address opened it (LYR-494)
        device.launch()
        time.sleep(20)
        if where == 'book':
            device.launch('lyricsionary://books')
            time.sleep(8)
            press('tab', r'Books', 5)
            press('card', BOOK_CARD, 15)
        else:
            device.launch('lyricsionary://songs')
            time.sleep(8)
            press('card', rf'.*{fixtures.SONG_TITLE}.*', 10)
        device.tap_at(*locate('Hund'))
        time.sleep(8)

    device.stop()
    words = json.loads(device.read_storage()['@lyricsionary_words'])
    device.write_storage({'@lyricsionary_words': json.dumps([w for w in words if w['word'] != 'Hund'] + [fixtures.guess_word()])})

    open_guess()
    wait(r'(?s).*Skip.*', 60)
    device.screenshot(f'{name}-guess')
    press('input', r'Your answer', 4)
    shell(f'input text {answer}')
    time.sleep(3)
    device.screenshot(f'{name}-guess-keyboard')
    spots['check'] = wait(r'Check answer').center
    device.stop()

    # The app reads reduced motion from this setting as it starts
    shell('settings put global transition_animation_scale 1')
    open_guess()
    press('input', r'Your answer', 4)
    shell(f'input text {answer}')
    time.sleep(3)
    # Not filmed: recording the screen through Check brought the emulator itself down
    press('check', r'Check answer', 6)
    device.screenshot(f'{name}-result')
    alive(f'the guess in a {where}')
    device.stop()
    shell('settings put global transition_animation_scale 0')


def test_panel():
    """LYR-537: the word card pulled all the way up to guess covers the header, to look at. A right and a wrong answer."""
    # The log is written as it comes, so it is still here if the emulator dies
    with open(os.path.join(device.OUT, 'panel-logcat.txt'), 'wb') as out:
        log = subprocess.Popen(['adb', 'logcat', '-v', 'time'], stdout=out)
        try:
            guess_shots('book', '30-panel-book', 'cat')
            guess_shots('song', '31-panel-song', 'dog')
        finally:
            log.kill()


def test_streaks():
    """LYR-577: the Streak calendar's language buttons, there and back. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.streak_storage())
    device.launch('lyricsionary://songs')
    tap(rf'.*{fixtures.SONG_TITLE}.*', 120)
    time.sleep(5)
    width, height = device.size()
    # On the song's names: across the lyrics, the swipe can pick words instead of opening the sidebar
    for y in (0.155, 0.155, 0.85, 0.5):
        device.swipe(width - 110, int(height * y), width // 4, int(height * y), 300)
        time.sleep(8)
        if device.word_at('French'):
            break

    # Something in the sidebar keeps moving, so Android can't list what's on screen: words are read off a screenshot
    device.tap_at(*locate('French'))
    time.sleep(4)
    device.screenshot('40-streaks-french')
    alive('opening the Streak calendar')
    for i, language in enumerate(('German', 'Italian', 'French', 'Italian', 'German', 'French')):
        # The buttons are a row right under the title; the sidebar behind has the same names
        device.tap_at(int(width * {'French': 0.22, 'German': 0.5, 'Italian': 0.78}[language]), locate('calendar')[1] + 120)
        time.sleep(4)
        device.screenshot(f'41-streaks-{i}-{language.lower()}')
        alive(f'the {language} button')
        assert device.word_at('calendar'), f'the calendar is gone after the {language} button'
        note(f'{language}: calendar still open')
    device.back()
    device.stop()
    device.write_storage({'@lyricsionary_words': kept['@lyricsionary_words'], '@lyricsionary_app_mode': 'books'})


def test_quizscroll():
    """LYR-658: the sidebar stays where it's scrolled to as the Quick quiz moves on. Films it. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.quiz_storage())
    device.launch('lyricsionary://books')
    tap(r'Open sidebar', 120)
    time.sleep(8)
    width, height = device.size()
    dp = int(re.findall(r'\d+', shell('wm density'))[-1]) / 160

    # Read off screenshots: something in the sidebar keeps moving, so Android can't list what's on screen
    def spot(word, timeout=60):
        end = time.time() + timeout
        while True:
            at = device.word_at(word)
            if at or time.time() > end:
                return at
            time.sleep(2)

    def require(word):
        at = spot(word)
        assert at, f'"{word}" is not on screen'
        return at

    def drag(distance):
        # Slow, so it doesn't fling on
        device.swipe(width // 2, height * 6 // 10, width // 2, height * 6 // 10 - distance, 1500)
        time.sleep(4)

    # The card's title near the top of what scrolls
    top = height * 22 // 100
    title = require('QUICK')
    if title[1] > top:
        drag(min(title[1] - top, height * 4 // 10))
    for turn in range(3):
        tap_word = require('remember')
        device.tap_at(*tap_word)
        time.sleep(6)
        # The answered card is the taller one: its chips near the top again, as far down as it scrolls
        chips = require('due')
        if chips[1] > top:
            drag(chips[1] - top)
        # The card's title, which must not move. Not a chip: which of the chips is read differs between screenshots
        before = require('QUICK')
        # Tesseract doesn't read the white "Next word" on its button, only "Next quiz in ..." above it: tapped from
        # the "Look up" link right under the button
        look = require('Look')
        next_at = (look[0], look[1] - round(38 * dp))
        device.screenshot(f'70-quizscroll-{turn}-answered')
        film = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '8000000', f'/sdcard/quizscroll-{turn}.mp4'])
        time.sleep(3)
        device.tap_at(*next_at)
        time.sleep(8)
        shell('pkill -INT screenrecord', check=False)
        film.wait(timeout=60)
        time.sleep(2)
        device.adb('pull', f'/sdcard/quizscroll-{turn}.mp4', os.path.join(device.OUT, f'quizscroll-{turn}.mp4'))
        device.screenshot(f'71-quizscroll-{turn}-next')
        assert spot('remember', 20), 'Next word did not ask a new question'
        after = require('QUICK')
        note(f'Next word {turn + 1}: the card title at y {before[1]} -> {after[1]}')
        assert abs(after[1] - before[1]) <= 12, f'the sidebar moved by {after[1] - before[1]} px on Next word'
    alive('the Quick quiz moving on')
    device.stop()
    device.write_storage({'@lyricsionary_words': kept.get('@lyricsionary_words', '[]'), '@lyricsionary_songs': kept.get('@lyricsionary_songs', '[]')})


def test_press():
    """LYR-578: every button Android can list, pressed. Only runs when named, and nightly."""
    press.run(note)


def test_linemenu():
    """LYR-585: a held translation opens the line's menu with only that line over it, and the lyrics come back where they were."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.menu_storage())
    device.launch('lyricsionary://songs')
    tap(rf'.*{fixtures.SONG_TITLE}.*', 120)
    time.sleep(6)
    width, height = device.size()
    held = rf'.*{fixtures.MENU_TRANSLATION}.*'
    for _ in range(8):
        found = find(held)
        if found and height * 0.3 < found[0].center[1] < height * 0.7:
            break
        device.swipe(width // 2, int(height * 0.6), width // 2, int(height * 0.4), 900)
        time.sleep(2)
    before = wait(held, 10).center
    device.screenshot('42-line-menu-before')
    device.hold_at(*before)
    last = wait(r'Ignore line', 20)
    time.sleep(2)
    device.screenshot('43-line-menu')
    alive('holding a translation')
    note(f'the last row is centered {height - last.center[1]} px over the screen\'s end, of {height}')
    # The menu is a window of its own, so the lyrics behind it are read off a screenshot
    first = wait(r'Language', 5).center[1]
    # The translation, blurred until tapped, is under the line's last word
    end = locate('Sonne')[1]
    note(f'the line ends at {end}, the menu\'s first row is at {first}')
    assert end < first, 'the menu covers the line'
    # LYR-588: the line's language is picked in a dropdown that opens right by its button, inside the menu's Modal
    button = wait(r'Language: German', 5)
    device.tap_at(*button.center)
    search = wait(r'Search languages', 10)
    time.sleep(2)
    device.screenshot('43b-line-menu-language')
    english = wait(r'English', 5)
    opens_down = search.center[1] > button.center[1]
    gap = search.y1 - button.y2 if opens_down else button.y1 - english.y2
    note(f'the language list opens {"under" if opens_down else "over"} its button {button}, with its search box {search}')
    if opens_down:
        assert 0 <= gap < button.height, f'the list is not right under its button: {gap} px'
    else:
        assert english.y2 <= button.y1, f'the list covers its button: {english} over {button}'
    device.back()
    time.sleep(2)
    device.back()
    time.sleep(3)
    device.screenshot('44-line-menu-closed')
    after = wait(held, 10).center
    note(f'the translation was at {before[1]} and is back at {after[1]}')
    assert abs(after[1] - before[1]) < 12, 'the lyrics did not come back to where they were'
    alive('closing the line menu')
    device.stop()
    device.write_storage({'@lyricsionary_songs': kept['@lyricsionary_songs']})


def test_level():
    """LYR-580: a new CEFR level after a guess (a banner), at Review done, and of the average (a staircase), to look at. Only runs when named."""
    keys = ('@lyricsionary_songs', '@lyricsionary_words', '@lyricsionary_known_lists', '@lyricsionary_levels_reached')
    device.stop()
    kept = device.read_storage()
    spots = {}

    def press(key, pattern, pause):
        # With motion on, Android can't read the screen, so the second pass taps where the first one did
        if key not in spots:
            spots[key] = wait(pattern, 60).center
        device.tap_at(*spots[key])
        time.sleep(pause)

    def shoot(name, count):
        started = time.time()
        for i in range(count):
            device.screenshot(f'{name}-{i:02d}')
        note(f'{name}: {count} pictures in {time.time() - started:.1f} s')

    def reached():
        device.stop()
        return json.loads(device.read_storage().get('@lyricsionary_levels_reached', '{}'))

    def guess(name, count, average):
        device.stop()
        device.write_storage(fixtures.level_storage(average))
        device.launch()
        time.sleep(20)
        device.launch('lyricsionary://songs')
        time.sleep(8)
        press('song', rf'.*{fixtures.LEVEL_SONG}.*', 10)
        device.tap_at(*locate(fixtures.LEVEL_WORD))
        time.sleep(8)
        press('input', r'Your answer', 4)
        # It starts with the word itself, for look-alikes
        shell('input keyevent KEYCODE_MOVE_END ' + 'KEYCODE_DEL ' * (len(fixtures.LEVEL_WORD) + 2))
        shell(f'input text {fixtures.LEVEL_MEANING}')
        time.sleep(3)
        device.screenshot(f'{name}-typed')
        # With more to pick from the card is taller, and Check higher
        press(f'check-{average}', r'Check answer', 0)
        shoot(name, count)
        alive(name)
        levels = reached()
        note(f'{name}: {levels}')
        assert levels.get('french|meaning') == 1, f'no new level after the guess: {levels}'
        assert ('french|average' in levels) == average, f'the average: {levels}'

    def low(word):
        """The lowest place the word is drawn, or None: an option, not the line above it."""
        places = [(x, y) for text, x, y in device.words_on_screen() if word.lower() in text.lower()]
        return max(places, key=lambda p: p[1]) if places else None

    def review(name, count):
        device.stop()
        device.write_storage(fixtures.level_storage(review=True))
        device.launch()
        time.sleep(20)
        press('review', r'Review mode.*', 12)
        device.screenshot(f'{name}-quiz')
        quiz = json.loads(device.read_storage()['@lyricsionary_review_progress'])['current']['quiz']
        answer = quiz['options'][quiz['answerIndex']]
        note(f'{name}: asked for "{answer}"')
        at = low(answer.split()[0])
        assert at, f'"{answer}" not read off the screen'
        device.tap_at(*at)
        time.sleep(3)
        press('pick', r'Check.*', 5)
        device.screenshot(f'{name}-answered')
        # Finish may first scroll to what's further down, so the second pass presses it as often as the first
        if 'finishes' not in spots:
            spots['finishes'] = 0
            while find(r'See results') and spots['finishes'] < 4:
                press('finish', r'See results', 0)
                shoot(f'{name}-{spots["finishes"]}', count)
                time.sleep(3)
                spots['finishes'] += 1
        else:
            for i in range(spots['finishes']):
                press('finish', '', 0)
                shoot(f'{name}-{i}', count)
        alive(name)
        levels = reached()
        note(f'{name}: {levels}')
        assert levels.get('french|meaning') == 1, f'no new level at Review done: {levels}'

    try:
        for motion in (0, 1):
            # The app reads reduced motion from this setting as it starts
            shell(f'settings put global transition_animation_scale {motion}')
            kind = 'moving' if motion else 'still'
            for run, check in ((f'60-guess-{kind}', lambda n: guess(n, 14 if motion else 5, False)),
                               (f'61-average-{kind}', lambda n: guess(n, 18 if motion else 5, True)),
                               (f'62-review-{kind}', lambda n: review(n, 14 if motion else 3))):
                try:
                    check(run)
                except Exception as error:
                    device.screenshot(f'{run}-failed')
                    note(f'❌ {run}: {error}')
                    spots.setdefault('failed', []).append(run)
        assert 'failed' not in spots, f'{spots.get("failed")}'
    finally:
        shell('settings put global transition_animation_scale 0')
        device.stop()
        device.write_storage({key: kept.get(key, '[]' if key.endswith(('songs', 'words')) else '{}') for key in keys})


def test_step():
    """LYR-583: a tenth of a CEFR level after a guess and at Review done, and where levels show, to look at. Only runs when named."""
    keys = ('@lyricsionary_songs', '@lyricsionary_words', '@lyricsionary_known_lists', '@lyricsionary_levels_reached')
    device.stop()
    kept = device.read_storage()
    spots = {}

    def press(key, pattern, pause):
        # With motion on, Android can't read the screen, so the second pass taps where the first one did
        if key not in spots:
            spots[key] = wait(pattern, 60).center
        device.tap_at(*spots[key])
        time.sleep(pause)

    def start(review=False, storage=None):
        device.stop()
        device.write_storage(storage or fixtures.step_storage(review))
        device.launch()
        time.sleep(20)

    def shoot(name, count):
        for i in range(count):
            device.screenshot(f'{name}-{i:02d}')
        alive(name)

    def reached(name):
        device.stop()
        levels = json.loads(device.read_storage().get('@lyricsionary_levels_reached', '{}'))
        note(f'{name}: {levels}')
        assert levels.get('french|meaning|step') == 3 and 'french|meaning' not in levels, f'{name}: {levels}'

    def low(word):
        places = [(x, y) for text, x, y in device.words_on_screen() if word.lower() in text.lower()]
        return max(places, key=lambda p: p[1]) if places else None

    def guess(name, count):
        start()
        device.launch('lyricsionary://songs')
        time.sleep(8)
        press('song', rf'.*{fixtures.LEVEL_SONG}.*', 10)
        device.tap_at(*locate(fixtures.LEVEL_WORD))
        time.sleep(8)
        press('input', r'Your answer', 4)
        # It starts with the word itself, for look-alikes
        shell('input keyevent KEYCODE_MOVE_END ' + 'KEYCODE_DEL ' * (len(fixtures.LEVEL_WORD) + 2))
        shell(f'input text {fixtures.LEVEL_MEANING}')
        time.sleep(3)
        press('check', r'Check answer', 0)
        shoot(name, count)
        reached(name)

    def review(name, count):
        start(review=True)
        press('review', r'Review mode.*', 12)
        quiz = json.loads(device.read_storage()['@lyricsionary_review_progress'])['current']['quiz']
        at = low(quiz['options'][quiz['answerIndex']].split()[0])
        assert at, 'the answer was not read off the screen'
        device.tap_at(*at)
        time.sleep(3)
        press('review check', r'Check answer', 5)
        device.screenshot(f'{name}-answered')
        press('finish', r'(?s).*Finish.*', 0)
        shoot(name, count)
        reached(name)

    def places(name, _):
        start()
        device.launch('lyricsionary://words')
        time.sleep(8)
        device.screenshot(f'{name}-words')
        # The sidebar is on the right, see test_screens; from Songs, as a swipe on Words moves a card
        device.launch('lyricsionary://songs')
        time.sleep(8)
        width, height = device.size()
        device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
        time.sleep(5)
        press('progress', r'Progress', 5)
        device.screenshot(f'{name}-progress')
        wait(r'French vocabulary A0\.2.*1 to A0\.3.*', 30)
        press('french', r'French vocabulary A0\.2.*', 6)
        device.screenshot(f'{name}-sheet')
        device.swipe(width // 2, height * 3 // 4, width // 2, height // 3, 600)
        time.sleep(3)
        device.screenshot(f'{name}-sheet-down')
        alive(name)

    def reach(name, _):
        # The button to the next step (LYR-591), in Review setup and on the sidebar's level card; each starts a review that goes on until it
        start(storage=fixtures.reach_storage())
        press('reach review', r'Review mode.*', 10)
        wait(r'Reach A0\.3 in French.*', 30)
        device.screenshot(f'{name}-setup')
        press('reach setup', r'Reach A0\.3 in French.*', 6)
        device.screenshot(f'{name}-setup-started')
        alive(name)
        start(storage=fixtures.reach_storage())
        device.launch('lyricsionary://songs')
        time.sleep(8)
        width, height = device.size()
        device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
        time.sleep(5)
        press('progress', r'Progress', 6)
        device.screenshot(f'{name}-card')
        press('reach card', r'Reach A0\.3 in French.*', 6)
        device.screenshot(f'{name}-card-started')
        quiz = json.loads(device.read_storage()['@lyricsionary_review_progress'])
        assert quiz.get('current'), f'no review started: {list(quiz)}'
        alive(name)

    failed = []
    try:
        for motion in (0, 1):
            # The app reads reduced motion from this setting as it starts
            shell(f'settings put global transition_animation_scale {motion}')
            kind = 'moving' if motion else 'still'
            for run, check, count in ((f'70-step-guess-{kind}', guess, 12 if motion else 9), (f'71-step-review-{kind}', review, 14 if motion else 16), *(() if motion else ((f'72-step-{kind}', places, 0), (f'73-reach-{kind}', reach, 0)))):
                try:
                    check(run, count)
                except Exception as error:
                    device.screenshot(f'{run}-failed')
                    note(f'❌ {run}: {error}')
                    failed.append(run)
        assert not failed, f'{failed}'
    finally:
        shell('settings put global transition_animation_scale 0')
        device.stop()
        device.write_storage({key: kept.get(key, '[]' if key.endswith(('songs', 'words')) else '{}') for key in keys})


def test_beginner():
    """LYR-592: below A1 Review asks Pick the meaning with the word's line (LYR-625), then Pick the word, its line coming with the answer. Only runs when named."""
    keys = ('@lyricsionary_songs', '@lyricsionary_words', '@lyricsionary_known_lists', '@lyricsionary_levels_reached')
    device.stop()
    kept = device.read_storage()
    # A word of the line that is in no question or option
    beside = 'tombe'
    seen = lambda: ' '.join(text for text, _, _ in device.words_on_screen()).lower()
    try:
        for name, asked_before, answer in (('74-beginner-meaning', (), fixtures.LEVEL_MEANING), ('75-beginner-word', ('meaning',), fixtures.LEVEL_WORD)):
            device.stop()
            device.write_storage(fixtures.beginner_storage(asked_before))
            device.launch()
            time.sleep(20)
            device.tap_at(*wait(r'Review mode.*', 60).center)
            time.sleep(12)
            device.screenshot(f'{name}-asked')
            quiz = json.loads(device.read_storage()['@lyricsionary_review_progress'])['current']['quiz']
            assert quiz['options'][quiz['answerIndex']] == answer, f'{name}: asked {quiz}'
            if asked_before:
                assert beside not in seen(), f'{name}: the line shows before the answer'
            else:
                assert beside in seen(), f'{name}: no line with the question'
            device.tap_at(*wait(answer, 30).center)
            time.sleep(3)
            device.tap_at(*wait(r'Check answer', 30).center)
            time.sleep(6)
            device.screenshot(f'{name}-answered')
            assert beside in seen(), f'{name}: no line with the answer'
            alive(name)
    finally:
        device.stop()
        device.write_storage({key: kept.get(key, '[]' if key.endswith(('songs', 'words')) else '{}') for key in keys})


def test_tabs():
    """LYR-493: films switching between Books and Snippets, to time it from the video. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.tab_storage())
    open_library()
    snippets = wait(r'Snippets', 120)
    books = min(find(r'Books'), key=lambda n: abs(n.center[1] - snippets.center[1]))
    shell('settings put system show_touches 1')
    # The other tests run without animations; the film is to show the lists sliding (LYR-549)
    shell('settings put global animator_duration_scale 1')
    for run in (1, 2):
        open_library()
        wait(r'.*Probebuch 0.*', 120)
        time.sleep(10)
        film = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '4000000', '/sdcard/tabs.mp4'])
        time.sleep(3)
        for tab in (snippets, books) * 3:
            device.tap_at(*tab.center)
            time.sleep(5)
        shell('pkill -INT screenrecord', check=False)
        film.wait(timeout=60)
        time.sleep(2)
        device.adb('pull', '/sdcard/tabs.mp4', os.path.join(device.OUT, f'tabs-{run}.mp4'))
        alive('switching tabs')
    note(f'taps: Snippets at {snippets.center}, Books at {books.center}')
    shell('settings put global animator_duration_scale 0')
    shell('settings put system show_touches 0')
    device.stop()
    device.write_storage({key: kept.get(key, '[]') for key in ('@lyricsionary_books', '@lyricsionary_snippets')})


def test_slides():
    """LYR-584: films the Library's and the Word Editor's tabs sliding, to look for a frame with both at once in the same
    place. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage({**fixtures.tab_storage(), **fixtures.shake_storage()})
    shell('settings put global animator_duration_scale 1')

    def pick(name):
        # Looked up each time: the open pill is the only one with its name, so the others move
        device.tap_at(*min(find(name), key=lambda n: n.center[1]).center)

    def film(name, tabs, rounds):
        recording = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '12000000', f'/sdcard/{name}.mp4'])
        time.sleep(3)
        for tab in tabs * rounds:
            pick(tab)
            time.sleep(1)
        shell('pkill -INT screenrecord', check=False)
        recording.wait(timeout=60)
        time.sleep(2)
        device.adb('pull', f'/sdcard/{name}.mp4', os.path.join(device.OUT, f'{name}.mp4'))
        alive(f'filming {name}')

    open_library()
    wait(r'.*Probebuch 0.*', 120)
    # All are built once before each film
    for name in ('All', 'Songs', 'Snippets', 'Books'):
        pick(name)
        time.sleep(6)
    film('slides-library', ('Snippets', 'Books', 'Songs', 'All', 'Snippets', 'Songs', 'Books'), 4)

    device.launch('lyricsionary://word/payons?lang=French')
    time.sleep(25)
    for name in ('Word', 'Skills', 'Meanings'):
        pick(name)
        time.sleep(6)
    film('slides-word', ('Skills', 'Meanings', 'Word', 'Skills', 'Word', 'Meanings'), 4)
    shell('settings put global animator_duration_scale 0')
    device.stop()
    device.write_storage({key: kept.get(key, '[]') for key in ('@lyricsionary_books', '@lyricsionary_snippets', '@lyricsionary_songs', '@lyricsionary_words')})


def test_library():
    """LYR-553: the Library's pills and filter rows slide away down a list and back on the way up. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.list_storage())
    open_library()
    device.launch('lyricsionary://songs')
    wait(r'Listenlied 0', 120)
    time.sleep(3)
    device.screenshot('17-songs-top')
    width, height = device.size()
    for _ in range(3):
        device.swipe(width // 2, height * 3 // 4, width // 2, height // 4, 300)
    time.sleep(3)
    device.screenshot('18-songs-scrolled')
    device.swipe(width // 2, height // 2, width // 2, height * 7 // 10, 600)
    time.sleep(3)
    device.screenshot('19-songs-scrolled-back')
    # Back over the list, the rows take taps again
    tap(r'(?s)French language filter', 20)
    time.sleep(2)
    device.screenshot('20-songs-french')
    alive('the scrolled Library')
    device.stop()
    device.write_storage({'@lyricsionary_songs': kept.get('@lyricsionary_songs', '[]')})


def test_bars():
    """LYR-566: the solid bars that stay over the text in Read, Song, the Library, Words and the Word Editor. Only runs when named."""
    width, height = device.size()

    def down(times=2):
        for _ in range(times):
            device.swipe(width // 2, height * 3 // 4, width // 2, height * 3 // 10, 300)
        time.sleep(3)

    def back_up():
        device.swipe(width // 2, height // 2, width // 2, height * 7 // 10, 600)
        time.sleep(3)

    def look(name, bar):
        """The screen at its top, scrolled down, and scrolled back a little: the bar's button never moves."""
        at = wait(bar, 60).center
        time.sleep(2)
        device.screenshot(f'50-{name}-top')
        down()
        device.screenshot(f'50-{name}-down')
        assert wait(bar, 30).center == at, f'the bar moved in {name}'
        assert device.edge_is_plain(f'50-{name}-down'), f'text shows over the bar in {name}'
        back_up()
        device.screenshot(f'50-{name}-back')
        alive(name)

    look('read', r'Search the book')
    tap(r'Search the book')
    time.sleep(3)
    device.screenshot('50-read-search')
    device.stop()
    kept = device.read_storage()
    device.write_storage({**fixtures.list_storage(), '@lyricsionary_words': fixtures.bar_words(), '@lyricsionary_word_tab': json.dumps('meanings')})
    try:
        open_library()
        device.launch('lyricsionary://songs')
        wait(r'(?s).*Listenlied 0.*', 60)
        look('songs', r'Open search')
        # Their own row is above Recently opened, still behind the bar
        back_up()
        tap(r'(?s)French language filter', 20)
        time.sleep(2)
        device.screenshot('50-songs-french')
        tap(r'Add')
        time.sleep(2)
        device.screenshot('50-songs-add')
        device.back()
        device.launch('lyricsionary://words')
        wait(r'(?s).*Test[a-z]{3}.*', 60)
        look('words', r'(?s)Top.*')
        tap(r'(?s).*Filters.*')
        time.sleep(2)
        device.screenshot('50-words-filters')
        device.back()
        tap(r'(?s)Top.*')
        time.sleep(4)
        device.screenshot('50-words-top-list')
        device.launch('lyricsionary://word/Hund?lang=German')
        wiktionary = wait(r'Wiktionary', 60)
        time.sleep(4)
        device.screenshot('50-word')
        down(3)
        device.screenshot('50-word-end')
        device.tap_at(*wiktionary.center)
        time.sleep(12)
        device.screenshot('50-word-page')
        tap(r'Back to the Word Editor', 20)
        time.sleep(3)
        device.screenshot('50-word-closed')
        # An edit brings Save beside the tabs, over the keyboard's place once it's gone
        tap(r'(?s)Word(, .*)?', 20)
        time.sleep(2)
        wait(r'/hʊnt/', 20)
        # The title row reads it too, above the box
        device.tap_at(*find(r'/hʊnt/')[-1].center)
        time.sleep(3)
        shell('input text x')
        time.sleep(2)
        device.screenshot('50-word-typing')
        device.back()
        time.sleep(2)
        device.screenshot('50-word-save')
        tap(r'Save( changes)?', 20)
        time.sleep(3)
        device.screenshot('50-word-saved')
        alive('the Word Editor')
    finally:
        device.stop()
        device.write_storage({key: kept.get(key, '[]') for key in ('@lyricsionary_songs', '@lyricsionary_words')})


def test_suggest():
    """LYR-563, LYR-564, LYR-629: films two picks of a Wiktionary meaning, with the real Wiktionary. The chips stay where
    they are, and are on the page once: in the open card, else behind a line above it. Only runs when named."""
    device.stop()
    kept = device.read_storage()

    def open_word():
        device.stop()
        device.write_storage(fixtures.suggest_storage())
        device.launch('lyricsionary://word/%C3%A9ternel?lang=French')
        time.sleep(20)

    # With motion on, Android can't read the screen: this pass finds where the chips are, and checks what a pick does
    open_word()
    wait(r'Use definition: .*', 90)
    device.screenshot('40-suggest-before')
    before = [(node.desc, node.center) for node in find(r'Use definition: .*')]
    assert not find(r'Wiktionary meaning: .*|.* on Wiktionary'), 'the suggestions show above the open card too'
    spots = [center for _, center in before[:2]]
    device.tap_at(*spots[-1])
    time.sleep(3)
    device.screenshot('41-suggest-after')
    # Save slides in and may cover the last ones
    after = dict((node.desc, node.center) for node in find(r'Use definition: .*'))
    moved = [desc for desc, center in before if desc in after and after[desc] != center]
    assert not moved and before[0][0] in after and before[1][0] in after, f'chips moved or left after a pick: {moved}'
    spots.append(spots[0])

    # The arrow is at the end of a long card: up from behind the bar with the tabs and Save first
    width, height = device.size()
    for _ in range(2):
        device.swipe(width // 2, height * 7 // 10, width // 2, height * 3 // 10, 600)
        time.sleep(1)
    device.screenshot('41-suggest-card-end')
    tap(r'Collapse context', 20)
    time.sleep(3)
    device.screenshot('41-suggest-folded')
    assert not find(r'Use definition: .*'), 'the folded card still has the suggestions'
    tap(r'\d+ more on Wiktionary', 20)
    time.sleep(2)
    device.screenshot('41-suggest-line-open')
    assert find(r'Wiktionary meaning: .*'), 'the line did not open the suggestions'
    tap(r'Expand context', 20)
    time.sleep(3)
    device.screenshot('41-suggest-reopened')
    assert find(r'Use definition: .*') and not find(r'Wiktionary meaning: .*'), 'the suggestions are not only in the open card'

    shell('settings put global transition_animation_scale 1')
    shell('settings put global animator_duration_scale 1')
    open_word()
    film = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '6000000', '/sdcard/suggest.mp4'])
    time.sleep(3)
    for spot in (spots[1], spots[2]):
        device.tap_at(*spot)
        time.sleep(3)
    shell('pkill -INT screenrecord', check=False)
    film.wait(timeout=60)
    time.sleep(2)
    device.adb('pull', '/sdcard/suggest.mp4', os.path.join(device.OUT, 'suggest.mp4'))
    device.screenshot('42-suggest-filmed')
    alive('picking a meaning')
    shell('settings put global transition_animation_scale 0')
    shell('settings put global animator_duration_scale 0')
    device.stop()
    device.write_storage({'@lyricsionary_words': kept.get('@lyricsionary_words', '[]')})


def test_shake():
    """LYR-564: films words of a context card opened in turn, its header scrolled away. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.shake_storage())
    for setting in ('transition_animation_scale', 'animator_duration_scale'):
        shell(f'settings put global {setting} 1')
    device.launch('lyricsionary://word/payons?lang=French')
    time.sleep(25)
    width, height = device.size()
    device.swipe(width // 2, height * 6 // 10, width // 2, height * 6 // 10 - height // 6, 1500)
    time.sleep(3)
    device.screenshot('50-shake-start')
    # The card stays put, so both words are still there after each tap
    spots = {word.strip('.,'): (x, y) for word, x, y in device.words_on_screen() if y > height // 4}
    new, saved = locate('alternatives'), next(at for word, at in spots.items() if 'payons' in word)
    film = subprocess.Popen(['adb', 'shell', 'screenrecord', '--bit-rate', '8000000', '/sdcard/shake.mp4'])
    time.sleep(3)
    for spot in (new, saved, new, saved):
        device.tap_at(*spot)
        time.sleep(9)
    shell('pkill -INT screenrecord', check=False)
    film.wait(timeout=60)
    time.sleep(2)
    device.adb('pull', '/sdcard/shake.mp4', os.path.join(device.OUT, 'shake.mp4'))
    device.screenshot('51-shake-end')
    # The room made above the card is gone again by the time the page's top is in view
    device.swipe(width // 2, height * 4 // 10, width // 2, height * 7 // 10, 1000)
    time.sleep(3)
    device.screenshot('52-shake-top')
    alive('opening words of a card')
    for setting in ('transition_animation_scale', 'animator_duration_scale'):
        shell(f'settings put global {setting} 0')
    device.stop()
    device.write_storage({'@lyricsionary_words': kept.get('@lyricsionary_words', '[]')})


def test_synonyms():
    """LYR-568: synonyms of synonyms in the Word Editor and in a guess, from the real Wiktionary. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.synonym_storage())

    def suggestions():
        # In the open context card (LYR-629)
        return [node.desc.replace('Use definition: ', '') for node in find(r'Use definition: .*')]

    device.launch('lyricsionary://word/humilie?lang=French')
    started = time.time()
    shown = []
    while time.time() - started < 60:
        now = suggestions()
        if now != shown:
            shown = now
            note(f'humilie after {time.time() - started:.0f} s: {", ".join(shown)}')
        time.sleep(1)
    device.screenshot('43-synonyms-editor')
    assert len(shown) > 6, f'no deeper synonyms: {shown}'
    device.stop()
    device.launch('lyricsionary://word/humilie?lang=French')
    started = time.time()
    while time.time() - started < 40 and len(suggestions()) < len(shown):
        time.sleep(1)
    note(f'opened again: {len(suggestions())} of {len(shown)} after {time.time() - started:.0f} s')

    device.stop()
    device.launch()
    time.sleep(20)
    device.launch('lyricsionary://songs')
    time.sleep(8)
    device.tap_at(*wait(rf'.*{fixtures.SYNONYM_SONG}.*', 120).center)
    time.sleep(10)
    device.tap_at(*locate('inscrivons'))
    time.sleep(12)
    device.tap_at(*wait(r'Your answer', 60).center)
    time.sleep(2)
    # The box starts with the word itself in French
    shell('input keyevent KEYCODE_MOVE_END')
    for _ in range(12):
        shell('input keyevent KEYCODE_DEL')
    shell('input text enroll')
    time.sleep(2)
    device.screenshot('44-synonyms-guess')
    device.tap_at(*wait(r'Check answer').center)
    time.sleep(8)
    device.screenshot('45-synonyms-result')
    right = bool(find(r'(?s).*Right!.*'))
    note(f'"enroll" for inscrivons: {"right" if right else "wrong"}')
    alive('synonyms')
    device.stop()
    device.write_storage({key: kept.get(key, '[]') for key in ('@lyricsionary_songs', '@lyricsionary_words')})
    assert right, '"enroll" was marked wrong'


def base_form_after(seconds):
    """How long until "Form of" shows on the open Word tab, or None."""
    started = time.time()
    while time.time() - started < seconds:
        if find(r'Form of'):
            return time.time() - started
    return None


def test_base():
    """LYR-500: how soon the Word Editor shows a word's base form, with the real Wiktionary and its browser left down,
    and only then with the browser up. Only runs when named."""
    device.stop()
    kept = device.read_storage()
    device.write_storage(fixtures.form_storage())
    late = []
    for word, language in fixtures.FORMS.items():
        # Words lists one language at a time, German here
        if language == 'German':
            device.launch('lyricsionary://words')
            tap(rf'(?s).*\b{word}\b.*', 60)
        else:
            device.launch(f'lyricsionary://word/{word}?lang={language}')
        opened = time.time()
        shown = base_form_after(40)
        device.screenshot(f'20-base-{word}')
        if shown is None:
            tap(r'Wiktionary')
            time.sleep(10)
            device.screenshot(f'20-base-{word}-browser')
            device.back()
            after = base_form_after(20)
            late.append(word)
            note(f'{word} (saved): no base form after 40 s; with the browser opened: {"none" if after is None else f"{time.time() - opened:.0f} s after opening"}')
        else:
            note(f'{word} (saved): base form after {shown:.1f} s')
    for word, language in fixtures.UNSAVED_FORMS:
        device.launch(f'lyricsionary://word/{word}?lang={language}')
        shown = base_form_after(40)
        device.screenshot(f'21-base-{word}')
        note(f'{word} (not saved): ' + ('no base form after 40 s' if shown is None else f'base form after {shown:.1f} s'))
        if shown is None:
            late.append(word)
    alive('the base forms')
    device.stop()
    device.write_storage({key: kept.get(key, '[]') for key in ('@lyricsionary_words',)})
    assert not late, f'no base form on opening: {", ".join(late)}'


def book_state():
    rows = device.read_storage()
    book = json.loads(rows['@lyricsionary_books'])[0]
    words = json.loads(rows['@lyricsionary_words'])
    text = device.read_file(f"books/{book['id']}.json")
    return book, words, fixtures.NEW_MARKER in text


def start_reimport(name):
    device.launch('lyricsionary://books')
    card = wait(BOOK_CARD, 60)
    device.hold_at(*card.center)
    tap(r'Reimport from another file.*', 20)
    pick_file(name)


def wait_reimported():
    """Until the card is back without its bar. The screen often can't be read while a book is being parsed."""
    end = time.time() + 300
    while time.time() < end:
        nodes = screen()
        if find(BOOK_CARD, nodes) and not find(r'Reimporting….*', nodes):
            return
        time.sleep(3)
    raise AssertionError('the reimport did not finish in 5 minutes')


def test_reimport():
    """LYR-468 and LYR-475: a big book reimported, and the app closed half way through."""
    device.stop()
    book = json.loads(device.read_storage()['@lyricsionary_books'])[0]
    big = fixtures.big_words(book['id'])
    note(f'saved words seeded: {len(big) / 1e6:.1f} MB in one value')
    device.write_storage({'@lyricsionary_words': big})
    count = len(json.loads(big))

    start_reimport('testbuch-zwei.epub')
    percent = 0
    end = time.time() + 60
    while not percent and time.time() < end:
        for node in find(r'Reimporting… \d+%.*'):
            percent = int(re.search(r'(\d+)%', node.text or node.desc).group(1))
    device.screenshot('12-reimporting')
    device.stop()
    book_after, words, new_text = book_state()
    note(f'closed the app at {percent}%: the book has the {"new" if new_text else "old"} text, {len(words)} of {count} saved words')
    assert book_after['id'] == book['id'], 'the book changed its id'
    assert len(words) == count, f'saved words lost: {len(words)} of {count}'

    device.launch('lyricsionary://books')
    wait(BOOK_CARD, 90)
    device.screenshot('13-books-after-reload')
    assert not find(r'Reimporting….*'), 'the card still says Reimporting after the reload'
    open_book()
    device.screenshot('14-read-after-reload')
    alive('opening the book after the reload')

    # The other file than the one the book has now, so there is something to rebuild
    name, wants_new = ('testbuch-eins.epub', False) if new_text else ('testbuch-zwei.epub', True)
    start_reimport(name)
    time.sleep(3)
    wait_reimported()
    device.screenshot('15-reimported')
    alive('the full reimport')
    device.stop()
    _, words, new_text = book_state()
    assert new_text == wants_new, f'the reimport of {name} did not change the text'
    assert len(words) == count, f'saved words lost in the reimport: {len(words)} of {count}'
    note(f'from closed on Words, the first screen was drawn after {seconds_until_drawn("lyricsionary://words"):.0f} s with {count} saved words')
    wait(r'Test[a-z]{3}.*', 180)
    device.screenshot('16-words-after-reimport')
    alive('the Words screen with many saved words')


def open_settings():
    """Settings' General tab, from the sidebar's cog: it has no link of its own on the phone."""
    open_library()
    time.sleep(8)
    width, height = device.size()
    device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
    time.sleep(3)
    tap(r'Settings', 60)
    wait(r'(?i)profiles', 90)
    device.tap_at(*min(find('General'), key=lambda n: n.center[1]).center)
    time.sleep(2)


def test_profiles():
    """LYR-602: an added profile, with a book of its own, leaves every byte of the first one's data as it was. Only runs when named."""
    def mine(rows):
        return {k: v for k, v in rows.items() if not k.startswith('@profile')}

    def files():
        out = shell(f'cd {DATA_FILES} && find books uploads fonts -type f -exec md5sum {{}} + 2>/dev/null', check=False)
        return sorted(out.splitlines())

    def same(after, before, when):
        changed = sorted(k for k in after.keys() | before.keys() if after.get(k) != before.get(k))
        assert not changed, f'{when} changed the first profile: {changed}'

    DATA_FILES = f'{device.DATA}/files'
    WHOLE = ('@lyricsionary_words', '@lyricsionary_songs', '@lyricsionary_books', '@lyricsionary_native_languages', '@lyricsionary_learn_from')
    def same_files(before, when):
        changed = sorted({line.split()[-1] for line in set(files()) ^ set(before)})
        assert not changed, f"{when} changed the first profile's files: {changed}"

    # Open for a while first, so it has counted its new book's words and has nothing left to save by itself
    open_library()
    time.sleep(30)
    device.stop()
    start, start_files = device.read_storage(), files()
    assert start_files, 'the first profile has no book file to compare'
    note(f"the first profile: {len(mine(start))} keys, {len(json.loads(start['@lyricsionary_words']))} words, {len(start_files)} files")

    open_settings()
    device.screenshot('80-profiles-settings')
    tap(r'Add profile')
    time.sleep(2)
    device.screenshot('81-profiles-add')
    tap(r'Add and open')
    # The app restarts itself into the new profile, which asks its languages (LYR-610)
    wait(r"What's your native language\?", 60)
    time.sleep(2)
    device.screenshot('82-profiles-setup-native')
    tap(r'Search languages.*')
    time.sleep(1)
    shell('input text Japan')
    time.sleep(2)
    device.screenshot('82-profiles-setup-search')
    tap(r'Japanese')
    tap(r'Continue with Japanese')
    wait(r'What do you want to learn\?', 30)
    time.sleep(1)
    tap(r'German')
    time.sleep(1)
    device.screenshot('82-profiles-setup-learn')
    tap(r'Search languages.*')
    time.sleep(1)
    shell('input text Russ')
    time.sleep(2)
    tap(r'Russian')
    time.sleep(1)
    device.screenshot('82-profiles-setup-russian')
    tap(r'Start with German and Russian')
    wait(r'Nothing here yet', 60)
    time.sleep(2)
    device.screenshot('83-profiles-added')
    # The alphabet's lessons are open right away, before a restart
    tap(r'Learn')
    time.sleep(3)
    device.screenshot('83-profiles-learn')
    tap(r'Review')
    wait(r'(?s).*Russian letters.*', 30)
    device.screenshot('83-profiles-letters')
    alive('adding a profile')
    device.stop()
    left = device.read_storage()
    added = json.loads(left['@profiles_list'])['added']
    profile = left['@profiles_open']
    assert [p['id'] for p in added] == [profile], f'not marked to open: {added}, {profile}'
    same({k: left.get(k) for k in WHOLE}, {k: start.get(k) for k in WHOLE}, 'adding a profile')
    same_files(start_files, 'adding a profile')

    open_library()
    wait(r'No books yet.*', 60)
    device.screenshot('84-profiles-empty-books')
    device.launch('lyricsionary://words')
    time.sleep(6)
    assert not find(r'Test[a-z]{3}.*'), "the first profile's words show in the added one"
    device.screenshot('85-profiles-empty-words')
    open_library()
    tap(r'Add')
    tap(r'(?s).*Import a book.*')
    pick_file('testbuch-eins.epub')
    tap(r'Import and open', 120)
    wait(r'Chapters', 180)
    time.sleep(6)
    device.screenshot('86-profiles-own-book')
    alive('a book in the added profile')
    device.stop()
    during = device.read_storage()
    same(mine(during), mine(left), 'using the added profile')
    same_files(start_files, 'using the added profile')
    own = shell(f'find {DATA_FILES}/profiles/{profile} -type f', check=False).split()
    assert own, 'the added profile has no book file of its own'
    assert json.loads(during[f'@profile_{profile}/@lyricsionary_native_languages']) == ['Japanese']
    note(f'the added profile: {sum(k.startswith("@profile_") for k in during)} keys, {len(own)} files; every key and file of the first one identical')

    # Back by the list under the name in the sidebar
    open_library()
    time.sleep(8)
    width, height = device.size()
    device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
    tap(r'Profile Japanese speaker.*', 60)
    time.sleep(2)
    device.screenshot('87-profiles-sidebar')
    tap(r'Open My profile.*', 30)
    time.sleep(10)
    device.stop()
    # The first profile opened again and noted that itself; what it holds is as it was left
    back = device.read_storage()
    same({k: back.get(k) for k in WHOLE}, {k: left.get(k) for k in WHOLE}, 'switching back')
    open_library()
    wait(BOOK_CARD, 60)
    device.screenshot('88-profiles-back')
    device.launch('lyricsionary://words')
    wait(r'Test[a-z]{3}.*', 60)
    alive('switching back')

    open_settings()
    tap(r'Edit Japanese speaker')
    tap(r'Remove profile')
    device.screenshot('89-profiles-remove')
    tap(r'Remove')
    time.sleep(6)
    device.screenshot('90-profiles-removed')
    device.stop()
    end = device.read_storage()
    rest = [k for k in end if k.startswith('@profile_')]
    assert not rest, f'left of the removed profile: {rest}'
    assert not shell(f'ls {DATA_FILES}/profiles', check=False).split(), 'files left of the removed profile'
    same({k: end.get(k) for k in WHOLE}, {k: start.get(k) for k in WHOLE}, 'the whole visit')
    same_files(start_files, 'the whole visit')
    note('removed: nothing of it left, the first profile\'s words, songs, books and files identical to the start')


def test_load():
    """Loading times with a library of a real one's size, read from the app's own loading timer (Settings > Dev)."""
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, 'testbuch-last.epub')
        fixtures.make_epub(path, chapters=22, paragraphs=225, title=fixtures.LOAD_TITLE)
        device.adb('push', path, '/sdcard/Download/testbuch-last.epub')
    shell('content call --uri content://media --method scan_volume --arg external_primary', check=False)
    open_library()
    tap(r'Add')
    tap(r'(?s).*Import a book.*')
    pick_file('testbuch-last.epub')
    tap(r'Import and open', 120)
    wait(r'Chapters', 180)
    time.sleep(5)
    device.stop()
    device.write_storage(fixtures.load_storage())
    for _ in range(3):
        open_library()
        card = wait(rf'.*{fixtures.LOAD_TITLE}, Test Autor.*', 90)
        time.sleep(15)
        device.tap_at(*card.center)
        wait(r'Chapters', 120)
        time.sleep(8)
    device.screenshot('18-load-book')
    note_load_log()

    open_library()
    wait(rf'.*{fixtures.LOAD_TITLE}, Test Autor.*', 90)
    time.sleep(10)
    # Settings has no link of its own on the phone: the sidebar's cog opens it
    width, height = device.size()
    device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
    # Leaving before the Quick quiz has its question would cut its loading times short
    wait(r"I don't remember", 120)
    device.screenshot('19-load-sidebar')
    tap(r'Settings', 30)
    wait(r'(?i)account', 90)
    time.sleep(10)
    for tab in ('Books', 'General', 'Books'):
        wait(tab)
        # The app's own tab bar can say Books too: Settings' tabs are higher up
        device.tap_at(*min(find(tab), key=lambda n: n.center[1]).center)
        time.sleep(6)
    device.screenshot('20-load-settings-books')
    alive('the loading times')
    note_load_log()

    # Opened again after a restart: the streaks and word of the day are kept from last time (LYR-534)
    open_library()
    time.sleep(10)
    device.swipe(width - 110, height // 2, width // 4, height // 2, 300)
    time.sleep(1)
    device.screenshot('21-load-sidebar-again')
    alive('the sidebar again')


def note_load_log():
    """The loading timer's list so far into the summary, then emptied. Stops the app."""
    device.stop()
    log = json.loads(device.read_storage().get('@lyricsionary_load_log', '[]'))
    assert log, 'the loading timer recorded nothing'
    for entry in reversed(log):
        note(f"{entry['label']}: {entry['ms'] / 1000:.1f} s")
    device.write_storage({'@lyricsionary_load_log': '[]'})


def crashes(log):
    """Lines of a native or JS crash of the app, or of it not responding."""
    found = []
    lines = log.splitlines()
    for i, line in enumerate(lines):
        if ('FATAL EXCEPTION' in line and any(device.PACKAGE in l for l in lines[i:i + 4])) or f'ANR in {device.PACKAGE}' in line \
                or 'Unhandled JS Exception' in line or (f'>>> {device.PACKAGE} <<<' in line):
            found.append('\n'.join(lines[i:i + 30]))
    return found


def main():
    os.makedirs(device.OUT, exist_ok=True)
    device.adb('root')
    device.adb('wait-for-device')
    for setting in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'):
        shell(f'settings put global {setting} 0')
    # The emulator's own launcher stops responding now and then, and its dialog covers the screen. The app's own
    # crashes and hangs are still read from the log
    shell('settings put global hide_error_dialogs 1')
    device.adb('logcat', '-G', '16M', check=False)
    device.adb('logcat', '-c', check=False)
    only = os.environ.get('E2E_TESTS', '').split()
    tests = [('screens', test_screens), ('tabs', test_tabs), ('slides', test_slides), ('library', test_library), ('import', test_import), ('read header', test_read_header), ('phrase', test_phrase), ('frame', test_frame), ('drag', test_drag), ('edge', test_edge), ('bars', test_bars), ('panel', test_panel), ('reimport', test_reimport), ('load', test_load), ('base', test_base), ('suggest', test_suggest), ('shake', test_shake), ('synonyms', test_synonyms), ('streaks', test_streaks), ('linemenu', test_linemenu), ('press', test_press), ('level', test_level), ('step', test_step), ('beginner', test_beginner), ('profiles', test_profiles), ('quizscroll', test_quizscroll)]
    results, failed = [], False
    seed()
    for name, test in tests:
        if only and name.split()[-1] not in only and name != 'import':
            continue
        if name in ('tabs', 'slides', 'library', 'edge', 'bars', 'load', 'base', 'suggest', 'shake', 'synonyms', 'streaks', 'linemenu', 'press', 'level', 'step', 'beginner', 'profiles', 'quizscroll') and name not in only:
            continue
        notes.clear()
        started = time.time()
        try:
            # These reopen the book; frame carries on in the one already open
            if name in ('read header', 'phrase', 'bars'):
                device.stop()
                device.launch('lyricsionary://books')
                open_book()
            test()
            results.append(f'- ✅ {name} ({time.time() - started:.0f} s)')
        except Exception as error:
            failed = True
            traceback.print_exc()
            device.screenshot(f'failed-{name.replace(" ", "-")}')
            results.append(f'- ❌ {name}: {error}')
        results.extend(notes)
    log = device.adb('logcat', '-d', '-v', 'time', check=False).decode(errors='replace')
    with open(os.path.join(device.OUT, 'logcat.txt'), 'w') as f:
        f.write(log)
    crashed = crashes(log)
    if crashed:
        failed = True
        results.append(f'- ❌ {len(crashed)} crash or not-responding report(s) in the log:\n\n```\n{crashed[0][:3000]}\n```')
    with open(os.path.join(device.OUT, 'summary.md'), 'a') as f:
        f.write('\n'.join(results) + '\n')
    print('\n'.join(results))
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()

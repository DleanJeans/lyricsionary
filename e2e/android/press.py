"""
Presses the buttons Android can list on the main screens and fails when one crashes the app (LYR-578). The web run
(scripts/press-buttons.js) reaches far more buttons far faster; this one is for what only Android does.
It can't press inside the sidebar while Android can't read it (the streaks test covers the Streak calendar).
"""
import os
import random
import time

import device
import fixtures
from device import find, screen, shell, wait

MINUTES = float(os.environ.get('E2E_PRESS_MINUTES', '40'))
DEPTH = 3
# The first of a list's rows stand for the rest
PER_LABEL = 3
CRASH = r'(Something went wrong|The app crashed last time|.*keeps stopping|.*isn\'t responding)'
SCREENS = ['songs', 'words', 'books', 'snippets', 'word/Hund?lang=German', 'learn/song-1']


def label(node):
    """What a button is, with numbers left out so a changed count doesn't make it a new one."""
    name = (node.desc or node.text or '').strip().replace('\n', ' ')[:60]
    return ''.join('#' if c.isdigit() else c for c in name) or f'at {node.center[0]},{node.center[1]}'


def buttons():
    nodes = screen()
    if not nodes:
        time.sleep(3)
        nodes = screen()
    seen, found = {}, {}
    for node in nodes:
        if not node.clickable or node.width <= 0 or node.height <= 0:
            continue
        name = label(node)
        seen[name] = seen.get(name, 0) + 1
        if seen[name] <= PER_LABEL:
            found[f'{name}~{seen[name]}'] = node
    return found


def trouble():
    if not device.pid():
        return 'the app is gone'
    crashed = find(CRASH)
    return f'crash screen: {crashed[0].text or crashed[0].desc}' if crashed else None


def open_screen(url, storage):
    device.stop()
    device.write_storage(storage)
    device.launch()
    wait(r'(?s).*(Library|Learn).*', 120)
    time.sleep(3)
    device.launch(f'lyricsionary://{url}')
    time.sleep(3)


def press(node):
    device.tap_at(*node.center)
    time.sleep(1.5)


def run(note):
    device.stop()
    kept = device.read_storage()
    storage = {**fixtures.song_storage(), '@lyricsionary_last_crash': 'null'}
    end = time.time() + MINUTES * 60
    done, crashes, lost, unread, pressed = set(), [], 0, [], 0
    # A different order each day, as a night doesn't get to every button
    order = random.Random(time.strftime('%Y-%m-%d'))
    for number, url in enumerate(SCREENS):
        # Each screen gets its share of what's left, so the first one can't take the whole night
        until = time.time() + (end - time.time()) / (len(SCREENS) - number)
        queue = [[]]
        here = None  # the path the app is at now, when known
        while queue and time.time() < until:
            path = queue.pop(0)
            try:
                if here != path[:-1] or not path:
                    open_screen(url, storage)
                    for step in path[:-1]:
                        press(buttons()[step])
                before = buttons()
                if not path:
                    if not before:
                        unread.append(url)
                    here = []
                    after = before
                else:
                    press(before[path[-1]])
                    pressed += 1
                    problem = trouble()
                    if problem:
                        crashes.append(f'{url}: {" > ".join(path)}: {problem}')
                        device.screenshot(f'60-press-crash-{len(crashes)}')
                        here = None
                        continue
                    after = buttons()
                    if set(after) == set(before):
                        here = path[:-1]
                        continue
                    device.back()
                    here = path[:-1] if set(buttons()) == set(before) else None
                if len(path) < DEPTH:
                    for key in order.sample(list(after), len(after)):
                        if key not in done and (not path or key not in before):
                            done.add(key)
                            queue.append(path + [key])
            except (KeyError, AssertionError, RuntimeError) as error:
                lost += 1
                here = None
                print(f'could not press {url}: {" > ".join(path)}: {error}', flush=True)
        note(f'{url}: {pressed} buttons pressed so far, {len(queue)} left when it moved on')
    device.stop()
    device.write_storage({key: kept.get(key, '[]') for key in ('@lyricsionary_songs', '@lyricsionary_words')})
    note(f'{pressed} buttons pressed, {len(crashes)} crashed, {lost} could not be pressed again')
    if unread:
        note(f'Android could not list these screens: {", ".join(unread)}')
    for crash in crashes:
        note(crash)
    assert not crashes, f'{len(crashes)} button(s) crashed the app'

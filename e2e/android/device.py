"""Drives the app on a running emulator with adb: taps, screenshots, the screen's text, and its saved data."""
import os
import re
import sqlite3
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET

PACKAGE = 'com.dleanjeans.lyricsionary'
DATA = f'/data/data/{PACKAGE}'
OUT = os.environ.get('E2E_OUT', 'e2e-results')


def adb(*args, check=True, timeout=120):
    result = subprocess.run(['adb', *args], capture_output=True, timeout=timeout)
    if check and result.returncode:
        raise RuntimeError(f"adb {' '.join(args)}: {result.stderr.decode(errors='replace').strip()}")
    return result.stdout


def shell(command, check=True):
    return adb('shell', command, check=check).decode(errors='replace')


class Node:
    def __init__(self, element):
        self.text = element.get('text', '')
        self.desc = element.get('content-desc', '')
        x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', element.get('bounds', '[0,0][0,0]')))
        self.x1, self.y1, self.x2, self.y2 = x1, y1, x2, y2
        self.clickable = element.get('clickable') == 'true' and element.get('enabled') != 'false'

    @property
    def center(self):
        return (self.x1 + self.x2) // 2, (self.y1 + self.y2) // 2

    @property
    def width(self):
        return self.x2 - self.x1

    @property
    def height(self):
        return self.y2 - self.y1

    def __repr__(self):
        return f'<{self.text!r} {self.desc!r} [{self.x1},{self.y1}][{self.x2},{self.y2}]>'


def screen():
    """Every node on screen. Empty when Android can't read it just now (something is animating)."""
    shell('rm -f /sdcard/ui.xml', check=False)
    shell('uiautomator dump /sdcard/ui.xml', check=False)
    xml = adb('exec-out', 'cat', '/sdcard/ui.xml', check=False)
    try:
        return [Node(e) for e in ET.fromstring(xml).iter('node')]
    except ET.ParseError:
        return []


def find(pattern, nodes=None):
    """The nodes whose text or accessibility label matches the whole regular expression."""
    regex = re.compile(pattern, re.S)
    return [n for n in (screen() if nodes is None else nodes) if regex.fullmatch(n.text) or regex.fullmatch(n.desc)]


def wait(pattern, timeout=60):
    end = time.time() + timeout
    while True:
        nodes = screen()
        found = find(pattern, nodes)
        if found:
            return found[0]
        # The emulator's own home screen can stop responding while it starts, with its message over the app
        if find(r"Pixel Launcher isn't responding", nodes):
            tap_at(*find(r'Wait', nodes)[0].center)
        if time.time() > end:
            seen = [n.text or n.desc for n in nodes if n.text or n.desc]
            raise AssertionError(f'"{pattern}" never showed. On screen: {seen[:40]}')
        time.sleep(1)


def tap_at(x, y):
    shell(f'input tap {x} {y}')


def tap(pattern, timeout=60):
    node = wait(pattern, timeout)
    tap_at(*node.center)
    time.sleep(1)
    return node


def hold_at(x, y, ms=900):
    shell(f'input swipe {x} {y} {x} {y} {ms}')


def swipe(x1, y1, x2, y2, ms=600):
    shell(f'input swipe {x1} {y1} {x2} {y2} {ms}')


def back():
    shell('input keyevent KEYCODE_BACK')
    time.sleep(1)


def size():
    w, h = re.findall(r'(\d+)x(\d+)', shell('wm size'))[-1]
    return int(w), int(h)


def screenshot(name):
    path = os.path.join(OUT, f'{name}.png')
    with open(path, 'wb') as f:
        f.write(adb('exec-out', 'screencap', '-p'))
    return path


def edge_is_plain(name):
    """Whether a screenshot's first rows of pixels are one color, as under a bar that covers the screen's top."""
    path = os.path.join(OUT, f'{name}.png')
    colors = subprocess.run(['convert', path, '-crop', '0x3+0+0', '+repage', '-format', '%k', 'info:'], capture_output=True, check=True).stdout
    return int(colors) == 1


def words_on_screen(widths=False):
    """Each drawn word and its middle, read off a screenshot: the app draws a paragraph as one view."""
    with tempfile.TemporaryDirectory() as folder:
        shot = os.path.join(folder, 's.png')
        with open(shot, 'wb') as f:
            f.write(adb('exec-out', 'screencap', '-p'))
        read = subprocess.run(['tesseract', shot, '-', '-l', 'deu', '--psm', '11', '-c', 'tessedit_create_tsv=1'], capture_output=True, check=True)
    tsv = read.stdout.decode()
    words = []
    for line in tsv.splitlines()[1:]:
        cells = line.split('\t')
        if len(cells) == 12 and cells[11].strip():
            left, top, width, height = (int(c) for c in cells[6:10])
            word = (cells[11].strip().strip('.,!?'), left + width // 2, top + height // 2)
            words.append((*word, width) if widths else word)
    if not words:
        with open(os.path.join(OUT, 'ocr-debug.txt'), 'a') as f:
            f.write(f'{read.stderr.decode(errors="replace")[:2000]}\noutput ({len(tsv)} characters):\n{tsv[:2000]}\n')
        screenshot('unread')
    return words


def word_at(word):
    """The middle of a word on screen, or None. Frames drawn around words make tesseract read neighbors as one."""
    for text, x, y, width in words_on_screen(widths=True):
        start = text.find(word)
        if start >= 0:
            return x - width // 2 + int(width * (start + len(word) / 2) / len(text)), y


def pid():
    return shell(f'pidof {PACKAGE}', check=False).strip()


def stop():
    shell(f'am force-stop {PACKAGE}')
    time.sleep(1)


def launch(url=None):
    if url:
        shell(f"am start -W -a android.intent.action.VIEW -d '{url}' {PACKAGE}")
    else:
        shell(f'monkey -p {PACKAGE} -c android.intent.category.LAUNCHER 1')
    time.sleep(3)


def read_storage():
    """The app's AsyncStorage as a dict. Stop the app first."""
    with tempfile.TemporaryDirectory() as folder:
        local = os.path.join(folder, 'RKStorage')
        for suffix in ('', '-wal', '-journal'):
            adb('pull', f'{DATA}/databases/RKStorage{suffix}', local + suffix, check=False)
        db = sqlite3.connect(local)
        rows = dict(db.execute('SELECT key, value FROM catalystLocalStorage'))
        db.close()
    return rows


def write_storage(changes):
    """Sets AsyncStorage keys, with the app stopped."""
    owner = shell(f'stat -c %u {DATA}').strip()
    with tempfile.TemporaryDirectory() as folder:
        local = os.path.join(folder, 'RKStorage')
        for suffix in ('', '-wal', '-journal'):
            adb('pull', f'{DATA}/databases/RKStorage{suffix}', local + suffix, check=False)
        db = sqlite3.connect(local)
        db.execute('CREATE TABLE IF NOT EXISTS catalystLocalStorage (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        db.executemany('INSERT OR REPLACE INTO catalystLocalStorage VALUES (?, ?)', changes.items())
        db.commit()
        db.execute('PRAGMA journal_mode=DELETE')
        db.close()
        shell(f'rm -f {DATA}/databases/RKStorage*')
        adb('push', local, f'{DATA}/databases/RKStorage')
    shell(f'chown {owner}:{owner} {DATA}/databases/RKStorage && chmod 660 {DATA}/databases/RKStorage && restorecon -R {DATA}/databases')


def read_file(path):
    return adb('exec-out', 'cat', f'{DATA}/files/{path}').decode()

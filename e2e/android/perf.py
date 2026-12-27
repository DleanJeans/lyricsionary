"""LYR-515: what each step of using the app costs, by thread. Only runs when named (tests=perf)."""
import re
import time

import device
import fixtures
from device import find, screen, shell

SAMPLER = r'''
p=$(pidof PKG)
snap() { echo "T $(date +%s%N)"; for t in /proc/$p/task/*; do read n < $t/comm; read a b c < $t/schedstat; echo "${t##*/} $a $n"; done; } 2>/dev/null
snap; snap
ACTION &
i=0; while [ $i -lt COUNT ]; do snap; sleep 0.08; i=$((i+1)); done
'''


def group(name):
    if name.startswith('mqt_v_js') or name.startswith('mqt_js'):
        return 'js'
    if device.PACKAGE.endswith(name) or name in device.PACKAGE or name.endswith('lyricsionary'):
        return 'ui'
    if name.startswith('RenderThread') or name.startswith('hwui'):
        return 'render'
    return 'other'


def measure(action, seconds):
    """Runs `action` (a shell command) and samples every thread's CPU time for `seconds`."""
    out = shell(SAMPLER.replace('PKG', device.PACKAGE).replace('ACTION', action).replace('COUNT', str(int(seconds * 7))), check=False)
    snaps = []
    for row in out.splitlines():
        cells = row.split(None, 2)
        if row.startswith('T '):
            snaps.append((int(cells[1]) / 1e6, {}))
        elif len(cells) == 3 and cells[0].isdigit():
            snaps[-1][1][cells[0]] = (int(cells[1]) / 1e6, cells[2])
    first, last = snaps[0][1], snaps[-1][1]
    totals, names = {}, {}
    for tid, (ms, name) in last.items():
        used = ms - first.get(tid, (0, ''))[0]
        totals[group(name)] = totals.get(group(name), 0) + used
        names[name] = names.get(name, 0) + used
    # Busy: the JS or UI thread used over a quarter of the time between two samples
    begin = end = None
    for (t0, a), (t1, b) in zip(snaps, snaps[1:]):
        used = {'js': 0, 'ui': 0}
        for tid, (ms, name) in b.items():
            if group(name) in used:
                used[group(name)] += ms - a.get(tid, (ms, ''))[0]
        if t1 > t0 and max(used.values()) > 0.25 * (t1 - t0):
            begin = t0 if begin is None else begin
            end = t1
    span = (end - begin) if begin is not None else 0
    window = snaps[-1][0] - snaps[0][0]
    others = sorted(((n, ms) for n, ms in names.items() if group(n) == 'other' and ms > 30), key=lambda x: -x[1])[:5]
    return totals, span, window, others


def test_perf(note):
    device.stop()
    storage, text = fixtures.perf_library()
    device.write_storage(storage)
    owner = shell(f'stat -c %u {device.DATA}').strip()
    with open('/tmp/perf-book.json', 'w') as f:
        f.write(text)
    shell(f'mkdir -p {device.DATA}/files/books')
    device.adb('push', '/tmp/perf-book.json', f'{device.DATA}/files/books/perf-book.json')
    shell(f'chown -R {owner}:{owner} {device.DATA}/files/books && restorecon -R {device.DATA}/files')
    width, height = device.size()

    def mark(label):
        shell(f"log -t PERFSTEP '{label}'")

    def step(label, action, seconds=8):
        if action != 'true':
            waited = quiet(20)
            if waited is None or waited > 3:
                note(f'(waited {waited} s for quiet)')
        mark(label)
        totals, span, window, others = measure(action, seconds)
        note(f"{label}: busy {span:.0f} ms | js {totals.get('js', 0):.0f} ui {totals.get('ui', 0):.0f} render {totals.get('render', 0):.0f} other {totals.get('other', 0):.0f} ({window / 1000:.0f} s) {', '.join(f'{n} {ms:.0f}' for n, ms in others)}")

    def at(pattern, lowest=False, below=0):
        nodes = [n for n in find(pattern) if n.center[1] > height * below] or [device.wait(pattern, 40)]
        node = (max if lowest else min)(nodes, key=lambda n: n.center[1])
        return node.center

    def tap(label, pattern, seconds=8, lowest=False, below=0):
        try:
            x, y = at(pattern, lowest, below)
        except AssertionError as error:
            note(f'{label}: not found ({str(error)[:300]})')
            device.screenshot('p-missing-' + re.sub(r'\W+', '-', label))
            return False
        step(label, f'input tap {x} {y}', seconds)
        device.screenshot('p-' + re.sub(r'\W+', '-', label))
        return True

    idle = lambda label: step(f'idle on {label}', 'true', 5)
    swipe = lambda label: step(f'scroll {label}', f'(input swipe {width // 2} {height * 7 // 10} {width // 2} {height * 3 // 10} 250; sleep 0.4; input swipe {width // 2} {height * 7 // 10} {width // 2} {height * 3 // 10} 250; sleep 0.4; input swipe {width // 2} {height * 7 // 10} {width // 2} {height * 3 // 10} 250)', 6)

    def quiet(limit=90):
        started = time.time()
        while time.time() - started < limit:
            totals, _, window, _ = measure('true', 2)
            if totals.get('js', 0) < 0.08 * window and window > 500:
                return time.time() - started
        return None

    # The first start with this data does work done once (moving old words over, counting the book)
    shell(f'monkey -p {device.PACKAGE} -c android.intent.category.LAUNCHER 1')
    time.sleep(3)
    note(f'first start with the data: quiet after {quiet(150)} s')
    device.screenshot('p-first')
    device.stop()
    mark('cold start')
    shell(f'am start -n $(cmd package resolve-activity --brief {device.PACKAGE} | tail -n 1) > /dev/null; sleep 0.2')
    step('cold start', 'true', 20)
    note(f'quiet {quiet()} s later')
    device.screenshot('p-start')
    idle('start')
    bar = {}
    for name in ('Library', 'Learn', 'Words', 'Web'):
        bar[name] = at(name, True)

    def tab(label, name, seconds=8):
        step(label, f'input tap {bar[name][0]} {bar[name][1]}', seconds)
        device.screenshot('p-' + re.sub(r'\W+', '-', label))

    tab('Library, first', 'Library', 12)
    idle('Library')
    tab('Words, first', 'Words', 12)
    idle('Words')
    swipe('Words')
    tab('Learn again', 'Learn')
    tab('Library again', 'Library')
    tab('Words again', 'Words')
    tab('Library 3rd', 'Library')
    tap('Songs list', r'Songs')
    swipe('Songs')
    device.shell(f'input swipe {width // 2} {height // 3} {width // 2} {height * 9 // 10} 150')
    time.sleep(3)
    if tap('open a song', rf'(?s).*{fixtures.PERF_SONG} \d+.*', 15, below=0.4):
        idle('song')
        swipe('song')
        texts = [n for n in screen() if n.text and height * 0.35 < n.center[1] < height * 0.6 and re.fullmatch(r'[A-Za-z]{4,}', n.text)]
        if texts:
            for k, n in enumerate(texts[:9:4]):
                step(f'tap word {k + 1}', f'input tap {n.center[0]} {n.center[1]}', 8)
                device.screenshot(f'p-word-{k + 1}')
        else:
            note('no lyric word found on screen')
    shell('input keyevent KEYCODE_BACK')
    time.sleep(2)
    device.screenshot('p-after-word')
    tab('Library after song', 'Library')
    tap('Books list', r'Books')
    if tap('open the book', rf'(?s).*{fixtures.PERF_BOOK}.*', 15, below=0.2):
        idle('book')
        swipe('book')
        step('tap in book', f'input tap {width // 2} {height // 2}', 8)
        device.screenshot('p-book-tap')
        shell('input keyevent KEYCODE_BACK')
        time.sleep(2)
    device.screenshot('p-after-book')
    step('open sidebar', f'input swipe {width - 110} {height // 2} {width // 4} {height // 2} 250', 12)
    device.screenshot('p-sidebar')
    idle('sidebar')
    step('close sidebar', f'input tap 40 {height // 2}', 6)
    step('open sidebar again', f'input swipe {width - 110} {height // 2} {width // 4} {height // 2} 250', 8)
    step('close sidebar again', f'input tap 40 {height // 2}', 6)
    tab('Words last', 'Words')
    # A review: the goal's words, answered with the first option
    tab('Learn for a review', 'Learn')
    if tap('start a review', r"(?s).*(Finish today|Start review).*", 15):
        for k in range(4):
            note('quiz: ' + ' / '.join((n.text or n.desc) for n in screen() if (n.text or n.desc))[:500])
            options = [n for n in screen() if re.fullmatch(r'meaning \d+', n.text or '') and n.center[1] > height * 0.3]
            if not options:
                options = [n for n in screen() if re.fullmatch(r'(?s).*(Show answer|I don.t know|Skip|Next).*', n.text or n.desc or '')]
            if not options:
                break
            step(f'answer {k + 1}', f'input tap {options[0].center[0]} {options[0].center[1]}', 6)
            device.screenshot(f'p-answer-{k + 1}')
            nexts = [n for n in screen() if re.fullmatch(r'Next', n.text or n.desc or '')]
            if nexts:
                step(f'next {k + 1}', f'input tap {nexts[0].center[0]} {nexts[0].center[1]}', 6)
                device.screenshot(f'p-next-{k + 1}')

import { startPointerDrag } from '../src/utils/pointerDrag';

function fakeWindow() {
  const target = new EventTarget();
  const body = { style: { userSelect: '', cursor: '' } as Record<string, string> };
  return {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    document: { body },
    fire(type: string, clientX?: number) {
      const e = new Event(type) as Event & { clientX?: number };
      if (clientX != null) e.clientX = clientX;
      target.dispatchEvent(e);
    },
  };
}

describe('resize handle pointer drag (Firefox/Zen)', () => {
  it('follows window pointer moves and ends on pointerup', () => {
    const win = fakeWindow();
    const moves: number[] = [];
    const ends: number[] = [];
    let prevented = false;
    startPointerDrag({ clientX: 500, button: 0, preventDefault: () => (prevented = true) }, { onMove: (dx) => moves.push(dx), onEnd: (dx) => ends.push(dx) }, win as never);
    // The default mousedown action (text selection / native drag) is what stole Firefox's moves
    expect(prevented).toBe(true);
    expect(win.document.body.style.userSelect).toBe('none');
    win.fire('pointermove', 480);
    win.fire('pointermove', 420);
    win.fire('pointerup', 410);
    expect(moves).toEqual([-20, -80]);
    expect(ends).toEqual([-90]);
    expect(win.document.body.style.userSelect).toBe('');
    win.fire('pointermove', 100);
    expect(moves).toHaveLength(2);
  });

  it('keeps the last width when the pointer is cancelled', () => {
    const win = fakeWindow();
    const ends: number[] = [];
    startPointerDrag({ clientX: 100 }, { onMove: () => {}, onEnd: (dx) => ends.push(dx) }, win as never);
    win.fire('pointermove', 160);
    win.fire('pointercancel');
    expect(ends).toEqual([60]);
  });

  it('ignores right clicks', () => {
    const win = fakeWindow();
    const onEnd = jest.fn();
    startPointerDrag({ clientX: 100, button: 2 }, { onMove: () => {}, onEnd }, win as never);
    win.fire('pointerup', 50);
    expect(onEnd).not.toHaveBeenCalled();
  });
});

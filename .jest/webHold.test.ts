import { afterEach, describe, expect, it, vi } from 'vitest';
import { webHoldProps } from '../src/utils/webHold';

const at = (clientX: number, clientY = 0) => ({ nativeEvent: { clientX, clientY } });

describe('holding a word on web (LYR-471)', () => {
  afterEach(() => vi.useRealTimers());

  it('runs the hold and leaves the release unpressed when it was used', () => {
    vi.useFakeTimers();
    const press = vi.fn();
    const hold = vi.fn(() => true);
    const word = webHoldProps(press, hold);
    word.onPointerDown(at(0));
    vi.advanceTimersByTime(500);
    word.onPointerUp();
    word.onPress();
    expect(hold).toHaveBeenCalledTimes(1);
    expect(press).not.toHaveBeenCalled();
  });

  it('leaves the press to the innermost word of a joined phrase', () => {
    vi.useFakeTimers();
    const inner = vi.fn(() => true);
    const outer = vi.fn(() => true);
    const event = at(0);
    webHoldProps(undefined, inner).onPointerDown(event);
    webHoldProps(undefined, outer).onPointerDown(event);
    vi.advanceTimersByTime(500);
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });

  it('presses on a short tap, a drag or a hold nothing used', () => {
    vi.useFakeTimers();
    const press = vi.fn();
    const hold = vi.fn(() => false);
    const word = webHoldProps(press, hold);
    word.onPointerDown(at(0));
    word.onPress();
    word.onPointerDown(at(0));
    word.onPointerMove(at(30));
    vi.advanceTimersByTime(500);
    expect(hold).not.toHaveBeenCalled();
    word.onPointerDown(at(0));
    vi.advanceTimersByTime(500);
    word.onPress();
    expect(press).toHaveBeenCalledTimes(2);
  });
});

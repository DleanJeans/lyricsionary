import { ROLL, nextRollDelay, resetRollStagger, rollFades, rollGlideMs, rollOverflow, rollRoundMs } from '../src/utils/rolling';

declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');
const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('LYR-178: long words and IPA roll back and forth instead of "…"', () => {
  it('rolls only when the text is wider than its room', () => {
    expect(rollOverflow(200, 180)).toBe(0);
    expect(rollOverflow(200, 201)).toBe(0); // a pixel of rounding
    expect(rollOverflow(200, 263.4)).toBe(64);
    // Not measured yet
    expect(rollOverflow(0, 263)).toBe(0);
  });

  it('moves at an even speed, with a shortest move so a few pixels do not jump', () => {
    expect(rollGlideMs(400)).toBe(10_000);
    expect(rollGlideMs(80)).toBe(2000);
    expect(rollGlideMs(5)).toBe(ROLL.minGlideMs);
    // To the end, rest, back, rest
    expect(rollRoundMs(80)).toBe(2 * 2000 + 2 * ROLL.restMs);
  });

  it('starts rows that show together a little apart, in short cycles', () => {
    resetRollStagger();
    const now = 10_000;
    const delays = Array.from({ length: 7 }, (_, i) => nextRollDelay(now + i * 10));
    expect(delays).toEqual([1500, 1900, 2300, 2700, 3100, 1500, 1900]);
    // A row that shows later on its own waits the plain time
    expect(nextRollDelay(now + 5000)).toBe(ROLL.waitMs);
  });

  it('fades only the side that still has hidden text', () => {
    expect(rollFades(0, 60)).toEqual({ left: false, right: true });
    expect(rollFades(30, 60)).toEqual({ left: true, right: true });
    expect(rollFades(60, 60)).toEqual({ left: true, right: false });
    expect(rollFades(0, 0)).toEqual({ left: false, right: false });
  });

  it('rolls twice, then rests; a tap while rolling stops it; a sideways drag scrolls it at any time', () => {
    expect(ROLL.rounds).toBe(2);
    const src = read('src/components/RollingText.tsx');
    // The tap is taken only while rolling, so a resting word still opens on a tap
    expect(src).toMatch(/<Pressable\s+disabled=\{!rolling\}\s+onPress=\{hold\}/);
    // The text's own drag moves it (the scroll view never scrolls by hand), and starts before a row's swipe
    expect(src).toMatch(/scrollEnabled=\{false\}/);
    expect(src).toMatch(/Gesture\.Pan\(\)[\s\S]*\.activeOffsetX\(\[-DRAG_START, DRAG_START\]\)/);
    expect(src).toMatch(/const DRAG_START = [1-9];/);
    expect(src).toMatch(/clamp\(dragFrom\.value - e\.translationX, 0, overShared\.value\)/);
    expect(src).toMatch(/pan\.withRef\(dragRef\)/);
    // Reduce motion: no rolling, the pieces wrap
    expect(src).toMatch(/if \(reduceMotion\)[\s\S]*styles\.wrap/);
    // The move runs on the UI thread
    expect(src).toMatch(/scrollTo\(ref, now, 0, false\)/);
  });

  it('a Words card swipe to delete waits for a drag on its long word, so the drag scrolls the word (LYR-178 follow-up)', () => {
    const src = read('src/components/WordCard.tsx');
    expect(src).toMatch(/wordDragRef=\{wordDragRef\}/);
    expect(src).toMatch(/<Swipeable[\s\S]*waitFor=\{wordDragRef\}/);
    expect(src).toMatch(/<RollingText fadeColor=\{Colors\.surface\} dragRef=\{dragRef\}>/);
  });

  it('no word or IPA is cut with "…" where it used to be', () => {
    const card = read('src/components/WordCard.tsx');
    expect(card).not.toMatch(/text=\{item\.word\}[^>]*numberOfLines/);
    expect(card).not.toMatch(/text=\{ipa\}[^>]*numberOfLines/);
    expect((card.match(/<WordAndIpa /g) ?? []).length).toBe(2);
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).not.toMatch(/styles\.frequencyWord[^>]*numberOfLines/);
    expect(words).not.toMatch(/styles\.frequencyIpa[^>]*numberOfLines/);
    const lookup = read('src/screens/WordLookupScreen.tsx');
    expect(lookup).toMatch(/<RollingText[^>]*>\s*<Text style=\{\[styles\.headerTitle, styles\.headerTitleInRow\]\}>\{displayWord\}/);
    const quiz = read('src/components/WordQuiz.tsx');
    expect(quiz).not.toMatch(/styles\.optionIpa\} numberOfLines/);
  });
});

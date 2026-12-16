import type { ReviewItem } from '../src/utils/reviewQuiz';
import { pickSwapItem } from '../src/utils/reviewQuiz';
import { canRecognizeWith } from '../src/services/speechRecognition';

const item = (id: string, language: string, speak = false) => ({ entry: { id, word: id, language }, kind: 'meaning', speak }) as unknown as ReviewItem;

describe('pickSwapItem (a dropped quiz keeps the review and language counts)', () => {
  it('takes the next due word of the same language first', () => {
    const swap = pickSwapItem('Italian', [item('de1', 'German'), item('it1', 'Italian')], () => [item('it-extra', 'Italian')], false);
    expect(swap?.entry.id).toBe('it1');
  });
  it('falls back to another saved word of that language when none is due, instead of shrinking the review', () => {
    const extras = vi.fn(() => [item('de-extra', 'German'), item('it-extra', 'Italian')]);
    const swap = pickSwapItem('Italian', [item('de1', 'German')], extras, false);
    expect(swap?.entry.id).toBe('it-extra');
    expect(extras).toHaveBeenCalledTimes(1);
  });
  it('makes the extra words only when needed', () => {
    const extras = vi.fn(() => []);
    pickSwapItem('Italian', [item('it1', 'Italian')], extras, false);
    expect(extras).not.toHaveBeenCalled();
  });
  it('passes over voice quizzes while they are paused', () => {
    const swap = pickSwapItem('Italian', [item('it1', 'Italian', true)], () => [item('it2', 'Italian', true), item('it3', 'Italian')], true);
    expect(swap?.entry.id).toBe('it3');
  });
  it('uses any due word when the language has nothing left, and null when nothing is', () => {
    expect(pickSwapItem('Italian', [item('de1', 'German')], () => [], false)?.entry.id).toBe('de1');
    expect(pickSwapItem('Italian', [], () => [], false)).toBeNull();
  });
});

describe('canRecognizeWith (voice quizzes only where speech can be recognized)', () => {
  const mod = (available: boolean) => ({ start: () => {}, isRecognitionAvailable: () => available });
  it('needs the native module in the app (an old APK lacks it)', () => {
    expect(canRecognizeWith(null, 'android')).toBe(false);
    expect(canRecognizeWith(mod(false), 'android')).toBe(true);
  });
  it('on web needs the browser to have the Web Speech API', () => {
    expect(canRecognizeWith(mod(true), 'web')).toBe(true);
    expect(canRecognizeWith(mod(false), 'web')).toBe(false);
    expect(canRecognizeWith({ start: () => {}, isRecognitionAvailable: () => { throw new Error('x'); } }, 'web')).toBe(false);
  });
});

describe('Say the word quiz when speech cannot be recognized', () => {
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const quiz = readFileSync('src/components/WordQuiz.tsx', 'utf8');
  const session = readFileSync('src/components/ReviewSession.tsx', 'utf8');
  it('greys the mic out and hides the note and "I can\'t say it"', () => {
    expect(quiz).toMatch(/speechOff \? 'mic-off'/);
    expect(quiz).toMatch(/!answered && !speechOff && <Text style=\{styles\.speakHint\}/);
    expect(quiz).toMatch(/typed && !answered && !speechOff &&/);
  });
  it('says why on the switch button, with "device" on web', () => {
    expect(session).toMatch(/speechOff \? `This \$\{speechDeviceWord\(\)\} can't recognize speech here\. Try another quiz\.`/);
  });
});

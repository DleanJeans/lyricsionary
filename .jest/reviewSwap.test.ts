import type { ReviewItem } from '../src/utils/reviewQuiz';
import { pickSwapItem } from '../src/utils/reviewQuiz';
import { canRecognizeWith, speechModeFor } from '../src/services/speechRecognition';
import { dictationKeys, isBlockedInput, isTypingKey } from '../src/utils/osDictation';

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
  // The mic itself lives in SpeakWord.tsx, shared with Review's say-it row (LYR-205)
  const speak = readFileSync('src/components/SpeakWord.tsx', 'utf8');
  it('greys the mic out and hides the note and "I can\'t say it"', () => {
    expect(speak).toMatch(/off \? 'mic-off'/);
    expect(speak).toMatch(/speech\.mode === 'recognizer' && <Text style=\{styles\.status\}/);
    expect(quiz).toMatch(/answered \? \(\s*<View style=\{styles\.speakBox\} \/>\s*\) : \(\s*<SpeakWordBox speech=\{speech\}>/);
    expect(quiz).toMatch(/typed && !answered && !speechOff && !renderGiveUp &&/);
    // Review's box of speaking actions (LYR-201) leaves "I can't say it" out too
    expect(session).toMatch(/!cantSay && speechMode !== 'none' \? <SayAction icon="volume-medium-outline" label="I can't say it"/);
  });
  it('says why on the switch button, with "device" on web', () => {
    expect(session).toMatch(/speechMode === 'none' \? `No speech on this \$\{speechDeviceWord\(\)\}\? Try another quiz`/);
    expect(session).toMatch(/speechMode === 'dictation' \? "Can't use dictation\?"/);
  });
  it('shows the dictation box in a browser without a recognizer', () => {
    expect(speak).toMatch(/if \(speech\.mode !== 'dictation'\) return null;\s*return <DictationBox/);
    expect(speak).toMatch(/<SpeakDictation speech=\{speech\} \/>/);
  });
});

describe('speech mode', () => {
  const mod = (available: boolean) => ({ start: () => {}, isRecognitionAvailable: () => available });
  it('listens where it can, falls back to Dictation in a browser, and nothing on a phone without it', () => {
    expect(speechModeFor(mod(true), 'web')).toBe('recognizer');
    expect(speechModeFor(mod(false), 'web')).toBe('dictation');
    expect(speechModeFor(null, 'web')).toBe('dictation');
    expect(speechModeFor(mod(false), 'android')).toBe('recognizer');
    expect(speechModeFor(null, 'android')).toBe('none');
  });
});

describe('dictation box', () => {
  it('names the Dictation keys on Mac and Windows only', () => {
    expect(dictationKeys('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit')).toEqual(['fn', 'fn']);
    expect(dictationKeys('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toEqual(['Win', 'H']);
    expect(dictationKeys('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBeNull();
    expect(dictationKeys('Mozilla/5.0 (X11; Linux x86_64)')).toBeNull();
  });
  it('refuses typed letters and the paste shortcut, but not editing keys or Dictation', () => {
    expect(isTypingKey({ key: 's' })).toBe(true);
    expect(isTypingKey({ key: ' ' })).toBe(true);
    expect(isTypingKey({ key: 'v', metaKey: true })).toBe(true);
    expect(isTypingKey({ key: 'V', ctrlKey: true })).toBe(true);
    expect(isTypingKey({ key: 'Backspace' })).toBe(false);
    expect(isTypingKey({ key: 'Escape' })).toBe(false);
    expect(isTypingKey({ key: 'a', metaKey: true })).toBe(false);
  });
  it('refuses pasted and dropped text, but not dictated text', () => {
    expect(isBlockedInput('insertFromPaste')).toBe(true);
    expect(isBlockedInput('insertFromDrop')).toBe(true);
    expect(isBlockedInput('insertText')).toBe(false);
    expect(isBlockedInput('insertReplacementText')).toBe(false);
    expect(isBlockedInput(undefined)).toBe(false);
  });
});

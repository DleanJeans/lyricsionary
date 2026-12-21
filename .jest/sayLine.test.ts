import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { listenOptions, listenWith } from '../src/services/speechRecognition';
import type { WordEntry } from '../src/types';
import { heardWord, newlySaid, restsIn, SAY_LINE_TYPE, sayLineEarn, sayLineWords } from '../src/utils/sayLine';
import { afterTypeAnswer, setSpeakingOff, skillPoints, skillType, type SkillWord } from '../src/utils/skills';
import { lineAnswerChanges } from '../src/utils/wordQuiz';

const HOUR = 60 * 60 * 1000;
const now = new Date(2026, 11, 21, 16).getTime();
const LINE = "Steh' im Regen und rauch'";
const word = (w: string, extra: Partial<WordEntry> = {}): WordEntry =>
  ({
    id: w,
    word: w,
    language: 'German',
    pronunciation: 'x',
    contexts: [{ context: LINE }],
    ...extra,
  }) as unknown as WordEntry;
const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

beforeEach(() => setSpeakingOff([]));

describe('Say the line (LYR-211)', () => {
  it('is a bonus Speaking type', () => {
    expect(skillType(SAY_LINE_TYPE)).toMatchObject({ skills: ['speaking'], bonus: true });
  });

  it('earns a saved word its next Speaking type, and nothing for a resting, full, repeated or unsaved word', () => {
    const regen = word('regen');
    expect(sayLineEarn(regen, now)).toEqual({ earn: 'points', points: 25 });
    // Quizzed on Speaking an hour ago: rests 4 hours from then (LYR-209)
    const resting = word('im', { quiz: { lastAnsweredAt: now - HOUR, skillAt: { speaking: now - HOUR } } } as Partial<WordEntry>);
    expect(sayLineEarn(resting, now)).toEqual({ earn: 'resting', points: 0, restsUntil: now + 3 * HOUR });
    // Every Speaking type ticked off
    let full: SkillWord = word('und');
    for (const id of ['say-word', 'say-word-blind', 'say-gap', 'say-gap-blind']) full = { ...full, ...afterTypeAnswer(full, id, true, false, now - 400 * HOUR) };
    expect(skillPoints(full, 'speaking')).toBe(100);
    expect(sayLineEarn(full as WordEntry, now).earn).toBe('full');
    expect(sayLineEarn(undefined, now).earn).toBe('none');
    setSpeakingOff(['German']);
    expect(sayLineEarn(regen, now).earn).toBe('none');
  });

  it("lists the line's words, saved ones with what they earn, a repeated one only once", () => {
    const saved = new Map([['Regen', word('regen')], ["rauch'", word('rauch')]]);
    const words = sayLineWords(`${LINE} Regen`, (w) => saved.get(w), now);
    expect(words.map((w) => w.text)).toEqual(["Steh'", 'im', 'Regen', 'und', "rauch'", 'Regen']);
    expect(words.map((w) => w.earn)).toEqual(['none', 'none', 'points', 'none', 'points', 'none']);
  });

  it('matches each word of the line in what was heard, keeping words already said', () => {
    const words = sayLineWords(LINE, () => undefined, now);
    expect(newlySaid(words, ['steh im regen und raus'], new Set())).toEqual([0, 1, 2, 3]);
    expect(newlySaid(words, ['rauch'], new Set([0, 1, 2, 3]))).toEqual([4]);
    expect(newlySaid(words, ['steh im regen'], new Set([0]))).toEqual([1, 2]);
    // A line written without spaces is found inside what was heard
    expect(heardWord(['我 爱 你'], '爱')).toBe(true);
  });

  it('counts a right say like a whole-line answer: Speaking ticked off and rested', () => {
    const before = word('regen');
    const after = { ...before, ...lineAnswerChanges(before, SAY_LINE_TYPE, true, now) };
    expect(after.quizTypes?.['say-word']).toMatchObject({ correct: true });
    expect(after.quiz?.skillAt?.speaking).toBe(now);
    expect(sayLineEarn(after, now + HOUR).earn).toBe('resting');
  });

  it('says how long a word rests', () => {
    expect(restsIn(now + 40 * 60000, now)).toBe('in 40 min');
    expect(restsIn(now + 2.5 * HOUR, now)).toBe('in 3 h');
  });

  it('listens for a whole line with the free-form model and reports what it hears so far', async () => {
    const options = listenOptions('German', LINE, { line: true });
    expect(options.androidIntentOptions).toEqual({ EXTRA_LANGUAGE_MODEL: 'free_form' });
    expect(options.iosTaskHint).toBe('dictation');
    const listeners: Record<string, ((e?: any) => void)[]> = {};
    const module = {
      isRecognitionAvailable: () => true,
      requestPermissionsAsync: async () => ({ granted: true }),
      addListener: (name: string, fn: (e?: any) => void) => {
        (listeners[name] ??= []).push(fn);
        return { remove: () => {} };
      },
      start: vi.fn(),
    };
    const onPartial = vi.fn();
    const onDone = vi.fn();
    listenWith(module, 'German', LINE, onDone, undefined, { line: true, onPartial });
    await new Promise((r) => setTimeout(r, 0));
    expect(module.start.mock.calls[0][0].androidIntentOptions.EXTRA_LANGUAGE_MODEL).toBe('free_form');
    listeners.result.forEach((fn) => fn({ isFinal: false, results: [{ transcript: 'steh im' }] }));
    expect(onPartial).toHaveBeenCalledWith('steh im');
    listeners.end.forEach((fn) => fn());
    expect(onDone).toHaveBeenCalledWith({ type: 'heard', alternatives: ['steh im'] });
  });

  it('opens from the toolbar, the long-press sheet and the Spotify bar, in the Dictate panel spot', () => {
    expect(src('components/LineHoverActions.tsx')).toMatch(/icon="mic-outline" tip="Say this line"/);
    expect(src('components/LineActionSheet.tsx')).toMatch(/label="Say this line"/);
    expect(src('components/SpotifyBar.tsx')).toMatch(/label="Say line"/);
    const learn = src('screens/LearnScreen.tsx');
    expect(learn).toMatch(/dictationPanel \?\? sayLinePanel \?\? gapPanel/);
    expect(learn).toMatch(/recordLineAnswer\(SAY_LINE_TYPE/);
    // What was heard shows above the mic
    const panel = src('components/SayLine.tsx');
    expect(panel.indexOf('<HeardTry')).toBeLessThan(panel.indexOf('<MicButton'));
    expect(panel).toMatch(/<MicButton speech=\{speech\} what="line" \/>/);
  });
});

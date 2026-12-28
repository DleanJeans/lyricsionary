import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { listenOptions, listenWith } from '../src/services/speechRecognition';
import type { WordEntry } from '../src/types';
import { heardWord, linePoints, liveSaid, newlySaid, restsIn, SAY_LINE_TYPE, sayLineEarn, sayLineWords, saysAlone } from '../src/utils/sayLine';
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

  it("adds up what the whole line can earn, for the menu's +n pill (LYR-586)", () => {
    const saved = new Map([
      ['Regen', word('regen')],
      ["rauch'", word('rauch')],
      ['im', word('im', { quiz: { lastAnsweredAt: now - HOUR, skillAt: { speaking: now - HOUR } } } as Partial<WordEntry>)],
    ]);
    // Two words earn, one rests, one comes up again, the others aren't saved
    expect(linePoints(sayLineWords(`${LINE} Regen`, (w) => saved.get(w), now))).toBe(50);
    expect(linePoints(sayLineWords(LINE, () => undefined, now))).toBe(0);
    const menu = src('components/LineActionSheet.tsx');
    expect(menu).toContain('pill={sayPoints > 0 ? `+${sayPoints}` : undefined}');
  });

  it('matches each word of the line in what was heard, keeping words already said', () => {
    const words = sayLineWords(LINE, () => undefined, now);
    expect(newlySaid(words, ['steh im regen und raus'], new Set())).toEqual([0, 1, 2, 3]);
    expect(newlySaid(words, ['rauch'], new Set([0, 1, 2, 3]))).toEqual([4]);
    expect(newlySaid(words, ['steh im regen'], new Set([0]))).toEqual([1, 2]);
    // A line written without spaces is found inside what was heard
    expect(heardWord(['我 爱 你'], '爱')).toBe(true);
  });

  describe('words turn green while the line is being said (LYR-411)', () => {
    const live = (line: string, heard: string, said: number[] = [], saved: string[] = []) =>
      liveSaid(sayLineWords(line, (w) => (saved.includes(w) ? word(w) : undefined), now), heard, new Set(said));

    it('adds words one by one as more is heard', () => {
      expect(live(LINE, '')).toEqual([]);
      expect(live(LINE, 'steh')).toEqual([0]);
      expect(live(LINE, 'steh im')).toEqual([0, 1]);
      expect(live(LINE, 'steh im Regen und')).toEqual([0, 1, 2, 3]);
      expect(live(LINE, 'steh im Regen und rauch')).toEqual([0, 1, 2, 3, 4]);
    });

    it('turns a word that comes up twice green one spot at a time', () => {
      const line = 'Ich will, was ich will';
      expect(live(line, 'ich')).toEqual([0]);
      expect(live(line, 'ich will')).toEqual([0, 1]);
      expect(live(line, 'ich will was ich')).toEqual([0, 1, 2, 3]);
      expect(live('la la la', 'la la')).toEqual([0, 1]);
    });

    it('goes on after a word it misheard or that was skipped', () => {
      expect(live(LINE, 'steh ihm Regen')).toEqual([0, 2]);
      expect(live(LINE, 'Regen und rauch')).toEqual([2, 3, 4]);
      // Out of the line's order: only the longer run counts for now
      expect(live(LINE, 'und steh im Regen')).toEqual([0, 1, 2]);
    });

    it('fills in a missed word on the next try, even one said before at another spot', () => {
      const line = 'Ich will, was ich will';
      expect(live(line, 'ich', [0, 1, 2])).toEqual([3]);
      expect(live(line, 'ich will was ich will', [0, 1, 2])).toEqual([0, 1, 2, 3, 4]);
    });

    it('takes words heard in pieces, saved phrases, and lines written without spaces', () => {
      expect(live("j'ai tout dit", 'j ai tout')).toEqual([0, 1]);
      expect(live('tout à fait vrai', 'tout à', [], ['tout à fait'])).toEqual([]);
      expect(live('tout à fait vrai', 'tout à fait', [], ['tout à fait'])).toEqual([0]);
      expect(live('我爱你', '我爱')).toEqual([0, 1]);
      expect(live('二人だけ', '二人だ', [], ['二人'])).toEqual([0, 1]);
    });

    it('only marks what the check at the end would count too', () => {
      for (const heard of ['steh im', 'im regen und raus', 'rauch', 'stehen im segen']) {
        const words = sayLineWords(LINE, () => undefined, now);
        const end = newlySaid(words, [heard], new Set());
        expect(liveSaid(words, heard, new Set()).every((i) => end.includes(i))).toBe(true);
      }
    });

    it('is fed what is heard so far, from the mic and from Dictation, and keeps a green word green', () => {
      const speak = src('components/SpeakWord.tsx');
      expect(speak).toMatch(/const allSaid = hearLive\(text\);/);
      expect(speak).toMatch(/onLive=\{speech\.hearLive\}/);
      // Stopped by hand, what was heard counts, but only once when the recognizer also reports it
      expect(speak).toMatch(/stopListening\.current\?\.\(\);\s+const soFar = line \? liveRef\.current : '';\s+liveRef\.current = '';/);
      const panel = src('components/SayLine.tsx');
      expect(panel).toMatch(/said=\{said\.has\(i\) \|\| live\.has\(i\)\}/);
      // Added to, never taken from, while listening; then counted when the try ends
      expect(panel).toMatch(/new Set\(\[\.\.\.liveRef\.current, \.\.\.fresh\]\)/);
      expect(panel).toMatch(/newlySaid\(words, alternatives, saidRef\.current\) :[^;]+;\s+attempt\.current\+\+;\s+const all = markSaid\(\[\.\.\.got, \.\.\.liveRef\.current\]/);
    });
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
    expect(onPartial).toHaveBeenCalledWith('steh im', ['steh im']);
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
    expect(panel).toMatch(/<MicButton speech=\{speech\} what=\{alone === null \? 'line' : 'word'\} \/>/);
  });

  it('starts the mic with the press that opens it, not when the panel only comes back (LYR-595)', () => {
    const panel = src('components/SayLine.tsx');
    expect(panel).toMatch(/if \(takeStart\?\.\(\) && speech\.mode === 'recognizer'\) speech\.listen\(\)/);
    expect(src('components/SayMore.tsx')).toMatch(/pressed\.current = true;\s+onOpen\(true\)/);
    expect(src('screens/LearnScreen.tsx')).toMatch(/sayLinePressed\.current = lineIndex !== sayLineIndex;\s+setSayLineIndex\(lineIndex\)/);
  });

  it('lets a missed word with points left be tapped and said on its own (LYR-596)', () => {
    const words = sayLineWords('steh im Regen', (t) => (t === 'Regen' ? word('regen') : undefined), now);
    const regen = words[2];
    expect(saysAlone(regen, false, 1, false)).toBe(true);
    // Not before a try, once said, in practice, or with nothing to earn
    expect(saysAlone(regen, false, 0, false)).toBe(false);
    expect(saysAlone(regen, true, 1, false)).toBe(false);
    expect(saysAlone(regen, false, 1, true)).toBe(false);
    expect(saysAlone(words[0], false, 1, false)).toBe(false);
    const panel = src('components/SayLine.tsx');
    // The tap starts the mic on that word alone, and only that word can count from it
    expect(panel).toMatch(/word: alone === null \? line : words\[alone\]\.text[^\n]+line: alone === null/);
    expect(panel).toMatch(/if \(solo\?\.on\) speech\.listen\(\);/);
    expect(panel).toMatch(/heardWord\(alternatives, words\[alone\]\.text\) \? \[alone\] : \[\]/);
  });

  it("shows a word's IPA only once it's been said right on its own, also after a reload (LYR-597)", () => {
    const panel = src('components/SayLine.tsx');
    expect(panel).toMatch(/if \(solo !== null && got\.length\) saidAlone\.current\.add\(solo\);/);
    expect(panel).toMatch(/ipa=\{saidAlone\.current\.has\(i\) \? words\[i\]\.entry\?\.pronunciation : undefined\}/);
    expect(panel).toMatch(/new Set<number>\(resumed\?\.alone\)/);
    expect(panel).toMatch(/alone: \[\.\.\.saidAlone\.current\]/);
  });

  it("shows each said word's Speaking bar, animated, without moving its box (LYR-598)", () => {
    const panel = src('components/SayLine.tsx');
    // From the store as it is now, and only once the word is said
    expect(panel).toMatch(/skillPoints\(\(findEntry\(word\.text\) \?\? word\.entry\)!, 'speaking'\)/);
    expect(panel).toMatch(/<ChipBar value=\{speakingPoints\} shown=\{said\} \/>/);
    expect(panel).toMatch(/withTiming\(value,/);
    expect(panel).toMatch(/scoreColor\(value\)/);
    // Its room is kept while hidden, and it takes the chip's width rather than setting it
    expect(panel).toMatch(/barTrack: \{ alignSelf: 'stretch', height: 4/);
    expect(panel).toMatch(/barHidden: \{ opacity: 0 \}/);
  });
});

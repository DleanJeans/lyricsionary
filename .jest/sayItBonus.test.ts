import { readFileSync } from 'fs';
import { join } from 'path';
import { offersSayIt as offers } from '../src/utils/sayLine';
import { isDue, isSkillCoolingDown, answerChanges, sayItChanges } from '../src/utils/wordQuiz';
import { useStore } from '../src/store/useStore';
import type { WordEntry } from '../src/types';
import { afterSayIt, afterTypeAnswer, isUnlocked, SAY_IT_TYPE, sayItGain, sayItPoints, sayItType, setSpeakingOff, skillPoints, typeUnits, type SkillWord } from '../src/utils/skills';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
vi.mock('uuid', () => ({ v4: () => 'id' }));

const HOUR = 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const start = new Date(2026, 11, 21, 10).getTime();
const base = (extra: Partial<SkillWord> = {}): SkillWord => ({
  language: 'German',
  pronunciation: 'eːɐ̯',
  contexts: [{ context: 'Da er nämlich genau wusste' }],
  audio: [{}],
  ...extra,
});
const answer = (w: SkillWord, id: string, at = start) => ({ ...w, ...afterTypeAnswer(w, id, true, false, at) });
// Meaning at 50%, so Speaking is unlocked
const unlocked = () => ['meaning', 'lyric', 'meaning-listen'].reduce((w, id, i) => answer(w, id, start - (i + 1) * DAY), base());
const offersSayIt = (w: SkillWord, typeId = 'meaning', at = start) => offers(w as WordEntry, typeId, at);
const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

beforeEach(() => setSpeakingOff([]));

describe('say the word after a right review answer for Speaking (LYR-205)', () => {
  it('is offered while Speaking is on, even locked at 0% Meaning, and again once Say the word is ticked off (LYR-390)', () => {
    expect(isUnlocked(base(), 'speaking')).toBe(false);
    expect(offersSayIt(base())).toBe(true);
    const locked = { ...base(), ...afterSayIt(base(), 0, start) };
    expect(locked.quizTypes?.[SAY_IT_TYPE]).toEqual({ correct: true, at: start });
    expect(skillPoints(locked, 'speaking')!).toBeGreaterThan(0);
    const w = unlocked();
    expect(offersSayIt(w)).toBe(true);
    setSpeakingOff(['German']);
    expect(offersSayIt(w)).toBe(false);
    setSpeakingOff([]);
    expect(offersSayIt({ ...w, ...afterSayIt(w, 0, start) })).toBe(true);
  });

  it('ticks Say the word off when said without hints', () => {
    const w = unlocked();
    const said = { ...w, ...afterSayIt(w, 0, start) };
    expect(said.quizTypes?.[SAY_IT_TYPE]).toEqual({ correct: true, at: start });
    expect(skillPoints(said, 'speaking')!).toBeGreaterThan(skillPoints(w, 'speaking') ?? 0);
  });

  it('keeps 5 less for each hint (Show IPA, Play audio), and still offers it until a clean say', () => {
    expect([0, 1, 2].map(sayItPoints)).toEqual([25, 20, 15]);
    const w = unlocked();
    const hinted = { ...w, ...afterSayIt(w, 2, start) };
    expect(hinted.quizTypes?.[SAY_IT_TYPE]).toMatchObject({ correct: false, points: 15 });
    expect(typeUnits(hinted.quizTypes?.[SAY_IT_TYPE])).toBeCloseTo(0.6);
    expect(offersSayIt(hinted)).toBe(true);
  });

  it('counts as the next Speaking type each time, one hard one a day, until Speaking is full (LYR-390)', () => {
    let w = unlocked();
    const types: string[] = [];
    let at = start;
    while (offersSayIt(w, 'meaning', at) && types.length < 9) {
      types.push(sayItType(w, at));
      const gain = sayItGain(w, 0, at);
      const before = skillPoints(w, 'speaking') ?? 0;
      w = { ...w, ...afterSayIt(w, 0, at) };
      expect(skillPoints(w, 'speaking')).toBe(before + gain);
      at += DAY;
    }
    expect(types).toEqual(['say-word', 'say-gap', 'say-word-blind', 'say-gap-blind']);
    expect(skillPoints(w, 'speaking')).toBe(100);
    // A hard type was said today: nothing left to earn until tomorrow
    const half = ['say-word', 'say-gap', 'say-word-blind'].reduce((x, id) => answer(x, id), unlocked());
    expect(offersSayIt(half)).toBe(false);
    expect(offersSayIt(half, 'meaning', start + DAY)).toBe(true);
    // Type in the blank, hard, uses up today's hard Meaning answer, which Say the missing word: hard needs
    const last = ['say-word', 'say-gap', 'say-word-blind'].reduce((x, id) => answer(x, id, start - DAY), unlocked());
    expect(offersSayIt(last, 'meaning')).toBe(true);
    expect(offersSayIt(last, 'lyric-typed-blind')).toBe(false);
  });

  it('follows a Meaning or Writing answer, then rests Speaking and Listening (LYR-390)', () => {
    const w = { id: 'w', word: 'veux', lastLookedUp: 0, ...unlocked(), quizTypes: { ...unlocked().quizTypes, 'say-word': { correct: true, at: start - 9 * DAY } } } as WordEntry;
    for (const type of ['meaning-ipa', 'meaning-typed']) {
      expect(offersSayIt(w, type)).toBe(true);
      const after = { ...w, ...answerChanges(w, 'lyric', true, start, 1, false, type) };
      expect(isSkillCoolingDown(after.quiz, 'speaking', start)).toBe(false);
      // Skipped: the word waits the hour before Review asks it
      expect(isDue(after, start + HOUR - 1)).toBe(false);
      expect(isDue(after, start + HOUR)).toBe(true);
      const said = { ...after, ...sayItChanges(after, 0, start + 5000) };
      expect(said.quiz?.lastAnsweredAt).toBe(start);
      expect(isSkillCoolingDown(said.quiz, 'speaking', start + 3 * HOUR)).toBe(true);
      expect(isSkillCoolingDown(said.quiz, 'listening', start + 0.5 * HOUR)).toBe(true);
      expect(offersSayIt(said, 'meaning', start + 3 * HOUR)).toBe(false);
    }
    // Speaking or Listening asked not long ago: no row
    expect(offersSayIt({ ...w, quiz: { lastAnsweredAt: start - 2 * HOUR, skillAt: { speaking: start - 2 * HOUR } } })).toBe(false);
    expect(offersSayIt({ ...w, quiz: { lastAnsweredAt: start - HOUR / 2, skillAt: { listening: start - HOUR / 2 } } })).toBe(false);
  });

  it('saves the type said and starts Speaking’s cooldown', async () => {
    const w = { id: 'w', word: 'veux', lastLookedUp: 0, ...unlocked(), quizTypes: { ...unlocked().quizTypes, 'say-word': { correct: true, at: start - 9 * DAY } } } as WordEntry;
    useStore.setState({ words: [w] });
    await useStore.getState().recordSayIt('w', 0);
    const saved = useStore.getState().words[0];
    expect(saved.quizTypes?.['say-gap']?.correct).toBe(true);
    expect(saved.history?.at(-1)).toMatchObject({ type: 'say-gap', correct: true });
    expect(saved.quiz?.skillAt?.speaking).toBeGreaterThan(0);
  });

  it('keeps the IPA and recording hidden until the word is said', () => {
    const review = src('components/ReviewSession.tsx');
    expect(review).toMatch(/ipa=\{sayItOpen \? undefined : answerIpa\}/);
    expect(review).toMatch(/hideAudio=\{sayItOpen\}/);
    expect(review).toMatch(/hideAnswerIpa=\{sayItOpen\}/);
    expect(review).toMatch(/inline \|\| sayItOpen \? null : <PlayLineButton/);
    // Only for quizzes that didn't play or show the word's sound
    expect(review).toMatch(/!speak && !listen && !ipa && offersSayIt\(/);
  });

  it('shares the mic and hint buttons with the Say the word quizzes (LYR-201)', () => {
    const quiz = src('components/WordQuiz.tsx');
    const row = src('components/SayItRow.tsx');
    // The mic lives in SpeakWord.tsx only: no second copy of the recognizer handling
    expect(quiz).toMatch(/useSpeakWord\(/);
    expect(quiz).not.toMatch(/listenForWord\(/);
    expect(row).toMatch(/useSpeakWord\(/);
    expect(row).toMatch(/<MicButton speech=\{speech\} small \/>/);
    expect(row).toMatch(/<HintButton /);
    expect(src('components/ReviewSession.tsx')).toMatch(/<HintButton icon=\{SAY_HINT_ICONS\[hint\]\}/);
  });
});

import { readFileSync } from 'fs';
import { join } from 'path';
import { afterSayIt, afterTypeAnswer, isUnlocked, offersSayIt, SAY_IT_TYPE, sayItPoints, setSpeakingOff, skillPoints, typeUnits, type SkillWord } from '../src/utils/skills';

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
const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

beforeEach(() => setSpeakingOff([]));

describe('say the word after a right review answer for Speaking (LYR-205)', () => {
  it('is offered while Speaking is on, even locked at 0% Meaning, until Say the word is ticked off', () => {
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
    expect(offersSayIt({ ...w, ...afterSayIt(w, 0, start) })).toBe(false);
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

  it('keeps the IPA and recording hidden until the word is said', () => {
    const review = src('components/ReviewSession.tsx');
    expect(review).toMatch(/ipa=\{sayItOpen \? undefined : answerIpa\}/);
    expect(review).toMatch(/hideAudio=\{sayItOpen\}/);
    expect(review).toMatch(/hideAnswerIpa=\{sayItOpen\}/);
    expect(review).toMatch(/inline \|\| sayItOpen \? null : <PlayLineButton/);
    // Only for quizzes that didn't play or show the word's sound
    expect(review).toMatch(/!speak && !listen && !ipa && offersSayIt\(entry\)/);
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

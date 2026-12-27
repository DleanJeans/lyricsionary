import { readFileSync } from 'fs';
import { join } from 'path';
import { afterTypeAnswer, askableTypes, hintedTypePoints, setSpeakingOff, skillPoints, typeUnits, type SkillWord } from '../src/utils/skills';
import { answerChanges } from '../src/utils/wordQuiz';

const DAY = 24 * 60 * 60 * 1000;
const start = new Date(2026, 11, 3, 10).getTime();
const base = (extra: Partial<SkillWord> = {}): SkillWord => ({
  language: 'German',
  pronunciation: 'nɔx',
  contexts: [{ context: "dir fällt's immer noch nicht auf" }],
  audio: [{}],
  ...extra,
});
const hinted = (w: SkillWord, id: string, hints: number, at = start) => ({ ...w, ...afterTypeAnswer(w, id, true, true, at, undefined, hintedTypePoints(hints)) });
const clean = (w: SkillWord, id: string, correct = true, at = start) => ({ ...w, ...afterTypeAnswer(w, id, correct, false, at) });

beforeEach(() => setSpeakingOff([]));

describe('hints in the speaking gap quiz cost 5 of the 25 points each (LYR-201)', () => {
  it('keeps 25 less 5 a hint, down to 10 with all three', () => {
    expect([0, 1, 2, 3].map(hintedTypePoints)).toEqual([25, 20, 15, 10]);
    expect(hintedTypePoints(6)).toBe(0);
  });

  it('gives the type part of its points without ticking it off, so it is asked again', () => {
    const w = hinted(base(), 'say-gap', 2);
    expect(w.quizTypes?.['say-gap']).toMatchObject({ correct: false, points: 15 });
    expect(typeUnits(w.quizTypes?.['say-gap'])).toBeCloseTo(0.6);
    // Say the missing word counts toward Speaking and Meaning
    expect(skillPoints(w, 'speaking')).toBeGreaterThan(0);
    expect(skillPoints(w, 'meaning')).toBeGreaterThan(0);
    // With Meaning far enough for Speaking to open, the partly done type is asked again
    const known = ['meaning', 'lyric', 'meaning-listen', 'lyric-blind', 'meaning-ipa'].reduce((x, id, i) => clean(x, id, true, start - (i + 2) * DAY), base());
    const asked = hinted(known, 'say-gap', 2);
    expect(asked.quizTypes?.['say-gap'].points).toBe(15);
    expect(askableTypes(asked, start + DAY).map((t) => t.id)).toContain('say-gap');
  });

  it('fills the type to 25 with a clean answer, and a wrong one takes the partial points away', () => {
    const part = hinted(base(), 'say-gap', 1);
    const full = clean(part, 'say-gap');
    expect(full.quizTypes?.['say-gap']).toEqual({ correct: true, at: start });
    expect(skillPoints(full, 'speaking')!).toBeGreaterThan(skillPoints(part, 'speaking')!);
    const missed = clean(part, 'say-gap', false);
    expect(typeUnits(missed.quizTypes?.['say-gap'])).toBe(0);
  });

  it('keeps the most a hinted answer has kept so far', () => {
    let w = hinted(base(), 'say-gap', 1);
    w = hinted(w, 'say-gap', 3, start + DAY);
    expect(w.quizTypes?.['say-gap'].points).toBe(20);
  });

  it('leaves other hinted answers as before: nothing kept, nothing ticked', () => {
    const w = { ...base(), ...afterTypeAnswer(base(), 'meaning', true, true, start) };
    expect(w.quizTypes).toBeUndefined();
    // "I can't say it" is a hint that keeps nothing: a partly done type keeps what it had
    const part = hinted(base(), 'say-gap', 1);
    const after = { ...part, ...afterTypeAnswer(part, 'say-gap', true, true, start + DAY, undefined, 0) };
    expect(after.quizTypes?.['say-gap'].points).toBe(20);
  });

  it('passes the kept points through an answer', () => {
    const word = { ...base(), id: 'w', word: 'noch', masteryLevel: 'Seen', contexts: base().contexts, quiz: undefined } as any;
    const changes = answerChanges(word, 'lyric', true, start, 1, true, 'say-gap', undefined, 15);
    expect(changes.quizTypes?.['say-gap']).toMatchObject({ correct: false, points: 15 });
  });
});

describe('speaking quiz screens (LYR-201)', () => {
  const session = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
  const quiz = readFileSync(join(__dirname, '../src/components/WordQuiz.tsx'), 'utf8');

  it('puts the actions in one box: I don\'t remember for a gap quiz, I can\'t say it, and the switch', () => {
    expect(session).toMatch(/renderGiveUp=\{speak \? \(giveUp\) =>/);
    expect(session).toMatch(/kind === 'lyric' \? <SayAction icon="help-circle-outline" label="I don't remember" onPress=\{giveUp\}/);
    expect(session).toMatch(/label="I can't say it" onPress=\{\(\) => setCantSay\(true\)\}/);
    expect(session).not.toMatch(/speak && !answered && <SwitchQuizButton/);
  });

  it('draws the line like Learn, without IPA, with meanings only as a hint', () => {
    expect(session).toMatch(/<ContextLyricLine[\s\S]*?showIpa=\{false\}[\s\S]*?showMeanings=\{sayHints\.includes\('meanings'\)\}/);
  });

  it('offers Highlight only once the translation shows', () => {
    expect(session).toMatch(/hintRanges && \(!translationHidden \|\| sayHints\.includes\('reveal'\)\)/);
  });

  it('makes the language flag itself the report button', () => {
    expect(quiz).not.toMatch(/flag-outline/);
    expect(quiz).toMatch(/onReportLanguage\(\{ x, y, width, height \}\)\)\}[^>]*style=\{styles\.flagButton\}/);
  });
});

describe('gap under the quiz above the skills panel (LYR-201)', () => {
  const session = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
  it('ends the scrolling quiz with the dock gap whenever the panel sits right under it, in every quiz type', () => {
    expect(session).toMatch(/const dockTouching = skillsDocked && !checkShown && !nextShown && !buildingShown;/);
    expect(session).toMatch(/contentContainerStyle=\{\[styles\.body, dockTouching && styles\.bodyAboveDock\]\}/);
    expect(session).toContain('bodyAboveDock: { paddingBottom: SKILLS_DOCK_GAP }');
    // Under the content, not on the panel: the panel keeps its own spacing
    expect(session).toContain('skillsDockTouching: { marginTop: -REVIEW_CARD_GAP }');
  });
});

describe('Say the word layout (LYR-201 follow-up)', () => {
  const session = readFileSync(join(__dirname, '../src/components/ReviewSession.tsx'), 'utf8');
  const quiz = readFileSync(join(__dirname, '../src/components/WordQuiz.tsx'), 'utf8');
  const audio = readFileSync(join(__dirname, '../src/components/PronunciationAudio.tsx'), 'utf8');
  const lineWords = readFileSync(join(__dirname, '../src/components/LyricLineWords.tsx'), 'utf8');

  it('goes line, flag and prompt, mic, then IPA and recordings', () => {
    // The mic box (SpeakWord.tsx) comes after the prompt, with the IPA and recordings under the mic inside it
    const mic = quiz.indexOf('<SpeakWordBox speech={speech}>');
    expect(mic).toBeGreaterThan(quiz.indexOf('style={[styles.promptRow'));
    expect(quiz.indexOf('<SpeakWordBox speech={speech}>{belowSpeak}</SpeakWordBox>')).toBe(mic);
    const below = session.indexOf('belowSpeak={speak ? (');
    expect(session.indexOf('{speakIpa && <Text style={styles.ipa}>', below)).toBeGreaterThan(below);
    expect(session.indexOf("kind === 'meaning' && !audioHidden && <ListenAudio", below)).toBeGreaterThan(session.indexOf('{speakIpa && <Text style={styles.ipa}>', below));
    // Nothing of the word's sound is drawn above the prompt any more
    expect(session).not.toMatch(/\{speak && kind === 'meaning' && !answered && !audioHidden && <ListenAudio/);
  });

  it('centers the flag button on the prompt line', () => {
    expect(quiz).toMatch(/promptRowCentered: \{\s*justifyContent: 'center',[\s\S]*?alignItems: 'center',/);
  });

  it('draws the line with tighter rows and no room for meanings until they show', () => {
    expect(session).toMatch(/lineHeightRatio=\{1\.35\}/);
    expect(session).toMatch(/annotationRoom=\{sayHints\.includes\('meanings'\)\}/);
    expect(lineWords).toContain("const lineH = fontSize * (input.lineHeightRatio ?? 1.6);");
    expect(lineWords).not.toMatch(/lineHeight: fontSize \* 1\.6 \}\}>\{text\}/);
  });

  it('puts choosing the autoplay recording and flagging a wrong one in a ⋮ menu', () => {
    expect(audio).toMatch(/<Dropdown\s+icon="ellipsis-vertical"/);
    expect(audio).toMatch(/label="Choose which plays first"/);
    expect(audio).toMatch(/label="Wrong audio\? Remove one"/);
  });
});

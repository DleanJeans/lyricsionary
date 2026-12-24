import { afterLineAnswer, afterRetryMiss, afterTypeAnswer, askableSkillMask, askableTypes, carryFromLevel, setSpeakingOff, skillMask, wordScore, type Skill, type SkillWord } from '../src/utils/skills';

// LYR-280: a missed refresh shortens the wait, and refreshes rotate through the skills
const DAY = 24 * 60 * 60 * 1000;
const start = new Date(2026, 11, 3, 10).getTime();
const known = (extra: Partial<SkillWord> = {}): SkillWord => ({
  language: 'German',
  pronunciation: 'hɛʁts',
  contexts: [{ context: 'Mein Herz brennt' }],
  audio: [{}],
  skillCarry: carryFromLevel('Known'),
  refresh: { step: 0, next: start },
  history: [{ kind: 'meaning' }],
  ...extra,
});
const answer = (w: SkillWord, id: string, correct: boolean, at: number) => ({ ...w, ...afterTypeAnswer(w, id, correct, false, at) });
/** Answers the refresh that's due, right or wrong, with the type Review would ask */
const check = (w: SkillWord, correct = true, at = w.refresh!.next) => answer(w, askableTypes(w, at)[0].id, correct, at);

beforeEach(() => setSpeakingOff([]));

describe('missed refresh', () => {
  it('starts the waits over once passed', () => {
    let w = check(check(known()));
    expect(w.refresh?.step).toBe(2);
    const missAt = w.refresh!.next;
    w = check(w, false);
    expect(w.refresh).toEqual({ step: 0, next: missAt, missed: true });
    // Right again, whether or not the miss took the word under 100%
    let at = missAt;
    while (wordScore(w) < 100) {
      at += DAY;
      w = answer(w, askableTypes(w, at)[0].id, true, at);
    }
    if (w.refresh?.missed) {
      at += DAY;
      w = check(w, true, at);
    }
    expect(w.refresh).toEqual({ step: 0, next: at + 30 * DAY });
  });

  it('is kept when ticks keep the word at 100%', () => {
    const hard = { correct: true, at: 1 };
    const w = known({ quizTypes: { 'lyric-blind': hard, 'meaning-ipa': hard, 'lyric-typed-blind': hard }, refresh: { step: 2, next: start } });
    const missed = answer(w, 'lyric-blind', false, start);
    expect(wordScore(missed)).toBe(100);
    expect(missed.refresh).toEqual({ step: 0, next: start, missed: true });
    expect(check(missed, true, start + DAY).refresh).toEqual({ step: 0, next: start + 31 * DAY });
  });

  it('counts for a missed whole line and a second miss too', () => {
    const w = known({ refresh: { step: 2, next: start } });
    for (const changes of [afterLineAnswer(w, 'line-listen', false, start), afterRetryMiss(w, 'lyric-blind', start)]) {
      expect(changes.refresh).toEqual({ step: 0, next: start, missed: true });
    }
  });
});

describe('refresh rotation', () => {
  const skillsReached = (w: SkillWord) => {
    const reached = new Set<Skill>();
    for (let i = 0; i < 4; i++) {
      const at = w.refresh!.next;
      const type = askableTypes(w, at)[0];
      type.skills.forEach((s) => reached.add(s));
      w = { ...answer(w, type.id, true, at), quiz: { skillAt: { ...w.quiz?.skillAt, [type.skills[0]]: at } } };
    }
    return reached;
  };

  it('reaches all four skills in four checks, starting with a type testing two', () => {
    expect(askableTypes(known(), start)[0].id).toBe('lyric-listen-typed');
    expect([...skillsReached(known())].sort()).toEqual(['listening', 'meaning', 'speaking', 'writing']);
  });

  it('asks the skill left longest', () => {
    const w = known({ quiz: { skillAt: { listening: 5, writing: 5, meaning: 5, speaking: 1 } } });
    expect(askableTypes(w, start)[0].skills).toContain('speaking');
  });

  it('still checks a word with no line, no recording, or Speaking off', () => {
    for (const w of [known({ contexts: [] }), known({ audio: [] })]) expect(askableTypes(w, start).length).toBeGreaterThan(0);
    setSpeakingOff(['German']);
    expect(askableTypes(known(), start).length).toBeGreaterThan(0);
    // Nothing hard to ask: an easy type does
    const bare = known({ contexts: [], audio: [], pronunciation: '' });
    expect(askableTypes(bare, start).map((t) => t.id)).toEqual(['meaning']);
    expect(askableSkillMask(bare, start)).toBe(skillMask(['meaning']));
  });
});

import { readFileSync } from 'fs';
import { join } from 'path';
import {
  celebrationFor,
  celebrationTimes,
  CONFETTI,
  confetti,
  fallPoses,
  fitSize,
  lettersOf,
  MAX_LETTERS,
  shortMeaning,
  STAGE_MS,
  ART_MS,
  BOOK_LETTERS,
  BUBBLE_LETTERS,
  PENCIL_MS,
  skillStageMs,
  STAGE_STAGGER_MS,
  stillEarned,
  restingStyle,
  track,
} from '../src/utils/celebration';
import { afterTypeAnswer, REFRESH_DAYS, skillScores, SKILLS, skillsForSetting, wordScore, type SkillWord } from '../src/utils/skills';

const read = (file: string) => readFileSync(join(__dirname, '../src/components', file), 'utf8');
const NOW = new Date(2026, 11, 27, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;

const base: SkillWord = { language: 'French', pronunciation: '/ob/', contexts: [{ context: 'On marche jusqu’à l’aube.', definition: 'dawn' }], audio: [{}] };
/** A word with these points in each skill, as carried credit */
const at = (points: Partial<Record<(typeof SKILLS)[number], number>>): SkillWord => ({
  ...base,
  skillCarry: Object.fromEntries(SKILLS.map((s) => [s, { easy: Math.min(2, (points[s] ?? 0) / 25), hard: Math.max(0, (points[s] ?? 0) - 50) / 25 }])),
});
const answer = (word: SkillWord, type: string): SkillWord => ({ ...word, ...afterTypeAnswer(word, type, true, false, NOW) });

describe('what an answer celebrates (LYR-430)', () => {
  it('a skill getting to 100%, not the word while other skills are open', () => {
    const before = at({ meaning: 75, listening: 50, writing: 50, speaking: 50 });
    const after = answer(before, 'meaning-ipa');
    expect(skillScores(after).meaning).toBe(100);
    expect(celebrationFor(before, after)).toMatchObject({ skills: ['meaning'], word: false });
  });

  it('two skills filled by one answer, in the order of the app', () => {
    // Every type each of them can take but the one asked now
    const tick = { correct: true, at: NOW - 2 * DAY };
    const before: SkillWord = { ...base, quizTypes: { 'meaning-listen': tick, 'lyric-listen': tick, 'lyric-typed': tick, 'lyric-ipa': tick } };
    expect(celebrationFor(before, answer(before, 'lyric-listen-typed'))).toMatchObject({ skills: ['listening', 'writing'], word: false });
  });

  it('the last skill and the word together, with the score it came from', () => {
    const before = at({ meaning: 100, listening: 100, writing: 100, speaking: 75 });
    const found = celebrationFor(before, answer(before, 'say-word-blind'));
    expect(found).toEqual({ skills: ['speaking'], word: true, from: wordScore(before) });
  });

  it('nothing when nothing gets to 100%, or was there already', () => {
    const before = at({ meaning: 50, listening: 50, writing: 50, speaking: 50 });
    expect(celebrationFor(before, answer(before, 'meaning-ipa'))).toBeNull();
    const full = at({ meaning: 100, listening: 100, writing: 100, speaking: 100 });
    expect(celebrationFor(full, full)).toBeNull();
  });

  it('a missed refresh made up for: the skill again, but not the whole word', () => {
    const full: SkillWord = { ...at({ meaning: 100, listening: 100, writing: 100, speaking: 100 }), refresh: { step: 0, next: NOW - DAY }, quiz: { correct: 4 } };
    const missed = { ...full, ...afterTypeAnswer(full, 'say-word-blind', false, false, NOW) };
    expect(wordScore(missed)).toBeLessThan(100);
    expect(missed.refresh?.missed).toBe(true);
    const back = { ...missed, ...afterTypeAnswer(missed, 'say-word-blind', true, false, NOW + DAY) };
    expect(celebrationFor(missed, back)).toMatchObject({ skills: ['speaking'], word: false });
    expect(REFRESH_DAYS).toBe(30);
  });

  it('is over once Don\'t count takes the points back', () => {
    const before = at({ meaning: 75, listening: 50, writing: 50, speaking: 50 });
    const after = answer(before, 'meaning-ipa');
    const found = celebrationFor(before, after)!;
    expect(stillEarned(found, after)).toBe(true);
    expect(stillEarned(found, before)).toBe(false);
  });

  it('is only ever announced by an answer: points set by hand do not arm it', () => {
    const before = at({ meaning: 75, listening: 50, writing: 50, speaking: 50 });
    // The change alone looks the same, so the screen has to say where it came from
    expect(celebrationFor(before, { ...before, ...skillsForSetting(before, 'meaning', 100, NOW) })).not.toBeNull();
    const session = read('ReviewSession.tsx');
    expect(session).toContain("if (correct && !isRetry && !preview && item) celebrations.arm('answer'");
    expect(session).toMatch(/const lookUp = [^\n]*\n[^\n]*\n\s*celebrations\.disarm\(\);/);
    expect(read('WordQuiz.tsx')).toContain('party.byHand(); void setWordSkill(');
    // Word Details, the word cards and Words never celebrate
    for (const file of ['WordSkills.tsx', 'WordCard.tsx', 'NewWordCard.tsx', 'PickWordsBar.tsx']) expect(read(file)).not.toContain('Celebration');
  });
});

describe('the timing of a celebration', () => {
  it('gives each further skill a little later start, and the word its time after them', () => {
    expect(celebrationTimes({ skills: ['meaning'], word: false }).stageEnd).toBe(STAGE_MS);
    expect(celebrationTimes({ skills: ['listening', 'writing'], word: false }).stageEnd).toBe(STAGE_MS + STAGE_STAGGER_MS);
    const word = celebrationTimes({ skills: ['speaking'], word: true });
    expect(word.hit).toBeGreaterThan(word.stageEnd);
    // After the bars are full: about 4 seconds in all, 1.5 for a skill
    expect(word.end).toBeLessThan(4000);
    expect(celebrationTimes({ skills: ['speaking'], word: false }).end).toBeLessThan(1500);
  });
});

describe('long words get their time (Nhọm: "the animation ends before long words have enough time to spell out")', () => {
  // When the last of n letters lands, from the skill's start
  const landed = (n: number, { at, each, takes }: typeof BOOK_LETTERS) => ART_MS + at + (n - 1) * each + takes;

  it('keeps the stage up until every letter has landed, and a while to read it', () => {
    expect(skillStageMs('meaning', { meaning: 'neighborhood' })).toBeGreaterThan(landed(12, BOOK_LETTERS) + 300);
    expect(skillStageMs('speaking', { text: 'Freundschaft' })).toBeGreaterThan(landed(12, BUBBLE_LETTERS) + 300);
    expect(skillStageMs('writing', { text: 'Freundschaft' })).toBeGreaterThan(ART_MS + PENCIL_MS + 300);
    // A meaning written in one piece is read for as long as it is
    expect(skillStageMs('meaning', { meaning: 'to take something completely for granted' })).toBeGreaterThan(skillStageMs('meaning', { meaning: 'neighborhood' }));
  });

  it('leaves short words, the ear and three skills at once as quick as before', () => {
    expect(skillStageMs('meaning', { meaning: 'sea' })).toBe(STAGE_MS);
    expect(skillStageMs('listening', { text: 'Freundschaft' })).toBe(STAGE_MS);
    expect(celebrationTimes({ skills: ['meaning', 'writing', 'speaking'], word: false, text: 'Freundschaft' }).stageEnd).toBe(STAGE_MS + 2 * STAGE_STAGGER_MS);
  });

  it('waits for the slowest of two skills, and only then for the word', () => {
    const times = celebrationTimes({ skills: ['meaning', 'listening'], word: true, meaning: 'neighborhood' });
    expect(times.stageEnd).toBe(skillStageMs('meaning', { meaning: 'neighborhood' }));
    expect(times.hit).toBeGreaterThan(times.stageEnd);
  });
});

describe('moves that stay smooth (Nhọm: "optimized so they don\'t lag")', () => {
  it('are only transforms and opacity, the same transforms in each keyframe', () => {
    const { animationName, animationDuration } = track(1000, [[100, { x: 10, o: 0 }, 'ease-in'], [600, { s: 2, r: 5 }], [900, { y: 3 }]]);
    expect(animationDuration).toBe(1000);
    const blocks = Object.values(animationName) as any[];
    expect(Object.keys(animationName)).toEqual(['0%', '10%', '60%', '90%', '100%']);
    for (const block of blocks) {
      expect(Object.keys(block).sort()).toEqual(['animationTimingFunction', 'opacity', 'transform']);
      expect(block.transform.map((t: object) => Object.keys(t)[0])).toEqual(['translateX', 'translateY', 'rotate', 'scaleX', 'scaleY']);
    }
    // Held before its first moment and after its last
    expect(blocks[0].opacity).toBe(0);
    expect(blocks[4]).toMatchObject({ opacity: 1, transform: blocks[3].transform });
  });

  it('hides a piece that comes in later until its keyframes take over (LYR-580)', () => {
    expect(restingStyle([[200, { s: 0.3, o: 0 }], [300, { s: 1, o: 1 }]])).toEqual({ opacity: 0 });
    expect(restingStyle([[0, { s: 1 }], [300, { s: 2 }]])).toBeUndefined();
    expect(restingStyle([[0, { o: 1 }], [300, { o: 0 }]])).toBeUndefined();
  });

  it('keep every moment inside the clock, also with rounding', () => {
    for (const [key] of Object.entries(track(1470, [[-5, { o: 0 }], [333, { o: 1 }], [9999, { o: 0 }]]).animationName)) {
      const n = Number(key.replace('%', ''));
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(100);
      expect(key).toMatch(/^\d+(\.\d{1,3})?%$/);
    }
  });

  it('run without JavaScript for each frame, on pieces that a redraw never starts over', () => {
    const src = read('Celebration.tsx');
    expect(src).not.toMatch(/useAnimatedStyle|useSharedValue|requestAnimationFrame|setInterval/);
    expect(src).toMatch(/const Piece = React\.memo\([\s\S]*?\(\) => true\n\);/);
    // No layout, color or shadow is animated
    expect(readFileSync(join(__dirname, '../src/utils/celebration.ts'), 'utf8')).not.toMatch(/put\([^)]*(width|height|color|shadow)/);
  });

  it('are few: 24 pieces of confetti, spread over the width, gone by the end', () => {
    const pieces = confetti(() => 0.5);
    expect(pieces).toHaveLength(CONFETTI);
    expect(CONFETTI).toBeLessThanOrEqual(24);
    expect(Math.min(...pieces.map((p) => p.to))).toBeLessThan(0.05);
    expect(Math.max(...pieces.map((p) => p.to))).toBeGreaterThan(0.95);
    const poses = fallPoses(pieces[0], 100, 850);
    expect(poses[0][1].o).toBe(0);
    expect(poses[poses.length - 1][1].o).toBe(0);
    // Up first, then down past where it was thrown
    expect(poses[2][1].y).toBeLessThan(0);
    expect(poses[poses.length - 1][1].y).toBeGreaterThan(poses[2][1].y!);
  });

  it('hold the old score on the answer card from its first frame, so 100% never shows early', () => {
    expect(read('ReviewSession.tsx')).toContain('useLayoutEffect(() => stage?.check(entry), [entry, stage]);');
  });

  it('leave everything out with animations removed on the device', () => {
    const src = read('Celebration.tsx');
    expect(src).toContain('if (!latest.current.reduced) start(');
    expect(src).toContain('const open = useRef(!reduced);');
  });
});

describe('words on the stage', () => {
  it('come apart letter by letter, accents kept on, unless long or joined up', () => {
    expect(lettersOf('été')).toEqual(['é', 't', 'é']);
    expect(lettersOf('e\u0301te')).toEqual(['e\u0301', 't', 'e']);
    expect(lettersOf('사랑')).toEqual(['사', '랑']);
    expect(lettersOf('слово')).toHaveLength(5);
    expect(lettersOf('حب')).toBeNull();
    expect(lettersOf('प्यार')).toBeNull();
    expect(lettersOf('a'.repeat(MAX_LETTERS + 1))).toBeNull();
    expect(lettersOf('')).toBeNull();
  });

  it('shrink to fit, and wrap once they would be too small to read', () => {
    expect(fitSize('aube', 112, 25)).toBe(25);
    const long = fitSize('incroyablement', 112, 25);
    expect(long).toBeGreaterThanOrEqual(13);
    expect(long).toBeLessThan(25);
    expect(fitSize('anticonstitutionnellement', 112, 25)).toBe(0);
  });

  it('tell the first sense of a meaning, without its notes', () => {
    expect(shortMeaning('dawn, daybreak; sunrise')).toBe('dawn');
    expect(shortMeaning('(formal) to walk')).toBe('to walk');
    expect(shortMeaning(undefined)).toBe('');
  });
});

describe('the celebration in Review', () => {
  const session = read('ReviewSession.tsx');
  it('is drawn over the screen without taking touches or space, so Next always works', () => {
    const src = read('Celebration.tsx');
    expect(src).toMatch(/style=\{styles\.over\} pointerEvents="none"/);
    expect(src).toMatch(/style=\{styles\.stage\} pointerEvents="none"/);
    expect(src).toContain('over: { ...StyleSheet.absoluteFillObject');
    // Another question drops it at once
    expect(src).toMatch(/useLayoutEffect\(\(\) => \{\s*show\.disarm\(\);\s*return show\.stop;\s*\}, \[questionKey, show\]\);/);
  });

  it('keeps the score back until the skills are in the word', () => {
    expect(session).toContain('const score = celebrated && !lit ? celebrated.from : wordScore(entry);');
  });

  it('draws only its own pieces again at each moment, not the whole review', () => {
    // ReviewSession and the question only hold the stage; following it is left to the panel, the card and the overlay
    expect(session.match(/= useCelebrating\(\)/g)).toHaveLength(1);
    expect(session.indexOf('= useCelebrating()')).toBeGreaterThan(session.indexOf('function AnsweredWordCard'));
    expect(read('Celebration.tsx')).toMatch(/const held = active\?\.origin === 'answer' && active\.skills\.length > 0 && !done;\s*return <PullDown down=\{down && !held\}>/);
  });

  it('plays Speaking on the row that says it was said, as the skills panel is away then', () => {
    expect(read('SayItRow.tsx')).toContain('<SaidStage origin="said"');
    expect(read('SayMore.tsx')).toContain('<SaidStage origin="line"');
    expect(session).toContain("stage?.arm('said', word)");
    expect(session).toContain("stage?.arm('line', beforeLine.current)");
  });
});

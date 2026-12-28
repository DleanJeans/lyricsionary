import { buildPreviewItem, pickVersionOf, quizTypeId } from '../src/utils/reviewQuiz';
import { availableTypes, skillPoints, SKILL_TYPE_ROWS } from '../src/utils/skills';
import type { WordEntry } from '../src/types';

const word = (w: string, meaning: string): WordEntry =>
  ({ id: w, word: w, language: 'french', masteryLevel: 'Seen', contexts: [{ context: `Il faut ${w} demain`, definition: meaning }] }) as unknown as WordEntry;

const words = [word('partir', 'to leave'), word('manger', 'to eat'), word('dormir', 'to sleep'), word('chanter', 'to sing')];

describe('Type the word (meaning shown, word typed)', () => {
  it('asks the meaning alone, with no line, typed', () => {
    const item = buildPreviewItem('meaning-typed', words[0], words, [])!;
    expect(item).toMatchObject({ typeId: 'meaning-typed', way: 'word', typed: true, hint: 'to leave' });
    expect(item.line).toBeUndefined();
    expect(item.quiz.options[item.quiz.answerIndex]).toBe('partir');
  });

  it('stays Type the word when the hint switches it to picking from 4', () => {
    const picked = pickVersionOf(buildPreviewItem('meaning-typed', words[0], words, [])!)!;
    expect(picked).toMatchObject({ typeId: 'meaning-typed', typed: false });
    expect(quizTypeId({ kind: 'lyric', wordOnly: true, switched: true })).toBe('meaning-typed');
  });

  it('is its own Hard row just above Type in the blank', () => {
    const names = SKILL_TYPE_ROWS.map((r) => r.name);
    expect(names.indexOf('Type the word')).toBe(names.indexOf('Type in the blank') - 1);
    expect(SKILL_TYPE_ROWS.find((r) => r.name === 'Type the word')).toMatchObject({ hard: 'meaning-typed', skills: ['writing', 'meaning'] });
  });

  it('takes nothing off a word already full in Writing, and counts when answered', () => {
    const done = { correct: true, at: 0 };
    const full = { ...words[0], quizTypes: { 'lyric-typed': done, 'lyric-typed-blind': done } };
    expect(availableTypes(full).map((t) => t.id)).toContain('meaning-typed');
    expect(skillPoints(full, 'writing')).toBe(100);
    expect(skillPoints({ ...words[0], quizTypes: { 'meaning-typed': done } }, 'writing')).toBeGreaterThan(0);
  });
});

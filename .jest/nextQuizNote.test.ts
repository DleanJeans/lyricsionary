import { readFileSync } from 'node:fs';
import { carryFromLevel } from '../src/utils/skills';
import type { WordEntry } from '../src/types';
import { joinAnd, nextQuizNote } from '../src/utils/nextQuizNote';
import { answerChanges, sayItChanges } from '../src/utils/wordQuiz';

// LYR-209: the Review result says when the word's next quiz counts, and which other skills it had today
const HOUR = 60 * 60 * 1000;
const now = new Date(2026, 11, 22, 15).getTime();

const word = (extra: Partial<WordEntry> = {}): WordEntry => ({
  id: 'w1',
  word: 'amour',
  language: 'fr',
  pronunciation: 'a.muʁ',
  audio: [{ url: 'https://example.com/amour.mp3' }],
  contexts: [{ context: 'Mon amour', definition: 'love', songId: 's1', translation: 'My love' }],
  lastLookedUp: 0,
  skillCarry: carryFromLevel('Recognized'),
  ...extra,
} as WordEntry);

const answered = (w: WordEntry, type: string, at: number) => ({ ...w, ...answerChanges(w, 'meaning', true, at, 1, false, type) });

describe('nextQuizNote', () => {
  it('says the next quiz is in an hour, for another skill, after a first quiz', () => {
    const after = answered(word(), 'meaning', now);
    const note = nextQuizNote(after, 'meaning', now);
    expect(note.next?.label).toBe('Next quiz in 1 hour');
    expect(note.next?.skill).not.toBe('meaning');
    expect(note.earlier).toBeUndefined();
  });

  it('names Speaking after a Meaning quiz, then the next skill once Speaking was said (LYR-390)', () => {
    const w = word({ audio: [], skillCarry: { meaning: { easy: 2 }, writing: { easy: 2, hard: 2 } } });
    const after = answered(w, 'meaning-ipa', now);
    expect(nextQuizNote(after, 'meaning', now).next).toEqual({ label: 'Next quiz in 1 hour', skill: 'speaking' });
    const said = { ...after, ...sayItChanges(after, 0, now + 5000) };
    const note = nextQuizNote(said, 'meaning', now + 6000);
    expect(note.next?.label).not.toBe('Next quiz in 1 hour');
    expect(note.earlier).toBeUndefined();
  });

  it('names the skills asked earlier today, with their times, oldest first', () => {
    const morning = new Date(2026, 11, 22, 9, 15).getTime();
    const noon = new Date(2026, 11, 22, 11, 40).getTime();
    let w = answered(word(), 'meaning', morning);
    w = answered(w, 'meaning-listen', noon);
    w = answered(w, 'lyric-typed', now);
    const note = nextQuizNote(w, 'writing', now);
    expect(note.earlier?.skills).toEqual(['meaning', 'listening']);
    expect(note.earlier?.times).toEqual(['9:15 AM', '11:40 AM']);
  });

  it('leaves out a quiz of the same skill and quizzes from yesterday', () => {
    const yesterday = now - 20 * HOUR;
    const w = answered(answered(word(), 'meaning-listen', yesterday), 'meaning', now);
    expect(nextQuizNote(w, 'meaning', now).earlier).toBeUndefined();
  });

  it('says nothing about the next quiz for a word due right away', () => {
    expect(nextQuizNote(word(), 'meaning', now).next).toBeUndefined();
  });
});

describe('joinAnd', () => {
  it('joins lists the way a sentence does', () => {
    expect(joinAnd(['a'])).toBe('a');
    expect(joinAnd(['a', 'b'])).toBe('a and b');
    expect(joinAnd(['a', 'b', 'c'])).toBe('a, b and c');
  });
});

describe('the Review result card', () => {
  it('shows the note under the answered word, not in practice', () => {
    const src = readFileSync('src/components/ReviewSession.tsx', 'utf8');
    expect(src).toContain('note={practice ? null : <NextQuizNote entry={current}');
    const card = src.slice(src.indexOf('function AnsweredWordCard'));
    expect(card.slice(0, card.indexOf('\n}\n'))).toContain('{note}');
    expect(readFileSync('src/components/NextQuizNote.tsx', 'utf8')).not.toMatch(/numberOfLines|ellipsizeMode/);
  });
});

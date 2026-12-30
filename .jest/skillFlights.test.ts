import { describe, expect, it } from 'vitest';
import { answerLegs, lostPoints, pillWorth, sayLegs, shownMeanings, skillGains } from '../src/utils/skillFlights';
import { afterTypeAnswer, type SkillWord } from '../src/utils/skills';

const word = (...definitions: string[]): SkillWord => ({
  language: 'it',
  contexts: definitions.map((definition) => ({ context: 'Oggi tira vento', definition })),
});
const answer = (w: SkillWord, typeId: string, definition?: string): SkillWord => ({ ...w, ...afterTypeAnswer(w, typeId, true, false, 1000, definition) });

describe('skillGains', () => {
  it('gives a word with one meaning its points on Meaning', () => {
    const before = word('to blow');
    expect(skillGains(before, answer(before, 'meaning'))).toEqual([{ skill: 'meaning', points: 33 }]);
  });

  it('gives the asked meaning its own points, not the average, on a word with several', () => {
    const before = word('to pull', 'to blow', 'to throw');
    const gains = skillGains(before, answer(before, 'meaning', 'to blow'));
    expect(gains).toEqual([{ skill: 'meaning', points: 33, sense: 'blow' }]);
    expect(pillWorth(gains)).toBe(33);
  });

  it('sees points taken back', () => {
    const before = word('to blow');
    expect(lostPoints(answer(before, 'meaning'), before)).toBe(true);
    expect(lostPoints(before, answer(before, 'meaning'))).toBe(false);
  });
});

describe('flight legs', () => {
  const before = word('to blow');
  const mid = answer(before, 'meaning');
  const after = answer(mid, 'lyric');

  it('sends the answer first, then what being quick added', () => {
    expect(answerLegs(before, mid, after, false).map((l) => l.source)).toEqual(['worth', 'note']);
    expect(answerLegs(before, mid, mid, false).map((l) => l.source)).toEqual(['worth']);
  });

  it('leaves the answer to a Reach review’s own pill', () => {
    expect(answerLegs(before, mid, after, true)[0]).toMatchObject({ source: 'worth', gains: [] });
  });

  it('sends Speaking from the say bar', () => {
    const spoken = answer(mid, 'say-word');
    expect(sayLegs(mid, spoken)).toMatchObject([{ source: 'say', gains: [{ skill: 'speaking' }] }]);
    expect(sayLegs(before, mid)).toEqual([]);
  });
});

describe('shownMeanings', () => {
  it('lists the asked meaning first, 3 at most', () => {
    const list = shownMeanings(word('to pull', 'to throw', 'to draw', 'to blow', 'to shoot'), 'to blow')!;
    expect(list.rows.map((r) => r.text)).toEqual(['to blow', 'to pull', 'to throw']);
    expect(list).toMatchObject({ count: 5, more: 2 });
  });

  it('is off for a word with one meaning', () => {
    expect(shownMeanings(word('to blow'))).toBeNull();
  });
});

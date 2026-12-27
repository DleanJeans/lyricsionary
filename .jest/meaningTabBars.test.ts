import fs from 'fs';
import path from 'path';
import { barTapValue, meaningBars, pillColumnWidth } from '../src/utils/meaningBars';
import { sensePoints, setSpeakingOff, skillsForSetting, type SkillWord } from '../src/utils/skills';

// LYR-424: a Meaning bar for each meaning on Word Details' Meanings tab
const word = (id: string, definitions: string[], extra: Partial<SkillWord> = {}) => ({
  id,
  language: 'French',
  pronunciation: '',
  contexts: definitions.map((definition, i) => ({ context: `line ${i}`, definition })),
  ...extra,
});

beforeEach(() => setSpeakingOff([]));

describe('meaning bars', () => {
  it("shows the word's own Meaning for its only meaning", () => {
    const one = word('a', ['wrestle'], { skillCarry: { meaning: { easy: 2, hard: 0 } } });
    expect(meaningBars([one])).toEqual({ wrestle: { id: 'a', points: 50 } });
  });

  it('gives each meaning its own bar', () => {
    const two = word('a', ['wrestle', 'fight'], { senses: { fight: { carry: { easy: 2, hard: 2 } } } });
    expect(meaningBars([two])).toEqual({ wrestle: { id: 'a', points: 0 }, fight: { id: 'a', points: 100 } });
  });

  it("takes a base or form's meaning from the word holding it, the looked-up word first", () => {
    const own = word('a', ['wrestle']);
    const base = word('b', ['wrestle', 'fight']);
    const bars = meaningBars([own, base]);
    expect(bars.wrestle.id).toBe('a');
    expect(bars.fight.id).toBe('b');
  });

  it('a tap fills up to that half, and the last filled half again takes it back', () => {
    expect(barTapValue(0, 1)).toBe(50);
    expect(barTapValue(0, 2)).toBe(100);
    expect(barTapValue(50, 1)).toBe(0);
    expect(barTapValue(50, 2)).toBe(100);
    expect(barTapValue(100, 1)).toBe(50);
    expect(barTapValue(100, 2)).toBe(50);
    // Points earned by quizzes go to the half tapped
    expect(barTapValue(25, 1)).toBe(50);
    expect(barTapValue(75, 2)).toBe(100);
  });

  it('widens the pills to the longest word, up to about half the row', () => {
    expect(pillColumnWidth([90, 130.2], 379)).toBe(132);
    // The web rounds a measured width, so a word measured at 155 may need 155.4
    expect(pillColumnWidth([155], 392)).toBe(156);
    expect(pillColumnWidth([90, 260], 379)).toBe(174);
    expect(pillColumnWidth([], 379)).toBeUndefined();
    expect(pillColumnWidth([90], 0)).toBeUndefined();
  });

  it('rolls a word still too long, and shows the score with a % over the full width', () => {
    const meanings = fs.readFileSync(path.join(__dirname, '..', 'src/components/WordMeanings.tsx'), 'utf8');
    expect(meanings).toContain('<MarqueeRow>');
    expect(meanings).toContain('{`${points}%`}');
    expect(meanings).not.toContain('maxWidth: 520');
  });

  it('a set bar can be put back exactly', () => {
    const before = word('a', ['wrestle', 'fight'], { senses: { fight: { carry: { easy: 1, hard: 0 } } } });
    const after = { ...before, ...skillsForSetting(before, 'meaning', 100, 0, 'fight') };
    expect(sensePoints(after, 'fight')).toBe(100);
    const { quizTypes, skillCarry, refresh, senses } = before as SkillWord;
    expect({ ...after, quizTypes, skillCarry, refresh, senses }).toEqual({ ...before, quizTypes, skillCarry, refresh });
  });

  it('are wired to the Meanings section with Undo', () => {
    const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const screen = read('src/screens/WordLookupScreen.tsx');
    expect(screen).toContain('onSetMeaning={setMeaning}');
    expect(screen).toContain("return id ? await setWordSkill(id, 'meaning', value, key) : undefined;");
    expect(read('src/components/WordMeanings.tsx')).toContain('barTapValue(points, half)');
  });
});

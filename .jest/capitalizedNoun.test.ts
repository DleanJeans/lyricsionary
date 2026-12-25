import { readFileSync } from 'fs';
import { join } from 'path';
import { findCapitalizedNoun } from '../src/languages/german/nouns';
import { checkWiktionaryWords } from '../src/utils/wiktionary';

vi.mock('../src/utils/wiktionary', () => ({ checkWiktionaryWords: vi.fn() }));

const check = vi.mocked(checkWiktionaryWords);
const german = (...words: string[]) => check.mockImplementation(async (asked) =>
  new Map(asked.map((w) => [w, { page: true, word: words.includes(w) }])));

describe('Try look up for a lowercase German noun', () => {
  beforeEach(() => {
    check.mockReset();
  });

  it('suggests the capitalized noun when only that is a German word', async () => {
    german('Traum');
    expect(await findCapitalizedNoun('traum', 'German')).toBe('Traum');
    expect(check).toHaveBeenCalledWith(['traum', 'Traum'], 'German');
    german('Übung');
    expect(await findCapitalizedNoun('übung', 'de')).toBe('Übung');
  });

  it('suggests nothing when the lowercase word exists, neither does, or offline', async () => {
    german('liebe', 'Liebe');
    expect(await findCapitalizedNoun('liebe', 'German')).toBeNull();
    german();
    expect(await findCapitalizedNoun('xyzq', 'German')).toBeNull();
    check.mockResolvedValue(null);
    expect(await findCapitalizedNoun('traum', 'German')).toBeNull();
  });

  it('asks nothing for other languages, capitalized words and phrases', async () => {
    expect(await findCapitalizedNoun('sogno', 'Italian')).toBeNull();
    expect(await findCapitalizedNoun('Traum', 'German')).toBeNull();
    expect(await findCapitalizedNoun('der traum', 'German')).toBeNull();
    expect(await findCapitalizedNoun('traum')).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });

  it('shows above Also look up, which hides when it has no words', () => {
    const buttons = readFileSync(join(__dirname, '../src/components/WordTransformButtons.tsx'), 'utf8');
    expect(buttons.indexOf('TRY LOOK UP:')).toBeGreaterThan(0);
    expect(buttons.indexOf('TRY LOOK UP:')).toBeLessThan(buttons.indexOf('>ALSO LOOK UP<'));
    expect(buttons).toContain('wordsToShow.length > 0 || !capitalizedNoun');
  });
});

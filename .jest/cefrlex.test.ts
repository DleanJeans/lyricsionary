import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { hasLevels, rateText, setLevelList, wordLevel } from '../src/features/cefrlex/levels';

const root = join(__dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

// LYR-490
describe('CEFRLex word levels', () => {
  // Made-up frequencies
  const words: Record<string, number[]> = {
    maison: [9, 8, 7, 6, 5, 4],
    rêver: [0, 3, 5, 4, 2, 1],
    ivresse: [0, 0, 0, 2, 1, 1],
    amour: [5, 5, 5, 5, 5, 5],
  };
  const easy = ['un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit'];
  for (const w of easy) words[w] = [1, 1, 1, 1, 1, 1];
  beforeAll(() => setLevelList('french', { source: 'FLELex', words, forms: { rêves: 'rêver', rêve: 'rêver' } }));

  it("is the first level whose textbooks use the word, by its spelling, a form's base word or after an elision", () => {
    expect(wordLevel('Maison', 'fr')?.level).toBe('A1');
    expect(wordLevel('rêves', 'French')).toMatchObject({ level: 'A2', lemma: 'rêver' });
    expect(wordLevel('l’amour', 'French')?.level).toBe('A1');
    expect(wordLevel('xyz', 'French', ['ivresse'])?.level).toBe('B2');
  });

  it("takes the list's own level over the first use, and has real lists for French, Spanish and English", () => {
    setLevelList('spanish', { source: 'x', words: { casa: [1, 1, 1, 1, 1] }, levels: { casa: 2 }, forms: {} });
    expect(wordLevel('casa', 'Spanish')).toMatchObject({ level: 'B1', given: true });
    for (const [file, word, form] of [['fr', 'maison', 'maisons'], ['es', 'casa', 'casas'], ['en', 'house', 'houses']]) {
      const list = JSON.parse(read(`src/features/cefrlex/data/${file}.json`));
      expect(list.words[word].length).toBeGreaterThanOrEqual(5);
      expect(list.forms[form]).toBe(word);
    }
  });

  it('reads irregular forms and œ', () => {
    for (const [file, form, word] of [['fr', 'yeux', 'oeil'], ['es', 'soy', 'ser'], ['en', 'went', 'go']]) {
      expect(JSON.parse(read(`src/features/cefrlex/data/${file}.json`)).forms[form]).toBe(word);
    }
    setLevelList('french', { source: 'FLELex', words, forms: {} });
    words.coeur = [1, 0, 0, 0, 0, 0];
    expect(wordLevel('cœur', 'French')?.level).toBe('A1');
    setLevelList('french', { source: 'FLELex', words, forms: { rêves: 'rêver', rêve: 'rêver' } });
  });

  it('tells a word the list has not from a language with no list', () => {
    expect(wordLevel('ouais', 'French')).toBeNull();
    expect(wordLevel('constructor', 'French')).toBeNull();
    expect(wordLevel('casa', 'Italian')).toBeUndefined();
    expect(['French', 'es', 'English', 'German', 'Russian'].map(hasLevels)).toEqual([true, true, true, false, false]);
  });

  it('rates a text by the level covering 90% of its different words', () => {
    const rating = rateText(`${easy.join(' ')} maison maison, rêve rêves ivresse ouais`, 'French')!;
    // 11 words with a level: 9 A1, 1 A2 (rêve and rêves are one), 1 B2
    expect(rating).toMatchObject({ level: 'A2', counts: [9, 1, 0, 1, 0, 0], harder: 9, missing: 1 });
    expect(rateText('maison rêve ivresse', 'French')).toBeNull();
  });

  it('is left out of a build by swapping one module, which is all the app imports', () => {
    const files = (dir: string): string[] =>
      readdirSync(join(root, dir)).flatMap((f) => (statSync(join(root, dir, f)).isDirectory() ? files(`${dir}/${f}`) : [`${dir}/${f}`]));
    const deep = files('src')
      .filter((f) => /\.tsx?$/.test(f) && !f.startsWith('src/features/cefrlex/'))
      .filter((f) => /features\/cefrlex\/\w/.test(read(f)));
    expect(deep).toEqual([]);
    const names = (text: string) => [...text.matchAll(/export (?:const (\w+)|\{([^}]+)\})/g)].flatMap((m) => (m[1] ? [m[1]] : m[2].split(',').map((n) => n.trim()))).sort();
    expect(names(read('src/features/cefrlex/stub.tsx'))).toEqual(names(read('src/features/cefrlex/index.ts')));
    expect(read('metro.config.js')).toContain("process.env.EXCLUDE_CEFRLEX === '1'");
  });
});

describe('CEFR pill in Words lists', () => {
  it('has no column for a language without a list (LYR-567)', () => {
    expect(hasLevels('French')).toBe(true);
    expect(hasLevels('Italian')).toBe(false);
    expect(read('src/features/cefrlex/views.tsx')).toContain('words.some((w) => hasLevels(w.language))');
    expect(read('src/features/cefrlex/stub.tsx')).toContain('hasLevelColumn: typeof feature.hasLevelColumn = () => false');
    expect(read('src/components/WordCard.tsx')).toMatch(/\{levelColumn && \(\s*<View style=\{\[styles\.rowCell, width\(cols\.level\)/);
    expect(read('src/components/WordsTableHead.tsx')).toContain('{levelColumn && <Text');
  });

  it('sits left of the word on the Common, Seen (and Unsaved) and Missed rows', () => {
    const screen = readFileSync(join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');
    const rows = [...screen.matchAll(/styles\.frequencyRank\}>\{[^}]+\}<\/Text>\n +\{[^\n]+&& <WordLevelPill [^\n]*column \/>\}/g)];
    expect(rows).toHaveLength(3);
    expect(screen.match(/<WordLevelPill/g)).toHaveLength(3);
  });
});

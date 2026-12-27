import { readFileSync } from 'node:fs';
import { typingFrame } from '../src/utils/books/typedTitle';

// LYR-535: a grid tile's title is backspaced and typed out as its version is switched
const text = (f: { title: string; shown: number }) => Array.from(f.title).slice(0, f.shown).join('');

describe('typingFrame', () => {
  const run = (from: string, to: string) => {
    const seen: string[] = [];
    for (let ms = 0; ms <= 1000; ms += 16) {
      const frame = typingFrame(from, to, ms);
      seen.push(text(frame));
      if (frame.done) break;
    }
    return seen;
  };

  it('backspaces the old title to nothing, then types the new one', () => {
    const seen = run('Pourquoi nous sommes essentiellement bons', 'No Bad Parts');
    expect(seen[0]).toBe('Pourquoi nous sommes essentiellement bons');
    expect(seen).toContain('');
    expect(seen.at(-1)).toBe('No Bad Parts');
    const empty = seen.indexOf('');
    expect(seen.slice(0, empty).every((s) => 'Pourquoi nous sommes essentiellement bons'.startsWith(s))).toBe(true);
    expect(seen.slice(empty).every((s) => 'No Bad Parts'.startsWith(s))).toBe(true);
  });

  it('is over within a second, and keeps a two-part character whole', () => {
    expect(typingFrame('a'.repeat(200), 'b'.repeat(200), 700).done).toBe(true);
    expect(run('ab', '𝔸𝔹').every((s) => !/[\uD800-\uDBFF]$/.test(s))).toBe(true);
    expect(typingFrame('', '', 0).done).toBe(true);
  });
});

describe('a grid tile', () => {
  it('types its title, with the menu beside the title only', () => {
    const screen = readFileSync('src/screens/BooksScreen.tsx', 'utf8');
    const tile = screen.slice(screen.indexOf('styles.tileUnder}'), screen.indexOf('const SWITCH_MS'));
    expect(tile).toContain('<TypedTitle');
    expect(tile.indexOf('styles.tileMenu')).toBeLessThan(tile.indexOf('<BookRating'));
  });
});

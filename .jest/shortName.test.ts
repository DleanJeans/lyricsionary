import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { readerNameRoom } from '../src/utils/books/readerHeader';
import { shortName } from '../src/utils/books/shortName';

const title = 'Le mythe de la normalité : le traumatisme, la maladie et la guérison dans une culture toxique';
const chapter = 'Introduction - Pourquoi la normalité est un mythe (et pourquoi il est important d’en être conscient)';
// A 360dp phone's header
const phone = readerNameRoom({ width: 328, wide: false, mini: false, versions: false, quick: false });

describe('long names in the Read header (LYR-517)', () => {
  it('shows the main part of a long book or chapter name', () => {
    expect(shortName(title, phone.title, 20)).toEqual({ text: 'Le mythe de la normalité', cut: true, long: false });
    expect(shortName(chapter, phone.chapter, 14)).toEqual({ text: 'Introduction', cut: true, long: false });
  });

  it('keeps a name that fits in two lines whole, mark or not', () => {
    expect(shortName('Dune : le messie', phone.title, 20).text).toBe('Dune : le messie');
    expect(shortName(title, 1100, 20).cut).toBe(false);
    expect(shortName(title, 0, 20).cut).toBe(false);
  });

  it('keeps every word, in smaller type, when there is nowhere to stop', () => {
    const plain = 'Une très longue histoire sans aucune marque pour la couper en deux';
    expect(shortName(plain, phone.title, 20)).toEqual({ text: plain, cut: false, long: true });
    const numbered = '12 - Comment retrouver le calme quand tout va beaucoup trop vite';
    expect(shortName(numbered, phone.chapter, 14)).toEqual({ text: numbered, cut: false, long: true });
  });

  it('gives a wide page more room than a phone', () => {
    const wide = readerNameRoom({ width: 900, wide: true, mini: false, versions: true, quick: true });
    expect(wide.title).toBeGreaterThan(phone.title);
    expect(wide.chapter).toBeGreaterThan(phone.chapter);
  });

  it('is what the header draws, with the full names a tap away', () => {
    const screen = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(screen).toContain('label={shownChapter.text}');
    expect(screen).toContain('>{shownTitle.text}</Text>');
    expect(screen).toContain('<FullNamesSheet');
  });
});

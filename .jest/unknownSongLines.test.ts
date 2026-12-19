import fs from 'fs';
import path from 'path';
import { otherSongLines } from '../src/utils/reviewQuiz';

const song = (id: string, originalLanguages: string[] | undefined, originalLyrics: string) =>
  ({ id, songName: id, artistName: '', originalLanguages, originalLyrics, translations: [] }) as any;

describe('lines of songs saved with no language (LYR-147)', () => {
  it('finds an unknown-language word in the song it comes from', () => {
    const songs = [song('shum', [], 'Siyu, siyu konopelechky\nDe ty zymuvala'), song('fr', ['French'], 'Je siyu pas')];
    const lines = otherSongLines({ word: 'siyu', language: 'unknown', contexts: [] } as any, songs);
    expect(lines.map((l) => l.song.id)).toEqual(['shum']);
    expect(otherSongLines({ word: 'siyu', language: 'unknown', contexts: [] } as any, [song('none', undefined, 'siyu u sadochku')])).toHaveLength(1);
  });

  it('keeps language-less songs out of other languages', () => {
    const songs = [song('shum', [], 'Siyu de ty')];
    expect(otherSongLines({ word: 'de', language: 'French', contexts: [] } as any, songs)).toEqual([]);
  });

  it('lets an unsaved sentence card open its song', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/components/UnsavedContextCards.tsx'), 'utf8');
    expect(src).toMatch(/openSongAtLine\(full\.id, \{ word, line \}\)/);
  });
});

describe('the no-language label (LYR-147)', () => {
  it('shows "Not set" instead of unknown', async () => {
    const { languageLabel } = await import('../src/constants/languages');
    expect(languageLabel('unknown')).toBe('Not set');
    expect(languageLabel('')).toBe('Not set');
    expect(languageLabel('French')).toBe('French');
    const { getFlagForLanguage } = await import('../src/constants/languages');
    expect(getFlagForLanguage('unknown')).toBe('❔');
    expect(getFlagForLanguage('French')).toBe('🇫🇷');
  });

  it('is used by the Words language picker and the Language field', () => {
    const words = fs.readFileSync(path.join(__dirname, '../src/screens/WordsScreen.tsx'), 'utf8');
    const select = fs.readFileSync(path.join(__dirname, '../src/components/LanguageSelect.tsx'), 'utf8');
    expect(words).toMatch(/label=\{languageLabel\(language\)\}/);
    expect(select).toMatch(/languageLabel\(value\)/);
  });
});

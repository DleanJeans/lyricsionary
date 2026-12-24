import fs from 'fs';
import { readBookSettings } from '../src/utils/books/readSettings';
import { revealedSentences } from '../src/utils/books/besideSentence';
import { bookLineIndex } from '../src/utils/books/place';

const learn = { fontSize: 18, showEmoji: true, showMeaning: true, showIpa: false, showIpaBrackets: true, wideWordSpacing: false, annotationGap: 1.5, highlightNewWords: false, quietKnownWords: true, showMasteryLevelColors: true, autoPlayAudio: false };

// LYR-287: the version beside is blurred but for the selected word's sentence
describe('blur translation', () => {
  const rows = [{ a: [0], b: [0, 1] }, { a: [1], b: [2] }] as any;
  const beside = [['A.', 'B.'], ['C.'], ['D.']];
  const shown = (line: number | null, refs: { p: number; s: number }[] = []) => [...revealedSentences(line, refs, rows, beside)];

  it('is off until turned on, and saved', () => {
    expect(readBookSettings(null, learn).blurTranslation).toBe(false);
    expect(readBookSettings('{"blurTranslation":true}', learn).blurTranslation).toBe(true);
  });

  it('shows nothing until a word is selected, then only its sentence', () => {
    expect(shown(null)).toEqual([]);
    expect(shown(bookLineIndex(0, 0), [{ p: 0, s: 1 }])).toEqual(['0.1']);
  });

  it('shows the paired paragraphs where no sentence match is sure', () => {
    expect(shown(bookLineIndex(0, 0))).toEqual(['0.0', '0.1', '1.0']);
  });

  it('is offered in Book settings and drawn by the reader', () => {
    expect(fs.readFileSync('src/components/BookSettingsPanel.tsx', 'utf8')).toContain("s.toggle('blurTranslation')");
    expect(fs.readFileSync('src/screens/ReadScreen.tsx', 'utf8')).toContain('styles.blurred');
  });
});

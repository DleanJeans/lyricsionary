import { readFileSync } from 'fs';
import { join } from 'path';
import { sentenceFinder } from '../src/utils/books/adopt';
import { isNoteParagraph, noteTexts } from '../src/utils/books/noteText';
import { readerBackStep } from '../src/utils/books/readerHeader';
import type { BookChapter, BookNote } from '../src/types';

const src = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

const note: BookNote = { paragraph: 1, sentence: 0, at: 4, label: '1', text: 'Un chemin dessiné. Il monte vite.\nVoir aussi la piste.' };

// A footnote's words are book words (LYR-486)
describe('footnote as book text', () => {
  it('splits a note into its own paragraphs and sentences, numbered past the chapter', () => {
    const pages = noteTexts([note, { ...note, label: '2', text: 'Autre note.' }], 'French');
    const [first, second] = pages.paragraphsOf.get(note)!;
    expect(pages.sentences.get(first)).toEqual(['Un chemin dessiné.', 'Il monte vite.']);
    expect(pages.sentences.get(second)).toEqual(['Voir aussi la piste.']);
    expect(pages.noteOf.get(second)).toBe(note);
    expect([...pages.sentences.keys()].every(isNoteParagraph)).toBe(true);
    expect(new Set(pages.sentences.keys()).size).toBe(3);
    expect(isNoteParagraph(5000)).toBe(false);
  });

  it('finds a word saved from a footnote at its mark', () => {
    const chapters: BookChapter[] = [{ title: 'Un', paragraphs: [['Le début.'], ['Une piste.']], notes: [note] }];
    expect(sentenceFinder(chapters)({ context: 'Il monte vite.' })).toEqual({ chapter: 0, paragraph: 1, sentence: 0 });
    expect(sentenceFinder(chapters)({ context: 'Rien de tel.' })).toBeNull();
  });

  it('Android Back closes the word, then the footnote', () => {
    const open = { settingsOpen: false, settingsClosing: false, markMode: false, searchOpen: false, footnote: true };
    expect(readerBackStep({ ...open, selected: true })).toBe('word');
    expect(readerBackStep({ ...open, selected: false })).toBe('footnote');
  });

  it('the reader draws the note with its own text component, on its screen so the word card opens over it', () => {
    const read = src('screens/ReadScreen.tsx');
    expect(read).toContain('draggable(p, <View style={[styles.paragraph, justifiedStyle(p)]}>{paragraphWords(p, drawnLookups)}</View>)');
    expect(read).toContain('inline={[styles.footnote');
    expect(src('components/Dialog.tsx')).toContain('if (inline) return card;');
  });
});

describe('a drag in Read on web', () => {
  it('ignores the click that ends it, which would pick the first word over a long phrase', () => {
    const read = src('screens/ReadScreen.tsx');
    expect(read).toContain('justDragged.current = true;');
    expect(read).toContain('if (!justDragged.current) pressWordRef.current(paragraph, s, word, occurrence);');
  });
});

import { readFileSync } from 'fs';
import { join } from 'path';
import { guessSongLanguage } from '../src/utils/guessSongLanguage';
import { planSync, localRecords, mergeRecord, SYNCED_KEYS, hashText, docId } from '../src/services/sync/records';
import { detectTextLanguage } from '../src/utils/snippets/language';
import { paragraphsOf, parsePasted } from '../src/utils/snippets/paste';
import {
  isSnippetBookId, mergeSnippets, snippetAsBook, snippetBookId, snippetDate, snippetIdOf, snippetNeighbors, snippetPlace, snippetSavedTitle, snippetSource, snippetText,
} from '../src/utils/snippets/snippets';
import { orphanedBooks } from '../src/utils/books/adopt';
import { isBookWord, isSnippetWord } from '../src/utils/textSource';
import type { Snippet, WordEntry } from '../src/types';

// LYR-488: snippets, short pasted texts read like a one-chapter book each

const snippet = (id: string, text: string, extra: Partial<Snippet> = {}): Snippet => ({ id, text, language: 'German', createdAt: 100, updatedAt: 100, ...extra });

describe('snippets as books', () => {
  it('has a book id that names the snippet', () => {
    expect(snippetIdOf(snippetBookId('a'))).toBe('a');
    expect(isSnippetBookId('6f1c')).toBe(false);
    expect(snippetIdOf(undefined)).toBeUndefined();
  });

  it('makes a paragraph of each line, keeping lines of one block close', () => {
    const text = snippetText(snippet('a', 'Erste Zeile. Noch ein Satz.\nZweite Zeile.\n\nDritter Absatz.'));
    expect(text.chapters).toHaveLength(1);
    expect(text.chapters[0].paragraphs).toEqual([['Erste Zeile.', 'Noch ein Satz.'], ['Zweite Zeile.'], ['Dritter Absatz.']]);
    expect(text.chapters[0].styles).toEqual([{ paragraph: 0, tight: true }]);
  });

  it('gives the same book for the same snippet, which the reader depends on', () => {
    const s = snippet('a', 'Hallo.');
    expect(snippetAsBook(s)).toBe(snippetAsBook(s));
    expect(snippetText(s)).toBe(snippetText(s));
  });

  it('keeps the text and its version when only the source changes', () => {
    const s = snippet('v', 'Hallo.');
    const sourced = { ...s, sourceName: '@x', updatedAt: 200 };
    expect(snippetText(sourced)).toBe(snippetText(s));
    expect(snippetAsBook(sourced).textAt).toBe(snippetAsBook(s).textAt);
    expect(snippetAsBook({ ...s, text: 'Neu.' }).textAt).not.toBe(snippetAsBook(s).textAt);
  });

  it('finds a saved sentence again after the text is edited', () => {
    const context = { context: 'Sie kannte es nicht.', bookId: snippetBookId('a'), bookAt: { chapter: 0, paragraph: 0, sentence: 0 } };
    const edited = snippet('a', 'Ein neuer Anfang.\nSie kannte es nicht.');
    expect(snippetPlace(edited, context)).toMatchObject({ paragraph: 1, sentence: 0 });
    expect(snippetPlace(snippet('a', 'Ganz anders.'), context)).toEqual(context.bookAt);
  });

  it('steps through the snippets of one language, newest first', () => {
    const all = [snippet('old', 'a', { createdAt: 1 }), snippet('fr', 'b', { language: 'French', createdAt: 5 }), snippet('new', 'c', { createdAt: 9 })];
    const at = snippetNeighbors(all, 'new');
    expect(at.list.map((s) => s.id)).toEqual(['new', 'old']);
    expect(at.prev).toBeUndefined();
    expect(at.next?.id).toBe('old');
  });

  it('names where it is from and when', () => {
    const s = snippet('a', 'x', { sourceName: '@sonnenfan', sourceKind: 'youtube' });
    expect(snippetSource(s)).toBe('@sonnenfan · YouTube');
    expect(snippetSavedTitle(s, 'Sommerregen')).toBe('@sonnenfan · YouTube · ♫ Sommerregen');
    const now = new Date(2026, 11, 27, 12).getTime();
    expect(snippetDate(now - 60_000, now)).toBe('Today');
    expect(snippetDate(new Date(2026, 11, 26, 23).getTime(), now)).toBe('Yesterday');
    expect(snippetDate(new Date(2025, 0, 2).getTime(), now)).toBe('2 Jan 2025');
  });
});

describe('pasting', () => {
  it('takes a leading name line as the source', () => {
    expect(parsePasted('@sonnenfan • vor 3 Jahren\nSchönes Lied.')).toEqual({ text: 'Schönes Lied.', name: '@sonnenfan', kind: 'youtube' });
    expect(parsePasted('@a_b 3 years ago (edited)\nHi there')).toMatchObject({ name: '@a_b', text: 'Hi there' });
    expect(parsePasted('@fan\n2 days ago\nHi')).toMatchObject({ name: '@fan', text: 'Hi' });
    expect(parsePasted('u/walker\nHi')).toMatchObject({ name: 'u/walker', kind: 'reddit' });
  });

  it('leaves a reply mention and a lone name in the text', () => {
    expect(parsePasted('@foo danke dir!\nWirklich.')).toEqual({ text: '@foo danke dir!\nWirklich.' });
    expect(parsePasted('@foo')).toEqual({ text: '@foo' });
  });

  it('splits paragraphs at blank lines', () => {
    expect(paragraphsOf('Eins.\nAuch eins.\n\n  \nZwei.')).toEqual(['Eins.\nAuch eins.', 'Zwei.']);
  });
});

describe('detecting the language of a short text', () => {
  it('knows a comment from its common words', () => {
    expect(detectTextLanguage('Wer hört das heute noch? Ich komme immer wieder zurück.', [], [])).toEqual({ language: 'German', sure: true });
    expect(detectTextLanguage('Cette chanson me rappelle les vacances chez ma grand-mère.', [], [])).toEqual({ language: 'French', sure: true });
    expect(detectTextLanguage('정말 좋아요', [], [])).toEqual({ language: 'Korean', sure: true });
  });

  it('is not swayed by a few letters of another script', () => {
    expect(detectTextLanguage('Ich komme immer wieder zurück und höre das Lied. 사랑', [], []).language).toBe('German');
    expect(detectTextLanguage('この歌が大好きです', [], []).language).toBe('Japanese');
    expect(detectTextLanguage('我很喜欢这首歌の', [], []).language).toBe('Chinese');
  });

  it('says it is not sure when it has to assume', () => {
    expect(detectTextLanguage('Wow!', [], [undefined, 'German'])).toEqual({ language: 'German', sure: false });
  });

  it('leaves the guess for songs as strict as it was', () => {
    expect(guessSongLanguage('ich und du')).toBeUndefined();
  });
});

describe('sync', () => {
  const a = snippet('a', 'Hallo.');

  it('sends each snippet as its own record, never as a synced key older builds would write', () => {
    expect(localRecords([], [], {}, [], [], [a]).map((r) => [r.kind, r.id])).toEqual([['snippet', 'a']]);
    expect(SYNCED_KEYS as readonly string[]).not.toContain('snippets');
  });

  it('keeps the newer of two edits, and an edit over a delete', () => {
    const newer = { ...a, text: 'Neu.', updatedAt: 200 };
    expect(mergeSnippets(a, newer)).toBe(newer);
    const record = (s: Snippet) => ({ kind: 'snippet' as const, id: 'a', data: JSON.stringify(s) });
    expect(JSON.parse(mergeRecord(record(newer), record(a)).data!).text).toBe('Neu.');
    expect(mergeRecord({ kind: 'snippet', id: 'a', data: null }, record(a)).data).toBe(JSON.stringify(a));
  });

  it('sends a delete', () => {
    const plan = planSync([], [], { [docId('snippet', 'a')]: hashText(JSON.stringify(a)) });
    expect(plan.push).toEqual([expect.objectContaining({ kind: 'snippet', id: 'a', data: null })]);
  });
});

describe('words saved from a snippet', () => {
  const word = { id: 'w', word: 'kennen', language: 'German', contexts: [{ context: 'x', fromSong: true, bookId: snippetBookId('a'), bookTitle: 'T' }] } as unknown as WordEntry;

  it('never move to a book, and count as Snippets words, not Books', () => {
    expect(orphanedBooks([word], []).size).toBe(0);
    expect([isSnippetWord(word), isBookWord(word)]).toEqual([true, false]);
  });
});

describe('screens', () => {
  const read = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');

  it('never cuts a snippet short', () => {
    for (const file of ['components/SnippetCard.tsx', 'components/SnippetReading.tsx', 'components/SnippetsTab.tsx']) expect(read(file)).not.toContain('numberOfLines');
  });

  it('keeps the reader from saving a place or passing openKey between snippets', () => {
    const reader = read('screens/ReadScreen.tsx');
    expect(reader).toContain('if (isSnippetBookId(currentBook.current.id)) return;');
    expect(reader).toContain("navigation.navigate('Read', { bookId: snippetBookId(next.id), from: route.params?.from });");
  });
});

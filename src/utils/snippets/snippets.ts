import { isSameLanguage } from '../../constants/languages';
import type { Book, BookPlace, BookText, BookParagraphStyle, Snippet, SnippetSourceKind, WordContext } from '../../types';
import { sentenceFinder } from '../books/adopt';
import { splitSentences } from '../books/sentences';
import { daysBetween } from '../days';
import { snippetBookId } from './ids';

/*
 * Snippets (LYR-488). The reader, saved word contexts and Words treat each one as a one-chapter book whose id is
 * the snippet's with this in front, so none of them can point at another snippet after one is deleted.
 */

export * from './ids';

export const MAX_SNIPPET_CHARS = 20_000;

export const SOURCE_KINDS: { key: SnippetSourceKind; label: string }[] = [
  { key: 'youtube', label: 'YouTube' },
  { key: 'reddit', label: 'Reddit' },
  { key: 'message', label: 'Message' },
  { key: 'other', label: 'Other' },
];

const kindLabel = (kind?: SnippetSourceKind) => (kind && kind !== 'other' ? SOURCE_KINDS.find((k) => k.key === kind)?.label : undefined);

/** A short name for it: who wrote it, else where it is from */
export const snippetName = (s: Snippet): string => s.sourceName || kindLabel(s.sourceKind) || 'Snippet';

/** Who and where, e.g. "@sonnenfan · YouTube" */
export const snippetSource = (s: Snippet): string => [s.sourceName, kindLabel(s.sourceKind)].filter(Boolean).join(' · ') || 'Snippet';

/** What a saved word keeps of it, to show once it is deleted */
export const snippetSavedTitle = (s: Snippet, songName = s.songName): string => [snippetSource(s), songName ? `♫ ${songName}` : ''].filter(Boolean).join(' · ');

/** The reader keys a line as paragraph * 1000 + sentence */
const PARAGRAPH_SENTENCES = 500;

const texts = new WeakMap<Snippet, BookText>();
/** By id, so a change of source or song keeps the same text and the reader stays where it is */
const textOfId = new Map<string, { key: string; text: BookText }>();

/** A number that changes with the text or its language only (the reader reloads when it does) */
function textVersion(s: Snippet): number {
  let hash = 0x811c9dc5;
  const key = `${s.language}\n${s.text}`;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193);
  return (hash >>> 0) || 1;
}

/** Its text as the reader takes a book's: one chapter, a paragraph per line. The same object for the same snippet */
export function snippetText(s: Snippet): BookText {
  let text = texts.get(s);
  if (text) return text;
  const key = `${s.language}\n${s.text}`;
  const kept = textOfId.get(s.id);
  if (kept?.key === key) {
    texts.set(s, kept.text);
    return kept.text;
  }
  const lines = s.text.split('\n').map((l) => l.trim());
  const paragraphs: string[][] = [];
  const styles: BookParagraphStyle[] = [];
  lines.forEach((line, i) => {
    if (!line) return;
    const sentences = splitSentences(line, s.language);
    for (let at = 0; at < sentences.length; at += PARAGRAPH_SENTENCES) paragraphs.push(sentences.slice(at, at + PARAGRAPH_SENTENCES));
    // A line followed directly by another sits close to it
    if (lines[i + 1]) styles.push({ paragraph: paragraphs.length - 1, tight: true });
  });
  text = { bookId: snippetBookId(s.id), chapters: [{ title: '', paragraphs, ...(styles.length ? { styles } : {}) }] };
  texts.set(s, text);
  textOfId.set(s.id, { key, text });
  return text;
}

const books = new WeakMap<Snippet, Book>();

/** The snippet as the book the reader shows. The same object for the same snippet: the reader's effects depend on it */
export function snippetAsBook(s: Snippet): Book {
  let book = books.get(s);
  if (book) return book;
  book = {
    id: snippetBookId(s.id),
    title: snippetName(s),
    languages: [s.language],
    format: 'epub',
    fileHash: '',
    chapters: [{ title: '', paragraphs: snippetText(s).chapters[0].paragraphs.length }],
    wordCount: 0,
    importedAt: s.createdAt,
    position: { chapter: 0, paragraph: 0 },
    textAt: textVersion(s),
  };
  books.set(s, book);
  return book;
}

/** Where a saved word's sentence is now, found again in case the text was edited */
export function snippetPlace(s: Snippet, context: WordContext): BookPlace {
  const { chapters } = snippetText(s);
  const found = sentenceFinder(chapters)(context);
  if (found) return found;
  const old = context.bookAt;
  return old && old.paragraph < chapters[0].paragraphs.length ? old : { chapter: 0, paragraph: 0 };
}

/** Newest first */
export const sortSnippets = (snippets: Snippet[]): Snippet[] => [...snippets].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));

export const sameLanguage = (snippets: Snippet[], language: string): Snippet[] => sortSnippets(snippets.filter((s) => isSameLanguage(s.language, language)));

/** The snippet among those of its language, and the ones before and after it in the list */
export function snippetNeighbors(snippets: Snippet[], id: string) {
  const me = snippets.find((s) => s.id === id);
  const list = me ? sameLanguage(snippets, me.language) : [];
  const index = list.findIndex((s) => s.id === id);
  return { list, index, prev: index > 0 ? list[index - 1] : undefined, next: index >= 0 ? list[index + 1] : undefined };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Today", "Yesterday", "12 Dec", with the year when it isn't this one */
export function snippetDate(at: number, now = Date.now()): string {
  const days = daysBetween(at, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  const date = new Date(at);
  const year = date.getFullYear() === new Date(now).getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`;
}

/** A snippet changed on two devices: the one changed last */
export const mergeSnippets = (local: Snippet, remote: Snippet): Snippet => (remote.updatedAt > local.updatedAt ? remote : local);

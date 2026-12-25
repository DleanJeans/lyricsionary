/** A result shown as a card above the Books list (LYR-329): what happened, then the book or the reason */
export interface BooksNotice {
  title: string;
  text: string;
}

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
const reason = (e: unknown) => sentence(e instanceof Error ? e.message : String(e));

// The notices never name the picked file: on Android its name is only the system's document ID (e.g. "msf:1000157721")

/** The import dialog's line on the picked file: its size, after its name when that is a real file name */
export const pickedFileLine = (name: string, size: string) => (/\.epub$/i.test(name) ? `${name} · ${size}` : size);

/** Reimport found the same text; `chapters` is given when the text was rebuilt instead */
export const reimportNotice = (bookTitle: string, chapters?: number): BooksNotice =>
  chapters === undefined
    ? { title: 'Already up to date', text: `Nothing changed in ${sentence(bookTitle)}` }
    : { title: 'Book updated', text: `${bookTitle} was rebuilt from its EPUB, with ${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}.` };

export const coverNotice = (bookTitle: string): BooksNotice => ({ title: 'Cover updated', text: `${bookTitle} has a new cover.` });

export const linkedNotice = (a: string, b: string): BooksNotice => ({ title: 'Versions linked', text: `${a} and ${b} are now versions of the same book.` });

export const unlinkedNotice = (bookTitle: string): BooksNotice => ({ title: 'Version unlinked', text: `${bookTitle} has its own card again.` });

export const noNewBooksNotice = (folder: string): BooksNotice => ({ title: 'No new books', text: `Nothing new in ${sentence(folder)}` });

export const fileError = (e: unknown): BooksNotice => ({ title: "Couldn't use this file", text: reason(e) });

/** A reimport that failed, naming the book since several can run at once (LYR-361) */
export const reimportError = (bookTitle: string, e: unknown): BooksNotice => ({ title: "Couldn't reimport", text: `${bookTitle}: ${reason(e)}` });

export const saveError = (e: unknown): BooksNotice => ({ title: "Couldn't save the book", text: reason(e) });

export const noCoverError: BooksNotice = { title: 'No cover found', text: 'This EPUB has no cover picture.' };

export const driveNotice = (message: string): BooksNotice => ({ title: 'Problem with Google Drive', text: sentence(message) });

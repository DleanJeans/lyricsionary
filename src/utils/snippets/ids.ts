// A snippet's book id (LYR-488), apart from the rest so utils/books can import it without a cycle
export const SNIPPET_PREFIX = 'snippet-';
export const snippetBookId = (id: string) => SNIPPET_PREFIX + id;
export const isSnippetBookId = (bookId?: string | null): boolean => !!bookId?.startsWith(SNIPPET_PREFIX);
/** The snippet's id, or undefined for a book's id */
export const snippetIdOf = (bookId?: string | null): string | undefined => (isSnippetBookId(bookId) ? bookId!.slice(SNIPPET_PREFIX.length) : undefined);

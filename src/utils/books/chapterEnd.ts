// What shows under the last paragraph of a chapter (LYR-239): a quiet text link to the next chapter, or the end of the book
export type ChapterEnd = { kind: 'next'; title: string } | { kind: 'end' };

export function chapterEnd(chapter: number, chapterCount: number, nextTitle?: string): ChapterEnd {
  if (chapter >= chapterCount - 1) return { kind: 'end' };
  const title = nextTitle?.trim();
  return { kind: 'next', title: title || `Chapter ${chapter + 2}` };
}

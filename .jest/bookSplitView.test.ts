import { readFileSync } from 'node:fs';
import { pageCentred, panelReplacesVersion, bookChapterFor, clampSplitRatio, draggedSplitRatio, pairedBeside, quickSwitchVersion, quickToggle, readerLayout, rowOfBeside, splitBarParts, SPLIT_RATIO_DEFAULT, SPLIT_RATIO_MAX, SPLIT_RATIO_MIN, versionPickChanges } from '../src/utils/books/splitView';
import { NO_VERSION } from '../src/utils/books/versions';
import { readBookSettings } from '../src/utils/books/readSettings';
import type { Book } from '../src/types';
import type { ParagraphPair } from '../src/utils/books/align';

// Book side by side as a top/bottom split, with a quick switch (LYR-229)

const book = (id: string, extra: Partial<Book> = {}): Book => ({
  id,
  title: id,
  languages: ['German'],
  format: 'epub',
  fileHash: id,
  chapters: [],
  wordCount: 0,
  importedAt: 0,
  position: { chapter: 0, paragraph: 0 },
  ...extra,
});

describe('reader layout', () => {
  it('splits top/bottom where the version used to sit inline', () => {
    expect(readerLayout({ paired: true, isWide: false })).toBe('split');
    expect(readerLayout({ paired: true, isWide: true })).toBe('columns');
  });
  it('keeps two columns on a wide screen with nothing on the right, and one page with no version', () => {
    expect(readerLayout({ paired: true, isWide: true })).toBe('columns');
    expect(readerLayout({ paired: false, isWide: false })).toBe('single');
    expect(readerLayout({ paired: false, isWide: true })).toBe('single');
  });
});

describe('split size', () => {
  it('keeps the dragged share between the limits', () => {
    expect(clampSplitRatio(0.5)).toBe(0.5);
    expect(clampSplitRatio(0.05)).toBe(SPLIT_RATIO_MIN);
    expect(clampSplitRatio(0.99)).toBe(SPLIT_RATIO_MAX);
    expect(clampSplitRatio(Number.NaN)).toBe(SPLIT_RATIO_DEFAULT);
  });
  it('is a Book setting that starts at the default and is read back clamped', () => {
    const learn = {
      fontSize: 18, showEmoji: true, showMeaning: true, showIpa: false, showIpaBrackets: true, wideWordSpacing: false,
      annotationGap: 0, highlightNewWords: true, quietKnownWords: false, showMasteryLevelColors: true, autoPlayAudio: false,
    };
    expect(readBookSettings(null, learn).splitRatio).toBe(SPLIT_RATIO_DEFAULT);
    expect(readBookSettings(JSON.stringify({ splitRatio: 0.4 }), learn).splitRatio).toBe(0.4);
    expect(readBookSettings(JSON.stringify({ splitRatio: 3 }), learn).splitRatio).toBe(SPLIT_RATIO_MAX);
  });
});

describe('quick switch', () => {
  const linked = (extra: Partial<Book>) => [
    book('de', { versionGroup: 'g', ...extra }),
    book('en', { versionGroup: 'g', languages: ['English'], lastOpenedAt: 5 }),
    book('fr', { versionGroup: 'g', languages: ['French'], lastOpenedAt: 9 }),
  ];
  it('shows only for a book read alone that has versions', () => {
    expect(quickSwitchVersion(linked({}), 'de')).toBeUndefined(); // the version opened last is beside it already
    expect(quickSwitchVersion(linked({ besideVersionId: 'en' }), 'de')).toBeUndefined();
    expect(quickSwitchVersion([book('solo', { besideVersionId: NO_VERSION })], 'solo')).toBeUndefined();
  });
  it('brings back the version shown last, else the one opened most recently', () => {
    expect(quickSwitchVersion(linked({ besideVersionId: NO_VERSION, lastBesideVersionId: 'en' }), 'de')?.id).toBe('en');
    expect(quickSwitchVersion(linked({ besideVersionId: NO_VERSION }), 'de')?.id).toBe('fr');
    expect(quickSwitchVersion(linked({ besideVersionId: NO_VERSION, lastBesideVersionId: 'gone' }), 'de')?.id).toBe('fr');
  });
  it('remembers the version shown when the Versions sheet sets the book alone', () => {
    expect(versionPickChanges('en', NO_VERSION)).toEqual({ besideVersionId: NO_VERSION, lastBesideVersionId: 'en' });
    expect(versionPickChanges(undefined, NO_VERSION)).toEqual({ besideVersionId: NO_VERSION });
    expect(versionPickChanges('en', 'fr')).toEqual({ besideVersionId: 'fr' });
  });
});

describe('quick toggle stays while split is on', () => {
  const en = book('en');
  it('shows on while the version is beside, off with the remembered version otherwise', () => {
    expect(quickToggle([], 'de', en)).toEqual({ version: en, on: true });
    expect(quickToggle([], 'de', undefined)).toBeUndefined();
  });
});

describe('the lower pane follows the book', () => {
  const rows: ParagraphPair[] = [
    { a: [0], b: [0], lines: false },
    { a: [1, 2], b: [1], lines: false },
    { a: [3], b: [], lines: false },
    { a: [], b: [2], lines: false },
    { a: [4], b: [3, 4], lines: false },
  ];
  it('marks the version paragraphs paired with the first paragraph on screen', () => {
    expect(pairedBeside(rows, 0)).toEqual([0]);
    expect(pairedBeside(rows, 2)).toEqual([1]);
    expect(pairedBeside(rows, 4)).toEqual([3, 4]);
  });
  it('stays near for a paragraph with no pair', () => {
    expect(pairedBeside(rows, 3)).toEqual([1]);
    expect(pairedBeside(rows, 9)).toEqual([]);
  });
  it('finds the row of a version paragraph, for a search match below', () => {
    expect(rowOfBeside(rows, 1)).toBe(1);
    expect(rowOfBeside(rows, 4)).toBe(4);
    expect(rowOfBeside(rows, 7)).toBe(4);
  });
});

describe("the version's chapter list", () => {
  // Book chapters 0..3 pair with version chapters 1, 2, (none), 4; the version's 0 is a foreword, 3 an extra
  const pairs = [1, 2, null, 4];
  it('goes to the book chapter paired with the picked one', () => {
    expect(bookChapterFor(pairs, 2)).toBe(1);
    expect(bookChapterFor(pairs, 4)).toBe(3);
  });
  it('lands near for a chapter only the version has', () => {
    expect(bookChapterFor(pairs, 3)).toBe(1);
    expect(bookChapterFor(pairs, 0)).toBe(0);
  });
});

describe('the bar with the menus hidden', () => {
  it('shows its buttons and search row only while the menus show', () => {
    expect(splitBarParts({ uiHidden: false, searchOpen: true })).toEqual({ buttons: true, search: true });
    expect(splitBarParts({ uiHidden: false, searchOpen: false })).toEqual({ buttons: true, search: false });
    expect(splitBarParts({ uiHidden: true, searchOpen: true })).toEqual({ buttons: false, search: false });
  });
});

describe('dragging the bar', () => {
  it('moves the top share by the drag over the split height, within the limits', () => {
    expect(draggedSplitRatio(0.5, 100, 1000)).toBeCloseTo(0.6, 5);
    expect(draggedSplitRatio(0.5, -100, 1000)).toBeCloseTo(0.4, 5);
    expect(draggedSplitRatio(0.5, 2000, 1000)).toBe(SPLIT_RATIO_MAX);
    expect(draggedSplitRatio(0.5, 10, 0)).toBe(SPLIT_RATIO_MAX); // before the split is measured
  });
  it('runs on the UI thread, so the screen is not drawn again each frame', () => {
    const src = readFileSync('src/utils/books/splitView.ts', 'utf8');
    for (const name of ['clampSplitRatio', 'draggedSplitRatio']) {
      const body = src.slice(src.indexOf(`export function ${name}`));
      expect(body.slice(0, body.indexOf('return'))).toContain("'worklet';");
    }
    const screen = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(screen).not.toMatch(/setDragRatio/);
    expect(screen).toMatch(/<Animated\.View style=\{topPaneStyle\}>/);
  });
});

describe('panel in place of the version (LYR-240)', () => {
  it('replaces the version column only side by side with a panel open', () => {
    expect(panelReplacesVersion({ layout: 'columns', panelOpen: true, bookResultsShown: false })).toBe(true);
    expect(panelReplacesVersion({ layout: 'columns', panelOpen: false, bookResultsShown: false })).toBe(false);
    expect(panelReplacesVersion({ layout: 'columns', panelOpen: true, bookResultsShown: true })).toBe(false);
    expect(panelReplacesVersion({ layout: 'single', panelOpen: true, bookResultsShown: false })).toBe(false);
    expect(panelReplacesVersion({ layout: 'split', panelOpen: true, bookResultsShown: false })).toBe(false);
  });
});

describe('pageFillsWidth (menus hidden fill)', () => {
  it('widens the page when the menus are hidden on a wide screen', async () => {
    const { pageFillsWidth } = await import('../src/utils/books/splitView');
    expect(pageFillsWidth({ sideBySide: false, isWide: true, uiHidden: true })).toBe(true);
    expect(pageFillsWidth({ sideBySide: false, isWide: true, uiHidden: false })).toBe(false);
    expect(pageFillsWidth({ sideBySide: false, isWide: false, uiHidden: true })).toBe(false);
    expect(pageFillsWidth({ sideBySide: true, isWide: true, uiHidden: false })).toBe(true);
  });
});

describe('centred page', () => {
  it('centres the book read alone and leaves the two columns at the left edge', () => {
    expect(pageCentred(false)).toBe(true);
    expect(pageCentred(true)).toBe(false);
  });
  it('is applied to both page lists and the search results', () => {
    const screen = readFileSync('src/screens/ReadScreen.tsx', 'utf8');
    expect(screen.match(/pageCentred\(sideBySide\) && styles\.listContentCentred/g)).toHaveLength(3);
  });
});

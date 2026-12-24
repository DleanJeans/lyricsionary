import {
  isTopColumnShares, isTopColumnSharesOf, resizeTopColumns, topColumnCount, topColumnsFor, topShowsColumns, unsavedAsTable, wordsListWidth,
  TOP_COLUMN_SHARES_DEFAULT, WORDS_LOOKUP_PANEL_WIDTH,
} from '../src/utils/topModes';

declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');
const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('Words on wide screens: Top in three or four columns, Unsaved as one-line rows', () => {
  it('works out the list width from the window, the sidebar and the Word Details panel', () => {
    expect(wordsListWidth(390, { wide: false, sidebarWidth: 220, panelOpen: false })).toBe(358);
    expect(wordsListWidth(1440, { wide: true, sidebarWidth: 220, panelOpen: false })).toBe(1188);
    expect(wordsListWidth(1440, { wide: true, sidebarWidth: 220, panelOpen: true })).toBe(1188 - WORDS_LOOKUP_PANEL_WIDTH);
    // The panel only shows on wide screens
    expect(wordsListWidth(390, { wide: false, sidebarWidth: 220, panelOpen: true })).toBe(358);
  });

  it('shows Common, Seen and Missed side by side only with room for all three', () => {
    // Phone, portrait: one list with the sub-tabs
    expect(topShowsColumns(wordsListWidth(390, { wide: false, sidebarWidth: 220, panelOpen: false }))).toBe(false);
    // Phone, landscape, beside the sidebar
    expect(topShowsColumns(wordsListWidth(844, { wide: true, sidebarWidth: 220, panelOpen: false }))).toBe(true);
    // Web, with Word Details open on the right
    expect(topShowsColumns(wordsListWidth(1280, { wide: true, sidebarWidth: 220, panelOpen: true }))).toBe(true);
    // Narrow web window with the panel open: back to one list
    expect(topShowsColumns(wordsListWidth(900, { wide: true, sidebarWidth: 220, panelOpen: true }))).toBe(false);
  });

  it('adds Unsaved as a fourth Top column when four fit, and draws Unsaved as one-line rows on wide screens', () => {
    expect(topColumnCount(358)).toBe(1);
    expect(topColumnCount(592)).toBe(3);
    expect(topColumnCount(759)).toBe(3);
    expect(topColumnCount(760)).toBe(4);
    expect(topColumnCount(1188)).toBe(4);
    expect(topColumnsFor(3)).toEqual(['common', 'seen', 'missed']);
    expect(topColumnsFor(4)).toEqual(['common', 'seen', 'missed', 'unsaved']);
    expect(unsavedAsTable(358)).toBe(false);
    expect(unsavedAsTable(1188)).toBe(true);
  });

  it('draws the three Top lists as columns, without the sub-tabs, and Unsaved with numColumns', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toMatch(/showFrequency && !topColumns &&/);
    expect(words).toMatch(/topColumns \? \(\s*<View style=\{styles\.topColumns\}>\s*\{topColumnKeys\.map/);
    expect(words).not.toContain('numColumns');
    expect(words).toContain("mode === 'unsaved' ? unsavedColumnList");
    expect(words).toContain('contentContainerStyle={[styles.list, unsaved && !inColumn && unsavedTable && styles.table');
    // Common and Missed's rows are worked out whenever their column shows, not only on their own tab
    // Common and Missed are worked out for the columns too, once they're drawn (LYR-176)
    expect(words).toContain("const commonDrawn = drawnViews.has('top:common') || drawnViews.has('top:columns');");
    expect(words).toContain("const missedDrawn = drawnViews.has('top:missed') || drawnViews.has('top:columns');");
  });

  it('shows Mark 100% and Ignore on hover on Unsaved rows (web), with tooltips, in place of the long press', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toMatch(/renderItem=\{unsaved\s*\? \(info\) => renderFrequencyItem\(info, !inColumn && unsavedTable, true, inColumn, unsavedFromBooks\)/);
    expect(words).toContain("const hoverable = !!hoverActions && Platform.OS === 'web'");
    expect(words).toContain('tip="Mark 100%" onPress={() => actions.mark100(item)}');
    expect(words).toContain('tip="Ignore" onPress={() => actions.ignore(item)}');
    expect(words).toContain('withTooltip(true, tip');
    // LYR-220: the buttons have a slot of their own beside "n songs · n lines" (hidden, not removed), so nothing moves
    expect(words).toMatch(/hoverActions: \{ width: ROW_ACTIONS_SLOT_WIDTH/);
    expect(words).toContain('<FrequencyHoverActions item={item}');
    expect(words).not.toContain('FrequencyTrailing');
    const row = read('src/components/HoldableRow.tsx');
    expect(row).toContain("addEventListener('mouseenter'");
    expect(row).toContain("addEventListener('mouseleave'");
    // The long-press sheet uses the same 100 badge
    expect(read('src/components/WordActionSheet.tsx')).toContain('<Mark100Icon');
  });

  it('puts the count on the word line on wide layouts, and the sort beside Not saved only in columns', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toContain('{countOnTop && trailing}');
    expect(words).toContain('{!countOnTop && trailing}');
    expect(words).toContain('renderFrequencyItem(info, false, false, topColumns, booksMode)');
    expect(words).toMatch(/topColumns \? <View style=\{styles\.topFiltersSort\}>/);
  });

  it('drops the Not saved line under Common rows: a word not saved yet already shows in white', () => {
    expect(read('src/screens/WordsScreen.tsx')).not.toContain('>Not saved</Text>');
  });

  it('reads Missed rows as "6 times · today", without "Wrong", since the tab or column says Missed', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).not.toContain('`Wrong ${');
    expect(words).toContain("wrong === 1 ? 'Once'");
  });

  it('shows IPA on Common rows: the saved word\'s, else the one Learn preloaded', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toContain('ipa={savedWord ? savedWord.pronunciation || undefined : getPreloadedIpa(item.language, item.word)}');
    expect(words).toMatch(/CommonRow[\s\S]*\{!!ipa && <Text style=\{styles\.frequencyIpa\}>\{formatIpa\(ipa, showIpaBrackets\)\}/);
  });

  it('resizes two neighbouring Top columns by dragging the line between them, never below the narrowest width', () => {
    const third = [...TOP_COLUMN_SHARES_DEFAULT];
    // 1200px list: dragging the first line 120px right gives Common 10% more and Seen 10% less
    const moved = resizeTopColumns(third, 0, 120, 1200);
    expect(moved[0]).toBeCloseTo(1 / 3 + 0.1);
    expect(moved[1]).toBeCloseTo(1 / 3 - 0.1);
    expect(moved[2]).toBeCloseTo(1 / 3);
    // Far past the edge: Seen stops at 190px
    const far = resizeTopColumns(third, 0, 2000, 1200);
    expect(far[1] * 1200).toBeCloseTo(190);
    expect(far[0] + far[1]).toBeCloseTo(2 / 3);
    // The second line moves Seen and Missed only
    const second = resizeTopColumns(third, 1, -60, 1200);
    expect(second[0]).toBeCloseTo(1 / 3);
    expect(second[2]).toBeCloseTo(1 / 3 + 0.05);
    expect(isTopColumnShares(far)).toBe(true);
    // Four columns keep their own widths
    expect(isTopColumnSharesOf(4)([0.25, 0.25, 0.25, 0.25])).toBe(true);
    expect(isTopColumnSharesOf(4)(far)).toBe(false);
    expect(resizeTopColumns([0.25, 0.25, 0.25, 0.25], 2, 100, 2000)[2]).toBeCloseTo(0.3);
  });

  it('keeps the column widths across reloads, and drops saved widths that don\'t fit three columns', () => {
    expect(isTopColumnShares([0.5, 0.25, 0.25])).toBe(true);
    expect(isTopColumnShares([0.5, 0.5])).toBe(false);
    expect(isTopColumnShares([0.5, 0.5, 0.5])).toBe(false);
    expect(isTopColumnShares([1, 0, 0])).toBe(false);
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toContain("'@lyricsionary_words_top_column_shares'");
    expect(words).toContain("'@lyricsionary_words_top_column_shares_4'");
    expect(words).toContain('<TopColumnDivider');
    expect(words).toContain('{ flex: topShares[i] }');
  });
});

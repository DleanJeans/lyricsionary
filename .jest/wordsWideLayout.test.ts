import { topShowsColumns, unsavedColumns, wordsListWidth, WORDS_LOOKUP_PANEL_WIDTH } from '../src/utils/topModes';

declare const require: (path: string) => any;
declare const __dirname: string;
const { readFileSync } = require('fs');
const { join } = require('path');
const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

describe('Words on wide screens: Top in three columns, Unsaved as a grid', () => {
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

  it('fits as many Unsaved cards across as the width allows, one on a phone, at most five', () => {
    expect(unsavedColumns(358)).toBe(1);
    expect(unsavedColumns(592)).toBe(2);
    expect(unsavedColumns(1188)).toBe(4);
    expect(unsavedColumns(3000)).toBe(5);
    expect(unsavedColumns(0)).toBe(1);
  });

  it('draws the three Top lists as columns, without the sub-tabs, and Unsaved with numColumns', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toMatch(/showFrequency && !topColumns &&/);
    expect(words).toMatch(/topColumns \? \(\s*<View style=\{styles\.topColumns\}>\s*\{TOP_MODES\.map/);
    expect(words).toMatch(/numColumns=\{unsaved && unsavedGridColumns > 1 \? unsavedGridColumns : undefined\}/);
    // Common and Missed's rows are worked out whenever their column shows, not only on their own tab
    expect(words).toContain("!(topColumns || topMode === 'common')");
    expect(words).toContain("!(topColumns || topMode === 'missed')");
  });

  it('shows Mark 100% and Ignore on hover on Unsaved rows (web), with tooltips, in place of the long press', () => {
    const words = read('src/screens/WordsScreen.tsx');
    expect(words).toMatch(/renderItem=\{unsaved \? \(info\) => renderFrequencyItem\(info, unsavedGridColumns > 1, true, unsavedGridColumns > 1\)/);
    expect(words).toContain("const hoverable = !!hoverActions && Platform.OS === 'web'");
    expect(words).toContain('tip="Mark 100%" onPress={() => actions.mark100(item)}');
    expect(words).toContain('tip="Ignore" onPress={() => actions.ignore(item)}');
    expect(words).toContain('withTooltip(true, tip');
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
    expect(words).toContain('renderFrequencyItem(info, false, false, topColumns)');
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
});

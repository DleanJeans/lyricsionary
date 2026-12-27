import AsyncStorage from '@react-native-async-storage/async-storage';
import { bookSettingsFromLearn, clampBookFontSize, nextAnnotationGap, readBookSettings, canJustify, justifiedWordGap } from '../src/utils/books/readSettings';
import { findInBook, findInChapter, matchParts, searchKey } from '../src/utils/books/search';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

const learn = {
  fontSize: 18,
  showEmoji: true,
  showMeaning: true,
  showIpa: false,
  showIpaBrackets: true,
  wideWordSpacing: false,
  annotationGap: 1.5,
  framePadding: 5,
  highlightNewWords: false,
  quietKnownWords: true,
  showMasteryLevelColors: true,
  autoPlayAudio: false,
};

// LYR-214: the Read screen's own settings, started from Learn's
describe('book reading settings', () => {
  it('start from Learn values with normal line spacing', () => {
    expect(bookSettingsFromLearn(learn)).toEqual({ ...learn, lineSpacing: 'normal', justifyText: false, blurTranslation: false, tapToHideMenus: true, hideButtonDelay: 1.5, splitRatio: 0.58, pageWidth: 'column', marginTop: 0, marginBottom: 80, marginLeft: 16, marginRight: 16, wordDetailsPlace: 'right', timerGoal: 0, timerWhenHidden: true, timerFace: 'clock', listenRate: 1, listenSpeeds: [0.6, 0.75, 0.9, 1, 1.2], listenPause: 0, listenVersion: false, listenNextChapter: true, keepPanel: false, font: '', fonts: [] });
    expect(readBookSettings(null, learn)).toEqual({ ...learn, lineSpacing: 'normal', justifyText: false, blurTranslation: false, tapToHideMenus: true, hideButtonDelay: 1.5, splitRatio: 0.58, pageWidth: 'column', marginTop: 0, marginBottom: 80, marginLeft: 16, marginRight: 16, wordDetailsPlace: 'right', timerGoal: 0, timerWhenHidden: true, timerFace: 'clock', listenRate: 1, listenSpeeds: [0.6, 0.75, 0.9, 1, 1.2], listenPause: 0, listenVersion: false, listenNextChapter: true, keepPanel: false, font: '', fonts: [] });
  });

  it('keep saved values and take Learn values for missing or broken ones', () => {
    const saved = JSON.stringify({ fontSize: 24, showMeaning: false, lineSpacing: 'roomy', showIpa: 'yes', annotationGap: 7 });
    const out = readBookSettings(saved, learn);
    expect(out.fontSize).toBe(24);
    expect(out.showMeaning).toBe(false);
    expect(out.lineSpacing).toBe('roomy');
    expect(out.showIpa).toBe(false); // wrong kind: Learn's
    expect(out.annotationGap).toBe(1.5); // not a step: Learn's
    expect(readBookSettings('{oops', learn).fontSize).toBe(18);
    expect(readBookSettings(JSON.stringify({ lineSpacing: 'huge', fontSize: 99 }), learn)).toMatchObject({ lineSpacing: 'normal', fontSize: 32 });
  });

  it('clamps text size and cycles the label gap like Learn', () => {
    expect(clampBookFontSize(8)).toBe(12);
    expect(clampBookFontSize(40)).toBe(32);
    expect([0, 1.5, 3, 6].map(nextAnnotationGap)).toEqual([1.5, 3, 6, 0]);
  });

  it('the store loads once from storage and saves changes apart from Learn', async () => {
    await AsyncStorage.setItem('@lyricsionary_book_settings', JSON.stringify({ fontSize: 22 }));
    const { useBookSettings, BOOK_SETTINGS_KEY } = await import('../src/store/useBookSettings');
    const { useStore } = await import('../src/store/useStore');
    await useBookSettings.getState().load();
    expect(useBookSettings.getState().fontSize).toBe(22);
    useBookSettings.getState().changeFontSize(2);
    useBookSettings.getState().toggle('showMeaning');
    expect(useBookSettings.getState().fontSize).toBe(24);
    expect(useStore.getState().fontSize).not.toBe(24);
    await new Promise((r) => setTimeout(r, 600));
    const stored = JSON.parse((await AsyncStorage.getItem(`${BOOK_SETTINGS_KEY}_device`)) ?? '{}');
    expect(stored.fontSize).toBe(24);
    expect(stored.showMeaning).toBe(!useStore.getState().showMeaning);
    expect(stored).not.toHaveProperty('loaded');
  });
});

describe('book search', () => {
  const chapters = [
    { title: 'I', paragraphs: [['Als Gregor Samsa erwachte.', 'Er war verwandelt.'], ['Kein Traum.']] },
    { title: 'II', paragraphs: [['Seit der Verwandlung   war alles anders.']] },
    { title: 'III', paragraphs: [['Nichts.']] },
  ];

  it('finds sentences in a chapter, case and spacing aside', () => {
    expect(searchKey('  Ver   wand ')).toBe('ver wand');
    expect(findInChapter(chapters[0].paragraphs, 'VERWAND', 0)).toEqual([{ chapter: 0, paragraph: 0, sentence: 1, text: 'Er war verwandelt.' }]);
    expect(findInChapter(chapters[1].paragraphs, 'verwandlung war', 1)).toHaveLength(1);
    expect(findInChapter(chapters[0].paragraphs, '   ')).toEqual([]);
  });

  it('finds them in the whole book, counting chapters, up to a limit', () => {
    const all = findInBook(chapters, 'verwand');
    expect(all.total).toBe(2);
    expect(all.chapters).toBe(2);
    expect(all.matches.map((m) => m.chapter)).toEqual([0, 1]);
    expect(findInBook(chapters, 'verwand', 1)).toMatchObject({ total: 2, matches: [{ chapter: 0 }] });
  });

  it('splits the whole sentence around the match, never cutting it', () => {
    expect(matchParts('Seit der Verwandlung war', 'verwand')).toEqual({ before: 'Seit der ', match: 'Verwand', after: 'lung war' });
    expect(matchParts('Nichts.', 'x')).toEqual({ before: 'Nichts.', match: '', after: '' });
  });
});

describe('Read screen header and Back (LYR-214)', async () => {
  const { titleFitsBeside, titleRoomBeside, readerBackStep } = await import('../src/utils/books/readerHeader');

  it('keeps a short title beside the pills and moves a long one to its own row', () => {
    const phone = titleRoomBeside(360 - 32, 3);
    expect(titleFitsBeside('Die Verwandlung', phone, 20)).toBe(true);
    // With the hide-menus pill too (4 pills), the title moves above the pills on a small phone
    expect(titleFitsBeside('Die Verwandlung', titleRoomBeside(360 - 32), 20)).toBe(false);
    expect(titleFitsBeside('Die Verwandlung', titleRoomBeside(600), 20)).toBe(true);
    // A word too wide for the room would be broken in the middle ("ess entiellement")
    expect(titleFitsBeside('Pourquoi nous sommes essentiellement bons', phone, 20, 1.3)).toBe(false);
    expect(titleFitsBeside('Pourquoi nous sommes essentiellement bons', titleRoomBeside(900), 20)).toBe(true);
    expect(titleFitsBeside('Anything', 0, 20)).toBe(false);
  });

  it('closes the topmost thing first, then goes back to Books', () => {
    const none = { settingsOpen: false, settingsClosing: false, selected: false, markMode: false, searchOpen: false };
    expect(readerBackStep({ ...none, settingsOpen: true, selected: true })).toBe('settings');
    expect(readerBackStep({ ...none, settingsOpen: true, settingsClosing: true, searchOpen: true })).toBe('search');
    expect(readerBackStep({ ...none, selected: true, markMode: true })).toBe('word');
    expect(readerBackStep({ ...none, markMode: true, searchOpen: true })).toBe('pick');
    expect(readerBackStep(none)).toBe('books');
    // Hidden menus (LYR-214) come back before pick or search is left, after the word sheet closes
    expect(readerBackStep({ ...none, uiHidden: true, markMode: true, searchOpen: true })).toBe('menus');
    expect(readerBackStep({ ...none, uiHidden: true, selected: true })).toBe('word');
  });

  it('hides the tab bar only on the Read screen while its menus are hidden', async () => {
    const { tabBarHiddenFor, useReadingFocus } = await import('../src/store/useReadingFocus');
    expect(tabBarHiddenFor('Read', true)).toBe(true);
    expect(tabBarHiddenFor('Read', false)).toBe(false);
    expect(tabBarHiddenFor('Words', true)).toBe(false);
    useReadingFocus.getState().setHidden(true);
    expect(useReadingFocus.getState().hidden).toBe(true);
    useReadingFocus.getState().setHidden(false);
  });
});

describe('versionTextStyle (LYR-246)', () => {
  it('matches the book text size and line height', async () => {
    const { versionTextStyle, LINE_HEIGHT_RATIO } = await import('../src/utils/books/readSettings');
    expect(versionTextStyle(20, 'roomy')).toEqual({ fontSize: 20, lineHeight: Math.round(20 * LINE_HEIGHT_RATIO.roomy) });
  });
});

describe('annotationExtra (LYR-246)', () => {
  it('grows with IPA and meaning above the words', async () => {
    const { annotationExtra, versionTextStyle } = await import('../src/utils/books/readSettings');
    expect(annotationExtra(false, false)).toBe(8);
    expect(annotationExtra(true, false)).toBe(8);
    expect(annotationExtra(true, true)).toBe(18);
    expect(versionTextStyle(20, 'normal', 18).lineHeight).toBe(50);
  });
});

// LYR-274: justify text
describe('justify text', () => {
  it('is off until turned on, and is saved', () => {
    expect(readBookSettings(null, learn).justifyText).toBe(false);
    expect(readBookSettings(JSON.stringify({ justifyText: true }), learn).justifyText).toBe(true);
  });

  it('leaves text written without spaces as it is', () => {
    expect(canJustify(['Ich—du und er.'])).toBe(true);
    expect(canJustify(['二人だけの空'])).toBe(false);
    expect(justifiedWordGap(20, true)).toBeGreaterThan(justifiedWordGap(20, false));
  });
});

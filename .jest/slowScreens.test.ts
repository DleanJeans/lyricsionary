import type { Song, WordEntry } from '../src/types';
import { ankiExportCounts, buildAnkiExport } from '../src/utils/ankiExport';
import { selectionChangedLines, type LineSelection } from '../src/utils/lineLookups';
import { textHasWord } from '../src/utils/textHasWord';
import { findSearchMatches, foldText, matchesSearch, searchRank } from '../src/utils/search';
import { hashText, localRecords, mergeRecord, planSync, recordHash } from '../src/services/sync/records';
import { lineProgressAt, playbackProgressAt, samePlayback } from '../src/utils/syncedLyrics';
import { rankSavedWords, sameRankedLyrics } from '../src/utils/wordFrequency';

declare const require: (id: string) => any;
const { readFileSync } = require('fs');
const read = (path: string): string => readFileSync(path, 'utf8');

// LYR-176: screens that drew themselves again, or did all their work again, when nothing they show changed

describe('screens left behind draw nothing (the focus hook drew the whole screen on leaving it)', () => {
  it.each([
    'src/screens/LearnScreen.tsx',
    'src/screens/WordLookupScreen.tsx',
    'src/screens/ReviewHistoryScreen.tsx',
    'src/screens/WebScreen.tsx',
    'src/hooks/useSpotifyLyricsSync.ts',
    'src/components/SpotifyNowPlaying.tsx',
  ])('%s has no useIsFocused', (path) => {
    expect(read(path)).not.toMatch(/useIsFocused/);
  });

  it('Settings reads the focus only in the small part that tells Storage it shows', () => {
    const src = read('src/screens/SettingsScreen.tsx');
    expect(src.match(/useIsFocused\(\)/g)).toHaveLength(1);
    expect(src).toMatch(/function ShownStatus[\s\S]*?useIsFocused\(\)[\s\S]*?export default function SettingsScreen/);
  });

  it('Learn keeps its words while another screen shows', () => {
    const src = read('src/screens/LearnScreen.tsx');
    expect(src).toMatch(/const storedWords = useStoreWhileShown\(\(s\) => \{\s*if \(!holdWords\.current \|\|/);
  });

  it.each([
    ['src/screens/ReviewHistoryScreen.tsx'],
    ['src/components/AnkiExport.tsx'],
    ['src/hooks/useStoreWhileShown.ts', 'useStoreWhileShown((state) => state.words)'],
    // Those counted from every word a moment after a change (LYR-513)
    ['src/components/SidebarStreaks.tsx', 'useWordsLater()'],
    ['src/components/WordOfTheDay.tsx', 'useWordsLater()'],
    ['src/components/QuickQuiz.tsx', 'useWordsLater()'],
    ['src/components/WordFrequency.tsx'],
  ])('%s reads the saved words only while it shows', (path, how = 'useStoreWhileShown((s) => s.words)') => {
    const src = read(path);
    expect(src).toContain(how);
    expect(src).not.toContain('useStore((s) => s.words)');
  });

  it('Songs keeps the quiz-locked song while hidden, and sorts and searches only when they change', () => {
    const src = read('src/screens/SongsScreen.tsx');
    expect(src).toContain('useQuizLockedSongWhileShown()');
    expect(src).toMatch(/const sortedSongs = useMemo\(/);
    expect(src).toMatch(/const filteredSongs = useMemo\(/);
    expect(src).toContain('useDeferredValue(searchQuery)');
  });

  it("Words' lists follow the search a moment behind the typing", () => {
    const src = read('src/screens/WordsScreen.tsx');
    expect(src).toContain('const listQuery = React.useDeferredValue(searchQuery);');
    expect(src).toContain('searchSavedWords(levelFilteredWords, listQuery)');
  });

  it("the sentences sheet draws only the sentences scrolled to", () => {
    expect(read('src/components/WordFrequency.tsx')).toMatch(/<PageList\s+data=\{sentences\}/);
  });
});

describe('Spotify in Learn draws Learn only when the playing line changes', () => {
  const playback = { isPlaying: true, progressMs: 10_000, readAt: 1_000, durationMs: 200_000, trackName: 'T', artists: 'A', trackUri: 'u', repeat: 'off' as const, contextType: null };

  it('moves the progress along while it plays', () => {
    expect(playbackProgressAt(playback, 3_000)).toBe(12_000);
    expect(playbackProgressAt({ ...playback, isPlaying: false }, 3_000)).toBe(10_000);
    // A clock read before the poll doesn't move it back
    expect(playbackProgressAt(playback, 500)).toBe(10_000);
  });

  it('a poll that only moved on as expected is the same playback', () => {
    expect(samePlayback(playback, { ...playback, progressMs: 11_500, readAt: 2_500 })).toBe(true);
    expect(samePlayback(playback, { ...playback, progressMs: 30_000, readAt: 2_500 })).toBe(false); // a seek
    expect(samePlayback(playback, { ...playback, isPlaying: false, progressMs: 11_500, readAt: 2_500 })).toBe(false);
    expect(samePlayback(playback, { ...playback, trackName: 'Other', progressMs: 11_500, readAt: 2_500 })).toBe(false);
    expect(samePlayback(playback, { ...playback, repeat: 'track', progressMs: 11_500, readAt: 2_500 })).toBe(false);
    expect(samePlayback(null, playback)).toBe(false);
    expect(samePlayback(null, null)).toBe(true);
  });

  it("works out how far through its line the song is", () => {
    const times = [0, 4_000, null, 8_000];
    expect(lineProgressAt(times, 1, 6_000)).toBe(0.5);
    expect(lineProgressAt(times, 1, 9_000)).toBe(1);
    expect(lineProgressAt(times, null, 6_000)).toBe(0);
    expect(lineProgressAt(times, 2, 6_000)).toBe(0);
  });

  it('the bar moves itself; the hook ticks only for this song with timed lines', () => {
    const hook = read('src/hooks/useSpotifyLyricsSync.ts');
    expect(hook).toContain('const ticking = active && isThisSong && times.length > 0 && !!playback?.isPlaying;');
    expect(hook).not.toMatch(/setInterval\(\(\) => setNow\(Date\.now\(\)\), TICK_MS\)/);
    expect(read('src/components/SpotifyBar.tsx')).toContain('progressAt={sync.lineProgressAt}');
  });
});

describe('a tap in Learn draws only the lines it shows on', () => {
  const lines = ['Je veux danser', 'Tu veux partir', 'On va rester', "J’ai vu la mer"];
  const textsOf = (i: number) => [lines[i]];
  const none: LineSelection = { word: null, lineIndex: null, occurrence: 1, loading: new Set() };

  it('tapping a word draws its line and the lines with the word in them', () => {
    const tapped = { ...none, word: 'veux', lineIndex: 0 };
    expect([...selectionChangedLines(none, tapped, lines.length, textsOf)].sort()).toEqual([0, 1]);
    // Another word: the old one's lines and the new one's
    const other = { ...none, word: 'rester', lineIndex: 2 };
    expect([...selectionChangedLines(tapped, other, lines.length, textsOf)].sort()).toEqual([0, 1, 2]);
  });

  it('the same word at another spot draws just the two lines', () => {
    const a = { ...none, word: 'veux', lineIndex: 0 };
    const b = { ...none, word: 'veux', lineIndex: 1 };
    expect([...selectionChangedLines(a, b, lines.length, textsOf)].sort()).toEqual([0, 1]);
    expect([...selectionChangedLines(a, { ...a, occurrence: 2 }, lines.length, textsOf)]).toEqual([0]);
  });

  it('a word is found however the line writes it', () => {
    expect(textHasWord("J’ai vu la mer", "j'ai")).toBe(true);
    expect(textHasWord('B-b-baby', 'baby')).toBe(true);
    expect(textHasWord('On va rester', 'veux')).toBe(false);
    expect(textHasWord('anything', '...')).toBe(false);
  });

  it('a lookup starting or ending draws its word’s line', () => {
    const loading = { ...none, loading: new Set(['2:1:rester']) };
    expect([...selectionChangedLines(none, loading, lines.length, textsOf)]).toEqual([2]);
    expect([...selectionChangedLines(loading, none, lines.length, textsOf)]).toEqual([2]);
    // A key with no line (null) draws nothing
    expect([...selectionChangedLines(none, { ...none, loading: new Set(['null:1:x']) }, lines.length, textsOf)]).toEqual([]);
  });

  it('Learn no longer draws every line for the tapped word, pick mode or the lookups', () => {
    const src = read('src/screens/LearnScreen.tsx');
    const drawAll = src.match(/const drawAllLines = useMemo\(\(\) => \(\{\}\), \[([^\]]*)\]\);/)?.[1] ?? '';
    expect(drawAll).toContain('showIpa');
    for (const dep of ['selectedWord', 'selectedLineIndex', 'selectedOccurrence', 'markMode', 'loadingWords']) expect(drawAll).not.toContain(dep);
  });
});

describe('searching folds each text once', () => {
  it('folds the same as before, ASCII or not', () => {
    expect(foldText('Mi Corazón')).toBe('mi corazon');
    expect(foldText('Straße')).toBe('strasse');
    expect(foldText('CŒUR')).toBe('coeur');
    expect(foldText('Plain ASCII')).toBe('plain ascii');
    expect(matchesSearch('Mi corazón', 'CORAZON')).toBe(true);
    expect(matchesSearch('Straße', 'strasse')).toBe(true);
    expect(matchesSearch('e', '"e"')).toBe(true);
    expect(searchRank('corazón', 'cora')).toBe(1);
    expect(findSearchMatches('Mi corazón', 'corazon')).toEqual([[3, 10]]);
  });
});

describe("Settings' Anki export counts without building the file", () => {
  const word = (over: Partial<WordEntry>): WordEntry => ({ id: 'w', word: 'vouloir', language: 'French', pronunciation: '', contexts: [], lastLookedUp: 0, ...over });
  const words = [
    word({ id: 'a', contexts: [{ context: 'Je veux', definition: 'to want' }] }),
    word({ id: 'b', word: 'sans' }),
    word({ id: 'c', word: 'Haus', language: 'German', masteryLevel: 'Known', contexts: [{ context: 'Mein Haus', definition: 'house' }] }),
  ];
  it.each([false, true])('the same counts as the file (reverse cards %s)', (reverse) => {
    const options = { languages: ['French', 'German'], levels: ['Seen' as const, 'Known' as const], reverse, lyricLine: true };
    const built = buildAnkiExport(words, options);
    expect(ankiExportCounts(words, options)).toEqual({ words: built.words, cards: built.cards });
  });
});

describe('cloud sync turns only changed songs and words into text', () => {
  const word = (id: string, extra: Partial<WordEntry> = {}): WordEntry => ({ id, word: id, language: 'German', pronunciation: '', contexts: [], lastLookedUp: 1, ...extra });
  const song = (id: string): Song => ({ id, songName: id, artistName: 'A', originalLyrics: 'la', translations: [], createdAt: 1, updatedAt: 1 });

  it("a record's kept hash is its text's", () => {
    const w = word('w');
    const [r] = localRecords([], [w], {});
    expect(r.data).toBe(JSON.stringify(w));
    expect(r.hash).toBe(hashText(r.data));
    expect(recordHash(r)).toBe(hashText(r.data));
    // A key's record has no kept hash
    expect(recordHash({ kind: 'key', id: 'k', data: 'x' })).toBe(hashText('x'));
  });

  it('a changed word (a new object) is turned into text again', () => {
    const w = word('w');
    localRecords([], [w], {});
    const marked = { ...w, masteryLevel: 'Known' as const };
    const [r] = localRecords([], [marked], {});
    expect(JSON.parse(r.data!).masteryLevel).toBe('Known');
    expect(r.hash).toBe(hashText(r.data));
  });

  it("a merged record doesn't carry the local text's hash", () => {
    const local = localRecords([], [word('w', { note: 'mine', lastLookedUp: 5 })], {})[0];
    const remote = { kind: 'word' as const, id: 'w', data: JSON.stringify(word('w', { note: 'theirs', lastLookedUp: 1, history: [{ at: 2, correct: true }] as WordEntry['history'] })) };
    const merged = mergeRecord(local, remote);
    expect(merged.data).not.toBe(local.data);
    expect(merged.hash).toBeUndefined();
  });

  it('nothing changed since the last sync sends nothing', () => {
    const local = localRecords([song('s')], [word('w')], {});
    const hashes = Object.fromEntries(local.map((r) => [`${r.kind}~${r.id}`, hashText(r.data)]));
    expect(planSync(localRecords([song('s')], [word('w')], {}), [], hashes).push).toEqual([]);
  });
});

describe('opening a song keeps the Top ranking', () => {
  const songs = [
    { id: 'a', originalLyrics: 'le chat\nle chien', originalLanguages: ['French'] },
    { id: 'b', originalLyrics: 'un chat', originalLanguages: ['French'] },
  ];
  it('a new list with the same lyrics ranks the same, without counting again', () => {
    const ignored = {};
    const first = rankSavedWords(songs, ignored, () => () => false);
    const opened = [{ ...songs[0], lastOpenedAt: 5 }, songs[1]];
    expect(sameRankedLyrics(songs, opened)).toBe(true);
    expect(rankSavedWords(opened, ignored, () => () => false)).toBe(first);
  });
  it('changed lyrics, languages or order rank again', () => {
    expect(sameRankedLyrics(songs, [{ ...songs[0], originalLyrics: 'le chat' }, songs[1]])).toBe(false);
    expect(sameRankedLyrics(songs, [{ ...songs[0], originalLanguages: ['Spanish'] }, songs[1]])).toBe(false);
    expect(sameRankedLyrics(songs, [songs[1], songs[0]])).toBe(false);
    expect(sameRankedLyrics(songs, [songs[0]])).toBe(false);
  });
});

describe('Words shows at once, then draws a view or Top list the first time it opens', () => {
  const src = read('src/screens/WordsScreen.tsx');
  it('shows a spinner for a view not drawn yet, and draws it a frame later', () => {
    expect(src).toContain("const viewKey = view === 'top' ? `top:${topColumns ? 'columns' : topMode}` : view;");
    expect(src).toMatch(/void afterPaint\(draw\);/);
    expect(src).toMatch(/\{!viewDrawn && \(\s*<View style=\{\[styles\.viewPane, styles\.viewLoading\]\}[^>]*>\s*<ActivityIndicator/);
    // No list is drawn in the tap's own go any more
    expect(src).not.toContain('openedViews.add(view)');
  });
  it('counts the songs a few at a time before Top or Unsaved draws', () => {
    expect(src).toMatch(/precountSongWords\(all\.slice\(next, next \+ 4\)\);/);
  });
  it("Common and Missed are worked out once drawn, not again on each switch", () => {
    expect(src).toContain("}, [commonDrawn, commonLang, listQuery, hiddenTopLevels, savedWordIndex, isListedKnown]);");
    expect(src).toContain('}, [missedDrawn, sourceWords, selectedLanguages, listQuery]);');
  });
});

describe('Songs out of sight keeps its cards while it counts the songs', () => {
  const src = read('src/screens/SongsScreen.tsx');
  it('draws the list again only while Songs shows (each few songs counted drew every card again)', () => {
    expect(src).toMatch(/songsShownRef\.current \|\| !heldListRef\.current \? \(\s*\(heldListRef\.current = \(\s*<HidingList/);
    expect(src).toMatch(/\) : \(\s*heldListRef\.current\s*\)\}/);
    expect(src).toContain("navigation.addListener('focus'");
  });
  it('keeps a few screens of cards mounted, not twenty', () => {
    expect(src).toContain('windowSize={7}');
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { WordEntry } from '../src/types';
import { flushPendingQuizSaves, pendingQuizSaves, saveAfterPaint } from '../src/utils/pendingQuizSaves';
import { gapLine, QUICK_QUIZ_TYPES, quickQuizHighlight, quickQuizItem, quickQuizSource, quickQuizSourceIcon, quickQuizTranslation, quickQuizWords, nextQuizLanguage, withAnswers, withGiven } from '../src/utils/quickQuiz';
import { dueWords } from '../src/utils/reviewQuiz';
import { answerChanges, dueTypes } from '../src/utils/wordQuiz';
import { holdReviewingWords, reviewingWords } from '../src/utils/reviewingWords';

// LYR-480: the sidebar's Quick quiz asks due words, picked from options only
const word = (text: string, definition: string, language = 'fr'): WordEntry => ({
  id: text,
  word: text,
  language,
  pronunciation: '',
  contexts: [{ context: `Je vois ${text}`, definition, songId: 's1' }],
  lastLookedUp: 0,
  savedAt: 0,
  audio: [],
});

const french = [word('porte', 'door'), word('chat', 'cat'), word('chien', 'dog'), word('pomme', 'apple')];
const all = [...french, word('Haus', 'house', 'de')];
const none = () => false;

describe('quick quiz', () => {
  it('groups the due words by language, without skipped words or excluded languages', () => {
    const byLanguage = quickQuizWords(all, Date.now(), (l) => l === 'de', new Set(['chat']));
    expect([...byLanguage.keys()]).toEqual(['fr']);
    expect(byLanguage.get('fr')!.map((w) => w.id)).toEqual(['porte', 'chien', 'pomme']);
  });

  it('asks only pick-from-options types', () => {
    for (let i = 0; i < 10; i++) {
      const item = quickQuizItem(french, all, [])!;
      expect(QUICK_QUIZ_TYPES).toContain(item.typeId);
      expect(item.typed).toBeFalsy();
      expect(item.quiz.options.length).toBeGreaterThan(1);
    }
  });

  it('asks nothing when there are too few words to pick from, rather than typing one', () => {
    const one = [word('porte', 'door')];
    expect(quickQuizItem(one, one, [])).toBeNull();
  });

  it("has the line's translation for any question type, in any language (LYR-526)", () => {
    const [porte] = french;
    const saved = { ...porte, contexts: [{ ...porte.contexts[0], translation: ' Tôi thấy cái cửa ' }] };
    const item = { ...quickQuizItem(french, all, [])!, entry: saved, line: 'Je vois porte', unsaved: undefined };
    expect(quickQuizTranslation(item, [])).toBe('Tôi thấy cái cửa');
    // The song's translation as it reads now wins over the copy saved with the word
    const song = { id: 's1', originalLyrics: 'Je vois porte', translations: [{ language: 'en', lyrics: 'I see a door' }] };
    expect(quickQuizTranslation(item, [song])).toBe('I see a door');
    expect(quickQuizTranslation({ ...item, unsaved: { songId: 's2', songName: 'x', translation: 'other', definition: 'door' } }, [])).toBe('other');
    expect(quickQuizTranslation({ ...item, line: undefined }, [song])).toBeUndefined();
  });

  it("names the line's song and artist, without giving the missing word away (LYR-631)", () => {
    const porte = { ...french[0], contexts: [{ context: 'Je vois porte', definition: 'door', songId: 's1' }] };
    const item = { ...quickQuizItem(french, all, [])!, entry: porte, line: 'Je vois porte', wordAt: { start: 8, end: 13 }, unsaved: undefined };
    const songs = [{ id: 's1', songName: 'La porte bleue', artistName: 'Zaz' }];
    expect(quickQuizSource(item, songs)).toBe('La porte bleue · Zaz');
    expect(quickQuizSource(item, songs, true)).toBe('La _____ bleue · Zaz');
    // Another song's line, not saved from it
    expect(quickQuizSource({ ...item, unsaved: { songId: 's2', songName: 'Chez moi', artistName: 'Camille', definition: 'door' } }, songs)).toBe('Chez moi · Camille');
    // A song no longer in the library keeps the name saved with the word, and a book line names the book
    const from = (context: object) => quickQuizSource({ ...item, entry: { ...porte, contexts: [{ context: 'Je vois porte', ...context }] } }, []);
    expect(from({ songId: 'gone', songName: 'Ancienne' })).toBe('Ancienne');
    expect(from({ bookId: 'b1', bookTitle: 'Le Petit Prince' })).toBe('Le Petit Prince');
    expect(from({})).toBeUndefined();
    expect(quickQuizSource({ ...item, line: undefined }, songs)).toBeUndefined();
  });

  it('puts a song, book or snippet icon before that name (LYR-631)', () => {
    const item = { ...quickQuizItem(french, all, [])!, entry: french[0], line: 'Je vois porte', unsaved: undefined };
    const from = (context: object) => quickQuizSourceIcon({ ...item, entry: { ...french[0], contexts: [{ context: 'Je vois porte', ...context }] } });
    expect(from({ songId: 's1' })).toBe('musical-note');
    expect(from({ bookId: 'b1' })).toBe('book');
    expect(from({ bookId: 'snippet-1' })).toBe('chatbubble-ellipses');
    // Another song's line, not saved from it
    expect(quickQuizSourceIcon({ ...item, unsaved: { songId: 's2', songName: 'Chez moi', definition: 'door' } })).toBe('musical-note');
  });

  it('moves Next word on to the next due language, going round (LYR-655)', () => {
    expect(nextQuizLanguage(['de', 'es', 'fr'], 'de')).toBe('es');
    expect(nextQuizLanguage(['de', 'es', 'fr'], 'fr')).toBe('de');
    expect(nextQuizLanguage(['fr'], 'fr')).toBe('fr');
    // The answered language has no more due words
    expect(nextQuizLanguage(['de', 'es'], 'fr')).toBe('de');
    expect(nextQuizLanguage([], 'fr')).toBeUndefined();
  });

  it('keeps the flag button beside Next word in the answered language (LYR-655)', () => {
    const source = readFileSync(join(__dirname, '../src/components/QuickQuiz.tsx'), 'utf8');
    expect(source).toContain('onPress={() => nextLanguage && choose(nextLanguage, true)}');
    expect(source).toContain('const stay = picked && nextLanguage !== language && byLanguage.has(language) ? language : undefined;');
    expect(source).toContain('onPress={() => choose(stay, true)}');
  });

  it('finds the word in the translation, to highlight it (LYR-526)', () => {
    const [porte] = french;
    const item = { ...quickQuizItem(french, all, [])!, entry: porte, line: 'Je vois porte', kind: 'lyric' as const, target: undefined, unsaved: undefined };
    const text = 'I see a door';
    expect(quickQuizHighlight(item, text)!.map(([a, b]) => text.slice(a, b))).toEqual(['door']);
    expect(quickQuizHighlight(item, 'nothing alike')).toBeNull();
  });

  it('blanks every whole-word copy of the word', () => {
    expect(gapLine('Zimmer, mein Zimmer (Zimmerei)', { start: 0, end: 6 })).toBe('_____, mein _____ (Zimmerei)');
  });

  it('holds the words a review is asking until it lets go, unless a later question took over', () => {
    const first = holdReviewingWords(['a']);
    const second = holdReviewingWords(['b']);
    first();
    expect(reviewingWords()).toEqual(['b']);
    second();
    expect(reviewingWords()).toEqual([]);
  });
});

// LYR-513: an answer shows and leaves the due words before it's saved and every word is counted again
describe('answers on their way', () => {
  const now = Date.now();
  const answeredAs = (w: WordEntry, typeId = 'meaning') => ({ ...w, ...answerChanges(w, 'meaning', true, now, 1, false, typeId, w.contexts[0].definition) });

  it('takes the answered word off its list at once, and keeps the map when none are on their way', () => {
    const counted = quickQuizWords(all, now, none);
    expect(withAnswers(counted, new Map(), now)).toBe(counted);
    const [porte] = french;
    const given = withGiven(new Map(), porte, answeredAs(porte));
    const shown = withAnswers(counted, given, now);
    // Asked Meaning, it can still be picked for another skill only if the counted words would say so too
    const saved = all.map((w) => (w === porte ? given.get(w)! : w));
    expect(shown.get('fr')!.map((w) => w.id)).toEqual(quickQuizWords(saved, now, none).get('fr')!.map((w) => w.id));
    expect(shown.get('fr')).not.toContain(porte);
    expect(shown.get('de')).toBe(counted.get('de'));
    // Once the saved words are counted, they're used as they are
    const caughtUp = quickQuizWords(saved, now, none);
    expect(withAnswers(caughtUp, given, now)).toBe(caughtUp);
  });

  it('drops a language whose last due word was just answered', () => {
    const haus = all[4];
    const cooling = { ...answeredAs(haus), quiz: { ...answeredAs(haus).quiz!, skillAt: { meaning: now, listening: now, writing: now, speaking: now } } };
    expect([...withAnswers(quickQuizWords(all, now, none), withGiven(new Map(), haus, cooling), now).keys()]).toEqual(['fr']);
  });

  it('keeps only the last answers', () => {
    let given = withGiven(new Map(), french[0], french[0]);
    for (let i = 0; i < 12; i++) given = withGiven(given, word(`w${i}`, `m${i}`), french[1]);
    expect(given.size).toBe(10);
    expect(given.has(french[0])).toBe(false);
  });

  it('finds the same words as before when every word is checked anew', () => {
    const phrase = word('petit chat', 'little cat');
    const words = [...all, phrase];
    // chat is asked as part of its phrase; checked twice, kept answers give the same
    for (let i = 0; i < 2; i++) expect(quickQuizWords(words, now, none).get('fr')!.map((w) => w.id)).toEqual(['porte', 'chien', 'pomme', 'petit chat']);
    expect(quickQuizWords(words, now, none).get('fr')!.map((w) => w.id)).toEqual(dueWords(words, now, words).filter((w) => w.language === 'fr').map((w) => w.id));
  });

  it('a word that can be asked stays so until it is answered, so it is not checked again each minute (LYR-520)', () => {
    const askable = (w: WordEntry, at: number) => dueTypes(w, at).some((t) => QUICK_QUIZ_TYPES.includes(t.id));
    const types = ['meaning', 'lyric', 'lyric-blind', 'meaning-listen', 'lyric-listen', 'meaning-typed', 'speak'];
    let asked = 0;
    for (let i = 0; i < 300; i++) {
      let w = word(`w${i}`, `m${i}`);
      let at = now;
      for (let k = 0; k < i % 14; k++) {
        at += ((i * 7 + k * 13) % 50) * 3_600_000;
        w = { ...w, ...answerChanges(w, k % 2 ? 'lyric' : 'meaning', (i + k) % 5 > 0, at, 1, (i * k) % 7 === 1, types[(i + k * 3) % types.length], w.contexts[0].definition) };
      }
      let was = false;
      for (const hours of [0, 0.1, 1, 3, 8, 13, 24, 30, 72, 400, 3000]) {
        const can = askable(w, at + hours * 3_600_000);
        if (was) expect(can).toBe(true);
        if (can && !was) asked++;
        was = can;
      }
    }
    expect(asked).toBeGreaterThan(100);
  });

  it('looks for due words again only while the sidebar shows', () => {
    const source = readFileSync(join(__dirname, '../src/components/QuickQuiz.tsx'), 'utf8');
    expect(source).toContain('const hidden = useContext(StoreHiddenContext);');
    expect(source).toMatch(/if \(hidden\) return;/);
    expect(source).not.toContain('setInterval(() => setNow');
  });

  it('saves once, after the result is drawn or sooner when the app is left', async () => {
    let saves = 0;
    saveAfterPaint(() => void saves++);
    expect(saves).toBe(0);
    await flushPendingQuizSaves();
    expect(saves).toBe(1);
    await new Promise((r) => setTimeout(r, 80));
    expect(saves).toBe(1);
    saveAfterPaint(() => void saves++);
    await new Promise((r) => setTimeout(r, 80));
    expect(saves).toBe(2);
    expect(pendingQuizSaves.size).toBe(0);
  });

  it("doesn't draw every line of Learn, or every card in Words, for one answer", () => {
    const read = (path: string) => readFileSync(join(__dirname, '../src', path), 'utf8');
    // A new footer each time Learn is drawn isn't passed on to its lines, which compare what they get
    expect(read('components/LearnLyricsView.tsx')).toMatch(/<MemoLyricsLine\s+\{\.\.\.props\}[^>]*footer=\{undefined\}/s);
    expect(read('components/CompoundSplitEditor.tsx')).toContain('enabled ? s.words : null');
    // The screen under the phone's open sidebar waits for it to close
    expect(read('navigation/AppNavigator.tsx')).toContain("useDeferredValue(!isWide && status === 'open')");
  });
});

describe('the sidebar shows before the first question is made (LYR-534)', () => {
  const source = readFileSync(join(__dirname, '../src/components/QuickQuiz.tsx'), 'utf8');

  it('counts no words and makes no question until its skeleton is on screen', () => {
    expect(source).toContain('if (!ready) return NONE_DUE;');
    expect(source).toContain('if (!ready || folded || (current && entry)) return;');
    expect(source).toContain('const ready = useReadyToCount();');
  });

  it('shows a timed skeleton meanwhile', () => {
    expect(source).toContain('ready ? body() : <QuizSkeleton />');
    expect(source).toContain("? null : 'Quick quiz')");
  });
});

import type { WordEntry } from '../src/types';
import { bestMeaningFor, contextForTranslation, meaningMatchScore } from '../src/utils/meaningInTranslation';
import { buildReviewItems, editedMeaning } from '../src/utils/reviewQuiz';
import { lineContext } from '../src/utils/lineQuiz';

// um saved with 4 meanings: the quiz on "Ich schau mich einmal um" ("I look around for a moment")
// should ask "around", not "at" saved first
const LINE = 'Ich schau mich einmal um';
const EN = 'I look around for a moment';
const ctx = (definition: string, context: string, songId: string) => ({ context, definition, songId });
const um = (first: { context: string; songId: string }): WordEntry => ({
  id: 'um',
  word: 'um',
  language: 'de',
  pronunciation: '',
  lastLookedUp: 0,
  contexts: [
    ctx('at', first.context, first.songId),
    ctx('away', 'Die Zeit ist um', 'x1'),
    ctx('to', 'Um zu leben', 'x2'),
    ctx('around', 'Dreh dich um', 'x3'),
  ],
});
const others = ['Haus', 'Hund', 'Katze', 'Baum', 'Tisch'].map((w, i): WordEntry => ({
  id: `o${i}`,
  word: w,
  language: 'de',
  pronunciation: '',
  lastLookedUp: 0,
  contexts: [{ context: '', definition: `meaning ${i}` }],
}));
const song = (id: string, lyrics: string, english: string) => ({
  id,
  songName: id,
  originalLyrics: lyrics,
  originalLanguages: ['de'],
  translations: [{ language: 'English', lyrics: english }],
});

describe('the meaning a quiz asks for fits the line', () => {
  it('scores real words over small ones', () => {
    expect(meaningMatchScore('around', EN)).toBe(3);
    expect(meaningMatchScore('at', EN)).toBe(1);
    expect(meaningMatchScore('at', 'look at me')).toBe(2);
    expect(meaningMatchScore('away', EN)).toBe(0);
    expect(bestMeaningFor(um({ context: '', songId: 'x0' }).contexts, EN)?.definition).toBe('around');
  });

  it('picks another saved meaning only when it fits better than the saved one', () => {
    const contexts = um({ context: LINE, songId: 's1' }).contexts;
    expect(contextForTranslation(contexts, contexts[0], EN)?.definition).toBe('around');
    // A saved "at" that is there word for word stays
    expect(contextForTranslation(contexts, contexts[0], 'I look at you')?.definition).toBe('at');
    expect(contextForTranslation(contexts, contexts[0], undefined)?.definition).toBe('at');
  });

  it('asks "around" for a saved line whose saved meaning is "at"', () => {
    const entry = um({ context: LINE, songId: 's1' });
    const songs = [song('s1', LINE, EN)];
    const [item] = buildReviewItems([entry], [entry, ...others], () => 0, new Map(), songs, { id: 'meaning', way: 'meaning', kind: 'meaning' } as any);
    expect(item.line).toBe(LINE);
    expect(item.target?.answer).toBe('around');
    // The answered card doesn't turn it back into "at"
    expect(editedMeaning(item, [entry, ...others])).toBeUndefined();
  });

  it('asks "around" for a line from a song the word was not saved from', () => {
    const entry = um({ context: 'Schau mich an', songId: 's9' });
    const songs = [song('s1', LINE, EN)];
    // The other song's line is added last, so a random pick near 1 takes it
    const [item] = buildReviewItems([entry], [entry, ...others], () => 0.99, new Map(), songs, { id: 'meaning', way: 'meaning', kind: 'meaning' } as any);
    expect(item.line).toBe(LINE);
    expect(item.unsaved?.definition).toBe('around');
    expect(item?.target?.answer).toBe('around');
    expect(item && editedMeaning(item, [entry, ...others])).toBeUndefined();
  });

  // LYR-414
  it('reads a "to the" again when its type is set to or from verb', () => {
    const saved = (partOfSpeech?: 'verb') => ({ ...um({ context: LINE, songId: 's1' }), contexts: [{ ...ctx('to the', LINE, 's1'), partOfSpeech }] });
    const asked = (partOfSpeech?: 'verb') => ({ entry: saved(partOfSpeech), line: LINE, target: { entry: saved(partOfSpeech), answer: 'to the', partOfSpeech } }) as any;
    expect(editedMeaning(asked(), [saved()])).toBeUndefined();
    expect(editedMeaning(asked(), [saved('verb')])).toBe('the');
    expect(editedMeaning(asked('verb'), [saved()])).toBe('to the');
  });

  it("Learn's Quiz mode uses the meaning the line's translation shows", () => {
    const entry = um({ context: 'Schau mich an', songId: 's1' });
    expect(lineContext(entry, 's1', LINE, EN)?.definition).toBe('around');
    expect(lineContext(entry, 's1', LINE)?.definition).toBe('at');
  });
});

import type { WordEntry } from '../src/types';
import { pickLineQuiz } from '../src/utils/lineQuiz';
import { buildReviewItems, rebuildReviewQuiz } from '../src/utils/reviewQuiz';
import { buildLyricQuiz, buildMeaningQuiz } from '../src/utils/wordQuiz';

let nextId = 0;
const word = (text: string, definition: string, pronunciation: string, extra: Partial<WordEntry> = {}): WordEntry => ({
  id: String(++nextId),
  word: text,
  language: 'fr',
  pronunciation,
  contexts: [{ context: '', definition, songId: 's1' }],
  lastLookedUp: 0,
  ...extra,
});

const abimee = word('abîmée', 'damaged', '/a.bi.me/');
const abimer = word('abîmer', 'to ruin', '[a.bi.me]');
const abime = word('abîmé', 'spoiled', '/abime/, /a.bim/');
const others = [word('arriver', 'to arrive', '/a.ʁi.ve/'), word('chat', 'cat', '/ʃa/'), word('chien', 'dog', '/ʃjɛ̃/'), word('soleil', 'sun', '/sɔ.lɛj/')];
const all = [abimee, abimer, abime, ...others];
const target = { entry: abimee, answer: 'damaged' };

describe('listening quiz options', () => {
  it("leaves out words that sound like the one heard", () => {
    for (let i = 0; i < 20; i++) {
      const { options } = buildLyricQuiz({ entry: abimee, answer: abimee.word, byEar: true }, all)!;
      expect(options).toContain('abîmée');
      expect(options).not.toContain('abîmer');
      expect(options).not.toContain('abîmé');
      expect(buildMeaningQuiz({ ...target, byEar: true }, all)!.options).not.toContain('to ruin');
    }
  });

  it('keeps them when the word is read, not heard', () => {
    expect(buildLyricQuiz({ entry: abimee, answer: abimee.word }, all)!.options).toEqual(expect.arrayContaining(['abîmer', 'abîmé']));
  });

  it('offers only one of two wrong words that sound the same', () => {
    for (let i = 0; i < 20; i++) {
      const { options } = buildLyricQuiz({ entry: others[0], answer: 'arriver', byEar: true }, all)!;
      expect(options.filter((o) => o.startsWith('abîm')).length).toBeLessThanOrEqual(1);
    }
  });

  it('tells long from short vowels and stress apart, but not notation', () => {
    const stadt = word('Stadt', 'city', '/ʃtat/', { language: 'de' });
    const german = [stadt, word('Staat', 'state', '/ʃtaːt/', { language: 'de' }), word('statt', 'instead', '[ˈʃtat]', { language: 'de' })];
    const { options } = buildLyricQuiz({ entry: stadt, answer: 'Stadt', byEar: true }, [...german, word('Hund', 'dog', '/hʊnt/', { language: 'de' })])!;
    expect(options).toContain('Staat');
    expect(options).not.toContain('statt');
  });

  it('applies to Review and Learn line quizzes, also when built again', () => {
    const audio = [{ title: 'a.ogg', url: 'https://x/a.ogg', label: '' }];
    const ticked = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { correct: true, at: Date.now() - 2 * 86_400_000 }]));
    const heard: WordEntry = { ...abimee, audio, contexts: [{ context: 'abîmée', definition: 'damaged', songId: 's1' }] };
    const words = [heard, abimer, abime, ...others];
    for (const [done, typeId] of [
      [['meaning', 'lyric', 'lyric-blind', 'meaning-ipa', 'lyric-ipa'], 'meaning-listen'],
      [['meaning', 'lyric', 'lyric-blind', 'meaning-ipa', 'lyric-ipa', 'meaning-listen'], 'lyric-listen'],
    ] as const) {
      const [item] = buildReviewItems([{ ...heard, quizTypes: ticked(...done) }], words);
      expect(item).toMatchObject({ typeId, listen: true });
      for (const quiz of [item.quiz, rebuildReviewQuiz(item, words)]) expect(quiz.options.join()).not.toMatch(/to ruin|spoiled|abîmer|abîmé(,|$)/);
    }
    const line = pickLineQuiz({ line: 'abîmée', lineIndex: 0, songId: 's1', findEntry: () => heard, words, random: () => 0.5, now: Date.now() })!;
    if (line.mode === 'listen') expect(line.quiz!.options.join()).not.toMatch(/to ruin|spoiled|abîmer|abîmé/);
  });
});

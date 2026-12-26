import type { WordEntry } from '../src/types';
import { carryFromLevel } from '../src/utils/skills';
import type { PartOfSpeech } from '../src/utils/partOfSpeech';
import { buildLyricQuiz, checkTypedAnswer, compareMostMissed, dueLabel, isTricky, nextDueAt, buildMeaningQuiz, isCoolingDown, ipaSimilarity, lookAlikeScore, meaningsOverlap, QUIZ_RULES, quizKindFor, recordAnswer } from '../src/utils/wordQuiz';

const DAY = 24 * 60 * 60 * 1000;
const start = new Date(2026, 9, 25, 12).getTime();

let nextId = 0;
const word = (text: string, definition: string, partOfSpeech?: PartOfSpeech, songId = 'other', language = 'de'): WordEntry => ({
  id: String(++nextId),
  word: text,
  language,
  pronunciation: '',
  contexts: [{ context: '', definition, partOfSpeech, songId }],
  lastLookedUp: 0,
});

// Always takes the first option, so shuffles keep their order
const noShuffle = () => 0.999;

describe('recordAnswer', () => {
  it('makes a Seen word Recognized after 3 correct meaning answers in a row, the same day', () => {
    let state = recordAnswer('Seen', undefined, 'meaning', true, start);
    expect(state).toMatchObject({ masteryLevel: 'Seen', quiz: { streak: 1, correct: 1 } });
    state = recordAnswer(state.masteryLevel, state.quiz, 'meaning', true, start + 1000);
    state = recordAnswer(state.masteryLevel, state.quiz, 'meaning', true, start + 2000);
    expect(state).toMatchObject({ masteryLevel: 'Recognized', quiz: { streak: 0, correct: 3 } });
  });

  it('starts the streak again after a wrong answer, without lowering the level', () => {
    let state = recordAnswer('Seen', undefined, 'meaning', true, start);
    state = recordAnswer(state.masteryLevel, state.quiz, 'meaning', false, start);
    expect(state).toMatchObject({ masteryLevel: 'Seen', quiz: { streak: 0, correct: 1, wrong: 1 } });
    expect(recordAnswer('Recalled', { streak: 0, correct: 5, wrong: 0 }, 'lyric', false, start).masteryLevel).toBe('Recalled');
  });

  it('makes a Recognized word Recalled after 3 correct lyric answers on different days', () => {
    let state = recordAnswer('Recognized', undefined, 'lyric', true, start);
    state = recordAnswer(state.masteryLevel, state.quiz, 'lyric', true, start + 60_000);
    expect(state.quiz.streak).toBe(1);
    state = recordAnswer(state.masteryLevel, state.quiz, 'lyric', true, start + DAY);
    expect(state).toMatchObject({ masteryLevel: 'Recognized', quiz: { streak: 2 } });
    state = recordAnswer(state.masteryLevel, state.quiz, 'lyric', true, start + 2 * DAY);
    expect(state).toMatchObject({ masteryLevel: 'Recalled', quiz: { streak: 0 } });
  });

  it('makes a Recalled word Known when it is right after 14 days without a quiz', () => {
    const recalled = recordAnswer('Recalled', undefined, 'lyric', true, start);
    expect(recordAnswer('Recalled', recalled.quiz, 'lyric', true, start + 13 * DAY).masteryLevel).toBe('Recalled');
    expect(recordAnswer('Recalled', recalled.quiz, 'lyric', true, start + QUIZ_RULES.knownAfterDays * DAY).masteryLevel).toBe('Known');
  });

  it("doesn't count a quiz meant for another level", () => {
    expect(recordAnswer('Recognized', undefined, 'meaning', true, start)).toMatchObject({ masteryLevel: 'Recognized', quiz: { streak: 0 } });
  });
});

describe('quizKindFor', () => {
  it('asks Seen words their meaning and Recognized or Recalled words for the lyric', () => {
    expect(quizKindFor(undefined)).toBe('meaning');
    expect(quizKindFor('Seen')).toBe('meaning');
    expect(quizKindFor('Recognized')).toBe('lyric');
    expect(quizKindFor('Recalled')).toBe('lyric');
    expect(quizKindFor('Known')).toBeNull();
  });
});

describe('meaningsOverlap', () => {
  it('compares content words only', () => {
    expect(meaningsOverlap('heart', 'my heart')).toBe(true);
    expect(meaningsOverlap('to go', 'to run')).toBe(false);
  });
});

describe('buildMeaningQuiz', () => {
  const herz = word('Herz', 'heart', 'noun', 'song');

  it('offers definitions of the same type of word first', () => {
    const words = [herz, word('laufen', 'to run', 'verb'), word('Liebe', 'love', 'noun'), word('Nacht', 'night', 'noun'), word('gehen', 'to go', 'verb'), word('Stern', 'star', 'noun')];
    const quiz = buildMeaningQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', songId: 'song' }, words, noShuffle)!;
    expect(quiz.options).toHaveLength(4);
    expect(quiz.options[quiz.answerIndex]).toBe('heart');
    expect([...quiz.options].sort()).toEqual(['heart', 'love', 'night', 'star']);
  });

  it('prefers words from the same song', () => {
    const words = [herz, word('Liebe', 'love', 'noun'), word('Nacht', 'night', 'noun', 'song'), word('Stern', 'star', 'noun'), word('Mond', 'moon', 'noun'), word('Tag', 'day', 'noun', 'song')];
    const quiz = buildMeaningQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', songId: 'song' }, words, noShuffle)!;
    expect(quiz.options).toEqual(expect.arrayContaining(['night', 'day']));
  });

  it('leaves out meanings that would also be right, other languages and excluded words', () => {
    const words = [herz, word('Herzchen', 'little heart', 'noun'), word('cœur', 'love', 'noun', 'other', 'fr'), word('Liebe', 'love', 'noun'), word('Brief', 'letter', 'noun'), word('Stern', 'star', 'noun')];
    const quiz = buildMeaningQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', excludeWords: ['brief'] }, words, noShuffle)!;
    expect([...quiz.options].sort()).toEqual(['heart', 'love', 'star']);
  });

  it('is null with fewer than 2 wrong options', () => {
    expect(buildMeaningQuiz({ entry: herz, answer: 'heart' }, [herz, word('Liebe', 'love')])).toBeNull();
  });

  it('shows verbs without their "to"', () => {
    const nehmen = word('nehmen', 'to take', 'verb', 'song');
    const words = [nehmen, word('laufen', 'to run; to flow', 'verb'), word('gehen', 'to go', 'verb'), word('geben', 'to give', 'verb'), word('Herz', 'heart', 'noun')];
    const quiz = buildMeaningQuiz({ entry: nehmen, answer: 'to take', partOfSpeech: 'verb' }, words, noShuffle)!;
    expect(quiz.options[quiz.answerIndex]).toBe('take');
    expect(quiz.options).toEqual(expect.arrayContaining(['run; flow', 'go', 'give']));
  });

  // LYR-414: iusques picked as "to the" with no type was asked as "the"
  it('keeps the "to" of a meaning that has no type or another one', () => {
    const iusques = word('iusques', 'to the');
    const words = [iusques, word('teste', 'head', 'noun'), word('avec', 'with', 'preposition'), word('luy', 'him', 'pronoun')];
    for (const partOfSpeech of [undefined, 'preposition'] as const) {
      const quiz = buildMeaningQuiz({ entry: iusques, answer: 'to the', partOfSpeech }, words, noShuffle)!;
      expect(quiz.options[quiz.answerIndex]).toBe('to the');
    }
  });

  it('gives a meaning once, with and without its "to"', () => {
    const nehmen = word('nehmen', 'to take', 'verb');
    const words = [nehmen, word('gehen', 'to go', 'verb'), word('fahren', 'to go'), word('Herz', 'heart', 'noun'), word('Hund', 'dog', 'noun')];
    const quiz = buildMeaningQuiz({ entry: nehmen, answer: 'to take', partOfSpeech: 'verb' }, words, noShuffle)!;
    expect(quiz.options.filter((o) => /\bgo\b/.test(o))).toHaveLength(1);
  });
});

describe('isCoolingDown', () => {
  it('waits a few hours after any answer before asking the word again', () => {
    const wrong = recordAnswer('Seen', undefined, 'meaning', false, start).quiz;
    expect(isCoolingDown(wrong, start + QUIZ_RULES.cooldownMs - 1)).toBe(true);
    expect(isCoolingDown(wrong, start + QUIZ_RULES.cooldownMs)).toBe(false);
    expect(isCoolingDown(undefined, start)).toBe(false);
  });
});

describe('lookAlikeScore', () => {
  it('scores the same word count, starting letter, rhyme and length', () => {
    expect(lookAlikeScore('to run', 'to go')).toBe(3); // count, length
    expect(lookAlikeScore('luck', 'love')).toBe(4); // count, start, length
    expect(lookAlikeScore('Schmerz', 'Herz')).toBe(4); // count, rhyme, length
    expect(lookAlikeScore('to leave behind', 'love')).toBe(1); // start, ignoring "to"
    expect(lookAlikeScore('a very long explanation', 'sun')).toBe(0);
  });
});

describe('option priority', () => {
  it('puts the same word type before options that only look alike', () => {
    const herz = word('Herz', 'heart', 'noun', 'song');
    const words = [
      herz,
      word('Schmerz', 'pain', 'noun'),
      word('Nacht', 'night', 'noun'),
      word('Licht', 'light', 'noun'),
      word('März', 'March', 'other', 'song'),
    ];
    const quiz = buildLyricQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', songId: 'song' }, words, noShuffle)!;
    expect([...quiz.options].sort()).toEqual(['Herz', 'Licht', 'Nacht', 'Schmerz']);
  });

  it('prefers meanings that look like the answer among the same type', () => {
    const lieben = word('lieben', 'to love', 'verb');
    const words = [
      lieben,
      word('laufen', 'to run', 'verb'),
      word('lachen', 'to laugh', 'verb'),
      word('warten', 'to wait for someone patiently', 'verb'),
      word('gehen', 'to go', 'verb'),
    ];
    const quiz = buildMeaningQuiz({ entry: lieben, answer: 'to love', partOfSpeech: 'verb' }, words, noShuffle)!;
    expect([...quiz.options].sort()).toEqual(['go', 'laugh', 'love', 'run']);
  });
});

describe('buildLyricQuiz', () => {
  it('prefers words from the same song among equally good options', () => {
    const herz = word('Herz', 'heart', 'noun', 'song');
    const words = [herz, word('Liebe', 'love', 'noun'), word('Nacht', 'night', 'noun', 'song'), word('laufen', 'to run', 'verb', 'song'), word('Stern', 'star', 'noun'), word('Mond', 'moon', 'noun', 'song')];
    const quiz = buildLyricQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', songId: 'song' }, words, noShuffle)!;
    expect(quiz.options[quiz.answerIndex]).toBe('Herz');
    expect([...quiz.options].sort()).toEqual(['Herz', 'Liebe', 'Mond', 'Nacht']);
  });

  it('in German, offers only words capitalized like the answer', () => {
    const laufen = word('laufen', 'to run', 'verb', 'song');
    const words = [laufen, word('Herz', 'heart', 'noun', 'song'), word('Nacht', 'night', 'noun', 'song'), word('gehen', 'to go', 'verb'), word('schön', 'beautiful', 'adjective')];
    const quiz = buildLyricQuiz({ entry: laufen, answer: 'to run', partOfSpeech: 'verb', songId: 'song' }, words, noShuffle)!;
    expect([...quiz.options].sort()).toEqual(['gehen', 'laufen', 'schön']);
    // Not enough nouns to choose from
    const herz = words[1];
    expect(buildLyricQuiz({ entry: herz, answer: 'heart', songId: 'song' }, [...words, word('Liebe', 'love', 'noun', 'x', 'en')])).toBeNull();
  });

  it('mixes capitalized and lowercase words in other languages', () => {
    const amour = word('amour', 'love', 'noun', 'song', 'French');
    const words = [amour, word('Paris', 'Paris', 'noun', 'song', 'French'), word('nuit', 'night', 'noun', 'song', 'French'), word('Marie', 'Mary', 'noun', 'song', 'French')];
    expect([...buildLyricQuiz({ entry: amour, answer: 'love', songId: 'song' }, words, noShuffle)!.options].sort()).toEqual(['Marie', 'Paris', 'amour', 'nuit']);
  });
});

describe('checkTypedAnswer', () => {
  it('ignores case, spaces and edge punctuation', () => {
    expect(checkTypedAnswer('  Corazón! ', 'corazón')).toBe('right');
    expect(checkTypedAnswer('hôm  qua', 'hôm qua')).toBe('right');
    expect(checkTypedAnswer('l’amour', "l'amour")).toBe('right');
  });

  it('counts a word with the wrong accents, and says so', () => {
    expect(checkTypedAnswer('corazon', 'corazón')).toBe('accents');
    expect(checkTypedAnswer('coeur', 'cœur')).toBe('accents');
    expect(checkTypedAnswer('хорошо', 'хорошо́')).toBe('right');
  });

  it("doesn't fold kana or Hangul", () => {
    expect(checkTypedAnswer('か', 'が')).toBe('wrong');
    expect(checkTypedAnswer('너', '너')).toBe('right');
  });

  it('is wrong for another word or nothing', () => {
    expect(checkTypedAnswer('amor', 'amour')).toBe('wrong');
    expect(checkTypedAnswer(' ', 'amour')).toBe('wrong');
  });
});

describe('isTricky', () => {
  it('keeps a word answered wrong for a week', () => {
    const wrong = recordAnswer('Seen', undefined, 'meaning', false, start).quiz;
    expect(isTricky(wrong, start + DAY)).toBe(true);
    expect(isTricky(wrong, start + 8 * DAY)).toBe(true); // still its last answer
    const fixed = recordAnswer('Seen', wrong, 'meaning', true, start + DAY).quiz;
    expect(isTricky(fixed, start + 2 * DAY)).toBe(true);
    expect(isTricky(fixed, start + 8 * DAY)).toBe(false);
  });

  it('is never tricky without a wrong answer', () => {
    expect(isTricky(undefined, start)).toBe(false);
    expect(isTricky(recordAnswer('Seen', undefined, 'meaning', true, start).quiz, start)).toBe(false);
  });

  it('reads words answered before lastWrongAt was kept by their last answer', () => {
    expect(isTricky({ streak: 0, correct: 1, wrong: 1, lastAnsweredAt: 5, lastCorrectAt: 2 }, start)).toBe(true);
    expect(isTricky({ streak: 1, correct: 1, wrong: 1, lastAnsweredAt: 5, lastCorrectAt: 5 }, start)).toBe(false);
  });
});

describe('compareMostMissed', () => {
  const q = (correct: number, wrong: number) => ({ streak: 0, correct, wrong });
  it('puts more wrong answers first, then the larger share of them', () => {
    const sorted = [q(5, 0), q(1, 1), q(0, 2), q(3, 1), q(2, 2), q(0, 1), q(6, 4), undefined].sort(compareMostMissed);
    expect(sorted).toEqual([q(6, 4), q(0, 2), q(2, 2), q(0, 1), q(1, 1), q(3, 1), q(5, 0), undefined]);
  });
});

describe('nextDueAt and dueLabel', () => {
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const now = new Date(2026, 9, 31, 15).getTime();
  const fresh = (extra: Partial<WordEntry> = {}): WordEntry => ({ ...word('Herz', 'heart'), ...extra });
  it('is now for a due word and null for one at 100% with no refresh', () => {
    expect(nextDueAt(fresh(), now)).toBe(now);
    expect(nextDueAt(fresh({ skillCarry: carryFromLevel('Known') }), now)).toBeNull();
  });
  it('waits out the cooldown after an answer', () => {
    const at = nextDueAt(fresh({ quiz: { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: now - hour } }), now);
    expect(at).toBe(now + 3 * hour);
    expect(dueLabel(at!, now)).toBe('Next quiz in 3 hours');
  });
  it('waits for the refresh of a word at 100%', () => {
    const at = nextDueAt(fresh({ quiz: { streak: 0, correct: 1, wrong: 0 }, skillCarry: carryFromLevel('Known'), refresh: { step: 0, next: now + 12 * day } }), now);
    expect(dueLabel(at!, now)).toBe('Next quiz in 12 days');
    expect(dueLabel(now + day, now)).toBe('Next quiz tomorrow');
    expect(dueLabel(now, now)).toBe('Due for a quiz now');
  });
});

describe('words answered right earlier today', () => {
  const rightAt = (entry: WordEntry, at: number): WordEntry => ({ ...entry, quiz: { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: at, lastCorrectAt: at } });
  const herz = word('Herz', 'heart', 'noun', 'song');

  it('are not wrong options while others are left', () => {
    const words = [
      herz,
      rightAt(word('Liebe', 'love', 'noun', 'song'), start - 60_000),
      rightAt(word('Schmerz', 'pain', 'noun', 'song'), start - 60_000),
      word('Nacht', 'night', 'verb'),
      word('Stern', 'star', 'adjective'),
      word('Mond', 'moon', 'other'),
    ];
    const meaning = buildMeaningQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', songId: 'song' }, words, noShuffle, start)!;
    expect([...meaning.options].sort()).toEqual(['heart', 'moon', 'night', 'star']);
    const lyric = buildLyricQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun', songId: 'song' }, words, noShuffle, start)!;
    expect([...lyric.options].sort()).toEqual(['Herz', 'Mond', 'Nacht', 'Stern']);
  });

  it('fill the options up when there are too few others', () => {
    const words = [herz, rightAt(word('Liebe', 'love', 'noun'), start - 60_000), word('Nacht', 'night', 'noun'), word('Stern', 'star', 'noun')];
    const quiz = buildMeaningQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun' }, words, noShuffle, start)!;
    expect([...quiz.options].sort()).toEqual(['heart', 'love', 'night', 'star']);
  });

  it('are options again the next day', () => {
    const words = [herz, rightAt(word('Liebe', 'love', 'noun'), start - DAY), word('Nacht', 'night', 'verb'), word('Stern', 'star', 'verb'), word('Mond', 'moon', 'verb')];
    const quiz = buildMeaningQuiz({ entry: herz, answer: 'heart', partOfSpeech: 'noun' }, words, noShuffle, start)!;
    expect(quiz.options).toContain('love');
  });
});

describe('recordAnswer with hints', () => {
  it('never levels a word up on a hinted answer, even one that would have', () => {
    const quiz = { streak: 1.5, correct: 1, wrong: 0 };
    expect(recordAnswer('Seen', quiz, 'meaning', true, 1e12, 0.5, true).masteryLevel).toBe('Seen');
    expect(recordAnswer('Seen', quiz, 'meaning', true, 1e12, 1, false).masteryLevel).toBe('Recognized');
  });
  it('does not make a Recalled word Known', () => {
    const quiz = { streak: 0, correct: 3, wrong: 0, lastAnsweredAt: 0 };
    expect(recordAnswer('Recalled', quiz, 'lyric', true, 30 * 86400000, 0.5, true).masteryLevel).toBe('Recalled');
  });
});

describe('similar-sounding wrong options', () => {
  const withIpa = (text: string, ipa: string) => ({ ...word(text, `${text.toLowerCase()}ish`, 'noun'), pronunciation: ipa });

  it('scores identical IPA 1, ignoring slashes, stress and length marks, and unrelated IPA low', () => {
    expect(ipaSimilarity('/ˈhaʊs/', '[haʊs]')).toBe(1);
    expect(ipaSimilarity('/ˈhaʊs/', '/ˈmaʊs/')).toBeGreaterThan(0.5);
    expect(ipaSimilarity('/haʊs/', '/ʃtʁaːsə/')).toBeLessThan(0.3);
    expect(ipaSimilarity('', '/haʊs/')).toBe(0);
  });

  it('picks the lyric options that sound closest to the answer', () => {
    const answer = withIpa('Haus', '/haʊs/');
    const quiz = buildLyricQuiz(
      { entry: answer, answer: 'house', partOfSpeech: 'noun' },
      [answer, withIpa('Maus', '/maʊs/'), withIpa('Laus', '/laʊs/'), withIpa('Strasse', '/ʃtʁaːsə/'), withIpa('Kind', '/kɪnt/'), withIpa('Raus', '/ʁaʊs/')],
      noShuffle
    );
    expect(quiz?.options).toEqual(expect.arrayContaining(['Maus', 'Laus']));
    expect(quiz?.options).not.toContain('Strasse');
  });

  it('picks the meanings of words that sound closest in a meaning quiz', () => {
    const answer = withIpa('Haus', '/haʊs/');
    const quiz = buildMeaningQuiz(
      { entry: answer, answer: 'house', partOfSpeech: 'noun' },
      [answer, withIpa('Maus', '/maʊs/'), withIpa('Laus', '/laʊs/'), withIpa('Strasse', '/ʃtʁaːsə/'), withIpa('Kind', '/kɪnt/'), withIpa('Raus', '/ʁaʊs/')],
      noShuffle
    );
    expect(quiz?.options).toEqual(expect.arrayContaining(['mausish', 'lausish']));
    expect(quiz?.options).not.toContain('strasseish');
  });
});

import { accentPoints as accentPointsFor } from '../src/utils/wordQuiz';

describe('accent slips', () => {
  it('flags é vs e as accents, not right', () => {
    expect(checkTypedAnswer('ete', 'été')).toBe('accents');
    expect(checkTypedAnswer('été', 'été')).toBe('right');
  });
  it('is worth half the points, at least a half', () => {
    expect(accentPointsFor(1)).toBe(0.5);
    expect(accentPointsFor(2)).toBe(1);
    expect(accentPointsFor(4)).toBe(2);
  });
});

describe('buildMeaningQuiz with Wiktionary meanings', () => {
  it('never offers a meaning Wiktionary also lists for the word as a wrong answer', async () => {
    const { seedWiktionaryDefinitions } = await import('../src/utils/wiktionary');
    seedWiktionaryDefinitions('oublier', 'fr', [
      { partOfSpeech: 'verb', text: 'to forget' },
      { partOfSpeech: 'verb', text: 'to neglect' },
    ]);
    const target = word('oublier', 'to lose', 'verb', 's1', 'fr');
    const others = [
      word('a', 'to slip', 'verb', 's1', 'fr'),
      word('b', 'to forget', 'verb', 's1', 'fr'),
      word('c', 'broken', 'adjective', 's1', 'fr'),
      word('d', 'to neglect', 'verb', 's1', 'fr'),
      word('e', 'to break', 'verb', 's1', 'fr'),
    ];
    const quiz = buildMeaningQuiz({ entry: target, answer: 'to lose', partOfSpeech: 'verb' }, [target, ...others]);
    expect(quiz).not.toBeNull();
    expect(quiz!.options).not.toContain('forget');
    expect(quiz!.options).not.toContain('neglect');
    expect(quiz!.options).toContain('lose');
  });
});

describe('isContractionPair (LYR-138)', () => {
  it('spots a word and its contraction', async () => {
    const { isContractionPair } = await import('../src/utils/wordQuiz');
    expect(isContractionPair("b'soin", 'besoin')).toBe(true);
    expect(isContractionPair('besoin', "b'soin")).toBe(true);
    expect(isContractionPair("un'", 'una')).toBe(true);
    expect(isContractionPair("un'", 'un')).toBe(true);
    expect(isContractionPair("l'", 'una')).toBe(false);
    expect(isContractionPair("j'ai", 'jamais')).toBe(false);
    expect(isContractionPair('refrain', 'besoin')).toBe(false);
  });
});

describe('German ss and ß spellings in Pick 4 (LYR-397)', () => {
  const others = [word('weiss', 'white'), word('werde', 'become'), word('scheiß', 'shit'), word('gehe', 'go')];

  it('never offers the answer in its other spelling', () => {
    for (const [answer, other] of [['weiß', 'weiss'], ['weiss', 'weiß']]) {
      const target = word(answer, 'know');
      const pool = [target, ...others.filter((w) => w.word !== 'weiss'), word(other, 'white')];
      for (let i = 0; i < 20; i++) {
        const quiz = buildLyricQuiz({ entry: target, answer: 'know' }, pool)!;
        expect(quiz.options).toContain(answer);
        expect(quiz.options).not.toContain(other);
        expect(quiz.options).toHaveLength(4);
      }
    }
  });

  it('never offers two spellings of one word as wrong options', () => {
    const target = word('denke', 'think');
    for (let i = 0; i < 20; i++) {
      const { options } = buildLyricQuiz({ entry: target, answer: 'think' }, [target, word('weiß', 'know'), ...others])!;
      expect(options.filter((o) => o === 'weiß' || o === 'weiss').length).toBeLessThanOrEqual(1);
    }
  });

  it('leaves the other spelling’s meaning out of the meaning quiz', () => {
    const target = word('weiß', 'know');
    const quiz = buildMeaningQuiz({ entry: target, answer: 'know' }, [target, ...others])!;
    expect(quiz.options).not.toContain('white');
  });
});

import { carryFromLevel } from '../src/utils/skills';
import type { WordEntry } from '../src/types';
import { fallbackForSpeaking, pauseSpeakingQuizzes, launchReviewWords, buildLaunchReview, buildReviewItems, dueWords, findWordInLine, lineWords, otherSongLines, pickReviewItems, rebuildReviewQuiz, reviewWays } from '../src/utils/reviewQuiz';
import { isDue } from '../src/utils/wordQuiz';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = new Date(2026, 9, 31, 12).getTime();
const today = '2026-10-31';

let nextId = 0;
const word = (text: string, definition: string, extra: Partial<WordEntry> = {}, line = ''): WordEntry => ({
  id: String(++nextId),
  word: text,
  language: 'fr',
  pronunciation: '',
  contexts: [{ context: line, definition, songId: 's1', translation: line ? `translated ${text}` : undefined }],
  lastLookedUp: 0,
  ...extra,
});


const ticked = (...ids: string[]): Partial<WordEntry> => ({ quizTypes: Object.fromEntries(ids.map((id) => [id, { correct: true, at: now - 2 * DAY }])) });

describe('isDue', () => {
  const entry = (extra: Partial<WordEntry> = {}) => word('amour', 'love', extra, 'Mon amour');
  it('is due for a new word, and not for one at 100% before its refresh', () => {
    expect(isDue(entry(), now)).toBe(true);
    const known = entry({ quiz: { streak: 0, correct: 1, wrong: 0 }, skillCarry: carryFromLevel('Known'), refresh: { step: 0, next: now + DAY } });
    expect(isDue(known, now)).toBe(false);
    expect(isDue(known, now + 2 * DAY)).toBe(true);
  });

  it('waits out the cooldown', () => {
    expect(isDue(entry({ quiz: { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: now - HOUR } }), now)).toBe(false);
    expect(isDue(entry({ quiz: { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: now - 5 * HOUR } }), now)).toBe(true);
  });
});

describe('findWordInLine', () => {
  it('finds a whole word, ignoring case', () => {
    expect(findWordInLine('Mon amour, amoureux', 'amour')).toEqual({ start: 4, end: 9 });
    expect(findWordInLine('amoureux', 'amour')).toBeNull();
    expect(findWordInLine("L'amour", 'amour')).toEqual({ start: 2, end: 7 });
  });

  it('finds a word written without spaces', () => {
    expect(findWordInLine('君の名前を', '名前')).toEqual({ start: 2, end: 4 });
  });
});

describe('buildReviewItems', () => {
  const others = [word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house')];

  it('asks a new word its meaning, then blanks it out of its line once that is ticked off', () => {
    const fresh = word('amour', 'love', {}, 'Mon amour');
    const next = word('cœur', 'heart', ticked('meaning'), 'Mon cœur bat');
    const items = buildReviewItems([fresh, next], [fresh, next, ...others]);
    expect(items.map((i) => [i.entry.word, i.typeId])).toEqual([['amour', 'meaning'], ['cœur', 'lyric']]);
    expect(items[1]).toMatchObject({ kind: 'lyric', line: 'Mon cœur bat', wordAt: { start: 4, end: 8 }, hint: 'translated cœur' });
    expect(items[1].quiz.options).toContain('cœur');
  });

  it('leaves out a word with no meaning, and types one with too few other words to pick from', () => {
    const blank = word('rien', '');
    const lonely = { ...word('hola', 'hello'), language: 'es' };
    expect(buildReviewItems([blank, lonely], [blank, lonely, ...others]).map((i) => [i.entry.word, i.typeId])).toEqual([['hola', 'meaning-typed']]);
  });

  it('only picks due words', () => {
    const known = word('oui', 'yes', { skillCarry: carryFromLevel('Known') });
    expect(dueWords([known, ...others], now)).toEqual(others);
  });
});

describe('lineWords', () => {
  it('splits at apostrophes too', () => {
    expect(lineWords("Je veux de l'amour, de la joie")).toEqual(['Je', 'veux', 'de', 'l', 'amour', 'de', 'la', 'joie']);
  });
});

describe('pickReviewItems', () => {
  it('takes the first ones and shuffles them', () => {
    const items = ['a', 'b', 'c', 'd'].map((w) => ({ entry: word(w, w) }) as unknown as import('../src/utils/reviewQuiz').ReviewItem);
    const picked = pickReviewItems(items, 3, () => 0);
    expect(picked.map((i) => i.entry.word).sort()).toEqual(['a', 'b', 'c']);
    expect(picked.map((i) => i.entry.word)).not.toEqual(['a', 'b', 'c']);
  });
});

describe('listening quiz', () => {
  const others = [word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house')];
  const audio = [{ title: 'Fr-cœur.ogg', url: 'https://x/Fr-cœur.ogg', label: '' }];

  it("asks a word's meaning from its recording once Meaning's other easy types are ticked off", () => {
    const heard = word('cœur', 'heart', { audio, ...ticked('meaning', 'lyric', 'lyric-blind') }, 'Mon cœur bat');
    const item = buildReviewItems([heard], [heard, ...others])[0];
    expect(item).toMatchObject({ typeId: 'meaning-listen', kind: 'meaning', listen: true });
  });

  it('types what is heard for the hard Listening type', () => {
    const heard = word('cœur', 'heart', { audio, ...ticked('meaning', 'lyric', 'lyric-blind', 'meaning-listen', 'lyric-listen') }, 'Mon cœur bat');
    const item = buildReviewItems([heard], [heard, ...others])[0];
    expect(item).toMatchObject({ typeId: 'lyric-listen-typed', listen: true, typed: true });
  });
});

describe('IPA quiz', () => {
  const others = [word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house')];
  const meaningDone = ticked('meaning', 'lyric', 'lyric-blind', 'meaning-ipa');

  it('spells a word from its IPA, without its slashes, once Writing is unlocked', () => {
    const w = word('cœur', 'heart', { pronunciation: '/kœʁ/', ...meaningDone, ...{ quizTypes: { ...meaningDone.quizTypes, 'lyric-typed': { correct: true, at: now - 2 * DAY } } } }, 'Mon cœur bat');
    const item = buildReviewItems([w], [w, ...others])[0];
    expect(item).toMatchObject({ typeId: 'lyric-ipa', ipa: 'kœʁ', listen: false });
  });

  it("can have a word's meaning picked from its IPA", () => {
    const w = word('cœur', 'heart', { pronunciation: '/kœʁ/', ...ticked('meaning', 'lyric', 'lyric-blind') }, 'Mon cœur bat');
    const item = buildReviewItems([w], [w, ...others])[0];
    expect(item).toMatchObject({ typeId: 'meaning-ipa', kind: 'meaning', ipa: 'kœʁ' });
    expect(item.quiz.options).toContain('heart');
  });

  it('spells a word even with too few other words for options', () => {
    const quizTypes = { ...meaningDone.quizTypes, 'lyric-typed': { correct: true, at: now - 2 * DAY } };
    const alone = word('cœur', 'heart', { pronunciation: 'kœʁ', quizTypes }, 'Mon cœur bat');
    expect(buildReviewItems([alone], [alone], () => 0)[0].ipa).toBe('kœʁ');
  });
});

describe('quiz types by skill', () => {
  const others = [word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house')];

  it('asks a word the next type its skills need, and asks a type answered wrong again', () => {
    const wrong = word('un', 'one', { quizTypes: { meaning: { correct: false, at: now - 2 * DAY } } }, 'le un ici');
    expect(buildReviewItems([wrong], [wrong, ...others])[0].typeId).toBe('meaning');
  });

  it('asks Type the word first among the hard Writing types', () => {
    const quizTypes = Object.fromEntries(['meaning', 'lyric', 'lyric-blind', 'lyric-typed'].map((id) => [id, { correct: true, at: now - 2 * DAY }]));
    const w = word('un', 'one', { quizTypes }, 'le un ici');
    // No IPA, so Meaning is full without Meaning from IPA, and Writing's next one is hard
    expect(buildReviewItems([w], [w, ...others])[0]).toMatchObject({ typeId: 'meaning-typed', typed: true, way: 'word' });
  });
});

describe('buildLaunchReview', () => {
  const inSong = (text: string, songId: string): WordEntry => {
    const entry = word(text, `${text}ish`);
    return { ...entry, contexts: entry.contexts!.map((c) => ({ ...c, songId })) };
  };
  const songs = [
    { id: 'old', lastOpenedAt: 1 },
    { id: 'last', lastOpenedAt: 3 },
    { id: 'archived', lastOpenedAt: 4, archivedAt: 4 },
    { id: 'middle', lastOpenedAt: 2 },
  ];

  it('shares the review between the 3 last-opened songs after a long absence', () => {
    const words = [
      ...Array.from({ length: 4 }, (_, i) => inSong(`last${i}`, 'last')),
      ...Array.from({ length: 3 }, (_, i) => inSong(`archived${i}`, 'archived')),
      ...Array.from({ length: 4 }, (_, i) => inSong(`middle${i}`, 'middle')),
      ...Array.from({ length: 4 }, (_, i) => inSong(`old${i}`, 'old')),
    ];
    const picked = buildLaunchReview(songs, words, now, 10).map((item) => item.entry.word);
    expect(picked).toHaveLength(10);
    expect(picked.filter((w) => w.startsWith('last'))).toHaveLength(4);
    expect(picked.filter((w) => w.startsWith('middle'))).toHaveLength(3);
    expect(picked.filter((w) => w.startsWith('old'))).toHaveLength(3);
    expect(picked.some((w) => w.startsWith('archived'))).toBe(false);
  });

  it('lists as many due words as the cap allows, so skipped quizzes cannot leave a picked count short', () => {
    const words = Array.from({ length: 50 }, (_, i) => inSong(`w${i}`, 'last'));
    expect(launchReviewWords(songs, words, now, 20)).toHaveLength(20);
    expect(launchReviewWords(songs, words, now, 300)).toHaveLength(50);
  });

  it('tops up with due words in no listed song, never ones from archived songs', () => {
    const words = [
      inSong('last0', 'last'),
      ...Array.from({ length: 3 }, (_, i) => inSong(`gone${i}`, 'deleted-song')),
      ...Array.from({ length: 3 }, (_, i) => inSong(`archived${i}`, 'archived')),
    ];
    const picked = buildLaunchReview(songs, words, now, 10).map((item) => item.entry.word);
    expect(picked.sort()).toEqual(['gone0', 'gone1', 'gone2', 'last0']);
  });

  it('draws from every song opened in the last 7 days, then tops up from older ones', () => {
    const day = 24 * 60 * 60 * 1000;
    const recent = [
      { id: 'a', lastOpenedAt: now - day },
      { id: 'b', lastOpenedAt: now - 2 * day },
      { id: 'c', lastOpenedAt: now - 3 * day },
      { id: 'd', lastOpenedAt: now - 4 * day },
      { id: 'older', lastOpenedAt: now - 30 * day },
    ];
    const words = ['a', 'b', 'c', 'd', 'older'].flatMap((id) => Array.from({ length: 4 }, (_, i) => inSong(`${id}${i}`, id)));
    const picked = buildLaunchReview(recent, words, now, 10).map((item) => item.entry.word);
    expect(picked).toHaveLength(10);
    // 4 recent songs give 2 each in 2 rounds of 4, then the last 2 slots come round again
    expect(picked.filter((w) => w.startsWith('older'))).toHaveLength(0);
    for (const id of ['a', 'b', 'c', 'd']) expect(picked.filter((w) => w.startsWith(id)).length).toBeGreaterThanOrEqual(2);
  });

  it('skips to an older song when the last one has nothing due, and is empty when none has', () => {
    const known = { ...inSong('known', 'last'), skillCarry: carryFromLevel('Known') };
    const words = [known, ...Array.from({ length: 4 }, (_, i) => inSong(`old${i}`, 'old'))];
    expect(buildLaunchReview(songs, words, now, 10).map((item) => item.entry.word).sort()).toEqual([
      'old0',
      'old1',
      'old2',
      'old3',
    ]);
    expect(buildLaunchReview(songs, [known], now, 10)).toEqual([]);
  });
});

describe('rebuildReviewQuiz', () => {
  const meanings: Record<string, string> = { amour: 'love', nuit: 'night', ciel: 'sky', mer: 'sea', jour: 'day' };
  const make = (names: string[]) => names.map((w) => word(w, meanings[w]));
  const rightNow = (entry: WordEntry): WordEntry => ({ ...entry, quiz: { streak: 1, correct: 1, wrong: 0, lastAnsweredAt: now, lastCorrectAt: now } });

  it('leaves out a word answered right earlier in the session, when there are enough others', () => {
    const words = make(['amour', 'nuit', 'ciel', 'mer', 'jour']);
    const [item] = buildReviewItems([words[0]], words, () => 0.5);
    // One of the session's first quiz's wrong options is then answered right in its own quiz
    const used = item.quiz.options.find((o) => o !== 'love')!;
    const answered = words.map((w) => (meanings[w.word] === used ? rightNow(w) : w));
    const rebuilt = rebuildReviewQuiz(item, answered, () => 0.5, now + HOUR);
    expect(rebuilt.options).toHaveLength(4);
    expect(rebuilt.options).not.toContain(used);
    expect(rebuilt.options[rebuilt.answerIndex]).toBe('love');
  });

  it('keeps the quiz it has when no new one can be made', () => {
    const words = make(['amour', 'nuit', 'ciel']);
    const [item] = buildReviewItems([words[0]], words);
    expect(rebuildReviewQuiz(item, [words[0]])).toBe(item.quiz);
  });
});

describe('lines from other songs', () => {
  const song = (id: string, lyrics: string, extra = {}) => ({
    id,
    songName: `Song ${id}`,
    artistName: `Artist ${id}`,
    originalLyrics: lyrics,
    originalLanguages: ['fr'],
    // amour is love in the translation, so a line asking for the meaning "love" fits it
    translations: [{ language: 'English', lyrics: lyrics.split('\n').map((l) => `EN ${l.replace(/amour/g, 'love')}`).join('\n') }],
    ...extra,
  });
  const others = ['chat', 'chien', 'maison', 'arbre'].map((w) => word(w, `meaning of ${w}`));

  it('finds the word in songs it was not saved from, skipping archived ones and other languages', () => {
    const amour = word('amour', 'love', {}, "Mon amour");
    const songs = [
      song('s1', 'Mon amour\nAutre amour'),
      song('s2', "C'est l'amour\nRien"),
      song('s3', 'Mon amour', {}),
      song('s4', 'Notre amour', { archivedAt: 1 }),
      song('s5', 'amour toujours', { originalLanguages: ['de'] }),
    ];
    expect(otherSongLines(amour, songs).map((l) => [l.song.id, l.line])).toEqual([['s2', "C'est l'amour"]]);
  });

  it('skips lines of a song in several languages that are in another language than the word', () => {
    const pt = (w: string) => word(w, `meaning of ${w}`, { language: 'pt' });
    const fr = (w: string) => word(w, `meaning of ${w}`, { language: 'fr' });
    const de = word('de', 'of', { language: 'pt' }, 'Saudade de ti');
    const words = [de, pt('amor'), pt('coração'), fr('de'), fr('vie'), fr('rose')];
    const songs = [song('s2', 'O amor de coração\nLa vie de rose', { originalLanguages: ['pt', 'fr'] })];
    expect(otherSongLines(de, songs, words).map((l) => l.line)).toEqual(['O amor de coração']);
    // A French word finds the French line of the same song
    const frDe = words[3];
    expect(otherSongLines(frDe, songs, words).map((l) => l.line)).toEqual(['La vie de rose']);
    // A line set to French from its hold dialog is French whatever its words are saved in
    const set = [song('s2', 'O amor de coração', { originalLanguages: ['pt', 'fr'], lineLanguages: { 'O amor de coração': 'fr' } })];
    expect(otherSongLines(de, set, words)).toEqual([]);
  });

  it('does not ask a saved line that is in another language than the word', () => {
    const de = word('de', 'of', { language: 'pt', masteryLevel: 'Recognized' }, 'La vie de rose');
    const words = [de, ...['amor', 'coração', 'saudade', 'mar'].map((w) => word(w, `meaning of ${w}`, { language: 'pt' })), word('vie', 'life'), word('rose', 'pink')];
    const songs = [song('s1', 'O amor de coração\nLa vie de rose', { originalLanguages: ['pt', 'fr'] })];
    const [item] = buildReviewItems([de], words, () => 0, new Map(), songs);
    expect(item.line).not.toBe('La vie de rose');
  });

  it('asks a line from another song, with that song and its translation', () => {
    const amour = word('amour', 'love', ticked('meaning'), 'Mon amour');
    const songs = [song('s1', 'Mon amour'), song('s2', "C'est l'amour")];
    // The second song, then its only line
    const [item] = buildReviewItems([amour], [amour, ...others], () => 0.99, new Map(), songs);
    expect(item.line).toBe("C'est l'amour");
    expect(item.wordAt).toEqual({ start: 8, end: 13 });
    expect(item.unsaved).toMatchObject({ songId: 's2', songName: 'Song s2', artistName: 'Artist s2', translation: "EN C'est l'love", definition: 'love' });
    expect(item.target?.songId).toBe('s2');
  });

  it('keeps asking the saved line when no other song has the word', () => {
    const amour = word('amour', 'love', {}, 'Mon amour');
    const [item] = buildReviewItems([amour], [amour, ...others], () => 0.99, new Map(), [song('s1', 'Mon amour')]);
    expect(item.line).toBe('Mon amour');
    expect(item.unsaved).toBeUndefined();
  });

  it("does not show a line whose translation has none of the word's saved meaning", () => {
    // kiffes saved as "smoke hashish" from a line where it means "be into"
    const kiffes = word('kiffes', 'smoke hashish', {}, 'La meuf que tu kiffes');
    const songs = [song('s1', 'La meuf que tu kiffes', { translations: [{ language: 'English', lyrics: "The girl you're into" }] })];
    // Still asked, since it counts as due, but with no line (LYR-198: 20 due gave 18 quizzes)
    const items = buildReviewItems([kiffes], [kiffes, ...others], () => 0, new Map(), songs);
    expect(items).toHaveLength(1);
    expect(items[0].line).toBeUndefined();
    expect(items[0].wordAt).toBeUndefined();
    // The same line is asked when the meaning is in its translation
    const fits = word('kiffes', 'like, be into', {}, 'La meuf que tu kiffes');
    expect(buildReviewItems([fits], [fits, ...others], () => 0, new Map(), songs)[0]?.line).toBe('La meuf que tu kiffes');
    // A translation in another language than English can't be checked, so the line is still asked
    const fr = [song('s1', 'La meuf que tu kiffes', { translations: [{ language: 'Spanish', lyrics: 'La chica que te gusta' }] })];
    expect(buildReviewItems([kiffes], [kiffes, ...others], () => 0, new Map(), fr)[0]?.line).toBe('La meuf que tu kiffes');
  });
});

describe('speaking quiz way', () => {
  const has = { hasQuiz: true, hasLine: true, hasAudio: false, hasIpa: false };
  it('is offered only where speech can be recognized', () => {
    expect(reviewWays('meaning', has)).toEqual(['meaning']);
    expect(reviewWays('lyric', { ...has, canSpeak: true })).toEqual(['lyric', 'speak']);
  });
});

describe('fallbackForSpeaking', () => {
  it('asks a quiz type not done yet, not a speaking one, instead of Pick the meaning', () => {
    const w = word('amour', 'love', ticked('meaning'), 'Mon amour');
    const others = [word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house'), word('coeur', 'heart')];
    const words = [w, ...others];
    pauseSpeakingQuizzes();
    const spoken = buildReviewItems([w], words)[0];
    const next = fallbackForSpeaking(spoken, words, []);
    expect(next).not.toBeNull();
    expect(next!.speak).toBeFalsy();
    expect(next!.typeId).not.toBe('meaning');
    expect(w.quizTypes?.[next!.typeId!]?.correct).toBeFalsy();
  });

  it('gives nothing when only speaking types are left, so another word is asked', () => {
    const w = word('amour', 'love', ticked('meaning', 'lyric', 'lyric-blind', 'meaning-listen', 'lyric-listen', 'lyric-listen-typed', 'meaning-ipa', 'lyric-typed', 'lyric-typed-blind', 'lyric-ipa'), 'Mon amour');
    const words = [w, word('chat', 'cat'), word('chien', 'dog'), word('maison', 'house'), word('coeur', 'heart')];
    pauseSpeakingQuizzes();
    const spoken = { ...buildReviewItems([word('x', 'y')], words)[0], entry: w, speak: true };
    expect(fallbackForSpeaking(spoken, words, [])).toBeNull();
  });
});

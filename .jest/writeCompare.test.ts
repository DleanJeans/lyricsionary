import { afterLineAnswer, isUnlocked, skillPoints, type SkillWord } from '../src/utils/skills';
import { acceptWriting, builtFromWords, compareTranslating, compareWriting, scrambleWords, formatPoints, formatWaitLeft, isCloseWord, isExactMatch, meansTheSame, nextHint, retriedEntry, retryCooldownLeft, RETRY_COOLDOWN_MS, savedWaitLeft, SAVED_WAIT_MS, shouldAccept, tokenize, writeLines, knownTranslation, savedTranslation, deeplCardState } from '../src/utils/writeCompare';

const DEEPL = 'Ich konnte letzte Nacht nicht schlafen, weil die Nachbarn so laut waren.';
const MINE = 'Ich kann nicht schlafen letzte Nacht weil die Nachbarn sind so laut';

const statuses = (tokens: { word: boolean; text: string; status?: string }[]) =>
  tokens.filter((t) => t.word).map((t) => `${t.text}:${t.status}`);

describe('tokenize', () => {
  it('keeps every character, words apart from spaces and punctuation', () => {
    const tokens = tokenize("C'est l'été, non?");
    expect(tokens.map((t) => t.text).join('')).toBe("C'est l'été, non?");
    expect(tokens.filter((t) => t.word).map((t) => t.text)).toEqual(["C'est", "l'été", 'non']);
  });
  it('splits Japanese into characters', () => {
    expect(tokenize('今日は').filter((t) => t.word).map((t) => t.text)).toEqual(['今', '日', 'は']);
  });
});

describe('compareWriting', () => {
  it('matches words in any order and any case, missing and wrong ones apart', () => {
    const r = compareWriting(MINE, DEEPL);
    expect(r.total).toBe(12);
    expect(r.right).toBe(10);
    expect(r.points).toBe(10.5);
    expect(statuses(r.guess)).toContain('kann:close');
    expect(statuses(r.guess)).toContain('sind:wrong');
    expect(statuses(r.translation)).toContain('waren:missed');
    expect(r.orderDiffers).toBe(true);
  });

  it('counts a form of the same saved word as close, worth half', () => {
    const r = compareWriting('Ich bin', 'Ich war', { sameWord: (a, b) => [a, b].every((w) => ['bin', 'war'].includes(w)) });
    expect(statuses(r.guess)).toContain('bin:close');
    expect(statuses(r.translation)).toContain('war:close');
    expect(r.points).toBe(1.5);
  });

  it('gives no points for words Hint filled in', () => {
    const r = compareWriting('Es regnet wieder schon', 'Es regnet schon wieder.', { hints: ['schon'] });
    expect(r.right).toBe(3);
    expect(r.hinted).toBe(1);
    expect(r.points).toBe(3);
  });

  it('keeps the order flag off when the words come in order', () => {
    expect(compareWriting('es regnet', 'Es regnet schon wieder.').orderDiffers).toBe(false);
  });
});

describe('isCloseWord', () => {
  it('takes endings, accents and slips but not other short words', () => {
    expect(isCloseWord('schreibe', 'schreiben')).toBe(true);
    expect(isCloseWord('Nachbar', 'Nachbarn')).toBe(true);
    expect(isCloseWord('ete', 'été')).toBe(true);
    expect(isCloseWord('die', 'das')).toBe(false);
    expect(isCloseWord('kann', 'konnte')).toBe(true);
    expect(isCloseWord('mein', 'man')).toBe(false);
    expect(isCloseWord('schon', 'schneit')).toBe(false);
    expect(isCloseWord('sing', 'sang')).toBe(true);
    expect(isCloseWord('Haus', 'heiß')).toBe(false);
  });
});

describe('nextHint', () => {
  it('is the first translation word not written yet', () => {
    expect(nextHint('Es regnet', 'Es regnet schon wieder.')).toBe('schon');
    expect(nextHint('Es regnet schon', 'Es regnet schon wieder.', ['schon'])).toBe('wieder');
  });
});

it('formats half points', () => {
  expect(formatPoints(10.5)).toBe('10½');
  expect(formatPoints(0.5)).toBe('½');
  expect(formatPoints(3)).toBe('3');
});

describe('Write mode and skills', () => {
  it('counts a saved word written right toward Writing, even before Meaning is full', () => {
    const word: SkillWord = { language: 'German', pronunciation: 'x', contexts: [{ context: 'Es regnet' }], skillCarry: { meaning: { easy: 1 } } };
    expect(isUnlocked(word, 'writing')).toBe(false);
    const after = { ...word, ...afterLineAnswer(word, 'write-sentence', true, Date.now()) };
    expect(skillPoints(after, 'writing')).toBeGreaterThan(0);
  });
});

describe('writeLines', () => {
  it('pairs each written line with its line of the translation', () => {
    expect(writeLines('I am tired.\n\nIt is late.\n', 'Ich bin müde.\n\nEs ist spät.')).toEqual([
      { source: 'I am tired.', translation: 'Ich bin müde.' },
      { source: 'It is late.', translation: 'Es ist spät.' },
    ]);
  });
  it('lists the lines before the translation is in', () => {
    expect(writeLines('a\nb')).toEqual([{ source: 'a' }, { source: 'b' }]);
  });
  it('makes one line when the translation has other line breaks', () => {
    expect(writeLines('I am tired.\nIt is late.', 'Ich bin müde und es ist spät.')).toEqual([
      { source: 'I am tired. It is late.', translation: 'Ich bin müde und es ist spät.' },
    ]);
  });
});

describe('meansTheSame and acceptWriting', () => {
  it('takes a translation that reads back as what you wrote', () => {
    expect(meansTheSame("I couldn't sleep last night because the neighbours were so loud.", "I couldn't sleep last night because the neighbors were so loud.")).toBe(true);
    expect(meansTheSame('Last night I could not sleep', "I couldn't sleep last night")).toBe(true);
    expect(meansTheSame("I can't come", 'I cannot come')).toBe(true);
    expect(meansTheSame("It's raining again.", 'It is raining again.')).toBe(true);
    expect(meansTheSame('I slept well last night', "I couldn't sleep last night")).toBe(false);
  });
  it('counts every word of yours right, hinted ones still without points', () => {
    const r = acceptWriting(compareWriting('Die Nachbarn waren laut gestern', 'Die Nachbarn waren gestern so laut.', { hints: ['gestern'] }));
    expect(r.accepted).toBe(true);
    expect(r.total).toBe(5);
    expect(r.right).toBe(4);
    expect(r.hinted).toBe(1);
    expect(r.points).toBe(4);
    expect(r.missed).toBe(0);
  });
});

describe('scrambleWords', () => {
  it('gives every word of the translation, without punctuation, in another order', () => {
    const tiles = scrambleWords(DEEPL);
    const words = tokenize(DEEPL).filter((t) => t.word).map((t) => t.text);
    expect([...tiles].sort()).toEqual([...words].sort());
    expect(tiles).not.toEqual(words);
  });
  it('moves a word when shuffling keeps the order', () => {
    expect(scrambleWords('Guten Morgen', () => 0.99)).toEqual(['Morgen', 'Guten']);
    expect(scrambleWords('Hallo')).toEqual(['Hallo']);
  });
  it('built sentences are worth half points', () => {
    const tiles = 'Ich konnte letzte Nacht nicht schlafen weil die Nachbarn so laut waren';
    const result = builtFromWords(compareWriting(tiles, DEEPL));
    expect(result.points).toBe(6);
    expect(result.built).toBe(true);
  });
});

describe('shouldAccept', () => {
  it('takes another way to say it', () => {
    const r = compareWriting('Vous nous avez manqué', 'Tu nous as manqué');
    expect(shouldAccept(r, 'We missed you', 'We missed you')).toBe(true);
  });
  it("doesn't take DeepL's sentence with a slip in it", () => {
    const r = compareWriting('Tu nous a manqué', 'Tu nous as manqué');
    expect(shouldAccept(r, 'We missed you', 'We missed you')).toBe(false);
    const c = compareWriting('Ich kann nicht schlafen', 'Ich konnte nicht schlafen');
    expect(shouldAccept(c, "I can't sleep", "I can't sleep")).toBe(false);
  });
  it('needs the way back and a difference', () => {
    expect(shouldAccept(compareWriting('Vous nous avez manqué', 'Tu nous as manqué'), undefined, 'We missed you')).toBe(false);
    expect(shouldAccept(compareWriting('Tu nous as manqué', 'Tu nous as manqué'), 'We missed you', 'We missed you')).toBe(false);
  });
});

describe('retryCooldownLeft', () => {
  it('shows Try again when never revealed', () => expect(retryCooldownLeft(undefined, 1000)).toBe(0));
  it('hides it for 15 minutes after a reveal, then shows it', () => {
    expect(retryCooldownLeft(1000, 1000)).toBe(RETRY_COOLDOWN_MS);
    expect(retryCooldownLeft(1000, 1000 + RETRY_COOLDOWN_MS - 1)).toBe(1);
    expect(retryCooldownLeft(1000, 1000 + RETRY_COOLDOWN_MS)).toBe(0);
  });
});

describe('savedWaitLeft', () => {
  const at = (h: number, d = 10) => new Date(2026, 11, d, h, 0, 0).getTime();
  it('waits for 12 hours, even across midnight', () => {
    expect(savedWaitLeft(at(9), at(9))).toBe(12 * 3600000);
    expect(savedWaitLeft(at(9), at(20))).toBe(1 * 3600000);
    expect(savedWaitLeft(at(9), at(21))).toBe(0);
    expect(savedWaitLeft(at(22), at(6, 11))).toBe(4 * 3600000);
    expect(savedWaitLeft(at(22), at(10, 11))).toBe(0);
  });
  it('is 0 for old sentences', () => expect(savedWaitLeft(at(9), at(9, 12))).toBe(0));
  it('is at least 12 hours', () => expect(savedWaitLeft(at(13), at(13))).toBe(SAVED_WAIT_MS));
});

describe('formatWaitLeft', () => {
  it('rounds up to minutes under an hour and to hours above', () => {
    expect(formatWaitLeft(1000)).toBe('1m');
    expect(formatWaitLeft(0)).toBe('<1m');
    expect(formatWaitLeft(35 * 60000)).toBe('35m');
    expect(formatWaitLeft(60 * 60000)).toBe('1h');
    expect(formatWaitLeft(3 * 3600000 + 1)).toBe('4h');
  });
});

describe('isExactMatch', () => {
  it("is DeepL's line word for word, case and punctuation aside", () => {
    expect(isExactMatch('ich konnte letzte Nacht nicht schlafen weil die Nachbarn so laut waren', DEEPL)).toBe(true);
    expect(isExactMatch(MINE, DEEPL)).toBe(false);
    expect(isExactMatch('', '')).toBe(false);
    expect(isExactMatch('schlafen nicht', 'nicht schlafen')).toBe(false);
  });

  it('in Translate counts the whole pasted sentence without the way back', () => {
    const result = compareTranslating('Ich bin müde.', 'I am tired', 'I am tired.', 'Ich bin müde.');
    expect(result).toMatchObject({ right: 3, total: 3, foreign: true });
  });
});

describe('retriedEntry: a saved sentence tried again', () => {
  const entry = { id: 'w1', at: 5, source: 'I could not sleep', guess: 'Ich kann schlafen', translation: 'Ich konnte nicht schlafen', hints: ['nicht'] };
  const attempt = (guess: string) => ({ source: entry.source, guess, translation: entry.translation, hints: [] });
  const score = (guess: string) => compareWriting(guess, entry.translation);

  it('takes a better attempt, keeping its id and when it was saved', () => {
    const right = 'Ich konnte nicht schlafen';
    const next = retriedEntry(entry, attempt(right), score(entry.guess), score(right));
    expect(next).toMatchObject({ id: 'w1', at: 5, guess: right, hints: [] });
    expect(compareWriting(next!.guess, next!.translation).points).toBe(4);
  });

  it('keeps the saved one when the attempt is worse or of another sentence', () => {
    expect(retriedEntry(entry, attempt('Ich'), score(entry.guess), score('Ich'))).toBeNull();
    expect(retriedEntry(entry, { ...attempt('Ich'), source: 'Something else' }, score('x'), score('Ich'))).toBeNull();
  });
});

describe('a saved sentence opened again (LYR-345)', () => {
  const entry = { source: 'I am tired', translation: 'Ich bin müde', from: 'English', to: 'German' };

  it('shows its own translation and sends DeepL nothing', () => {
    expect(knownTranslation(savedTranslation(entry, 'write'), 'I am tired', 'write', 'English', 'German')).toEqual({ translation: 'Ich bin müde', send: '' });
    const pasted = { source: 'Es regnet.', translation: 'It is raining.', from: 'English', to: 'German' };
    expect(knownTranslation(savedTranslation(pasted, 'translate'), 'Es regnet.', 'translate', 'German', 'English')).toEqual({ translation: 'It is raining.', send: '' });
  });

  it('sends the text again once it is edited or the language changes', () => {
    const saved = savedTranslation(entry, 'write');
    expect(knownTranslation(saved, 'I am very tired', 'write', 'English', 'German')).toEqual({ translation: null, send: 'I am very tired' });
    expect(knownTranslation(saved, 'I am tired', 'write', 'English', 'French')).toEqual({ translation: null, send: 'I am tired' });
  });

  it('keeps sending what is being typed after DeepL answers', () => {
    const live = { source: 'I am tired', text: 'Ich bin müde', dir: 'write' as const };
    expect(knownTranslation(live, 'I am tired', 'write', 'English', 'German')).toEqual({ translation: 'Ich bin müde', send: 'I am tired' });
  });
});

describe('deeplCardState (LYR-21)', () => {
  it('shows no loading while still typing', () => {
    expect(deeplCardState('I could not', null, false, false)).toBe('idle');
  });
  it('loads once typing pauses or Check is pressed', () => {
    expect(deeplCardState('I could not', null, true, false)).toBe('loading');
    expect(deeplCardState('I could not', null, false, true)).toBe('loading');
  });
  it('is idle with nothing typed and ready with a translation', () => {
    expect(deeplCardState('  ', null, true, false)).toBe('idle');
    expect(deeplCardState('Hi', 'Hallo', false, false)).toBe('ready');
  });
});

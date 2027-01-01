// The Russian alphabet course (LYR-611): its letters, lessons and sounds. alphabets.ts has what tells it from the others.

export interface Letter {
  /** As Learn's romanized line writes it */
  latin: string;
  /** Empty for the two signs, which have no sound of their own */
  ipa: string;
  /** What it sounds like */
  like: string;
  /** What fools a reader of Latin, or how it behaves */
  note?: string;
  /** A common word with it, and its meaning */
  word: string;
  meaning: string;
  /** The options it's asked against */
  near: string;
  /** The answer to "What sound is this?" and the letter grid's label, where `latin` isn't it */
  says?: string;
  tile?: string;
  /** Said after `ipa` on the letter's card */
  ipaMore?: string;
  /** Hangul consonants: the sound at the bottom of a block */
  last?: string;
}

const L = (latin: string, ipa: string, like: string, word: string, meaning: string, near: string, note?: string): Letter => ({ latin, ipa, like, word, meaning, near, note });

export const RUSSIAN_LETTERS: Record<string, Letter> = {
  а: L('a', '/a/', 'a in father', 'мама', 'mom', 'оеи'),
  к: L('k', '/k/', 'k in kept', 'кот', 'cat', 'хгт'),
  м: L('m', '/m/', 'm in map', 'там', 'there', 'нтл'),
  о: L('o', '/o/', 'o in more', 'кто', 'who', 'ауе', 'Unstressed, it sounds like a short a'),
  т: L('t', '/t/', 't in top', 'так', 'so', 'мкд', 'In italics it looks like m'),
  е: L('ye', '/je/', 'ye in yes', 'нет', 'no', 'ёиэ', 'After a consonant, only e, and it softens it'),
  в: L('v', '/v/', 'v in vine', 'вот', 'here is', 'бфн', 'Looks like B, sounds like v'),
  р: L('r', '/r/', 'a rolled r', 'море', 'sea', 'пвг', 'Looks like P, sounds like r'),
  с: L('s', '/s/', 's in set', 'сон', 'dream', 'кзх', 'Looks like C, sounds like s'),
  н: L('n', '/n/', 'n in not', 'он', 'he', 'хмп', 'Looks like H, sounds like n'),
  у: L('u', '/u/', 'oo in tool', 'ухо', 'ear', 'иою', 'Looks like y, sounds like oo'),
  х: L('kh', '/x/', 'ch in Scottish loch', 'смех', 'laughter', 'ксг', 'Looks like X, sounds like kh'),
  и: L('i', '/i/', 'i in police', 'мир', 'peace, world', 'нуй', 'In italics it looks like u'),
  п: L('p', '/p/', 'p in pet', 'суп', 'soup', 'лнр', 'In italics it looks like n'),
  л: L('l', '/ɫ/', 'l in feel', 'луна', 'moon', 'пдм'),
  б: L('b', '/b/', 'b in bad', 'небо', 'sky', 'впд', 'Not в, which sounds like v'),
  г: L('g', '/ɡ/', 'g in go', 'город', 'city', 'ктб', 'In его and сегодня it sounds like v'),
  д: L('d', '/d/', 'd in do', 'дом', 'house', 'лбг'),
  з: L('z', '/z/', 'z in zoo', 'звезда', 'star', 'сжэ', 'Looks like 3, sounds like z'),
  ф: L('f', '/f/', 'f in face', 'флаг', 'flag', 'вхр'),
  э: L('e', '/ɛ/', 'e in met', 'это', 'this', 'езо', 'е with no y in front'),
  й: L('y', '/j/', 'y in toy', 'мой', 'my', 'иую', 'A short и, after a vowel'),
  ё: L('yo', '/jo/', 'yo in yogurt', 'моё', 'mine', 'еюо', 'Always stressed, often printed as е'),
  ю: L('yu', '/ju/', 'u in use', 'люблю', 'I love', 'уёя'),
  я: L('ya', '/ja/', 'ya in yard', 'песня', 'song', 'аею', 'Looks like a mirrored R'),
  ж: L('zh', '/ʐ/', 's in measure', 'жук', 'beetle', 'зшч'),
  ч: L('ch', '/t͡ɕ/', 'ch in check', 'час', 'hour', 'щцу'),
  ш: L('sh', '/ʂ/', 'sh in hush', 'душа', 'soul', 'щжс'),
  щ: L('shch', '/ɕː/', 'a long, soft sh', 'ещё', 'still, more', 'шчц', 'ш with a tail, and softer'),
  ц: L('ts', '/t͡s/', 'ts in sits', 'улица', 'street', 'чсщ'),
  ы: L('y', '/ɨ/', 'i, further back', 'ты', 'you', 'иьу', 'No English twin: i with the tongue pulled back'),
  ь: { ...L('soft', '/ʲ/', 'no sound', 'ночь', 'night', 'ъыб', 'Softens the consonant before it'), says: 'softens', tile: 'soft' },
  ъ: { ...L('break', '', 'no sound', 'объект', 'object', 'ьыб', 'A tiny break before е, ё, ю or я'), says: 'a tiny break', tile: 'break' },
};

/** Look-alikes first, so the letters that can already be read come before the ones that fool */
export const RUSSIAN_LESSONS: { title: string; letters: string }[] = [
  { title: 'Same as Latin', letters: 'акмот' },
  { title: 'Look Latin, sound different', letters: 'еврсн' },
  { title: 'Easy sounds', letters: 'ухипл' },
  { title: 'Easy sounds, new shapes', letters: 'бгдзф' },
  { title: 'Vowels with a y, and э', letters: 'эйёюя' },
  { title: 'Hissing sounds', letters: 'жчшщц' },
  { title: 'The odd ones', letters: 'ыьъ' },
];

// Words of the common list that dictionaries write with ё: the list has е, as most print does. Left out are the ones
// where the е spelling is a word too (все and всё)
const YO_WORDS = 'ещё её чёрт неё насчёт моё серьёзно придётся пойдём твоё пришёл нашёл своё нём вперёд идёт ребёнка ребёнок идём пошёл моём счёт'.split(' ');
const YO_SPELLING = new Map(YO_WORDS.map((word) => [word.replace(/ё/g, 'е'), word]));

/** The spelling a dictionary has the word under: ещё for еще */
export const dictionarySpelling = (word: string): string => YO_SPELLING.get(word) ?? word;

/** The on-screen keyboard's rows */
export const RUSSIAN_KEYS = ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбюё'];

/** What the voice says for a letter: a letter alone is read as its name */
export function russianSyllable(letter: string): string {
  if ('аеёиоуыэюя'.includes(letter)) return letter;
  if (letter === 'ь') return 'ночь';
  if (letter === 'ъ') return 'объект';
  if (letter === 'й') return 'ой';
  return `${letter}а`;
}

export const upperAndLower = (letter: string) => ('ъыь'.includes(letter) ? letter : `${letter.toUpperCase()} ${letter}`);

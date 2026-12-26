import { fillPartsOfSpeech, findPartOfSpeech, groupByType, normalizePartOfSpeech, savedTypeOf, shownDefinition, typedDefinition, typedOver } from '../src/utils/partOfSpeech';

const verb = (text: string) => ({ partOfSpeech: 'Verb', text });
const noun = (text: string) => ({ partOfSpeech: 'Noun', text });

describe('normalizePartOfSpeech', () => {
  it('keeps the main types', () => {
    expect(normalizePartOfSpeech('Noun')).toBe('noun');
    expect(normalizePartOfSpeech('Verb')).toBe('verb');
    expect(normalizePartOfSpeech('Adjective')).toBe('adjective');
  });

  it('maps narrower headings onto a main type', () => {
    expect(normalizePartOfSpeech('Proper noun')).toBe('noun');
    expect(normalizePartOfSpeech('Article')).toBe('determiner');
    expect(normalizePartOfSpeech('Participle')).toBe('adjective');
    expect(normalizePartOfSpeech('Letter')).toBe('other');
    expect(normalizePartOfSpeech('')).toBeUndefined();
  });
});

describe('findPartOfSpeech', () => {
  const leben = [noun('life'), verb('to live'), verb('to reside')];

  it('finds the type of a picked suggestion', () => {
    expect(findPartOfSpeech('life', leben)).toBe('noun');
    expect(findPartOfSpeech('to live', leben)).toBe('verb');
  });

  it('matches a suggestion whose "to" was dropped, or one of its meanings', () => {
    expect(findPartOfSpeech('live', leben)).toBe('verb');
    expect(findPartOfSpeech('Live.', leben)).toBe('verb');
    expect(findPartOfSpeech('reside; dwell', leben)).toBe('verb');
  });

  it('uses the only type the word has when nothing matches', () => {
    expect(findPartOfSpeech('my sweetheart', [noun('heart'), noun('core')])).toBe('noun');
    expect(findPartOfSpeech(undefined, [noun('heart')])).toBe('noun');
  });

  it("can't tell when the word has several types and nothing matches", () => {
    expect(findPartOfSpeech('living', leben)).toBeUndefined();
    expect(findPartOfSpeech('love', [])).toBeUndefined();
  });
});

describe('fillPartsOfSpeech', () => {
  const leben = [noun('life'), verb('to live')];

  it('fills only the definitions with no type', () => {
    expect(
      fillPartsOfSpeech(
        [{ definition: 'life' }, { definition: 'live', partOfSpeech: 'noun' as const }, { definition: '' }],
        leben
      )
    ).toEqual([{ definition: 'life', partOfSpeech: 'noun' }, { definition: 'live', partOfSpeech: 'noun' }, { definition: '' }]);
  });

  it('is null when nothing was found', () => {
    expect(fillPartsOfSpeech([{ definition: 'living' }], leben)).toBeNull();
    expect(fillPartsOfSpeech([{ definition: 'life', partOfSpeech: 'noun' as const }], leben)).toBeNull();
  });
});

describe('shownDefinition', () => {
  it('drops the "to" of each of a verb\'s meanings', () => {
    expect(shownDefinition('to take from', 'Verb')).toBe('take from');
    expect(shownDefinition('to liberate; to free, To release', 'verb')).toBe('liberate; free, release');
    expect(shownDefinition('to go to sleep', 'verb')).toBe('go to sleep');
  });

  // LYR-414: "to the" picked for iusques, with no type set, read "the" in Word Details and the quiz
  it('keeps it with no type yet or another type', () => {
    expect(shownDefinition('to the')).toBe('to the');
    expect(shownDefinition('to the', 'preposition')).toBe('to the');
    expect(shownDefinition('to the', 'verb')).toBe('the');
    expect(shownDefinition('to and fro', 'adverb')).toBe('to and fro');
    expect(shownDefinition('to', 'verb')).toBe('to');
  });
});

describe('typedOver', () => {
  const suggestions = [
    { text: 'to take', partOfSpeech: 'Verb' },
    { text: 'house', partOfSpeech: 'Noun' },
  ] as any;
  it('keeps a verb a verb while its meaning is typed, so its "to" stays hidden', () => {
    const next = typedOver('take o', 'to take', 'verb', suggestions);
    expect(next).toEqual({ definition: 'to take o', partOfSpeech: 'verb' });
    expect(shownDefinition(next.definition, next.partOfSpeech)).toBe('take o');
  });
  it('saves a meaning of another type as typed', () => {
    expect(typedOver('house', 'to take', 'verb', suggestions)).toEqual({ definition: 'house' });
  });
  it('saves what is typed when no "to" is hidden', () => {
    expect(typedOver('to the', 'to th', undefined, suggestions)).toEqual({ definition: 'to the' });
    expect(typedOver('', 'to take', 'verb', suggestions)).toEqual({ definition: '' });
  });
});

describe('savedTypeOf', () => {
  it('is the type saved with that definition', () => {
    const contexts = [{ definition: 'to the' }, { definition: 'to take', partOfSpeech: 'verb' as const }];
    expect(savedTypeOf(' to take', contexts)).toBe('verb');
    expect(savedTypeOf('to the', contexts)).toBeUndefined();
    expect(savedTypeOf('to the', undefined)).toBeUndefined();
  });
});

describe('typedDefinition', () => {
  it('puts back the "to" the shown definition left out', () => {
    expect(typedDefinition('takes', 'to take', 'verb')).toBe('to takes');
    expect(typedDefinition('', 'to take', 'verb')).toBe('');
    expect(typedDefinition('heartbeat', 'heart', 'noun')).toBe('heartbeat');
    expect(typedDefinition('r', '', 'verb')).toBe('r');
  });
});

describe('groupByType', () => {
  const grouped = (items: { partOfSpeech?: string; text: string }[]) =>
    groupByType(items).map((group) => [group.type, group.items.map((item) => item.text)]);

  it('names each type once, in the order the types first come up', () => {
    const cloche = [noun('bell'), noun('oaf'), { partOfSpeech: 'Adjective', text: 'stupid' }, noun('steeple'), verb('to limp'), verb('to wobble')];
    expect(grouped(cloche)).toEqual([
      ['noun', ['bell', 'oaf', 'steeple']],
      ['adjective', ['stupid']],
      ['verb', ['to limp', 'to wobble']],
    ]);
  });

  it('puts narrower headings with their main type, and meanings with no type last', () => {
    expect(grouped([{ text: 'untyped' }, { partOfSpeech: 'Proper noun', text: 'Paris' }, noun('city')])).toEqual([
      ['noun', ['Paris', 'city']],
      [undefined, ['untyped']],
    ]);
  });

  it('has no groups for no meanings', () => {
    expect(groupByType([])).toEqual([]);
  });
});

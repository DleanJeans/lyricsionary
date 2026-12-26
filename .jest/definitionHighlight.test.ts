import { findDefinitionHighlight, findDefinitionHighlightAt, findDefinitionHighlights, pickDefinition, withWordForms } from '../src/utils/definitionHighlight';

const highlighted = (text: string, definition: string) =>
  findDefinitionHighlight(text, [definition])?.map(([start, end]) => text.slice(start, end)) ?? null;

describe('findDefinitionHighlight', () => {
  it('finds whole words only', () => {
    expect(highlighted('I have no time', 'no')).toEqual(['no']);
    expect(highlighted('I know', 'no')).toBeNull();
  });

  it("finds contracted parts like 've and n't inside words", () => {
    expect(highlighted("I've got it", "'ve got")).toEqual(["'ve got"]);
    expect(highlighted("It isn't love", "n't")).toEqual(["isn't"]);
    expect(highlighted("It isn't love", 'is')).toEqual(['is']);
    expect(highlighted("I don't know", 'do')).toEqual(['do']);
    expect(highlighted('It isnot love', 'is')).toBeNull();
    expect(highlighted('It isn’t love', "not; n't")).toEqual(['isn’t']);
  });

  it('finds words in their irregular contractions', () => {
    expect(highlighted("I won't stay", 'will')).toEqual(["won't"]);
    expect(highlighted("I won't stay", 'will not')).toEqual(["won't"]);
    expect(highlighted("It isn't love", 'not')).toEqual(["isn't"]);
    expect(highlighted("I can't do much, and I don't have everything", 'not')).toEqual(["can't"]);
    expect(highlighted("I don't have it", 'not')).toEqual(["don't"]);
    expect(highlighted('I cannot stay', 'can not')).toEqual(['cannot']);
    expect(highlighted('I cannot stay', 'not')).toEqual(['cannot']);
    expect(highlighted("I'll be there", 'will')).toEqual(["I'll"]);
    expect(highlighted("And who cares if she's beautiful?", "'s")).toEqual(["'s"]);
    expect(highlighted("I don't know", "n't")).toEqual(["don't"]);
    expect(highlighted("You're mine", 'are')).toEqual(["You're"]);
    expect(highlighted("We shan't", 'shall')).toEqual(["shan't"]);
    expect(highlighted('I want it', 'will')).toBeNull();
    expect(highlighted('a knot', 'not')).toBeNull();
  });

  it('finds phrases split up by other words', () => {
    expect(highlighted("Don't give much away", 'give away')).toEqual(['give', 'away']);
    expect(highlighted('Give it all up', 'give up')).toEqual(['Give', 'up']);
  });

  it('prefers a phrase in one piece', () => {
    expect(highlighted('give much away, give away', 'give away')).toEqual(['give away']);
  });

  it("doesn't join words that are too far apart or across a sentence", () => {
    expect(highlighted('give me one more chance today away', 'give away')).toBeNull();
    expect(highlighted('I give. Go away', 'give away')).toBeNull();
  });
});

describe('pickDefinition with split phrases', () => {
  it('fills in a definition whose words are split up in the translation', () => {
    expect(pickDefinition([{ partOfSpeech: 'Verb', text: 'to betray' }, { partOfSpeech: 'Verb', text: 'to give away' }], "Don't give much away")).toBe('give away');
  });
});

describe('findDefinitionHighlights', () => {
  it('joins parts that sit next to each other', () => {
    expect(findDefinitionHighlights('I wrote you a love letter', [['love'], ['letter; mail']])).toEqual([[14, 25]]);
  });

  it('keeps parts apart when other words sit between them', () => {
    expect(findDefinitionHighlights('a letter full of love', [['love'], ['letter']])).toEqual([[2, 8], [17, 21]]);
  });

  it('skips parts that do not match and merges overlaps', () => {
    expect(findDefinitionHighlights('love letter', [['love letter'], ['letter'], ['shoe']])).toEqual([[0, 11]]);
    expect(findDefinitionHighlights('love letter', [['shoe']])).toBeNull();
  });
});

describe('withWordForms', () => {
  it('highlights a saved definition in the forms the translation uses', () => {
    const find = (text: string, definitions: string[]) =>
      findDefinitionHighlight(text, withWordForms(definitions))?.map(([start, end]) => text.slice(start, end)) ?? null;
    expect(find('I love you', ['to love'])).toEqual(['love']);
    expect(find('I loved you', ['to love'])).toEqual(['loved']);
    expect(find('Loving you', ['to cherish; to love'])).toEqual(['Loving']);
    expect(find('I want to love you', ['to love'])).toEqual(['to love']);
    expect(find('All my worries', ['worry; care'])).toEqual(['worries']);
    expect(withWordForms(['love'])).toEqual(['love', 'loves', 'loving', 'loved']);
    expect(find('Without ever impressing her', ['impress'])).toEqual(['impressing']);
    expect(find('You keep making me cry', ['make'])).toEqual(['making']);
    expect(find('Keep running away', ['run'])).toEqual(['running']);
    expect(find('He is dying', ['die'])).toEqual(['dying']);
  });
});

describe('findDefinitionHighlightAt', () => {
  const line = "The sun is shining, I'm living in the moment";

  it('highlights the occurrence picked, not the first one', () => {
    const at = line.indexOf('the moment');
    expect(findDefinitionHighlightAt(line, 'the', at)).toEqual([[at, at + 3]]);
  });

  it('ignores case, so "The" picked at the start stays there', () => {
    expect(findDefinitionHighlightAt(line, 'the', 0)).toEqual([[0, 3]]);
  });

  it('is null when the word is no longer there, e.g. the translation changed', () => {
    expect(findDefinitionHighlightAt(line, 'the', 5)).toBeNull();
    expect(findDefinitionHighlightAt(line, 'sun', line.indexOf('the moment'))).toBeNull();
  });

  it('needs whole words', () => {
    expect(findDefinitionHighlightAt('then the', 'the', 0)).toBeNull();
  });
});

describe('pickDefinition contraction pieces', () => {
  it('fills in the whole contracted word', () => {
    const defs = [{ text: "n't", partOfSpeech: 'adverb' }] as any;
    expect(pickDefinition(defs, "You say it won't work out")).toBe("won't");
    expect(pickDefinition(defs, "I can't do much")).toBe("can't");
  });
});

describe('contracted words found again from inside them', () => {
  it("doesn't hang on a phrase whose first word only shows up contracted (are in you're)", () => {
    expect(findDefinitionHighlight("And you're pretty good at talking to kids", ['are able'])).toBeNull();
  });

  it('finds a later occurrence past a contraction instead of counting it twice', () => {
    expect(findDefinitionHighlight("you've got it, you've had it", ['have'], 2)).toEqual([[15, 21]]);
  });
});

describe('verbs in the third person', () => {
  it('fills in a verb as its -s form', () => {
    const defs = [{ text: 'become', partOfSpeech: 'verb' }, { text: 'turn', partOfSpeech: 'verb' }] as any;
    expect(pickDefinition(defs, 'Twice turns into a lifetime')).toBe('turns');
    expect(pickDefinition([{ text: 'to cry', partOfSpeech: 'verb' }] as any, 'She cries a lot')).toBe('cries');
    expect(pickDefinition([{ text: 'be going to', partOfSpeech: 'verb' }] as any, 'It is going to rain')).toBe('is going to');
  });

  it('highlights a saved verb as its -s form', () => {
    expect(findDefinitionHighlight('Twice turns into one', withWordForms(['to turn']))).toEqual([[6, 11]]);
  });

  it('fills in a verb after will', () => {
    expect(pickDefinition([{ text: 'turn', partOfSpeech: 'verb' }, { text: 'be', partOfSpeech: 'verb' }] as any, 'Soon it will turn into a lifetime')).toBe('will turn');
    expect(findDefinitionHighlight('It will turn out', withWordForms(['to turn']))).toEqual([[3, 12]]);
  });
});

describe('repeated word with fewer matches in the translation', () => {
  it('matches only as many repeats as the translation has', () => {
    const t = 'And the socks I find';
    expect(findDefinitionHighlight(t, ['the'], 1)).toEqual([[4, 7]]);
    expect(findDefinitionHighlight(t, ['the'], 2)).toBeNull();
  });
});

describe('English contractions of would, had, is and has', () => {
  it("highlights just the 'd of I'd for would and had", () => {
    expect(highlighted("I'd go up to her", 'would')).toEqual(["'d"]);
    expect(highlighted("I'd gone already", 'had')).toEqual(["'d"]);
    expect(highlighted("She'd say so", 'would')).toEqual(["'d"]);
  });

  it('still prefers the plain word', () => {
    expect(highlighted('I would go', 'would')).toEqual(['would']);
  });

  it("highlights 's after a pronoun for is and has, not a possessive", () => {
    expect(highlighted("It's late", 'is')).toEqual(["'s"]);
    expect(highlighted("He's gone home", 'has')).toEqual(["'s"]);
    expect(highlighted("John's car", 'is')).toBeNull();
  });

  it("highlights 'll for shall", () => {
    expect(highlighted("We'll see", 'shall')).toEqual(["'ll"]);
  });
});

describe('a meaning with room for words inside it (LYR-353)', () => {
  const line = 'and that threat keeps the survivalist parts of us humming.';
  const marked = (definition: string, text = line) =>
    findDefinitionHighlight(text, withWordForms([definition]))?.map(([start, end]) => text.slice(start, end)) ?? null;

  it('highlights the words around "(something)", in the form the line has them', () => {
    expect(marked('keep (something) humming')).toEqual(['keeps', 'humming']);
    expect(marked('to keep (something) humming')).toEqual(['keeps', 'humming']);
    expect(marked('keep ... humming')).toEqual(['keeps', 'humming']);
    expect(marked('keep (something) humming', 'It kept us humming')).toEqual(['kept', 'humming']);
  });

  it('does not reach into the next sentence, and ignores a note at the end', () => {
    expect(marked('keep (something) humming', 'It keeps on. Stop humming')).toBeNull();
    expect(marked('give up (a job)', 'I give up')).toEqual(['give up']);
  });
});

describe('a two-word meaning said back to front (LYR-452)', () => {
  const line = 'the harder we try to get rid of emotions and thoughts, the stronger they become.';
  const marked = (definition: string, text = line) =>
    findDefinitionHighlight(text, withWordForms([definition]))?.map(([start, end]) => text.slice(start, end)) ?? null;

  it('highlights both words', () => {
    expect(marked('become stronger')).toEqual(['stronger', 'become']);
    expect(marked('to become stronger')).toEqual(['stronger', 'become']);
    expect(marked('to become stronger', 'The stronger they became')).toEqual(['stronger', 'became']);
  });

  it('keeps the normal order first, and does not swap across punctuation or particles', () => {
    expect(marked('become stronger', 'The stronger ones become stronger')).toEqual(['become stronger']);
    expect(marked('become stronger', 'Stronger, they become')).toBeNull();
    expect(marked('give up', 'Up we give')).toBeNull();
  });
});

describe('a one-word meaning in another form, noun or verb (LYR-460)', () => {
  const line = 'Jonathan Van Ness tried and failed at drug rehab several times.';
  const marked = (definition: string, text = line) =>
    findDefinitionHighlight(text, withWordForms([definition]))?.map(([start, end]) => text.slice(start, end)) ?? null;

  it('matches the other forms of the word', () => {
    expect(marked('tries')).toEqual(['tried']);
    expect(marked('try')).toEqual(['tried']);
    expect(marked('trying')).toEqual(['tried']);
    expect(marked('falls', 'He fell')).toEqual(['fell']);
  });

  it('keeps the closer match first, and does not cut words that only look inflected', () => {
    expect(marked('tries', 'He tried both tries')).toEqual(['tries']);
    expect(marked('news', 'A new day')).toBeNull();
    expect(marked('evening', 'Not even close')).toBeNull();
  });
});

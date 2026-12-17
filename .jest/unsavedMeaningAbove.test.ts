import { knownListQuiet, unsavedMeaningAbove } from '../src/utils/meaningDisplay';

const ancora = [
  { partOfSpeech: 'adverb', text: 'still, yet' },
  { partOfSpeech: 'adverb', text: 'again, once more' },
];
const prendere = [
  { partOfSpeech: 'verb', text: 'to take' },
  { partOfSpeech: 'verb', text: 'to understand (e.g. a joke)' },
];

describe('unsavedMeaningAbove (LYR-85)', () => {
  it("shows the meaning of a word not saved yet that the line's translation has", () => {
    expect(unsavedMeaningAbove(ancora, "That you're still on my mind")).toBe('still');
    expect(unsavedMeaningAbove(ancora, 'Tell me again')).toBe('again');
  });
  it('shows a verb without its "to"', () => {
    expect(unsavedMeaningAbove(prendere, 'Take my hand')).toBe('take');
  });
  it('shows nothing when no meaning is in the translation, so a guess never shows', () => {
    expect(unsavedMeaningAbove(ancora, 'Not at all')).toBe('');
  });
  it('shows the only meaning there is', () => {
    expect(unsavedMeaningAbove([{ partOfSpeech: 'noun', text: 'mind' }], 'Out of nowhere')).toBe('mind');
  });
  it('shows nothing without meanings or a translation', () => {
    expect(unsavedMeaningAbove(undefined, 'Take my hand')).toBe('');
    expect(unsavedMeaningAbove(ancora, undefined)).toBe('');
    expect(unsavedMeaningAbove(ancora, '')).toBe('');
  });
});

describe('known-list words keep their meaning (LYR-117)', () => {
  it('are not quiet unless known words go quiet', () => {
    expect(knownListQuiet(true, false, false)).toBe(false);
    expect(knownListQuiet(true, true, false)).toBe(true);
    expect(knownListQuiet(true, true, true)).toBe(false);
    expect(knownListQuiet(false, true, false)).toBe(false);
  });
});

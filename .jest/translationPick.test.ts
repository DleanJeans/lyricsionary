import { describe, expect, it } from 'vitest';
import { findPickedHighlight } from '../src/utils/definitionHighlight';
import { labelOfPick, pickedParts, placeAfterChange, placeToSave, wordsOfPick } from '../src/utils/translationPick';

const line = 'All or nothing has really not been my truth.';
const part = (text: string) => ({ at: line.indexOf(text), text });
const texts = (ranges: Array<[number, number]> | null, from = line) => ranges?.map(([a, b]) => from.slice(a, b));

describe('highlighting words picked in the translation (LYR-461)', () => {
  it('highlights the picked words while the meaning is something else', () => {
    const pick = { definition: 'be true', highlight: [part('been my truth')] };
    expect(texts(findPickedHighlight(line, pick))).toEqual(['been my truth']);
  });

  it('highlights words apart, without the ones between', () => {
    const highlight = [part('has'), part('truth')];
    expect(texts(findPickedHighlight(line, { highlight }))).toEqual(['has', 'truth']);
    expect(wordsOfPick(highlight)).toBe('has truth');
    expect(labelOfPick(highlight)).toBe('has … truth');
  });

  it('finds the words again in a changed translation, or gives up so the meaning is matched', () => {
    const changed = 'It has never been my truth.';
    expect(texts(findPickedHighlight(changed, { highlight: [part('been my truth')] }), changed)).toEqual(['been my truth']);
    expect(findPickedHighlight('It never felt right.', { highlight: [part('been my truth')] })).toBeNull();
  });

  it('counts from the start of its row among several translations', () => {
    const highlight = [{ at: 10 + line.indexOf('truth'), text: 'truth' }];
    expect(texts(findPickedHighlight(line, { highlight }, 10))).toEqual(['truth']);
  });

  it('honours the place saved with a meaning', () => {
    const text = 'the sun in the sky';
    expect(findPickedHighlight(text, { definition: 'the', definitionAt: 11 })).toEqual([[11, 14]]);
  });

  it('keeps the picked words highlighted when another meaning is typed', () => {
    const at = line.indexOf('truth');
    expect(placeAfterChange({ definition: 'truth', definitionAt: at }, 'be true')).toEqual({ definitionAt: undefined, highlight: [{ at, text: 'truth' }] });
    // Only the case changed: the place stays as it was
    expect(placeAfterChange({ definition: 'Truth', definitionAt: at }, 'truth')).toEqual({ definitionAt: at, highlight: undefined });
    expect(placeAfterChange({ definition: 'be true', highlight: [part('truth')] }, 'be true', undefined, null)).toEqual({ definitionAt: undefined, highlight: undefined });
    expect(pickedParts({ definition: 'be true' })).toBeUndefined();
  });

  it('saves a highlight only when it is not simply the meaning', () => {
    const truth = part('truth');
    expect(placeToSave({ definition: 'Truth', highlight: [truth] })).toEqual({ definitionAt: truth.at, highlight: undefined });
    expect(placeToSave({ definition: 'be true', highlight: [truth] })).toEqual({ definitionAt: undefined, highlight: [truth] });
    expect(placeToSave({ definition: '', highlight: [truth] })).toEqual({ definitionAt: undefined, highlight: undefined });
  });
});

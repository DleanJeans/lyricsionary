import { cleanAudioLabel, mainAudioFirst, shortAudioLabel, shortAudioLabels } from '../src/utils/audioLabels';

describe('shortAudioLabel', () => {
  it('turns a country into its code, dropping the city', () => {
    expect(shortAudioLabel('Austria')).toBe('AT');
    expect(shortAudioLabel('Germany (Berlin)')).toBe('DE');
    expect(shortAudioLabel('US')).toBe('US');
    expect(shortAudioLabel('Received Pronunciation')).toBe('RP');
  });

  it('keeps a short unknown label and cuts a long one', () => {
    expect(shortAudioLabel('Bavaria')).toBe('Bavaria');
    expect(shortAudioLabel('Hamburg Hochdeutsch')).toBe('Hamburg');
    expect(shortAudioLabel('Niederösterreich')).toBe('Niederö…');
  });
});

describe('shortAudioLabels', () => {
  it('numbers labels that shorten the same', () => {
    expect(shortAudioLabels(['Germany', 'Germany (Berlin)', 'Austria'])).toEqual(['DE', 'DE 2', 'AT']);
  });

  it('gives recordings with no accent no label', () => {
    expect(shortAudioLabels(['', 'Germany'])).toEqual(['', 'DE']);
    expect(shortAudioLabels(['', ''])).toEqual(['', '']);
  });
});

describe('mainAudioFirst', () => {
  const audio = [{ url: 'a' }, { url: 'b' }, { url: 'c' }];
  it('moves the starred recording to the front, keeping the rest in order', () => {
    expect(mainAudioFirst(audio, 'c').map((a) => a.url)).toEqual(['c', 'a', 'b']);
  });
  it('leaves the order alone when none is starred or it is gone', () => {
    expect(mainAudioFirst(audio, undefined)).toBe(audio);
    expect(mainAudioFirst(audio, 'x')).toBe(audio);
    expect(mainAudioFirst(audio, 'a')).toBe(audio);
  });
});

describe('cleanAudioLabel', () => {
  it('gives no label when it contains the word, in any case', () => {
    expect(cleanAudioLabel('; “en plus”', 'plus')).toBe('');
    expect(cleanAudioLabel("l'amore", 'amore')).toBe('');
    expect(cleanAudioLabel('France; “en Plus”', 'plus')).toBe('');
  });
  it('leaves other labels alone', () => {
    expect(cleanAudioLabel('Germany (Berlin)', 'amore')).toBe('Germany (Berlin)');
    expect(cleanAudioLabel('Germany (Berlin)')).toBe('Germany (Berlin)');
    expect(cleanAudioLabel('', 'a')).toBe('');
  });
  it('gives the chip no text when the label has the word', () => {
    expect(shortAudioLabels(['; “en plus”'], 'plus')).toEqual(['']);
  });
});

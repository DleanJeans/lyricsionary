import { accentKeyForDigit, accentKeysFor, capitalKey, shortcutLabel, typeAccentKey } from '../src/utils/accentKeys';

describe('accentKeysFor', () => {
  it('gives each language its own keys, by name or code', () => {
    expect(accentKeysFor('French')).toContain('é');
    expect(accentKeysFor('fr')).toEqual(accentKeysFor('French'));
    expect(accentKeysFor('German')).toEqual(['ä', 'ö', 'ü', 'ß']);
  });

  it('gives no keys to a language with nothing to add', () => {
    expect(accentKeysFor('English')).toEqual([]);
    expect(accentKeysFor('Japanese')).toEqual([]);
    expect(accentKeysFor('')).toEqual([]);
  });
});

describe('typeAccentKey', () => {
  it('types at the cursor and moves the cursor after the letter', () => {
    expect(typeAccentKey('cafe', 3, 3, 'é')).toEqual({ text: 'cafée', cursor: 4 });
    expect(typeAccentKey('caf', 3, 3, 'é')).toEqual({ text: 'café', cursor: 4 });
  });

  it('replaces the selection', () => {
    expect(typeAccentKey('mouche', 1, 2, 'ä')).toEqual({ text: 'mäuche', cursor: 2 });
  });

  it('types capitals', () => {
    expect(typeAccentKey('', 0, 0, 'é', true)).toEqual({ text: 'É', cursor: 1 });
    expect(capitalKey('ß')).toBe('ẞ');
    expect(capitalKey('ı')).toBe('I');
  });

  it('joins a Vietnamese tone mark to the letter before the cursor', () => {
    const result = typeAccentKey('mơ', 2, 2, '◌́');
    expect(result).toEqual({ text: 'mớ', cursor: 2 });
    expect(typeAccentKey('ma ơi', 2, 2, '◌̀')).toEqual({ text: 'mà ơi', cursor: 2 });
  });
});

describe('Shift key icon', () => {
  it('uses a plain up arrow glyph that exists in the icon set', () => {
    const glyphs = jest.requireActual('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json');
    expect(glyphs['apple-keyboard-shift']).toBeDefined();
  });
});

describe('Alt + number shortcuts', () => {
  const french = accentKeysFor('French');

  it('maps 1 to 9, then 0, to the first ten keys', () => {
    expect(accentKeyForDigit('Digit1', french)).toBe(french[0]);
    expect(accentKeyForDigit('Digit9', french)).toBe(french[8]);
    expect(accentKeyForDigit('Digit0', french)).toBe(french[9]);
    expect(accentKeyForDigit('Numpad2', french)).toBe(french[1]);
  });

  it('types nothing for a number with no key, or another key', () => {
    expect(accentKeyForDigit('Digit5', accentKeysFor('German'))).toBeNull();
    expect(accentKeyForDigit('KeyA', french)).toBeNull();
  });

  it('labels the first ten keys 1 to 9 then 0', () => {
    expect(Array.from({ length: 12 }, (_, i) => shortcutLabel(i))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', null, null]);
  });
});

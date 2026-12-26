import { readFileSync } from 'fs';
import { join } from 'path';

const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

// LYR-288: Word Details in Book has a header button that moves it between Left, Popover and Right side
describe('Word Details quick switch', () => {
  it('is on every place the book reader shows Word Details', () => {
    const reader = read('src/screens/ReadScreen.tsx');
    // Drawn once as wordEditor, after the word's quiz (LYR-444), and shown on the left, at the right and in the popover
    expect(reader.match(/<WordLookupScreen embedded/g)).toHaveLength(1);
    expect(reader).toContain('<WordLookupScreen embedded placeSwitch={placeSwitch} onListen={listenFromWord} />');
    expect(reader.match(/^ +\{?wordEditor\}?$/gm)).toHaveLength(3);
    expect(reader.match(/^ +\{rightContent\}$/gm)).toHaveLength(2);
    expect(reader).toContain("const placeSwitch = isWide && Platform.OS === 'web';");
  });

  it('offers the same places as the setting and saves the pick there', () => {
    const button = read('src/components/WordDetailsPlaceSwitch.tsx');
    expect(button).toContain('WORD_DETAILS_PLACES.map');
    expect(button).toContain('set({ wordDetailsPlace: p.value })');
    expect(read('src/screens/WordLookupScreen.tsx')).toContain('{placeSwitch && <WordDetailsPlaceSwitch />}');
  });
});

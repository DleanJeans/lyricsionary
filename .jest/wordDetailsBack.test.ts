import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lookupReturnTo, openWordDetails, setWordLookupScreen, useEmbeddedLookup, type LookupParams } from '../src/navigation/embeddedLookup';

// LYR-572: Quick quiz -> Look up -> Back landed on the Editor tab's New Lyrics
describe('Back from Word Details', () => {
  let route: { name: string; params?: object } | undefined;
  let shown: LookupParams | undefined;
  beforeEach(() => {
    useEmbeddedLookup.setState({ hosted: null, params: null });
    shown = undefined;
    setWordLookupScreen((params) => (shown = params), () => route);
  });
  // Files without mocks share a worker, so the screen shown here would be the next file's too
  afterAll(() => setWordLookupScreen(() => {}));

  it('returns to the screen it was opened over', () => {
    route = { name: 'Songs' };
    openWordDetails({ word: 'sans', wordId: '1' });
    expect(lookupReturnTo(shown)).toBe('Songs');
  });

  it('keeps that screen for a word opened from Word Details itself', () => {
    route = { name: 'WordLookup', params: { word: 'sans', openedOn: 'Library' } };
    openWordDetails({ word: 'avec' });
    expect(lookupReturnTo(shown)).toBe('Library');
  });

  it('leaves the way back to the source when that already leads there', () => {
    expect(lookupReturnTo({ word: 'a', source: 'Words', openedOn: 'Words' })).toBeUndefined();
    expect(lookupReturnTo({ word: 'a', source: 'Learn', songId: 's', openedOn: 'Learn' })).toBeUndefined();
    expect(lookupReturnTo({ word: 'a', source: 'Learn', bookId: 'b', openedOn: 'Read' })).toBeUndefined();
  });

  it('wins over a source naming another screen', () => {
    expect(lookupReturnTo({ word: 'a', source: 'Words', openedOn: 'ReviewHistory' })).toBe('ReviewHistory');
  });

  it('is what the page\'s Back does', () => {
    const screen = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
    expect(screen).toContain('const openedOn = lookupReturnTo(route.params);');
    expect(screen).toContain('navigation.navigate({ name: openedOn, merge: true });');
  });
});

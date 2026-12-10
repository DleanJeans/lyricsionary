import { isWordPath, wordPath, wordPathFromState } from '../src/navigation/wordUrl';

const langOf = (id: string) => (id === 'w1' ? 'French' : undefined);
const stateWith = (params: any) => ({
  routes: [{ name: 'Tabs', state: { index: 2, routes: [{ name: 'Editor' }, { name: 'Web' }, { name: 'WordLookup', params }] } }],
});

describe('word URL', () => {
  it('uses /word/<word> with the language as a query', () => {
    expect(wordPath('enchaines')).toBe('/word/enchaines');
    expect(wordPath('enchaînes', 'French')).toBe('/word/encha%C3%AEnes?lang=French');
  });
  it('drops wordId and source, taking the language of the saved word', () => {
    expect(wordPathFromState(stateWith({ word: 'enchaines', wordId: 'w1', source: 'Words' }), langOf)).toBe('/word/enchaines?lang=French');
  });
  it('falls back to the song language, then none', () => {
    expect(wordPathFromState(stateWith({ word: 'haus', originalLanguages: ['German'] }), langOf)).toBe('/word/haus?lang=German');
    expect(wordPathFromState(stateWith({ word: 'haus' }), langOf)).toBe('/word/haus');
  });
  it('is undefined on other screens', () => {
    expect(wordPathFromState({ routes: [{ name: 'Tabs', state: { index: 0, routes: [{ name: 'Editor' }] } }] }, langOf)).toBeUndefined();
  });
});

describe('isWordPath', () => {
  it('matches word pages only', () => {
    expect(isWordPath('/word/enchaines')).toBe(true);
    expect(isWordPath('/words')).toBe(false);
    expect(isWordPath('/learn')).toBe(false);
  });
});

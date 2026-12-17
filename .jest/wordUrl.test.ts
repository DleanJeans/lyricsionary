import { startsLaunchReview, isSongPath, slugify, songPathFromState, isWordPath, wordPath, wordPathFromState } from '../src/navigation/wordUrl';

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

describe('song URL', () => {
  const song = { id: 'e6447c43', songName: 'Chanson d\'été', artistName: 'Tiê, Zaz' };
  const learn = (params: any) => ({ routes: [{ name: 'Tabs', state: { index: 0, routes: [{ name: 'Learn', params }] } }] });
  it('slugifies across scripts and accents', () => {
    expect(slugify("Chanson d'été")).toBe('chanson-d-ete');
    expect(slugify('三浦大知 – Cry & Fight')).toBe('三浦大知-cry-fight');
  });
  it('puts the id and the names in the path, and drops openKey', () => {
    expect(songPathFromState(learn({ songId: 'e6447c43', fillIn: false, openKey: 1796941169014 }), () => song)).toBe('/learn/e6447c43/tie-zaz-chanson-d-ete');
    expect(songPathFromState(learn({ songId: 'e6447c43', fillIn: true }), () => song)).toBe('/learn/e6447c43/tie-zaz-chanson-d-ete?fillIn=true');
  });
  it('stays at /learn while the song was opened by the review, not by the user (LYR-16)', () => {
    expect(songPathFromState(learn({ songId: 'e6447c43', fillIn: false, byReview: true }), () => song)).toBe('/learn');
    expect(startsLaunchReview(songPathFromState(learn({ songId: 'e6447c43', byReview: true }), () => song)!)).toBe(true);
  });
  it('keeps just the id when the song is unknown, and is undefined without a song', () => {
    expect(songPathFromState(learn({ songId: 'x' }), () => undefined)).toBe('/learn/x');
    expect(songPathFromState(learn({}), () => song)).toBeUndefined();
  });
  it('recognises song paths only', () => {
    expect(isSongPath('/learn/e6447c43/a-b')).toBe(true);
    expect(isSongPath('/learn')).toBe(false);
  });
});

describe('startsLaunchReview', () => {
  it('only the home page and bare /learn start the launch review on a reload', () => {
    for (const path of ['/', '', '/learn', '/learn/']) expect(startsLaunchReview(path)).toBe(true);
    for (const path of ['/songs', '/words', '/editor', '/web', '/word/haus', '/learn/e6447c43/a-b']) expect(startsLaunchReview(path)).toBe(false);
  });
});

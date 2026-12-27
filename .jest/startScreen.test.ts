import { readFileSync } from 'fs';
import { learnTarget } from '../src/utils/lastTexts';
import { settingsBackTarget } from '../src/utils/settingsNav';

// LYR-494: without Songs and Books modes, the app opens on the text opened last

const read = (path: string) => readFileSync(path, 'utf8');

describe('the screen the app opens on', () => {
  it('is Learn for a song or nothing yet, the reader for a book or snippet', () => {
    expect(learnTarget(null, undefined).name).toBe('Learn');
    expect(learnTarget(null, { kind: 'song', id: 's' }).name).toBe('Learn');
    expect(learnTarget(null, { kind: 'book', id: 'b' })).toEqual({ name: 'Read', params: { bookId: 'b' } });
    expect(learnTarget(null, { kind: 'snippet', id: 'n' }).name).toBe('Read');
  });

  it('is what the navigator starts on, and only a song gets a launch review', () => {
    expect(read('src/navigation/AppNavigator.tsx')).toContain('initialRouteName={start.name}');
    expect(read('App.tsx')).toContain("!reloadedElsewhere() && learnTarget(null, currentLastText()).name === 'Learn'");
  });

  it('opens Learn for the old Books mode Learn address', () => {
    expect(read('App.tsx')).toContain("if (webPath() === '/book-learn') window.history.replaceState(window.history.state, '', '/learn');");
  });
});

describe('Back from Settings and Review history', () => {
  const learn = { name: 'Read', params: { bookId: 'b' } };
  it('goes where you came from, else to the text opened last', () => {
    expect(settingsBackTarget('Snippets', learn)).toEqual({ name: 'Snippets' });
    expect(settingsBackTarget('WordLookup', learn)).toEqual(learn);
    expect(settingsBackTarget(undefined, learn)).toEqual(learn);
  });
});

describe('update reload resume', () => {
  it('brings Library screens and the reader back without a song, and a removed screen as Learn', () => {
    const src = read('src/utils/otaResume.ts');
    expect(src).toContain("export const NO_SONG_SCREENS = ['Library', 'Books', 'Snippets', 'Read'];");
    expect(src).not.toContain("'BookLearn']");
    expect(src).toContain("screen: SCREENS.includes(screen) ? screen : 'Learn'");
  });
});

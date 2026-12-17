import { hostLookupWhile, openWordDetails, useEmbeddedLookup } from '../src/navigation/embeddedLookup';

// LYR-112: going Words -> Learn on wide web, Words letting go of the panel after Learn took it left
// Learn with no host, so Also look up chips opened Look Up full screen
describe('hostLookupWhile', () => {
  beforeEach(() => useEmbeddedLookup.setState({ hosted: null, params: null }));

  it('keeps Learn as host when Words lets go after Learn took over', () => {
    const releaseWords = hostLookupWhile('Words', true);
    // Learn's focus effect runs first, then Words' cleanup and its unfocused run
    hostLookupWhile('Learn', true);
    releaseWords();
    hostLookupWhile('Words', false);
    expect(useEmbeddedLookup.getState().hosted).toBe('Learn');
  });

  it('opens an Also look up word in the panel instead of navigating', () => {
    const releaseWords = hostLookupWhile('Words', true);
    hostLookupWhile('Learn', true);
    releaseWords();
    const navigate = vi.fn();
    openWordDetails({ word: 'bavarder', source: 'Learn' }, { navigation: { navigate } });
    expect(navigate).not.toHaveBeenCalled();
    expect(useEmbeddedLookup.getState().params?.word).toBe('bavarder');
  });

  it('lets go of the panel when the host itself leaves', () => {
    const release = hostLookupWhile('Learn', true);
    useEmbeddedLookup.getState().open({ word: 'sans', source: 'Learn' });
    release();
    expect(useEmbeddedLookup.getState()).toMatchObject({ hosted: null, params: null });
  });

  it('a phone-width screen never hosts', () => {
    hostLookupWhile('Learn', false);
    const navigate = vi.fn();
    openWordDetails({ word: 'sans', source: 'Learn' }, { navigation: { navigate } });
    expect(navigate).toHaveBeenCalledWith('WordLookup', { word: 'sans', source: 'Learn' });
  });
});

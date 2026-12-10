import { startEmbeddedLookupUrlSync } from '../src/navigation/embeddedLookupUrl';
import { useEmbeddedLookup } from '../src/navigation/embeddedLookup';

describe('embedded Word Details address', () => {
  it('follows the side panel and restores the screen path on close', () => {
    const replaceState = jest.fn();
    const g = globalThis as any;
    g.window = { history: { replaceState, state: null }, location: { pathname: '/words', search: '' } };
    const stop = startEmbeddedLookupUrlSync(() => '/words', () => undefined);
    useEmbeddedLookup.getState().open({ word: 'enchaines', originalLanguages: ['French'], source: 'Words' });
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/word/enchaines?lang=French');
    useEmbeddedLookup.getState().close();
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/words');
    stop();
    delete g.window;
  });
});

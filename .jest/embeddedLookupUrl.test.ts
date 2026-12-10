import { startEmbeddedLookupUrlSync } from '../src/navigation/embeddedLookupUrl';
import { useEmbeddedLookup } from '../src/navigation/embeddedLookup';

describe('embedded Word Details address', () => {
  it('follows the side panel and restores the screen path on close', () => {
    const g = globalThis as any;
    const location = { pathname: '/words', search: '' };
    const replaceState = jest.fn((_state: unknown, _title: string, url: string) => {
      const [pathname, search = ''] = url.split('?');
      location.pathname = pathname;
      location.search = search ? `?${search}` : '';
    });
    g.window = { history: { replaceState, state: null }, location };
    const stop = startEmbeddedLookupUrlSync(() => '/words', () => undefined);
    useEmbeddedLookup.getState().open({ word: 'enchaines', originalLanguages: ['French'], source: 'Words' });
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/word/enchaines?lang=French');
    useEmbeddedLookup.getState().close();
    expect(replaceState).toHaveBeenLastCalledWith(null, '', '/words');
    stop();
    delete g.window;
  });
});

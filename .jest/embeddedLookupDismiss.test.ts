import { onLookupDismissed, useEmbeddedLookup } from '../src/navigation/embeddedLookup';

describe("Word Details' X in the right panel", () => {
  it('closes the panel and counts a dismissal, so Learn lets go of the word', () => {
    const store = useEmbeddedLookup.getState();
    store.open({ word: 'tu' } as any);
    const before = useEmbeddedLookup.getState().dismissals;
    useEmbeddedLookup.getState().dismiss();
    expect(useEmbeddedLookup.getState().params).toBeNull();
    expect(useEmbeddedLookup.getState().dismissals).toBe(before + 1);
  });

  it('a close from tapping another word is not a dismissal', () => {
    useEmbeddedLookup.getState().open({ word: 'tu' } as any);
    const before = useEmbeddedLookup.getState().dismissals;
    useEmbeddedLookup.getState().close();
    expect(useEmbeddedLookup.getState().dismissals).toBe(before);
  });

  it('tells subscribed screens to unselect on a dismissal only', () => {
    const letGo = vi.fn();
    const stop = onLookupDismissed(letGo);
    useEmbeddedLookup.getState().open({ word: 'tu' } as any);
    useEmbeddedLookup.getState().close();
    expect(letGo).not.toHaveBeenCalled();
    useEmbeddedLookup.getState().dismiss();
    expect(letGo).toHaveBeenCalledTimes(1);
    stop();
    useEmbeddedLookup.getState().dismiss();
    expect(letGo).toHaveBeenCalledTimes(1);
  });
});

// The book reader kept its word highlighted after Word Details closed: every screen that selects a word subscribes
declare const require: (id: string) => any;
const { readFileSync } = require('fs');

describe('screens that highlight the tapped word', () => {
  it.each(['LearnScreen', 'ReadScreen'])('%s unselects it when Word Details is closed', (screen) => {
    expect(readFileSync(`src/screens/${screen}.tsx`, 'utf8')).toContain('onLookupDismissed(');
  });
});

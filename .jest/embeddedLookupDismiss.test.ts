import { useEmbeddedLookup } from '../src/navigation/embeddedLookup';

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
});

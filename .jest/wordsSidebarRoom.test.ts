import { describe, it, expect, vi } from 'vitest';
import { sidebarWidthOf, useSidebarWidth } from '../src/hooks/useLayout';
import { wordsListWidth, wordsNeedsSidebarRoom, wordsPanelWidth } from '../src/utils/topModes';
import { showsLookupIn } from '../src/navigation/embeddedLookup';
import { wordsTableFits } from '../src/utils/wordsTable';

vi.mock('react-native', () => ({ useWindowDimensions: () => ({ width: 0, height: 0 }), Platform: { OS: 'web' } }));

describe('sidebar collapses when Words and the Word Editor do not both fit', () => {
  it('needs room only on small windows', () => {
    expect(wordsNeedsSidebarRoom(900, 220)).toBe(true);
    expect(wordsNeedsSidebarRoom(1280, 220)).toBe(false);
  });

  it('keeps the list at 360px, narrowing the editor once collapsing is not enough', () => {
    expect(wordsPanelWidth(1280, 220)).toBe(440);
    expect(wordsListWidth(900, { wide: true, sidebarWidth: 64, panelOpen: true })).toBe(364);
    expect(wordsPanelWidth(800, 64)).toBe(344);
    expect(wordsPanelWidth(700, 64)).toBe(300);
  });

  it('squeezes without touching the saved choice, and the button wins', () => {
    const { setSqueezed, setCollapsed } = useSidebarWidth.getState();
    setSqueezed(true);
    expect(sidebarWidthOf(useSidebarWidth.getState())).toBe(64);
    expect(useSidebarWidth.getState().collapsed).toBe(false);
    setCollapsed(false);
    expect(sidebarWidthOf(useSidebarWidth.getState())).toBe(220);
  });

  it('counts only the screen that hosts the editor', () => {
    expect(showsLookupIn({ hosted: 'Words', params: { word: 'a' } as any }, 'Words')).toBe(true);
    expect(showsLookupIn({ hosted: 'Learn', params: { word: 'a' } as any }, 'Words')).toBe(false);
  });
});

describe('Saved words draw as table rows only when the columns fit', () => {
  it('falls back to cards in a narrow list', () => {
    expect(wordsTableFits(1028, true)).toBe(true);
    expect(wordsTableFits(588, true)).toBe(false);
    expect(wordsTableFits(648, false)).toBe(true);
    expect(wordsTableFits(364, false)).toBe(false);
  });
});

vi.mock('react-native', () => ({ useWindowDimensions: () => ({ width: 1000 }) }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
  },
}));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clampSidebarWidth, useSidebarWidth, SIDE_NAV_WIDTH, SIDEBAR_WIDTH_KEY } from '../src/hooks/useLayout';

describe('resizable web sidebar', () => {
  it('keeps the dragged width between 180 and 480', () => {
    expect(clampSidebarWidth(50)).toBe(180);
    expect(clampSidebarWidth(900)).toBe(480);
    expect(clampSidebarWidth(300.4)).toBe(300);
    expect(clampSidebarWidth('x')).toBe(SIDE_NAV_WIDTH);
  });
  it('sets and saves the width', () => {
    useSidebarWidth.getState().setWidth(320);
    expect(useSidebarWidth.getState().width).toBe(320);
    useSidebarWidth.getState().save();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(SIDEBAR_WIDTH_KEY, '320');
  });
});

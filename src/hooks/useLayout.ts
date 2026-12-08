import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useWindowDimensions } from 'react-native';

export const WIDE_BREAKPOINT = 768;
export const SIDE_NAV_WIDTH = 220;
export const SIDE_NAV_MIN_WIDTH = 180;
export const SIDE_NAV_MAX_WIDTH = 480;
export const SIDEBAR_WIDTH_KEY = '@lyricsionary_sidebar_width';

/** Keeps a dragged sidebar width between the min and max (and a whole number); anything else gives the default */
export function clampSidebarWidth(value: unknown): number {
  if (typeof value !== 'number' || !isFinite(value)) return SIDE_NAV_WIDTH;
  return Math.round(Math.min(SIDE_NAV_MAX_WIDTH, Math.max(SIDE_NAV_MIN_WIDTH, value)));
}

interface SidebarWidthState {
  width: number;
  setWidth: (w: number) => void;
  save: () => void;
}

// Shared by the sidebar and the screens beside it, so they move together while dragging
export const useSidebarWidth = create<SidebarWidthState>((set, get) => ({
  width: SIDE_NAV_WIDTH,
  setWidth: (w) => set({ width: clampSidebarWidth(w) }),
  save: () => {
    AsyncStorage.setItem(SIDEBAR_WIDTH_KEY, JSON.stringify(get().width)).catch((e) =>
      console.error('Failed to save sidebar width', e),
    );
  },
}));

AsyncStorage.getItem(SIDEBAR_WIDTH_KEY)
  .then((json) => {
    if (json !== null) useSidebarWidth.setState({ width: clampSidebarWidth(JSON.parse(json)) });
  })
  .catch((e) => console.error('Failed to load sidebar width', e));

export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return width >= WIDE_BREAKPOINT;
}

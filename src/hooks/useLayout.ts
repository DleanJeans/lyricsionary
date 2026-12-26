import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { useWindowDimensions } from 'react-native';

export const WIDE_BREAKPOINT = 768;
export const SIDE_NAV_WIDTH = 220;
export const SIDE_NAV_MIN_WIDTH = 180;
export const SIDE_NAV_MAX_WIDTH = 480;
export const SIDEBAR_WIDTH_KEY = '@lyricsionary_sidebar_width';
/** The collapsed sidebar: one column of icons (LYR-248) */
export const SIDE_NAV_COLLAPSED_WIDTH = 64;
export const SIDEBAR_COLLAPSED_KEY = '@lyricsionary_sidebar_collapsed';
export const SIDEBAR_ANIMATION_MS = 200;

/** Keeps a dragged sidebar width between the min and max (and a whole number); anything else gives the default */
export function clampSidebarWidth(value: unknown): number {
  if (typeof value !== 'number' || !isFinite(value)) return SIDE_NAV_WIDTH;
  return Math.round(Math.min(SIDE_NAV_MAX_WIDTH, Math.max(SIDE_NAV_MIN_WIDTH, value)));
}

interface SidebarWidthState {
  width: number;
  setWidth: (w: number) => void;
  save: () => void;
  /** Collapsed to icons only; `width` keeps the expanded width for when it opens again */
  collapsed: boolean;
  /** True while the width change animates, so dragging and window resizes stay instant */
  animating: boolean;
  setCollapsed: (collapsed: boolean) => void;
  /** Collapsed by itself to make room (Words with the Word Editor open); not saved, the user's choice is kept */
  squeezed: boolean;
  setSqueezed: (squeezed: boolean) => void;
}

/** Whether the sidebar shows as icons only, by the user's choice or to make room */
export const isSidebarCollapsed = (s: Pick<SidebarWidthState, 'collapsed' | 'squeezed'>) => s.collapsed || s.squeezed;

/** The room the sidebar takes right now */
export const sidebarWidthOf = (s: Pick<SidebarWidthState, 'width' | 'collapsed' | 'squeezed'>) =>
  isSidebarCollapsed(s) ? SIDE_NAV_COLLAPSED_WIDTH : s.width;

let animationTimer: ReturnType<typeof setTimeout> | undefined;

// Shared by the sidebar and the screens beside it, so they move together while dragging
export const useSidebarWidth = create<SidebarWidthState>((set, get) => ({
  width: SIDE_NAV_WIDTH,
  setWidth: (w) => set({ width: clampSidebarWidth(w) }),
  save: () => {
    AsyncStorage.setItem(SIDEBAR_WIDTH_KEY, JSON.stringify(get().width)).catch((e) =>
      console.error('Failed to save sidebar width', e),
    );
  },
  collapsed: false,
  animating: false,
  setCollapsed: (collapsed) => {
    clearTimeout(animationTimer);
    // The button wins over making room, so an expand while squeezed sticks
    set({ collapsed, squeezed: false, animating: true });
    animationTimer = setTimeout(() => set({ animating: false }), SIDEBAR_ANIMATION_MS);
    AsyncStorage.setItem(SIDEBAR_COLLAPSED_KEY, JSON.stringify(collapsed)).catch((e) =>
      console.error('Failed to save the collapsed sidebar', e),
    );
  },
  squeezed: false,
  setSqueezed: (squeezed) => {
    if (get().squeezed === squeezed) return;
    clearTimeout(animationTimer);
    set({ squeezed, animating: true });
    animationTimer = setTimeout(() => set({ animating: false }), SIDEBAR_ANIMATION_MS);
  },
}));

AsyncStorage.getItem(SIDEBAR_WIDTH_KEY)
  .then((json) => {
    if (json !== null) useSidebarWidth.setState({ width: clampSidebarWidth(JSON.parse(json)) });
  })
  .catch((e) => console.error('Failed to load sidebar width', e));

AsyncStorage.getItem(SIDEBAR_COLLAPSED_KEY)
  .then((json) => {
    if (json !== null) useSidebarWidth.setState({ collapsed: JSON.parse(json) === true });
  })
  .catch((e) => console.error('Failed to load the collapsed sidebar', e));

/** Web's CSS transition for `property` while the sidebar collapses or expands, else nothing */
export function useSidebarTransition(property: 'width' | 'padding-left'): object | undefined {
  const animating = useSidebarWidth((s) => s.animating);
  return animating ? { transitionProperty: property, transitionDuration: `${SIDEBAR_ANIMATION_MS}ms` } : undefined;
}

export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return width >= WIDE_BREAKPOINT;
}

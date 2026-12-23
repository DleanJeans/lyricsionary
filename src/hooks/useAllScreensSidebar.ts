import { Platform } from 'react-native';
import { useIsWide } from './useLayout';
import { sidebarShowsAllScreens } from '../utils/appMode';

/** Whether the sidebar lists every screen (LYR-295, wide web) */
export function useAllScreensSidebar() {
  return sidebarShowsAllScreens(Platform.OS, useIsWide());
}

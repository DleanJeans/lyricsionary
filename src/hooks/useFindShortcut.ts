import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { isFindShortcut } from '../utils/findShortcut';

// Web: Ctrl+F / Cmd+F calls onFind (instead of the browser's find) while the screen is focused
export function useFindShortcut(isFocused: () => boolean, onFind: () => void) {
  const latest = useRef({ isFocused, onFind });
  latest.current = { isFocused, onFind };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (!isFindShortcut(e) || !latest.current.isFocused()) return;
      e.preventDefault();
      latest.current.onFind();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

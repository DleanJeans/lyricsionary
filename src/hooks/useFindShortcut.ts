import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { isFindShortcut } from '../utils/findShortcut';

// Web: Ctrl+F / Cmd+F calls onFind (instead of the browser's find) and Esc calls onClose while the search
// is open, both only while the screen is focused
export function useFindShortcut(isFocused: () => boolean, onFind: () => void, searchOpen: boolean, onClose: () => void) {
  const latest = useRef({ isFocused, onFind, searchOpen, onClose });
  latest.current = { isFocused, onFind, searchOpen, onClose };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const cur = latest.current;
      if (!cur.isFocused()) return;
      if (e.key === 'Escape' && cur.searchOpen) {
        e.preventDefault();
        cur.onClose();
      } else if (isFindShortcut(e)) {
        e.preventDefault();
        cur.onFind();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { findShortcutAction } from '../utils/findShortcut';

interface FindShortcut {
  /** Whether the screen is the one in use; the keys are left alone elsewhere */
  isFocused: () => boolean;
  /** Opens the search, or puts the cursor back in it when it's open */
  onFind: () => void;
  searchOpen: boolean;
  onClose: () => void;
  /** Off when there is nothing to search yet: Ctrl+F is then the browser's */
  canFind?: boolean;
}

/** Web: Ctrl+F / Cmd+F opens the screen's search instead of the browser's find, and Esc closes it */
export function useFindShortcut(options: FindShortcut) {
  const latest = useRef(options);
  latest.current = options;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const { isFocused, onFind, searchOpen, onClose, canFind = true } = latest.current;
      const action = findShortcutAction(e, { focused: isFocused(), canFind, searchOpen });
      if (!action) return;
      e.preventDefault();
      if (action === 'close') onClose();
      else onFind();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

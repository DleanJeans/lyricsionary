import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type { BookListener } from '../utils/books/listen';

/** What a key does while the voice reads: never while typing, and Space stays a pressed button's own */
export function listenKey(key: string, on: { typing: boolean; button: boolean; modified: boolean }): 'toggle' | 'back' | 'next' | null {
  if (on.typing || on.modified) return null;
  if (key === ' ') return on.button ? null : 'toggle';
  return key === 'ArrowLeft' ? 'back' : key === 'ArrowRight' ? 'next' : null;
}

/** Web: Space plays and pauses the voice, the arrows go back and on by a sentence (LYR-419) */
export function useListenKeys(listener: BookListener, active: boolean) {
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return;
      const target = e.target as HTMLElement | null;
      const act = listenKey(e.key, {
        typing: !!target?.closest?.('input, textarea, select, [contenteditable="true"], [role="slider"]'),
        button: !!target?.closest?.('button, a, [role="button"], [role="switch"], [role="radio"]'),
        modified: e.ctrlKey || e.metaKey || e.altKey || e.shiftKey,
      });
      if (!act) return;
      e.preventDefault();
      listener[act]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [listener]);
}

import { useRef } from 'react';

/**
 * The array from the last render when it holds the same items in the same order, so a list given it
 * (or a memo depending on it) isn't redrawn just because the array was filtered again
 */
export function useStableArray<T>(items: T[]): T[] {
  const last = useRef(items);
  const prev = last.current;
  if (prev !== items && (prev.length !== items.length || items.some((item, i) => item !== prev[i]))) last.current = items;
  return last.current;
}

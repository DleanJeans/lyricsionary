import { NavigationContext } from '@react-navigation/native';
import { createContext, useContext, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { onShownAgain } from '../utils/shownAgain';

type StoreState = ReturnType<typeof useStore.getState>;

/** True around a part that's out of sight without being a screen, like the closed sidebar */
export const StoreHiddenContext = createContext(false);

/**
 * useStore for a screen that's out of sight most of the time, like Songs or Words while Learn is open:
 * its value stays as it was while another screen is shown, so saving or ignoring a word in Learn doesn't
 * count every song's words again behind it. Outside a screen (no navigation), it's just useStore.
 *
 * Going back shows the screen as it was left, at once, and it catches up right after (onShownAgain, LYR-333).
 * What the screen draws until then, e.g. its focus state, still gets the value it was left with: `caughtUp` is
 * state, so only the catching up itself, which React splits into small pieces, draws with the new one.
 */
export function useStoreWhileShown<T>(selector: (state: StoreState) => T): T {
  const navigation = useContext(NavigationContext);
  const hidden = useContext(StoreHiddenContext);
  // Counts the times the screen was left (it starts at -1 out of sight); it shows once `caughtUp` is the same
  const [caughtUp, setCaughtUp] = useState(0);
  const left = useRef<number | null>(null);
  if (left.current === null) left.current = navigation && !navigation.isFocused() ? -1 : 0;
  const kept = useRef<{ value: T } | null>(null);

  const value = useStore((state) => {
    const shown = left.current === caughtUp && !hidden;
    return shown || !kept.current ? selector(state) : kept.current.value;
  });

  // What is on screen is what stays there once it's left
  const latest = useRef({ selector, caughtUp });
  useLayoutEffect(() => {
    kept.current = { value };
    latest.current = { selector, caughtUp };
  });

  useEffect(() => {
    if (!navigation) return;
    return onShownAgain(
      navigation,
      () => {
        if (left.current === latest.current.caughtUp) return;
        // Nothing changed meanwhile: it follows the store again without being drawn
        if (kept.current && latest.current.selector(useStore.getState()) === kept.current.value) left.current = latest.current.caughtUp;
        else setCaughtUp(left.current!);
      },
      () => {
        left.current = nextLeft();
      },
    );
  }, [navigation]);

  return value;
}

/**
 * The saved words for something counted from all of them, like the sidebar's streaks: a changed word shows everywhere
 * else first, then this follows with its counting (LYR-513)
 */
export const useWordsLater = () => useDeferredValue(useStoreWhileShown((state) => state.words));

let leaves = 0;
/** A number no screen has caught up to yet */
const nextLeft = () => ++leaves;

import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useAnimatedKeyboard, useAnimatedReaction } from 'react-native-reanimated';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { createKeyboardTracker } from '../utils/keyboardTop';

const isAndroid = Platform.OS === 'android';

/** The keyboard's height as it slides in and out, from the bottom of the window (the app draws under both system bars) */
function useAndroidKeyboardHeight(onHeight: (height: number) => void) {
  const { height } = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  useAnimatedReaction(
    () => height.value,
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(onHeight, now);
    },
  );
}

// Picked once per platform, so the hooks called never change
const useLiveKeyboardHeight = isAndroid ? useAndroidKeyboardHeight : () => {};

/** The top edge of the keyboard on the screen, or null while it's hidden (LYR-416) */
export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);
  const frame = useSafeAreaFrame();
  const bottom = useRef(0);
  bottom.current = frame.y + frame.height;
  const [tracker] = useState(() => createKeyboardTracker({ bottom: () => bottom.current, onTop: setTop, canComeEarly: isAndroid }));
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => tracker.shown(e.endCoordinates));
    const hide = Keyboard.addListener('keyboardDidHide', () => tracker.hidden());
    return () => {
      show.remove();
      hide.remove();
      tracker.stop();
    };
  }, [tracker]);
  useLiveKeyboardHeight(useCallback((height: number) => tracker.height(height), [tracker]));
  return top;
}

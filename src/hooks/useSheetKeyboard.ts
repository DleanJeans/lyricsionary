import { Platform } from 'react-native';
import { KeyboardState, useAnimatedKeyboard, useSharedValue, type AnimatedKeyboardInfo } from 'react-native-reanimated';

/** The browser resizes its page for the keyboard itself */
function useNoKeyboard(): AnimatedKeyboardInfo {
  return { height: useSharedValue(0), state: useSharedValue<KeyboardState>(KeyboardState.CLOSED) };
}

const useLiveKeyboard = () => useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });

/** The keyboard's height and state on the UI thread, frame by frame as it slides; picked once per platform */
export const useSheetKeyboard: () => AnimatedKeyboardInfo = Platform.OS === 'web' ? useNoKeyboard : useLiveKeyboard;

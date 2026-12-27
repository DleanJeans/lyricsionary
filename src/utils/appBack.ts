import { BackHandler, Platform } from 'react-native';

// What "back" closes, on both phones. Android has its Back button; an iPhone has none, and React Native's
// BackHandler never fires there, so the app keeps the listeners itself for the swipe from the left edge
// (components/SwipeBack, LYR-536). Every screen's back listener is added here, never on BackHandler directly

type Listener = () => boolean | null | undefined;

const listeners: Listener[] = [];

export const appBack = {
  addEventListener(_event: 'hardwareBackPress', listener: Listener): { remove: () => void } {
    if (Platform.OS !== 'ios') return BackHandler.addEventListener('hardwareBackPress', listener);
    listeners.push(listener);
    return {
      remove: () => {
        const at = listeners.lastIndexOf(listener);
        if (at >= 0) listeners.splice(at, 1);
      },
    };
  },
};

/** An iPhone's swipe back: the newest listener first, as Android does. False when nothing had anything to close */
export function pressBack(): boolean {
  return [...listeners].reverse().some((listener) => !!listener());
}

import { Platform } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

/** A finger is on something that drags sideways itself */
export const sidewaysTaken = makeMutable(false);
const take = () => {
  sidewaysTaken.value = true;
};
const free = () => {
  sidewaysTaken.value = false;
};

/**
 * Spread on a view that drags or scrolls sideways (a slider, a horizontal list, a web page), so an iPhone's swipe back
 * from the middle of the screen leaves it alone (LYR-613). The left edge still goes back over it
 */
export const sidewaysTouch = Platform.OS === 'ios' ? { onTouchStart: take, onTouchEnd: free, onTouchCancel: free } : {};

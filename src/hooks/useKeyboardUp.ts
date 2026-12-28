import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Whether the phone's keyboard is up, told as it starts to move on iPhone. The web app never hears of it */
export function useKeyboardUp() {
  const [up, setUp] = useState(() => !!Keyboard.isVisible?.());
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setUp(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return up;
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { Keyboard, Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { makeMutable } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { pressBack } from '../utils/appBack';
import { isSwipeBack, swipeBackMove } from '../utils/swipeBack';
import { sidewaysTaken } from '../utils/sidewaysTouch';

/** While the keyboard is up a drag may be moving the text's cursor, so only the left edge goes back */
const typing = makeMutable(false);
const start = makeMutable({ x: 0, y: 0 });

const BackContext = createContext<() => void>(pressBack);

/** What a swipe back does where this is used: a drag across words that began on empty space asks it */
export const useSwipeBack = () => useContext(BackContext);

/**
 * An iPhone's swipe right to go back (LYR-536): from the left edge, or from any spot with nothing that drags sideways
 * itself (LYR-613, utils/sidewaysTouch). A full screen Modal is over the app's own SwipeBack, so it needs one of its
 * own with `onBack`
 */
export default function SwipeBack({ onBack = pressBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  return <Swipe onBack={onBack}>{children}</Swipe>;
}

function Swipe({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  const back = useRef(onBack);
  back.current = onBack;
  const goBack = useCallback(() => back.current(), []);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardWillShow', () => (typing.value = true));
    const hidden = Keyboard.addListener('keyboardWillHide', () => (typing.value = false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const swipe = useMemo(() => {
    const ended = (dx: number, velocityX: number) => {
      if (isSwipeBack(dx, velocityX)) goBack();
    };
    return Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e) => {
        'worklet';
        if (e.numberOfTouches === 1) start.value = { x: e.allTouches[0].absoluteX, y: e.allTouches[0].absoluteY };
      })
      .onTouchesMove((e, manager) => {
        'worklet';
        // 2: begun, and neither taken nor left yet (State.BEGAN)
        if (e.state !== 2) return;
        const touch = e.allTouches[0];
        const what =
          e.numberOfTouches > 1
            ? 'leave'
            : swipeBackMove(start.value.x, sidewaysTaken.value || typing.value, touch.absoluteX - start.value.x, touch.absoluteY - start.value.y);
        if (what === 'take') manager.activate();
        else if (what === 'leave') manager.fail();
      })
      .onEnd((e, success) => {
        if (success) scheduleOnRN(ended, e.absoluteX - start.value.x, e.velocityX);
      })
      .onFinalize(() => {
        sidewaysTaken.value = false;
      });
  }, [goBack]);
  return (
    <BackContext.Provider value={goBack}>
      <GestureDetector gesture={swipe}>
        <View style={{ flex: 1 }} collapsable={false}>
          {children}
        </View>
      </GestureDetector>
    </BackContext.Provider>
  );
}

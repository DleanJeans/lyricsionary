import React, { useMemo, useRef } from 'react';
import { Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { pressBack } from '../utils/appBack';
import { isSwipeBack, SWIPE_BACK_EDGE, SWIPE_BACK_START } from '../utils/swipeBack';

/**
 * An iPhone's swipe right from the left edge to go back (LYR-536). Only from the edge, so it leaves alone dragging
 * across words, row swipes and the sidebar. A full screen Modal is over the app's own SwipeBack, so it needs one of
 * its own with `onBack`
 */
export default function SwipeBack({ onBack = pressBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  return <EdgeSwipe onBack={onBack}>{children}</EdgeSwipe>;
}

function EdgeSwipe({ onBack, children }: { onBack: () => void; children: React.ReactNode }) {
  const back = useRef(onBack);
  back.current = onBack;
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .hitSlop({ left: 0, width: SWIPE_BACK_EDGE })
        .activeOffsetX(SWIPE_BACK_START)
        .failOffsetY([-SWIPE_BACK_START, SWIPE_BACK_START])
        .onEnd((e, success) => {
          if (success && isSwipeBack(e.translationX, e.velocityX)) back.current();
        }),
    [],
  );
  return (
    <GestureDetector gesture={swipe}>
      <View style={{ flex: 1 }} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}

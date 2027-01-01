import { Platform } from 'react-native';
import type { GestureType, PanGesture } from 'react-native-gesture-handler';
import { makeMutable } from 'react-native-reanimated';
import { SIDEBAR_SWIPE_START, sidebarSwipe } from '../utils/sidebarSwipe';

/** The phone sidebar's swipe, for the drags that wait for it (sidebarFirst) */
const swipeRef: { current: GestureType | undefined } = { current: undefined };
/** Further than any finger goes: no limit */
const FAR = 10000;
const start = makeMutable({ x: 0, y: 0 });

/**
 * The drawer gives up its swipe at 5 points up or down, which a thumb's arc nearly always reaches, and a drag across
 * words is asked first on Android, so words were selected in place of opening the sidebar (LYR-609). Its own rule
 * instead: utils/sidebarSwipe
 */
const configure = (open: boolean) => (gesture: PanGesture) => {
  gesture.withRef(swipeRef);
  // The iPhone's recognizers sort it out by distance: this one starts before the words' does
  if (Platform.OS !== 'android') {
    gesture.activeOffsetX([-SIDEBAR_SWIPE_START, open ? SIDEBAR_SWIPE_START : FAR]).failOffsetX([-FAR, open ? FAR : SIDEBAR_SWIPE_START]);
    return gesture.failOffsetY([-16, 16]);
  }
  return gesture
    .manualActivation(true)
    .failOffsetY([-FAR, FAR])
    .onTouchesDown((e) => {
      'worklet';
      if (e.numberOfTouches === 1) start.value = { x: e.allTouches[0].absoluteX, y: e.allTouches[0].absoluteY };
    })
    .onTouchesMove((e, manager) => {
      'worklet';
      // 2: begun, and neither taken nor left yet (State.BEGAN)
      if (e.state !== 2) return;
      const touch = e.allTouches[0];
      const what = e.numberOfTouches > 1 ? 'leave' : sidebarSwipe(open, touch.absoluteX - start.value.x, touch.absoluteY - start.value.y);
      if (what === 'take') manager.activate();
      else if (what === 'leave') manager.fail();
    });
};

/** The drawer's `configureGestureHandler`: kept, since a new one sets the gesture up again */
export const closedSidebarGesture = configure(false);
export const openSidebarGesture = configure(true);

/**
 * For every drag across words: near the right edge it waits until the sidebar has left the touch to it. Android only.
 * There a drag the finger didn't start by the edge never waits, as the sidebar isn't asked at all
 */
export function sidebarFirst(drag: PanGesture): PanGesture {
  return Platform.OS === 'android' ? drag.requireExternalGestureToFail(swipeRef as { current: GestureType }) : drag;
}

/** For a drag sideways that must not open the sidebar, even by the edge it opens from: the sidebar waits for it to fail */
export function beforeSidebar(drag: PanGesture): PanGesture {
  return Platform.OS === 'web' ? drag : drag.blocksExternalGesture(swipeRef as { current: GestureType });
}

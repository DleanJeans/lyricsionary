import React, { useContext, useDeferredValue, useMemo, useRef } from 'react';
import { StyleSheet, type Animated, type StyleProp, type ViewStyle } from 'react-native';
import { StoreHiddenContext } from '../hooks/useStoreWhileShown';
import SlidingView from './SlidingView';

/**
 * One tab's content (LYR-306). It's built the first time its tab opens, then stays, so what was picked or typed in
 * it is still there after looking at another tab. While hidden it doesn't count the saved words again, and what
 * changes in it is drawn after the tab on screen, a piece at a time: Word Details' sentence cards held up every
 * change made on its other tabs (LYR-398).
 */
export default function TabPane({ shown, leaving = false, slide, children }: {
  shown: boolean;
  /** Sliding out after another tab was picked: still on screen, lying over the one coming in */
  leaving?: boolean;
  /** Moves it sideways (useTabSlide) */
  slide?: Animated.WithAnimatedValue<StyleProp<ViewStyle>>;
  children: React.ReactNode;
}) {
  const hiddenAround = useContext(StoreHiddenContext);
  const later = useDeferredValue(children);
  const opened = useRef(false);
  if (shown) opened.current = true;
  const hidden = !shown && !leaving;
  const style = useMemo(() => [styles.pane, hidden && styles.hidden, leaving && styles.leaving, slide], [hidden, leaving, slide]);
  if (!opened.current) return null;
  return (
    <StoreHiddenContext.Provider value={hiddenAround || !shown}>
      <SlidingView style={style} pointerEvents={leaving ? 'none' : 'auto'}>
        {shown ? children : later}
      </SlidingView>
    </StoreHiddenContext.Provider>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1 },
  hidden: { display: 'none' },
  leaving: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});

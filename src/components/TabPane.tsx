import React, { useContext, useDeferredValue, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { StoreHiddenContext } from '../hooks/useStoreWhileShown';

/**
 * One tab's content (LYR-306). It's built the first time its tab opens, then stays, so what was picked or typed in
 * it is still there after looking at another tab. While hidden it doesn't count the saved words again, and what
 * changes in it is drawn after the tab on screen, a piece at a time: Word Details' sentence cards held up every
 * change made on its other tabs (LYR-398).
 */
export default function TabPane({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  const hiddenAround = useContext(StoreHiddenContext);
  const later = useDeferredValue(children);
  const opened = useRef(false);
  if (shown) opened.current = true;
  if (!opened.current) return null;
  return (
    <StoreHiddenContext.Provider value={hiddenAround || !shown}>
      <View style={[styles.pane, !shown && styles.hidden]}>{shown ? children : later}</View>
    </StoreHiddenContext.Provider>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1 },
  hidden: { display: 'none' },
});

import React, { useRef, useState } from 'react';
import { Platform, Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';
import AppModal from './AppModal';
import { Colors } from '../constants/theme';

const POPOVER_WIDTH = 270;
/** Clear of what opened it, so it stays visible and tapping it again (the backdrop) closes the popover */
const POPOVER_GAP = 14;
const EDGE = 12;

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where a popover opens: put `ref` on the button, and `anchor` and `close` on the Popover */
export function usePopover() {
  const ref = useRef<View>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  return {
    ref,
    anchor,
    open: () => ref.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height })),
    close: () => setAnchor(null),
  };
}

/**
 * A small card under a button, with an arrow pointing at it: Learn's Spotify menu and the quiz's song pill (LYR-347).
 * `above` puts it over a button at the bottom of the screen, that far up from it.
 * `over` puts it right over its button, centred on it, like a speech bubble (LYR-451).
 */
export default function Popover({ anchor, onClose, width = POPOVER_WIDTH, above, over, children }: { anchor: Anchor | null; onClose: () => void; width?: number; above?: number; over?: boolean; children: React.ReactNode }) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  // On Android the translucent Modal starts above the status bar, but measureInWindow doesn't count it
  const statusBarOffset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  // `over` is placed by its own height, in the same coordinates as below, so it stays hidden until measured
  const [cardHeight, setCardHeight] = useState(0);
  const wanted = anchor ? anchor.x + (over ? (anchor.width + width) / 2 : anchor.width) - width : 0;
  const left = anchor ? Math.max(EDGE, Math.min(wanted, screenWidth - width - EDGE)) : 0;
  const position = !anchor
    ? undefined
    : over
      ? { top: anchor.y + statusBarOffset - POPOVER_GAP - cardHeight, opacity: cardHeight ? 1 : 0 }
      : above
        ? { bottom: screenHeight - anchor.y + above }
        : { top: anchor.y + anchor.height + POPOVER_GAP + statusBarOffset };
  return (
    <AppModal visible={!!anchor} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      {anchor && (
        <View style={[styles.card, position, { left, width }]} onLayout={over ? (e) => setCardHeight(e.nativeEvent.layout.height) : undefined}>
          <View style={[styles.arrow, (!!above || over) && styles.arrowBelow, { left: anchor.x + anchor.width / 2 - left - 6 }]} />
          {children}
        </View>
      )}
    </AppModal>
  );
}

const BORDER = '#3a3a58';

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    backgroundColor: Colors.surfaceLight,
    borderColor: BORDER,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 15,
  },
  arrow: {
    position: 'absolute',
    top: -7,
    width: 12,
    height: 12,
    backgroundColor: Colors.surfaceLight,
    borderLeftWidth: 1,
    borderTopWidth: 1,
    borderColor: BORDER,
    transform: [{ rotate: '45deg' }],
  },
  arrowBelow: { top: 'auto', bottom: -7, transform: [{ rotate: '225deg' }] },
});

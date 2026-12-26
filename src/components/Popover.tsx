import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';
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
 */
export default function Popover({ anchor, onClose, width = POPOVER_WIDTH, above, children }: { anchor: Anchor | null; onClose: () => void; width?: number; above?: number; children: React.ReactNode }) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  // On Android the translucent Modal starts above the status bar, but measureInWindow doesn't count it
  const statusBarOffset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const left = anchor ? Math.max(EDGE, Math.min(anchor.x + anchor.width - width, screenWidth - width - EDGE)) : 0;
  return (
    <Modal visible={!!anchor} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      {anchor && (
        <View style={[styles.card, above ? { bottom: screenHeight - anchor.y + above } : { top: anchor.y + anchor.height + POPOVER_GAP + statusBarOffset }, { left, width }]}>
          <View style={[styles.arrow, !!above && styles.arrowBelow, { left: anchor.x + anchor.width / 2 - left - 6 }]} />
          {children}
        </View>
      )}
    </Modal>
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

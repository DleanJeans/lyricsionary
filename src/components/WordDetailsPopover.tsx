import React, { useEffect, useLayoutEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { type PopoverPlace, popoverPlace } from '../utils/books/wordDetailsPlace';

/** A DOM element on web; RN-web hands one back as a View's ref */
type DomBox = {
  getBoundingClientRect: () => {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  isConnected?: boolean;
};

/**
 * LYR-247: Word Details as a popover by the tapped word, in the book reader on wide web screens. It is the same
 * Word Details as the right panel, in a card that points at the word: under it, or above it when there's more room
 * there. It follows the word as the page scrolls, and closes when the word scrolls out of view, on Esc or on its X.
 * `area` is the reader's page area it sits in (positioned), `anchor` the tapped word's element; the screen hosting
 * the Look Up panel passes Word Details in as `children`.
 */
export default function WordDetailsPopover({
  area,
  anchor,
  onClose,
  children,
}: {
  area: React.RefObject<View | null>;
  anchor: DomBox | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [place, setPlace] = useState<PopoverPlace | null>(null);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const box = area.current as unknown as DomBox | null;
      if (!box || !anchor || anchor.isConnected === false) return;
      const a = box.getBoundingClientRect();
      const w = anchor.getBoundingClientRect();
      const next = popoverPlace(
        {
          x: w.left - a.left,
          y: w.top - a.top,
          width: w.width,
          height: w.height,
        },
        {
          width: a.width,
          height: a.height,
        },
      );
      if (!next) onClose();
      else setPlace(next);
    };
    const later = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // Capture: the page scrolls inside its own list, whose scroll events don't bubble to the window
    window.addEventListener('scroll', later, true);
    window.addEventListener('resize', later);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later, true);
      window.removeEventListener('resize', later);
    };
  }, [
    anchor,
    area,
    onClose,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    onClose,
  ]);

  if (!place) return null;
  return (
    <View
      style={[
        styles.popover,
        {
          left: place.left,
          top: place.top,
          height: place.height,
          width: place.width,
        },
      ]}
      accessibilityRole="none"
    >
      <View
        style={[
          styles.arrow,
          place.below ? styles.arrowUp : styles.arrowDown,
          {
            left: place.arrowX - 8,
          },
        ]}
      />
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  popover: {
    position: 'absolute',
    zIndex: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    ...({
      boxShadow: '0 20px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(162, 155, 254, 0.1)',
    } as object),
  },
  inner: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  // A small square turned 45°, half of it showing past the card's edge
  arrow: {
    position: 'absolute',
    width: 16,
    height: 16,
    transform: [
      {
        rotate: '45deg',
      },
    ],
    borderColor: Colors.border,
    zIndex: 1,
  },
  // Over the word: the arrow points up from Word Details' header, so it takes the header's color
  arrowUp: {
    top: -9,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderLeftWidth: 1,
  },
  arrowDown: {
    bottom: -9,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderRightWidth: 1,
  },
});

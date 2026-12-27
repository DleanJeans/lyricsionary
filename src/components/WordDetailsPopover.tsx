import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Colors } from '../constants/theme';
import { useResizeDrag } from '../hooks/useResizeDrag';
import { usePersistedState } from '../hooks/usePersistedState';
import { isPopoverSize, type PopoverEdge, popoverEdges, type PopoverPlace, popoverPlace, type PopoverSize, resizePopover } from '../utils/books/wordDetailsPlace';

const SIZE_KEY = '@lyricsionary_word_popover_size';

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
 * Its edges and corners can be dragged to resize it (LYR-289), and it opens at that size next time.
 * `area` is the reader's page area it sits in (positioned), `anchor` the tapped word's element; the screen hosting
 * the Look Up panel passes Word Details in as `children`.
 */
export default function WordDetailsPopover({
  area,
  anchor,
  onClose,
  fitHeight,
  children,
}: {
  area: React.RefObject<View | null>;
  anchor: DomBox | null;
  onClose: () => void;
  /** As tall as what it holds, the quiz before the Word Editor (LYR-444), instead of the size it was dragged to */
  fitHeight?: number;
  children: React.ReactNode;
}) {
  const [place, setPlace] = useState<PopoverPlace | null>(null);
  const [savedSize, saveSize] = usePersistedState<PopoverSize>(SIZE_KEY, {}, isPopoverSize);
  // While an edge is being dragged; saved once on release
  const [draft, setDraft] = useState<PopoverSize | null>(null);
  const dragged = draft ?? savedSize;
  const size = useMemo(() => (fitHeight ? { ...dragged, height: fitHeight } : dragged), [dragged, fitHeight]);
  // Glides to the quiz's new height, e.g. its result (LYR-537). Only just then, or it would lag behind the scrolled word
  const [resizing, setResizing] = useState(false);
  useEffect(() => {
    if (!fitHeight) return;
    setResizing(true);
    const timer = setTimeout(() => setResizing(false), RESIZE_MS + 50);
    return () => {
      clearTimeout(timer);
      setResizing(false);
    };
  }, [fitHeight]);
  // Set by a drag, so the edge opposite the dragged one stays where it was
  const keptLeft = useRef<number | undefined>(undefined);
  const areaBox = () => (area.current as unknown as DomBox | null)?.getBoundingClientRect();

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
        size,
        keptLeft.current,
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
    size,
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
    // It fades in by its word and out again (LYR-544)
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(150)}
      style={[
        styles.popover,
        {
          left: place.left,
          top: place.top,
          height: place.height,
          width: place.width,
        },
        resizing && styles.resizing,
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
      {popoverEdges(place.below).filter((edge) => !fitHeight || !edge.y).map((edge) => (
        <ResizeHandle
          key={`${edge.x}-${edge.y}`}
          edge={edge}
          place={place}
          onResize={(start, dx, dy, done) => {
            const a = areaBox();
            if (!a) return;
            const next = resizePopover(start, edge, dx, dy, a);
            keptLeft.current = next.left;
            const merged = { ...savedSize, ...next.size };
            setDraft(done ? null : merged);
            if (done) saveSize(merged);
          }}
        />
      ))}
    </Animated.View>
  );
}

/** An invisible strip over one edge (or a square over a corner) that resizes the popover when dragged */
function ResizeHandle({
  edge,
  place,
  onResize,
}: {
  edge: PopoverEdge;
  place: PopoverPlace;
  onResize: (start: PopoverPlace, dx: number, dy: number, done: boolean) => void;
}) {
  const start = useRef(place);
  const cursor = !edge.y ? 'ew-resize' : !edge.x ? 'ns-resize' : (edge.x === 'left') === (edge.y === 'top') ? 'nwse-resize' : 'nesw-resize';
  const drag = useResizeDrag({
    cursor,
    onStart: () => {
      start.current = place;
    },
    onMove: (dx, dy) => onResize(start.current, dx, dy, false),
    // A click that didn't move isn't a resize
    onEnd: (dx, dy) => {
      if (dx || dy) onResize(start.current, dx, dy, true);
    },
  });
  return (
    <View
      {...drag}
      style={[
        styles.handle,
        edge.x ? { [edge.x]: -HANDLE / 2, width: HANDLE } : { left: HANDLE, right: HANDLE },
        edge.y ? { [edge.y]: -HANDLE / 2, height: HANDLE } : { top: HANDLE, bottom: HANDLE },
        edge.x && edge.y ? styles.corner : null,
        { cursor, touchAction: 'none', userSelect: 'none' } as object,
      ]}
    />
  );
}

const HANDLE = 10;
const RESIZE_MS = 250;

const styles = StyleSheet.create({
  handle: {
    position: 'absolute',
    zIndex: 2,
  },
  corner: {
    zIndex: 3,
  },
  resizing: { transitionProperty: 'height, top', transitionDuration: `${RESIZE_MS}ms` } as object,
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

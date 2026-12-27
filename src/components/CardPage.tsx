import React, { useLayoutEffect, useReducer, type ReactNode, type RefObject } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import type { useCardAnchor } from '../hooks/useCardAnchor';

/**
 * The scrolling page of context cards that useCardAnchor keeps in place (LYR-564), with the room it makes and the mark it
 * scrolls the page by. The hook sets those on the views itself and has them drawn the same here after.
 */
export default function CardPage({ anchor, pageKey, hasMeanings, scrollRef, paddingBottom, children, ...props }: Omit<ScrollViewProps, 'contentContainerStyle'> & {
  anchor: ReturnType<typeof useCardAnchor>;
  /** The word shown */
  pageKey: string;
  /** Whether it has meanings above the cards */
  hasMeanings: boolean;
  scrollRef: RefObject<ScrollView | null>;
  paddingBottom: number;
  children: ReactNode;
}) {
  const [drawn, draw] = useReducer((n: number) => n + 1, 0);
  const { drawPad, onPadDrawn } = anchor;
  useLayoutEffect(() => {
    drawPad.current = draw;
    return () => {
      drawPad.current = null;
    };
  }, [drawPad]);
  useLayoutEffect(onPadDrawn, [drawn, onPadDrawn]);
  const { spacer, drawn: room, minHeight, mark } = anchor.padToDraw(pageKey, hasMeanings);
  return (
    <ScrollView
      ref={scrollRef}
      innerViewRef={anchor.pageRef as RefObject<View>}
      {...props}
      {...anchor.scrollProps}
      contentContainerStyle={{ paddingBottom, minHeight }}
    >
      {/* First in the page: maintainVisibleContentPosition goes by it. Nothing to see, and far below the page */}
      {mark !== undefined && (
        <View ref={anchor.markRef} collapsable={false} pointerEvents="none" style={[styles.mark, { top: mark }]} />
      )}
      {mark !== undefined && <View ref={anchor.drawnRef} collapsable={false} style={{ height: room }} />}
      <View ref={anchor.spacerRef} collapsable={false} style={{ marginTop: spacer - room }} />
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  mark: { position: 'absolute', left: 0, width: 1, height: 1 },
});

import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { ScrollView, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';
import { heightToKeep } from '../utils/keptScroll';

const HoldScrollContext = createContext<() => void>(() => {});

/** Called just before something in a KeptScrollView is swapped for what may be shorter, e.g. the next quiz */
export const useHoldScroll = () => useContext(HoldScrollContext);

/**
 * A ScrollView whose scroll doesn't jump when content is swapped for shorter content (LYR-658): held, its content
 * keeps just enough height for where it's scrolled to, the spare room under the last item. The room goes as it's
 * scrolled out of sight.
 */
export default function KeptScrollView({ contentContainerStyle, children, ...props }: Omit<ScrollViewProps, 'onScroll' | 'onLayout' | 'scrollEventThrottle'>) {
  const offset = useRef(0);
  const viewport = useRef(0);
  const kept = useRef(0);
  const [minHeight, setMinHeight] = useState(0);
  const keep = useCallback((height: number) => {
    kept.current = height;
    setMinHeight(height);
  }, []);
  const hold = useCallback(() => keep(heightToKeep(offset.current, viewport.current)), [keep]);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
    const needed = heightToKeep(offset.current, viewport.current);
    if (needed < kept.current) keep(needed);
  };
  const onLayout = (e: LayoutChangeEvent) => {
    viewport.current = e.nativeEvent.layout.height;
  };
  return (
    <HoldScrollContext.Provider value={hold}>
      <ScrollView
        {...props}
        contentContainerStyle={[contentContainerStyle, minHeight > 0 && { minHeight }]}
        onScroll={onScroll}
        onLayout={onLayout}
        scrollEventThrottle={16}
      >
        {children}
      </ScrollView>
    </HoldScrollContext.Provider>
  );
}

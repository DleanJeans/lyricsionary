import { useEffect, useMemo, useRef } from 'react';
import { PanResponder, Platform } from 'react-native';
import { PointerDragHandlers, startPointerDrag } from '../utils/pointerDrag';

/**
 * Props for a View that resizes something when dragged sideways. Web uses pointer events (works in
 * Firefox/Zen too, where PanResponder lost the mouse drag); phones keep PanResponder.
 */
export function useResizeDrag(handlers: PointerDragHandlers): object {
  const ref = useRef(handlers);
  ref.current = handlers;
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);
  return useMemo(() => {
    if (Platform.OS === 'web') {
      return {
        onPointerDown: (e: { nativeEvent?: unknown } & Record<string, unknown>) => {
          stopRef.current?.();
          const ev = (e.nativeEvent ?? e) as Parameters<typeof startPointerDrag>[0];
          stopRef.current = startPointerDrag(
            { clientX: ev.clientX, pointerId: ev.pointerId, button: ev.button, currentTarget: e.currentTarget, preventDefault: () => (e.preventDefault as () => void)?.(), stopPropagation: () => (e.stopPropagation as () => void)?.() },
            {
              onStart: () => ref.current.onStart?.(),
              onMove: (dx) => ref.current.onMove(dx),
              onEnd: (dx) => {
                stopRef.current = null;
                ref.current.onEnd(dx);
              },
            },
            window as never,
          );
        },
      };
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => ref.current.onStart?.(),
      onPanResponderMove: (_e, g) => ref.current.onMove(g.dx),
      onPanResponderRelease: (_e, g) => ref.current.onEnd(g.dx),
      onPanResponderTerminate: (_e, g) => ref.current.onEnd(g.dx),
    }).panHandlers;
  }, []);
}

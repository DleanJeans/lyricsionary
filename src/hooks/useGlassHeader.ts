import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Glass } from '../navigation/floatingTabBar';
import { headerTop } from '../utils/headerTop';

/** Last measured, so a screen opened again has its text in the right place at once */
const measured: Record<string, number> = {};

export interface GlassHeader {
  /** The header is glass now, and the text runs behind it */
  on: boolean;
  /** From the screen's top to the glass */
  top: number;
  /** How far the plain rows are slid up */
  hidden: SharedValue<number>;
  /** The plain rows stay, e.g. while searching, or with the header not glass */
  pinned: SharedValue<boolean>;
  height: SharedValue<number>;
  /** From the screen's top to where the text starts under the whole header; 0 while the header isn't glass or measured */
  room: () => number;
  onRoom: (listener: () => void) => () => void;
  /** Where something over the text is, e.g. `list` for the text itself: together they add up to the room */
  place: (part: string, y: number) => void;
}

/**
 * Read's and Song's header in Liquid Glass (LYR-566). The header keeps its place in the layout, so the sheets that
 * open under it still fit. Only the text reaches up behind it to the screen's top (GlassScroll), with that much room
 * over its first line, and the plain rows slide up out of the way as it's scrolled (GlassRows).
 *
 * Null where there's no Liquid Glass: Android, web, and iPhones before iOS 26. It never turns null or back, so the text
 * isn't mounted anew.
 */
export function useGlassHeader(name: string, { on, pinned, resetKey }: { on: boolean; pinned: boolean; resetKey?: unknown }): GlassHeader | null {
  const insets = useSafeAreaInsets();
  const top = headerTop(Math.max(insets.top, 20));
  const hidden = useSharedValue(0);
  const pinnedNow = useSharedValue(pinned || !on);
  const height = useSharedValue(measured[name] ?? 0);
  const listeners = useRef(new Set<() => void>()).current;
  const parts = useRef<Record<string, number>>({}).current;
  const roomRef = useRef(measured[name] ?? 0);
  const onRef = useRef(on);
  onRef.current = on;
  const topRef = useRef(top);
  topRef.current = top;

  const measure = useCallback(() => {
    if (!onRef.current || parts.list === undefined) return;
    const next = Math.round(Object.values(parts).reduce((sum, y) => sum + y, topRef.current));
    if (next === roomRef.current) return;
    roomRef.current = next;
    measured[name] = next;
    height.value = next;
    for (const listener of [...listeners]) listener();
  }, [name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(measure, [top, measure]);
  // What moves as the header turns to glass is laid out, and measured, by then. What doesn't move isn't measured again
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(measure, 50);
    return () => clearTimeout(timer);
  }, [on, measure]);

  useEffect(() => {
    pinnedNow.value = pinned || !on;
    if (pinned) hidden.value = withTiming(0, { duration: 200 });
  }, [pinned, on]); // eslint-disable-line react-hooks/exhaustive-deps
  // Another chapter or song starts with its header
  useEffect(() => {
    hidden.value = 0;
  }, [resetKey, on]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(
    () =>
      Glass
        ? {
            on,
            top,
            hidden,
            pinned: pinnedNow,
            height,
            room: () => (onRef.current ? roomRef.current : 0),
            onRoom: (listener) => {
              listeners.add(listener);
              return () => void listeners.delete(listener);
            },
            place: (part, y) => {
              parts[part] = y;
              measure();
            },
          }
        : null,
    [on, top], // eslint-disable-line react-hooks/exhaustive-deps
  );
}

/** The room over the text, drawn again when it changes */
export function useGlassRoom(glass: GlassHeader): number {
  const [, draw] = useState(0);
  useEffect(() => glass.onRoom(() => draw((n) => n + 1)), [glass]);
  return glass.room();
}

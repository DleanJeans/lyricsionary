import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { Platform, StatusBar, type ScrollView, type View } from 'react-native';
import { GLASS_BAR_HEIGHT, SOLID_BAR_BELOW } from '../utils/glassHeader';
import { lineOverMenu } from '../utils/lineOverMenu';
import type { GlassHeader } from './useGlassHeader';

/** The line menu open over the lyrics (LYR-585) */
export interface LineMenu {
  lineIndex: number;
  /** The menu's full height and the screen's, once laid out */
  height: number;
  screen: number;
  /** Tells how tall the menu may be; undefined for its full height */
  onMaxHeight: (height: number | undefined) => void;
}

interface Lyrics {
  scroll: RefObject<ScrollView | null>;
  content: RefObject<View | null>;
  lines: RefObject<Map<number, View>>;
  scrollY: RefObject<number>;
  glass?: GlassHeader | null;
  /** Shows the lyrics again, hidden while all the lines come back */
  reveal: () => void;
}

/**
 * Keeps the held line, the only one shown while its menu is open, clear of the menu, and brings the lyrics back to
 * exactly where they were once it closes. Call the result whenever the lyrics' height changes.
 */
export function useLineOverMenu(menu: LineMenu | null | undefined, { scroll, content, lines, scrollY, glass, reveal }: Lyrics): (contentHeight: number) => void {
  const latest = useRef(menu);
  latest.current = menu;
  const contentHeight = useRef(0);
  const before = useRef<{ y: number; hidden: number; height: number } | null>(null);
  const returning = useRef<ReturnType<typeof setTimeout> | null>(null);

  const place = () => {
    const at = latest.current;
    const line = at && lines.current.get(at.lineIndex);
    const view = scroll.current as unknown as View | null;
    if (!at?.height || !line || !view || !content.current) return;
    view.measureInWindow((_x, viewY) => {
      // On Android measureInWindow doesn't count the status bar, which the menu's screen starts above
      const viewTop = viewY + (Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0);
      line.measureLayout(content.current!, (_lx, y, _w, lineHeight) => {
        const now = latest.current;
        if (now?.lineIndex !== at.lineIndex) return;
        const { scrollTo, maxHeight } = lineOverMenu({
          screen: at.screen,
          menu: at.height,
          top: viewTop + (glass?.on ? glass.top + GLASS_BAR_HEIGHT + SOLID_BAR_BELOW : 0),
          lineTop: viewTop + (glass?.room() ?? 0) + y,
          lineHeight,
        });
        at.onMaxHeight(maxHeight);
        scroll.current?.scrollTo({ y: scrollTo, animated: false });
        // The header's plain rows go up with the line, which would pass behind them
        if (glass?.on) glass.hidden.value = Math.min(scrollTo, glass.height.value);
      });
    });
  };

  const goBack = () => {
    const to = before.current;
    if (!to || latest.current) return;
    before.current = null;
    if (returning.current) clearTimeout(returning.current);
    scroll.current?.scrollTo({ y: to.y, animated: false });
    if (glass) glass.hidden.value = to.hidden;
    requestAnimationFrame(reveal);
  };

  const open = !!menu;
  useLayoutEffect(() => {
    if (!open) return;
    // Opened again before the lyrics were back: they still go back to where they first were
    if (returning.current) clearTimeout(returning.current);
    before.current ??= { y: scrollY.current, hidden: glass?.hidden.value ?? 0, height: contentHeight.current };
    return () => {
      // Once all the lines are laid out again, or in a moment if they aren't as tall as before, e.g. one now ignored
      returning.current = setTimeout(goBack, 300);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => () => {
    if (returning.current) clearTimeout(returning.current);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu?.lineIndex, menu?.height, menu?.screen]);

  return (height) => {
    contentHeight.current = height;
    if (latest.current) place();
    else if (before.current && height >= before.current.height - 1) goBack();
  };
}

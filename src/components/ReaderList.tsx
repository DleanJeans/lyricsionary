import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, type ScrollView, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { moreRows, openingRows, rowsOnPage, rowsToKeep, type DrawnRows } from '../utils/books/pageOpen';
import type { ParagraphPair } from '../utils/books/align';
import { GlassScroll } from './GlassHeader';
import type { GlassHeader } from '../hooks/useGlassHeader';
import { FULL_PAGE_SCREENS, useFullPage } from '../services/fullPage';

/** Pages of text kept drawn past the screen, below and above */
const PAGES_BELOW = 4;
const PAGES_ABOVE = 3;
/** Between one page's rows and the next, so taps and scrolling get their turn */
const NEXT_STEP_MS = 30;
/** The opened page is on the screen by then, so the phone has a row to hold in place as others come in above it */
const FIRST_STEP_MS = 100;
/** A row counts as read once it has shown this long */
const SHOWN_MS = 250;
const HOLD_PLACE = { minIndexForVisible: 0 };
/** Under a glass header the first child is the room for it, which never moves */
const HOLD_PLACE_UNDER_GLASS = { minIndexForVisible: 1 };
/** A header that grows over the start of the chapter is laid out by then */
const GROWN_MS = 60;
const isWeb = Platform.OS === 'web';

export interface ReaderListHandle {
  /** `offset`: that much further down the row, from the row's height */
  scrollToRow: (row: number, options?: { animated?: boolean; viewPosition?: number; offset?: (rowHeight: number) => number }) => void;
  /**
   * Where a row is on the page: how far its top is under the page's top, its height and the page's (LYR-419). A row not
   * drawn yet is infinitely far above or below. Null while the page isn't laid out.
   */
  rowPlace: (row: number) => { top: number; height: number; page: number } | null;
  /**
   * Web: notes the line at the top of the page, and returns what scrolls back to it once the text has wrapped to a
   * new width (LYR-459). The phone holds its place by itself.
   */
  keepPlace: () => () => void;
}

interface Props {
  ref?: React.Ref<ReaderListHandle>;
  rows: ParagraphPair[];
  /** Each row's length in characters (rowLengths) */
  lengths: number[];
  /** Characters that fill the page (pageChars) */
  page: number;
  /** The row to open at; read once, so a new place needs a new `key` */
  openAt: number;
  /** The page shows the row it opened at: from here on, what's on screen is the reading place */
  onOpened: () => void;
  /** The rows on the page, once they've stayed there a moment */
  onRowsShown: (rows: ParagraphPair[]) => void;
  renderItem: (info: { item: ParagraphPair; index: number }) => React.ReactNode;
  /** Changes when rows may have to be drawn again */
  extraData: unknown;
  /** While the page scrolls, about ten times a second */
  onScroll?: () => void;
  /** The reader's own hand on the page: a drag, the wheel or the scroll bar, not a jump of the app's */
  onHand?: () => void;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** The Liquid Glass header the page runs behind (LYR-566): the page starts under it, wherever a row is put or looked for */
  glass?: GlassHeader | null;
  /** Shown for a chapter without text */
  empty?: React.ReactNode;
}

/**
 * The reader's page (LYR-338): a chapter's rows, drawn from the one it opens at. FlatList can only jump to a row once
 * it has drawn every row above it, so a reload in the middle of a chapter drew half of it first, and stopped at the
 * end of what was drawn meanwhile. Here the first page drawn is the right one; the rows below and above join it a page
 * at a time, with the text on screen held in place, and a row far from the screen is swapped for its exact height.
 */
export default function ReaderList(props: Props) {
  // A jump to a row not drawn yet opens the list again there
  const [opening, setOpening] = useState({ id: 0, row: props.openAt });
  const reopen = useCallback((row: number) => setOpening((o) => ({ id: o.id + 1, row })), []);
  return <OpenedList key={opening.id} {...props} openAt={opening.row} reopen={reopen} />;
}

function OpenedList({ ref, rows, lengths, page, openAt, onOpened, onRowsShown, renderItem, extraData, onScroll, onHand, style, contentContainerStyle, glass, empty, reopen }: Props & { reopen: (row: number) => void }) {
  const [drawn, setDrawn] = useState<DrawnRows>(() => openingRows(lengths, openAt, page));
  // The rows drawn in full; the others drawn once are blanks of the same height
  const [kept, setKept] = useState<DrawnRows>({ first: 0, last: Infinity });
  const scrollRef = useRef<ScrollView>(null);
  const heights = useRef<(number | undefined)[]>([]);
  const top = useRef(0);
  const offset = useRef(0);
  const pageHeight = useRef(0);
  const opened = useRef(false);
  const target = useRef<{ row: number; animated: boolean; viewPosition: number; offset?: (rowHeight: number) => number } | null>({ row: openAt, animated: false, viewPosition: 0 });
  const shownKey = useRef('');
  const toldScroll = useRef(0);
  const stepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // More of the chapter for a full page screenshot (LYR-628)
  const more = useFullPage((s) => (s.on ? FULL_PAGE_SCREENS : 0));
  const latest = useRef({ rows, lengths, page, drawn, more, onOpened, onRowsShown });
  latest.current = { rows, lengths, page, drawn, more, onOpened, onRowsShown };

  /** Web: how tall the page was right before rows join above it */
  const contentBefore = useRef<number | null>(null);
  const scrollNode = () => (isWeb ? (scrollRef.current?.getScrollableNode() as { scrollHeight: number; scrollTop: number } | null) : null);

  const heightOf = (from: number, to: number) => {
    let sum = 0;
    for (let i = from; i <= to; i++) sum += heights.current[i] ?? 0;
    return sum;
  };
  /** What a glass header covers of the page's top */
  const covered = () => glass?.room() ?? 0;
  const allMeasured = () => {
    // The rows are laid out again once the header is measured
    if (glass?.on && (!covered() || top.current < covered() - 1)) return false;
    const { first, last } = latest.current.drawn;
    for (let i = first; i <= last; i++) if (heights.current[i] === undefined) return false;
    return pageHeight.current > 0;
  };

  const go = () => {
    const to = target.current;
    if (!to || !allMeasured()) return;
    target.current = null;
    const { first } = latest.current.drawn;
    const y = top.current - covered() + heightOf(first, to.row - 1) - to.viewPosition * Math.max(0, pageHeight.current - covered() - (heights.current[to.row] ?? 0)) + (to.offset?.(heights.current[to.row] ?? 0) ?? 0);
    if (opened.current || to.row > first) scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: to.animated });
    if (opened.current) return;
    opened.current = true;
    latest.current.onOpened();
    noteShown();
  };

  // Another page of rows where the screen is close to the end of the ones drawn; below first, where reading goes
  const step = () => {
    stepTimer.current = null;
    if (!opened.current || !allMeasured()) return;
    const now = latest.current;
    const { first, last } = now.drawn;
    const above = offset.current - top.current;
    const below = top.current + heightOf(first, last) - offset.current - pageHeight.current;
    const wantBelow = last < now.rows.length - 1 && below < Math.max(PAGES_BELOW, now.more) * pageHeight.current;
    const wantAbove = first > 0 && above < Math.max(PAGES_ABOVE, now.more) * pageHeight.current;
    if (wantBelow && (!wantAbove || below <= Math.max(above, pageHeight.current))) setDrawn(moreRows(now.drawn, now.lengths, now.page, 'below'));
    else if (wantAbove) {
      contentBefore.current = scrollNode()?.scrollHeight ?? null;
      setDrawn(moreRows(now.drawn, now.lengths, now.page, 'above'));
    }
    setKept((k) => rowsToKeep(k, heights.current, now.drawn, top.current, offset.current, pageHeight.current, now.more));
  };
  const stepSoon = (ms = NEXT_STEP_MS) => {
    if (stepTimer.current === null) stepTimer.current = setTimeout(step, ms);
  };

  useEffect(() => {
    if (opened.current) stepSoon();
  }, [more]);

  const noteShown = () => {
    if (shownTimer.current !== null) return;
    shownTimer.current = setTimeout(() => {
      shownTimer.current = null;
      if (!opened.current) return;
      const now = latest.current;
      const shown = rowsOnPage(heights.current, now.drawn, top.current, offset.current + covered(), pageHeight.current - covered());
      const key = shown.join(',');
      if (key === shownKey.current) return;
      shownKey.current = key;
      now.onRowsShown(shown.map((i) => now.rows[i]).filter(Boolean));
    }, SHOWN_MS);
  };
  useEffect(
    () => () => {
      if (stepTimer.current !== null) clearTimeout(stepTimer.current);
      if (shownTimer.current !== null) clearTimeout(shownTimer.current);
    },
    [],
  );

  const onRowLayout = useCallback((row: number, e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    if (row === latest.current.drawn.first) top.current = y;
    heights.current[row] = height;
    layoutChanged.current();
  }, []);
  const layoutChanged = useRef(() => {});
  layoutChanged.current = () => {
    const wasOpen = opened.current;
    go();
    stepSoon(wasOpen ? NEXT_STEP_MS : FIRST_STEP_MS);
    if (opened.current) noteShown();
  };

  // The phone holds the text where it is as the header grows, e.g. for the search. At the start of the chapter the header
  // pushes it down instead, as nothing could be scrolled up from under it
  useEffect(
    () =>
      glass?.onRoom(() => {
        const atStart = opened.current && latest.current.drawn.first === 0 && offset.current <= 1;
        if (atStart) setTimeout(() => scrollRef.current?.scrollTo({ y: 0, animated: false }), GROWN_MS);
        else layoutChanged.current();
      }),
    [glass],
  );

  // The web can't hold the page in place by itself, so what the rows added above take is scrolled past before it's painted
  useLayoutEffect(() => {
    const node = scrollNode();
    if (node && contentBefore.current !== null) node.scrollTop += node.scrollHeight - contentBefore.current;
    contentBefore.current = null;
  }, [drawn.first]);

  useImperativeHandle(ref, () => ({
    keepPlace: () => {
      const node = scrollNode() as HTMLElement | null;
      if (!node || node.scrollTop <= 0) return () => {};
      const at = node.scrollTop;
      const row = Array.from((node.firstElementChild?.children ?? []) as ArrayLike<HTMLElement>).find((el) => el.offsetTop + el.offsetHeight > at);
      if (!row) return () => {};
      const share = (at - row.offsetTop) / Math.max(1, row.offsetHeight);
      return () => {
        node.scrollTop = row.offsetTop + share * row.offsetHeight;
      };
    },
    scrollToRow: (row, { animated = false, viewPosition = 0, offset } = {}) => {
      if (row < 0 || row >= latest.current.rows.length) return;
      const { first, last } = latest.current.drawn;
      if (row < first || row > last) return reopen(row);
      target.current = { row, animated, viewPosition, offset };
      go();
    },
    rowPlace: (row) => {
      if (!opened.current || !allMeasured()) return null;
      const { first, last } = latest.current.drawn;
      const page = pageHeight.current - covered();
      if (row < first || row > last) return { top: row < first ? -Infinity : Infinity, height: 0, page };
      return { top: top.current + heightOf(first, row - 1) - offset.current - covered(), height: heights.current[row] ?? 0, page };
    },
  }));

  // The browser says when a page scrolls, not who scrolled it, so the wheel, a finger and the scroll bar are listened for
  const handRef = useRef(onHand);
  handRef.current = onHand;
  useEffect(() => {
    const node = isWeb ? (scrollRef.current?.getScrollableNode() as HTMLElement | null) : null;
    if (!node) return;
    const onNode = () => handRef.current?.();
    const kinds = ['wheel', 'touchmove', 'pointerdown'] as const;
    for (const kind of kinds) node.addEventListener(kind, onNode, { passive: true });
    return () => {
      for (const kind of kinds) node.removeEventListener(kind, onNode);
    };
  }, []);

  const children = useMemo(() => {
    const out: React.ReactNode[] = [];
    for (let i = drawn.first; i <= Math.min(drawn.last, rows.length - 1); i++) {
      const height = heights.current[i];
      const blank = height !== undefined && (i < kept.first || i > kept.last);
      out.push(
        <DrawnRow key={i} row={i} onRowLayout={onRowLayout} height={blank ? height : undefined}>
          {blank ? null : renderItem({ item: rows[i], index: i })}
        </DrawnRow>,
      );
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, drawn, kept, renderItem, extraData, onRowLayout]);

  return (
    <GlassScroll
      glass={glass}
      ref={scrollRef}
      style={[style, isWeb && NO_ANCHOR]}
      contentContainerStyle={contentContainerStyle}
      maintainVisibleContentPosition={isWeb ? undefined : glass ? HOLD_PLACE_UNDER_GLASS : HOLD_PLACE}
      // Every scroll event: Android drops the ones closer together than this, and the page's own move when rows join above
      // could be one of them
      scrollEventThrottle={16}
      onLayout={(e) => {
        pageHeight.current = e.nativeEvent.layout.height;
        layoutChanged.current();
      }}
      onScrollBeginDrag={isWeb ? undefined : onHand}
      onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
        offset.current = e.nativeEvent.contentOffset.y;
        const now = Date.now();
        if (now - toldScroll.current >= 100) {
          toldScroll.current = now;
          onScroll?.();
        }
        stepSoon();
        noteShown();
      }}
    >
      {rows.length ? children : empty}
    </GlassScroll>
  );
}

/** The browser's own way of holding a page in place, which would move it a second time */
const NO_ANCHOR = { overflowAnchor: 'none' } as unknown as ViewStyle;

function DrawnRow({ row, height, onRowLayout, children }: { row: number; height?: number; onRowLayout: (row: number, e: LayoutChangeEvent) => void; children: React.ReactNode }) {
  const onLayout = useCallback((e: LayoutChangeEvent) => onRowLayout(row, e), [row, onRowLayout]);
  return (
    <View onLayout={onLayout} style={height === undefined ? undefined : { height }}>
      {children}
    </View>
  );
}

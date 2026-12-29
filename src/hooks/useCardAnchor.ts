import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { Platform, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View } from 'react-native';
import { anchorScroll, findAnchorBlock, foldedScroll, heightOf, isNearTop, keptScroll, pagePlace, staysPut, START_OFFSET, topIn, type CardAnchor } from '../utils/cardAnchor';
import type { WordSenseData } from '../components/WordSenseList';

/**
 * How long a new page is kept on its card while what loads above it moves it about, unless it's touched. Longer on a phone,
 * where Wiktionary can take a while and nothing scrolls the page without a touch
 */
const HOLD_MS = Platform.OS === 'web' ? 5000 : 30_000;

/** How long after an edit a change above the cards is made up for, even with that part in view */
const KEEP_MS = 1500;

/** How long a phone can take to scroll the page */
const PUT_MS = 400;

/** Web scrolls at once, before it draws. A phone gets a scroll a frame or two after what was laid out with it */
const SCROLLS_AT_ONCE = Platform.OS === 'web';

/** Far below any page, so the phone always goes by the mark (see `mark`) */
const MARK_TOP = 100_000;

/** What CardPage draws to put the page where it belongs */
export interface CardPagePad {
  /** The word it's for */
  key: string;
  /** Blank room above */
  spacer: number;
  /** Phone: how much of it was drawn by React, with what it makes up for. The rest is set on a view of its own */
  drawn: number;
  minHeight: number;
  /** Phone: the top of an empty view that goes first in the page. The phone scrolls by as much as it moves */
  mark?: number;
}

const NO_PAD: CardPagePad = { key: '', spacer: 0, drawn: 0, minHeight: 0, mark: SCROLLS_AT_ONCE ? undefined : MARK_TOP };

/**
 * A word looked up from a context card's line opens with that card where it was on screen (LYR-259), and
 * going back does the same. Any other lookup from a line opens at that line's card (LYR-268). The page is
 * held there until it's touched, or for a few seconds.
 *
 * What changes above the cards is made up for in the frame it's drawn (LYR-564): React has laid it out by the time its
 * layout effects run, and what they set is drawn together with it. Waiting for onLayout, the cards jumped for a few
 * frames. On a phone three more things made them jump:
 * - A scroll arrives a frame or two after what was laid out with it. So the blank room above (`spacer`) takes up the
 *   change, out of view, and gives it back at the next touch. What it can't take, the page is scrolled by with its
 *   `mark`: maintainVisibleContentPosition has the phone scroll by as much as that empty view moves, as it draws.
 * - Set as state, it waited for whatever else the effects set, up to the whole Word Editor drawn again. So it's set on
 *   the views themselves (setNativeProps), and CardPage draws the same after.
 * - Even that can be a frame late when another word opens, the most work there is. Its last meanings go, all of them, so how
 *   much goes is known before: that room is drawn by React in the very same go (`drawn`). On a view of its own, as React
 *   Native shows what React is about to set on a view with setNativeProps before the rest of that change.
 * - A page shorter than it's scrolled is pulled up by the phone. So `minHeight` never falls below that.
 */
export function useCardAnchor(
  lookupKey: string,
  senses: WordSenseData[],
  scrollRef: RefObject<ScrollView | null>,
  contentRef: RefObject<View | null>,
  /** The line the word was looked up from, if any */
  start?: Omit<CardAnchor, 'offset'>,
  /** Goes up each time Word Details is opened, so the same lookup opens at its card again */
  visit = 0,
  /** Whether the cards show now: they are in one of Word Details' tabs (LYR-332). Hidden, they can't be measured */
  shown = true,
) {
  const target = useRef<{ key: string; anchor: CardAnchor; until: number; touched: boolean; isStart?: boolean; placed?: boolean; nearTop?: boolean } | null>(null);
  const started = useRef('');
  const startKey = `${lookupKey}\u0001${visit}`;
  if (start && started.current !== startKey) {
    started.current = startKey;
    const held = target.current;
    // A card a tapped word or going back aimed at keeps its own place
    if (!held || held.isStart || (held.key !== lookupKey && Date.now() > held.until)) {
      target.current = { key: lookupKey, anchor: { ...start, offset: START_OFFSET }, until: Date.now() + HOLD_MS, touched: false, isStart: true };
    }
  }
  const cards = useRef(new Map<number, View>());
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const pad = useRef(NO_PAD);
  const drawPad = useRef<(() => void) | null>(null);
  const pageRef = useRef<View>(null);
  const spacerRef = useRef<View>(null);
  const markRef = useRef<View>(null);
  const placed = useRef('');
  // Phone: where the page was last scrolled to. Reports of where it was before that are still on their way
  const put = useRef<{ y: number; until: number } | null>(null);
  const reported = useRef(0);
  const check = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(check.current), []);
  // LYR-564: where the cards began when last drawn, and until when they are kept in place for an edit
  const cardsRef = useRef<View>(null);
  const cardsTop = useRef<{ key: string; y: number } | null>(null);
  /** Holds the meanings above them. And how far those pushed the cards down when last drawn */
  const meaningsRef = useRef<View>(null);
  const meaningsRoom = useRef(0);
  const drawnRef = useRef<View>(null);
  const kept = useRef<{ key: string; until: number } | null>(null);

  const anchor = target.current?.key === lookupKey ? target.current.anchor : undefined;
  const block = anchor ? findAnchorBlock(senses, anchor) : undefined;

  const latest = useRef({ lookupKey, senses, shown, visit });
  latest.current = { lookupKey, senses, shown, visit };
  /** The room made, also while the page opened from one of its cards still shows as it was left */
  const padFor = useCallback((key: string) => {
    const held = target.current;
    return pad.current.key === key || (held?.key === key && !held.isStart) ? pad.current : { ...pad.current, spacer: 0, minHeight: 0 };
  }, []);
  const spacer = useCallback(() => padFor(latest.current.lookupKey).spacer, [padFor]);
  /** What CardPage is to draw: with the meanings gone when another word opened off a card, their room too */
  const padToDraw = (key: string, hasMeanings: boolean): CardPagePad => {
    const now = padFor(key);
    const held = target.current;
    const kept = held?.key === key && !held.isStart && !held.touched;
    if (SCROLLS_AT_ONCE || hasMeanings || !kept) return now;
    return { ...now, spacer: now.spacer + meaningsRoom.current, drawn: now.drawn + meaningsRoom.current };
  };

  useEffect(() => {
    if (target.current && target.current.key !== lookupKey) target.current = null;
  }, [lookupKey]);

  const scrolledTo = (y: number) => {
    scrollY.current = y;
    put.current = { y, until: Date.now() + PUT_MS };
  };

  const place = useCallback((key: string, next: ReturnType<typeof keptScroll>) => {
    const now = padFor(key);
    if (SCROLLS_AT_ONCE) {
      // Room already made at the bottom stays, so Save sliding in under the page doesn't draw it again
      const minHeight = scrollY.current === next.scrollY ? Math.max(now.minHeight, next.minHeight) : next.minHeight;
      if (pad.current.key !== key || now.spacer !== next.spacer || now.minHeight !== minHeight) {
        pad.current = { key, spacer: next.spacer, drawn: 0, minHeight };
        drawPad.current?.();
      }
      scrollY.current = next.scrollY;
      scrollRef.current?.scrollTo({ y: next.scrollY, animated: false });
      return;
    }
    const { spacer: room, by } = pagePlace(next, scrollY.current);
    const minHeight = Math.max(now.minHeight, scrollY.current + Math.max(by, 0) + viewportHeight.current);
    const mark = (now.mark ?? MARK_TOP) + by;
    const same = Math.abs(room - now.spacer) < 0.5 && !by && minHeight === now.minHeight;
    if (!same) {
      if (minHeight !== now.minHeight) pageRef.current?.setNativeProps({ style: { minHeight } });
      if (room !== now.spacer) spacerRef.current?.setNativeProps({ style: { marginTop: room - now.drawn } });
      if (by) markRef.current?.setNativeProps({ style: { top: mark } });
    }
    if (!same || pad.current.key !== key) {
      pad.current = { ...now, key, spacer: room, minHeight, mark };
      drawPad.current?.();
    }
    if (by) scrolledTo(scrollY.current + by);
    // The scroll is the phone's own doing, so it's checked
    const { y } = put.current ?? {};
    clearTimeout(check.current);
    if (y === undefined) return;
    check.current = setTimeout(() => {
      const held = target.current;
      if (!held || held.touched || scrollY.current !== y || Math.abs(reported.current - y) <= 1) return;
      scrollRef.current?.scrollTo({ y, animated: false });
    }, PUT_MS);
  }, [padFor, scrollRef]);

  /** Phone: scrolls the page by the blank room above it, which the person is about to be able to see */
  const giveBack = () => {
    const now = pad.current;
    if (now.mark === undefined || now.key !== latest.current.lookupKey) return;
    const by = Math.floor(Math.min(now.spacer, Math.max(0, scrollY.current)));
    // Until it's scrolled there, the page has to stay tall enough for where it is
    const minHeight = Math.min(now.minHeight, Math.max(0, scrollY.current) + viewportHeight.current);
    if (!by && minHeight === now.minHeight) return;
    pad.current = { ...now, spacer: now.spacer - by, minHeight, mark: now.mark - by };
    drawPad.current?.();
    if (by) scrolledTo(scrollY.current - by);
  };

  /** Puts the page back in its place, if what's above the cards moved them */
  const settle = useCallback((always: boolean) => {
    const held = target.current;
    const { lookupKey: key, senses: blocks, shown: visible, visit } = latest.current;
    const top = visible ? topIn(cardsRef.current, contentRef.current) : undefined;
    const before = cardsTop.current;
    cardsTop.current = top === undefined ? null : { key, y: top };
    if (top !== undefined) {
      meaningsRoom.current = top - (topIn(meaningsRef.current, contentRef.current) ?? top);
      const more = (drawnRef.current?.getBoundingClientRect().height ?? 0) - pad.current.drawn;
      if (more) pad.current = { ...pad.current, spacer: pad.current.spacer + more, drawn: pad.current.drawn + more };
    }
    const room = spacer();
    if (!visible || !held || held.key !== key || held.touched || Date.now() > held.until) {
      if (top === undefined || !before || before.key !== key || Math.abs(top - before.y) < 0.5) return;
      const editing = kept.current?.key === key && Date.now() <= kept.current.until;
      // Blank room above gives way first
      if (!editing && !room && !staysPut(before.y, scrollY.current)) return;
      place(key, keptScroll(scrollY.current, room, top - before.y, viewportHeight.current));
      return;
    }
    const found = findAnchorBlock(blocks, held.anchor);
    const y = found && topIn(cards.current.get(found.uid), contentRef.current);
    if (y === undefined) return;
    // Near the top already: it stays there, under the meanings, rather than scrolling them away. What loads
    // above it later, e.g. Try look up, then moves it down instead of going up out of view
    if (held.isStart) {
      if (!viewportHeight.current) return;
      const near = isNearTop(y, viewportHeight.current);
      if (!held.placed) held.nearTop = near;
      held.placed = true;
      if (held.nearTop && near) held.anchor = { ...held.anchor, offset: Math.max(START_OFFSET, y) };
    }
    const spot = [key, visit, y, held.anchor.offset, viewportHeight.current].join('\u0001');
    if (!always && placed.current === spot) return;
    placed.current = spot;
    place(key, anchorScroll(y, held.anchor.offset, viewportHeight.current));
  }, [contentRef, place, spacer]);
  const hold = useCallback(() => settle(true), [settle]);

  // Opened on another tab, the page is placed when its cards first show, however long that takes
  useEffect(() => {
    const held = target.current;
    if (!shown || held?.key !== lookupKey || held.touched) return;
    held.until = Date.now() + HOLD_MS;
    hold();
  }, [shown, lookupKey, hold]);

  // After every change, before it's drawn. A card new on the page is only known by now, the others by SettleFirst already
  const settleSoon = useCallback(() => settle(false), [settle]);
  useLayoutEffect(() => settle(false));

  return {
    /** True while the page shown was opened onto a card: its details are then drawn at once */
    anchored: !!anchor,
    /** The card to have open, the one the page was opened onto */
    openUid: block?.uid,
    /** Blank room above the page now */
    spacer,
    /** For CardPage */
    padToDraw,
    pageRef,
    drawnRef,
    spacerRef,
    markRef,
    drawPad,
    /** Web: scrolling further than the page reached had to wait for its new height */
    onPadDrawn: useCallback(() => {
      if (SCROLLS_AT_ONCE && pad.current.key === latest.current.lookupKey) scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
    }, [scrollRef]),
    cardRef: useCallback((uid: number, view: View | null) => {
      if (view) cards.current.set(uid, view);
      else cards.current.delete(uid);
    }, []),
    /** The card's place on screen now, or undefined when it can't be measured */
    measure(uid: number, done: (offset: number | undefined) => void) {
      const card = cards.current.get(uid);
      if (!card || !contentRef.current) return done(undefined);
      card.measureLayout(
        contentRef.current,
        (_x, y) => done(y + spacer() - scrollY.current),
        () => done(undefined),
      );
    },
    /** A card was folded from its bottom corner (LYR-426). `below` is the page's room under its content */
    showTop(uid: number, below: number) {
      const card = cards.current.get(uid);
      if (!card || !contentRef.current) return;
      const height = heightOf(contentRef.current);
      card.measureLayout(contentRef.current, (_x, y) => {
        const room = spacer();
        const end = height === undefined ? Infinity : room + height + below;
        const next = foldedScroll(y + room, scrollY.current, end, viewportHeight.current, room);
        if (next > scrollY.current - 1) return;
        // Where this scroll takes the page counts, also right after the page was put in place
        put.current = null;
        scrollRef.current?.scrollTo({ y: next, animated: true });
      });
    },
    /** A card is about to be edited: it stays where it is while what's above it changes height */
    keep() {
      if (target.current) target.current.touched = true;
      kept.current = { key: latest.current.lookupKey, until: Date.now() + KEEP_MS };
    },
    /** Goes where the cards begin */
    cardsRef,
    /** Goes on what holds the meanings above them */
    meaningsRef,
    /** The next page to open is to show this card at its old place */
    aim(key: string, next: CardAnchor) {
      target.current = { key, anchor: next, until: Date.now() + HOLD_MS, touched: false };
    },
    scrollProps: {
      ...(SCROLLS_AT_ONCE ? {} : { maintainVisibleContentPosition: { minIndexForVisible: 0 } }),
      scrollEventThrottle: 16,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        reported.current = e.nativeEvent.contentOffset.y;
        if (put.current && Date.now() < put.current.until && Math.abs(reported.current - put.current.y) > 1) return;
        put.current = null;
        scrollY.current = reported.current;
      },
      onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
        viewportHeight.current = e.nativeEvent.layout.height;
        hold();
      },
      onContentSizeChange: hold,
      onTouchStart: () => {
        kept.current = null;
        if (target.current) target.current.touched = true;
        giveBack();
      },
      // A mouse wheel on web scrolls with no touch
      onWheel: () => {
        kept.current = null;
        if (target.current) target.current.touched = true;
      },
    },
    hold,
    settle: settleSoon,
  };
}

/**
 * Goes first in the screen, so its layout effect runs before all others: the sooner after a change the page is put back,
 * the less a running animation can show in between
 */
export function SettleFirst({ settle }: { settle: () => void }) {
  useLayoutEffect(settle);
  return null;
}

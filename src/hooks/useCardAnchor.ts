import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView, View } from 'react-native';
import { anchorScroll, findAnchorBlock, isNearTop, keptScroll, START_OFFSET, type CardAnchor } from '../utils/cardAnchor';
import type { WordSenseData } from '../components/WordSenseList';

/** How long a new page is kept on its card while what loads above it moves it about */
const HOLD_MS = 5000;

/** How long after an edit a change above the cards is made up for */
const KEEP_MS = 1500;

const NO_PAD = { key: '', spacer: 0, minHeight: 0 };

/**
 * A word looked up from a context card's line opens with that card where it was on screen (LYR-259), and
 * going back does the same. Any other lookup from a line opens at that line's card (LYR-268). The page is
 * held there until it's touched, or for a few seconds.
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
  const [pad, setPad] = useState(NO_PAD);
  // LYR-564: the height of what's above the cards, and where the page was when a card was last edited
  const above = useRef(0);
  const kept = useRef<{ key: string; scrollY: number; spacer: number; height: number; until: number } | null>(null);
  const keptTo = useRef<number | undefined>(undefined);

  const anchor = target.current?.key === lookupKey ? target.current.anchor : undefined;
  const block = anchor ? findAnchorBlock(senses, anchor) : undefined;
  const spacer = pad.key === lookupKey ? pad.spacer : 0;
  const minHeight = pad.key === lookupKey ? pad.minHeight : 0;

  const latest = useRef({ lookupKey, senses, spacer, shown });
  latest.current = { lookupKey, senses, spacer, shown };

  useEffect(() => {
    if (target.current && target.current.key !== lookupKey) target.current = null;
  }, [lookupKey]);

  const hold = useCallback(() => {
    const held = target.current;
    const { lookupKey: key, senses: blocks, shown: visible } = latest.current;
    if (!visible || !held || held.key !== key || held.touched || Date.now() > held.until) return;
    const found = findAnchorBlock(blocks, held.anchor);
    const card = found && cards.current.get(found.uid);
    if (!card || !contentRef.current) return;
    card.measureLayout(contentRef.current, (_x, y) => {
      if (target.current !== held || !latest.current.shown) return;
      // Near the top already: it stays there, under the meanings, rather than scrolling them away. What loads
      // above it later, e.g. Try look up, then moves it down instead of going up out of view
      if (held.isStart && viewportHeight.current > 0) {
        const near = isNearTop(y, viewportHeight.current);
        if (!held.placed) held.nearTop = near;
        held.placed = true;
        if (held.nearTop && near) held.anchor = { ...held.anchor, offset: Math.max(START_OFFSET, y) };
      }
      const next = anchorScroll(y, held.anchor.offset, viewportHeight.current);
      setPad((p) =>
        p.key === key && p.spacer === next.spacer && p.minHeight === next.minHeight
          ? p
          : { key, spacer: next.spacer, minHeight: next.minHeight }
      );
      scrollY.current = next.scrollY;
      scrollRef.current?.scrollTo({ y: next.scrollY, animated: false });
    });
  }, [contentRef, scrollRef]);

  // Opened on another tab, the page is placed when its cards first show, however long that takes
  useEffect(() => {
    const held = target.current;
    if (shown && held && held.key === lookupKey && !held.touched) held.until = Date.now() + HOLD_MS;
  }, [shown, lookupKey]);

  // Scrolling further than the page reached has to wait for its new height
  useEffect(() => {
    if (keptTo.current !== undefined) scrollRef.current?.scrollTo({ y: keptTo.current, animated: false });
    keptTo.current = undefined;
  }, [spacer, minHeight, scrollRef]);

  // Once the room made for it is drawn, and once the new page's cards are
  useEffect(() => {
    hold();
  }, [hold, block?.uid, spacer, minHeight, startKey, shown]);

  return {
    /** True while the page shown was opened onto a card: its details are then drawn at once */
    anchored: !!anchor,
    /** The card to have open, the one the page was opened onto */
    openUid: block?.uid,
    spacer,
    minHeight,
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
        (_x, y) => done(y + latest.current.spacer - scrollY.current),
        () => done(undefined),
      );
    },
    /** A card folded from its bottom corner (LYR-426) may start above the screen: the page goes back up to it */
    showTop(uid: number) {
      const card = cards.current.get(uid);
      if (!card || !contentRef.current) return;
      card.measureLayout(contentRef.current, (_x, y) => {
        const top = y + latest.current.spacer;
        if (top < scrollY.current) scrollRef.current?.scrollTo({ y: Math.max(0, top - START_OFFSET), animated: true });
      });
    },
    /** A card is about to be edited: it stays where it is while what's above it changes height */
    keep() {
      if (target.current) target.current.touched = true;
      const { lookupKey: key, spacer: room } = latest.current;
      kept.current = { key, scrollY: scrollY.current, spacer: room, height: above.current, until: Date.now() + KEEP_MS };
    },
    /** What's above the cards is now this tall */
    aboveChanged(height: number) {
      above.current = height;
      const held = kept.current;
      if (!held || held.key !== latest.current.lookupKey || Date.now() > held.until) return;
      const next = keptScroll(held.scrollY, held.spacer, height - held.height, viewportHeight.current);
      setPad({ key: held.key, spacer: next.spacer, minHeight: next.minHeight });
      scrollY.current = next.scrollY;
      keptTo.current = next.scrollY;
      scrollRef.current?.scrollTo({ y: next.scrollY, animated: false });
    },
    /** The next page to open is to show this card at its old place */
    aim(key: string, next: CardAnchor) {
      target.current = { key, anchor: next, until: Date.now() + HOLD_MS, touched: false };
    },
    scrollProps: {
      scrollEventThrottle: 16,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrollY.current = e.nativeEvent.contentOffset.y;
      },
      onLayout: (e: { nativeEvent: { layout: { height: number } } }) => {
        viewportHeight.current = e.nativeEvent.layout.height;
        hold();
      },
      onContentSizeChange: hold,
      onTouchStart: () => {
        kept.current = null;
        if (target.current) target.current.touched = true;
      },
      // A mouse wheel on web scrolls with no touch
      onWheel: () => {
        kept.current = null;
        if (target.current) target.current.touched = true;
      },
    },
    hold,
  };
}

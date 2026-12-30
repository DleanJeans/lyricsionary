import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useStore as useZustand } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { WordEntry } from '../types';
import { answerLegs, lostPoints, sayLegs, skillGains, type FlightSource, type Leg } from '../utils/skillFlights';
import FlyingWorth, { FLIGHT_MS, type Flight } from './FlyingWorth';
import WorthPill from './WorthPill';

/** Before a wave leaves: what it flies from and to is laid out by then */
export const LEAD_MS = 450;
/** Between a wave landing and the next one */
const REST_MS = 450;

interface FlightState {
  /** The word as the skills show it: behind the real one while pills are on their way */
  entry: WordEntry | null;
  /** The quick answer's line, which shows once the answer's own points have landed */
  quick?: string;
  busy: boolean;
  /** The skills panel has to come up for the pills to be seen landing */
  raise: boolean;
  /** The quiz type's pill has left */
  launched: boolean;
  pills: { id: number; points: number; icon?: string; flight: Flight }[];
}

const RESTING: FlightState = { entry: null, busy: false, raise: false, launched: false, pills: [] };

/** How long the skills panel takes to come up */
const RAISE_MS = 350;

export interface FlightInput {
  /** The quiz shown; another one ends the flights */
  key: string;
  /** The word as it is now, with the answer counted */
  entry: WordEntry;
  /** The word with the answer but without its quick bonus, given once the quiz is answered */
  mid?: WordEntry;
  quick?: string;
  answered: boolean;
  /** A Reach review, whose own header sends the answer's points */
  reach: boolean;
  /** Points are being saved: not practice or a preview */
  counts: boolean;
}

export interface SkillFlights {
  store: StoreApi<FlightState>;
  /** A ref for a place pills fly from or to */
  node: (name: string) => (view: View | null) => void;
  update: (input: FlightInput) => void;
  layer: React.RefObject<View | null>;
}

const FlightsContext = createContext<SkillFlights | null>(null);
export const FlightsProvider = FlightsContext.Provider;
export const useFlights = () => useContext(FlightsContext);
const NO_FLIGHTS = createStore<FlightState>(() => RESTING);
export const useFlightState = <T,>(select: (s: FlightState) => T): T => useZustand(useFlights()?.store ?? NO_FLIGHTS, select);
export const useFlightsBusy = () => useFlightState((s) => s.busy);
/** Keeps the skills panel up while pills fly to it */
export const useFlightsRaise = () => useFlightState((s) => s.raise);

const measure = (view: View | null | undefined) =>
  new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
    if (!view?.measureInWindow) return resolve(null);
    view.measureInWindow((x, y, width, height) => resolve(width || height ? { x, y, width, height } : null));
  });

const ICONS: Partial<Record<FlightSource, string>> = { note: 'flash', say: 'mic' };

/** A review's flying points (LYR-635). `hold` keeps a celebration of 100% back until they've landed */
export function useSkillFlights(hold: (held: boolean) => void): SkillFlights {
  const reduced = useReducedMotion();
  const latest = useRef({ hold, reduced });
  latest.current = { hold, reduced };
  const layer = useRef<View | null>(null);
  const [flights] = useState(() => {
    const store = createStore<FlightState>(() => RESTING);
    const nodes: Record<string, View | null> = {};
    const refs: Record<string, (view: View | null) => void> = {};
    let queue: Leg<WordEntry>[] = [];
    let generation = 0;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ids = 0;
    let quiz: { key: string; target: WordEntry; quick?: string; open: boolean; answered: boolean } | null = null;
    const wait = (ms: number) => new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); });

    const cancel = () => {
      generation++;
      clearTimeout(timer);
      queue = [];
      running = false;
      if (store.getState().busy) latest.current.hold(false);
    };
    const settle = () => {
      cancel();
      store.setState({ entry: quiz!.target, quick: quiz!.quick, busy: false, raise: false, pills: [] });
    };
    const send = async (leg: Leg<WordEntry>, mine: number) => {
      const aim = () => Promise.all(leg.gains.map((g) => measure((g.sense && nodes[`sense:${g.sense}`]) || nodes[`skill:${g.skill}`])));
      // Where it starts, before the panel comes up over it
      const from = await measure(nodes[leg.source]);
      const root = await measure(layer.current);
      let targets = await aim();
      if (mine !== generation || !from || !root) return;
      // The Bonus Speaking bar is under the scrolled cards: the panel only comes up when the skill is out of sight
      if (!store.getState().raise && targets.some((t) => t && t.y + t.height > root.y + root.height)) {
        store.setState({ raise: true });
        await wait(RAISE_MS);
        targets = await aim();
        if (mine !== generation) return;
      }
      const pills = leg.gains.flatMap((g, i) => {
        const to = targets[i];
        if (!to) return [];
        const flight = { left: from.x - root.x, top: from.y - root.y, dx: to.x + to.width / 2 - (from.x + from.width / 2), dy: to.y + to.height / 2 - (from.y + from.height / 2) };
        return [{ id: ++ids, points: g.points, icon: ICONS[leg.source], flight }];
      });
      if (!pills.length) return;
      store.setState({ pills, ...(leg.source === 'worth' ? { launched: true } : {}) });
      await wait(FLIGHT_MS);
    };
    const run = async () => {
      if (running) return;
      running = true;
      const mine = generation;
      while (queue.length && mine === generation) {
        const leg = queue.shift()!;
        // The quick answer's line opens first, for its pill to leave from
        if (leg.source === 'note') store.setState({ quick: quiz!.quick });
        if (leg.gains.length) {
          await wait(LEAD_MS);
          if (mine !== generation) return;
          await send(leg, mine);
          if (mine !== generation) return;
        }
        store.setState({ entry: leg.entry, pills: [] });
        // The numbers and bars move while the points still count as flying, so they don't wait as they otherwise do
        await wait(REST_MS);
      }
      if (mine !== generation) return;
      running = false;
      store.setState({ entry: quiz!.target, quick: quiz!.quick, busy: false, raise: false });
      latest.current.hold(false);
    };

    return {
      store,
      layer,
      cancel,
      node: (name: string) => (refs[name] ??= (view) => { nodes[name] = view; }),
      update: ({ key, entry, mid, quick, answered, reach, counts }: FlightInput) => {
        // `mid` says the word has the answer in it: `answered` can be true a render before that
        if (quiz?.key !== key) {
          cancel();
          // One already answered when it shows (a reload) has nothing to send
          quiz = { key, target: entry, quick, open: !answered && !mid, answered: !!mid };
          store.setState({ ...RESTING, entry, quick }, true);
          return;
        }
        const before = quiz.target;
        const first = !!mid && !quiz.answered;
        quiz.target = entry;
        quiz.quick = quick;
        if (mid) quiz.answered = true;
        else if (!answered) quiz.open = true;
        if (!counts || !quiz.open || latest.current.reduced || lostPoints(before, entry)) return settle();
        const legs = first ? answerLegs(before, mid!, entry, reach) : quiz.answered && skillGains(before, entry).length ? sayLegs(before, entry) : [];
        // Something with nowhere to leave from (set by hand in Look up) just shows
        const sendable = legs.filter((leg) => leg.source !== 'say' || nodes.say);
        if (!sendable.length) {
          if (!running) store.setState({ entry, quick });
          else if (queue.length) queue[queue.length - 1].entry = entry;
          return;
        }
        if (!store.getState().busy) {
          store.setState({ busy: true, raise: sendable[0].source !== 'say', quick: sendable[0].source === 'worth' ? undefined : quick });
          latest.current.hold(true);
        }
        queue.push(...sendable);
        void run();
      },
    };
  });
  useEffect(() => () => flights.cancel(), [flights]);
  return useMemo(() => ({ store: flights.store, layer: flights.layer, node: flights.node, update: flights.update }), [flights]);
}

/** Where the pills are drawn, over the whole review */
export function FlightLayer() {
  const flights = useFlights();
  const pills = useFlightState((s) => s.pills);
  return (
    <View ref={flights?.layer} collapsable={false} pointerEvents="none" style={styles.layer}>
      {pills.map((p) => (
        <FlyingWorth key={p.id} points={p.points} icon={p.icon} flight={p.flight} />
      ))}
    </View>
  );
}

/**
 * The pill beside the quiz type: it stays once answered until its points leave for the skills, and a wrong answer
 * shakes it away
 */
export function HeaderWorth({ points, quizKey, right }: { points?: number; quizKey: string; right?: boolean }) {
  const flights = useFlights();
  const launched = useFlightState((s) => s.launched);
  const kept = useRef<{ key: string; points?: number; answered: boolean }>({ key: quizKey, answered: right !== undefined });
  if (kept.current.key !== quizKey) kept.current = { key: quizKey, answered: right !== undefined };
  if (right === undefined && points !== undefined) kept.current.points = points;
  const shown = useSharedValue(1);
  const shake = useSharedValue(0);
  useEffect(() => {
    shake.value = 0;
    if (right === undefined) shown.value = 1;
    // Answered before it showed: nothing moves
    else if (kept.current.answered) shown.value = 0;
    else if (right) shown.value = withDelay(LEAD_MS + 100, withTiming(0, { duration: 200 }));
    else {
      shake.value = withSequence(...[-5, 5, -4, 4, 0].map((x) => withTiming(x, { duration: 70 })));
      shown.value = withDelay(350, withTiming(0, { duration: 300 }));
    }
  }, [quizKey, right, shown, shake]);
  useEffect(() => {
    if (launched) shown.value = 0;
  }, [launched, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: shake.value }] }));
  if (kept.current.points === undefined) return null;
  return (
    <View ref={flights?.node('worth')} collapsable={false}>
      <Animated.View style={style}>
        <WorthPill points={kept.current.points} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 20, elevation: 20 },
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { useBackToReview } from '../navigation/backToReview';
import type { WordEntry } from '../types';
import { afterPaint } from '../utils/afterPaint';
import { offerWarmUp, readWarmUps, WARM_UP_SIZE } from '../utils/warmUp';

/** Which songs and chapters were offered a warm-up today (this device only) */
const WARM_UPS_KEY = '@lyricsionary_warm_ups';

/**
 * Offers a warm-up (LYR-370) for the song or chapter on screen, once a day each: how many of its words are
 * due, or null when none is offered. It goes once something else takes the screen (`active` false).
 */
export function useWarmUp(id: string | undefined, active: boolean, dueWords: () => WordEntry[]): { due: number | null; dismiss: () => void } {
  const [offer, setOffer] = useState<{ id: string; due: number } | null>(null);
  const find = useRef(dueWords);
  find.current = dueWords;
  useEffect(() => {
    if (!id || !active) return;
    let live = true;
    void afterPaint(async () => {
      // A review left mid-quiz would be lost to the warm-up's
      if (!live || useBackToReview.getState().place) return;
      const due = find.current().length;
      if (due < WARM_UP_SIZE) return;
      const shown = readWarmUps(await AsyncStorage.getItem(WARM_UPS_KEY));
      const next = offerWarmUp(shown, id, Date.now());
      if (!live || !next) return;
      setOffer({ id, due });
      await AsyncStorage.setItem(WARM_UPS_KEY, JSON.stringify(next));
    }).catch((e) => console.warn('Offering a warm-up failed', e));
    return () => {
      live = false;
      setOffer(null);
    };
  }, [id, active]);
  return { due: active && offer?.id === id ? offer?.due ?? null : null, dismiss: () => setOffer(null) };
}

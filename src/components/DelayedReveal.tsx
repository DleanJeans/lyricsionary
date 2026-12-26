import React, { useEffect, useState } from 'react';
import PullDown from './PullDown';

/** How long a Review quiz is on screen before its hints show */
export const HINT_DELAY_MS = 10_000;

/** True once `ms` have passed since mounting, or as soon as `now` is */
export function useDelayed(ms: number, now = false): boolean {
  const [done, setDone] = useState(now);
  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(timer);
  }, [done, ms]);
  return done || now;
}

/** Takes no room until `shown`, then opens up and fades in, pushing what's under it down (LYR-427). `gap` is its parent's. */
export default function DelayedReveal({ shown, gap, children }: { shown: boolean; gap?: number; children: React.ReactNode }) {
  return (
    <PullDown down={!shown} gap={gap} duration={450}>
      {children}
    </PullDown>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import type { WordEntry } from '../types';
import { quizCoolingDown } from '../utils/quizCooldown';

/** quizCoolingDown for a screen's tapped word. `tap` is the tapped spot, null with none. */
export function useQuizCooldown(
  tap: string | null,
  entry: WordEntry | null | undefined,
  navigation: { addListener: (type: 'blur', listener: () => void) => () => void }
): boolean {
  // The tap that found its word not saved yet, so the tap saves it
  const savingTapRef = useRef<string | null>(null);
  if (!tap) savingTapRef.current = null;
  else if (!entry) savingTapRef.current = tap;
  else if (savingTapRef.current !== tap) savingTapRef.current = null;
  // The tap whose word was left for another screen, Word Details, while it stayed selected
  const [lookedUpTap, setLookedUpTap] = useState<string | null>(null);
  const tapRef = useRef(tap);
  tapRef.current = tap;
  useEffect(() => navigation.addListener('blur', () => setLookedUpTap(tapRef.current)), [navigation]);
  useEffect(() => {
    if (!tap) setLookedUpTap(null);
  }, [tap]);
  const savingTap = !!tap && savingTapRef.current === tap;
  const lookedUp = !!tap && lookedUpTap === tap;
  // Decided as the card opens, so the hour running out doesn't put a quiz over a meaning being read
  return useMemo(
    () => quizCoolingDown(entry, { savingTap, lookedUp }, Date.now()),
    [tap, entry?.id, entry?.savedAt, savingTap, lookedUp] // eslint-disable-line react-hooks/exhaustive-deps
  );
}

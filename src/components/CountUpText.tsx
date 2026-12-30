import React, { useEffect, useRef, useState } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { countValue } from '../utils/countUp';
import { REVEAL, REVEAL_MS } from './Reveal';
import { Text } from './Text';

/** A number that counts to its new value when it changes, in step with the bars filling (same pause and curve) */
export default function CountUpText({ value, from: start, suffix = '', format, style, delay = REVEAL.fill }: { value: number; /** Counts up from this as it mounts */ from?: number; /** The pause before counting */ delay?: number; suffix?: string; /** The whole text for a number, in place of the suffix */ format?: (value: number) => string; style?: StyleProp<TextStyle> }) {
  const [shown, setShown] = useState(start ?? value);
  const last = useRef(start ?? value);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value) return;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const elapsed = Date.now() - start;
      setShown(countValue(from, value, elapsed, REVEAL_MS, delay));
      if (elapsed < delay + REVEAL_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <Text style={style} numberOfLines={1}>{format ? format(shown) : `${shown}${suffix}`}</Text>;
}

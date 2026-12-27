import React, { ReactNode, useRef, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import AnimatedHeight from './AnimatedHeight';

/**
 * A bar that comes and goes with the space it takes, so what's around it slides instead of jumping (LYR-543).
 * While shutting it keeps showing what it had, though the state behind that is often cleared by then.
 */
export default function Collapse({ open, children, style }: { open: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [mounted, setMounted] = useState(open);
  // One already open as the screen comes up just shows
  const appear = useRef(!open);
  const kept = useRef(children);
  if (open) kept.current = children;
  if (open && !mounted) setMounted(true);
  if (!mounted) return null;
  return (
    <AnimatedHeight
      style={style}
      appear={appear.current}
      closing={!open}
      onClosed={() => {
        appear.current = true;
        setMounted(false);
      }}
    >
      {kept.current}
    </AnimatedHeight>
  );
}

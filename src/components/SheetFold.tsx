import React, { createContext, useContext, useEffect, useRef } from 'react';
import { View } from 'react-native';

export const SheetFoldContext = createContext<((node: View | null) => void) | null>(null);

/**
 * Marks where a WordSheet's content can end while the keyboard is up (LYR-537): the sheet puts this just above the
 * keyboard, and what's below stays in place behind it
 */
export function SheetFold() {
  const setFold = useContext(SheetFoldContext);
  const ref = useRef<View>(null);
  useEffect(() => () => setFold?.(null), [setFold]);
  return <View ref={ref} collapsable={false} onLayout={() => setFold?.(ref.current)} />;
}

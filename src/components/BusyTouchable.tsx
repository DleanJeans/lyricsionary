import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, TouchableOpacityProps, View } from 'react-native';
import { Colors } from '../constants/theme';
import { perfMark } from '../utils/perfLog';

const afterPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

type Props = Omit<TouchableOpacityProps, 'onPress'> & {
  onPress?: () => void | Promise<unknown>;
  /** Spinner colour; the label's colour fits best */
  spinnerColor?: string;
  /** Name for Quiz timing marks (touch down, press, run) */
  perfLabel?: string;
};

/**
 * A button that disables itself and shows a spinner in place of its label the moment it's pressed,
 * paints that first, then does the work. Quiz buttons can take a while to respond while other
 * quizzes are being built, so every one of them shows it was pressed.
 */
export default function BusyTouchable({ onPress, spinnerColor = Colors.white, perfLabel, children, disabled, style, ...rest }: Props) {
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The spinner starts at touch-down, before the finger lifts, so it is there as early as the JS thread allows
  const pressing = useRef(false);
  const running = useRef(false);
  const showEarly = () => {
    if (disabled || !onPress || running.current) return;
    pressing.current = true;
    if (perfLabel) perfMark(`${perfLabel} down`);
    setBusy(true);
  };
  const cancelEarly = () => {
    // A touch that ended without a press (scrolled away) leaves no spinner behind
    setTimeout(() => {
      if (pressing.current && !running.current && mounted.current) {
        pressing.current = false;
        setBusy(false);
      }
    }, 400);
  };
  const press = async () => {
    if (running.current || !onPress) return;
    running.current = true;
    if (perfLabel) perfMark(`${perfLabel} press`);
    setBusy(true);
    await afterPaint();
    if (perfLabel) perfMark(`${perfLabel} run`);
    try {
      await onPress();
    } finally {
      running.current = false;
      pressing.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const flat = StyleSheet.flatten(style) ?? {};
  return (
    <TouchableOpacity {...rest} style={style} disabled={disabled || (busy && running.current)} onPressIn={showEarly} onPressOut={cancelEarly} onPress={() => void press()}>
      <View style={[{ flexDirection: flat.flexDirection, alignItems: flat.alignItems, justifyContent: flat.justifyContent, gap: flat.gap, flexWrap: flat.flexWrap }, busy && styles.hidden]}>{children}</View>
      {busy && (
        <View style={styles.spinner} pointerEvents="none">
          <ActivityIndicator size="small" color={spinnerColor} />
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});

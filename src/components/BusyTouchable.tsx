import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, TouchableOpacityProps, View } from 'react-native';
import { Colors } from '../constants/theme';

const afterPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

type Props = Omit<TouchableOpacityProps, 'onPress'> & {
  onPress?: () => void | Promise<unknown>;
  /** Spinner colour; the label's colour fits best */
  spinnerColor?: string;
};

/**
 * A button that disables itself and shows a spinner in place of its label the moment it's pressed,
 * paints that first, then does the work. Quiz buttons can take a while to respond while other
 * quizzes are being built, so every one of them shows it was pressed.
 */
export default function BusyTouchable({ onPress, spinnerColor = Colors.white, children, disabled, style, ...rest }: Props) {
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const press = async () => {
    if (busy || !onPress) return;
    setBusy(true);
    await afterPaint();
    try {
      await onPress();
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const flat = StyleSheet.flatten(style) ?? {};
  return (
    <TouchableOpacity {...rest} style={style} disabled={disabled || busy} onPress={() => void press()}>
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

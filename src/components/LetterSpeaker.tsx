import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Colors } from '../constants/theme';
import { speak } from '../services/textToSpeech';

/** Says Russian text in the device's voice, one after another; stops when left or when another starts */
export function useSayRussian() {
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  return (...texts: string[]) => {
    stop.current?.();
    const from = (i: number) => {
      stop.current = speak(texts[i], 'ru', (why) => why === 'done' && i + 1 < texts.length && from(i + 1), { rate: 0.8 });
    };
    from(0);
  };
}

/** `plain`: only the icon, for a row in a list */
export default function LetterSpeaker({ text, size = 44, label = 'Hear it', plain }: { text: string; size?: number; label?: string; plain?: boolean }) {
  const say = useSayRussian();
  return (
    <TouchableOpacity style={[styles.button, { width: size, height: size, borderRadius: size / 2 }, plain && styles.plain]} onPress={() => say(text)} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name="volume-high" size={size / 2} color={plain ? Colors.primaryLight : Colors.white} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  plain: { backgroundColor: 'transparent' },
});

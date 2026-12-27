import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Colors } from '../constants/theme';
import { typingFrame, type TypingFrame } from '../utils/books/typedTitle';
import { Text } from './Text';

const SLIDE_MS = 260;

const settled = (title: string): TypingFrame => ({ title, shown: Array.from(title).length, done: true });

/**
 * A title that is backspaced and typed out again when it changes. Its height glides to the new title's, so what
 * is under it slides up or down when the two take a different number of lines. `after` follows the typed title
 */
export default function TypedTitle({ title, style, after }: { title: string; style?: StyleProp<TextStyle>; after?: React.ReactNode }) {
  const [frame, setFrame] = useState(() => settled(title));
  const latest = useRef(frame);
  latest.current = frame;
  useEffect(() => {
    // From what shows now, so a switch in the middle of another goes on from there
    const { title: was, shown, done } = latest.current;
    if (done && was === title) return;
    const from = Array.from(was).slice(0, shown).join('');
    const start = Date.now();
    let next: number;
    const step = () => {
      const now = typingFrame(from, title, Date.now() - start);
      setFrame(now);
      if (!now.done) next = requestAnimationFrame(step);
    };
    next = requestAnimationFrame(step);
    return () => cancelAnimationFrame(next);
  }, [title]);

  const height = useRef(new Animated.Value(0)).current;
  const measured = useRef(0);
  const [sized, setSized] = useState(false);
  const resize = (to: number) => {
    if (to === measured.current) return;
    if (!measured.current) {
      height.setValue(to);
      setSized(true);
    } else {
      Animated.timing(height, { toValue: to, duration: SLIDE_MS, useNativeDriver: false }).start();
    }
    measured.current = to;
  };

  const letters = Array.from(frame.title);
  return (
    <Animated.View style={sized && [styles.clip, { height }]}>
      {/* Out of the flow once measured, so the gliding height never squeezes the text */}
      <View style={sized && styles.free} onLayout={(e) => resize(e.nativeEvent.layout.height)}>
        <Text style={style} accessibilityLabel={title}>
          {letters.slice(0, frame.shown).join('')}
          {!frame.done && <Text style={styles.caret}>|</Text>}
          {!frame.done && <Text style={styles.unseen}>{letters.slice(frame.shown).join('')}</Text>}
          {frame.done && after}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  free: { position: 'absolute', top: 0, left: 0, right: 0 },
  caret: { color: Colors.primaryLight, fontWeight: '400' },
  unseen: { color: 'transparent' },
});

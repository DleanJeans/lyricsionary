import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

interface LinePanelProps {
  title: string;
  /** Plays the line; no play button without it */
  onPlay?: () => void;
  playLabel?: string;
  onClose: () => void;
  closeLabel: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Learn's panel for working on one line (Dictate, Say the line): a titled card with play and close */
export default function LinePanel({ title, onPlay, playLabel = 'Play the line', onClose, closeLabel, style, children }: LinePanelProps) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.tools}>
          {onPlay && (
            <TouchableOpacity onPress={onPlay} hitSlop={6} accessibilityRole="button" accessibilityLabel={playLabel}>
              <Ionicons name="play-circle" size={24} color={Colors.primaryLight} />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={onClose} hitSlop={6} accessibilityRole="button" accessibilityLabel={closeLabel}>
            <Ionicons name="close" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
});

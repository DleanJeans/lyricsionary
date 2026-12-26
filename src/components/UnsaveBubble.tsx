import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { DialogButtons } from './Dialog';
import Popover from './Popover';
import { Text } from './Text';

export type BubbleAnchor = { x: number; y: number; width: number; height: number };

/**
 * Web's "Unsave word?" (LYR-465): a speech bubble from the button that was pressed, over the Word Editor
 * only, in place of a dialog that dims the whole page. A click outside or Escape cancels.
 */
export default function UnsaveBubble({ word, anchor, onConfirm, onCancel }: { word: string; anchor: BubbleAnchor | null; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Popover anchor={anchor} onClose={onCancel}>
      <View style={styles.body} accessibilityRole="alert">
        <Ionicons name="trash-outline" size={20} color={Colors.danger} />
        <View style={styles.text}>
          <Text style={styles.title}>Unsave word</Text>
          <Text style={styles.message}>{`Unsave "${word}"? This cannot be undone.`}</Text>
        </View>
      </View>
      <DialogButtons onCancel={onCancel} confirmText="Unsave" onConfirm={onConfirm} destructive />
    </Popover>
  );
}

const styles = StyleSheet.create({
  body: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 14, color: Colors.text, fontWeight: '700' },
  message: { fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
});

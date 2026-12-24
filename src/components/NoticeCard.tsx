import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import IconButton from './IconButton';
import { Text } from './Text';
import { Colors, ui } from '../constants/theme';

interface NoticeCardProps {
  title: string;
  text: string;
  /** Something failed: a red alert icon instead of the green check */
  failed?: boolean;
  onDismiss: () => void;
}

/** The result of something just done, as a small card (LYR-329): only the icon has the status color, and the × puts it away */
export default function NoticeCard({ title, text, failed, onDismiss }: NoticeCardProps) {
  return (
    <View style={[ui.card, styles.card]}>
      <Ionicons name={failed ? 'alert-circle' : 'checkmark-circle'} size={22} color={failed ? Colors.danger : Colors.success} />
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      <IconButton icon="close" label="Dismiss" color={Colors.textSecondary} onPress={onDismiss} style={styles.dismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, marginBottom: 12 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  // The full 44 touch area without making the card taller; the × sits level with the title
  dismiss: { margin: -11 },
  // 700, since the app's font has no 600: Text draws that as regular
  title: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: Colors.text },
  text: { fontSize: 14, lineHeight: 20, color: Colors.text },
});

import { Ionicons } from '@expo/vector-icons';
import { shortcut } from '../utils/webShortcuts';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { Text } from './Text';

/** The top of a screen opened from another: a back arrow and the title */
export default function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity {...shortcut('Esc')} onPress={onBack} style={styles.back} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={24} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.heading} accessibilityRole="header">{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  heading: { flexShrink: 1, fontSize: 22, fontWeight: '700', color: Colors.text },
});

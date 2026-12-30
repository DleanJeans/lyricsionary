import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { ProfileRow } from '../hooks/useProfileRows';
import ProfileAvatar from './ProfileAvatar';
import ProfileDialogs, { openProfileRow, type ProfileAsk } from './ProfileDialogs';
import { Text } from './Text';

/** The sidebar's list of profiles, opened by the name there (LYR-602): a tap opens one */
export default function ProfileMenu({ rows, onClose }: { rows: ProfileRow[]; onClose: () => void }) {
  const [ask, setAsk] = useState<ProfileAsk | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const open = async (row: ProfileRow) => {
    if (row.open) return onClose();
    setOpening(row.id);
    setProblem(await openProfileRow(row.id));
    setOpening(null);
  };
  return (
    <View style={styles.menu}>
      {rows.map((row, i) => (
        <Pressable
          key={row.id}
          style={({ pressed }) => [styles.row, i > 0 && styles.line, row.open && styles.rowOpen, pressed && styles.pressed]}
          onPress={() => void open(row)}
          disabled={!!opening}
          accessibilityRole="button"
          accessibilityState={{ selected: row.open }}
          accessibilityLabel={row.open ? `${row.name}, open` : `Open ${row.name}`}
        >
          <ProfileAvatar profile={row.profile} photoURL={row.photoURL} size={28} />
          <View style={styles.texts}>
            <Text style={styles.name}>{row.name}</Text>
            <Text style={styles.detail}>{row.profile ? row.profile.native || 'Not set up yet' : 'Your own'}</Text>
          </View>
          {row.open && <Ionicons name="checkmark" size={18} color={Colors.success} />}
          {opening === row.id && <ActivityIndicator size="small" color={Colors.primaryLight} />}
        </Pressable>
      ))}
      {problem && <Text style={styles.problem}>{problem}</Text>}
      <Pressable style={({ pressed }) => [styles.row, styles.line, pressed && styles.pressed]} onPress={() => setAsk({ kind: 'add' })} accessibilityRole="button">
        <Ionicons name="add" size={20} color={Colors.primaryLight} />
        <Text style={styles.add}>Add profile</Text>
      </Pressable>
      <ProfileDialogs ask={ask} onAsk={setAsk} />
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { marginVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 12, paddingVertical: 6 },
  rowOpen: { backgroundColor: 'rgba(108, 92, 231, 0.22)' },
  line: { borderTopWidth: 1, borderTopColor: Colors.border },
  pressed: { opacity: 0.7 },
  texts: { flex: 1 },
  name: { fontSize: 14, fontWeight: '600', color: Colors.text },
  detail: { fontSize: 12, color: Colors.textSecondary },
  add: { flex: 1, fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  problem: { fontSize: 12, color: Colors.warning, paddingHorizontal: 12, paddingVertical: 6 },
});

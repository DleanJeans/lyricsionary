import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useProfileRows } from '../hooks/useProfileRows';
import ProfileAvatar from './ProfileAvatar';
import ProfileDialogs, { openProfileRow, type ProfileAsk } from './ProfileDialogs';
import { Text } from './Text';

/** In Settings' General: the profiles, to open, rename, remove or add one (LYR-602) */
export default function ProfilesCard() {
  const profiles = useProfileRows();
  const [ask, setAsk] = useState<ProfileAsk | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!profiles) return null;
  const open = async (id: string) => {
    setOpening(id);
    setProblem(await openProfileRow(id));
    setOpening(null);
  };
  return (
    <View>
      <Text style={styles.hint}>Each has its own words, songs, books, settings and Google account.</Text>
      {profiles.rows.map((row, i) => (
        <View key={row.id} style={[styles.row, i > 0 && styles.line]}>
          <ProfileAvatar profile={row.profile} photoURL={row.photoURL} />
          <View style={styles.texts}>
            <Text style={styles.name}>{row.name}</Text>
            <Text style={styles.detail}>{row.email ?? (row.profile?.native ? `${row.profile.native}, no account` : 'No account')}</Text>
          </View>
          {row.open ? (
            <View style={styles.button} accessible accessibilityLabel={`${row.name} is open`}>
              <Ionicons name="checkmark" size={20} color={Colors.success} />
            </View>
          ) : opening === row.id ? (
            <ActivityIndicator size="small" color={Colors.primaryLight} style={styles.button} />
          ) : (
            <TouchableOpacity style={styles.button} onPress={() => void open(row.id)} disabled={!!opening} accessibilityRole="button" accessibilityLabel={`Open ${row.name}`}>
              <Text style={styles.buttonText}>Open</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.button} onPress={() => setAsk({ kind: 'edit', row })} accessibilityRole="button" accessibilityLabel={`Edit ${row.name}`}>
            <Text style={styles.buttonText}>Edit</Text>
          </TouchableOpacity>
        </View>
      ))}
      {problem && <Text style={styles.problem}>{problem}</Text>}
      <TouchableOpacity style={[styles.row, styles.line]} onPress={() => setAsk({ kind: 'add' })} accessibilityRole="button">
        <Ionicons name="add" size={22} color={Colors.primaryLight} />
        <Text style={styles.add}>Add profile</Text>
      </TouchableOpacity>
      <ProfileDialogs ask={ask} onAsk={setAsk} />
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 13, color: Colors.textSecondary, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  line: { borderTopWidth: 1, borderTopColor: Colors.border },
  texts: { flex: 1, paddingVertical: 8 },
  name: { fontSize: 15, fontWeight: '600', color: Colors.text },
  detail: { fontSize: 12, color: Colors.textSecondary },
  button: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  buttonText: { fontSize: 13, fontWeight: '700', color: Colors.primaryLight },
  add: { flex: 1, fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
  problem: { fontSize: 13, color: Colors.warning, paddingVertical: 6 },
});

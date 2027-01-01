import React, { useEffect } from 'react';
import { Linking, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import { checkNewApk, useApkStore } from '../store/useNewApk';
import { Colors, Radius } from '../constants/theme';

/** Settings > Dev: the download page of an APK newer than the installed one (LYR-668) */
export default function NewApkLink({ shown }: { shown: boolean }) {
  const release = useApkStore((s) => s.release);

  // Opening the Dev tab always asks again, so a build that just finished shows
  useEffect(() => {
    if (shown) checkNewApk(true);
  }, [shown]);

  if (!release) return null;

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={() => Linking.openURL(release.url).catch(() => {})}
      accessibilityRole="link"
      accessibilityLabel="New app build available, open its download page"
    >
      <Ionicons name="download-outline" size={18} color={Colors.text} />
      <Text style={styles.text}>New app build · download APK</Text>
      <View style={styles.dot} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.button,
    backgroundColor: Colors.surfaceLight,
  },
  text: { flexShrink: 1, fontSize: 14, fontWeight: '600', color: Colors.text },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Colors.danger },
});

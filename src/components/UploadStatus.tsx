import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { resumeUploads, useDriveUploads } from '../services/driveUpload';
import { Text } from './Text';

/** Under a book: how its EPUB's upload to the Drive folder is going (LYR-484). Nothing when there's none */
export default function UploadStatus({ bookId }: { bookId: string }) {
  const status = useDriveUploads((s) => s.items[bookId]);
  if (!status) return null;
  const percent = Math.round((status.part ?? 0) * 100);
  const button = (label: string) => (
    <TouchableOpacity style={styles.button} onPress={() => void resumeUploads({ interactive: true })} accessibilityRole="button">
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
  if (status.state === 'uploading') {
    return (
      <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
        <Text style={styles.text}>{`Uploading to Drive · ${percent}%`}</Text>
        <View style={styles.bar}>
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
      </View>
    );
  }
  if (status.state === 'waiting') return <Text style={[styles.text, styles.warning]}>Waiting for internet to upload</Text>;
  if (status.state === 'done') return <Text style={styles.text}>In the Drive folder ✓</Text>;
  return (
    <View style={styles.problem}>
      <Text style={[styles.text, status.state === 'allow' ? styles.warning : styles.error]}>
        {status.state === 'allow' ? 'Drive needs your OK before uploading.' : `Upload to Drive failed: ${status.error}`}
      </Text>
      {button(status.state === 'allow' ? 'Allow Drive' : 'Retry upload')}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 13, color: Colors.textSecondary },
  warning: { color: Colors.warning },
  error: { color: Colors.danger },
  bar: { height: 4, borderRadius: 2, backgroundColor: Colors.surfaceLight, overflow: 'hidden', marginTop: 4 },
  fill: { height: 4, backgroundColor: Colors.primaryLight },
  problem: { gap: 6, alignItems: 'flex-start' },
  button: { backgroundColor: Colors.primary, borderRadius: 10, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  buttonText: { color: Colors.white, fontWeight: '600', fontSize: 14 },
});

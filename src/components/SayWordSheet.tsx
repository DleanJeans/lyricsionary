import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { appBack } from '../utils/appBack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radius } from '../constants/theme';
import { useStore } from '../store/useStore';
import type { WordEntry } from '../types';
import { sayLineEarn } from '../utils/sayLine';
import { sayWordIdle } from '../utils/sayWord';
import { HeardTry, MicButton, SpeakDictation, speakStatus, useSpeakWord } from './SpeakWord';
import { Text } from './Text';

/**
 * Word Details' mic (LYR-375): a sheet to say the word and earn Speaking points. It is drawn inside
 * Word Details rather than as a Modal, so beside the lyrics or Words it stays in the right-side panel.
 * The mic starts listening as it opens.
 */
export default function SayWordSheet({ word, language, entry, onClose }: { word: string; language: string; entry?: WordEntry; onClose: () => void }) {
  const recordWordSaid = useStore((s) => s.recordWordSaid);
  const insets = useSafeAreaInsets();
  // The points this sheet's right try earned; 0 for practice
  const [said, setSaid] = useState<number | null>(null);
  const now = Date.now();
  const earn = sayLineEarn(entry, now);
  const recorded = useRef(false);
  const speech = useSpeakWord({
    word,
    ipa: entry?.pronunciation,
    language,
    active: true,
    done: false,
    onRight: () => {
      if (!recorded.current && entry && sayLineEarn(entry, Date.now()).earn === 'points') {
        recorded.current = true;
        setSaid(sayLineEarn(entry, Date.now()).points);
        void recordWordSaid(entry.id);
      } else setSaid((points) => points ?? 0);
    },
  });
  useEffect(() => {
    if (speech.mode === 'recognizer') speech.listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = appBack.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <View style={styles.head}>
          <Text style={styles.title}>
            Say <Text style={styles.word}>{word}</Text>
          </Text>
          {said === null && (
            <View style={styles.chip}>
              <Text style={[styles.chipText, earn.earn !== 'points' && styles.chipMuted]}>{earn.earn === 'points' ? `+${earn.points}` : 'Practice'}</Text>
            </View>
          )}
        </View>
        <SpeakDictation speech={speech} />
        {speech.mode !== 'dictation' && <MicButton speech={speech} />}
        {speech.mode === 'recognizer' && <Text style={styles.status}>{speakStatus(speech, sayWordIdle(said !== null, !!entry, language, earn, now))}</Text>}
        {speech.mode === 'dictation' && said === null && earn.earn !== 'points' && <Text style={styles.status}>{sayWordIdle(false, !!entry, language, earn, now)}</Text>}
        <HeardTry speech={speech} />
        {said !== null && (
          <View style={styles.done} accessible accessibilityLabel={said ? `Said it, ${said} Speaking points` : 'Said it'}>
            <Ionicons name="checkmark-circle" size={18} color={Colors.success} />
            <Text style={styles.doneText}>Said it</Text>
            {said > 0 ? <Text style={styles.donePoints}>+{said} Speaking</Text> : null}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 20 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', ...({ cursor: 'auto' } as object) },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', alignItems: 'center', gap: 10, paddingTop: 16, paddingHorizontal: 16, backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  head: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1, fontSize: 15, color: Colors.text },
  word: { fontSize: 15, fontWeight: '700', color: Colors.text },
  chip: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 10, backgroundColor: Colors.surfaceLight },
  chipText: { fontSize: 12, fontWeight: '700', color: Colors.primaryLight },
  chipMuted: { color: Colors.textSecondary },
  status: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  done: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 12, borderRadius: Radius.group, borderWidth: 1, borderColor: Colors.success },
  doneText: { fontSize: 14, fontWeight: '600', color: Colors.success },
  donePoints: { marginLeft: 'auto', fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
});

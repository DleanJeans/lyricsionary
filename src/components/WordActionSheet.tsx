import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { wordSheetActions } from '../utils/wordSheetActions';
import Mark100Icon from './Mark100Icon';
import { Text } from './Text';

interface Props {
  /** The held word; null hides the sheet */
  word: string | null;
  /** The word's color (its level), as on the row */
  color?: string;
  /** e.g. "×64 · 18 songs · 30 lines" */
  meta?: string;
  known: boolean;
  ignored: boolean;
  onClose: () => void;
  onMark100: () => void;
  onToggleIgnored: () => void;
}

/** What to do with a word held in Words › Top or Unsaved: Mark 100% or Ignore. Looks like Learn's held-line sheet */
export default function WordActionSheet({ word, color, meta, known, ignored, onClose, onMark100, onToggleIgnored }: Props) {
  const bottomSpace = Math.max(useSafeAreaInsets().bottom, 48) + 16;
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  const actions = wordSheetActions({ known, ignored });
  return (
    <Modal visible={word !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: bottomSpace }]}>
          <View style={styles.head}>
            <Text style={[styles.word, { fontSize: 22 }, !!color && { color }]} numberOfLines={1}>{word}</Text>
            {!!meta && <Text style={[styles.meta, { fontSize: 13 }]}>{meta}</Text>}
          </View>
          {actions.map((action) =>
            action === 'mark100' ? (
              <Action key={action} icon={<Mark100Icon size={22} />} label="Mark 100%" onPress={pick(onMark100)} />
            ) : (
              <Action
                key={action}
                icon={action === 'ignore' ? 'eye-off-outline' : 'eye-outline'}
                label={action === 'ignore' ? 'Ignore' : 'Unignore'}
                onPress={pick(onToggleIgnored)}
              />
            ),
          )}
        </View>
      </View>
    </Modal>
  );
}

function Action({ icon, iconColor = Colors.primaryLight, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name'] | React.ReactElement; iconColor?: string; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.action} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {typeof icon === 'string' ? <Ionicons name={icon} size={22} color={iconColor} /> : icon}
      <Text style={[styles.actionText, { fontSize: 16 }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: Colors.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingHorizontal: 16, gap: 6, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { paddingHorizontal: 4, paddingBottom: 10 },
  word: { fontWeight: '500', color: Colors.text },
  meta: { color: Colors.textSecondary },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surface },
  actionText: { color: Colors.text },
});

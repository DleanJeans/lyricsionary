import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../constants/theme';
import { Text } from './Text';
import LanguageSelect from './LanguageSelect';

interface Props {
  visible: boolean;
  /** The held line, shown at the top so it's clear which one the buttons act on */
  line: string;
  /** Languages of the line's translations that can be edited */
  translationLanguages: string[];
  onClose: () => void;
  /** Opens Say the line for it (LYR-211); left out for an ignored line */
  onSay?: () => void;
  onCopy: () => void;
  onEditLine: () => void;
  /** Whether the line is left out of learning */
  ignored: boolean;
  onToggleIgnored: () => void;
  onEditTranslation: (language: string) => void;
  /** The language the line's words are looked up and saved in: the song's, or the one the line is set to */
  language: string;
  /** Whether the line is set to a language other than the song's */
  languageOverridden: boolean;
  songLanguage: string;
  /** All the song's languages, listed first in the language picker */
  songLanguages?: string[];
  /** Picks the line's language; the song's own language puts the line back to it */
  onPickLanguage: (language: string) => void;
}

/** What to do with a line held in Learn: copy it, or open it in the Editor (original or a translation) */
export default function LineActionSheet({ visible, line, translationLanguages, onClose, onSay, onCopy, onEditLine, ignored, onToggleIgnored, onEditTranslation, language, languageOverridden, songLanguage, songLanguages, onPickLanguage }: Props) {
  const bottomSpace = Math.max(useSafeAreaInsets().bottom, 48) + 16;
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: bottomSpace }]}>
          <Text style={styles.line} numberOfLines={2}>{line}</Text>
          {onSay && <Action icon="mic-outline" label="Say this line" onPress={pick(onSay)} />}
          <Action icon="copy-outline" label="Copy" onPress={pick(onCopy)} />
          <Action icon="create-outline" label="Edit line" onPress={pick(onEditLine)} />
          <Action
            icon={ignored ? 'eye-outline' : 'eye-off-outline'}
            label={ignored ? 'Unignore line' : 'Ignore line'}
            onPress={pick(onToggleIgnored)}
          />
          <View style={styles.languageRow}>
            <Ionicons name="globe-outline" size={22} color={Colors.primary} />
            <Text style={styles.actionText}>Language</Text>
            <View style={{ flex: 1 }}>
              <LanguageSelect priorityLanguages={songLanguages} value={language} onValueChange={(picked) => { onClose(); onPickLanguage(picked); }} />
            </View>
          </View>
          {languageOverridden && !!songLanguage && (
            <Action icon="arrow-undo-outline" label={`Back to ${songLanguage}`} onPress={pick(() => onPickLanguage(songLanguage))} />
          )}
          {translationLanguages.map((language) => (
            <Action
              key={language}
              icon="language-outline"
              label={translationLanguages.length > 1 ? `Edit ${language} translation` : 'Edit translation'}
              onPress={pick(() => onEditTranslation(language))}
            />
          ))}
        </View>
      </View>
    </Modal>
  );
}

function Action({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.action} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={Colors.primary} />
      <Text style={styles.actionText}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: Colors.background, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingHorizontal: 16, gap: 4 },
  line: { fontSize: 14, fontStyle: 'italic', color: Colors.textSecondary, paddingBottom: 10, paddingHorizontal: 4 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: Colors.surface },
  languageRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6, paddingLeft: 12, paddingRight: 6, borderRadius: 12, backgroundColor: Colors.surface },
  actionText: { fontSize: 16, color: Colors.text },
});

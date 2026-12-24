import React from 'react';
import { StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';
import ActionSheet, { SheetAction } from './ActionSheet';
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
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <ActionSheet visible={visible} onClose={onClose} head={<Text style={styles.line}>{line}</Text>}>
      {onSay && <SheetAction icon="mic-outline" label="Say this line" onPress={pick(onSay)} />}
      <SheetAction icon="copy-outline" label="Copy" onPress={pick(onCopy)} />
      <SheetAction icon="create-outline" label="Edit line" onPress={pick(onEditLine)} />
      <SheetAction
        icon={ignored ? 'eye-outline' : 'eye-off-outline'}
        label={ignored ? 'Unignore line' : 'Ignore line'}
        onPress={pick(onToggleIgnored)}
      />
      <SheetAction icon="globe-outline" label="Language">
        <LanguageSelect priorityLanguages={songLanguages} value={language} onValueChange={(picked) => { onClose(); onPickLanguage(picked); }} />
      </SheetAction>
      {languageOverridden && !!songLanguage && (
        <SheetAction icon="arrow-undo-outline" label={`Back to ${songLanguage}`} onPress={pick(() => onPickLanguage(songLanguage))} />
      )}
      {translationLanguages.map((language) => (
        <SheetAction
          key={language}
          icon="language-outline"
          label={translationLanguages.length > 1 ? `Edit ${language} translation` : 'Edit translation'}
          onPress={pick(() => onEditTranslation(language))}
        />
      ))}
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: 14, fontStyle: 'italic', color: Colors.textSecondary },
});

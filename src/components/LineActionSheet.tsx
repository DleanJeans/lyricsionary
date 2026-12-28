import React from 'react';
import ActionSheet, { SheetAction } from './ActionSheet';
import LanguageSelect from './LanguageSelect';
import { afterModalsClose } from '../utils/modalClose';

interface Props {
  visible: boolean;
  /** Languages of the line's translations that can be edited */
  translationLanguages: string[];
  onClose: () => void;
  /** Opens Say the line for it (LYR-211); left out for an ignored line */
  onSay?: () => void;
  /** The Speaking points saying the whole line right would add now */
  sayPoints?: number;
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
  /** How tall it may be, so the held line and its translation show over it */
  maxHeight?: number;
  /** Its full height, and the screen's */
  onSize: (height: number, screen: number) => void;
}

/**
 * What to do with a line held in Learn: copy it, or open it in the Editor (original or a translation). The line itself
 * is the only one left in the lyrics, right over the menu (LYR-585)
 */
export default function LineActionSheet({ visible, translationLanguages, onClose, onSay, sayPoints = 0, onCopy, onEditLine, ignored, onToggleIgnored, onEditTranslation, language, languageOverridden, songLanguage, songLanguages, onPickLanguage, maxHeight, onSize }: Props) {
  const pick = (action: () => void) => () => {
    onClose();
    action();
  };
  /** For what opens another screen */
  const leave = (action: () => void) => pick(() => afterModalsClose(action));
  return (
    <ActionSheet visible={visible} onClose={onClose} clear maxHeight={maxHeight} onSize={onSize}>
      <SheetAction icon="globe-outline" label="Language">
        <LanguageSelect priorityLanguages={songLanguages} value={language} onValueChange={(picked) => { onClose(); onPickLanguage(picked); }} />
      </SheetAction>
      {languageOverridden && !!songLanguage && (
        <SheetAction icon="arrow-undo-outline" label={`Back to ${songLanguage}`} onPress={pick(() => onPickLanguage(songLanguage))} />
      )}
      {onSay && (
        <SheetAction
          icon="mic-outline"
          label="Say this line"
          pill={sayPoints > 0 ? `+${sayPoints}` : undefined}
          spoken={sayPoints > 0 ? `Say this line, up to ${sayPoints} Speaking points` : undefined}
          onPress={pick(onSay)}
        />
      )}
      <SheetAction icon="copy-outline" label="Copy" onPress={pick(onCopy)} />
      <SheetAction icon="create-outline" label="Edit line" onPress={leave(onEditLine)} />
      {translationLanguages.map((language) => (
        <SheetAction
          key={language}
          icon="language-outline"
          label={translationLanguages.length > 1 ? `Edit ${language} translation` : 'Edit translation'}
          onPress={leave(() => onEditTranslation(language))}
        />
      ))}
      <SheetAction
        icon={ignored ? 'eye-outline' : 'eye-off-outline'}
        label={ignored ? 'Unignore line' : 'Ignore line'}
        onPress={pick(onToggleIgnored)}
      />
    </ActionSheet>
  );
}

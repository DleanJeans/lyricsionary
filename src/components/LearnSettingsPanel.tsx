import { PORTUGUESE_VARIANT_LABELS, type PortugueseVariant } from '../languages/portuguese';
import { Ionicons } from '@expo/vector-icons';
import React, { useState, type ReactNode } from 'react';
import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LANGUAGES, ROMANIZED } from '../constants/languages';
import { Colors, ui } from '../constants/theme';
import Chip from './Chip';
import { chipIconColor, FramePaddingSetting, SettingsHeader, settingsStyles, Tile } from './SettingsControls';
import { Text } from './Text';
import type { TranslationName } from '../utils/translationNames';
import { LyricLevelsSwitch } from '../features/cefrlex';

interface LearnSettingsPanelProps {
  /** Shown above the settings */
  preview?: ReactNode;
  onClose: () => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  /** One line at a time, in bigger text; no toggle while there are no lines or in a quiz */
  lineByLine: boolean;
  onToggleLineByLine?: () => void;
  onEdit: () => void;
  selectedLanguages: string[];
  onLanguagesChange: (languages: string[]) => void;
  availableTranslations: TranslationName[];
  /** The song's versions of the original lyrics, when it has more than one; '' is the main one */
  originals: { id: string; name: string; icon: string | null }[];
  originalId: string;
  /** The chosen original has a different number of lines, so translations are hidden */
  originalsMisaligned: boolean;
  onOriginalChange: (id: string) => void;
  showIpa: boolean;
  onShowIpaChange: (show: boolean) => void;
  showIpaBrackets: boolean;
  onToggleShowIpaBrackets: () => void;
  showEmoji: boolean;
  onShowEmojiChange: (show: boolean) => void;
  /** Flags in front of the lines of a multilingual song */
  showLineFlags: boolean;
  onToggleLineFlags: () => void;
  showMeaning: boolean;
  onShowMeaningChange: (show: boolean) => void;
  blurTranslations: boolean;
  onToggleBlur: () => void;
  reverseLyrics: boolean;
  onToggleReverseLyrics: () => void;
  wideWordSpacing: boolean;
  annotationGap: number;
  onCycleAnnotationGap: () => void;
  framePadding: number;
  onFramePaddingChange: (padding: number) => void;
  onToggleWideWordSpacing: () => void;
  titleAsLyrics: boolean;
  onToggleTitleAsLyrics: () => void;
  highlightNewWords: boolean;
  onToggleHighlightNewWords: () => void;
  quietKnownWords: boolean;
  onToggleQuietKnownWords: () => void;
  autoLineByLine: boolean;
  onToggleAutoLineByLine: () => void;
  autoPlayAudio: boolean;
  onToggleAutoPlayAudio: () => void;
  autoSave: boolean;
  onToggleAutoSave: () => void;
  portugueseVariant: PortugueseVariant;
  onTogglePortugueseVariant: () => void;
  showMasteryLevelColors: boolean;
  onToggleShowMasteryLevelColors: () => void;
  showSections: boolean;
  onToggleShowSections: () => void;
  onCopySections: () => Promise<unknown>;
}

const FONT_MIN = 12;
const FONT_MAX = 32;

function SizeButton({ icon, label, onPress, disabled }: { icon: 'add' | 'remove'; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[styles.sizeButton, disabled && ui.disabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Ionicons name={icon} size={16} color={Colors.textSecondary} />
    </TouchableOpacity>
  );
}

/**
 * Lyrics Display Settings. Phones show it in a sheet like Book Display Settings' (LYR-258), with no preview since
 * the lyrics above it change as you tap; wide layouts show it in a dialog with one.
 */
export default function LearnSettingsPanel({
  preview,
  onClose,
  fontSize,
  onFontSizeChange,
  lineByLine,
  onToggleLineByLine,
  onEdit,
  selectedLanguages,
  onLanguagesChange,
  availableTranslations,
  originals,
  originalId,
  originalsMisaligned,
  onOriginalChange,
  showIpa,
  onShowIpaChange,
  showIpaBrackets,
  onToggleShowIpaBrackets,
  showEmoji,
  onShowEmojiChange,
  showLineFlags,
  onToggleLineFlags,
  showMeaning,
  onShowMeaningChange,
  blurTranslations,
  onToggleBlur,
  reverseLyrics,
  onToggleReverseLyrics,
  wideWordSpacing,
  annotationGap,
  onCycleAnnotationGap,
  framePadding,
  onFramePaddingChange,
  onToggleWideWordSpacing,
  titleAsLyrics,
  onToggleTitleAsLyrics,
  highlightNewWords,
  onToggleHighlightNewWords,
  quietKnownWords,
  onToggleQuietKnownWords,
  autoLineByLine,
  onToggleAutoLineByLine,
  autoPlayAudio,
  portugueseVariant,
  onTogglePortugueseVariant,
  onToggleAutoPlayAudio,
  autoSave,
  onToggleAutoSave,
  showMasteryLevelColors,
  onToggleShowMasteryLevelColors,
  showSections,
  onToggleShowSections,
  onCopySections,
}: LearnSettingsPanelProps) {
  // A chip for each translation, the Romanized one first; a second one in a language is "English 2" or its label
  const languagesToShow = [...availableTranslations]
    .sort((a, b) => Number(b.language === ROMANIZED.name) - Number(a.language === ROMANIZED.name))
    .flatMap((t) => {
      const lang = [ROMANIZED, ...LANGUAGES].find((l) => l.name === t.language);
      return lang ? [{ ...lang, key: t.key, label: t.name, icon: t.icon }] : [];
    });

  const toggleLanguage = (langName: string) => {
    if (selectedLanguages.includes(langName)) {
      onLanguagesChange(selectedLanguages.filter((l) => l !== langName));
    } else {
      onLanguagesChange([...selectedLanguages, langName]);
    }
  };

  const [copiedSections, setCopiedSections] = useState(false);
  const copySections = async () => {
    await onCopySections();
    setCopiedSections(true);
    setTimeout(() => setCopiedSections(false), 2000);
  };

  return (
    <View>
      <SettingsHeader title="Lyrics Display Settings" closeLabel="Close Lyrics display settings" onClose={onClose} />
      <View style={styles.body}>
        {preview}
            <Text style={styles.section}>View</Text>
            <View style={styles.chips}>
              <View style={[ui.chip, styles.sizeChip]}>
                <Text style={styles.sizeAa}>Aa</Text>
                <SizeButton icon="remove" label="Decrease text size" onPress={() => onFontSizeChange(fontSize - 1)} disabled={fontSize <= FONT_MIN} />
                <Text style={styles.sizeText} accessibilityLabel={`Text size ${fontSize}`}>{fontSize}</Text>
                <SizeButton icon="add" label="Increase text size" onPress={() => onFontSizeChange(fontSize + 1)} disabled={fontSize >= FONT_MAX} />
              </View>
              {onToggleLineByLine && (
                <Chip
                  label="1 by 1"
                  icon={<Ionicons name="reader-outline" size={18} color={chipIconColor(lineByLine)} />}
                  on={lineByLine}
                  onPress={onToggleLineByLine}
                />
              )}
            </View>
            <Text style={styles.section}>Above Words</Text>
            <View style={styles.chips}>
              <Chip
                label="Emoji"
                icon={<Ionicons name="happy-outline" size={18} color={chipIconColor(showEmoji)} />}
                on={showEmoji}
                onPress={() => onShowEmojiChange(!showEmoji)}
              />
              <Chip
                label="Meaning"
                icon={<Ionicons name="book-outline" size={18} color={chipIconColor(showMeaning)} />}
                on={showMeaning}
                onPress={() => onShowMeaningChange(!showMeaning)}
              />
              <Chip
                label="IPA"
                icon={<Ionicons name="volume-medium-outline" size={18} color={chipIconColor(showIpa)} />}
                on={showIpa}
                onPress={() => onShowIpaChange(!showIpa)}
              />
              {showIpa && (
                <Chip
                  label="Slashes"
                  icon={<Text style={[styles.slashes, { color: chipIconColor(showIpaBrackets) }]}>/ /</Text>}
                  on={showIpaBrackets}
                  onPress={onToggleShowIpaBrackets}
                />
              )}
              {showIpa && (
                <Chip
                  label={`Portuguese IPA: ${PORTUGUESE_VARIANT_LABELS[portugueseVariant].name}`}
                  icon={<Ionicons name="language-outline" size={18} color={chipIconColor(true)} />}
                  on
                  onPress={onTogglePortugueseVariant}
                />
              )}
            </View>
            {showMeaning && <Text style={styles.meaningQuizNote}>The word meaning quiz is off while Meaning is on.</Text>}

            {originals.length > 0 && (
              <>
                <Text style={styles.section}>Original</Text>
                <View style={styles.chips}>
                  {originals.map((o) => (
                    <Chip
                      key={o.id || 'main'}
                      label={o.name}
                      icon={o.icon ? <Image source={{ uri: o.icon }} style={{ width: 16, height: 16, borderRadius: 3 }} /> : <Ionicons name="musical-notes-outline" size={18} color={chipIconColor(originalId === o.id)} />}
                      on={originalId === o.id}
                      onPress={() => onOriginalChange(o.id)}
                    />
                  ))}
                </View>
                {originalsMisaligned && (
                  <Text style={{ color: Colors.textSecondary, fontSize: 13, marginTop: 6 }}>
                    This version has a different number of lines than the main one, so translations are hidden.
                  </Text>
                )}
              </>
            )}

            {languagesToShow.length > 0 && (
              <>
                <Text style={styles.section}>Translations</Text>
                <View style={styles.chips}>
                  {languagesToShow.map((lang) => (
                    <Chip
                      key={lang.key}
                      label={lang.label}
                      icon={<><Text style={styles.flag}>{lang.flag}</Text>{!!lang.icon && <Image source={{ uri: lang.icon }} style={{ width: 16, height: 16, borderRadius: 3 }} />}</>}
                      on={selectedLanguages.includes(lang.key)}
                      onPress={() => toggleLanguage(lang.key)}
                    />
                  ))}
                </View>
              </>
            )}

            <Text style={styles.section}>Lyrics</Text>
            <View style={styles.chips}>
              {/* The header's song title with colors, meanings and IPA like a lyric line, its words tappable */}
              <Chip
                label="Title as lyrics"
                icon={<Ionicons name="text-outline" size={18} color={chipIconColor(titleAsLyrics)} />}
                on={titleAsLyrics}
                onPress={onToggleTitleAsLyrics}
              />
              <Chip
                label="Song sections"
                icon={<Ionicons name="albums-outline" size={18} color={chipIconColor(showSections)} />}
                on={showSections}
                onPress={onToggleShowSections}
              />
              {/* Translations show and the lyrics blur, to recall each line from its meaning */}
              <Chip
                label="Reverse"
                icon={<Ionicons name="swap-vertical-outline" size={18} color={chipIconColor(reverseLyrics)} />}
                on={reverseLyrics}
                onPress={onToggleReverseLyrics}
              />
              {/* More room between words, for easier tapping */}
              <Chip
                label="Wide spacing"
                icon={<Ionicons name="resize-outline" size={18} color={chipIconColor(wideWordSpacing)} />}
                on={wideWordSpacing}
                onPress={onToggleWideWordSpacing}
              />
              {/* Room each side of the meaning and IPA above a word, so neighbors don't run together */}
              <Chip
                label={`Label gap ${annotationGap}`}
                icon={<Ionicons name="swap-horizontal-outline" size={18} color={chipIconColor(annotationGap > 0)} />}
                on={annotationGap > 0}
                onPress={onCycleAnnotationGap}
              />
              {/* Saved words dimmed and new ones bright, to see what's left to learn */}
              <Chip
                label="New words"
                icon={<Ionicons name="sparkles-outline" size={18} color={chipIconColor(highlightNewWords)} />}
                on={highlightNewWords}
                onPress={onToggleHighlightNewWords}
              />
              {/* Known words without IPA and emoji, so the lyrics are less busy */}
              <Chip
                label="Quiet 100% Meaning"
                icon={<Ionicons name="checkmark-done-outline" size={18} color={chipIconColor(quietKnownWords)} />}
                on={quietKnownWords}
                onPress={onToggleQuietKnownWords}
              />
              {/* A tapped word is saved at Seen; off, it's saved only from its card */}
              <Chip
                label="Auto save"
                icon={<Ionicons name="bookmark-outline" size={18} color={chipIconColor(autoSave)} />}
                on={autoSave}
                onPress={onToggleAutoSave}
              />
              {/* A tapped word shows only its line (1 by 1) while its card is open */}
              <Chip
                label="Auto 1 by 1"
                icon={<Ionicons name="reorder-two-outline" size={18} color={chipIconColor(autoLineByLine)} />}
                on={autoLineByLine}
                onPress={onToggleAutoLineByLine}
              />
              {/* A tapped word plays its pronunciation when its card opens */}
              <Chip
                label="Auto-play audio"
                icon={<Ionicons name="volume-medium-outline" size={18} color={chipIconColor(autoPlayAudio)} />}
                on={autoPlayAudio}
                onPress={onToggleAutoPlayAudio}
              />
              {/* Debug: copy the detected sections to check them */}
              <TouchableOpacity
                style={[ui.chip, styles.iconChip]}
                onPress={copySections}
                accessibilityLabel={copiedSections ? 'Copied sections' : 'Copy sections'}
              >
                <Ionicons name={copiedSections ? 'checkmark' : 'copy-outline'} size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <FramePaddingSetting value={framePadding} onChange={onFramePaddingChange} />

            <View style={styles.tiles}>
              <Tile label="Blur translations" icon="eye-off-outline" on={blurTranslations} onPress={onToggleBlur} />
              <Tile label="Line flags" icon="flag-outline" on={showLineFlags} onPress={onToggleLineFlags} />
              <Tile
                label="Mastery colors"
                icon="color-palette-outline"
                on={showMasteryLevelColors}
                onPress={onToggleShowMasteryLevelColors}
              />
            </View>
            <LyricLevelsSwitch />

            <TouchableOpacity style={styles.editButton} onPress={() => { onEdit(); onClose(); }}>
              <Ionicons name="create-outline" size={18} color={Colors.primaryLight} />
              <Text style={styles.editButtonText}>Edit song</Text>
            </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ...settingsStyles,
  meaningQuizNote: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  iconChip: {
    paddingHorizontal: 12,
  },
  sizeChip: { gap: 8, paddingRight: 4 },
  sizeAa: { fontSize: 14, color: Colors.textSecondary },
  sizeText: { minWidth: 20, textAlign: 'center', fontSize: 14, fontWeight: '600', color: Colors.text, fontVariant: ['tabular-nums'] },
  sizeButton: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.surfaceLight },
});

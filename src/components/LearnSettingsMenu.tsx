import { PORTUGUESE_VARIANT_LABELS, type PortugueseVariant } from '../languages/portuguese';
import { Ionicons } from '@expo/vector-icons';
import React, { useState, type ReactNode } from 'react';
import { Image, Modal, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LANGUAGES, ROMANIZED } from '../constants/languages';
import { Colors } from '../constants/theme';
import { formatIpa } from '../utils/ipaDisplay';
import { LearnLyricsLine, type LearnLine } from './LearnLyricsView';
import { Text } from './Text';
import type { TranslationName } from '../utils/translationNames';

interface LearnSettingsMenuProps {
  visible: boolean;
  onClose: () => void;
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
  onToggleWideWordSpacing: () => void;
  highlightNewWords: boolean;
  onToggleHighlightNewWords: () => void;
  quietKnownWords: boolean;
  onToggleQuietKnownWords: () => void;
  autoLineByLine: boolean;
  onToggleAutoLineByLine: () => void;
  autoPlayAudio: boolean;
  onToggleAutoPlayAudio: () => void;
  portugueseVariant: PortugueseVariant;
  onTogglePortugueseVariant: () => void;
  showMasteryLevelColors: boolean;
  onToggleShowMasteryLevelColors: () => void;
  showSections: boolean;
  onToggleShowSections: () => void;
  onCopySections: () => Promise<unknown>;
  previewLine: LearnLine | null;
  previewLineIndex: number;
  fontSize: number;
  showTranslations: boolean;
  renderPressableText: (text: string, lineIndex: number) => ReactNode;
}

const NO_UNBLURRED = new Set<string>();

// Shown when the song has no saved words with an emoji or IPA to preview
const SAMPLE_WORDS = [
  { text: 'Bonjour', meaning: 'hello', emoji: '👋', ipa: '/bɔ̃.ʒuʁ/', color: Colors.masteryRecognized },
  { text: 'le', meaning: 'the', emoji: '', ipa: '/lə/', color: Colors.masteryKnown },
  { text: 'monde', meaning: 'world', emoji: '🌍', ipa: '/mɔ̃d/', color: Colors.masterySeen },
];

function SamplePreview({
  showIpa,
  showIpaBrackets,
  showEmoji,
  showMeaning,
  showMasteryLevelColors,
  blurTranslations,
  showTranslations,
}: {
  showIpa: boolean;
  showIpaBrackets: boolean;
  showEmoji: boolean;
  showMeaning: boolean;
  showMasteryLevelColors: boolean;
  blurTranslations: boolean;
  showTranslations: boolean;
}) {
  return (
    <View>
      <View style={styles.sampleLine}>
        {SAMPLE_WORDS.map((word) => (
          <View key={word.text} style={styles.sampleWord}>
            <View style={styles.sampleAnnotations}>
              {showEmoji && !!word.emoji && <Text style={styles.sampleAnnotation}>{word.emoji}</Text>}
              {(showMeaning || showIpa) && (
                <View style={{ alignItems: 'center' }}>
                  {showMeaning && <Text style={styles.sampleAnnotation}>{word.meaning}</Text>}
                  {showIpa && <Text style={styles.sampleAnnotation}>{formatIpa(word.ipa, showIpaBrackets)}</Text>}
                </View>
              )}
            </View>
            <Text style={{ fontSize: 18, color: showMasteryLevelColors ? word.color : Colors.text }}>
              {word.text}
            </Text>
          </View>
        ))}
      </View>
      {showTranslations && (
        <View style={[styles.sampleTranslation, blurTranslations && styles.sampleTranslationBlurred]}>
          <Text style={[{ fontSize: 15, color: Colors.primaryLight }, blurTranslations && styles.blurredText]}>
            Hello world
          </Text>
        </View>
      )}
    </View>
  );
}

function Chip({ label, icon, selected, onPress }: {
  label: string;
  icon?: ReactNode;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[styles.chip, selected && styles.chipSelected]} onPress={onPress}>
      {icon}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Tile({ label, icon, on, onPress }: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={[styles.tile, on && styles.tileOn]} onPress={onPress}>
      <Ionicons name={icon} size={22} color={on ? Colors.primaryLight : Colors.textSecondary} />
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileState}>{on ? 'On' : 'Off'}</Text>
    </TouchableOpacity>
  );
}

export default function LearnSettingsMenu({
  visible,
  onClose,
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
  onToggleWideWordSpacing,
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
  showMasteryLevelColors,
  onToggleShowMasteryLevelColors,
  showSections,
  onToggleShowSections,
  onCopySections,
  previewLine,
  previewLineIndex,
  fontSize,
  showTranslations,
  renderPressableText,
}: LearnSettingsMenuProps) {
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

  const chipIconColor = (selected: boolean) => (selected ? Colors.primaryLight : Colors.textSecondary);

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Learn Settings</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close Learn settings">
              <Ionicons name="close" size={24} color={Colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Live preview of the lyrics with the current settings */}
            <View style={styles.preview} pointerEvents="none">
              {previewLine ? (
                <LearnLyricsLine
                  lines={[]}
                  line={previewLine}
                  lineIndex={previewLineIndex}
                  fontSize={fontSize}
                  showTranslations={showTranslations}
                  selectedLanguages={selectedLanguages}
                  blurTranslations={blurTranslations}
                  unblurredTranslations={NO_UNBLURRED}
                  reverse={reverseLyrics && showTranslations}
                  renderPressableText={renderPressableText}
                  onTranslationPress={() => {}}
                />
              ) : (
                <SamplePreview
                  showIpa={showIpa}
                  showIpaBrackets={showIpaBrackets}
                  showEmoji={showEmoji}
                  showMeaning={showMeaning}
                  showMasteryLevelColors={showMasteryLevelColors}
                  blurTranslations={blurTranslations}
                  showTranslations={showTranslations}
                />
              )}
            </View>

            <Text style={styles.sectionTitle}>Above Words</Text>
            <View style={styles.chips}>
              <Chip
                label="Emoji"
                icon={<Ionicons name="happy-outline" size={18} color={chipIconColor(showEmoji)} />}
                selected={showEmoji}
                onPress={() => onShowEmojiChange(!showEmoji)}
              />
              <Chip
                label="Meaning"
                icon={<Ionicons name="book-outline" size={18} color={chipIconColor(showMeaning)} />}
                selected={showMeaning}
                onPress={() => onShowMeaningChange(!showMeaning)}
              />
              <Chip
                label="IPA"
                icon={<Ionicons name="volume-medium-outline" size={18} color={chipIconColor(showIpa)} />}
                selected={showIpa}
                onPress={() => onShowIpaChange(!showIpa)}
              />
              {showIpa && (
                <Chip
                  label="Slashes"
                  icon={<Text style={[styles.slashesIcon, { color: chipIconColor(showIpaBrackets) }]}>/ /</Text>}
                  selected={showIpaBrackets}
                  onPress={onToggleShowIpaBrackets}
                />
              )}
              {showIpa && (
                <Chip
                  label={`Portuguese IPA: ${PORTUGUESE_VARIANT_LABELS[portugueseVariant].name}`}
                  icon={<Ionicons name="language-outline" size={18} color={chipIconColor(true)} />}
                  selected
                  onPress={onTogglePortugueseVariant}
                />
              )}
            </View>
            {showMeaning && <Text style={styles.meaningQuizNote}>The word meaning quiz is off while Meaning is on.</Text>}

            {originals.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Original</Text>
                <View style={styles.chips}>
                  {originals.map((o) => (
                    <Chip
                      key={o.id || 'main'}
                      label={o.name}
                      icon={o.icon ? <Image source={{ uri: o.icon }} style={{ width: 16, height: 16, borderRadius: 3 }} /> : <Ionicons name="musical-notes-outline" size={18} color={chipIconColor(originalId === o.id)} />}
                      selected={originalId === o.id}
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
                <Text style={styles.sectionTitle}>Translations</Text>
                <View style={styles.chips}>
                  {languagesToShow.map((lang) => (
                    <Chip
                      key={lang.key}
                      label={lang.label}
                      icon={<><Text style={styles.flag}>{lang.flag}</Text>{!!lang.icon && <Image source={{ uri: lang.icon }} style={{ width: 16, height: 16, borderRadius: 3 }} />}</>}
                      selected={selectedLanguages.includes(lang.key)}
                      onPress={() => toggleLanguage(lang.key)}
                    />
                  ))}
                </View>
              </>
            )}

            <Text style={styles.sectionTitle}>Lyrics</Text>
            <View style={styles.chips}>
              <Chip
                label="Song sections"
                icon={<Ionicons name="albums-outline" size={18} color={chipIconColor(showSections)} />}
                selected={showSections}
                onPress={onToggleShowSections}
              />
              {/* Translations show and the lyrics blur, to recall each line from its meaning */}
              <Chip
                label="Reverse"
                icon={<Ionicons name="swap-vertical-outline" size={18} color={chipIconColor(reverseLyrics)} />}
                selected={reverseLyrics}
                onPress={onToggleReverseLyrics}
              />
              {/* More room between words, for easier tapping */}
              <Chip
                label="Wide spacing"
                icon={<Ionicons name="resize-outline" size={18} color={chipIconColor(wideWordSpacing)} />}
                selected={wideWordSpacing}
                onPress={onToggleWideWordSpacing}
              />
              {/* Room each side of the meaning and IPA above a word, so neighbors don't run together */}
              <Chip
                label={`Label gap ${annotationGap}`}
                icon={<Ionicons name="swap-horizontal-outline" size={18} color={chipIconColor(annotationGap > 0)} />}
                selected={annotationGap > 0}
                onPress={onCycleAnnotationGap}
              />
              {/* Saved words dimmed and new ones bright, to see what's left to learn */}
              <Chip
                label="New words"
                icon={<Ionicons name="sparkles-outline" size={18} color={chipIconColor(highlightNewWords)} />}
                selected={highlightNewWords}
                onPress={onToggleHighlightNewWords}
              />
              {/* Known words without IPA and emoji, so the lyrics are less busy */}
              <Chip
                label="Quiet known"
                icon={<Ionicons name="checkmark-done-outline" size={18} color={chipIconColor(quietKnownWords)} />}
                selected={quietKnownWords}
                onPress={onToggleQuietKnownWords}
              />
              {/* A tapped word shows only its line (1 by 1) while its card is open */}
              <Chip
                label="Auto 1 by 1"
                icon={<Ionicons name="reorder-two-outline" size={18} color={chipIconColor(autoLineByLine)} />}
                selected={autoLineByLine}
                onPress={onToggleAutoLineByLine}
              />
              {/* A tapped word plays its pronunciation when its card opens */}
              <Chip
                label="Auto-play audio"
                icon={<Ionicons name="volume-medium-outline" size={18} color={chipIconColor(autoPlayAudio)} />}
                selected={autoPlayAudio}
                onPress={onToggleAutoPlayAudio}
              />
              {/* Debug: copy the detected sections to check them */}
              <TouchableOpacity
                style={[styles.chip, styles.iconChip]}
                onPress={copySections}
                accessibilityLabel={copiedSections ? 'Copied sections' : 'Copy sections'}
              >
                <Ionicons name={copiedSections ? 'checkmark' : 'copy-outline'} size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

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

            <TouchableOpacity style={styles.editButton} onPress={() => { onEdit(); onClose(); }}>
              <Ionicons name="create-outline" size={20} color={Colors.text} />
              <Text style={styles.editButtonText}>Edit song</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '90%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: Colors.surface,
    borderRadius: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
  },
  closeButton: {
    padding: 4,
  },
  scrollContent: {
    padding: 20,
    paddingTop: 16,
  },
  preview: {
    backgroundColor: Colors.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginTop: 18,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  meaningQuizNote: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  iconChip: {
    alignSelf: 'stretch',
    paddingHorizontal: 12,
  },
  chipSelected: {
    backgroundColor: 'rgba(108, 92, 231, 0.18)',
    borderColor: Colors.primary,
  },
  chipText: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  chipTextSelected: {
    color: Colors.text,
  },
  flag: {
    fontSize: 16,
  },
  slashesIcon: {
    fontSize: 15,
    fontWeight: '600',
  },
  tiles: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
  },
  tile: {
    flex: 1,
    gap: 6,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: Colors.surfaceLight,
  },
  tileOn: {
    backgroundColor: 'rgba(108, 92, 231, 0.18)',
    borderColor: Colors.primary,
  },
  tileLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
    marginTop: 4,
  },
  tileState: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  editButtonText: {
    fontSize: 15,
    color: Colors.text,
  },
  sampleLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sampleWord: {
    alignItems: 'center',
  },
  sampleAnnotations: {
    minHeight: 14,
    marginBottom: -6,
    flexDirection: 'row',
    gap: 4,
  },
  sampleAnnotation: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  sampleTranslation: {
    alignSelf: 'flex-start',
    marginTop: 4,
    marginHorizontal: -4,
    paddingHorizontal: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  sampleTranslationBlurred: {
    backgroundColor: Colors.surfaceLight,
  },
  blurredText: {
    filter: 'blur(5px)',
  },
});

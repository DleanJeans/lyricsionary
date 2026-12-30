import { ListenFromHere } from './ListenBar';
import LanguagePill from './LanguagePill';
import { openWordDetails } from '../navigation/embeddedLookup';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TouchableOpacity, View, Text as RNText } from 'react-native';
import { Colors, ui } from '../constants/theme';
import { useWiktionaryPronunciation } from '../hooks/useWiktionaryPronunciation';
import { useBookSettings } from '../store/useBookSettings';
import { isIpaKept, isWordIgnored, useStore } from '../store/useStore';
import { makeKnownListChecker } from '../utils/knownList';
import { isGermanLanguage } from '../languages/german';
import CompoundSplitEditor, { SplitButton, useCompoundSplit } from './CompoundSplitEditor';
import MasteryLevelBadge from './MasteryLevelBadge';
import PronunciationAudio from './PronunciationAudio';
import { useCanSpeak } from '../hooks/useCanSpeak';
import { Text } from './Text';
import WordTransformButtons from './WordTransformButtons';
import { WordSkillBars } from './WordSkills';
import type { BookRef, WordEntry } from '../types';
import { wordScore, type Skill, type SkillSetting } from '../utils/skills';
import { unsavedSkillEntry } from '../utils/unsavedSkillEntry';
import { isSplitPhrase, splitPhraseParts } from '../utils/splitPhrases';
import { findSavedWord } from '../utils/wordForms';
import { WordLevelPill } from '../features/cefrlex';

interface NewWordCardProps {
  word: string;
  songId?: string;
  songName?: string;
  artistName?: string;
  /** Books mode: the book's place the word was tapped at, in place of a song */
  book?: BookRef;
  lyricsLine?: string;
  translationLine?: string;
  originalLanguages?: string[];
  onClose: () => void;
  isWide?: boolean;
  occurrence?: number;
  /** Its meaning and IPA are still being fetched from Wiktionary */
  loading?: boolean;
  /** Learn on a phone: the card sits in a sheet under the lyrics, so it drops its own box */
  inSheet?: boolean;
  /** Its skill bars were opened or closed: the saved word's card that takes this one's place keeps them so */
  onLevelOpenChange?: (open: boolean) => void;
  /** The reader: the voice starts at the word's sentence (LYR-419) */
  onListen?: () => void;
}

export default function NewWordCard({
  word,
  songId,
  songName,
  artistName,
  book,
  lyricsLine,
  translationLine,
  originalLanguages,
  onClose,
  isWide = false,
  occurrence,
  loading = false,
  inSheet = false,
  onLevelOpenChange,
  onListen,
}: NewWordCardProps) {
  const navigation = useNavigation<any>();
  const addOrUpdateWord = useStore((s) => s.addOrUpdateWord);
  const setWordSkill = useStore((s) => s.setWordSkill);
  const setAllWordSkills = useStore((s) => s.setAllWordSkills);
  // A book's word follows the Book settings' Auto-play audio (LYR-214), a song's Learn's
  const learnAutoPlay = useStore((s) => s.autoPlayAudio);
  const bookAutoPlay = useBookSettings((s) => s.autoPlayAudio);
  const autoPlayAudio = book ? bookAutoPlay : learnAutoPlay;
  const ignoredWords = useStore((s) => s.ignoredWords);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const toggleKeepIpa = useStore((s) => s.toggleKeepIpa);
  const language = originalLanguages?.[0] || 'unknown';
  const place = { languages: originalLanguages, line: book ? undefined : lyricsLine };
  const isIgnored = isWordIgnored(ignoredWords, word, language, place);
  const ipaKept = isIgnored && isIpaKept(ignoredWords, word, language);
  const wiktionary = useWiktionaryPronunciation(word, originalLanguages?.[0]);

  // No recording: the device's voice says the word (or phrase) instead, once Wiktionary has answered
  const voiceLanguage = originalLanguages?.[0];
  const voiceText = !wiktionary.pending && wiktionary.audio.length === 0 ? word : undefined;
  const voiceOk = useCanSpeak(voiceText ? voiceLanguage : undefined);
  const words = useStore((s) => s.words);
  // Saved while the card is open, e.g. at a level picked from its NEW badge
  const saved = findSavedWord(words, word, language);
  // On the known list (e.g. from a vocabulary test): shown at 100% though not saved, its picker saves it
  const knownLists = useStore((s) => s.knownLists);
  const listed = !saved && makeKnownListChecker(knownLists)(word, language);
  const isGerman = isGermanLanguage(originalLanguages);
  const split = useCompoundSplit(word, isGerman);
  const compoundParts = split.parts;
  const [choosingLevel, setChoosingLevel] = useState(false);

  // The saved word card's skill bars, here before there's a saved word: empty, or full for a known one
  const unsaved = unsavedSkillEntry(word, language, wiktionary.loaded ? wiktionary.audio : undefined, listed);

  // Saves an unsaved word, keeping the recordings so it doesn't fetch them again, then sets what was picked
  const saveAndSet = async <T,>(set: (id: string) => Promise<T>): Promise<T | undefined> => {
    if (!saved) {
      await addOrUpdateWord(word, language, undefined, undefined, listed ? 'Known' : 'Seen', wiktionary.loaded ? wiktionary.audio : undefined);
    }
    const entry = findSavedWord(useStore.getState().words, word, language);
    return entry ? set(entry.id) : undefined;
  };
  const handleSetSkill = (skill: Skill, value: SkillSetting, meaning?: string) => saveAndSet((id) => setWordSkill(id, skill, value, meaning));
  const handleSetAll = (value: SkillSetting) => saveAndSet((id) => setAllWordSkills(id, value));

  const handleLookupOriginalWord = () => {
    openWordDetails({
      // A phrase whose words sit apart is looked up with them together, e.g. "hört auf" for hört … auf
      word: isSplitPhrase(word) ? splitPhraseParts(word).join(' ') : word,
      songId,
      songName,
      artistName,
      lyricsLine,
      translationLine,
      originalLanguages,
      source: 'Learn',
      ...book,
      occurrence,
      ipa: wiktionary.ipa,
    }, { navigation });
  };

  const showSplit = isGerman && !isIgnored;
  const isFetching = loading || wiktionary.pending;

  return (
    <View style={[styles.wordPanel, styles.wordPanelPadded, isWide && styles.wordPanelWide, inSheet && styles.wordPanelInSheet]}>
      <View style={styles.wordHeader}>
        <View style={styles.wordTitle}>
          {/* Saves the word at a level, then shows it as on the saved word's card */}
          {isIgnored && !saved ? (
            <View style={[styles.badge, styles.ignoredBadge]}>
              <Text style={styles.badgeText}>IGNORED</Text>
            </View>
          ) : (
            <MasteryLevelBadge
              level={saved?.masteryLevel ?? (listed ? 'Known' : undefined)}
              score={saved ? wordScore(saved) : listed ? 100 : undefined}
              isNew={!saved && !listed}
              open={choosingLevel}
              onPress={() => {
                setChoosingLevel(!choosingLevel);
                onLevelOpenChange?.(!choosingLevel);
              }}
            />
          )}
          {/* The IPA sits inside the word's text so they share a baseline */}
          <Text style={[styles.wordText, isIgnored && styles.ignoredWordText]}>
            {word}
            {wiktionary.ipa.length > 0 && <RNText style={styles.ipaInline}>{`  ${wiktionary.ipa.join(', ')}`}</RNText>}
          </Text>
          <WordLevelPill word={word} language={language} detail />
          <LanguagePill language={language} languages={originalLanguages} />
          {wiktionary.derivedFrom && (
            <Text style={styles.derivedText} accessibilityLabel={`IPA guessed from ${wiktionary.derivedFrom.join(' and ')}`}>
              ≈ {wiktionary.derivedFrom.join(' + ')}
            </Text>
          )}
        </View>
        <View style={styles.headerTools}>
          {showSplit && !split.editing && <SplitButton style={styles.toolButton} onPress={split.start} />}
          {isIgnored && (
            <TouchableOpacity
              accessibilityLabel={ipaKept ? 'Stop keeping IPA' : 'Keep IPA'}
              accessibilityState={{ selected: ipaKept }}
              style={styles.toolButton}
              onPress={() => toggleKeepIpa(word, language)}
              hitSlop={4}
            >
              <Ionicons name="language-outline" size={20} color={ipaKept ? Colors.primary : Colors.textSecondary} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            accessibilityLabel={isIgnored ? 'Unignore Word' : 'Ignore Word'}
            style={styles.toolButton}
            onPress={() => toggleIgnoredWord(word, language, place)}
            hitSlop={4}
          >
            <Ionicons name={isIgnored ? 'eye-outline' : 'eye-off-outline'} size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityLabel="Close" style={styles.toolButton} onPress={onClose} hitSlop={4}>
            <Ionicons name="close" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>
      {(wiktionary.audio.length > 0 || isFetching || (!!voiceText && voiceOk)) && (
        <View style={styles.ipaRow}>
          <PronunciationAudio audio={wiktionary.audio} wordId={saved?.id} tools={false} compact short autoPlay={autoPlayAudio} speechText={voiceText} speechLanguage={voiceLanguage} />
          {isFetching && (
            <View style={styles.loadingRow} accessibilityLabel="Loading from Wiktionary">
              <ActivityIndicator size="small" color={Colors.textSecondary} />
              <Text style={styles.loadingText}>
                {wiktionary.pending ? (loading ? 'Loading IPA and meaning…' : 'Loading IPA…') : 'Loading meaning…'}
              </Text>
            </View>
          )}
        </View>
      )}
      {showSplit && compoundParts && !split.editing && (
        <Text style={styles.compoundText}>{compoundParts.map((p) => p.text).join(' · ')}</Text>
      )}

      {choosingLevel && (
        <View style={styles.levelPicker}>
          <WordSkillBars entry={saved ?? unsaved} onSetSkill={handleSetSkill} onSetAll={handleSetAll} />
        </View>
      )}

      <View style={styles.actionRow}>
        {onListen && <ListenFromHere onPress={onListen} style={styles.listen} />}
        <TouchableOpacity
          accessibilityLabel="Search New Word"
          style={[styles.chip, styles.chipFilled, styles.chipGrow]}
          onPress={handleLookupOriginalWord}
        >
          <Ionicons name="search" size={16} color={Colors.white} />
          <Text style={[styles.chipText, styles.chipTextFilled]}>Look up</Text>
        </TouchableOpacity>
      </View>

      {split.editing && <CompoundSplitEditor word={word} split={split} />}

      <WordTransformButtons
        word={word}
        songId={songId}
        songName={songName}
        artistName={artistName}
        lyricsLine={lyricsLine}
        translationLine={translationLine}
        originalLanguages={originalLanguages}
        source="Learn"
        book={book}
        hideOriginalWord
        compact
        extraWords={showSplit ? compoundParts?.map((p) => p.lookup) : undefined}
      />
    </View>
  );
}

// Let long words (e.g. German compounds) wrap on web, where unbreakable words overflow by default
const webWordBreak = Platform.OS === 'web' ? ({ wordBreak: 'break-word' } as object) : {};

const styles = StyleSheet.create({
  wordPanel: {
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  wordPanelPadded: {
    padding: 16,
  },
  wordPanelInSheet: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    marginHorizontal: 0,
    marginBottom: 0,
    paddingTop: 0,
    paddingBottom: 4,
  },
  wordPanelWide: {
    marginHorizontal: 0,
    marginBottom: 0,
  },
  wordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  // Level, word and IPA share a row; a long word pushes the IPA under it
  wordTitle: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 2,
  },
  wordText: {
    ...webWordBreak,
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '700',
    color: Colors.text,
  },
  ignoredWordText: {
    color: Colors.textSecondary,
  },
  badge: {
    backgroundColor: Colors.success,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  levelPicker: {
    marginTop: 10,
  },
  ignoredBadge: {
    backgroundColor: Colors.textMuted,
  },
  badgeText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  ipaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  // Plain RN Text inside the word's text, since the app's Text leaves the weight to inherit, which would make it bold
  ipaInline: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontFamily: 'GoogleSans',
    fontWeight: 'normal',
  },
  derivedText: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontStyle: 'italic',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loadingText: {
    color: Colors.textMuted,
    fontSize: 13,
  },
  compoundText: {
    marginTop: 4,
    color: Colors.textSecondary,
    fontSize: 14,
  },
  headerTools: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: -6,
    marginRight: -6,
  },
  toolButton: {
    padding: 6,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    zIndex: 10,
  },
  chip: ui.outlineButtonCompact,
  listen: { minHeight: 32, flexGrow: 1 },
  chipFilled: ui.buttonOn,
  chipGrow: {
    flex: 1,
    justifyContent: 'center',
  },
  chipSecondary: {},
  chipText: ui.outlineCompactText,
  chipTextFilled: {
    color: Colors.white,
  },
  chipTextSecondary: {},
});

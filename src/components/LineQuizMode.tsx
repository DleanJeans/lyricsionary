import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import BusyTouchable from './BusyTouchable';
import { Colors, ui, Radius } from '../constants/theme';
import { isRomanized } from '../constants/languages';
import type { SpotifyLyricsSync } from '../hooks/useSpotifyLyricsSync';
import { pauseQuizSong, playQuizSong } from '../services/music';
import { playingOn } from '../utils/musicSources';
import { useStore } from '../store/useStore';
import type { Song, WordEntry } from '../types';
import { findMeaningHighlight, findPickedHighlight } from '../utils/definitionHighlight';
import { peekSynonyms } from '../utils/meaningSynonyms';
import { removeSpecialChars } from '../utils/cleanLyrics';
import { formatIpa } from '../utils/ipaDisplay';
import { pickLineQuiz, stepQuizLine, type LineQuizItem } from '../utils/lineQuiz';
import type { ReviewWay } from '../utils/reviewQuiz';
import { wordLanguagesOf, type LineWordFinder } from '../utils/lineLanguage';
import Dictation from './Dictation';
import LineTypingQuiz from './LineTypingQuiz';
import { makeIgnoredWordChecker } from '../store/useStore';
import type { LearnLine } from './LearnLyricsView';
import LineDrill from './LineDrill';
import SwitchQuizButton from './SwitchQuizButton';
import { Text } from './Text';
import WordQuiz, { ListenAudio } from './WordQuiz';

const GAP = '_____';

interface LineQuizModeProps {
  song: Song;
  lines: LearnLine[];
  /** The lines with lyrics, in order */
  contentLines: number[];
  /** The line to start on when Spotify isn't playing the song */
  startLine: number;
  /** The translations shown in Learn, the first of which is the line's hint */
  translationLanguages: string[];
  /** Each word of a line found and ignored in its own language, for lines that mix the song's (LYR-13) */
  finderFor: (line: string) => LineWordFinder;
  spotify: SpotifyLyricsSync;
  isWide?: boolean;
}

/**
 * Quiz mode in Learn, for a song whose words are all saved: one quiz on each line, line after line,
 * going back to the first after the last. While Spotify plays the song with synced lyrics, the line
 * playing is quizzed instead, the next one once the quiz is answered and the song has moved on.
 */
export default function LineQuizMode({
  song,
  lines,
  contentLines,
  startLine,
  translationLanguages,
  finderFor,
  spotify,
  isWide,
}: LineQuizModeProps) {
  const synced = spotify.isThisSong && spotify.timings === 'ready';
  const syncedLine =
    synced && spotify.currentLine !== null && contentLines.includes(spotify.currentLine) ? spotify.currentLine : null;
  const [quiz, setQuiz] = useState<{ lineIndex: number; item: LineQuizItem | null; round: number } | null>(null);
  const [answered, setAnswered] = useState(false);
  // The line Spotify was on when the quiz was answered: the next quiz waits for the song to move on
  const [answeredAtLine, setAnsweredAtLine] = useState<number | null>(null);
  // Words asked since quiz mode started, so a repeated chorus asks another of its words
  const asked = useRef(new Set<string>());
  // How often each way of asking a word came up, so each comes up about as often
  const wayCounts = useRef(new Map<ReviewWay, number>());

  // The line's translation in the first of Learn's shown languages, its hint and what it's typed from
  // (the one in the language the song's is learned from, when it has one)
  const translationOf = (lineIndex: number) => {
    const usable = lines[lineIndex]?.translations.filter(
      (t) => t.show && t.text.trim() && !isRomanized(t.language) && translationLanguages.includes(t.key)
    );
    return (usable?.find((t) => t.first) ?? usable?.[0])?.text.trim() || undefined;
  };

  /** Quizzes the line, or the next one with something to ask (unless it's the one Spotify plays) */
  const startAt = (target: number, step: 1 | -1 = 1, followingSpotify = false) => {
    const { words, ignoredWords } = useStore.getState();
    const ignored = makeIgnoredWordChecker(ignoredWords);
    const songLanguage = song.originalLanguages?.[0] ?? '';
    let at = target;
    let item: LineQuizItem | null = null;
    for (let tries = 0; tries < contentLines.length; tries++) {
      const finder = finderFor(lines[at]?.original ?? '');
      item = pickLineQuiz({
        line: lines[at]?.original ?? '',
        lineIndex: at,
        songId: song.id,
        findEntry: finder.findEntry,
        words,
        asked: asked.current,
        counts: wayCounts.current,
        canDictate: spotify.source.listening && spotify.isThisSong && spotify.times[at] != null,
        hasTranslation: !!translationOf(at),
        englishTranslation: lines[at]?.translations.find((t) => t.language === 'English' && t.text.trim())?.text.trim(),
        isIgnored: (word) => ignored(word, finder.languageOf(word) ?? songLanguage, { languages: wordLanguagesOf(song, lines[at]?.original, word, words), line: lines[at]?.original }),
      });
      if (item || followingSpotify) break;
      at = stepQuizLine(contentLines, at, step) ?? at;
    }
    if (item?.entry) asked.current.add(item.entry.id);
    setQuiz((prev) => ({ lineIndex: at, item, round: (prev?.round ?? 0) + 1 }));
    setAnswered(false);
    setAnsweredAtLine(null);
    return at;
  };

  // The line playing on Spotify, else where Learn was
  useEffect(() => {
    if (!lines.length || !contentLines.length) return;
    if (!quiz) startAt(syncedLine ?? startLine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines.length, contentLines.length]);

  // Following Spotify: the line playing once the quiz is answered and the song has gone on from there,
  // or right away when there's nothing to answer on this line
  useEffect(() => {
    if (syncedLine === null || !quiz || syncedLine === quiz.lineIndex) return;
    if (quiz.item && (!answered || syncedLine === answeredAtLine)) return;
    startAt(syncedLine, 1, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncedLine, answered, answeredAtLine]);

  // A rebuilt line counts once for each saved word put in place without a slip (skills.ts 'rebuild')
  const creditRebuilt = (pieces: string[], slips: number[]) => {
    const right = new Map<string, WordEntry>();
    const slipped = new Set<string>();
    const { findEntry } = finderFor(quiz ? lines[quiz.lineIndex]?.original ?? '' : '');
    pieces.forEach((piece, i) => {
      const entry = findEntry(removeSpecialChars(piece));
      if (!entry) return;
      if (slips[i] > 0) slipped.add(entry.id);
      else right.set(entry.id, entry);
    });
    const { recordQuizAnswer } = useStore.getState();
    for (const id of right.keys()) if (!slipped.has(id)) void recordQuizAnswer(id, 'lyric', true, 1, false, 'rebuild');
  };

  const markAnswered = () => {
    setAnswered(true);
    setAnsweredAtLine(syncedLine);
  };

  const step = (direction: 1 | -1) => {
    if (!quiz) return;
    const target = stepQuizLine(contentLines, quiz.lineIndex, direction);
    if (target === null) return;
    const shown = startAt(target, direction);
    // Following Spotify, the song goes there too
    if (synced && spotify.times[shown] != null) void spotify.seekToLine(shown);
  };

  // Song mode: the song plays (unless it already is); a listening quiz pauses it for its own recording
  const quizMode = quiz?.item?.mode;
  const quizRound = quiz?.round;
  useEffect(() => {
    if (quizRound === undefined || quizMode === 'dictation' || quizMode === 'line-listen') return;
    if (quizMode === 'listen') void pauseQuizSong();
    else void playQuizSong(song.songName, song.artistName ?? '', true, { song, line: lines[quiz?.lineIndex ?? -1]?.original ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizRound]);

  if (!quiz) return null;
  const { item, lineIndex, round } = quiz;
  const line = lines[lineIndex]?.original ?? '';
  const translation = translationOf(lineIndex);
  const position = contentLines.indexOf(lineIndex) + 1;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, isWide && styles.contentWide]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={styles.card}>
        <View style={styles.header}>
          <BusyTouchable spinnerColor={Colors.text} onPress={() => step(-1)} hitSlop={8} style={styles.stepButton} accessibilityRole="button" accessibilityLabel="Previous line">
            <Ionicons name="chevron-back" size={20} color={Colors.text} />
          </BusyTouchable>
          <View style={styles.headerMiddle}>
            <Text style={styles.title}>{`Quiz · Line ${position} of ${contentLines.length}`}</Text>
            {syncedLine !== null && (
              <View style={styles.following}>
                <Ionicons name="musical-note" size={12} color={Colors.spotify} />
                <Text style={styles.followingText}>{`Following ${playingOn(spotify.source, spotify.appName)}`}</Text>
              </View>
            )}
          </View>
          <BusyTouchable spinnerColor={Colors.text} onPress={() => step(1)} hitSlop={8} style={styles.stepButton} accessibilityRole="button" accessibilityLabel="Next line">
            <Ionicons name="chevron-forward" size={20} color={Colors.text} />
          </BusyTouchable>
        </View>
        {item ? (
          <LineQuestion
            key={round}
            item={item}
            line={line}
            translation={translation}
            answered={answered}
            onAnswered={markAnswered}
            onRebuilt={creditRebuilt}
            onPlayLine={() => void spotify.playLine(lineIndex)}
            onSkip={() => step(1)}
            language={song.originalLanguages?.[0] ?? ''}
            isWide={isWide}
          />
        ) : (
          <>
            <Text style={styles.line}>{line}</Text>
            <Text style={styles.hint}>Nothing to ask on this line</Text>
          </>
        )}
      </View>
      {syncedLine !== null && answered && syncedLine === lineIndex ? (
        <Text style={styles.waiting}>The next line's quiz comes as the song gets there</Text>
      ) : null}
      <BusyTouchable spinnerColor={Colors.white}
        style={[styles.nextButton, !answered && item && styles.nextButtonQuiet]}
        onPress={() => step(1)}
        accessibilityRole="button"
        accessibilityLabel={answered || !item ? 'Go on to the next line' : 'Skip this line'}
      >
        <Text style={[styles.nextText, !answered && item && styles.nextTextQuiet]}>
          {answered || !item ? (position === contentLines.length ? 'Back to the first line' : 'Next line') : 'Skip'}
        </Text>
        <Ionicons
          name={position === contentLines.length ? 'refresh' : 'arrow-forward'}
          size={16}
          color={answered || !item ? Colors.white : Colors.textSecondary}
        />
      </BusyTouchable>
    </ScrollView>
  );
}


function LineQuestion({
  item,
  line,
  translation,
  answered,
  onAnswered,
  onRebuilt,
  onPlayLine,
  onSkip,
  language,
  isWide,
}: {
  language: string;
  /** A rebuilt line's pieces and the wrong taps before each */
  onRebuilt: (pieces: string[], slips: number[]) => void;
  item: LineQuizItem;
  line: string;
  translation?: string;
  answered: boolean;
  onAnswered: () => void;
  onPlayLine: () => void;
  /** Goes on to the next line, e.g. closing the dictation */
  onSkip: () => void;
  isWide?: boolean;
}) {
  // A listening quiz that can't be heard is asked from the line instead
  const [noAudio, setNoAudio] = useState(false);
  // The word whose recording has played through, from when its answer is timed (LYR-279)
  const [heardEntry, setHeardEntry] = useState<string>();
  const { entry, kind, wordAt, ipa, meaning, practice } = item;
  const mode: LineQuizItem['mode'] = noAudio && item.mode === 'listen' ? (kind === 'meaning' ? 'meaning' : 'gap') : item.mode;

  if (mode === 'drill') {
    return (
      <>
        <Text style={styles.prompt}>Rebuild the line</Text>
        <LineDrill
          line={line}
          hint={translation}
          onDone={(pieces, slips) => {
            // Only the first time through counts; Again is practice
            if (!answered) onRebuilt(pieces, slips);
            onAnswered();
          }}
        />
      </>
    );
  }
  if ((mode === 'line-listen' || mode === 'line-translate') && item.lineTyping) {
    // A line that can't be heard is typed from its translation, else skipped
    const typingMode = mode === 'line-listen' && !noAudio ? 'listen' : 'translate';
    if (typingMode === 'translate' && !translation) return null;
    return (
      <LineTypingQuiz
        key={typingMode}
        line={line}
        mode={typingMode}
        language={language}
        translation={translation}
        setup={item.lineTyping}
        canPlay
        onPlay={onPlayLine}
        onCantPlay={() => (translation ? setNoAudio(true) : onSkip())}
        onAnswered={() => onAnswered()}
      />
    );
  }
  if (mode === 'dictation') {
    return (
      <>
        {answered && <Text style={styles.line}>{line}</Text>}
        <Dictation line={line} language={language} onPlay={onPlayLine} onChecked={(checked) => checked && onAnswered()} onClose={onSkip} />
      </>
    );
  }
  if (!entry || !kind || !item.quiz || !wordAt) return null;

  const before = line.slice(0, wordAt.start);
  const lineWord = line.slice(wordAt.start, wordAt.end);
  const after = line.slice(wordAt.end);
  // What would give the answer away shows once it's answered: an IPA or listening quiz shows nothing
  // else, a gap shows the line without the word, a meaning quiz hides the line's translation
  const showLine = answered || (!ipa && mode !== 'listen');
  const blank = !answered && (mode === 'gap' || mode === 'spell');
  const hint =
    kind === 'meaning'
      ? answered
        ? translation
        : undefined
      : mode === 'gap'
        ? translation || meaning
        : answered
          ? translation || meaning
          : undefined;

  // The word's meaning in the translation, in bold like the word in its line
  // (exactly where it was picked, when the word's saved context for this line remembers it)
  const picked = entry.contexts?.find((c) => c.definition === meaning && (c.definitionAt !== undefined || c.highlight) && c.context.trim() === line.trim());
  const hintRanges =
    hint && hint === translation && meaning
      ? findPickedHighlight(hint, picked) ??
        findMeaningHighlight(
          hint,
          [meaning, ...meaning.split(/[,;/]+/).map((m) => m.replace(/\([^)]*\)/g, '').trim()).filter(Boolean)],
          peekSynonyms([{ text: meaning }], entry.language)
        )
      : null;

  return (
    <>
      {showLine && (
        <Text style={styles.line}>
          {before}
          {blank ? GAP : <Text style={[styles.line, styles.lineWord, answered && kind === 'lyric' && styles.lineAnswer]}>{lineWord}</Text>}
          {after}
        </Text>
      )}
      {mode === 'listen' && <ListenAudio entry={entry} replayKeys="main" autoPlay={!answered} onAutoPlayDone={() => setHeardEntry(entry.id)} />}
      {ipa && <Text style={styles.ipa}>{formatIpa(ipa, true)}</Text>}
      {hint ? (
        <Text style={styles.hint}>
          {hintRanges ? (
            hintRanges.map(([start, end], i) => (
              <React.Fragment key={i}>
                {hint.slice(i === 0 ? 0 : hintRanges[i - 1][1], start)}
                <Text style={styles.hintMeaning}>{hint.slice(start, end)}</Text>
              </React.Fragment>
            ))
          ) : null}
          {hintRanges ? hint.slice(hintRanges[hintRanges.length - 1][1]) : hint}
        </Text>
      ) : null}
      <WordQuiz
        entry={entry}
        kind={kind}
        boostLine={kind === 'lyric' && mode === 'gap' ? line : undefined}
        prompt={
          kind === 'meaning' && ipa && !answered ? (
            'What does this word mean?'
          ) : kind === 'meaning' && mode === 'listen' && !answered ? (
            'What does the word you heard mean?'
          ) : kind === 'meaning' ? (
            <>
              What does <Text style={styles.quizWord}>{lineWord}</Text> mean here?
            </>
          ) : mode === 'spell' ? (
            'Spell the word pronounced like this'
          ) : mode === 'listen' ? (
            'Which word did you hear?'
          ) : (
            'Which word goes in the gap?'
          )
        }
        build={() => item.quiz!}
        onAnswered={onAnswered}
        practice={practice}
        typed={mode === 'spell'}
        audio={mode !== 'listen'}
        listenQuiz={mode === 'listen'}
        awaitsAudio={mode === 'listen' && heardEntry !== entry.id}
        showDue={!practice}
        isWide={isWide}
      />
      {mode === 'listen' && !answered && <SwitchQuizButton onPress={() => setNoAudio(true)} />}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    padding: 12,
    gap: 10,
  },
  contentWide: {
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  card: { ...ui.card, padding: 14, gap: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerMiddle: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  following: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  followingText: {
    fontSize: 12,
    color: Colors.spotify,
  },
  stepButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prompt: {
    fontSize: 14,
    color: Colors.textSecondary,
  },
  line: {
    fontSize: 20,
    lineHeight: 28,
    color: Colors.text,
  },
  lineWord: {
    fontWeight: '700',
  },
  lineAnswer: {
    color: Colors.success,
  },
  ipa: {
    fontSize: 26,
    color: Colors.text,
    textAlign: 'center',
    paddingVertical: 8,
  },
  hint: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontStyle: 'italic',
  },
  hintMeaning: {
    fontSize: 14,
    fontStyle: 'italic',
    fontWeight: '700',
    color: Colors.text,
  },
  quizWord: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  waiting: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    borderRadius: Radius.button,
    paddingVertical: 12,
  },
  nextButtonQuiet: { backgroundColor: 'transparent', borderWidth: 1, borderColor: Colors.primary },
  nextText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.white,
  },
  nextTextQuiet: {
    color: Colors.textSecondary,
  },
});

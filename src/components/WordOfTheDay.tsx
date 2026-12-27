import { Ionicons } from '@expo/vector-icons';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Colors, Radius } from '../constants/theme';
import { useReadyToCount } from '../hooks/useReadyToCount';
import { StoreHiddenContext, useStoreWhileShown, useWordsLater } from '../hooks/useStoreWhileShown';
import { afterPaint } from '../utils/afterPaint';
import { type DayWordCard, dayWordCards, saveTodayCache, useTodayCache } from '../utils/todayCache';
import { shownDefinition } from '../utils/partOfSpeech';
import { localDay } from '../utils/wordQuiz';
import { getFlagForLanguage } from '../constants/languages';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { highlightWord, nextRotationIndex, WORD_OF_THE_DAY_SECONDS, wordsOfTheDay } from '../utils/wordOfTheDay';
import Bone from './Bone';
import SelectableTranslation from './SelectableTranslation';
import { Text } from './Text';

/** How long the full bar takes to run back to empty, and how long it sits full before the next language */
const DRAIN_MS = 400;
const FULL_MS = 250;

/** A day's word, its meaning and the line it was saved from */
function CardWord({ pick }: { pick: DayWordCard }) {
  const { word, context, ipa, song, translation } = pick;
  const definition = shownDefinition(pick.definition, context.partOfSpeech);
  const line = song ? context.context! : null;
  const highlight = line ? highlightWord(line, [word, ...(pick.forms ?? [])], context.occurrence) : null;

  return (
    <>
      <Text style={styles.word}>
        {pick.emoji ? `${pick.emoji} ` : ''}
        {word}
        {ipa ? <Text style={styles.ipa}>{`  ${ipa}`}</Text> : null}
      </Text>
      <Text style={styles.definition}>{definition}</Text>
      {line && (
        <>
          <Text style={styles.line}>
            {highlight ? (
              <>
                <Text style={styles.line}>{highlight.before}</Text>
                <Text style={[styles.line, styles.lineWord]}>{highlight.word}</Text>
                <Text style={styles.line}>{highlight.after}</Text>
              </>
            ) : (
              line
            )}
          </Text>
          {translation ? (
            // Highlights the meaning shown above; taps pass through to the card
            <View pointerEvents="none">
              <SelectableTranslation translation={translation} onSelect={() => {}} value={definition} language={pick.language} valueAt={context.definitionAt} highlight={context.highlight} style={styles.translation} />
            </View>
          ) : null}
          <Text style={styles.song}>{song!.name}</Text>
        </>
      )}
    </>
  );
}

/** One saved word a day in the sidebar, with its meaning and line; tapping opens its song at that line */
export default function WordOfTheDay({ onOpen }: { onOpen: (songId: string, focus: { word: string; line: string; occurrence?: number }) => void }) {
  const words = useWordsLater();
  const songs = useStoreWhileShown((s) => s.songs);
  const day = localDay(Date.now());
  const excluded = useStore((s) => s.excludedLanguages);
  // As last picked until the sidebar is on screen (LYR-534)
  const ready = useReadyToCount();
  const cached = useTodayCache().cards?.[day];
  const fresh = useMemo(
    () => (ready ? dayWordCards(wordsOfTheDay(words, day, (l) => isLanguageExcluded(excluded, l)), songs) : null),
    [ready, words, songs, day, excluded]
  );
  const picks = useMemo(() => fresh ?? cached?.filter((p) => !isLanguageExcluded(excluded, p.language)) ?? [], [fresh, cached, excluded]);
  // Kept with tomorrow's, so a new day's first start has them too
  useEffect(() => {
    if (!fresh) return;
    let live = true;
    void afterPaint(() => {
      if (!live) return;
      const next = localDay(Date.now() + 864e5);
      saveTodayCache({ cards: { [day]: fresh, [next]: dayWordCards(wordsOfTheDay(words, next, (l) => isLanguageExcluded(excluded, l)), songs) } });
    });
    return () => {
      live = false;
    };
  }, [fresh]);
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);
  const count = picks.length;
  const current = count ? Math.min(index, count - 1) : 0;
  // Each language shows for a few seconds, then the next one, round and round; tapping a flag restarts the timer.
  // The bar runs back from wherever it is, fills, and sits full before the language changes. It runs on the UI
  // thread, so what's on screen is what the timer is at; it is the timer, so reduced motion doesn't skip it
  // Not behind the closed sidebar
  const hidden = useContext(StoreHiddenContext);
  useEffect(() => {
    if (count < 2 || hidden) return;
    const next = () => setIndex(nextRotationIndex(current, count));
    const reduceMotion = ReduceMotion.Never;
    progress.value = withSequence(
      reduceMotion,
      withTiming(0, { duration: DRAIN_MS, easing: Easing.inOut(Easing.quad), reduceMotion }),
      withTiming(1, { duration: WORD_OF_THE_DAY_SECONDS * 1000, easing: Easing.linear, reduceMotion }),
      withDelay(
        FULL_MS,
        withTiming(1, { duration: 0, reduceMotion }, (finished) => {
          if (finished) scheduleOnRN(next);
        }),
        reduceMotion
      )
    );
    return () => cancelAnimation(progress);
  }, [current, count, progress, hidden]);
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));
  const pick = picks[current];
  if (!pick) return !fresh && !cached ? <Bone raised style={styles.bone} /> : null;
  const { word, context, song } = pick;
  const definition = shownDefinition(pick.definition, context.partOfSpeech);
  const line = song ? context.context! : null;

  return (
    <View style={styles.wrap}>
      {count > 1 && (
        <View style={styles.flags}>
          {picks.map((p, i) => (
            <TouchableOpacity
              key={p.language}
              onPress={() => setIndex(i)}
              style={[styles.flag, i === current && styles.flagOn]}
              accessibilityRole="button"
              accessibilityLabel={`Word of the day in ${p.language}`}
            >
              <Text style={styles.flagText}>{getFlagForLanguage(p.language)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <TouchableOpacity
        style={styles.card}
        disabled={!line}
        onPress={() => song && line && onOpen(song.id, { word, line, occurrence: context.occurrence })}
        accessibilityRole={line ? 'button' : undefined}
        accessibilityLabel={`Word of the day: ${word}, ${definition}`}
      >
        <View style={styles.header}>
          <Ionicons name="sunny-outline" size={14} color={Colors.warning} />
          <Text style={styles.title}>Word of the day</Text>
        </View>
        {/* Every language's word, on top of each other with one seen: the card is as tall as the tallest, so
            nothing around it moves as they take turns (LYR-560) */}
        <View style={styles.words}>
          {picks.map((p, i) => (
            <View
              key={p.language}
              style={[styles.wordBody, i !== current && styles.unseen]}
              accessibilityElementsHidden={i !== current}
              importantForAccessibility={i !== current ? 'no-hide-descendants' : 'auto'}
              aria-hidden={i !== current}
            >
              <CardWord pick={p} />
            </View>
          ))}
        </View>
        {count > 1 && (
          <View style={styles.track}>
            <Animated.View style={[styles.bar, barStyle]} />
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10, gap: 8 },
  bone: { marginTop: 10, height: 120, borderRadius: Radius.card },
  card: {
    padding: 12,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 3,
    overflow: 'hidden',
  },
  // Each as wide as the card and drawn over the one before; the row is as tall as the tallest
  words: { flexDirection: 'row' },
  wordBody: { width: '100%', marginRight: '-100%', gap: 3 },
  unseen: { opacity: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  title: { flex: 1, fontSize: 11, fontWeight: '700', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  flags: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  flag: { width: 32, height: 32, borderRadius: 9, borderWidth: 1, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center', opacity: 0.55 },
  flagOn: { opacity: 1, borderColor: Colors.primary, backgroundColor: Colors.primary + '40' },
  flagText: { fontSize: 15 },
  // Inset by the card's radius: its rounded corners would cut off the ends of the bar, and a full bar with them
  track: { position: 'absolute', left: Radius.card, right: Radius.card, bottom: 0, height: 2 },
  bar: { height: 2, backgroundColor: Colors.primary, transformOrigin: 'left' },
  word: { fontSize: 18, fontWeight: '700', color: Colors.text },
  // Nested Text resets its font size, so the IPA sets its own
  ipa: { fontSize: 13, fontWeight: 'normal', color: Colors.textSecondary },
  definition: { fontSize: 13, color: Colors.textSecondary },
  line: { fontSize: 13, color: Colors.text, fontStyle: 'italic', marginTop: 4 },
  // Nested Text resets its font size, so each piece of the line repeats it in styles.line
  lineWord: { fontWeight: '700', color: Colors.primaryLight },
  translation: { fontSize: 12, color: Colors.textSecondary },
  song: { fontSize: 11, color: Colors.textMuted },
});

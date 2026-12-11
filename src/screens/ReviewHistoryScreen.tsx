import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import ScreenWrapper from '../components/ScreenWrapper';
import { Text } from '../components/Text';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { openWordLookup } from '../navigation/navigationRef';
import { startReview } from '../navigation/reviewHost';
import { useStore } from '../store/useStore';
import type { RootTabParamList, WordEntry } from '../types';
import { buildReviewItems, QUIZ_TYPES } from '../utils/reviewQuiz';
import {
  allReviews,
  groupReviewsByDay,
  loadReviewLogs,
  REPEAT_TAG_MIN,
  reviewDayLabel,
  reviewDurationLabel,
  reviewLanguages,
  reviewScore,
  reviewTimeLabel,
  scoreTone,
  subscribeReviewLogs,
  timesAskedThisWeek,
  type ReviewLog,
  type ReviewLogItem,
} from '../utils/reviewLog';
import { settingsBackTarget } from '../utils/settingsNav';

/** Word chips a review's card shows before "+n more" */
const CHIPS_SHOWN = 5;

const toneColor = { good: Colors.success, ok: Colors.warning, bad: Colors.danger } as const;
const languageName = (lang: string) => getLanguageNameFromCode(lang) ?? lang;

function usePastReviews(): ReviewLog[] | null {
  const words = useStore((s) => s.words);
  const [saved, setSaved] = useState<ReviewLog[] | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => loadReviewLogs().then((l) => alive && setSaved([...l]));
    read();
    const unsubscribe = subscribeReviewLogs(read);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return useMemo(() => (saved ? allReviews(saved, words) : null), [saved, words]);
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function ReviewCard({ review, onOpen }: { review: ReviewLog; onOpen: () => void }) {
  const { right, total } = reviewScore(review);
  const langs = reviewLanguages(review);
  return (
    <TouchableOpacity onPress={onOpen} style={[styles.card, review.rebuilt && styles.cardRebuilt]} accessibilityRole="button" accessibilityLabel={`Review at ${reviewTimeLabel(review.startedAt)}, ${right} of ${total} right`}>
      <View style={styles.cardTop}>
        <Text style={styles.cardTime}>
          {reviewTimeLabel(review.startedAt)}
          <Text style={styles.cardDuration}>{` · ${reviewDurationLabel(review)}`}</Text>
        </Text>
        <Text style={[styles.cardScore, { color: toneColor[scoreTone(right, total)] }]}>{`${right} of ${total} right`}</Text>
      </View>
      {langs.length > 1 && (
        <View style={styles.langRow}>
          {langs.map(([lang, n]) => (
            <Text key={lang} style={styles.langTag}>{`${getFlagForLanguage(lang)} ${n}`}</Text>
          ))}
        </View>
      )}
      <View style={styles.wordChips}>
        {review.items.slice(0, CHIPS_SHOWN).map((i) => (
          <Text key={i.wordId} style={[styles.wordChip, { borderColor: i.correct ? Colors.success : Colors.danger }]} numberOfLines={1}>
            {i.word}
          </Text>
        ))}
        {review.items.length > CHIPS_SHOWN && <Text style={styles.moreChip}>{`+${review.items.length - CHIPS_SHOWN} more`}</Text>}
      </View>
      {review.rebuilt && <Text style={styles.rebuiltNote}>Rebuilt from answers, before reviews were saved</Text>}
    </TouchableOpacity>
  );
}

function ReviewList({ reviews, onOpen }: { reviews: ReviewLog[]; onOpen: (id: string) => void }) {
  const [language, setLanguage] = useState<string | null>(null);
  const languages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reviews) for (const i of r.items) counts.set(i.language, (counts.get(i.language) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l);
  }, [reviews]);
  const shown = language ? reviews.filter((r) => r.items.some((i) => i.language === language)) : reviews;
  const now = Date.now();
  const monthAgo = now - 30 * 86400000;
  const lastMonth = reviews.filter((r) => r.startedAt > monthAgo);
  const wordsLastMonth = lastMonth.reduce((n, r) => n + r.items.length, 0);
  return (
    <>
      <Text style={styles.subtitle}>{`${lastMonth.length} ${lastMonth.length === 1 ? 'review' : 'reviews'} · ${wordsLastMonth} words in the last 30 days`}</Text>
      {languages.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroll}>
          <Chip label="All" on={!language} onPress={() => setLanguage(null)} />
          {languages.map((l) => (
            <Chip key={l} label={`${getFlagForLanguage(l)} ${languageName(l)}`} on={language === l} onPress={() => setLanguage(l)} />
          ))}
        </ScrollView>
      )}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {!shown.length && <Text style={styles.empty}>No reviews yet. Finish a review and it shows up here.</Text>}
        {groupReviewsByDay(shown, now).map(({ day, reviews: dayReviews }) => (
          <View key={day} style={styles.day}>
            <Text style={styles.dayLabel}>{day}</Text>
            {dayReviews.map((r) => (
              <ReviewCard key={r.id} review={r} onOpen={() => onOpen(r.id)} />
            ))}
          </View>
        ))}
      </ScrollView>
    </>
  );
}

function quizLabel(type?: string) {
  return type ? QUIZ_TYPES.find((t) => t.id === type)?.label ?? type : 'Quiz';
}

function ItemRow({ item, word, first }: { item: ReviewLogItem; word?: WordEntry; first: boolean }) {
  const asked = timesAskedThisWeek(word);
  const points = item.points;
  return (
    <TouchableOpacity
      style={[styles.row, !first && styles.rowDivider]}
      disabled={!word}
      onPress={() => word && openWordLookup({ word: word.word, wordId: word.id, originalLanguages: [word.language], source: 'Words' })}
      accessibilityRole="button"
      accessibilityLabel={`${item.word}, ${item.correct ? 'right' : 'wrong'}`}
    >
      <Ionicons name={item.correct ? 'checkmark-circle-outline' : 'close-circle-outline'} size={20} color={item.correct ? Colors.success : Colors.danger} />
      <View style={styles.rowMain}>
        <Text style={styles.rowWord} numberOfLines={1}>
          {item.word}
          {item.meaning ? <Text style={styles.rowMeaning}>{`  ${item.meaning}`}</Text> : null}
        </Text>
        <View style={styles.rowMeta}>
          <Text style={styles.rowFlag}>{getFlagForLanguage(item.language)}</Text>
          <Text style={styles.rowQuiz} numberOfLines={1}>{`${quizLabel(item.type)}${item.hinted ? ', hint' : ''}`}</Text>
          {asked >= REPEAT_TAG_MIN && <Text style={styles.repeatTag}>{`· asked ${asked} times this week`}</Text>}
        </View>
      </View>
      {points !== undefined && (
        <Text style={[styles.points, { color: points > 0 ? Colors.success : points < 0 ? Colors.danger : Colors.textMuted }]}>
          {points > 0 ? `+${points}` : `${points}`}
        </Text>
      )}
    </TouchableOpacity>
  );
}

type Filter = 'all' | 'wrong' | 'right';

function ReviewDetail({ review }: { review: ReviewLog }) {
  const words = useStore((s) => s.words);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const [filter, setFilter] = useState<Filter>('all');
  const { right, wrong, total } = reviewScore(review);
  const points = review.items.reduce((n, i) => n + (i.points ?? 0), 0);
  const hasPoints = review.items.some((i) => i.points !== undefined);
  const shown = review.items.filter((i) => filter === 'all' || (filter === 'right') === i.correct);
  const wrongWords = review.items.filter((i) => !i.correct).map((i) => byId.get(i.wordId)).filter((w): w is WordEntry => !!w);
  const reviewWrong = () => {
    const st = useStore.getState();
    const items = buildReviewItems(wrongWords, st.words, undefined, undefined, st.songs);
    if (items.length) startReview({ dueItems: items, startSize: items.length });
  };
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.subtitle}>
        {`${reviewDurationLabel(review)} · ${reviewLanguages(review).map(([l]) => languageName(l)).join(', ')}`}
      </Text>
      {review.rebuilt && <Text style={styles.rebuiltNote}>Rebuilt from answers, before reviews were saved, so it may hold answers from notifications too</Text>}
      <View style={styles.stats}>
        <View style={styles.stat}><Text style={[styles.statValue, { color: Colors.success }]}>{right}</Text><Text style={styles.statLabel}>right</Text></View>
        <View style={styles.stat}><Text style={[styles.statValue, { color: Colors.danger }]}>{wrong}</Text><Text style={styles.statLabel}>wrong</Text></View>
        {hasPoints && (
          <View style={styles.stat}><Text style={[styles.statValue, { color: Colors.primaryLight }]}>{points > 0 ? `+${points}` : `${points}`}</Text><Text style={styles.statLabel}>points</Text></View>
        )}
      </View>
      <View style={styles.chips}>
        <Chip label={`All ${total}`} on={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={`Wrong ${wrong}`} on={filter === 'wrong'} onPress={() => setFilter('wrong')} />
        <Chip label={`Right ${right}`} on={filter === 'right'} onPress={() => setFilter('right')} />
      </View>
      {shown.length > 0 && (
        <View style={styles.list}>
          {shown.map((i, n) => (
            <ItemRow key={`${i.wordId}-${i.at}`} item={i} word={byId.get(i.wordId)} first={n === 0} />
          ))}
        </View>
      )}
      {wrongWords.length > 0 && (
        <TouchableOpacity style={styles.again} onPress={reviewWrong} accessibilityRole="button">
          <Text style={styles.againText}>{`Review the ${wrongWords.length} wrong ${wrongWords.length === 1 ? 'word' : 'words'} again`}</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

/** Past reviews, newest first, each opening to the words it asked (LYR-67) */
export default function ReviewHistoryScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<RootTabParamList, 'ReviewHistory'>>();
  const focused = useIsFocused();
  const reviews = usePastReviews();
  const id = route.params?.id;
  const from = route.params?.from;
  const open = id ? reviews?.find((r) => r.id === id) : undefined;
  const back = () => {
    if (id) navigation.setParams({ id: undefined });
    else navigation.navigate(settingsBackTarget(from));
  };

  useEffect(() => {
    if (!focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, id, from]);

  const title = open ? `${reviewDayLabel(open.startedAt)}, ${reviewTimeLabel(open.startedAt)}` : 'Review history';
  return (
    <ScreenWrapper>
      <View style={styles.header}>
        <TouchableOpacity onPress={back} style={styles.back} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading} accessibilityRole="header">{title}</Text>
      </View>
      {!reviews ? null : open ? (
        <ReviewDetail review={open} />
      ) : (
        <ReviewList reviews={reviews} onOpen={(reviewId) => navigation.setParams({ id: reviewId })} />
      )}
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  subtitle: { fontSize: 13, color: Colors.textSecondary, marginBottom: 12 },
  content: { gap: 12, paddingBottom: 40, maxWidth: 640, width: '100%' },
  chipScroll: { flexGrow: 0, marginBottom: 12 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, color: Colors.textSecondary },
  chipTextOn: { color: Colors.white, fontWeight: '600' },
  empty: { fontSize: 14, color: Colors.textSecondary, paddingVertical: 24, textAlign: 'center' },
  day: { gap: 10 },
  dayLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: Colors.textMuted, marginTop: 4 },
  card: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  cardRebuilt: { borderStyle: 'dashed' },
  cardTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  cardTime: { fontSize: 16, fontWeight: '600', color: Colors.text },
  cardDuration: { fontSize: 13, fontWeight: '400', color: Colors.textSecondary },
  cardScore: { fontSize: 15, fontWeight: '700' },
  langRow: { flexDirection: 'row', gap: 6 },
  langTag: { fontSize: 12, color: Colors.textSecondary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  wordChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  wordChip: { fontSize: 13, color: Colors.text, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, maxWidth: 160 },
  moreChip: { fontSize: 13, color: Colors.primaryLight, paddingHorizontal: 6, paddingVertical: 5 },
  rebuiltNote: { fontSize: 12, color: Colors.textSecondary },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  statValue: { fontSize: 20, fontWeight: '700' },
  statLabel: { fontSize: 12, color: Colors.textSecondary },
  list: { borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 52 },
  rowDivider: { borderTopWidth: 1, borderTopColor: Colors.border },
  rowMain: { flex: 1, minWidth: 0, gap: 3 },
  rowWord: { fontSize: 15, fontWeight: '600', color: Colors.text },
  rowMeaning: { fontSize: 15, fontWeight: '400', color: Colors.textSecondary },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowFlag: { fontSize: 12 },
  rowQuiz: { fontSize: 12, color: Colors.textMuted, flexShrink: 1 },
  repeatTag: { fontSize: 12, color: Colors.warning },
  points: { fontSize: 13, fontWeight: '600' },
  again: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  againText: { fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
});

import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenWrapper from '../components/ScreenWrapper';
import { Text } from '../components/Text';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useEmbeddedLookup } from '../navigation/embeddedLookup';
import { openWordLookup } from '../navigation/navigationRef';
import { useIsWide } from '../hooks/useLayout';
import WordLookupScreen from './WordLookupScreen';
import { startReview } from '../navigation/reviewHost';
import { useStore } from '../store/useStore';
import type { RootTabParamList, WordEntry } from '../types';
import { buildReviewItems, QUIZ_TYPES } from '../utils/reviewQuiz';
import {
  allReviews,
  chipsThatFit,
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

/** Word chips a card measures to fill its row; more than this never fit one row */
const CHIPS_MEASURED = 16;
const CHIP_GAP = 6;
/** Room kept for "+nn more" */
const MORE_WIDTH = 84;
const REBUILT_NOTE = 'Rebuilt from answers, before reviews were saved';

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
  // Worked out after the screen has painted, so its spinner shows at once instead of an empty screen
  const [reviews, setReviews] = useState<ReviewLog[] | null>(null);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setReviews(allReviews(saved, words)), 0);
    return () => clearTimeout(timer);
  }, [saved, words]);
  return reviews;
}

// A day's heading sits closer to its first review than reviews to each other
const ListGap = ({ leadingItem }: { leadingItem?: { review?: ReviewLog } }) => <View style={{ height: leadingItem && !leadingItem.review ? 8 : 12 }} />;

/** An info button that shows its text in a bubble while tapped (or hovered, on web) */
function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.tipWrap}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        onHoverIn={() => setOpen(true)}
        onHoverOut={() => setOpen(false)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={text}
      >
        <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
      </Pressable>
      {open && (
        <View style={styles.tip} pointerEvents="none">
          <Text style={styles.tipText}>{text}</Text>
        </View>
      )}
    </View>
  );
}

/** The word chips, as many as fill one row with room for "+n more" */
function WordChips({ items }: { items: ReviewLogItem[] }) {
  const measured = items.slice(0, CHIPS_MEASURED);
  const [width, setWidth] = useState(0);
  const [widths, setWidths] = useState<(number | undefined)[]>([]);
  const ready = width > 0 && measured.every((_, i) => widths[i] !== undefined);
  const count = ready ? chipsThatFit(widths as number[], items.length, width, CHIP_GAP, MORE_WIDTH) : 0;
  const chip = (i: ReviewLogItem) => [styles.wordChip, { borderColor: i.correct ? Colors.success : Colors.danger }];
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {/* Laid out unseen to measure each chip; the shown row then holds as many as fit */}
      <View style={styles.measureRow} pointerEvents="none" aria-hidden>
        {measured.map((i, n) => (
          <Text
            key={`${i.wordId}-${n}`}
            style={chip(i)}
            numberOfLines={1}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              setWidths((prev) => (prev[n] === w ? prev : Object.assign([...prev], { [n]: w })));
            }}
          >
            {i.word}
          </Text>
        ))}
      </View>
      <View style={[styles.wordChips, !ready && { opacity: 0 }]}>
        {(ready ? items.slice(0, count) : measured.slice(0, 1)).map((i, n) => (
          <Text key={`${i.wordId}-${n}`} style={chip(i)} numberOfLines={1}>
            {i.word}
          </Text>
        ))}
        {ready && items.length > count && <Text style={styles.moreChip}>{`+${items.length - count} more`}</Text>}
      </View>
    </View>
  );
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
        <View style={styles.cardWhen}>
          <Text style={styles.cardTime}>
            {reviewTimeLabel(review.startedAt)}
            <Text style={styles.cardDuration}>{` · ${reviewDurationLabel(review)}`}</Text>
          </Text>
          {review.rebuilt && <InfoTip text={REBUILT_NOTE} />}
        </View>
        <Text style={[styles.cardScore, { color: toneColor[scoreTone(right, total)] }]}>{`${right} of ${total} right`}</Text>
      </View>
      {langs.length > 1 && (
        <View style={styles.langRow}>
          {langs.map(([lang, n]) => (
            <Text key={lang} style={styles.langTag}>{`${getFlagForLanguage(lang)} ${n}`}</Text>
          ))}
        </View>
      )}
      <WordChips items={review.items} />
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
  const shown = useMemo(() => (language ? reviews.filter((r) => r.items.some((i) => i.language === language)) : reviews), [reviews, language]);
  const now = Date.now();
  const monthAgo = now - 30 * 86400000;
  const lastMonth = reviews.filter((r) => r.startedAt > monthAgo);
  const wordsLastMonth = lastMonth.reduce((n, r) => n + r.items.length, 0);
  const rows = useMemo(
    () => groupReviewsByDay(shown, now).flatMap(({ day, reviews: dayReviews }) => [{ key: `day-${day}`, day, review: undefined as ReviewLog | undefined }, ...dayReviews.map((r) => ({ key: r.id, day, review: r }))]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shown]
  );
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
      {/* A list that draws only what's on screen: months of reviews are hundreds of cards */}
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item: row }) =>
          row.review ? <ReviewCard review={row.review} onOpen={() => onOpen(row.review!.id)} /> : <Text style={styles.dayLabel}>{row.day}</Text>
        }
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={ListGap}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={7}
        ListEmptyComponent={<Text style={styles.empty}>No reviews yet. Finish a review and it shows up here.</Text>}
      />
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
      onPress={() => {
        if (!word) return;
        const params = { word: word.word, wordId: word.id, originalLanguages: [word.language], source: 'Words' as const };
        // Wide: in the right panel, beside the list (as in Words and Learn); else as its own screen
        const lookup = useEmbeddedLookup.getState();
        if (lookup.hosted === 'ReviewHistory') lookup.open(params);
        else openWordLookup(params);
      }}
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
  const insets = useSafeAreaInsets();
  const wrongWords = review.items.filter((i) => !i.correct).map((i) => byId.get(i.wordId)).filter((w): w is WordEntry => !!w);
  const reviewWrong = () => {
    const st = useStore.getState();
    const items = buildReviewItems(wrongWords, st.words, undefined, undefined, st.songs);
    if (items.length) startReview({ dueItems: items, startSize: items.length });
  };
  return (
    <View style={styles.detail}>
    <ScrollView style={styles.detailScroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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
    </ScrollView>
    {/* Docked under the list, so it's at hand however long the review was */}
    {wrongWords.length > 0 && (
      <View style={[styles.dock, { paddingBottom: 12 + insets.bottom }]}>
        <TouchableOpacity style={styles.again} onPress={reviewWrong} accessibilityRole="button">
          <Text style={styles.againText}>{`Review the ${wrongWords.length} wrong ${wrongWords.length === 1 ? 'word' : 'words'} again`}</Text>
        </TouchableOpacity>
      </View>
    )}
    </View>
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

  const isWide = useIsWide();
  const lookupParams = useEmbeddedLookup((s) => s.params);
  useEffect(() => {
    useEmbeddedLookup.getState().setHosted(isWide && focused ? 'ReviewHistory' : null);
    return () => useEmbeddedLookup.getState().setHosted(null);
  }, [isWide, focused]);

  const title = open ? `${reviewDayLabel(open.startedAt)}, ${reviewTimeLabel(open.startedAt)}` : 'Review history';
  return (
    <ScreenWrapper>
      <View style={styles.splitRow}>
      <View style={styles.splitMain}>
      <View style={styles.header}>
        <TouchableOpacity onPress={back} style={styles.back} hitSlop={6} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={24} color={Colors.text} />
        </TouchableOpacity>
        <Text style={styles.heading} accessibilityRole="header">{title}</Text>
      </View>
      {!reviews ? (
        <ActivityIndicator style={styles.loading} color={Colors.primaryLight} accessibilityLabel="Loading reviews" />
      ) : open ? (
        <ReviewDetail review={open} />
      ) : (
        <ReviewList reviews={reviews} onOpen={(reviewId) => navigation.setParams({ id: reviewId })} />
      )}
      </View>
      {isWide && lookupParams && (
        <View style={styles.lookupPanel}>
          <WordLookupScreen embedded />
        </View>
      )}
      </View>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  splitRow: { flex: 1, flexDirection: 'row' },
  splitMain: { flex: 1, minWidth: 0 },
  // Full-bleed to the right edge, past the screen's padding, like Words' right panel
  lookupPanel: { width: 440, marginLeft: 16, marginRight: -16, borderLeftWidth: 1, borderLeftColor: Colors.border },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  heading: { fontSize: 22, fontWeight: '700', color: Colors.text, flexShrink: 1 },
  subtitle: { fontSize: 13, color: Colors.textSecondary, marginBottom: 12 },
  content: { gap: 12, paddingBottom: 40, maxWidth: 640, width: '100%' },
  // Kept at the chips' full height: in a column with the list, a scroll view would otherwise shrink and cut them
  chipScroll: { flexGrow: 0, flexShrink: 0, marginBottom: 12 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  loading: { marginTop: 48 },
  cardWhen: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  tipWrap: { position: 'relative', zIndex: 10 },
  tip: { position: 'absolute', top: 22, left: -100, width: 220, padding: 8, borderRadius: 8, backgroundColor: Colors.surfaceLight, borderWidth: 1, borderColor: Colors.border, zIndex: 10, elevation: 6, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  tipText: { fontSize: 12, color: Colors.text },
  measureRow: { position: 'absolute', opacity: 0, flexDirection: 'row', left: 0, top: 0 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, color: Colors.textSecondary },
  chipTextOn: { color: Colors.white, fontWeight: '600' },
  empty: { fontSize: 14, color: Colors.textSecondary, paddingVertical: 24, textAlign: 'center' },
  dayLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: Colors.textMuted, marginTop: 8 },
  card: { gap: 10, padding: 14, borderRadius: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  cardRebuilt: { borderStyle: 'dashed' },
  // Above the chips that follow it, so the info bubble opening from it draws over them
  cardTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, position: 'relative', zIndex: 2, elevation: 2 },
  cardTime: { fontSize: 16, fontWeight: '600', color: Colors.text },
  cardDuration: { fontSize: 13, fontWeight: '400', color: Colors.textSecondary },
  cardScore: { fontSize: 15, fontWeight: '700' },
  langRow: { flexDirection: 'row', gap: 6 },
  langTag: { fontSize: 12, color: Colors.textSecondary, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  wordChips: { flexDirection: 'row', alignItems: 'center', gap: CHIP_GAP, overflow: 'hidden' },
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
  detail: { flex: 1, maxWidth: 640, width: '100%' },
  detailScroll: { flex: 1 },
  dock: { paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.background },
  again: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  againText: { fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
});

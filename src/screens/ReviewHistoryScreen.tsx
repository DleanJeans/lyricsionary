import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenWrapper from '../components/ScreenWrapper';
import { Text } from '../components/Text';
import { getFlagForLanguage, getLanguageNameFromCode } from '../constants/languages';
import { Colors } from '../constants/theme';
import { hostLookupWhile, openWordDetails, useEmbeddedLookup } from '../navigation/embeddedLookup';
import { openSongAtLine } from '../navigation/navigationRef';
import { useIsWide } from '../hooks/useLayout';
import WordLookupScreen from './WordLookupScreen';
import { startReview } from '../navigation/reviewHost';
import { useStore } from '../store/useStore';
import { useStoreWhileShown } from '../hooks/useStoreWhileShown';
import type { RootTabParamList, WordEntry } from '../types';
import { buildReviewItems } from '../utils/reviewQuiz';
import ReviewDoneView from '../components/ReviewDoneView';
import { pastDoneCards, reviewPoints, type ReviewDoneCard } from '../utils/reviewDone';
import { levelGainsFromPoints } from '../utils/reviewLevels';
import {
  allReviews,
  chipsPicked,
  groupReviewsByDay,
  loadReviewLogs,
  reviewDayLabel,
  reviewDurationLabel,
  reviewLanguages,
  reviewScore,
  reviewTimeLabel,
  scoreTone,
  subscribeReviewLogs,
  type ReviewLog,
  type ReviewLogItem,
} from '../utils/reviewLog';
import { settingsBackTarget } from '../utils/settingsNav';

/** Word chips a card measures to fill its row; more than this never fit one row */
const CHIPS_MEASURED = 16;
const CHIP_GAP = 6;
/** Digits of the "+n more" labels measured, so the room kept for it is its real width */
const MORE_DIGITS = [1, 2, 3];
const moreLabel = (n: number) => `+${n} more`;
const REBUILT_NOTE = 'Rebuilt from answers, before reviews were saved';

const toneColor = { good: Colors.success, ok: Colors.warning, bad: Colors.danger } as const;
const languageName = (lang: string) => getLanguageNameFromCode(lang) ?? lang;

function usePastReviews(): ReviewLog[] | null {
  // Kept while another screen shows: this screen stays mounted once opened, and rebuilding every review
  // from every word's answers on each answer given elsewhere (a quiz) slowed that screen down
  const words = useStoreWhileShown((s) => s.words);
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
/** Space between cards; the list's own separator, so its container adds no gap on top */
const LIST_GAP = 6;
const ListGap = ({ leadingItem }: { leadingItem?: { review?: ReviewLog } }) => <View style={{ height: leadingItem && !leadingItem.review ? 4 : LIST_GAP }} />;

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
  const [moreWidths, setMoreWidths] = useState<(number | undefined)[]>([]);
  const ready = width > 0 && measured.every((_, i) => widths[i] !== undefined) && MORE_DIGITS.every((_, i) => moreWidths[i] !== undefined);
  const moreWidth = (left: number) => moreWidths[Math.min(String(left).length, MORE_DIGITS.length) - 1] ?? 0;
  const picked = ready ? chipsPicked(widths as number[], items.length, width, CHIP_GAP, moreWidth) : [];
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
        {MORE_DIGITS.map((d, n) => (
          <Text
            key={`more-${d}`}
            style={styles.moreChip}
            numberOfLines={1}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              setMoreWidths((prev) => (prev[n] === w ? prev : Object.assign([...prev], { [n]: w })));
            }}
          >
            {moreLabel(10 ** d - 1)}
          </Text>
        ))}
      </View>
      <View style={[styles.wordChips, !ready && { opacity: 0 }]}>
        {(ready ? picked.map((p) => items[p]) : measured.slice(0, 1)).map((i, n) => (
          <Text key={`${i.wordId}-${n}`} style={chip(i)} numberOfLines={1}>
            {i.word}
          </Text>
        ))}
        {ready && items.length > picked.length && <Text style={styles.moreChip}>{moreLabel(items.length - picked.length)}</Text>}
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
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={ListGap}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={7}
        ListEmptyComponent={<Text style={styles.empty}>No reviews yet. Finish a review and it shows up here.</Text>}
      />
    </>
  );
}

/** A past review, opened as the Review done page it ended on (LYR-122), with "Review the wrong words again" docked under it */
function ReviewDetail({ review }: { review: ReviewLog }) {
  const words = useStoreWhileShown((s) => s.words);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const { right, total } = reviewScore(review);
  const cards = useMemo(() => pastDoneCards(review), [review]);
  // Reviews saved before their levels were kept show the words gained from their answers' points
  const kept = review.result?.levels;
  const levels = useMemo(() => kept ?? levelGainsFromPoints(review.items), [kept, review.items]);
  const insets = useSafeAreaInsets();
  const wrongWords = review.items.filter((i) => !i.correct).map((i) => byId.get(i.wordId)).filter((w): w is WordEntry => !!w);
  const reviewWrong = () => {
    const st = useStore.getState();
    const items = buildReviewItems(wrongWords, st.words, undefined, undefined, st.songs);
    if (items.length) startReview({ dueItems: items, startSize: items.length });
  };
  const openWord = (card: ReviewDoneCard) => {
    const word = byId.get(card.wordId);
    const params = { word: word?.word ?? card.word, wordId: card.wordId, originalLanguages: [word?.language ?? card.language], source: 'Words' as const };
    // Wide: in the right panel, beside the review (as in Words and Learn); else as its own screen
    openWordDetails(params);
  };
  return (
    <View style={styles.detail}>
    <ScrollView style={styles.detailScroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.subtitle}>
        {`${reviewDurationLabel(review)} · ${reviewLanguages(review).map(([l]) => languageName(l)).join(', ')}`}
      </Text>
      {review.rebuilt && <Text style={styles.rebuiltNote}>Rebuilt from answers, before reviews were saved, so it may hold answers from notifications too</Text>}
      <ReviewDoneView
        right={right}
        total={total}
        retries={review.result?.retries}
        points={reviewPoints(review.items)}
        leveledUp={review.result?.leveledUp}
        dropped={review.result?.dropped}
        levels={levels}
        levelsWordsOnly={!kept}
        cards={cards}
        onOpenLine={(target) => openSongAtLine(target.songId, { word: target.word, line: target.line, occurrence: target.occurrence })}
        onOpenWord={openWord}
      />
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
  const reviews = usePastReviews();
  const id = route.params?.id;
  const from = route.params?.from;
  const open = id ? reviews?.find((r) => r.id === id) : undefined;
  const back = () => {
    if (id) navigation.setParams({ id: undefined });
    else navigation.navigate(settingsBackTarget(from));
  };

  // Focus effects, not the focus hook, which drew the whole screen (its cards included) again on leaving it
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => sub.remove();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, from]),
  );

  const isWide = useIsWide();
  const lookupParams = useEmbeddedLookup((s) => s.params);
  useFocusEffect(useCallback(() => hostLookupWhile('ReviewHistory', isWide), [isWide]));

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
  listContent: { paddingBottom: 40, maxWidth: 640, width: '100%' },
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
  detail: { flex: 1, maxWidth: 640, width: '100%' },
  detailScroll: { flex: 1 },
  dock: { paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.background },
  again: { height: 48, borderRadius: 12, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  againText: { fontSize: 15, fontWeight: '700', color: Colors.white },
});

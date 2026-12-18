import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { filterDoneCards, signedPoints, type ReviewDoneCard, type ReviewDoneFilter } from '../utils/reviewDone';
import type { LanguageLevelRows } from '../utils/reviewLevels';
import { REPEAT_TAG_MIN, timesAskedThisWeek } from '../utils/reviewLog';
import { QUIZ_TYPES } from '../utils/reviewQuiz';
import type { ReviewResultTarget } from '../utils/reviewResult';
import ReviewLevelProgress from './ReviewLevelProgress';
import { Text } from './Text';

export interface ReviewDoneViewProps {
  right: number;
  total: number;
  /** Missed words asked again at the end, and how many were right */
  retries?: { right: number; total: number };
  points?: number;
  leveledUp?: number;
  dropped?: number;
  /** Only right after a review: every word due now */
  dueLeft?: number;
  levels: LanguageLevelRows[];
  /** Past reviews saved before levels were kept: the words gained, with no level bars */
  levelsWordsOnly?: boolean;
  cards: ReviewDoneCard[];
  /** The card's line: opens its song there */
  onOpenLine: (target: ReviewResultTarget) => void;
  /** The card's word: opens its meaning (the right panel on wide web) */
  onOpenWord: (card: ReviewDoneCard) => void;
}

const quizLabel = (type?: string) => (type ? QUIZ_TYPES.find((t) => t.id === type)?.label ?? type : undefined);

function FilterChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

/** One reviewed word: green when right the first time, red when not, with its meaning, the line it was asked from, its quiz and points */
function DoneCardBox({ card, asked, onOpenLine, onOpenWord }: { card: ReviewDoneCard; asked: number; onOpenLine: (t: ReviewResultTarget) => void; onOpenWord: (c: ReviewDoneCard) => void }) {
  const { target, line, wordAt, correct } = card;
  const color = correct ? Colors.success : Colors.danger;
  const quiz = quizLabel(card.type);
  const points = card.points ? signedPoints(card.points) : '';
  return (
    <TouchableOpacity
      activeOpacity={target ? 0.7 : 1}
      disabled={!target}
      onPress={() => target && onOpenLine(target)}
      accessibilityRole={target ? 'button' : undefined}
      accessibilityLabel={target ? `Open ${card.word} in its song` : undefined}
      style={[styles.box, { borderColor: color, backgroundColor: correct ? 'rgba(0, 184, 148, 0.12)' : 'rgba(255, 107, 107, 0.12)' }]}
    >
      <View style={styles.boxTop}>
        <Ionicons name={correct ? 'checkmark-circle' : 'close-circle'} size={18} color={color} />
        <Text style={styles.word} numberOfLines={1} onPress={() => onOpenWord(card)} accessibilityRole="link" accessibilityLabel={`${card.word}, ${correct ? 'right' : 'wrong'}: open its meaning`}>
          {`${getFlagForLanguage(card.language)} ${card.word}`}
        </Text>
        {card.meaning ? <Text style={styles.meaning} numberOfLines={1}>{card.meaning}</Text> : null}
      </View>
      {line ? (
        <Text style={styles.line}>
          {wordAt ? (
            <>
              {line.slice(0, wordAt.start)}
              <Text style={[styles.line, { color, fontWeight: '700' }]}>{line.slice(wordAt.start, wordAt.end)}</Text>
              {line.slice(wordAt.end)}
            </>
          ) : (
            line
          )}
        </Text>
      ) : null}
      {line && card.translation ? <Text style={styles.translation}>{card.translation}</Text> : null}
      {(quiz || points || asked >= REPEAT_TAG_MIN) && (
        <View style={styles.meta}>
          {quiz ? <Text style={styles.quiz} numberOfLines={1}>{`${quiz}${card.hinted ? ', hint' : ''}`}</Text> : null}
          {asked >= REPEAT_TAG_MIN && <Text style={styles.repeat}>{`· asked ${asked} times this week`}</Text>}
          {/* A word that earned nothing shows no points (LYR-122) */}
          {points ? <Text style={[styles.points, { color: card.points! > 0 ? Colors.success : Colors.danger }]}>{points}</Text> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

/**
 * Review done (LYR-122): the summary, Level progress and word cards, the same right after a review and
 * when a past one is opened from Review history. The host adds its own header and buttons.
 */
export default function ReviewDoneView(props: ReviewDoneViewProps) {
  const { right, total, retries, points, leveledUp, dropped, dueLeft, levels, levelsWordsOnly, cards, onOpenLine, onOpenWord } = props;
  const [filter, setFilter] = useState<ReviewDoneFilter>('all');
  const words = useStore((s) => s.words);
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const wrong = cards.filter((c) => !c.correct).length;
  const shown = filterDoneCards(cards, filter);
  return (
    <View style={styles.summary}>
      <Ionicons name="trophy-outline" size={40} color={Colors.primaryLight} />
      <Text style={styles.summaryText}>{`${right} of ${total} right`}</Text>
      {retries && retries.total > 0 && (
        <Text style={styles.hint}>{`${retries.right} of ${retries.total} missed ${retries.total === 1 ? 'word' : 'words'} right the second time`}</Text>
      )}
      <View style={styles.statsRow}>
        {points !== undefined && (
          <View style={styles.stat}>
            <Text style={styles.pointsStat}>{signedPoints(points)}</Text>
            <Text style={styles.statText}>points</Text>
          </View>
        )}
        {leveledUp !== undefined && (
          <View style={styles.stat}>
            <Ionicons name="trending-up" size={18} color={Colors.primaryLight} />
            <Text style={styles.statText}>{`${leveledUp} leveled up`}</Text>
          </View>
        )}
        {!!dropped && (
          <View style={styles.stat}>
            <Ionicons name="trending-down" size={18} color={Colors.textSecondary} />
            <Text style={styles.statText}>{`${dropped} dropped`}</Text>
          </View>
        )}
        {dueLeft !== undefined && (
          <View style={styles.stat}>
            <Ionicons name="time-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.statText}>{`${dueLeft} due left`}</Text>
          </View>
        )}
      </View>
      <ReviewLevelProgress gains={levels} wordsOnly={levelsWordsOnly} />
      {cards.length > 1 && wrong > 0 && wrong < cards.length && (
        <View style={styles.chips}>
          <FilterChip label={`All ${cards.length}`} on={filter === 'all'} onPress={() => setFilter('all')} />
          <FilterChip label={`Wrong ${wrong}`} on={filter === 'wrong'} onPress={() => setFilter('wrong')} />
          <FilterChip label={`Right ${cards.length - wrong}`} on={filter === 'right'} onPress={() => setFilter('right')} />
        </View>
      )}
      <View style={styles.list}>
        {shown.map((c) => (
          <DoneCardBox key={c.key} card={c} asked={timesAskedThisWeek(byId.get(c.wordId))} onOpenLine={onOpenLine} onOpenWord={onOpenWord} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { alignSelf: 'stretch', alignItems: 'center', gap: 12, paddingVertical: 16, paddingBottom: 8 },
  summaryText: { fontSize: 16, color: Colors.text, textAlign: 'center' },
  hint: { fontSize: 12, color: Colors.textMuted },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statText: { fontSize: 14, color: Colors.textSecondary },
  pointsStat: { fontSize: 14, fontWeight: '700', color: Colors.primaryLight },
  chips: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', gap: 8 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontSize: 13, color: Colors.textSecondary },
  chipTextOn: { color: Colors.white, fontWeight: '600' },
  list: { alignSelf: 'stretch', gap: 8 },
  box: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
  boxTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  word: { fontSize: 15, fontWeight: '700', color: Colors.text, flexShrink: 0, maxWidth: '55%', textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: Colors.textMuted },
  meaning: { flex: 1, fontSize: 13, color: Colors.textSecondary, textAlign: 'right' },
  line: { fontSize: 14, color: Colors.text, lineHeight: 20 },
  translation: { fontSize: 12, color: Colors.textSecondary, fontStyle: 'italic' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  quiz: { fontSize: 12, color: Colors.textMuted, flexShrink: 1 },
  repeat: { fontSize: 12, color: Colors.warning },
  points: { marginLeft: 'auto', fontSize: 13, fontWeight: '700', flexShrink: 0 },
});

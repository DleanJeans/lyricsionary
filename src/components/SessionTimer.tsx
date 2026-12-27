import React, { useEffect, useState } from 'react';
import { shortcut } from '../utils/webShortcuts';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, ui } from '../constants/theme';
import { NO_LANGUAGE } from '../constants/languages';
import { startReview } from '../navigation/reviewHost';
import { useLanguageUsage } from '../services/usageTime';
import { useBookSettings } from '../store/useBookSettings';
import { useReadingSession } from '../store/useReadingSession';
import { useStore } from '../store/useStore';
import { TIMER_FACES } from '../utils/books/readSettings';
import type { Book } from '../types';
import { formatClock, goalPercent, SESSION_GOALS, sessionMs, sessionWords, spokenTime } from '../utils/books/readingSession';
import { buildReviewItems } from '../utils/reviewQuiz';
import { formatUsage } from '../utils/usageTime';
import BookCover from './BookCover';
import Chip from './Chip';
import Dialog, { dialogStyles } from './Dialog';
import ProgressRing from './ProgressRing';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

// The book reader's session timer (LYR-357). Each piece reads the session by itself, so its ticking never draws the page again

/** A stopwatch whose dial fills up to the goal, drawn around the ring as Ionicons' stopwatch is */
function GoalStopwatch({ percent }: { percent: number }) {
  return (
    <View style={styles.watch}>
      <View style={styles.watchCrown} />
      <View style={styles.watchButton} />
      <ProgressRing percent={percent} size={17} thickness={2.5} color={Colors.primaryLight} accessibilityLabel={`${percent}% of the goal`}>
        <View style={styles.watchHand} />
      </ProgressRing>
    </View>
  );
}

/** The time read beside a stopwatch, or a pause icon while they don't count: paused, or idle (LYR-443) */
function TimerFace() {
  const face = useBookSettings((s) => s.timerFace);
  const time = useReadingSession((s) => (face === 'minutes' ? formatUsage : formatClock)(sessionMs(s.session, Date.now())));
  const still = useReadingSession((s) => s.idle || !!s.session?.paused);
  const goal = useBookSettings((s) => s.timerGoal);
  const percent = useReadingSession((s) => Math.round(goalPercent(sessionMs(s.session, Date.now()), goal)));
  return (
    <>
      <View style={styles.faceIcon}>
        {still ? (
          <Ionicons name="pause" size={16} color={Colors.textSecondary} />
        ) : goal > 0 ? (
          <GoalStopwatch percent={percent} />
        ) : (
          <Ionicons name="stopwatch-outline" size={19} color={Colors.textSecondary} />
        )}
      </View>
      <Text style={[styles.face, still && styles.faceStill]}>{time}</Text>
    </>
  );
}

/** In the Read header: opens the session's panel */
export const SessionTimerButton = React.forwardRef<View, { on: boolean; onPress: () => void }>(function SessionTimerButton({ on, onPress }, ref) {
  return (
    <View ref={ref} collapsable={false} style={styles.anchor}>
      <TouchableOpacity {...shortcut('T')} style={[styles.button, on && styles.buttonOn]} onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel="Reading timer" accessibilityState={{ expanded: on }}>
        <TimerFace />
      </TouchableOpacity>
    </View>
  );
});

/** In the corner while the menus are hidden, beside the button that brings them back */
export function SessionTimerCorner({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.corner} onPress={onPress} accessibilityRole="button" accessibilityLabel="Show the menus and the reading timer">
      <TimerFace />
    </TouchableOpacity>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

/** Today's time in books in the book's language, the same number as in the Time card */
function BooksToday({ language }: { language: string | undefined }) {
  const today = useLanguageUsage().find((l) => l.language === language)?.books.today ?? 0;
  if (!language || language.toLowerCase() === NO_LANGUAGE) return null;
  return <StatRow label={`${language} books today`} value={formatUsage(today)} />;
}

function Clock() {
  const session = useReadingSession((s) => s.session);
  const idle = useReadingSession((s) => s.idle);
  const goal = useBookSettings((s) => s.timerGoal);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const ms = sessionMs(session, Date.now());
  const still = session?.paused ? 'paused' : idle && 'idle';
  return (
    <View style={styles.clockBlock}>
      <View style={styles.clockRow}>
        <Text style={styles.clock}>{formatClock(ms)}</Text>
        {(goal > 0 || still) && <Text style={styles.clockNote}>{[goal > 0 && `of ${goal} min`, still].filter(Boolean).join(' · ')}</Text>}
      </View>
      {goal > 0 && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${goalPercent(ms, goal)}%` }]} />
        </View>
      )}
    </View>
  );
}

/** The session so far, its goal, and Pause and End: in a sheet on phones, a popover on wide layouts */
export function SessionPanel({ language, onClose, inSheet }: { language: string | undefined; onClose: () => void; inSheet?: boolean }) {
  const goal = useBookSettings((s) => s.timerGoal);
  const whenHidden = useBookSettings((s) => s.timerWhenHidden);
  const face = useBookSettings((s) => s.timerFace);
  const setSettings = useBookSettings((s) => s.set);
  const paused = useReadingSession((s) => !!s.session?.paused);
  const startedAt = useReadingSession((s) => s.session?.startedAt);
  const saved = useStore((s) => sessionWords(s.words, startedAt).length);
  const { togglePause, end } = useReadingSession.getState();
  return (
    <View style={[styles.panel, inSheet && styles.panelInSheet]}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>This session</Text>
        <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={24} color={Colors.text} />
        </TouchableOpacity>
      </View>
      <Clock />
      <View style={styles.group}>
        <Text style={dialogStyles.label}>Goal</Text>
        <View style={styles.wrap}>
          {SESSION_GOALS.map((minutes) => (
            <Chip
              key={minutes}
              label={minutes ? `${minutes}m` : 'None'}
              accessibilityLabel={minutes ? `Goal of ${minutes} minutes` : 'No goal'}
              on={goal === minutes}
              onPress={() => setSettings({ timerGoal: minutes })}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text style={dialogStyles.label}>Timer shows</Text>
        <View style={styles.wrap}>
          {TIMER_FACES.map(({ value, label }) => (
            <Chip key={value} label={label} accessibilityLabel={`Timer shows ${label}`} on={face === value} onPress={() => setSettings({ timerFace: value })} />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <StatRow label="Words saved" value={String(saved)} />
        <BooksToday language={language} />
      </View>
      <SwitchRow label="Show while the menus are hidden" value={whenHidden} onValueChange={(on) => setSettings({ timerWhenHidden: on })} />
      <View style={styles.buttons}>
        <TouchableOpacity style={[ui.outlineButton, styles.action]} onPress={togglePause} accessibilityRole="button">
          <Ionicons name={paused ? 'play' : 'pause'} size={16} color={Colors.primaryLight} />
          <Text style={ui.outlineText}>{paused ? 'Resume' : 'Pause'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[ui.buttonCompact, styles.action]}
          onPress={() => {
            onClose();
            end();
          }}
          accessibilityRole="button"
        >
          <Text style={ui.buttonCompactText}>End session</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const NOTICE_MS = 10_000;

/** Says the goal is reached without stopping the reading; goes away by itself */
export function SessionGoalNotice({ bottom }: { bottom: number }) {
  const reached = useReadingSession((s) => s.reached);
  const { dismissGoal, end } = useReadingSession.getState();
  useEffect(() => {
    if (reached === null) return;
    const timer = setTimeout(dismissGoal, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [reached, dismissGoal]);
  if (reached === null) return null;
  return (
    <View style={[styles.noticeRow, { bottom }]} pointerEvents="box-none">
      <View style={styles.notice} accessibilityLiveRegion="polite">
        <Ionicons name="checkmark-circle" size={20} color={Colors.success} />
        <Text style={styles.noticeText}>{`${reached} min goal reached`}</Text>
        <TouchableOpacity style={styles.noticeButton} onPress={end} accessibilityRole="button">
          <Text style={styles.noticeAction}>End session</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.noticeButton} onPress={dismissGoal} accessibilityRole="button" accessibilityLabel="Keep reading">
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

/** After End session: the time read and the words saved, with a review of them */
export function SessionSummary({ book, chapter, chapterCount, snippetOf }: { book: Book; chapter: number; chapterCount: number; /** "1 of 3" when a snippet was being read (LYR-488) */ snippetOf?: string }) {
  const ended = useReadingSession((s) => s.ended);
  return ended ? <Summary ended={ended} book={book} chapter={chapter} chapterCount={chapterCount} snippetOf={snippetOf} /> : null;
}

function Summary({ ended, book, chapter, chapterCount, snippetOf }: { ended: { startedAt: number; ms: number }; book: Book; chapter: number; chapterCount: number; snippetOf?: string }) {
  // The words as they were when it ended; one saved later isn't the session's
  const [words] = useState(() => sessionWords(useStore.getState().words, ended.startedAt));
  const [items] = useState(() => {
    const { words: all, songs } = useStore.getState();
    return buildReviewItems(words, all, undefined, undefined, songs);
  });
  const { closeSummary } = useReadingSession.getState();
  const review = () => {
    closeSummary();
    startReview({ dueItems: items, startSize: items.length }, { host: 'books' });
  };
  return (
    <Dialog
      visible
      title={`You read for ${spokenTime(ended.ms)}`}
      onClose={closeSummary}
      maxWidth={400}
      scroll
      footer={
        <View style={[styles.buttons, styles.summaryButtons]}>
          {items.length > 0 && (
            <TouchableOpacity style={[ui.outlineButton, styles.action]} onPress={review} accessibilityRole="button">
              <Text style={ui.outlineText}>Review words</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={[ui.buttonCompact, styles.action]} onPress={closeSummary} accessibilityRole="button">
            <Text style={ui.buttonCompactText}>Done</Text>
          </TouchableOpacity>
        </View>
      }
    >
      <View style={styles.bookRow}>
        <BookCover book={book} width={34} />
        <Text style={styles.bookTitle}>{book.title}</Text>
      </View>
      <View style={styles.group}>
        <StatRow label={snippetOf ? 'Snippet' : 'Chapter'} value={snippetOf ?? `${chapter + 1} of ${chapterCount}`} />
        <BooksToday language={book.languages?.[0]} />
      </View>
      {words.length > 0 && (
        <View style={styles.group}>
          <Text style={dialogStyles.label}>{`${words.length} ${words.length === 1 ? 'word' : 'words'} saved`}</Text>
          <View style={styles.wrap}>
            {words.map((w) => (
              <View key={w.id} style={styles.word}>
                <Text style={styles.wordText}>{w.word}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  face: { fontSize: 14, fontWeight: '700', color: Colors.text, fontVariant: ['tabular-nums'] },
  faceStill: { color: Colors.textSecondary },
  // The same width for every icon, so the time stay where they are when it changes
  faceIcon: { width: 19, alignItems: 'center' },
  watch: { width: 19, height: 20, alignItems: 'center', justifyContent: 'flex-end' },
  watchCrown: { position: 'absolute', top: 0, width: 5, height: 2, borderRadius: 1, backgroundColor: Colors.textSecondary },
  watchButton: { position: 'absolute', top: 2.5, left: 0.5, width: 4, height: 2, borderRadius: 1, backgroundColor: Colors.textSecondary, transform: [{ rotate: '-45deg' }] },
  watchHand: { width: 2, height: 5, marginBottom: 4, borderRadius: 1, backgroundColor: Colors.textSecondary },
  // A pill as tall as the header's others
  button: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 11, borderRadius: Radius.chip, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  anchor: { flexShrink: 0 },
  buttonOn: { borderColor: Colors.primary },
  corner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: 'rgba(26, 26, 46, 0.92)',
  },
  panel: { gap: 14 },
  panelInSheet: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: Colors.text },
  clockBlock: { gap: 8 },
  clockRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 },
  clock: { fontSize: 44, lineHeight: 50, fontWeight: '700', color: Colors.text, fontVariant: ['tabular-nums'] },
  clockNote: { fontSize: 15, color: Colors.textSecondary },
  track: { height: 6, borderRadius: 3, backgroundColor: Colors.border, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  group: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stat: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  statLabel: { flexShrink: 1, fontSize: 15, color: Colors.textSecondary },
  statValue: { fontSize: 15, fontWeight: '700', color: Colors.text, fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', gap: 10 },
  summaryButtons: { marginTop: 4 },
  action: { flex: 1, minHeight: 44 },
  noticeRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 21 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 8,
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  noticeText: { flexShrink: 1, fontSize: 15, color: Colors.text },
  noticeButton: { minHeight: 44, minWidth: 36, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  noticeAction: { fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
  bookRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bookTitle: { flex: 1, fontSize: 15, color: Colors.textSecondary },
  word: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.badge, backgroundColor: Colors.surfaceLight },
  wordText: { fontSize: 15, color: Colors.text },
});

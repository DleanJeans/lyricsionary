import React, { useEffect, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, ui } from '../constants/theme';
import { NO_LANGUAGE } from '../constants/languages';
import { startReview } from '../navigation/reviewHost';
import { useLanguageUsage } from '../services/usageTime';
import { useBookSettings } from '../store/useBookSettings';
import { useReadingSession } from '../store/useReadingSession';
import { useStore } from '../store/useStore';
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

/** The minutes read, with a ring filling up to the goal when there's one */
function TimerFace() {
  const minutes = useReadingSession((s) => formatUsage(sessionMs(s.session, Date.now())));
  const paused = useReadingSession((s) => !!s.session?.paused);
  const goal = useBookSettings((s) => s.timerGoal);
  const percent = useReadingSession((s) => Math.round(goalPercent(sessionMs(s.session, Date.now()), goal)));
  return (
    <>
      {paused ? (
        <Ionicons name="pause" size={16} color={Colors.textSecondary} />
      ) : goal > 0 ? (
        <ProgressRing percent={percent} size={18} thickness={2.5} color={Colors.primaryLight} accessibilityLabel={`${percent}% of the goal`}>
          <View />
        </ProgressRing>
      ) : (
        <Ionicons name="timer-outline" size={18} color={Colors.textSecondary} />
      )}
      <Text style={styles.face}>{minutes}</Text>
    </>
  );
}

/** Beside the chapter arrows: opens the session's panel */
export const SessionTimerButton = React.forwardRef<View, { on: boolean; onPress: () => void }>(function SessionTimerButton({ on, onPress }, ref) {
  return (
    <View ref={ref} collapsable={false}>
      <TouchableOpacity style={[styles.button, on && styles.buttonOn]} onPress={onPress} accessibilityRole="button" accessibilityLabel="Reading timer" accessibilityState={{ expanded: on }}>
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
  const goal = useBookSettings((s) => s.timerGoal);
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const ms = sessionMs(session, Date.now());
  return (
    <View style={styles.clockBlock}>
      <View style={styles.clockRow}>
        <Text style={styles.clock}>{formatClock(ms)}</Text>
        {(goal > 0 || session?.paused) && <Text style={styles.clockNote}>{[goal > 0 && `of ${goal} min`, session?.paused && 'paused'].filter(Boolean).join(' · ')}</Text>}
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
export function SessionSummary({ book, chapter, chapterCount }: { book: Book; chapter: number; chapterCount: number }) {
  const ended = useReadingSession((s) => s.ended);
  return ended ? <Summary ended={ended} book={book} chapter={chapter} chapterCount={chapterCount} /> : null;
}

function Summary({ ended, book, chapter, chapterCount }: { ended: { startedAt: number; ms: number }; book: Book; chapter: number; chapterCount: number }) {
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
        <StatRow label="Chapter" value={`${chapter + 1} of ${chapterCount}`} />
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
  button: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, paddingHorizontal: 11, borderRadius: 8, borderWidth: 1, borderColor: Colors.surface, backgroundColor: Colors.surface },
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

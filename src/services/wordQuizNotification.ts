import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import type { WordEntry } from '../types';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { buildReviewItems, dueWords, type ReviewItem } from '../utils/reviewQuiz';
import { accentPoints, checkTypedAnswer, mustCapitalize, type QuizKind } from '../utils/wordQuiz';
import { allowReviewReminders } from './reviewReminder';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NEXT_ACTION, OPTION_ACTION, quizAction, quizDataFrom, quizResultText, responseKey, TYPE_ACTION, type QuizData, type QuizResponse } from '../utils/wordQuizAnswer';

/**
 * A notification that asks one due word, answered from the notification itself: up to 3 option
 * buttons, or a reply box for a word that's typed (Recalled words). The answer counts like a
 * Review answer. Only one is scheduled at a time, the next one after the last was answered or
 * shown. Android and iOS only, see wordQuizNotification.web.ts.
 */

// Importance can't change on an existing Android channel, so the pop-up version has its own id
const CHANNEL_ID = 'word-quiz-popup';
const NOTIFICATION_ID = 'word-quiz';
const RESULT_ID = 'word-quiz-result';
/** The result's category, which holds its Next quiz button */
const RESULT_CATEGORY = 'word-quiz-result';
const HANDLED_KEY = '@lyricsionary_word_quiz_handled';
export const WORD_QUIZ_TASK = 'word-quiz-answer';
/** Android shows 3 action buttons */
const MAX_OPTIONS = 3;
/** Quizzes are sent between these hours of the day */
const FIRST_HOUR = 9;
const LAST_HOUR = 21;

export type QuizNotificationFrequency = 2 | 4 | 8;
export const QUIZ_NOTIFICATION_FREQUENCIES: QuizNotificationFrequency[] = [2, 4, 8];

export interface QuizNotificationSettings {
  on: boolean;
  everyHours: QuizNotificationFrequency;
}

/** The next time to ask: `everyHours` from now, moved into the daytime window */
export function nextQuizTime(now: number, everyHours: number): number {
  const time = new Date(now + everyHours * 60 * 60 * 1000);
  if (time.getHours() >= LAST_HOUR) {
    time.setDate(time.getDate() + 1);
    time.setHours(FIRST_HOUR, 0, 0, 0);
  } else if (time.getHours() < FIRST_HOUR) {
    time.setHours(FIRST_HOUR, 0, 0, 0);
  }
  return time.getTime();
}

/** The line with the word blanked out, or the word's meaning question when it has no line */
function questionFor(item: ReviewItem, typed: boolean): string {
  if (item.kind === 'meaning' || !item.line || !item.wordAt) return `What does "${item.entry.word}" mean?`;
  const gapped = `${item.line.slice(0, item.wordAt.start)}_____${item.line.slice(item.wordAt.end)}`;
  return `${typed ? 'Type the missing word' : 'Which word is missing?'}\n${gapped}${item.hint ? `\n${item.hint}` : ''}`;
}

/** The first due word that fits in a notification: a meaning or lyric quiz, with no audio, IPA or speaking */
function pickItem(words: WordEntry[], now: number): ReviewItem | null {
  const songs = useStore.getState().songs;
  const { excludedLanguages } = useStore.getState();
  const due = dueWords(words, now).filter((w) => !isLanguageExcluded(excludedLanguages, w.language));
  if (!due.length) return null;
  // Shuffle so the same words don't come first every time
  const shuffled = [...due].sort(() => Math.random() - 0.5).slice(0, 40);
  const items = buildReviewItems(shuffled, words, Math.random, new Map(), songs);
  // A notification shows the line's translation, so quiz types asked without it aren't sent
  return items.find((i) => !i.lineTyping && !i.listen && !i.ipa && i.way !== 'speak' && !i.noTranslation && (i.quiz.options.length >= 2 || !!i.typed)) ?? null;
}

/** The 3 options to show: the right one and two others, in random order */
function threeOptions(options: string[], answerIndex: number): { options: string[]; answerIndex: number } {
  const answer = options[answerIndex];
  const others = options.filter((_, i) => i !== answerIndex).sort(() => Math.random() - 0.5).slice(0, MAX_OPTIONS - 1);
  const shown = [...others, answer].sort(() => Math.random() - 0.5);
  return { options: shown, answerIndex: shown.indexOf(answer) };
}

async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Word quiz',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/** Replaces the scheduled quiz with one for the next time, or none when it's off or nothing's due */
export async function scheduleWordQuiz(words: WordEntry[], settings: QuizNotificationSettings, now = Date.now(), test = false): Promise<boolean> {
  try {
    if (!settings.on && !test) {
      await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
      return false;
    }
    // A test goes out in a couple of seconds instead of at the next quiz time
    const time = test ? now + 2000 : nextQuizTime(now, settings.everyHours);
    const item = pickItem(words, time);
    if (!item) {
      if (!test) await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
      return false;
    }
    const typed = !!item.typed;
    const shown = typed ? { options: [], answerIndex: 0 } : threeOptions(item.quiz.options, item.quiz.answerIndex);
    // Each quiz has its own category, since a category holds the button titles
    const category = `word-quiz-${item.entry.id}`;
    await Notifications.setNotificationCategoryAsync(
      category,
      typed
        ? [{ identifier: TYPE_ACTION, buttonTitle: 'Answer', options: { opensAppToForeground: false }, textInput: { submitButtonTitle: 'Send', placeholder: 'Type the word' } }]
        : shown.options.map((text, i) => ({ identifier: `${OPTION_ACTION}${i}`, buttonTitle: text, options: { opensAppToForeground: false } }))
    );
    await ensureChannel();
    const data: QuizData = { wordId: item.entry.id, kind: item.kind, typed, typeId: item.typeId, ...shown };
    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: { title: 'Quick word', body: questionFor(item, typed), categoryIdentifier: category, data: data as unknown as Record<string, unknown> },
      trigger: test
        ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: CHANNEL_ID }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: time, channelId: CHANNEL_ID },
    });
    return true;
  } catch (error) {
    console.error('Failed to schedule the word quiz:', error);
    return false;
  }
}

/** Sends a quiz in a couple of seconds, whether or not the notification is on. False when no due word fits. Its answer counts like any other. */
export async function sendTestWordQuiz(words: WordEntry[], settings: QuizNotificationSettings): Promise<boolean> {
  return scheduleWordQuiz(words, settings, Date.now(), true);
}

/** Keeps one quiz scheduled: it's only chosen when none is, so a word doesn't change on every save */
export function useWordQuizSchedule(words: WordEntry[], settings: QuizNotificationSettings, ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(async () => {
      try {
        const scheduled = await Notifications.getAllScheduledNotificationsAsync();
        if (settings.on && scheduled.some((n) => n.identifier === NOTIFICATION_ID)) return;
      } catch {
        // Schedule anyway
      }
      void scheduleWordQuiz(words, settings);
    }, 3000);
    return () => clearTimeout(timer);
  }, [words, settings.on, settings.everyHours, ready]);
}

/** Asks to post notifications, true when allowed */
export const allowWordQuizzes = allowReviewReminders;

/** Answers being counted right now, so the app's listener and the background task don't both take one */
const answering = new Set<string>();

/** Loads what an answer needs when the app was closed and only the background task runs */
async function ensureLoaded(): Promise<void> {
  const store = useStore.getState();
  if (store.words.length) return;
  await Promise.all([store.loadWords(), store.loadSongs(), store.loadExcludedLanguages(), store.loadActivity()]);
}

/**
 * Sends another quiz right away from the result's Next quiz button, in place of the scheduled
 * one, or says nothing is due. The quiz's answer schedules the next one as usual.
 */
async function sendNextQuiz(response: QuizResponse): Promise<void> {
  const key = responseKey(response);
  if (answering.has(key)) return;
  answering.add(key);
  try {
    if ((await AsyncStorage.getItem(HANDLED_KEY)) === key) return;
    await AsyncStorage.setItem(HANDLED_KEY, key);
    await Notifications.dismissNotificationAsync(RESULT_ID).catch(() => {});
    await ensureLoaded();
    const { wordQuizNotification, words } = useStore.getState();
    if (await scheduleWordQuiz(words, wordQuizNotification, Date.now(), true)) return;
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: RESULT_ID,
      content: { title: 'All caught up', body: 'No words are due right now.' },
      trigger: { channelId: CHANNEL_ID },
    });
  } catch (error) {
    console.error('Failed to send the next word quiz:', error);
  } finally {
    answering.delete(key);
  }
}

/**
 * Counts a quiz answered from a button or the reply box, shows whether it was right and what it
 * did to the word's skills in a notification that replaces the quiz, and schedules the next one.
 * The result's Next quiz button sends another one right away (sendNextQuiz). False for a tap on a
 * notification itself. Runs from the app, or from the background task when the app was closed.
 */
export async function answerWordQuiz(response: QuizResponse): Promise<boolean> {
  if (response.notification.request.identifier === RESULT_ID) {
    if (response.actionIdentifier !== NEXT_ACTION) return false;
    await sendNextQuiz(response);
    return true;
  }
  if (response.notification.request.identifier !== NOTIFICATION_ID) return false;
  const action = quizAction(response);
  if (!action) return false;
  const data = quizDataFrom(response.notification.request.content);
  const key = responseKey(response);
  if (!data || answering.has(key)) return true;
  answering.add(key);
  try {
    if ((await AsyncStorage.getItem(HANDLED_KEY)) === key) return true;
    await AsyncStorage.setItem(HANDLED_KEY, key);
    // The quiz goes away at once, so the tap shows it was taken
    await Notifications.dismissNotificationAsync(NOTIFICATION_ID).catch(() => {});
    await ensureLoaded();
    const store = useStore.getState();
    const entry = store.words.find((w) => w.id === data.wordId);
    if (!entry) return true;
    let correct: boolean;
    let slipped = false;
    let shownAnswer: string;
    if ('typed' in action) {
      const result = checkTypedAnswer(action.typed, entry.word, mustCapitalize(entry));
      correct = result === 'right' || result === 'accents';
      slipped = result === 'accents';
      shownAnswer = entry.word;
    } else {
      correct = action.option === data.answerIndex;
      shownAnswer = data.options[data.answerIndex];
    }
    const typeId = data.typeId ?? (data.kind === 'meaning' ? 'meaning' : 'typed' in action ? 'lyric-typed' : 'lyric');
    await store.recordQuizAnswer(entry.id, data.kind, correct, slipped ? accentPoints(1) : 1, slipped, typeId);
    try {
      const after = useStore.getState().words.find((w) => w.id === entry.id) ?? entry;
      const answer = data.kind === 'meaning' ? `${entry.word} means ${shownAnswer}` : shownAnswer;
      const text = quizResultText({ correct, answer, typeId, before: entry, after });
      await ensureChannel();
      await Notifications.setNotificationCategoryAsync(RESULT_CATEGORY, [
        { identifier: NEXT_ACTION, buttonTitle: 'Next quiz', options: { opensAppToForeground: false } },
      ]);
      await Notifications.scheduleNotificationAsync({
        identifier: RESULT_ID,
        content: { ...text, categoryIdentifier: RESULT_CATEGORY },
        trigger: { channelId: CHANNEL_ID },
      });
    } catch (error) {
      console.error('Failed to show the word quiz result:', error);
    }
    const { wordQuizNotification, words } = useStore.getState();
    await scheduleWordQuiz(words, wordQuizNotification);
  } catch (error) {
    console.error('Failed to answer the word quiz:', error);
  } finally {
    answering.delete(key);
  }
  return true;
}

/**
 * Answers the quiz from a button or the reply box while the app is open. With the app in the
 * background or closed, Android runs the background task instead (registerWordQuizTask).
 * Tapping the notification itself calls onOpen.
 */
export function useWordQuizResponse(ready: boolean, onOpen: () => void): void {
  const response = Notifications.useLastNotificationResponse();
  const handledRef = useRef<number | null>(null);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  useEffect(() => {
    if (!ready || !response) return;
    const id = response.notification.request.identifier;
    if (id !== NOTIFICATION_ID && id !== RESULT_ID) return;
    const tappedAt = response.notification.date;
    if (handledRef.current === tappedAt) return;
    handledRef.current = tappedAt;
    Notifications.clearLastNotificationResponse();
    // The result's Next quiz button; a tap on the result itself just opens the app
    if (id === RESULT_ID) {
      if (response.actionIdentifier === NEXT_ACTION) void answerWordQuiz(response as unknown as QuizResponse);
      return;
    }
    if (!quizAction(response as unknown as QuizResponse)) return onOpenRef.current();
    void answerWordQuiz(response as unknown as QuizResponse);
  }, [response, ready]);
}

/**
 * Lets the quiz's buttons answer while the app is in the background or closed: Android runs
 * this task for a button that doesn't open the app. Needs expo-task-manager, which an older
 * APK doesn't have, so then it does nothing and the answer waits for the app to open.
 */
export function registerWordQuizTask(): void {
  try {
    if (!requireOptionalNativeModule('ExpoTaskManager')) return;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require('expo-task-manager') as typeof import('expo-task-manager');
    if (!TaskManager.isTaskDefined(WORD_QUIZ_TASK)) {
      TaskManager.defineTask<Record<string, unknown>>(WORD_QUIZ_TASK, async ({ data }) => {
        if (data && typeof data === 'object' && 'actionIdentifier' in data) await answerWordQuiz(data as unknown as QuizResponse);
      });
    }
    Notifications.registerTaskAsync(WORD_QUIZ_TASK).catch((error) => console.log('Word quiz task not registered:', error));
  } catch (error) {
    console.log('Word quiz task not registered:', error);
  }
}

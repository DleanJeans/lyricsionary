import { requireOptionalNativeModule } from 'expo';
import { shuffle } from '../utils/shuffle';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import type { WordEntry } from '../types';
import { isLanguageExcluded, useStore } from '../store/useStore';
import { quickQuizSource } from '../utils/quickQuiz';
import { buildReviewItems, dueWords, type ReviewItem, type ReviewSong } from '../utils/reviewQuiz';
import { accentPoints, answerChanges, checkTypedAnswer, type QuizKind } from '../utils/wordQuiz';
import { mustCapitalize } from '../languages/german/nouns';
import { allowReviewReminders } from './reviewReminder';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { openProfile } from './profiles/openProfile';
import { MAIN_PROFILE } from './profiles/types';
import { NEXT_ACTION, OPTION_ACTION, quizAction, quizDataFrom, quizResultText, readyQuizFrom, withLanguageFlag, readyQuizJson, responseKey, TYPE_ACTION, type QuizData, type QuizResponse, type ReadyQuiz } from '../utils/wordQuizAnswer';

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
/** The quiz Next quiz sends, chosen when the last one was answered */
const READY_KEY = '@lyricsionary_word_quiz_ready';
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

/** The line with the word blanked out and the song it's from, or the word's meaning question when it has no line */
export function questionFor(item: ReviewItem, typed: boolean, songs: ReviewSong[]): string {
  if (item.way === 'word') return `Which word means "${item.target?.answer}"?`;
  if (item.kind === 'meaning' || !item.line || !item.wordAt) return `What does "${item.entry.word}" mean?`;
  const gapped = `${item.line.slice(0, item.wordAt.start)}_____${item.line.slice(item.wordAt.end)}`;
  const source = quickQuizSource(item, songs, true);
  return `${typed ? 'Type the missing word' : 'Which word is missing?'}\n${gapped}${item.hint ? `\n${item.hint}` : ''}${source ? `\n♪ ${source}` : ''}`;
}

/** The first due word that fits in a notification: a meaning or lyric quiz, with no audio, IPA or speaking */
function pickItem(words: WordEntry[], now: number): ReviewItem | null {
  const songs = useStore.getState().songs;
  const { excludedLanguages } = useStore.getState();
  const due = dueWords(words, now).filter((w) => !isLanguageExcluded(excludedLanguages, w.language));
  if (!due.length) return null;
  // Shuffle so the same words don't come first every time
  const shuffled = shuffle(due).slice(0, 40);
  const items = buildReviewItems(shuffled, words, Math.random, new Map(), songs);
  // A notification shows the line's translation, so quiz types asked without it aren't sent
  return items.find((i) => !i.lineTyping && !i.listen && !i.ipa && i.way !== 'speak' && !(i.way === 'word' && i.typed) && !i.noTranslation && (i.quiz.options.length >= 2 || !!i.typed)) ?? null;
}

/** The 3 options to show: the right one and two others, in random order */
function threeOptions(options: string[], answerIndex: number): { options: string[]; answerIndex: number } {
  const answer = options[answerIndex];
  const others = shuffle(options.filter((_, i) => i !== answerIndex)).slice(0, MAX_OPTIONS - 1);
  const shown = shuffle([...others, answer]);
  return { options: shown, answerIndex: shown.indexOf(answer) };
}

async function ensureChannel(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Word quiz',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

/**
 * A quiz's notification content for the first due word at `time`, with its buttons' category set.
 * Each quiz has its own category, since a category holds the button titles; `prefix` keeps the
 * scheduled quiz and the one kept ready for Next quiz apart when they ask the same word.
 */
async function prepareQuiz(words: WordEntry[], time: number, prefix: string): Promise<ReadyQuiz | null> {
  const item = pickItem(words, time);
  if (!item) return null;
  const typed = !!item.typed;
  const shown = typed ? { options: [], answerIndex: 0 } : threeOptions(item.quiz.options, item.quiz.answerIndex);
  const category = `${prefix}-${item.entry.id}`;
  await Notifications.setNotificationCategoryAsync(
    category,
    typed
      ? [{ identifier: TYPE_ACTION, buttonTitle: 'Answer', options: { opensAppToForeground: false }, textInput: { submitButtonTitle: 'Send', placeholder: 'Type the word' } }]
      : shown.options.map((text, i) => ({ identifier: `${OPTION_ACTION}${i}`, buttonTitle: text, options: { opensAppToForeground: false } }))
  );
  const data: QuizData = { wordId: item.entry.id, kind: item.kind, typed, typeId: item.typeId, ...shown, profile: await openProfile() };
  return { title: withLanguageFlag('Quick word', item.entry.language), body: questionFor(item, typed, useStore.getState().songs), categoryIdentifier: category, data };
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
    const content = await prepareQuiz(words, time, 'word-quiz');
    if (!content) {
      if (!test) await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
      return false;
    }
    await ensureChannel();
    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: { ...content, data: content.data as unknown as Record<string, unknown> },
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

// Loading started once per run, so the background task only reads storage the first time
let wordsLoading: Promise<unknown> | null = null;
let restLoading: Promise<unknown> | null = null;

/** Loads the saved words when the app was closed and only the background task runs: all the result needs */
async function ensureWords(): Promise<void> {
  const store = useStore.getState();
  if (store.words.length) return;
  wordsLoading ??= store.loadWords();
  await wordsLoading;
}

/** Loads the rest an answer needs to be saved and the next quiz chosen: songs, languages and activity */
async function ensureLoaded(): Promise<void> {
  await ensureWords();
  // With the app open the store had its words already, and everything else with them
  if (!wordsLoading) return;
  const store = useStore.getState();
  restLoading ??= Promise.all([store.loadSongs(), store.loadExcludedLanguages(), store.loadActivity()]);
  await restLoading;
}

let resultCategorySet = false;

/** Shows the answer's result in place of the quiz, with its Next quiz button */
async function showResult(content: { title: string; body: string }): Promise<void> {
  await Promise.all([
    ensureChannel(),
    resultCategorySet
      ? null
      : Notifications.setNotificationCategoryAsync(RESULT_CATEGORY, [{ identifier: NEXT_ACTION, buttonTitle: 'Next quiz', options: { opensAppToForeground: false } }]).then(() => {
          resultCategorySet = true;
        }),
  ]);
  await Notifications.scheduleNotificationAsync({ identifier: RESULT_ID, content: { ...content, categoryIdentifier: RESULT_CATEGORY }, trigger: { channelId: CHANNEL_ID } });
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
    const [handled, ready] = await Promise.all([AsyncStorage.getItem(HANDLED_KEY), AsyncStorage.getItem(READY_KEY)]);
    if (handled === key) return;
    await Promise.all([AsyncStorage.setItem(HANDLED_KEY, key), AsyncStorage.removeItem(READY_KEY), Notifications.dismissNotificationAsync(RESULT_ID).catch(() => {})]);
    const next = readyQuizFrom(ready);
    if (next === 'none') {
      await showCaughtUp();
      return;
    }
    if (next) {
      // Kept ready by the last answer, so it goes out at once without loading or choosing anything
      await ensureChannel();
      await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
      await Notifications.scheduleNotificationAsync({ identifier: NOTIFICATION_ID, content: { ...next, data: next.data as unknown as Record<string, unknown> }, trigger: { channelId: CHANNEL_ID } });
      return;
    }
    await ensureLoaded();
    const { wordQuizNotification, words } = useStore.getState();
    if (!(await scheduleWordQuiz(words, wordQuizNotification, Date.now(), true))) await showCaughtUp();
  } catch (error) {
    console.error('Failed to send the next word quiz:', error);
  } finally {
    answering.delete(key);
  }
}

async function showCaughtUp(): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: RESULT_ID,
    content: { title: 'All caught up', body: 'No words are due right now.' },
    trigger: { channelId: CHANNEL_ID },
  });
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
    // The quiz goes away at once, so the tap shows it was taken
    void Notifications.dismissNotificationAsync(NOTIFICATION_ID).catch(() => {});
    // Asked by another profile, which was open then (LYR-602): its word isn't here to count
    if ((data.profile ?? MAIN_PROFILE) !== (await openProfile())) return true;
    if ((await AsyncStorage.getItem(HANDLED_KEY)) === key) return true;
    await AsyncStorage.setItem(HANDLED_KEY, key);
    // Only the words are loaded before the result shows; the rest loads meanwhile
    const rest = ensureLoaded();
    await ensureWords();
    const entry = useStore.getState().words.find((w) => w.id === data.wordId);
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
    const points = slipped ? accentPoints(1) : 1;
    try {
      // Worked out the way the store will save it, so the result shows before the save
      const after = { ...entry, ...answerChanges(entry, data.kind, correct, Date.now(), points, slipped, typeId) };
      const answer = data.kind === 'meaning' ? `${entry.word} means ${shownAnswer}` : shownAnswer;
      await showResult(quizResultText({ language: entry.language, correct, answer, typeId, before: entry, after }));
    } catch (error) {
      console.error('Failed to show the word quiz result:', error);
    }
    // Activity must be loaded before the answer adds to it
    await rest;
    await useStore.getState().recordQuizAnswer(entry.id, data.kind, correct, points, slipped, typeId);
    const { wordQuizNotification, words } = useStore.getState();
    // Next quiz sends this one, already chosen, so it shows at once
    const ready = await prepareQuiz(words, Date.now(), 'word-quiz-now');
    await AsyncStorage.setItem(READY_KEY, readyQuizJson(ready));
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

import { loadPerfOn, perfMark, perfTime, usePerfRender } from './src/utils/perfLog';
loadPerfOn();
import { initLoadTimer } from './src/utils/loadTimer';
import ProfileSetup from './src/components/ProfileSetup';
import LaunchLoading from './src/components/LaunchLoading';
import { profileSetupNeeded, type SetupStart } from './src/services/profileSetup';
import { watchLearningLanguages } from './src/utils/learningLanguages';
import { watchAlphabetSettings } from './src/utils/alphabetSetting';
import LevelUpHost from './src/components/LevelUpHost';
import LoadTimerPopup from './src/components/LoadTimerPopup';
void initLoadTimer();
import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Appearance, AppState, Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { DefaultTheme, NavigationContainer, getPathFromState } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import SwipeBack from './src/components/SwipeBack';
import * as Updates from 'expo-updates';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { Colors } from './src/constants/theme';
import AppNavigator from './src/navigation/AppNavigator';
import type { LevelTarget } from './src/utils/levelReview';
import { canCarryOn, clearReviewProgress, loadReviewState, pastLanguages, pastOf, restoreReviewItems, type ReviewPast } from './src/utils/reviewProgress';
import { reportCrash, saveCrash, toReport } from './src/services/crashReport';
import { createStartupTracker, safeStartMessage, startStartupWatchdog, stuckMessage, STARTUP_TIMEOUT_MS, type StartupProgress } from './src/utils/startupWatchdog';
import { loadUnfinishedStart, markStartupDone, markStartupLeft, markStartupStep } from './src/services/startupProgress';
import type { Skill } from './src/utils/skills';
import { linkingConfig } from './src/navigation/layoutNav';
import { useReadingFocus } from './src/store/useReadingFocus';
import { wordPathFromState, songPathFromState, peekPathFromState, isSongPath, startsLaunchReview } from './src/navigation/wordUrl';
import { restoreLookupScreenPath, startEmbeddedLookupUrlSync } from './src/navigation/embeddedLookupUrl';
import { isLanguageExcluded, useStore } from './src/store/useStore';
import { NowPlayingRequest, setupNowPlayingNotifications, useNowPlayingResponse } from './src/services/nowPlayingNotification';
import { watchLearnFrom } from './src/utils/learnFrom';
import { watchKnownLanguages } from './src/utils/knownLanguages';
import { findSavedSong } from './src/utils/nowPlaying';
import { useWordQuizResponse, useWordQuizSchedule } from './src/services/wordQuizNotification';
import { useReviewReminderResponse, useReviewReminderSchedule, useStreakSaverSchedule } from './src/services/reviewReminder';
import { completeSpotifySignIn, isSpotifyCallback, isSpotifyConnected, onSpotifySignOut, restoreSpotifyReturnPath } from './src/services/spotify';
import { loadMusicSource, refreshPhonePlayerAccess } from './src/services/music';
import { startKnownWordLookups } from './src/services/knownWordLookups';
import { useExtensionImport } from './src/hooks/useExtensionImport';
import { navigationRef } from './src/navigation/navigationRef';
import { useBooks } from './src/store/useBooks';
import { useSnippets } from './src/store/useSnippets';
import { useLastTexts } from './src/store/useLastTexts';
import { keepBookCountsFresh } from './src/services/bookCounts';
import { currentLastText } from './src/hooks/useLiveTexts';
import { learnTarget } from './src/utils/lastTexts';
import CrashGuard from './src/components/CrashGuard';
import { startReview, type ReviewSetup } from './src/navigation/reviewHost';
import BackToQuizPill from './src/components/BackToQuizPill';
import { buildLaunchReview, buildSongReview, launchReviewWords, canReview, dueWords, REVIEW_SIZES, type ReviewItem } from './src/utils/reviewQuiz';
// The launch review asks how many, so it builds enough for the biggest size
// Enough words that quizzes that can't be made (skipped) never leave a picked count short
const PICK_WORDS_PER_LANGUAGE = 300;
const LAUNCH_PICK_SIZE = REVIEW_SIZES[REVIEW_SIZES.length - 1];
import { formatDocumentTitle } from './src/navigation/documentTitle';
import { markTouched, useUsageTracker } from './src/services/usageTime';
import { flushWrites } from './src/services/storageWrites';
import { onSyncedReview, startCloudSync } from './src/services/sync/cloudSync';
import { adoptOrphanedContexts } from './src/services/adoptContexts';
import { loadProfiles } from './src/services/profiles/list';
import { startLevelRecorder } from './src/services/levelRecorder';
import { startDriveBooks } from './src/services/driveBooks';
import { refreshOldBooks } from './src/services/refreshOldBooks';
import CoverShrinker from './src/components/CoverShrinker';
import { loadDeviceVoices } from './src/services/deviceVoices';
import { takeOverSyncedReview } from './src/navigation/reviewHandoff';
import { checkUpdateOnResume } from './src/services/resumeUpdate';
import { downloadUpdateInBackground } from './src/utils/resumeUpdate';
import { applyOtaResume, reloadForUpdate, takeOtaResume } from './src/utils/otaResume';
import { finishLaunchStep, LAUNCH_WAIT_CAP_MS, launchText, onLaunchStep, planLaunchSteps, setLaunchPhase, updateBeforeLaunch, useLaunchCoverShown, useLaunchPhase, type LaunchPhase } from './src/navigation/launchLoading';
// The timing recorder (sidebar) shows each step of the start, to find what makes it slow (LYR-177)
onLaunchStep((step) => perfMark(`start: ${step}`));

loadDeviceVoices();

// The app is always dark: tell Android, so web pages in the WebView (Google) get prefers-color-scheme: dark
if (Platform.OS !== 'web') Appearance.setColorScheme('dark');

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Back from Spotify's sign-in: the page it was started from, before anything reads the address
restoreSpotifyReturnPath();
// Web: a reload with Word Details beside a song or a book comes back to it, not to Words
restoreLookupScreenPath();

// Web: the address a reload came back to, without a trailing slash ('' is the home page)
const webPath = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') : undefined);
// Books mode's own Learn is gone (LYR-494): its address opens Learn
if (webPath() === '/book-learn') window.history.replaceState(window.history.state, '', '/learn');
// A reload on any screen but home and Learn stays on it, instead of a launch review in Learn
const reloadedElsewhere = () => {
  const path = webPath();
  return path !== undefined && !startsLaunchReview(path);
};

const linking = {
  prefixes: ['lyricsionary://', 'lyricsionary-dev://', 'exp+lyricsionary://'],
  // Spotify's sign-in comes back to its own handler, not a screen
  filter: (url: string) => !isSpotifyCallback(url),
  config: linkingConfig,
  // Word Details is /word/<word>?lang=<language>, without the id and source params the default would add
  getPathFromState: (state: any, options: any) =>
    wordPathFromState(state, (id) => useStore.getState().words.find((w) => w.id === id)?.language) ??
    songPathFromState(state, (id) => useStore.getState().songs.find((song) => song.id === id)) ??
    peekPathFromState(state) ??
    getPathFromState(state, options),
};

// Anything a screen doesn't cover shows the app background instead of the default light grey
const navigationTheme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: Colors.background } };

// The steps of the start still running, named on the crash screen when it never finishes
const startup = createStartupTracker();
// The last start when it never finished (undefined until read): this start then skips what it can (LYR-87)
let safeStart: StartupProgress | null | undefined;
let safeStartShown = false;

/**
 * Schedules the review reminder, the streak saver and the one-word quiz notification from the saved words.
 * It's its own part, drawing nothing, so a change to the words (e.g. Mark 100% in Words) draws only it again,
 * not the whole app with every screen under it
 */
function NotificationSchedules({ ready }: { ready: boolean }) {
  const words = useStore((s) => s.words);
  const reviewReminder = useStore((s) => s.reviewReminder);
  useReviewReminderSchedule(words, reviewReminder, ready);
  // The same switch also saves the streak, with a 9 PM reminder on a day with nothing done yet
  const activity = useStore((s) => s.activity);
  useStreakSaverSchedule(activity, reviewReminder, ready);
  const wordQuizNotification = useStore((s) => s.wordQuizNotification);
  useWordQuizSchedule(words, wordQuizNotification, ready);
  return null;
}

function AppContent() {
  usePerfRender('App root');
  const [navigationReady, setNavigationReady] = useState(false);
  const [nowPlayingRequest, setNowPlayingRequest] = useState<NowPlayingRequest | null>(null);
  useNowPlayingResponse(setNowPlayingRequest);
  const loadSongs = useStore((s) => s.loadSongs);
  const loadWords = useStore((s) => s.loadWords);
  const loadIgnoredWords = useStore((s) => s.loadIgnoredWords);
  const loadKnownLists = useStore((s) => s.loadKnownLists);
  const loadExcludedLanguages = useStore((s) => s.loadExcludedLanguages);
  const loadCompoundSplits = useStore((s) => s.loadCompoundSplits);
  const loadLearnSettings = useStore((s) => s.loadLearnSettings);
  const loadActivity = useStore((s) => s.loadActivity);
  const [dataLoaded, setDataLoaded] = useState(false);
  // An empty profile is asked its languages in the app's place (LYR-610); leaving, it fades off the Library
  const [setup, setSetup] = useState<{ start: SetupStart; leaving: boolean } | null>(null);
  useEffect(() => {
    if (dataLoaded) startKnownWordLookups();
  }, [dataLoaded]);
  // Web: songs sent from the browser extension open in the Editor
  useExtensionImport(navigationReady && dataLoaded);
  // Web: keep the address on the word open in a side panel
  useEffect(() => {
    if (Platform.OS !== 'web' || !navigationReady) return;
    return startEmbeddedLookupUrlSync(
      () => {
        const state = navigationRef.getRootState();
        return state ? linking.getPathFromState(state, linkingConfig) : undefined;
      },
      (id) => useStore.getState().words.find((w) => w.id === id)?.language,
    );
  }, [navigationReady]);
  // The reminders are scheduled by NotificationSchedules below, so a saved word doesn't draw the whole app again
  const [reviewReminderTapped, setReviewReminderTapped] = useState(false);
  useReviewReminderResponse(() => setReviewReminderTapped(true));
  // The one-word quiz notification answers from its buttons; tapping it opens Words like the reminder
  useWordQuizResponse(dataLoaded, () => setReviewReminderTapped(true));
  // Opening the app starts a review of 10 due words from the songs opened last
  const [launchReview, setLaunchReview] = useState<ReviewItem[] | null>(null);
  // The words still to ask of a review left half way, which opens again in Learn's Quiz mode
  const [resumedReview, setResumedReview] = useState<{ items: ReviewItem[]; past: ReviewPast; skills?: Skill[]; until?: LevelTarget; behind?: boolean } | null>(null);
  // All the words due in each language, shown beside the launch review's part of them
  const [launchTotals, setLaunchTotals] = useState<Record<string, number> | undefined>();
  // With several languages due, the review picker builds the picked languages' words one quiz at a time
  const launchWordsFor = (language: string) => {
    const { songs, words } = useStore.getState();
    return launchReviewWords(songs, words.filter((w) => w.language === language), Date.now(), PICK_WORDS_PER_LANGUAGE);
  };
  // The review the app opens with, for the words due now: its first words and each language's due count
  const launchReviewNow = () => {
    const { songs, words, excludedLanguages } = useStore.getState();
    const totals: Record<string, number> = {};
    for (const w of dueWords(words, Date.now(), words).filter((w) => canReview(w) && !isLanguageExcluded(excludedLanguages, w.language))) totals[w.language] = (totals[w.language] ?? 0) + 1;
    const languages = Object.keys(totals);
    if (!languages.length) return null;
    // Several languages: the review opens on the language picker, which builds the picked languages'
    // quizzes one at a time once one is picked. Building the 10 here first took about 5 s on a phone with
    // 1,880 words, for quizzes the picker never asks (LYR-177)
    if (languages.length > 1) return { review: [] as ReviewItem[], totals };
    const review = buildLaunchReview(songs, words.filter((w) => !isLanguageExcluded(excludedLanguages, w.language)), Date.now(), LAUNCH_PICK_SIZE);
    if (!review.length) return null;
    return { review, totals };
  };
  // Back to setup from a review carried on after a reload opens the launch review's setup
  const launchSetup = (): ReviewSetup | null => {
    const launch = launchReviewNow();
    return launch ? { dueItems: launch.review, dueTotals: launch.totals, wordsForLanguage: launchWordsFor } : null;
  };
  // The launch review runs in Learn's Quiz mode, once the tabs are there to go to
  useEffect(() => {
    if (!navigationReady || !launchReview) return;
    startReview({ dueItems: launchReview, dueTotals: launchTotals, wordsForLanguage: launchTotals ? launchWordsFor : undefined });
    setLaunchReview(null);
    setLaunchTotals(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigationReady, launchReview]);
  // A review left half way on another device carries on here once a sync brings it (LYR-204)
  const launchSetupRef = useRef(launchSetup);
  launchSetupRef.current = launchSetup;
  // Book mode's Top Seen list is counted in the background after a book is imported, and saved (LYR-313)
  useEffect(() => keepBookCountsFresh(), []);
  useEffect(() => onSyncedReview((change) => void takeOverSyncedReview(change, { setup: () => launchSetupRef.current(), beforeReady: setResumedReview })), []);
  useEffect(() => {
    if (!navigationReady || !resumedReview) return;
    const { items, past, skills, until, behind } = resumedReview;
    startReview({ dueItems: items, startSize: items.length, past, skills, until, behind, resume: true, setup: launchSetup }, { open: !behind });
    setResumedReview(null);
  }, [navigationReady, resumedReview]);
  useUsageTracker();
  // After a start that never finished, say where it stopped (on the crash screen, which can be copied)
  useEffect(() => {
    if (!navigationReady || !safeStart || safeStartShown) return;
    safeStartShown = true;
    reportCrash(toReport(new Error(safeStartMessage(safeStart)), 'global'));
  }, [navigationReady]);
  const [otaResume, setOtaResume] = useState<{ songId: string; screen: string } | null>(null);
  useEffect(() => {
    if (!navigationReady || !otaResume) return;
    applyOtaResume(otaResume);
    setOtaResume(null);
  }, [navigationReady, otaResume]);

  // Load fonts
  const [fontsLoaded, fontError] = useFonts({
    GoogleSans: require('./assets/fonts/GoogleSans.ttf'),
    'GoogleSans-Bold': require('./assets/fonts/GoogleSans-Bold.ttf'),
    'GoogleSans-Italic': require('./assets/fonts/GoogleSans-Italic.ttf'),
    'IPA Fallback': require('./assets/fonts/IpaFallback.ttf'),
    'Lyricsionary Flags 2': require('./assets/fonts/Flags.ttf'),
  });

  // A start that never finishes shows the crash screen with the steps still running, instead of the launch
  // screen staying up for good (LYR-87)
  const opened = (fontsLoaded || !!fontError) && dataLoaded;
  const openedRef = useRef(opened);
  openedRef.current = opened;
  const fontsRef = useRef(fontsLoaded || !!fontError);
  fontsRef.current = fontsLoaded || !!fontError;
  useEffect(
    () =>
      startStartupWatchdog({
        isOpen: () => openedRef.current,
        onStuck: () => {
          const running = startup.running();
          if (!fontsRef.current) running.push({ name: 'fonts', ms: STARTUP_TIMEOUT_MS });
          const report = toReport(new Error(stuckMessage(running, STARTUP_TIMEOUT_MS)), 'global');
          console.error(report.message);
          reportCrash(report);
        },
      }),
    []
  );

  // The start counts as finished only once the screens are up AND the start was picked: the app shows
  // (and navigation is ready) before the update check and the review are done (LYR-158)
  const opening = useRef({ navigation: false, start: false });
  const startOpened = (part: 'navigation' | 'start') => {
    opening.current[part] = true;
    if (opening.current.navigation && opening.current.start) markStartupDone();
  };

  // The setup up is a start that finished: the screens only come after it
  const settingUp = !!setup && !setup.leaving;
  useEffect(() => {
    if (settingUp && dataLoaded) startOpened('navigation');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingUp, dataLoaded]);

  useEffect(() => {
    setupNowPlayingNotifications();

    let mounted = true;
    async function initialize() {
      try {
        await loadSaved();
      } catch (error) {
        // Whatever fails here, the app still opens, so the splash never stays up
        console.error('Startup failed:', error);
        void saveCrash(toReport(error, 'rejection', { shown: false }));
      }
      if (!mounted) return;
      perfMark('start: saved data loaded');
      const checksUpdate = !__DEV__ && Platform.OS !== 'web';
      // Applied on next launch (LYR-191): the update only downloads in the background, so the launch never
      // waits on it or restarts; the sidebar's update button shows once it's in
      const nextLaunch = useStore.getState().applyUpdatesOnNextLaunch;
      const blocksOnUpdate = checksUpdate && !nextLaunch;
      // What the loading screen's bar fills with (LYR-177): the steps below, as each one finishes
      planLaunchSteps([...(blocksOnUpdate ? ['update check'] : []), 'update resume', 'saved review', 'launch review', 'on screen']);
      // The app shows from here, with Learn's loading screen (LYR-158) until the review or song is ready. Drawing
      // the screens is a step of its own, so a start that freezes there doesn't blame the step before (LYR-230)
      markStartupStep('opening screens');
      setDataLoaded(true);
      const updateCheck = { check: () => Updates.checkForUpdateAsync(), fetch: () => Updates.fetchUpdateAsync() };
      if (checksUpdate && nextLaunch) {
        void downloadUpdateInBackground({ ...updateCheck, onReady: () => useStore.getState().setUpdateReady(true) });
      }
      // An update is checked for first and restarted into, before a review is built for nothing
      if (blocksOnUpdate) {
        markStartupStep('update check');
        const outcome = await updateBeforeLaunch({
          ...updateCheck,
          // Restarting into the update is a finished start, not one that froze
          reload: () => {
            markStartupDone();
            return reloadForUpdate({ resume: false });
          },
        });
        if (outcome === 'restarting' || !mounted) return;
      }
      try {
        await pickStart();
      } catch (error) {
        console.error('Startup failed:', error);
        void saveCrash(toReport(error, 'rejection', { shown: false }));
        setLaunchPhase({ kind: 'ready' });
      }
      if (!mounted) return;
      markStartupStep('first screen');
      startOpened('start');
      // Syncs with the cloud once the saved data is loaded, when signed in
      startCloudSync();
      startLevelRecorder();
      // Books' text and covers in Google Drive, and the Drive import folder (LYR-219)
      startDriveBooks();
      // Books an older importer read are read again from their files (LYR-314), once the first screen has settled
      setTimeout(() => void refreshOldBooks().catch(() => {}), 3000);
    }
    // The loading screen gets a frame to show its words before the review is built
    const paint = () => new Promise<void>((resolve) => setTimeout(resolve, 16));
    async function loadSaved() {
      const { track } = startup;
      // Web reloads mid-load too often for this to mean anything there
      if (safeStart === undefined) safeStart = Platform.OS === 'web' ? null : await loadUnfinishedStart();
      if (safeStart) console.warn(safeStartMessage(safeStart));
      markStartupStep('loading saved data');
      // For the sidebar and Settings only: storage finds the open profile by itself (LYR-602)
      void loadProfiles().catch((e) => console.error("The profiles couldn't be read", e));
      await Promise.all([
        track('songs', loadSongs),
        track('words', loadWords),
        track('ignored words', loadIgnoredWords),
        track('known lists', loadKnownLists),
        track('excluded languages', loadExcludedLanguages),
        track('compound splits', loadCompoundSplits),
        track('Learn settings', loadLearnSettings),
        track('Learn from', watchLearnFrom),
        track('learning languages', watchLearningLanguages),
        track('known languages', () => watchKnownLanguages(() => useStore.getState().refreshIgnoredWords())),
        track('alphabets', watchAlphabetSettings),
        track('activity', loadActivity),
        track('books', () => useBooks.getState().loadBooks()),
        track('snippets', () => useSnippets.getState().loadSnippets()),
        track('Read view', () => useReadingFocus.getState().load()),
      ]);
      // Seeded from the songs and books, so after them
      await track('last texts', () => useLastTexts.getState().load(useStore.getState().songs, useBooks.getState().books));
      if (!mounted) return;
      const needed = await track('profile setup', profileSetupNeeded);
      if (!mounted) return;
      if (needed) setSetup({ start: needed, leaving: false });
      if (!safeStart) {
        markStartupStep('known words move');
        await track('known words move', () => useStore.getState().moveBareKnownWords());
        // Words left on a book imported again move to it (LYR-405), once the launch is out of the way
        setTimeout(() => void adoptOrphanedContexts(), 5000);
      }
    }
    async function pickStart() {
      const { track } = startup;
      setLaunchPhase({ kind: 'preparing', title: 'Getting things ready', waitFor: 'none' });
      await paint();
      // What the loading screen waits for; with nothing to build, the app opens right away
      let shows: LaunchPhase = { kind: 'ready' };
      const { songs, words } = useStore.getState();
      // After an update reload the app comes back to the song that was open, instead of a launch review
      markStartupStep('update resume');
      const resume = await track('update resume', takeOtaResume);
      finishLaunchStep('update resume');
      // A review left half way, built again from the words still to ask; null when there's none
      const readSaved = async () => {
        const saved = await track('saved review', loadReviewState);
        finishLaunchStep('saved review');
        await paint();
        try {
          const left = saved ? restoreReviewItems(saved.ids, words, songs, { types: saved.types, skills: saved.skills, current: saved.current }) : [];
          if (saved) perfMark('start: saved review rebuilt');
          if (!saved || !canCarryOn(saved, left)) return null;
          return { saved, review: { items: left, past: pastOf(saved), skills: saved.skills, until: saved.until } };
        } catch (error) {
          // A remembered review that can't be built again is dropped, and the usual launch review opens
          console.error('Could not carry on the saved review:', error);
          clearReviewProgress();
          return null;
        }
      };
      if (resume) {
        const song = songs.find((x) => x.id === resume.songId);
        if (song) shows = { kind: 'preparing', ...launchText({ kind: 'song', title: song.songName, artist: song.artistName }), waitFor: 'song' };
        setOtaResume(resume);
        // The review waiting behind the song being read comes back behind it (LYR-367)
        const carried = song && resume.screen === 'Learn' ? await readSaved() : null;
        if (!mounted) return;
        if (carried) setResumedReview({ ...carried.review, behind: true });
      } else if (safeStart) {
        // A remembered review may be what froze the last start, so it starts over
        clearReviewProgress();
      } else {
        const path = webPath();
        // A review left half way (the page reloaded or the app restarted) carries on with the words still to
        // ask. A reload on a song (/learn/<song>) stays on it, the review behind it (LYR-367), and any other
        // screen stays where it is
        const onSong = path !== undefined && isSongPath(path);
        const readsSaved = path === undefined || path === '' || path === '/learn' || onSong;
        if (readsSaved) markStartupStep('saved review');
        const carried = readsSaved ? await readSaved() : null;
        finishLaunchStep('saved review');
        if (!mounted) return;
        if (carried && onSong) {
          setResumedReview({ ...carried.review, behind: true });
        } else if (carried) {
          // The bar gets a frame to move on before the review is drawn, which holds the app up (LYR-177)
          finishLaunchStep('launch review');
          await paint();
          if (!mounted) return;
          const { items, past } = carried.review;
          // Only missed words left to ask once more: those are what's left (LYR-682)
          const languages = [...new Set(items.length ? items.map((i) => i.entry.language) : pastLanguages(past).filter(Boolean))];
          shows = { kind: 'preparing', ...launchText({ kind: 'resume', left: items.length || (past.retries?.length ?? 0), total: items.length + past.results.length, languages }), waitFor: 'review' };
          setResumedReview(carried.review);
        } else if (!reloadedElsewhere() && learnTarget(null, currentLastText()).name === 'Learn') {
          // A book or snippet opened last starts on its page instead, without a launch review (LYR-494)
          markStartupStep('launch review');
          const launch = perfTime('start: launch review built', () => launchReviewNow());
          // The bar gets a frame to move on before the review is drawn, which holds the app up (LYR-177)
          finishLaunchStep('launch review');
          await paint();
          if (!mounted) return;
          if (launch) {
            shows = { kind: 'preparing', ...launchText({ kind: 'review', totals: launch.totals }), waitFor: 'review' };
            setLaunchTotals(launch.totals);
            setLaunchReview(launch.review);
          }
        }
      }
      // Steps this start didn't need (no saved review, no review to build) count as done
      finishLaunchStep('update resume', 'saved review', 'launch review');
      setLaunchPhase(shows);
      // Never stays up for good: whatever it waits for, the app opens after a few seconds
      if (shows.kind !== 'ready') setTimeout(() => setLaunchPhase({ kind: 'ready' }), LAUNCH_WAIT_CAP_MS);
    }

    void initialize();
    return () => {
      mounted = false;
    };
  }, [loadSongs, loadWords, loadIgnoredWords, loadKnownLists, loadExcludedLanguages, loadCompoundSplits, loadLearnSettings, loadActivity]);

  // Tapping the now playing notification opens the saved song in Learn,
  // or starts the automatic lyrics + translation flow in Editor
  useEffect(() => {
    if (!navigationReady || !nowPlayingRequest) return;
    const request = nowPlayingRequest;
    setNowPlayingRequest(null);
    (async () => {
      await loadSongs();
      const { songs, setCurrentSongId, trackSongOpen } = useStore.getState();
      const saved = findSavedSong(songs, request.songName, request.artistName);
      if (saved) {
        setCurrentSongId(saved.id);
        trackSongOpen(saved.id);
        // The notification's Review button starts a review of the song's due words
        if (request.review) {
          const { words, songs: all } = useStore.getState();
          const items = buildSongReview(saved.id, words, all);
          if (items.length) {
            setLaunchTotals(undefined);
            setLaunchReview(items);
          }
        }
      }
      const [screen, params] = saved ? ['Learn', undefined] : ['Editor', { autoFetchSong: request }];
      // On narrow screens the tabs are nested inside the drawer's "Tabs" screen
      const nav = navigationRef as any;
      if (navigationRef.getRootState()?.routeNames.includes('Tabs')) {
        nav.navigate('Tabs', { screen, params });
      } else {
        nav.navigate(screen, params);
      }
    })();
  }, [navigationReady, nowPlayingRequest]);

  // What plays songs, and whether it can. Finishes Spotify sign-in when its page sends the app back, and knows whether it's signed in
  useEffect(() => {
    const { setSpotifyConnected } = useStore.getState();
    void isSpotifyConnected().then(setSpotifyConnected);
    void loadMusicSource();
    // Back from Android's settings, where notification access is allowed
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshPhonePlayerAccess();
    });
    // Spotify refusing the saved sign-in drops it; Settings must then say "not connected" too
    const stopSignOutWatch = onSpotifySignOut(() => setSpotifyConnected(false));
    const handle = async (url: string | null) => {
      if (!url || !isSpotifyCallback(url)) return;
      try {
        if (await completeSpotifySignIn(url)) setSpotifyConnected(true);
      } catch (error) {
        console.error('Spotify sign-in failed:', error);
      }
    };
    void Linking.getInitialURL().then(handle);
    const subscription = Linking.addEventListener('url', ({ url }) => void handle(url));
    return () => {
      subscription.remove();
      foreground.remove();
      stopSignOutWatch();
    };
  }, []);

  // The review reminder opens Words, where the Review button is
  useEffect(() => {
    if (!navigationReady || !reviewReminderTapped) return;
    setReviewReminderTapped(false);
    const nav = navigationRef as any;
    if (navigationRef.getRootState()?.routeNames.includes('Tabs')) nav.navigate('Tabs', { screen: 'Words' });
    else nav.navigate('Words');
  }, [navigationReady, reviewReminderTapped, navigationRef]);

  // Saves wait a moment so a tap's change shows first; leaving the app writes them right away, in case
  // it's closed before then
  useEffect(() => {
    let wasAway = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        // Left while it was opening: the start didn't freeze, so the next one needn't skip anything (LYR-230)
        if (state === 'background') markStartupLeft();
        wasAway = true;
        void flushWrites();
      } else if (wasAway) {
        wasAway = false;
        void checkUpdateOnResume();
      }
    });
    return () => subscription.remove();
  }, []);

  // Hide splash screen when fonts are loaded
  useEffect(() => {
    if ((fontsLoaded || fontError) && dataLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError, dataLoaded]);

  // Don't render the app until fonts and persisted data are loaded
  if ((!fontsLoaded && !fontError) || !dataLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView
      style={{
        flex: 1,
        backgroundColor: Colors.background,
      }}
    >
      <StatusBar style="light" />
      <NotificationSchedules ready={dataLoaded} />
      <SafeAreaProvider>
        <View style={{ flex: 1 }} onStartShouldSetResponderCapture={() => { markTouched(); return false; }}>
        {!settingUp && (
        <NavigationContainer ref={navigationRef} linking={linking} documentTitle={{ formatter: formatDocumentTitle }} theme={navigationTheme} onReady={() => {
          setNavigationReady(true);
          startOpened('navigation');
          if (setup) (navigationRef as any).navigate('Tabs', { screen: 'Library' });
        }}>
          <SwipeBack>
            <AppNavigator />
          </SwipeBack>
        </NavigationContainer>
        )}
        <BackToQuizPill />
        <LoadTimerPopup />
        <LevelUpHost />
        {setup && (
          <SetupCover leaving={setup.leaving && navigationReady} onGone={() => setSetup(null)}>
            <ProfileSetup start={setup.start} onDone={() => setSetup({ ...setup, leaving: true })} />
          </SetupCover>
        )}
        </View>
        <CoverShrinker />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Holds the setup over the app: under the loading screen as it starts, and fading off the Library once it's answered */
function SetupCover({ leaving, onGone, children }: { leaving: boolean; onGone: () => void; children: React.ReactNode }) {
  const phase = useLaunchPhase();
  const loading = useLaunchCoverShown(phase);
  const shown = useSharedValue(1);
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (!leaving) return;
    shown.value = withDelay(120, withTiming(0, { duration: 260 }));
    const timer = setTimeout(() => gone.current(), 420);
    return () => clearTimeout(timer);
  }, [leaving, shown]);
  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents={leaving ? 'none' : 'auto'}>
      {children}
      {loading && (
        <View style={StyleSheet.absoluteFill} pointerEvents={phase.kind === 'ready' ? 'none' : 'auto'}>
          <LaunchLoading phase={phase} />
        </View>
      )}
    </Animated.View>
  );
}

export default function App() {
  return (
    <CrashGuard>
      <AppContent />
    </CrashGuard>
  );
}

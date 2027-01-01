import { setStudyLanguage } from '../services/usageTime';
import { findSynonyms, withSynonyms, type MeaningSynonyms } from '../utils/englishSynonyms';
import { isSnippetBookId } from '../utils/snippets/ids';
import { shortcut, shortcutMenu } from '../utils/webShortcuts';
import TimedSpinner from '../components/TimedSpinner';
import { TabSwitch, type TabSwitchOption } from '../components/TabSwitch';
import { resumeReview } from '../navigation/reviewResume';
import { Ionicons } from '@expo/vector-icons';
import { ignoreAndDropAutoSaved } from '../utils/autoSavedWord';
import { savedLineIndex } from '../utils/savedLine';
import { withContextTranslation } from '../utils/books/besideSentence';
import { HAS_WEB_TAB } from '../utils/webTab';
import { withAbbreviationNote } from '../utils/abbreviationNote';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { appBack } from '../utils/appBack';
import { useKeyboardUp } from '../hooks/useKeyboardUp';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headerTop } from '../utils/headerTop';
import EmojiPicker, { type EmojiType } from 'rn-emoji-keyboard';
import * as Clipboard from 'expo-clipboard';
import BrowserTitle from '../components/BrowserTitle';
import { loadableAddress, shownAddress } from '../utils/browserAddress';
import ConfirmDialog from '../components/ConfirmDialog';
import UnsaveBubble, { type BubbleAnchor } from '../components/UnsaveBubble';
import PullUpSheet from '../components/PullUpSheet';
import { SHEET_PEEK_HEIGHT } from '../constants/lookupSheet';
import LanguageSelect from '../components/LanguageSelect';
import { Text, TextInput } from '../components/Text';
import { WebView } from '../components/WebView';
import { getChineseSeeTarget } from '../languages/chinese';
import { getWiktionaryDefinitions, getWiktionaryLanguage, getWiktionaryPronunciation, hasWiktionaryEntry, wiktionaryPagePath, wiktionaryPagePaths, type WiktionaryDefinition } from '../utils/wiktionary';
import { useLearnFrom } from '../utils/learnFrom';
import { readsVietnamese, vietnameseSections } from '../utils/meaningsWiktionary';
import { useWiktionaryPronunciation } from '../hooks/useWiktionaryPronunciation';
import { lookupPageIpa } from '../utils/lookupPageIpa';
import { findPartOfSpeech, normalizePartOfSpeech } from '../utils/partOfSpeech';
import LowercaseIcon from '../components/LowercaseIcon';
import WordTransformButtons from '../components/WordTransformButtons';
import CompoundSplitEditor, { SplitButton, useCompoundSplit } from '../components/CompoundSplitEditor';
import { isGermanLanguage } from '../languages/german';
import { headerActionsFit, headerHasOverflow } from '../utils/splitWidth';
import { ListenFromHere } from '../components/ListenBar';
import WordDetailsPlaceSwitch from '../components/WordDetailsPlaceSwitch';
import TabPane from '../components/TabPane';
import { useTabSlide } from '../hooks/useTabSlide';
import WordDetailsLine from '../components/WordDetailsLine';
import HeaderIcon from '../components/HeaderIcon';
import { useWordTab } from '../store/useWordTab';
import { WORD_TABS } from '../utils/panelTabs';
import MasteryLevelBadge from '../components/MasteryLevelBadge';
import { wordScore, type SkillSetting } from '../utils/skills';
import { formMeaningBars, meaningBars } from '../utils/meaningBars';
import { unsavedSkillEntry } from '../utils/unsavedSkillEntry';
import SayWordSheet from '../components/SayWordSheet';
import { canAskSpeaking } from '../services/speechRecognition';
import PronunciationAudio from '../components/PronunciationAudio';
import IpaBoxes, { dashedBox } from '../components/IpaBoxes';
import { isPortugueseLanguage, PORTUGUESE_VARIANT_LABELS } from '../languages/portuguese';
import { closesIntoPeek } from '../utils/books/peek';
import WordSenseList, { type WordSenseData } from '../components/WordSenseList';
import { keptMeaning } from '../utils/keptMeaning';
import { followLineMeanings, isHiddenBare, isHiddenBlank } from '../utils/hiddenBlankSense';
import WordMeanings from '../components/WordMeanings';
import { suggestionList, wordMeanings } from '../utils/wordMeanings';
import { useOpenContext } from '../hooks/useOpenContext';
import { Colors, ui, Radius } from '../constants/theme';
import { getEndonym, isSameLanguage } from '../constants/languages';
import { isIpaKept, isWordIgnored, useStore } from '../store/useStore';
import { makeKnownListChecker } from '../utils/knownList';
import CardPage from '../components/CardPage';
import FoldAway from '../components/FoldAway';
import GlassSourceBar, { type WordSource } from '../components/GlassSourceBar';
import { OVER_TEXT_BARS } from '../navigation/floatingTabBar';
import { glassSourceBottom, SOLID_SOURCE_PADDING, sourceBarSpace } from '../utils/glassHeader';
import { isSaveEnter } from '../utils/enterSaves';
import { saveButtonLabel, saveSnapshotKey, snapshotChanges } from '../utils/saveSnapshot';
import { contextTranslationLines } from '../utils/wordOfTheDay';
import { MasteryLevel, RootTabParamList, WordContext, WordEntry } from '../types';
import { findMeaningHighlight, matchSavedMeaning, pickDefinition } from '../utils/definitionHighlight';
import { lineSpelling, opensLine } from '../utils/lineSpelling';
import { useSynonyms } from '../utils/meaningSynonyms';
import { placeAfterChange, placeToSave } from '../utils/translationPick';
import { fullFormsFor } from '../utils/phraseEntry';
import { getGermanExpandedForm } from '../languages/german/clipped';
import { emojiData } from '../utils/emojiData';
import { getScrapeIpaJS } from '../utils/scrapeIpaJS';
import { lookupIpaViaExtension } from '../utils/extensionIpa';
import { explainInGoogleFrameUrl, explainInGoogleTabUrl } from '../utils/explainInGoogleUrl';
import { getScrapeGoogleIpaJS, getScrapeGoogleNumberJS, googleIpaTabUrl, ipaFromCopiedText } from '../utils/scrapeGoogleIpaJS';
import { findSavedWord, groupMates, hasCapitals, hasSpelling } from '../utils/wordForms';
import WordForms, { PendingBaseForm } from '../components/WordForms';
import { autoSetBaseForm, baseFormFilled, findBaseForm, isBaseFormSkipped, skipBaseForm } from '../utils/autoBaseForm';
import UnsavedContextCards, { useUnsavedContexts } from '../components/UnsavedContextCards';
import { WordFacts } from '../components/WordStanding';
import AnswerHistory from '../components/AnswerHistory';
import ReviewSession from '../components/ReviewSession';
import WordSkills from '../components/WordSkills';
import { sidebarWidthOf, useIsWide, useSidebarTransition, useSidebarWidth } from '../hooks/useLayout';
import { useEmbeddedLookup, openWordDetails, lookupReturnTo, type LookupParams } from '../navigation/embeddedLookup';
import { buildPreviewItem, type ReviewItem } from '../utils/reviewQuiz';
import { addIpa, splitIpas } from '../utils/ipaList';
import { focusWiktionaryJS, wiktionaryFlagJS, wiktionaryNightJS } from '../utils/wiktionaryPageJS';
import { findNativeWiktionaryPage, getNativeWiktionaryUrl, showsNativeWiktionary, wiktionaryFlag, wiktionaryPageOf } from '../utils/nativeWiktionary';
import { afterPaint } from '../utils/afterPaint';
import { senseUidPicker } from '../utils/senseCardUids';
import { perfMark, perfMarkPainted, perfTime, usePerfRender } from '../utils/perfLog';
import { lookupKeyOf } from '../utils/lookupOpen';
import { SettleFirst, useCardAnchor } from '../hooks/useCardAnchor';
import type { CardAnchor } from '../utils/cardAnchor';
import RollingText from '../components/RollingText';
import { WordLevelPill } from '../features/cefrlex';
import { sidewaysTouch } from '../utils/sidewaysTouch';

type WordLookupRouteProp = RouteProp<RootTabParamList, 'WordLookup'>;

// The mobile site, as the in-app browser gets anyway, in its night theme
const wiktionaryUrlForPath = (path: string) => `https://en.m.wiktionary.org/wiki/${path}?minervanightmode=1`;
const wiktionaryPageUrl = (word: string, language: string) => wiktionaryUrlForPath(wiktionaryPagePath(word, language));
// The id of a language's heading on a Wiktionary page, e.g. "Serbo-Croatian" for Croatian
const wiktionarySectionId = (language: string) => getWiktionaryLanguage(language).replace(/ /g, '_');
// The same on the page shown, which can be Vietnamese Wiktionary's, e.g. "Tiếng_Anh" for English
const shownSectionId = (url: string, language: string) =>
  (wiktionaryPageOf(url)?.code === 'vi' && vietnameseSections(language)?.[0]) || wiktionarySectionId(language);
// Google's AI overview usually gives the IPA for "<language> IPA: <word>", e.g. "Deutsch IPA: Herz"
const googleIpaQuery = (word: string, language: string) => `${getEndonym(language)} IPA: ${word}`;
const googleIpaUrl = (word: string, language: string) =>
  `https://www.google.com/search?igu=1&q=${encodeURIComponent(googleIpaQuery(word, language))}`;
// On web the app can't read another site's page (the browser keeps cross-origin frames and tabs
// apart), so Google opens in a new tab and the IPA comes back by copying it there
const isWebApp = Platform.OS === 'web';
// Copied text already taken, so coming back to the app doesn't add the same clipboard again
let lastCopiedIpaText = '';
// "<language> define <word>", so Google doesn't pick an unrelated meaning (e.g. a math one)
const googleDefineUrl = (word: string, language: string) =>
  `https://www.google.com/search?igu=1&q=${encodeURIComponent(`${language} define ${word}`)}`;
// A number from the lyrics, e.g. 42 or 2024, which Wiktionary has no page on in the song's language
const isNumberWord = (word: string) => /^\p{N}+(?:[.,]\p{N}+)*$/u.test(word);
// Google's AI overview gives a number written out with its IPA, e.g. zweiundvierzig /ˈt͡svaɪ̯ʊntˌfiːɐ̯t͡sɪç/
const googleNumberUrl = (number: string, language: string) =>
  `https://www.google.com/search?igu=1&q=${encodeURIComponent(`how is the number ${number} written out in ${language} words, with IPA pronunciation`)}`;

// The details scroll their field clear of the iOS keyboard themselves, and a drag puts it away, as it has no key for that
const underKeyboard = {
  automaticallyAdjustKeyboardInsets: true,
  keyboardDismissMode: Platform.OS === 'ios' ? 'on-drag' : 'none',
} as const;

const SOURCE_TABS: TabSwitchOption<WordSource>[] = [
  { key: 'wiktionary', label: 'Wiktionary', icon: 'book-outline' },
  { key: 'google', label: 'Google', icon: 'logo-google' },
];

/** `placeSwitch` (LYR-288): the book reader on wide web adds the button that moves Word Details */
export default function WordLookupScreen({ embedded = false, placeSwitch = false, onListen }: { embedded?: boolean; placeSwitch?: boolean; /** Beside a book: the voice starts at the word's sentence (LYR-419) */ onListen?: () => void }) {
  usePerfRender(embedded ? 'Word Editor panel' : 'Word Editor');
  const realNavigation = useNavigation<any>();
  const realRoute = useRoute<WordLookupRouteProp>();
  const liveParams = useEmbeddedLookup((s) => s.params);
  // The panel slides out after it's closed (SidePanel), still showing the word it had
  const lastParams = useRef(liveParams);
  if (liveParams) lastParams.current = liveParams;
  const hostedParams = liveParams ?? lastParams.current;
  // Beside the lyrics in wide Learn: the same page, but "going back" just closes the panel
  const hostedNavigation = useMemo(
    () => ({
      navigate: (name: string, params?: any) => {
        if (name === 'WordLookup' && params) useEmbeddedLookup.getState().open(params);
        else if (name === 'Web' && HAS_WEB_TAB) realNavigation.navigate('Web');
        else useEmbeddedLookup.getState().dismiss();
      },
      // Leaving Word Details by itself (e.g. after Delete) lets go of the word, as its X does
      goBack: () => useEmbeddedLookup.getState().dismiss(),
      setParams: (p: any) => {
        const cur = useEmbeddedLookup.getState().params;
        if (cur) useEmbeddedLookup.getState().open({ ...cur, ...p });
      },
    }),
    [realNavigation],
  );
  const navigation: any = embedded ? hostedNavigation : realNavigation;
  const route: WordLookupRouteProp = embedded ? ({ params: hostedParams ?? undefined } as any) : realRoute;
  // Whether the page shows, from focus events into a ref: the focus hook drew the whole page again when it
  // was left (and, in a right panel, whenever the screen hosting it was left)
  const focusedRef = useRef(!embedded && (realNavigation.isFocused?.() ?? true));
  useEffect(() => {
    if (embedded) return;
    focusedRef.current = realNavigation.isFocused?.() ?? true;
    // A review that stepped aside for this page comes back once it's left
    const leave = () => {
      if (!focusedRef.current) return;
      focusedRef.current = false;
      void resumeReview('lookup');
    };
    const offFocus = realNavigation.addListener('focus', () => {
      focusedRef.current = true;
    });
    const offBlur = realNavigation.addListener('blur', leave);
    return () => {
      offFocus();
      offBlur();
      leave();
    };
  }, [embedded, realNavigation]);
  const { word, wordId, songId, songName, artistName, lyricsLine, translationLine, originalLanguages: routeLanguages, lang: routeLang, source, quizLine, occurrence: routeOccurrence, ipa: routeIpa, bookId, bookTitle, bookAt } = route.params || {};
  // Opened from a book's sentence in the reader (LYR-187): the new context is from that book
  const bookSense = bookId ? { bookId, bookTitle, bookAt } : {};
  const originalLanguages = useMemo(() => routeLanguages ?? (routeLang ? [routeLang] : undefined), [routeLanguages, routeLang]);
  // On a phone a new word's page shows at once, its header with a spinner under it, and its details are
  // drawn on the next frame: drawn in the same go as the tap, the list it was tapped in stayed on screen
  // for seconds with no sign that anything was happening
  const lookupKey = lookupKeyOf(route.params);
  const [drawnKey, setDrawnKey] = useState<string | undefined>(() => (embedded ? lookupKey : undefined));
  // A page opened onto a context card draws at once too, so the card doesn't blink away (LYR-259)
  const anchorRef = useRef<{ key: string } | null>(null);
  const detailsDrawn = embedded || drawnKey === lookupKey || anchorRef.current?.key === lookupKey;
  useEffect(() => {
    if (detailsDrawn) return;
    let cancelled = false;
    void afterPaint(() => {
      if (cancelled) return;
      setDrawnKey(lookupKey);
      perfMarkPainted('word details drawn');
    });
    return () => {
      cancelled = true;
    };
  }, [lookupKey, detailsDrawn]);
  // Wide web: /word/<word> (a reload or shared link, no source) opens Words with the word in its right panel
  const wideForUrl = useIsWide();
  useEffect(() => {
    if (embedded || Platform.OS !== 'web' || !wideForUrl || source || !word) return;
    realNavigation.navigate('Words');
    useEmbeddedLookup.getState().open({ ...(realRoute.params as any), source: 'Words' });
  }, [embedded, wideForUrl, source, word]);
  // A line's translation with each translation on its own line, and the icons of their sites
  const senseTranslation = (sId: string | undefined, context: string | undefined, fallback?: string) => {
    const found = contextTranslationLines(useStore.getState().songs.find((song) => song.id === sId), context, fallback);
    return { translation: found?.text, translationIcons: found?.icons };
  };
  const insets = useSafeAreaInsets();

  const words = useStore((s) => s.words);
  const addOrUpdateWord = useStore((s) => s.addOrUpdateWord);
  const updateWordEntry = useStore((s) => s.updateWordEntry);
  const linkForms = useStore((s) => s.linkForms);
  const lowercaseWord = useStore((s) => s.lowercaseWord);
  const unmergeForm = useStore((s) => s.unmergeForm);
  const deleteWord = useStore((s) => s.deleteWord);
  const setWordSkill = useStore((s) => s.setWordSkill);
  const setAllWordSkills = useStore((s) => s.setAllWordSkills);
  const ignoredWords = useStore((s) => s.ignoredWords);
  const toggleIgnoredWord = useStore((s) => s.toggleIgnoredWord);
  const toggleKeepIpa = useStore((s) => s.toggleKeepIpa);
  const webViewRef = useRef<WebView>(null);
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollContentRef = useRef<View>(null);
  const [canGoBackInWebView, setCanGoBackInWebView] = useState(false);
  // The browser sheet pulled up over the details
  const [sheetUp, setSheetUp] = useState(false);
  // Each new word starts with its details, the browser down, even if it was up for the last word
  useEffect(() => {
    setSheetUp(false);
  }, [lookupKey]);
  const [menuOpen, setMenuOpen] = useState(false);
  // Word Details' speak sheet (LYR-375): the lookup it was opened for
  const [sayFor, setSayFor] = useState<string | undefined>(undefined);
  // Beside the lyrics the header shows its actions as icons when they fit, otherwise in the menu
  const [headerWidth, setHeaderWidth] = useState(0);
  // Where the details were when a drag began, to tell a drag down past their bottom
  const setWebUrl = useStore((s) => s.setWebUrl);

  const handleWebViewMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'useDefinition' && data.text) {
        takeWiktionaryDefinition(String(data.text));
      } else if (data.type === 'toggleWiktionary') {
        toggleWiktionary();
      } else if (data.type === 'ipa' && data.results && !isPortuguese) {
        setScrapedIpaResults(data.results);
        // Fill in an empty pronunciation with the page's first IPA
        const firstIpa = (data.results as string[]).find(Boolean);
        if (firstIpa) {
          setPronunciation((current) => current || firstIpa);
        }
      } else if (data.type === 'spelledOut' && data.text) {
        // A number's written-out form, e.g. zweiundvierzig for 42, goes in an empty note
        setNote((current) => current || data.text);
      } else if (data.type === 'ipaError') {
        console.log('IPA scraping error:', data.message);
      }
    } catch {}
  };

  const [currentUrl, setCurrentUrl] = useState('');
  const [pageTitle, setPageTitle] = useState('');
  // Where the browser is now, after any links followed on the page
  const [pageUrl, setPageUrl] = useState('');
  // Web: a followed link's page didn't show in the frame, so a new tab is offered for it
  const [frameBlocked, setFrameBlocked] = useState(false);
  // The address being edited in the browser's header, null while its title shows
  const [addressText, setAddressText] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // The page came from a typed address, so it may be another word's: its IPA isn't read
  const typedAddressRef = useRef(false);
  const pageUrlRef = useRef('');
  // Loads an address, afresh if it's the source the page has since moved on from
  const loadUrl = (url: string) => {
    pageUrlRef.current = url;
    setScrapedIpaResults([]);
    setPageTitle('');
    if (url === currentUrl) {
      setPageUrl('');
      setReloadKey((key) => key + 1);
    } else setCurrentUrl(url);
  };
  // Switches the entry on screen between English Wiktionary and the language's own, not the looked-up word
  const toggleWiktionary = () => {
    const shown = pageUrl || currentUrl;
    const title = wiktionaryPageOf(shown)?.title ?? wiktionaryWord;
    if (!title) return;
    const toNative = !(showsNativeWiktionary(shown, language) ?? !!nativeUrl);
    const ownWord = title.toLowerCase() === wiktionaryWord?.toLowerCase();
    // Another entry's IPA isn't read for this word
    const load = (url: string) => {
      typedAddressRef.current = !ownWord;
      if (ownWord) setFlagChoice({ key: nativeKey, url: toNative ? url : undefined });
      loadUrl(url);
    };
    if (!toNative) {
      load(`${wiktionaryPageUrl(title, language)}#${wiktionarySectionId(language)}`);
      return;
    }
    void getNativeWiktionaryUrl(title, language).then((url) => {
      if (url) load(url);
    });
  };
  useEffect(() => {
    setPageUrl('');
    setFrameBlocked(false);
    pageUrlRef.current = currentUrl;
    setAddressText(null);
  }, [currentUrl]);
  const [loading, setLoading] = useState(false);
  const [lookupSource, setLookupSource] = useState<'google' | 'wiktionary'>('wiktionary');

  // A saved word opened from Words has no song languages: start with its own language, so the
  // Wiktionary page opens at that section rather than English's
  const [language, setLanguage] = useState(
    () =>
      (wordId ? words.find((entry) => entry.id === wordId)?.language : undefined) ??
      ((originalLanguages && originalLanguages.length > 0) ? originalLanguages[0] : 'English')
  );
  // The current language for the page opened once the entry check finishes
  const languageRef = useRef(language);
  languageRef.current = language;
  useEffect(() => setStudyLanguage(language), [language]);
  const [pronunciation, setPronunciation] = useState('');
  // Portuguese: `pronunciation` is the Brazilian IPA and this the European one
  const [pronunciationPT, setPronunciationPT] = useState('');
  const isPortuguese = isPortugueseLanguage(language);
  const [masteryLevel, setMasteryLevel] = useState<MasteryLevel>('Seen');
  const [note, setNote] = useState('');
  const [scrapedIpaResults, setScrapedIpaResults] = useState<string[]>([]);
  // The Google tab searches "<word> <language> IPA" for a word Wiktionary has no IPA for, and reads it
  const [ipaSearch, setIpaSearch] = useState(false);
  const ipaSearchRef = useRef(false);
  // The Google lookup gives up after a while, so the spinner in the Pronunciation field stops too
  const [ipaSearchGaveUp, setIpaSearchGaveUp] = useState(false);
  ipaSearchRef.current = ipaSearch;
  const [definitionSuggestions, setDefinitionSuggestions] = useState<WiktionaryDefinition[]>([]);
  // Synonyms of the short suggestions, shown after them, and the synonyms of those, at the end (LYR-568)
  const [suggestionSynonyms, setSuggestionSynonyms] = useState<Map<string, MeaningSynonyms>>(() => new Map());

  const uidRef = useRef(0);
  const mkUid = () => ++uidRef.current;

  const [wordSenses, setWordSenses] = useState<WordSenseData[]>([
    { uid: mkUid(), context: lyricsLine || '', emoji: '', ipa: '', definition: '', songId, songName, ...bookSense, occurrence: routeOccurrence || 1, blank: !lyricsLine }
  ]);
  // The cards on screen, for keeping their uids when the form is filled in again (senseCardUids.ts)
  const wordSensesRef = useRef(wordSenses);
  wordSensesRef.current = wordSenses;
  const opens = useEmbeddedLookup((s) => s.opens);
  const startLine = lyricsLine ? { context: lyricsLine, songId, bookId, occurrence: routeOccurrence } : undefined;
  // Word | Meanings | Skills, open on the one used last (LYR-332)
  const tab = useWordTab((s) => s.tab);
  const setTab = useWordTab((s) => s.set);
  const tabSlide = useTabSlide(WORD_TABS.findIndex((t) => t.key === (tab ?? 'meanings')), lookupKey ?? '');
  const cardAnchor = useCardAnchor(lookupKey, wordSenses, scrollViewRef, scrollContentRef, startLine, opens, tab === 'meanings');
  const [emojiPickerIndex, setEmojiPickerIndex] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  // Web asks in a bubble from the button that unsaves: the trash icon, or ⋮ (LYR-465). The app asks in a dialog
  const [unsaveAnchor, setUnsaveAnchor] = useState<BubbleAnchor | null>(null);
  const trashRef = useRef<View>(null);
  const moreRef = useRef<View>(null);
  const askUnsave = (from: React.RefObject<View | null>) => {
    if (!isWebApp) return setShowDeleteConfirm(true);
    from.current?.measureInWindow((x, y, width, height) => {
      setUnsaveAnchor({ x, y, width, height });
      setShowDeleteConfirm(true);
    });
  };
  const [isSaving, setIsSaving] = useState(false);
  // The form as it was when Save word was last pressed (saveSnapshot.ts), so the button goes away right after
  const formResetRef = useRef(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [undoData, setUndoData] = useState<{ block: WordSenseData; index: number } | null>(null);

  // A side panel can draw the editor with no word in it, e.g. while it slides out (LYR-535)
  const [displayWord, setDisplayWord] = useState(word ?? '');
  // The Look Up card's IPA for this word, used instead of scraping the Wiktionary page
  const cardIpa = routeIpa && routeIpa.length > 0 && displayWord === word ? routeIpa : undefined;
  // Page the Wiktionary tab shows instead of displayWord when it has no entry (e.g. "hab'n" -> "haben")
  const [wiktionaryRedirect, setWiktionaryRedirect] = useState<{ from: string; to: string } | null>(null);
  const wiktionaryWord = wiktionaryRedirect && wiktionaryRedirect.from === displayWord ? wiktionaryRedirect.to : displayWord;

  // The word's page on the language's own Wiktionary, when English Wiktionary has no entry for it
  const [nativePage, setNativePage] = useState<{ key: string; url: string } | null>(null);
  // Which of the two the flag button last chose, over that fallback
  const [flagChoice, setFlagChoice] = useState<{ key: string; url?: string } | null>(null);
  // A language learned from Vietnamese opens on Vietnamese Wiktionary (LYR-539)
  const [learnFrom] = useLearnFrom();
  const readsVi = readsVietnamese(language, learnFrom);
  const nativeKey = `${wiktionaryWord}|${language}|${readsVi}`;
  const nativeUrl = flagChoice?.key === nativeKey ? flagChoice.url
    : nativePage?.key === nativeKey ? nativePage.url : undefined;
  /** The flag for the page on screen, which links may have taken off the looked-up word's Wiktionary */
  const flagFor = (url: string) =>
    wiktionaryWord && !isNumberWord(wiktionaryWord)
      ? wiktionaryFlag(language, showsNativeWiktionary(url, language) ?? !!nativeUrl) : null;
  const flag = flagFor(pageUrl || currentUrl);
  const nativeUrlRef = useRef(nativeUrl);
  nativeUrlRef.current = nativeUrl;

  // A number is looked up on Google, which reads its written-out form into the note and its IPA
  const numberWord = !!displayWord && isNumberWord(displayWord);

  // A word's contexts and those of its base and forms, which share their cards
  const withGroupContexts = (entry: WordEntry) => [
    ...(entry.contexts ?? []).map((c) => ({ c, ownerId: undefined as string | undefined })),
    ...groupMates(useStore.getState().words, entry).flatMap((m) => m.contexts.map((c) => ({ c, ownerId: m.id as string | undefined }))),
  ];

  const findExistingWord = () => (wordId ? words.find((entry) => entry.id === wordId) : findSavedWord(words, displayWord, language));

  useEffect(() => {
    setDisplayWord(word ?? '');
  }, [word]);

  // A form merged into another word before forms were linked opens as a word of its own
  useEffect(() => {
    if (!displayWord || wordId) return;
    const saved = findSavedWord(words, displayWord, language);
    if (!saved || saved.word.toLowerCase() === displayWord.toLowerCase()) return;
    const form = (saved.forms ?? []).find((f) => f.toLowerCase() === displayWord.toLowerCase());
    if (!form) return;
    filledLookupRef.current = undefined;
    void unmergeForm(saved.id, form);
  }, [displayWord, wordId, language, words]);

  // Drop the previous word's IPA right away, not once its page has been replaced
  useEffect(() => {
    setScrapedIpaResults([]);
  }, [displayWord]);

  useEffect(() => {
    setShowDeleteConfirm(false);
  }, [word]);

  // The base and other forms whose cards the form was filled in with, the only ones Save writes back: not one
  // without cards, which can get its meaning after that
  const loadedMatesRef = useRef(new Set<string>());
  // The word (and where it was looked up from) that the form was last filled in for
  const filledLookupRef = useRef<string | undefined>(undefined);
  // The full screen stays mounted once it's left: left with nothing unsaved, it fills the form in afresh when
  // it's opened again, so the same word looked up again shows what is saved now, and its line as NEW if that
  // isn't (LYR-256). Not as it's left: every card drew again out of sight right when Back was pressed, holding
  // up the screen it goes back to (LYR-333)
  const nothingUnsavedRef = useRef(false);
  const leftCleanRef = useRef(false);
  const [refillCount, setRefillCount] = useState(0);
  useEffect(() => {
    if (embedded) return;
    const offBlur = realNavigation.addListener('blur', () => {
      leftCleanRef.current = nothingUnsavedRef.current;
    });
    // Another word has filled the form in by now, from its own lookup
    const offFocus = realNavigation.addListener('focus', () => {
      if (!leftCleanRef.current) return;
      filledLookupRef.current = undefined;
      setRefillCount((count) => count + 1);
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [embedded, realNavigation]);

  useEffect(() => {
    if (displayWord) {
      const lookup = [wordId, displayWord, songId, bookId, lyricsLine, routeOccurrence, source, quizLine].join('\u0000');
      const isNewLookup = filledLookupRef.current !== lookup;
      // Out of sight, a changed word waits for the page to be opened again
      if (!isNewLookup && leftCleanRef.current) return;
      // Opened again for the same word: its cards keep their place on screen, only what changed is drawn
      const reopened = leftCleanRef.current && filledLookupRef.current === undefined;
      leftCleanRef.current = false;
      filledLookupRef.current = lookup;
      if (isNewLookup) { setUndoData(null); setSavedSnapshot(null); }
      const existingWord = findExistingWord();
      // Picking another language for the same word keeps it and what's been typed, unless the word
      // is saved in that language, whose details then fill in
      // A removed context's card stays, to undo it, until Word Details is left, saved or not (LYR-256)
      if (!isNewLookup && (wordId || !existingWord || undoData)) return;
      // The form is filled in again from the saved word, which then is what counts as saved
      formResetRef.current = true;
      setSavedSnapshot(null);
      loadedMatesRef.current = new Set(existingWord ? groupMates(useStore.getState().words, existingWord).filter((m) => m.contexts.length).map((m) => m.id) : []);
      if (existingWord) {
        setLanguage(existingWord.language);
        setPronunciation(existingWord.pronunciation || cardIpa?.[0] || '');
        setPronunciationPT(existingWord.pronunciationPT ?? '');
        setMasteryLevel(existingWord.masteryLevel || 'Seen');
        setNote(existingWord.note ?? '');

        const allContexts = withGroupContexts(existingWord);
        const uidFor = senseUidPicker(isNewLookup && !reopened ? [] : wordSensesRef.current, mkUid);
        if (allContexts.length > 0) {
          const exactMatchIndex = savedLineIndex(allContexts.map(({ c }) => c), { context: lyricsLine || '', songId, bookId, occurrence: routeOccurrence });
          const hasNewContextFromLearn = (source === 'Learn' || quizLine) && lyricsLine && exactMatchIndex < 0;

          const mapContext = ({ c, ownerId }: { c: WordContext; ownerId?: string }): WordSenseData => ({
            uid: uidFor(c, ownerId),
            ownerId,
            context: c.context,
            emoji: c.emoji || '',
            ipa: c.ipa || '',
            definition: c.definition || '',
            songId: c.songId,
            songName: c.songName,
            bookId: c.bookId,
            bookTitle: c.bookTitle,
            bookAt: c.bookAt,
            occurrence: c.occurrence || 1,
            fromSong: c.fromSong ?? false,
            // A word saved before its line was translated gets the translation Learn has now
            ...senseTranslation(c.songId, c.context, c.translation || (c.songId === songId && c.context === lyricsLine ? translationLine : undefined)),
            partOfSpeech: c.partOfSpeech,
            definitionAt: c.definitionAt,
            highlight: c.highlight,
            hideAbove: c.hideAbove,
          });

          if (exactMatchIndex >= 0) {
            const first = mapContext(allContexts[exactMatchIndex]);
            const rest = allContexts.filter((_, i) => i !== exactMatchIndex).map(mapContext);
            setWordSenses([first, ...rest]);
          } else if (hasNewContextFromLearn) {
            const newBlock: WordSenseData = {
              uid: uidFor({ context: lyricsLine, songId, bookId, occurrence: routeOccurrence || 1 }),
              context: lyricsLine,
              emoji: '',
              ipa: '',
              definition: '',
              songId,
              songName,
              ...bookSense,
              ...senseTranslation(songId, lyricsLine, translationLine),
              fromSong: true,
              occurrence: routeOccurrence || 1,
              isNew: true,
            };
            const existingBlocks = allContexts.map(mapContext);
            setWordSenses([...existingBlocks, newBlock]);
          } else {
            const existingBlocks = allContexts.map(mapContext);
            setWordSenses(existingBlocks);
          }
        } else {
          setWordSenses([{ uid: mkUid(), context: lyricsLine || '', emoji: '', ipa: '', definition: '', songId, songName, ...bookSense, ...senseTranslation(songId, lyricsLine, translationLine), fromSong: !!((source === 'Learn' || quizLine) && lyricsLine), occurrence: routeOccurrence || 1, isNew: true, blank: !lyricsLine }]);
        }
      } else {
        setPronunciation(cardIpa?.[0] ?? '');
        setPronunciationPT('');
        setMasteryLevel('Seen');
        setNote('');
        setWordSenses([{ uid: mkUid(), context: lyricsLine || '', emoji: '', ipa: '', definition: '', songId, songName, ...bookSense, ...senseTranslation(songId, lyricsLine, translationLine), fromSong: !!((source === 'Learn' || quizLine) && lyricsLine), occurrence: routeOccurrence || 1, isNew: true, blank: !lyricsLine }]);
        if (originalLanguages && originalLanguages.length > 0) {
          setLanguage(originalLanguages[0]);
        } else {
          setLanguage('English');
        }
      }
    }
  }, [displayWord, wordId, language, words, songId, bookId, lyricsLine, originalLanguages, routeOccurrence, source, quizLine, cardIpa, refillCount]);

  const isNewWord = displayWord && !findExistingWord();

  const formKey = saveSnapshotKey({ language, pronunciation, pronunciationPT: isPortuguese ? pronunciationPT : '', note, senses: wordSenses });
  // Which tabs of a saved word have edits that wait for Save
  const unsaved = useMemo(() => {
    const none = { word: false, meanings: false };
    if (!displayWord || isNewWord) return none;
    if (savedSnapshot !== null) return snapshotChanges(formKey, savedSnapshot);
    const existing = findExistingWord();
    if (!existing) return none;
    const normalizeSense = (s: any) => `${s.context || ''}|${s.emoji || ''}|${s.ipa || ''}|${s.definition || ''}|${s.songId || ''}|${s.bookId || ''}|${s.occurrence || 1}|${s.partOfSpeech || ''}|${s.definitionAt ?? ''}|${s.highlight ? JSON.stringify(s.highlight) : ''}|${s.hideAbove ? 1 : ''}`;
    const currentNormalized = wordSenses
      .filter(b => b.context || b.emoji || b.ipa || b.definition)
      .map(normalizeSense)
      .sort()
      .join('||');
    const storedNormalized = withGroupContexts(existing)
      .map(({ c }) => normalizeSense(c))
      .sort()
      .join('||');
    return {
      word:
        language !== existing.language ||
        pronunciation !== existing.pronunciation ||
        (isPortuguese && pronunciationPT !== (existing.pronunciationPT ?? '')) ||
        note.trim() !== (existing.note ?? ''),
      meanings: currentNormalized !== storedNormalized,
    };
  }, [displayWord, isNewWord, language, pronunciation, pronunciationPT, isPortuguese, masteryLevel, note, wordSenses, words, savedSnapshot, formKey]);
  const hasChanges = !!displayWord && (!!isNewWord || unsaved.word || unsaved.meanings);
  nothingUnsavedRef.current = !hasChanges;

  // The word a language was picked by hand for, which stops the switch to the song's next language
  const languagePickedForRef = useRef<string | undefined>(undefined);
  // A saved word with no details that was moved to another of its song's languages, saved there in place
  const relanguageRef = useRef<{ id: string; language: string } | null>(null);
  const pickLanguage = (picked: string) => {
    languagePickedForRef.current = displayWord;
    setLanguage(picked);
  };

  // Suggest the word's Wiktionary definitions in the selected language for each context's definition.
  // In a song with more than one language, a new word with no entry in this language switches to the
  // song's next language that has one (e.g. Spanish "perdona" in a German and Spanish song)
  useEffect(() => {
    setDefinitionSuggestions([]);
    if (!wiktionaryWord || !language) return;
    let cancelled = false;
    getWiktionaryDefinitions(wiktionaryWord, language, { recheck: true }).then(async (definitions) => {
      if (cancelled || !definitions) return;
      if (definitions.length > 0) {
        // A new capitalized word whose line means the lowercase one (Lange, "long") has that one's meanings first
        const translation = wordSensesRef.current.find((s) => s.translation)?.translation ?? translationLine;
        const inLine = findExistingWord() ? null : await lineSpelling(wiktionaryWord, language, definitions, translation, opensLine(lyricsLine, wiktionaryWord));
        if (cancelled) return;
        if (inLine?.spelling === 'lower') definitions = [...inLine.lower, ...definitions.filter((w) => !inLine.lower.some((d) => d.text === w.text))];
        setDefinitionSuggestions(definitions);
        return;
      }
      // A German word with its ending dropped, e.g. lieg for liege, suggests its full form's meanings
      {
        for (const candidate of await fullFormsFor(wiktionaryWord, language)) {
          const full = await getWiktionaryDefinitions(candidate, language);
          if (cancelled) return;
          if (full && full.length > 0) {
            setDefinitionSuggestions(full);
            return;
          }
        }
      }
      const existing = findExistingWord();
      // A saved word with no IPA and no meaning, e.g. a French word saved as German in a German and French
      // song, is moved to the song's language that has it; one with details of its own stays as it is
      const bare = !!existing && !existing.pronunciation?.trim() && !existing.definitions?.length &&
        !(existing.contexts ?? []).some((c) => c.definition?.trim() || c.ipa?.trim());
      if (languagePickedForRef.current === displayWord || (existing && !bare) || (!existing && wordId)) return;
      const fromSongs = originalLanguages?.length
        ? originalLanguages
        : [...new Set((existing?.contexts ?? []).flatMap((c) => useStore.getState().songs.find((song) => song.id === c.songId)?.originalLanguages ?? []))];
      const songLanguages = fromSongs;
      const at = songLanguages.findIndex((songLanguage) => isSameLanguage(songLanguage, language));
      if (at < 0 && !existing) return;
      // A new word moves on to the song's next languages, a saved one to any of its other languages
      const candidates = existing
        ? songLanguages.filter((songLanguage) => !isSameLanguage(songLanguage, language))
        : songLanguages.slice(at + 1);
      for (const next of candidates) {
        const found = await getWiktionaryDefinitions(wiktionaryWord, next);
        if (cancelled) return;
        if (found && found.length > 0) {
          if (existing) relanguageRef.current = { id: existing.id, language: next };
          setLanguage(next);
          return;
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [wiktionaryWord, language, readsVi]);

  useEffect(() => {
    setSuggestionSynonyms(new Map());
    if (definitionSuggestions.length === 0) return;
    let cancelled = false;
    void findSynonyms(definitionSuggestions, setSuggestionSynonyms, () => cancelled, readsVi);
    return () => {
      cancelled = true;
    };
  }, [definitionSuggestions]);
  const shownSuggestions = useMemo(
    () => withSynonyms(definitionSuggestions, suggestionSynonyms, wiktionaryWord, readsVi),
    [definitionSuggestions, suggestionSynonyms, wiktionaryWord, readsVi]
  );

  // A translation with none of the meanings is matched by their synonyms too (LYR-561), looked up only then
  const knownMeanings = useMemo(
    () => [...wordSenses.flatMap((s) => (s.definition ? [{ text: s.definition, partOfSpeech: s.partOfSpeech }] : [])), ...definitionSuggestions],
    [wordSenses, definitionSuggestions]
  );
  const unmatchedTranslation = useMemo(
    () => knownMeanings.length > 0 && wordSenses.some((s) => !!s.translation && !findMeaningHighlight(s.translation, knownMeanings.map((m) => m.text))),
    [wordSenses, knownMeanings]
  );
  const meaningSynonyms = useSynonyms(knownMeanings, language, unmatchedTranslation);

  // Fill in empty definitions with the word's saved meaning that's in the line's translation (e.g. "truck" for
  // "trucks"), else the only suggestion, or the one that matches the translation. Each context is filled once per
  // set of suggestions, so a meaning cleared by hand stays empty when a context is added
  const senseIds = wordSenses.map((sense) => sense.uid).join();
  const filledRef = useRef<{ suggestions: WiktionaryDefinition[]; uids: Set<number> }>({ suggestions: [], uids: new Set() });
  useEffect(() => {
    if (filledRef.current.suggestions !== definitionSuggestions) filledRef.current = { suggestions: definitionSuggestions, uids: new Set() };
    const { uids } = filledRef.current;
    const picks = new Map<number, { definition: string; partOfSpeech?: WordSenseData['partOfSpeech'] }>();
    for (const sense of wordSenses) {
      if (!sense.definition && !uids.has(sense.uid)) {
        const saved = matchSavedMeaning(wordSenses, sense.translation);
        const definition = saved?.definition ?? pickDefinition(definitionSuggestions, sense.translation, meaningSynonyms);
        if (definition) picks.set(sense.uid, { definition, partOfSpeech: saved?.partOfSpeech });
      }
      if (sense.definition || picks.has(sense.uid)) uids.add(sense.uid);
    }
    if (!picks.size) return;
    picks.forEach(({ definition }) => setNote((current) => withAbbreviationNote(current, definition)));
    setWordSenses((prev) =>
      prev.map((sense) => {
        const pick = picks.get(sense.uid);
        if (!pick || sense.definition) return sense;
        return { ...sense, definition: pick.definition, partOfSpeech: pick.partOfSpeech ?? sense.partOfSpeech };
      })
    );
  }, [definitionSuggestions, senseIds, meaningSynonyms]);

  const savedWord = findExistingWord();
  // Looking up a saved word sets its base form when Wiktionary is sure of it; with nothing unsaved, the form is
  // filled in again so the base's cards show
  useEffect(() => {
    if (!savedWord) return;
    const clean = nothingUnsavedRef.current;
    const { id } = savedWord;
    let current = true;
    const refill = () => {
      if (!current || !clean || !nothingUnsavedRef.current || leftCleanRef.current) return;
      filledLookupRef.current = undefined;
      setRefillCount((count) => count + 1);
    };
    void autoSetBaseForm(id).then((set) => {
      if (!set) return;
      refill();
      // A base saved just now gets its meaning a moment later (LYR-500)
      void baseFormFilled(id).then(refill);
    });
    return () => {
      current = false;
    };
  }, [savedWord?.id, savedWord?.language]);

  // A word not saved yet shows the base form it gets once it's saved
  const [pendingBase, setPendingBase] = useState<{ word: string; language: string; base: string }>();
  useEffect(() => {
    if (!displayWord || !language || savedWord || isBaseFormSkipped(displayWord, language)) return;
    let cancelled = false;
    void findBaseForm(displayWord, language, () => !cancelled).then((base) => {
      if (!cancelled && base) setPendingBase({ word: displayWord, language, base });
    });
    return () => {
      cancelled = true;
    };
  }, [displayWord, language, savedWord?.id]);
  const shownBase = !savedWord && pendingBase?.word === displayWord && pendingBase?.language === language ? pendingBase.base : undefined;

  const wiktionaryPronunciation = useWiktionaryPronunciation(wiktionaryWord, language, {
    // The saved recordings are for the saved word's language
    savedAudio: savedWord && isSameLanguage(savedWord.language, language) ? savedWord.audio : undefined,
    // The Wiktionary tab reads the IPA itself, except Portuguese, whose Brazilian and European IPA come from the page,
    // and on web, where the iframe can't be read
    // and the language's own Wiktionary, which isn't read
    // A saved word without IPA may get it from the language's own Wiktionary
    needsIpa: isPortuguese || isWebApp || !!nativeUrl || (!!savedWord && !savedWord.pronunciation?.trim()),
  });
  const pronunciationAudio = wiktionaryPronunciation.audio;

  const entryCheckedWordRef = useRef<string | undefined>(undefined);
  // The Explain in Google query; the source effect keeps it instead of the define search when it reruns
  // because the Google tab just became the source (otherwise the first press shows the define search)
  const explainUrlRef = useRef('');

  // Choosing another language scrolls the open Wiktionary page to that language's section
  useEffect(() => {
    if (!wiktionaryWord) return;
    const pageUrl = wiktionaryPageUrl(wiktionaryWord, language);
    // A split page (e.g. "i") moves to the half that has the new language
    const wordPages = wiktionaryPagePaths(wiktionaryWord).map((path) => wiktionaryUrlForPath(path));
    setCurrentUrl((url) => (wordPages.includes(url.split('#')[0]) ? `${pageUrl}#${wiktionarySectionId(language)}` : url));
  }, [language]);

  // A word whose page lacks the language (a missing page is handled when the word is first opened)
  useEffect(() => {
    if (!wiktionaryWord || !language || isNumberWord(wiktionaryWord)) return;
    let cancelled = false;
    void findNativeWiktionaryPage(wiktionaryWord, language).then((url) => {
      if (!cancelled && url) setNativePage({ key: nativeKey, url });
    });
    return () => {
      cancelled = true;
    };
  }, [wiktionaryWord, language, readsVi]);

  // Moves an open Wiktionary tab to the language's own Wiktionary, and back for a language that has an entry
  const shownNativeRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const previous = shownNativeRef.current;
    shownNativeRef.current = nativeUrl;
    if (lookupSource !== 'wiktionary' || !wiktionaryWord) return;
    if (nativeUrl) setCurrentUrl(nativeUrl);
    else if (previous) setCurrentUrl(`${wiktionaryPageUrl(wiktionaryWord, language)}#${wiktionarySectionId(language)}`);
  }, [nativeUrl]);

  useEffect(() => {
    if (!displayWord) return;
    let cancelled = false;

    const open = (source: 'google' | 'wiktionary') => {
      const url = source === 'google'
        ? (explainUrlRef.current ? explainUrlRef.current : isNumberWord(displayWord) ? googleNumberUrl(displayWord, languageRef.current)
          : ipaSearchRef.current ? googleIpaUrl(displayWord, languageRef.current) : googleDefineUrl(displayWord, languageRef.current))
        : nativeUrlRef.current ?? `${wiktionaryPageUrl(wiktionaryWord!, languageRef.current)}#${wiktionarySectionId(languageRef.current)}`;
      typedAddressRef.current = false;
      setCurrentUrl(url);
      setScrapedIpaResults([]);
    };

    // Start each new word on Wiktionary when it has an entry, otherwise on Google; tapping a tab still switches
    if (entryCheckedWordRef.current !== displayWord) {
      entryCheckedWordRef.current = displayWord;
      explainUrlRef.current = '';
      ipaSearchRef.current = false;
      setIpaSearch(false);
      if (isNumberWord(displayWord)) {
        if (lookupSource === 'google') open('google');
        else setLookupSource('google');
        return () => {
          cancelled = true;
        };
      }
      setLoading(true);
      const lowercase = displayWord.toLowerCase();
      hasWiktionaryEntry(displayWord).then(async (exists) => {
        // A capitalized word (e.g. first in a line) whose page only exists in lowercase becomes the lowercase word
        if (exists === false && lowercase !== displayWord && (await hasWiktionaryEntry(lowercase))) {
          if (!cancelled) setDisplayWord(lowercase);
          return;
        }
        // A shortened word without its own page (e.g. "hab'n") shows its full form's page (e.g. "haben")
        if (exists === false) {
          const expanded = getGermanExpandedForm(displayWord, languageRef.current);
          // A German word with its ending dropped and no apostrophe, e.g. lieg, shows its full form's page (liege)
          const dropped = !expanded ? await fullFormsFor(displayWord, languageRef.current) : [];
          const candidates = expanded ? [...new Set([expanded.toLowerCase(), expanded])] : dropped;
          for (const candidate of candidates) {
            if (await hasWiktionaryEntry(candidate)) {
              if (!cancelled) {
                setWiktionaryRedirect({ from: displayWord, to: candidate });
                setLookupSource('wiktionary');
              }
              return;
            }
          }
        }
        // A simplified Chinese word's page only points to its traditional form (财 -> 財), so open that page
        if (exists) {
          const traditional = await getChineseSeeTarget(displayWord, languageRef.current);
          if (traditional && traditional !== displayWord && (await hasWiktionaryEntry(traditional))) {
            if (!cancelled) {
              setWiktionaryRedirect({ from: displayWord, to: traditional });
              setLookupSource('wiktionary');
            }
            return;
          }
        }
        // Vietnamese Wiktionary comes first for a language learned from it. With no English page at all, the language's own Wiktionary comes before Google
        const readsViNow = readsVietnamese(languageRef.current);
        const native = exists === false || readsViNow ? await findNativeWiktionaryPage(displayWord, languageRef.current) : null;
        if (cancelled) return;
        if (native) {
          nativeUrlRef.current = native;
          setNativePage({ key: `${displayWord}|${languageRef.current}|${readsViNow}`, url: native });
        }
        const source = exists === false && !native ? 'google' : 'wiktionary';
        if (source === lookupSource) {
          open(source);
        } else {
          setLookupSource(source);
        }
      });
    } else {
      open(lookupSource);
    }

    return () => {
      cancelled = true;
    };
  }, [displayWord, wiktionaryWord, lookupSource]);

  // What Back does on the page shown now (set below)
  const cancelRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (Platform.OS === 'web' || embedded) {
      return;
    }

    const backHandler = appBack.addEventListener('hardwareBackPress', () => {
      if (!focusedRef.current) return false;
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      // Back first takes the browser down to the details; its own arrow goes back a page
      if (sheetUp) {
        setSheetUp(false);
        return true;
      }

      // The latest one: this listener stays from an earlier word, whose way back is not this one's
      cancelRef.current();
      return true;
    });

    return () => {
      backHandler.remove();
    };
  }, [menuOpen, sheetUp, embedded]);

  // `at` is where a definition was picked in the line's translation, `partOfSpeech` the type a typed one keeps
  const updateWordSense = (index: number, field: keyof WordSenseData, value: string | number | boolean, at?: number, partOfSpeech?: WordSenseData['partOfSpeech'], highlight?: WordSenseData['highlight'] | null) => {
    cardAnchor.keep();
    setUndoData(null);
    if (field === 'definition') setNote((current) => withAbbreviationNote(current, String(value)));
    setWordSenses(prev => prev.map((b, i) => {
      if (i !== index) return b;
      if (field !== 'definition') return { ...b, [field]: value };
      const definition = String(value);
      // Picked again in the translation, or typed: the words picked before then stay highlighted
      const onlyCase = definition.toLowerCase() === b.definition.toLowerCase();
      const place = placeAfterChange(b, definition, at, highlight);
      // Another definition can be another type of word, found again when saving
      return definition !== b.definition
        ? { ...b, definition, ...place, partOfSpeech: partOfSpeech ?? (onlyCase ? b.partOfSpeech : undefined) }
        : { ...b, ...place };
    }));
  };

  const addWordSense = () => {
    setUndoData(null);
    // The hidden empty context is the one the button shows, rather than a second empty one
    setWordSenses(prev => prev.some(isHiddenBlank)
      ? prev.map(b => (isHiddenBlank(b) ? { ...b, blank: false } : b))
      : [...prev, { uid: mkUid(), context: '', emoji: '', ipa: '', definition: '', songId, songName, occurrence: 1, isNew: true }]);
  };

  // A meaning picked with "+ Use" on the Wiktionary page goes in the first context without one, else a new context
  const takeWiktionaryDefinition = (definition: string) => {
    setUndoData(null);
    // Seen there once the browser is down again
    setTab('meanings');
    setNote((current) => withAbbreviationNote(current, definition));
    setWordSenses(prev => {
      const index = prev.findIndex(b => !b.definition.trim());
      if (index >= 0) {
        return prev.map((b, i) => (i === index ? { ...b, definition, definitionAt: undefined, partOfSpeech: undefined } : b));
      }
      return [...prev, { uid: mkUid(), context: '', emoji: '', ipa: '', definition, songId, songName, occurrence: 1, isNew: true }];
    });
  };

  const removeWordSense = (index: number) => {
    cardAnchor.keep();
    setUndoData({ block: wordSenses[index], index });
    setWordSenses(prev => prev.filter((_, i) => i !== index));
  };

  const undoRemoveWordSense = () => {
    cardAnchor.keep();
    if (undoData) {
      setWordSenses(prev => {
        const newBlocks = [...prev];
        newBlocks.splice(undoData.index, 0, undoData.block);
        return newBlocks;
      });
      setUndoData(null);
    }
  };

  const handleSave = async () => {
    if (!displayWord) return;

    const toContext = (b: WordSenseData): WordContext => ({
        context: b.context,
        emoji: b.emoji || undefined,
        ipa: b.ipa || undefined,
        definition: b.definition || undefined,
        songId: b.songId,
        songName: b.songName,
        bookId: b.bookId,
        bookTitle: b.bookTitle,
        bookAt: b.bookAt,
        fromSong: b.fromSong ?? false,
        occurrence: b.occurrence || 1,
        translation: b.translation || undefined,
        ...placeToSave(b),
        hideAbove: b.hideAbove && b.definition ? true : undefined,
        partOfSpeech: b.definition
          ? b.partOfSpeech ?? findPartOfSpeech(b.definition, shownSuggestions)
          : undefined,
    });
    const filled = (b: WordSenseData) => !!(b.context || b.emoji || b.ipa || b.definition);
    const contexts = wordSenses.filter((b) => filled(b) && !b.ownerId).map(toContext);
    // The line's only meaning changed for another: the old one stays saved beside it (LYR-455)
    const was = findExistingWord();
    const changed = was && keptMeaning(was, contexts);
    if (changed) contexts.push({ ...changed.kept, fromSong: false, occurrence: 1 });

    // The spinner is drawn before the save's work starts: the saved word redraws every screen that shows words
    setIsSaving(true);
    perfMark('save word tapped');
    // The base form's copy of a meaning changed on this word's line changes with it
    const followedSenses = followLineMeanings(findExistingWord()?.contexts ?? [], wordSenses);
    const senses: WordSenseData[] = changed ? [...followedSenses, { uid: mkUid(), emoji: '', ipa: '', songId: undefined, songName: undefined, occurrence: 1, ...changed.kept, definition: changed.kept.definition }] : followedSenses;
    const followed = !!changed || followedSenses.some((b, i) => b !== wordSenses[i]);
    if (followed) setWordSenses(senses);
    const savedKey = followed
      ? saveSnapshotKey({ language, pronunciation, pronunciationPT: isPortuguese ? pronunciationPT : '', note, senses })
      : formKey;
    formResetRef.current = false;
    await afterPaint(() => {});
    // Every change is made in memory in this one go, so the screens are drawn once; the writes to storage
    // (each waits a moment and turns every saved word into text) are left to finish on their own and come
    // to one write, not one after another for the word, its forms, its note and its base form (LYR-270)
    const writes: Promise<unknown>[] = [];
    try {
      perfTime('save word', () => {
        const moved = relanguageRef.current;
        relanguageRef.current = null;
        if (moved && isSameLanguage(moved.language, language)) writes.push(updateWordEntry(moved.id, { language }));
        writes.push(addOrUpdateWord(
          // The level follows the skills, set on the Skills card, so a saved word keeps the one it has
          displayWord, language, pronunciation, contexts,
          findExistingWord()?.masteryLevel ?? (makeKnownListChecker(useStore.getState().knownLists)(displayWord, language) ? 'Known' : masteryLevel),
          wiktionaryPronunciation.loaded ? pronunciationAudio : undefined,
          isPortuguese ? pronunciationPT : undefined
        ));
        // Cards that belong to the base or another form are saved back on that word
        const owners = new Set(senses.map((b) => b.ownerId).filter((id): id is string => !!id));
        const savedNow = findExistingWord();
        const mates = savedNow ? groupMates(useStore.getState().words, savedNow) : [];
        for (const mate of mates) {
          // A base set just now isn't in the form, so its contexts are left alone
          if (!owners.has(mate.id) && (!loadedMatesRef.current.has(mate.id) || !mate.contexts.length)) continue;
          const kept = senses.filter((b) => filled(b) && b.ownerId === mate.id).map(toContext);
          if (JSON.stringify(kept) !== JSON.stringify(mate.contexts)) writes.push(updateWordEntry(mate.id, { contexts: kept }));
        }
        // The note is kept apart from what addOrUpdateWord merges
        const saved = findSavedWord(useStore.getState().words, displayWord, language);
        if (saved && changed) writes.push(updateWordEntry(saved.id, { senses: changed.senses }));
        if (saved && (saved.note ?? '') !== note.trim()) writes.push(updateWordEntry(saved.id, { note: note.trim() || undefined }));
        // Its base form turned down before saving stays off
        if (saved && !saved.baseId && isBaseFormSkipped(saved.word, saved.language)) writes.push(updateWordEntry(saved.id, { noAutoBase: true }));
        else if (saved) void afterPaint(() => autoSetBaseForm(saved.id));
        if (!formResetRef.current) setSavedSnapshot(savedKey);
      });
    } finally {
      setIsSaving(false);
      perfMarkPainted('save word shown');
    }
    void Promise.all(writes).catch((e) => console.error('Failed to save word', e));
  };

  // The page about to open shows the card at this place on screen
  const openOnto = (params: LookupParams, anchor: CardAnchor) => {
    const key = lookupKeyOf(params);
    anchorRef.current = { key };
    cardAnchor.aim(key, anchor);
  };

  // A word of a context's line looks up in this page's place, in that line's song. No level is added:
  // back and the back arrow still close Word Details, to where it was first opened from
  const openLineWord = (tapped: string, tappedOccurrence: number, block: WordSenseData) => {
    const blockSong = block.songId ? useStore.getState().songs.find((song) => song.id === block.songId) : undefined;
    const saved = findSavedWord(useStore.getState().words, tapped, language);
    const params: LookupParams = {
      word: tapped,
      wordId: saved?.id,
      songId: block.songId ?? songId,
      songName: blockSong?.songName ?? block.songName ?? songName,
      artistName: blockSong?.artistName ?? artistName,
      lyricsLine: block.context,
      translationLine: block.translation,
      originalLanguages: blockSong?.originalLanguages ?? [language],
      source: block.songId || songId || block.bookId ? 'Learn' : source,
      ...(block.bookId ? { bookId: block.bookId, bookTitle: block.bookTitle, bookAt: block.bookAt } : {}),
      occurrence: tappedOccurrence,
      openedFrom: route.params?.openedFrom ?? { source, songId, bookId },
    };
    // The line's card stays where it is on screen (LYR-259)
    cardAnchor.measure(block.uid, (offset) => {
      if (offset !== undefined) {
        openOnto(params, { context: block.context, songId: block.songId ?? songId, bookId: block.bookId, offset, occurrence: tappedOccurrence });
      }
      openWordDetails(params, { navigation });
    });
  };

  const handleCancel = () => {
    const opened = route.params?.openedFrom ?? { source, songId, bookId };
    const openedOn = lookupReturnTo(route.params);
    if (openedOn) {
      // Merged, so the screen keeps what it showed
      navigation.navigate({ name: openedOn, merge: true });
    } else if (opened.source === 'Words') {
      navigation.navigate('Words');
    } else if (opened.source === 'Learn' && opened.bookId && closesIntoPeek(navigation.getState?.(), opened.bookId, route.params)) {
      // Opened during a look from a saved context: back to that page, not the reading place
      navigation.navigate({ name: 'Read', params: { bookId: opened.bookId }, merge: true });
    } else if (opened.source === 'Learn' && opened.bookId && isSnippetBookId(opened.bookId)) {
      // Merged, so a snippet opened from its song still goes back there (LYR-488)
      navigation.navigate({ name: 'Read', params: { bookId: opened.bookId }, merge: true });
    } else if (opened.source === 'Learn' && opened.bookId) {
      navigation.navigate('Read', { bookId: opened.bookId });
    } else if (opened.source === 'Learn' && opened.songId) {
      navigation.navigate('Learn', { songId: opened.songId });
    } else {
      navigation.goBack();
    }
  };
  cancelRef.current = handleCancel;

  // The dialog closes and the page goes back on the tap; the word is taken out of the lists right after
  // that frame, and its writes don't hold anything up (they waited up to three saves in a row, LYR-159)
  const handleDelete = () => {
    const existing = findExistingWord();
    setShowDeleteConfirm(false);
    handleCancel();
    if (existing) {
      void afterPaint(() => deleteWord(existing.id)).catch((e) => console.error('Failed to delete word', e));
    }
  };

  const switchToGoogle = () => {
    explainUrlRef.current = '';
    setIpaSearch(false);
    setLookupSource('google');
  };

  const switchToWiktionary = () => {
    explainUrlRef.current = '';
    setIpaSearch(false);
    setLookupSource('wiktionary');
  };

  // Asks Google's AI what the word means in a context's line: a new browser tab on web, this screen's Google tab on mobile
  const explainInGoogle = (line: string) => {
    if (!displayWord) return;
    ipaSearchRef.current = false;
    setIpaSearch(false);
    setScrapedIpaResults([]);
    if (isWebApp && typeof window !== 'undefined') {
      window.open(explainInGoogleTabUrl(displayWord, language, line), '_blank', 'noopener');
      return;
    }
    const url = explainInGoogleFrameUrl(displayWord, language, line);
    explainUrlRef.current = url;
    setLookupSource('google');
    setCurrentUrl(url);
    setSheetUp(true);
  };

  const searchGoogleForIpa = () => {
    if (!displayWord) return;
    setIpaSearchGaveUp(false);
    explainUrlRef.current = '';
    ipaSearchRef.current = true;
    setIpaSearch(true);
    setScrapedIpaResults([]);
    setLookupSource('google');
    setCurrentUrl(googleIpaUrl(displayWord, language));
    if (isWebApp && typeof window !== 'undefined') {
      const tabUrl = googleIpaTabUrl(googleIpaQuery(displayWord, language));
      // With the extension installed Google is read in a background tab and the IPA comes back by itself;
      // without it, Google opens in a new tab and the IPA comes back by copying it there
      setExtensionSearching(true);
      setPasteHint('');
      const word = displayWord;
      lookupIpaViaExtension(tabUrl).then((results) => {
        if (word !== displayWordRef.current) return;
        setExtensionSearching(false);
        if (results === null) {
          window.open(tabUrl, '_blank', 'noopener');
          return;
        }
        setViaExtension(true);
        if (results.length > 0) {
          setScrapedIpaResults(results);
          setPronunciation((current) => current || results[0]);
        } else {
          setPasteHint('Google had no IPA for this word.');
        }
      });
    }
  };
  const [extensionSearching, setExtensionSearching] = useState(false);
  const [viaExtension, setViaExtension] = useState(false);
  const displayWordRef = useRef(displayWord);
  displayWordRef.current = displayWord;

  // Web: IPA copied from the Google tab, as chips, filling an empty pronunciation with the first
  const takeCopiedIpa = useCallback((text: string, bare: boolean) => {
    const results = ipaFromCopiedText(text, bare);
    if (results.length === 0) return false;
    lastCopiedIpaText = text;
    setScrapedIpaResults(results);
    setPronunciation((current) => current || results[0]);
    return true;
  }, []);

  const [pasteHint, setPasteHint] = useState('');
  const webIpaPaste = isWebApp && ipaSearch && lookupSource === 'google' && !isPortuguese && !extensionSearching && !viaExtension;
  useEffect(() => {
    if (!webIpaPaste || typeof window === 'undefined') return;
    // Coming back from the Google tab reads what was copied there (Chrome asks once to allow it;
    // Firefox doesn't allow it, so Ctrl+V does it there)
    const onFocus = () => {
      navigator.clipboard?.readText?.()
        .then((text) => {
          if (text && text !== lastCopiedIpaText) takeCopiedIpa(text, false);
        })
        .catch(() => {});
    };
    // Ctrl+V anywhere but a text field
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const text = event.clipboardData?.getData('text') ?? '';
      if (takeCopiedIpa(text, true)) {
        event.preventDefault();
        setPasteHint('');
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('paste', onPaste);
    };
  }, [webIpaPaste, takeCopiedIpa]);

  const handleWebViewGoBack = () => {
    if (canGoBackInWebView && webViewRef.current) {
      webViewRef.current.goBack();
    }
  };

  // A guess for a word the page has no IPA for, e.g. fang's /faŋ/ from fangen /ˈfaŋən/
  const derivedIpa = wiktionaryPronunciation.derivedFrom && !cardIpa ? wiktionaryPronunciation.ipa : [];
  const searchingGoogleIpa = !isWebApp && ipaSearch && lookupSource === 'google' && !ipaSearchGaveUp
    && scrapedIpaResults.length === 0 && !pronunciation.trim();
  useEffect(() => {
    if (!searchingGoogleIpa) return;
    const timer = setTimeout(() => setIpaSearchGaveUp(true), 25000);
    return () => clearTimeout(timer);
  }, [searchingGoogleIpa]);
  const pageIpa = lookupPageIpa({
    scraped: scrapedIpaResults,
    pageShown: (lookupSource === 'wiktionary' && !nativeUrl) || ipaSearch || numberWord,
    api: wiktionaryPronunciation,
    // The language's own Wiktionary isn't read off the tab, so the IPA comes from its API there too
    isWeb: isWebApp || !!nativeUrl,
  });
  // On web the API's IPA stands in for the page's, so it fills an empty pronunciation the same way
  const firstWebIpa = (isWebApp || !!nativeUrl || wiktionaryPronunciation.native) && !isPortuguese && !cardIpa ? pageIpa[0] : undefined;
  useEffect(() => {
    if (firstWebIpa) setPronunciation((current) => current || firstWebIpa);
  }, [firstWebIpa]);
  const ipaOptions = isPortuguese ? [] : cardIpa ?? (pageIpa.length > 0 ? pageIpa : derivedIpa);
  // Wiktionary's IPA tagged Brazil and Portugal fills in the two empty boxes and is offered for adding
  const regionalIpa = isPortuguese ? wiktionaryPronunciation.regional : undefined;
  const firstBrIpa = regionalIpa?.br[0];
  const firstPtIpa = regionalIpa?.pt[0];
  useEffect(() => {
    if (firstBrIpa) setPronunciation((current) => current || firstBrIpa);
  }, [firstBrIpa]);
  useEffect(() => {
    if (firstPtIpa) setPronunciationPT((current) => current || firstPtIpa);
  }, [firstPtIpa]);
  // Fill in an empty pronunciation with the guess, as the page's own IPA would be
  const firstDerivedIpa = derivedIpa[0];
  useEffect(() => {
    if (firstDerivedIpa) setPronunciation((current) => current || firstDerivedIpa);
  }, [firstDerivedIpa]);

  // Wiktionary has no IPA for the word in this language, so Google can be asked instead
  // (or only a guess at it)
  const wiktionaryHasNoIpa = !cardIpa && wiktionaryPronunciation.loaded
    && (wiktionaryPronunciation.ipa.length === 0 || !!wiktionaryPronunciation.derivedFrom)
    && !(lookupSource === 'wiktionary' && scrapedIpaResults.length > 0);

  // A context without its own IPA shows the word's first one
  const wordIpas = useMemo(() => splitIpas(pronunciation), [pronunciation]);
  const ipaPlaceholder = wordIpas[0]
    ? (/[/[\]]/.test(wordIpas[0]) ? wordIpas[0] : `/${wordIpas[0]}/`)
    : 'IPA';

  const existingWord = findExistingWord();
  // On the known list (e.g. from a vocabulary test) though not saved: shown at 100%, and saved at 100% on every skill
  const knownLists = useStore((s) => s.knownLists);
  const listedKnown = !existingWord && !!displayWord && makeKnownListChecker(knownLists)(displayWord, language);

  // A word not saved yet shows its Skills too: setting one saves it first, then sets what was picked
  const skillsEntry = existingWord ?? (displayWord
    ? unsavedSkillEntry(displayWord, language, wiktionaryPronunciation.loaded ? pronunciationAudio : undefined, listedKnown)
    : undefined);
  const saveAndSet = async <T,>(set: (id: string) => Promise<T>): Promise<T | undefined> => {
    if (!existingWord) await handleSave();
    const entry = existingWord ?? findSavedWord(useStore.getState().words, displayWord, language);
    return entry ? set(entry.id) : undefined;
  };

  // Meanings section: the meanings the contexts use and Wiktionary's other ones
  // Looked for once the details are drawn: a common word is in many lines of many songs
  const unsavedContexts = useUnsavedContexts(detailsDrawn ? existingWord?.word ?? (displayWord || undefined) : undefined, existingWord?.language ?? language, wordSenses, definitionSuggestions, tab !== 'meanings');
  const meaningPills = useMemo(
    // Only the contexts that have a card: a base form's hidden meaning isn't counted
    () => wordMeanings(wordSenses.filter((b) => !isHiddenBare(b, wordSenses)), shownSuggestions, unsavedContexts),
    [wordSenses, shownSuggestions, unsavedContexts]
  );
  const openContext = useOpenContext(wordSenses, cardAnchor.openUid, !(source === 'Words' && !songId), (uid) => cardAnchor.showTop(uid, detailsEnd));
  // Wiktionary's meanings show once: in the open card, else up in the Meanings section (LYR-629)
  const meaningList = suggestionList(openContext.uid !== undefined, openContext.hasCards);
  const hasMeanings = meaningPills.saved.length > 0 || (meaningList !== 'hidden' && meaningPills.suggested.length > 0);
  // Each saved meaning's Meaning bar, from the word or the base or form holding its cards (LYR-424)
  const bars = useMemo(
    () =>
      existingWord
        ? formMeaningBars([existingWord, ...groupMates(words, existingWord)], (w) => wordSenses.filter((b) => (b.ownerId ?? existingWord.id) === w.id))
        : {},
    [existingWord, words, wordSenses]
  );
  const settingMeaningRef = useRef(false);
  // A tapped bar sets that meaning's Meaning, saving the word first when it doesn't hold the meaning yet
  const setMeaning = async (key: string, value: SkillSetting) => {
    if (settingMeaningRef.current) return undefined;
    settingMeaningRef.current = true;
    try {
      let id = bars[key]?.id;
      if (!id) {
        await handleSave();
        // Looked up again from the saved words: never set a meaning on a word that doesn't hold it
        const { words: now } = useStore.getState();
        const saved = existingWord ? now.find((w) => w.id === existingWord.id) : findSavedWord(now, displayWord, language);
        id = saved && meaningBars([saved, ...groupMates(now, saved)])[key]?.id;
      }
      return id ? await setWordSkill(id, 'meaning', value, key) : undefined;
    } finally {
      settingMeaningRef.current = false;
    }
  };
  // A saved meaning outlines its contexts; a Wiktionary one, the unsaved sentence that uses it
  const [highlightedMeaning, setHighlightedMeaning] = useState<string | undefined>();
  // A meaning nothing uses anymore (edited away, removed, saved) stops highlighting
  const shownMeaning = meaningPills.saved.some((m) => m.key === highlightedMeaning) ? highlightedMeaning : undefined;
  const highlightedUnsaved = meaningList === 'hidden' ? undefined : meaningPills.suggested.find((m) => m.key === highlightedMeaning)?.unsavedKey;
  const unsavedCardRefs = useRef(new Map<string, View>());
  const selectMeaning = (key: string | undefined) => {
    setHighlightedMeaning(key);
    const unsavedKey = meaningPills.suggested.find((m) => m.key === key)?.unsavedKey;
    const card = unsavedKey ? unsavedCardRefs.current.get(unsavedKey) : undefined;
    if (!card || !scrollContentRef.current) return;
    card.measureLayout(scrollContentRef.current, (_x, y) =>
      scrollViewRef.current?.scrollTo({ y: Math.max(0, y + cardAnchor.spacer() - 80), animated: true })
    );
  };

  // The score pill opens the word's Skills (LYR-298)
  const showSkills = () => {
    setSheetUp(false);
    setTab('skills');
  };

  // A quiz type tapped in the Skills table, asked once with this word as practice
  const isWide = useIsWide();
  const sidebarWidth = useSidebarWidth(sidebarWidthOf);
  const sidebarTransition = useSidebarTransition('padding-left');
  const [preview, setPreview] = useState<ReviewItem[] | null>(null);
  const [previewNote, setPreviewNote] = useState<string | null>(null);
  const previewType = (typeId: string) => {
    if (!existingWord) return;
    const item = buildPreviewItem(typeId, existingWord, words, useStore.getState().songs);
    setPreviewNote(item ? null : 'This word can\'t be asked that way yet: it needs a line, a recording or more saved words to pick from');
    if (item) setPreview([item]);
  };
  const closePreview = useCallback(() => setPreview(null), []);

  // iPhone: the tabs are Liquid Glass over the details' end, with Save beside them, and stay there over the page (LYR-566).
  // Android: the same in a solid bar, which the page ends above
  const sourceGlass = !!OVER_TEXT_BARS && !isWide && !embedded;
  const solidBar = OVER_TEXT_BARS === 'solid';
  const barSpace = sourceBarSpace(solidBar, insets.bottom);
  // Typing in the page, the buttons would ride up on the keyboard: they're gone until it closes (LYR-604)
  const keyboardUp = useKeyboardUp();
  const barHidden = sheetUp && keyboardUp;
  const detailsEnd = (sourceGlass ? barSpace : SHEET_PEEK_HEIGHT) + 16;
  const pickSource = (source: WordSource) => {
    // Tapping a tab also pulls the browser up
    if (source === 'google') switchToGoogle();
    else switchToWiktionary();
    setSheetUp(true);
  };
  const sourceTabs = (
    <View style={styles.sourceSelector} accessibilityRole="tablist">
      {sheetUp && (
        <TouchableOpacity
          onPress={() => setSheetUp(false)}
          style={styles.sheetDownButton}
          accessibilityRole="button"
          accessibilityLabel="Back to the Word Editor"
        >
          <Ionicons name="chevron-down" size={22} color={Colors.text} />
        </TouchableOpacity>
      )}
      <View style={{ flex: 1 }}>
        <TabSwitch
          fill
          selected={lookupSource as WordSource}
          onSelect={pickSource}
          options={SOURCE_TABS}
        />
      </View>
    </View>
  );

  const shownUrl = pageUrl || currentUrl;
  const loadTypedAddress = () => {
    const url = loadableAddress(addressText ?? '');
    setAddressText(null);
    if (!url || shownAddress(url) === shownAddress(shownUrl)) return;
    typedAddressRef.current = true;
    loadUrl(url);
  };

  const openInWebTab = () => {
    setMenuOpen(false);
    if (!shownUrl) return;
    if (isWebApp && typeof window !== 'undefined') {
      window.open(shownUrl.replace('igu=1&', ''), '_blank', 'noopener');
      // The page now has its own tab: the frame returns to the one before, if it has one
      if (canGoBackInWebView) handleWebViewGoBack();
      return;
    }
    setWebUrl(shownUrl);
    navigation.navigate('Web');
  };

  const browser = (
    <View style={styles.webViewContainer}>
      <View style={styles.webViewHeader}>
        {canGoBackInWebView && (
          <TouchableOpacity
            onPress={handleWebViewGoBack}
            style={styles.webViewBackButton}
            accessibilityRole="button"
            accessibilityLabel="Previous page"
          >
            <Ionicons name="arrow-back" size={20} color={Colors.primary} />
          </TouchableOpacity>
        )}
        {addressText === null ? (
          <BrowserTitle
            url={shownUrl}
            title={pageTitle}
            onEdit={() => setAddressText(shownAddress(shownUrl))}
            textStyle={styles.webViewTitle}
          />
        ) : (
          <TextInput
            style={styles.addressInput}
            value={addressText}
            onChangeText={setAddressText}
            onSubmitEditing={loadTypedAddress}
            onBlur={() => setAddressText(null)}
            accessibilityLabel="Page address"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            selectTextOnFocus
            autoFocus
          />
        )}
      </View>

      {frameBlocked && (
        <View style={styles.blockedBar}>
          <Text style={styles.blockedText}>Page not showing?</Text>
          <TouchableOpacity onPress={openInWebTab} style={styles.blockedButton} accessibilityRole="button">
            <Ionicons name="open-outline" size={16} color={Colors.primary} />
            <Text style={styles.blockedButtonText}>Open in new tab</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.webViewWrapper}>
        {currentUrl ? (
          <WebView
            {...sidewaysTouch}
            key={reloadKey}
            ref={webViewRef}
            source={{ uri: currentUrl }}
            style={styles.webview}
            // The page runs behind the glass tabs, and its end can still be scrolled clear of them
            {...(sourceGlass && !solidBar && { contentInset: { top: 0, left: 0, right: 0, bottom: barHidden ? 0 : barSpace + 8 } })}
            onNavigationStateChange={(navState) => {
              setPageTitle(navState.title ?? '');
              setCanGoBackInWebView(navState.canGoBack);
              setPageUrl(navState.url ?? '');
              setFrameBlocked(false);
              if (navState.url) pageUrlRef.current = navState.url;

              if (lookupSource === 'wiktionary' && showsNativeWiktionary(navState.url ?? '', language) !== true && navState.url && webViewRef.current) {
                const url = navState.url;
                const isWiktionary = url.includes('wiktionary.org/wiki/');
                const hasLanguageAnchor = url.includes('#');

                if (isWiktionary && !hasLanguageAnchor && language) {
                  const newUrl = `${url}#${language}`;
                  setCurrentUrl(newUrl);
                }
              }
            }}
            {...(isWebApp && {
              onFrameUrl: (page: { url: string; title: string }) => {
                setPageUrl(page.url);
                setPageTitle(page.title);
                setFrameBlocked(false);
              },
              onFrameBlocked: (url: string) => {
                setPageUrl(url);
                setFrameBlocked(true);
              },
            })}
            onLoadStart={() => {
              setLoading(true);
              setScrapedIpaResults([]);
            }}
            onLoadEnd={() => {
              setLoading(false);
              if (lookupSource === 'wiktionary' && webViewRef.current) {
                // Night theme, the word's language only, and "+ Use" on each meaning
                webViewRef.current.injectJavaScript(focusWiktionaryJS(shownSectionId(pageUrlRef.current || currentUrl, language)));
                const shownFlag = flagFor(pageUrlRef.current || currentUrl);
                if (shownFlag) webViewRef.current.injectJavaScript(wiktionaryFlagJS(shownFlag));
              }
              if (typedAddressRef.current) return;
              if (lookupSource === 'wiktionary' && !nativeUrl && !cardIpa && webViewRef.current) {
                webViewRef.current.injectJavaScript(getScrapeIpaJS(language));
              } else if (lookupSource === 'google' && numberWord && webViewRef.current) {
                webViewRef.current.injectJavaScript(getScrapeGoogleNumberJS());
              } else if (lookupSource === 'google' && ipaSearchRef.current && webViewRef.current) {
                webViewRef.current.injectJavaScript(getScrapeGoogleIpaJS());
              }
            }}
            javaScriptEnabled
            injectedJavaScriptBeforeContentLoaded={wiktionaryNightJS}
            onMessage={handleWebViewMessage}
          />
        ) : null}
        {/* The web app can't add the button inside Wiktionary's page, so it sits over its top right corner */}
        {isWebApp && flag && currentUrl && lookupSource === 'wiktionary' ? (
          <TouchableOpacity
            onPress={toggleWiktionary}
            style={styles.flagButton}
            accessibilityRole="button"
            accessibilityLabel="Switch Wiktionary"
          >
            <Text style={styles.flagButtonText}>{flag}</Text>
          </TouchableOpacity>
        ) : null}
        {loading && (
          <View style={styles.loadingOverlay}>
            <TimedSpinner label="Word Editor look up" size="large" color={Colors.primary} />
          </View>
        )}
      </View>
    </View>
  );

  const copyWord = async () => {
    setMenuOpen(false);
    if (displayWord) await Clipboard.setStringAsync(displayWord);
  };

  // Beside the lyrics (landscape): German words can be split, and the header's actions sit in it as icons
  const ignoreKey = existingWord?.word ?? displayWord;
  const ignoreLang = existingWord?.language ?? language;
  // The line it was opened from tells an English one in German lyrics (LYR-641)
  const ignorePlace = { languages: originalLanguages, line: bookId ? undefined : lyricsLine };
  const isIgnoredNow = !!displayWord && isWordIgnored(ignoredWords, ignoreKey, ignoreLang, ignorePlace);
  const showSplit = embedded && !!displayWord && isGermanLanguage([language]) && !isIgnoredNow;
  const split = useCompoundSplit(displayWord ?? '', showSplit);
  const toggleIgnore = () => {
    setMenuOpen(false);
    // A word Learn just saved by selecting it goes along with ignoring it
    if (!isIgnoredNow) {
      void ignoreAndDropAutoSaved(ignoreKey, ignoreLang, existingWord, () => toggleIgnoredWord(ignoreKey, ignoreLang, ignorePlace), deleteWord);
    } else {
      void toggleIgnoredWord(ignoreKey, ignoreLang, ignorePlace);
    }
  };
  // The X lets go of the word in Learn or Words too, so its highlight in the lyrics and translation clears
  const closeEmbedded = () => useEmbeddedLookup.getState().dismiss();
  const actionCount = (showSplit ? 1 : 0) + (currentUrl ? 1 : 0) + 2 + (existingWord ? 1 : 0) + (placeSwitch ? 1 : 0);
  const actionsAsIcons = embedded && headerActionsFit(headerWidth, actionCount);
  // Only what has no icon is left for the menu: Keep IPA on an ignored word
  const hasOverflow = headerHasOverflow(actionsAsIcons, isIgnoredNow && !!displayWord);

  const nothingToSave = !hasChanges && !isNewWord;
  // With nothing to save the button is hidden (LYR-453); it keeps its label while it slides away
  const saveHidden = nothingToSave && !isSaving;
  const saveLabelRef = useRef('');
  if (!nothingToSave && !isSaving) saveLabelRef.current = saveButtonLabel(!!existingWord);
  // Web: Enter in a field presses Save (LYR-462). Caught on the way down, as a TextInput stops the key there
  const editorRef = useRef<any>(null);
  const saveOnEnterRef = useRef(() => {});
  saveOnEnterRef.current = () => {
    if (!nothingToSave && !isSaving) void handleSave();
  };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (!isSaveEnter(e, editorRef.current)) return;
      // After the field's own Enter has had its turn
      setTimeout(() => saveOnEnterRef.current(), 0);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // The speak sheet is open for this lookup only: another word closes it
  const sayOpen = sayFor === lookupKey && !!displayWord;
  const closeSay = useCallback(() => setSayFor(undefined), []);

  const scorePill = (
    <>
      <TouchableOpacity
        onPress={showSkills}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`${existingWord ? `Score ${wordScore(existingWord)}%` : listedKnown ? 'Score 100%' : 'New word'}. Go to Skills`}
      >
        <MasteryLevelBadge level={existingWord?.masteryLevel ?? (listedKnown ? 'Known' : undefined)} score={existingWord ? wordScore(existingWord) : listedKnown ? 100 : undefined} isNew={!existingWord && !listedKnown} />
      </TouchableOpacity>
      {/* The word's own level beside your score (LYR-490) */}
      {!!displayWord && <WordLevelPill word={displayWord} language={language} forms={savedWord?.forms} detail />}
    </>
  );
  const detailsLoading = (
    <View style={styles.detailsLoading} accessibilityLabel="Loading the Word Editor">
      <TimedSpinner label="Opening the Word Editor" size="large" color={Colors.primary} />
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, isWide && !embedded && { paddingLeft: sidebarWidth }, !embedded && sidebarTransition]}
      // On iOS the keyboard covers Save and the Wiktionary | Google tabs rather than pushing them up (LYR-562); only the
      // browser shrinks above it, for its page's fields, and the glass tabs over it are hidden (LYR-604). Android pans the window for the keyboard already, and 'height'
      // left a gap above the system nav once the tab bar was hidden
      behavior={Platform.OS === 'ios' && sheetUp ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      <SettleFirst settle={cardAnchor.settle} />
      <View ref={editorRef} style={styles.container}>
      <View
        style={[styles.header, { paddingTop: headerTop(insets.top) }]}
        onLayout={embedded ? (e) => setHeaderWidth(e.nativeEvent.layout.width) : undefined}
      >
        {/* Both sides grow alike, so the word is centred over the line under it (LYR-336); a long word takes their spare room */}
        <View style={styles.headerSide}>
          {embedded ? (
            <TouchableOpacity {...shortcut('Esc')} onPress={closeEmbedded} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={Colors.text} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity {...shortcut('Esc')} onPress={handleCancel} style={styles.backButton} accessibilityRole="button" accessibilityLabel="Back">
              <Ionicons name="arrow-back" size={24} color={Colors.text} />
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.headerTitleBox}>
          {embedded && !!displayWord ? (
            // A long word rolls to its end and back instead of "…" (LYR-178)
            <RollingText fadeColor={Colors.surface}>
              <Text style={[styles.headerTitle, styles.headerTitleInRow]}>{displayWord}</Text>
            </RollingText>
          ) : (
            <Text style={[styles.headerTitle, styles.headerTitleInRow]}>{displayWord}</Text>
          )}
        </View>
        <View style={[styles.headerSide, styles.headerActions]}>
          {placeSwitch && <WordDetailsPlaceSwitch />}
          {actionsAsIcons && (
            <>
              {showSplit && !split.editing && <HeaderIcon shortcutKey="⇧S" icon="cut-outline" label="Split compound word" onPress={split.start} />}
              {!!currentUrl && <HeaderIcon shortcutKey="⇧O" icon="open-outline" label={isWebApp ? 'Open in new tab' : 'Open in Web tab'} onPress={openInWebTab} />}
              <HeaderIcon shortcutKey="⇧C" icon="copy-outline" label="Copy word" onPress={copyWord} />
              {!!displayWord && (
                <HeaderIcon shortcutKey="⇧X" icon={isIgnoredNow ? 'eye-outline' : 'eye-off-outline'} label={isIgnoredNow ? 'Unignore' : 'Ignore'} onPress={toggleIgnore} />
              )}
              {existingWord && (
                <View ref={trashRef} collapsable={false}>
                  <HeaderIcon shortcutKey="⇧U" icon="trash-outline" label="Unsave word" color={Colors.danger} onPress={() => askUnsave(trashRef)} />
                </View>
              )}
            </>
          )}
          {hasOverflow && (
            <TouchableOpacity
              ref={moreRef}
              {...(!actionsAsIcons && shortcutMenu(...[showSplit && !split.editing && '⇧S', !!currentUrl && '⇧O', '⇧C', !!displayWord && '⇧X', !!existingWord && '⇧U'].filter((k): k is string => !!k)))}
              onPress={() => setMenuOpen((open) => !open)}
              style={styles.backButton}
              accessibilityRole="button"
              accessibilityLabel="More actions"
            >
              <Ionicons name="ellipsis-vertical" size={22} color={Colors.text} />
            </TouchableOpacity>
          )}
        </View>
      </View>
      {!!displayWord && (
        <WordDetailsLine
          badge={scorePill}
          language={language}
          pronunciation={pronunciation}
          loading={wiktionaryPronunciation.pending || searchingGoogleIpa || extensionSearching}
          onOpenWord={() => {
            setSheetUp(false);
            setTab('word');
          }}
          audio={pronunciationAudio}
          wordId={savedWord?.id}
          speechText={wiktionaryPronunciation.pending ? undefined : displayWord}
          onSay={canAskSpeaking() ? () => setSayFor(lookupKey) : undefined}
        />
      )}
      {embedded && !!bookId && !!onListen && <ListenFromHere onPress={onListen} style={styles.listen} />}
      {embedded && showSplit && !split.editing && split.parts && (
        <Text style={styles.compoundParts}>{split.parts.map((part) => part.text).join(' · ')}</Text>
      )}
      {embedded && split.editing && displayWord ? <View style={styles.splitEditor}><CompoundSplitEditor word={displayWord} split={split} /></View> : null}

      <PullUpSheet
        expanded={sheetUp}
        onExpandedChange={setSheetUp}
        peekHeight={SHEET_PEEK_HEIGHT}
        top={sourceTabs}
        barRoom={sourceGlass && solidBar && !barHidden ? barSpace : 0}
        bar={sourceGlass && (
          <View style={[solidBar ? [styles.solidSourceBar, { paddingBottom: SOLID_SOURCE_PADDING + insets.bottom }] : { paddingBottom: glassSourceBottom(insets.bottom) }, barHidden && styles.sourceBarHidden]} pointerEvents={solidBar ? 'auto' : 'box-none'}>
            <GlassSourceBar
              options={SOURCE_TABS}
              open={sheetUp ? (lookupSource as WordSource) : null}
              onPick={pickSource}
              onClose={() => setSheetUp(false)}
              save={{ hidden: saveHidden || sheetUp, busy: isSaving, label: saveLabelRef.current || saveButtonLabel(!!existingWord), onPress: handleSave }}
            />
          </View>
        )}
        sheet={browser}
      >
      <View style={styles.content}>
      <View style={styles.tabs}>
        <TabSwitch
          underline
          selected={tab ?? 'meanings'}
          onSelect={setTab}
          options={WORD_TABS.map((t, i) => ({ ...t, shortcut: `⇧${i + 1}`, dot: t.key !== 'skills' && unsaved[t.key] }))}
        />
      </View>
      {/* Word and Skills start at their top for each word; only the open tab is built, the others once opened */}
      <View style={styles.panes} onLayout={tabSlide.onLayout}>
      <TabPane key={`word\u0001${lookupKey}`} {...tabSlide.pane(0)}>
        <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: detailsEnd }} keyboardShouldPersistTaps="handled" {...underKeyboard}>
        {!detailsDrawn ? detailsLoading : (
        <View style={styles.fieldSection}>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Language</Text>
            <LanguageSelect
              value={language}
              onValueChange={pickLanguage}
              placeholder="Select language"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Pronunciation</Text>
            {isPortuguese ? (
              <View style={styles.ipaColumns}>
                {([
                  { variant: 'br' as const, value: pronunciation, set: setPronunciation, options: regionalIpa?.br ?? [] },
                  { variant: 'pt' as const, value: pronunciationPT, set: setPronunciationPT, options: regionalIpa?.pt ?? [] },
                ]).map(({ variant, value, set, options }) => (
                  <View key={variant} style={styles.ipaColumn}>
                    <View style={styles.ipaColumnHeader}>
                      <Ionicons name={variant === 'br' ? 'earth-outline' : 'earth'} size={14} color={Colors.textSecondary} />
                      <Text style={styles.ipaColumnLabel}>{PORTUGUESE_VARIANT_LABELS[variant].name} ({PORTUGUESE_VARIANT_LABELS[variant].short})</Text>
                    </View>
                    <IpaBoxes
                      value={value}
                      onChange={set}
                      loading={variant === 'br' && wiktionaryPronunciation.pending && !value.trim()}
                    />
                    {options.filter((ipa) => !value.includes(ipa)).map((ipa) => (
                      <TouchableOpacity
                        key={ipa}
                        style={[styles.ipaResultButton, styles.ipaResultButtonRow]}
                        onPress={() => set((current) => addIpa(current, ipa))}
                        accessibilityLabel={`Add ${PORTUGUESE_VARIANT_LABELS[variant].name} IPA ${ipa}`}
                      >
                        <Ionicons name="add" size={14} color={Colors.primaryLight} />
                        <Text style={styles.ipaResultButtonText}>{ipa}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ))}
              </View>
            ) : (
              <>
            <IpaBoxes
              value={pronunciation}
              onChange={setPronunciation}
              loading={searchingGoogleIpa || extensionSearching}
              action={!numberWord && !(ipaSearch && lookupSource === 'google') && (
                <TouchableOpacity
                  style={styles.ipaSearchButton}
                  onPress={searchGoogleForIpa}
                  accessibilityRole="button"
                  accessibilityLabel={`Find the IPA of ${displayWord} on Google`}
                >
                  <Ionicons name="logo-google" size={14} color={Colors.primaryLight} />
                  <Text style={styles.ipaSearchButtonText}>{wiktionaryHasNoIpa && !pronunciation.trim() ? 'No IPA on Wiktionary. Find it on Google' : 'Find IPA on Google'}</Text>
                </TouchableOpacity>
              )}
            />
                {viaExtension && !!pasteHint && ipaSearch && <Text style={styles.webIpaPasteHint}>{pasteHint}</Text>}
                {ipaOptions.some((ipa) => ipa && !pronunciation.includes(ipa)) && (
                  <View style={styles.ipaResultsRow}>
                    {ipaOptions.filter(ipa => ipa && !pronunciation.includes(ipa)).map((ipa, index) => (
                      <TouchableOpacity
                        key={index}
                        style={[styles.ipaResultButton, styles.ipaResultButtonRow]}
                        // Adds it to the IPAs already there, so a word can keep several
                        onPress={() => setPronunciation((current) => addIpa(current, ipa))}
                        accessibilityLabel={`Add IPA ${ipa}`}
                      >
                        <Ionicons name="add" size={14} color={Colors.primaryLight} />
                        <Text style={styles.ipaResultButtonText}>{ipa}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </>
            )}
            {/* No recording: the device's voice says the word or phrase, once Wiktionary has answered */}
            <View style={styles.ipaAudio}>
              <PronunciationAudio
                audio={pronunciationAudio}
                wordId={savedWord?.id}
                speechText={wiktionaryPronunciation.pending ? undefined : displayWord}
                speechLanguage={language}
              />
            </View>
          </View>

          {!existingWord && shownBase && (
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Forms</Text>
              <PendingBaseForm
                base={shownBase}
                onRemove={() => {
                  skipBaseForm(displayWord!, language);
                  setPendingBase(undefined);
                }}
              />
            </View>
          )}

          {existingWord && (
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Forms</Text>
              <WordForms
                entry={existingWord}
                words={words}
                onLink={(ids, baseId) => void linkForms(ids, baseId)}
                onCreateBase={async (baseWord) => {
                  const lang = existingWord.language;
                  await addOrUpdateWord(baseWord, lang, undefined, [], 'Seen');
                  const created = findSavedWord(useStore.getState().words, baseWord, lang);
                  if (!created) return;
                  await linkForms([existingWord.id], created.id);
                  // Meaning and IPA load in the background, as for other new words
                  void Promise.all([getWiktionaryDefinitions(baseWord, lang), getWiktionaryPronunciation(baseWord, lang)])
                    .then(([definitions, pronunciation]) => {
                      const first = definitions?.[0];
                      const changes: Partial<WordEntry> = {};
                      if (first) changes.contexts = [{ context: '', definition: first.text, partOfSpeech: normalizePartOfSpeech(first.partOfSpeech) }];
                      if (pronunciation?.ipa[0]) changes.pronunciation = pronunciation.ipa[0];
                      if (Object.keys(changes).length) void updateWordEntry(created.id, changes);
                      if (pronunciation?.audio?.length) void useStore.getState().setWordAudio(created.id, pronunciation.audio);
                    })
                    .catch(() => {});
                }}
                onSplit={(form) => {
                  filledLookupRef.current = undefined;
                  void unmergeForm(existingWord.id, form);
                }}
                onOpenSpelling={(form) => {
                  filledLookupRef.current = undefined;
                  navigation.setParams({ wordId: undefined, word: form });
                }}
                onOpen={(w) => {
                  filledLookupRef.current = undefined;
                  navigation.setParams({ wordId: w.id, word: w.word });
                }}
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Note</Text>
            <TextInput
              style={[styles.fieldInput, styles.noteInput]}
              value={note}
              onChangeText={setNote}
              placeholder="A mnemonic, a grammar tip..."
              placeholderTextColor={Colors.textMuted}
              multiline
              accessibilityLabel="Note"
            />
          </View>
        </View>
        )}
        </ScrollView>
      </TabPane>
      <TabPane {...tabSlide.pane(1)}>
      <CardPage
        anchor={cardAnchor}
        pageKey={lookupKey}
        hasMeanings={hasMeanings}
        scrollRef={scrollViewRef}
        style={styles.content}
        paddingBottom={detailsEnd}
        keyboardShouldPersistTaps="handled"
        {...underKeyboard}
      >
        {/* Measured against to scroll to a card */}
        {!detailsDrawn ? detailsLoading : (
        <View ref={scrollContentRef} collapsable={false} onLayout={cardAnchor.hold}>
        {word && (
          <View style={styles.wordTransformButtons}>
            <WordTransformButtons
              word={word}
              language={language}
              songId={songId}
              songName={songName}
              artistName={artistName}
              book={bookId ? { bookId, bookTitle, bookAt } : undefined}
              lyricsLine={lyricsLine}
              translationLine={translationLine}
              originalLanguages={originalLanguages}
              source={source}
              occurrence={routeOccurrence}
              hideOriginalWord
              compact={embedded}
              extraWords={embedded && showSplit ? split.parts?.map((part) => part.lookup) : undefined}
              onChange={cardAnchor.hold}
            />
          </View>
        )}

        {existingWord && hasCapitals(existingWord) && (
          <TouchableOpacity
            onPress={async () => {
              filledLookupRef.current = undefined;
              const kept = await lowercaseWord(existingWord.id);
              if (kept) navigation.setParams({ wordId: kept.id, word: kept.word });
            }}
            style={styles.lowercaseButton}
            accessibilityRole="button"
            accessibilityLabel="Lowercase word and meanings"
          >
            <LowercaseIcon size={16} color={Colors.primaryLight} />
            <Text style={styles.lowercaseText}>Lowercase “{existingWord.word}” and its meanings</Text>
          </TouchableOpacity>
        )}

        {!existingWord && displayWord !== displayWord.toLowerCase() && (
          <TouchableOpacity
            onPress={() => {
              filledLookupRef.current = undefined;
              setDisplayWord(displayWord.toLowerCase());
            }}
            style={styles.lowercaseButton}
            accessibilityRole="button"
            accessibilityLabel="Lowercase word"
          >
            <LowercaseIcon size={16} color={Colors.primaryLight} />
            <Text style={styles.lowercaseText}>Lowercase “{displayWord}”</Text>
          </TouchableOpacity>
        )}

        <View style={styles.fieldSection}>
          <View ref={cardAnchor.meaningsRef} collapsable={false} style={!hasMeanings && styles.noMeanings}>
          <WordMeanings
            key={lookupKey}
            saved={meaningPills.saved}
            suggested={meaningPills.suggested}
            list={meaningList}
            selectedKey={shownMeaning ?? (highlightedUnsaved ? highlightedMeaning : undefined)}
            onSelect={selectMeaning}
            bars={bars}
            unsavedPoints={listedKnown ? 100 : 0}
            onSetMeaning={setMeaning}
            scope={lookupKey ?? ''}
          />
          </View>

          {/* The cards stay put while what's above this changes (LYR-564) */}
          <View ref={cardAnchor.cardsRef} collapsable={false}>
            <Text style={styles.fieldLabel}>Contexts</Text>
          </View>
          <WordSenseList
            language={language}
            onWordPress={openLineWord}
            onExplain={explainInGoogle}
            wordSenses={wordSenses}
            undoData={undoData}
            displayWord={displayWord}
            songName={songName}
            artistName={artistName}
            ipaPlaceholder={ipaPlaceholder}
            wordIpas={wordIpas}
            isNewWord={!!isNewWord}
            definitionSuggestions={shownSuggestions}
            onUpdateWordSense={updateWordSense}
            onEmojiPress={setEmojiPickerIndex}
            onRemoveWordSense={removeWordSense}
            onUndoRemove={undoRemoveWordSense}
            openUid={openContext.uid}
            onOpen={openContext.open}
            highlightedMeaning={shownMeaning}
            cardRef={cardAnchor.cardRef}
            onCardLayout={cardAnchor.hold}
            onFold={openContext.fold}
            onTranslationPicked={(block, text) => {
              // Kept on the saved word at once, unless other edits wait for Save, which then keeps it with them
              if (hasChanges) return;
              const existing = findExistingWord();
              const owner = useStore.getState().words.find((w) => w.id === (block.ownerId ?? existing?.id));
              if (!owner) return;
              const contexts = withContextTranslation(owner.contexts ?? [], block, text);
              if (contexts !== owner.contexts) void updateWordEntry(owner.id, { contexts });
            }}
          />

          {!!(existingWord?.word ?? displayWord) && (
            <UnsavedContextCards
              word={existingWord?.word ?? displayWord ?? ''}
              contexts={unsavedContexts}
              highlightedKey={highlightedUnsaved}
              cardRef={(key, view) => {
                if (view) unsavedCardRefs.current.set(key, view);
                else unsavedCardRefs.current.delete(key);
              }}
              onSave={(saved) => {
                setUndoData(null);
                setWordSenses(prev => [
                  ...prev,
                  {
                    uid: mkUid(),
                    context: saved.line,
                    emoji: '',
                    ipa: '',
                    definition: saved.definition || prev.find(b => b.definition.trim())?.definition || '',
                    songId: saved.songId,
                    songName: saved.songName,
                    translation: saved.translation,
                    fromSong: true,
                    occurrence: 1,
                    isNew: true,
                  },
                ]);
              }}
            />
          )}

          <TouchableOpacity style={styles.addContextButton} onPress={addWordSense} accessibilityRole="button">
            <Ionicons name="add-circle-outline" size={18} color={Colors.primaryLight} />
            <Text style={styles.addContextButtonText}>Add context</Text>
          </TouchableOpacity>
        </View>
        </View>
        )}
      </CardPage>
      </TabPane>
      <TabPane key={`skills\u0001${lookupKey}`} {...tabSlide.pane(2)}>
        <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: detailsEnd }} keyboardShouldPersistTaps="handled" {...underKeyboard}>
        {!detailsDrawn ? detailsLoading : (
        <View style={styles.fieldSection}>
          {skillsEntry && (
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Skills</Text>
              <WordSkills entry={skillsEntry} onPreview={existingWord ? previewType : undefined} onSetSkill={(skill, value, meaning) => saveAndSet((id) => setWordSkill(id, skill, value, meaning))} onSetAll={(value) => saveAndSet((id) => setAllWordSkills(id, value))} />
              {previewNote && <Text style={styles.previewNote}>{previewNote}</Text>}
            </View>
          )}

          {existingWord && (
            <View style={styles.field}>
              <WordFacts entry={existingWord} />
            </View>
          )}

          {existingWord?.history && existingWord.history.length > 0 && (
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>History</Text>
              <AnswerHistory history={existingWord.history} />
            </View>
          )}
        </View>
        )}
        </ScrollView>
      </TabPane>
      </View>
      </View>
      </PullUpSheet>

      {/* Save stays under the details and goes away while the browser is up. It slides up once there is
          something to save; the bottom inset stays when it's away, so the tabs clear the system bar */}
      {!sheetUp && !sourceGlass && (
        <View style={[styles.saveArea, { paddingBottom: insets.bottom }]}>
          <FoldAway collapsed={saveHidden}>
            <View style={styles.saveBar} aria-hidden={saveHidden}>
              <TouchableOpacity
                onPress={handleSave}
                style={styles.saveButton}
                disabled={isSaving || nothingToSave}
                accessibilityRole="button"
                accessibilityState={{ busy: isSaving }}
              >
                {/* The label stays but goes invisible under the spinner, so the button keeps its height */}
                <Text style={[styles.saveButtonText, isSaving && { opacity: 0 }]}>
                  {saveLabelRef.current || saveButtonLabel(!!existingWord)}
                </Text>
                {isSaving && <ActivityIndicator size="small" color={Colors.white} style={StyleSheet.absoluteFill} />}
              </TouchableOpacity>
            </View>
          </FoldAway>
        </View>
      )}

      {menuOpen && (
        <>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setMenuOpen(false)} accessibilityLabel="Close menu" />
          <View style={[styles.menu, { top: headerTop(insets.top) + 44 }]}>
            {!actionsAsIcons && showSplit && !split.editing && (
              <TouchableOpacity {...shortcut('⇧S')} style={styles.menuItem} onPress={() => { setMenuOpen(false); split.start(); }} accessibilityRole="menuitem">
                <Ionicons name="cut-outline" size={18} color={Colors.text} />
                <Text style={styles.menuText}>Split compound word</Text>
              </TouchableOpacity>
            )}
            {!actionsAsIcons && !!currentUrl && (
              <TouchableOpacity {...shortcut('⇧O')} style={styles.menuItem} onPress={openInWebTab} accessibilityRole="menuitem">
                <Ionicons name="open-outline" size={18} color={Colors.text} />
                <Text style={styles.menuText}>{isWebApp ? (embedded ? 'Open in new tab' : 'Open page in new tab') : (embedded ? 'Open in Web tab' : 'Open page in Web tab')}</Text>
              </TouchableOpacity>
            )}
            {!actionsAsIcons && (
            <TouchableOpacity {...shortcut('⇧C')} style={styles.menuItem} onPress={copyWord} accessibilityRole="menuitem">
              <Ionicons name="copy-outline" size={18} color={Colors.text} />
              <Text style={styles.menuText}>Copy word</Text>
            </TouchableOpacity>
            )}
            {!actionsAsIcons && !!displayWord && (
              <TouchableOpacity
                {...shortcut('⇧X')}
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  const ignoreWord = existingWord?.word ?? displayWord;
                  const ignoreLanguage = existingWord?.language ?? language;
                  // A word Learn just saved by selecting it goes along with ignoring it
                  if (!isWordIgnored(ignoredWords, ignoreWord, ignoreLanguage, ignorePlace)) {
                    void ignoreAndDropAutoSaved(ignoreWord, ignoreLanguage, existingWord, () => toggleIgnoredWord(ignoreWord, ignoreLanguage, ignorePlace), deleteWord);
                  } else {
                    void toggleIgnoredWord(ignoreWord, ignoreLanguage, ignorePlace);
                  }
                }}
                accessibilityRole="menuitem"
              >
                <Ionicons
                  name={isIgnoredNow ? 'eye-outline' : 'eye-off-outline'}
                  size={18}
                  color={Colors.text}
                />
                <Text style={styles.menuText}>{isIgnoredNow ? 'Unignore' : 'Ignore'}</Text>
              </TouchableOpacity>
            )}
            {isIgnoredNow && !!displayWord && (
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  void toggleKeepIpa(existingWord?.word ?? displayWord, existingWord?.language ?? language);
                }}
                accessibilityRole="menuitem"
              >
                <Ionicons name="language-outline" size={18} color={Colors.text} />
                <Text style={styles.menuText}>
                  {isIpaKept(ignoredWords, existingWord?.word ?? displayWord, existingWord?.language ?? language) ? 'Stop keeping IPA' : 'Keep IPA'}
                </Text>
              </TouchableOpacity>
            )}
            {!actionsAsIcons && existingWord && (
              <TouchableOpacity {...shortcut('⇧U')}
                style={styles.menuItem}
                onPress={() => {
                  setMenuOpen(false);
                  askUnsave(moreRef);
                }}
                accessibilityRole="menuitem"
              >
                <Ionicons name="trash-outline" size={18} color={Colors.danger} />
                <Text style={[styles.menuText, { color: Colors.danger }]}>Unsave word</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
      <EmojiPicker
        onEmojiSelected={(emojiObject: EmojiType) => {
          if (emojiPickerIndex !== null) {
            updateWordSense(emojiPickerIndex, 'emoji', emojiObject.emoji);
          }
        }}
        open={emojiPickerIndex !== null}
        onClose={() => setEmojiPickerIndex(null)}
        enableSearchBar={true}
        emojisByCategory={emojiData}
        theme={{
          backdrop: 'rgba(0, 0, 0, 0.6)',
          knob: Colors.textMuted,
          container: Colors.surface,
          header: Colors.text,
          skinTonesContainer: Colors.surfaceLight,
          category: {
            icon: Colors.textSecondary,
            iconActive: Colors.primary,
            container: Colors.surface,
            containerActive: Colors.surfaceLight,
          },
          search: {
            background: Colors.surfaceLight,
            text: Colors.text,
            placeholder: Colors.textMuted,
            icon: Colors.textSecondary,
          },
          emoji: {
            selected: Colors.primary,
          },
        }}
      />
      {isWebApp && (
        <UnsaveBubble
          word={displayWord}
          anchor={showDeleteConfirm ? unsaveAnchor : null}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
      <ConfirmDialog
        visible={!isWebApp && showDeleteConfirm}
        title="Unsave Word"
        message={`Are you sure you want to unsave "${displayWord}"? This cannot be undone.`}
        confirmText="Unsave"
        cancelText="Cancel"
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
        destructive
      />
      {preview && <ReviewSession dueItems={preview} startSize={1} preview onClose={closePreview} isWide={isWide} />}
      {sayOpen && <SayWordSheet key={lookupKey} word={displayWord} language={existingWord?.language ?? language} entry={existingWord} onClose={closeSay} />}
      </View>
    </KeyboardAvoidingView>
  );
}

const FIELD_GAP = 16;

const styles = StyleSheet.create({
  detailsLoading: { paddingVertical: 48, alignItems: 'center', justifyContent: 'center' },
  lowercaseButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, marginLeft: 16, marginRight: 16, alignSelf: 'flex-start' },
  lowercaseText: { flexShrink: 1, fontSize: 14, color: Colors.primaryLight },
  noteInput: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
    backgroundColor: Colors.surface,
    // Over the page below, for the menu that drops from the header (LYR-288)
    zIndex: 10,
  },
  backButton: {
    padding: 4,
  },
  headerSide: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    flexBasis: 0,
    // Never narrower than its buttons (react-native-web starts every view at 0)
    minWidth: 'auto',
  },
  headerActions: {
    justifyContent: 'flex-end',
  },
  headerTitleBox: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexShrink: 1,
    minWidth: 0,
    marginHorizontal: 8,
  },
  headerTitleInRow: {
    // Not `flex: 0`: on web that sets flex-basis 0 and, with one line, the word shrinks to nothing
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
    marginHorizontal: 0,
  },
  compoundParts: {
    color: Colors.textSecondary,
    fontSize: 14,
    paddingHorizontal: 16,
    paddingBottom: 6,
    backgroundColor: Colors.surface,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
  },
  saveButton: ui.button,
  saveButtonText: ui.buttonText,
  content: {
    flex: 1,
  },
  // Cuts off a tab's content while it slides in or out
  panes: { flex: 1, overflow: 'hidden' },
  listen: { marginHorizontal: 16, marginTop: 8 },
  splitEditor: { paddingHorizontal: 16, paddingBottom: 10, backgroundColor: Colors.surface },
  // One surface with the header and the word's line above them
  tabs: { backgroundColor: Colors.surface },
  contextSection: {
    padding: 16,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  contextLabel: { ...ui.sectionLabel, marginBottom: 6 },
  
  wordTransformButtons: {
    marginLeft: 16,
  },
  fieldSection: {
    padding: 16,
    gap: FIELD_GAP,
  },
  noMeanings: { marginBottom: -FIELD_GAP },
  field: {
    gap: 6,
  },
  previewNote: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
  },
  fieldInput: {
    backgroundColor: Colors.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: Colors.text,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ipaColumns: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  ipaColumn: {
    flex: 1,
    gap: 8,
  },
  ipaColumnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ipaColumnLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  ipaResultsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  // Shares Add IPA's row, its text wrapping where the two don't fit on one line
  ipaSearchButton: { ...dashedBox, flexGrow: 1, flexShrink: 1 },
  // With the field's own gap, the audio buttons sit 8 under the IPA buttons, like those under each other
  ipaAudio: { marginTop: -6 },
  webIpaPasteHint: {
    color: Colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  ipaSearchButtonText: {
    flexShrink: 1,
    color: Colors.primaryLight,
    fontSize: 14,
    fontWeight: '600',
  },
  ipaResultButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ipaResultButton: {
    backgroundColor: Colors.surface,
    borderRadius: Radius.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ipaResultButtonText: {
    color: Colors.text,
    fontSize: 14,
  },
  addContextButton: { ...ui.outlineButton, borderStyle: 'dashed' },
  addContextButtonText: ui.outlineText,
  sourceSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  webViewContainer: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  webViewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 8,
  },
  webViewBackButton: {
    padding: 4,
  },
  webViewTitle: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  addressInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.text,
    backgroundColor: Colors.background,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  flagButton: {
    position: 'absolute',
    top: 10,
    right: 14,
    zIndex: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  flagButtonText: { fontSize: 22, lineHeight: 30 },
  webViewWrapper: {
    flex: 1,
  },
  blockedBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    gap: 12,
  },
  blockedText: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  blockedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  blockedButtonText: {
    fontSize: 13,
    color: Colors.primary,
  },
  webview: {
    flex: 1,
  },
  sheetDownButton: {
    padding: 4,
  },
  // Its top line is inside the padding, so the bar covers just what sourceBarSpace says
  solidSourceBar: { paddingTop: SOLID_SOURCE_PADDING - StyleSheet.hairlineWidth, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.border, backgroundColor: Colors.surface },
  sourceBarHidden: { display: 'none' },
  saveArea: {
    backgroundColor: Colors.surface,
  },
  saveBar: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  menu: {
    position: 'absolute',
    right: 12,
    minWidth: 210,
    backgroundColor: Colors.surfaceLight,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 4,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  menuText: {
    fontSize: 15,
    color: Colors.text,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
});

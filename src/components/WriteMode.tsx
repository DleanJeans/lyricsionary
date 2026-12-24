import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { getFlagForLanguage, getLanguageNameFromCode, isSameLanguage } from '../constants/languages';
import { Colors, Radius, ui } from '../constants/theme';
import { usePersistedState } from '../hooks/usePersistedState';
import { useIsWide } from '../hooks/useLayout';
import { openWordDetails, useEmbeddedLookup } from '../navigation/embeddedLookup';
import { isCheckShortcut, writeLayout, WRITE_PANEL_SIZE } from '../utils/writeLayout';
import { useStore } from '../store/useStore';
import { localDayOf, SKILL_ICONS, SKILL_NAMES } from '../utils/skills';
import { getMasteryLevelColor } from '../constants/theme';
import { writeGains, type WriteGain } from '../utils/writePoints';
import { findSavedWord, hasSpelling } from '../utils/wordForms';
import {
  compareWriting,
  formatPoints,
  nextHint,
  acceptWriting,
  retryCooldownLeft,
  isExactMatch,
  formatWaitLeft,
  savedWaitLeft,
  builtFromWords,
  scrambleWords,
  shouldAccept,
  writeLines,
  compareTranslating,
  splitSentences,
  linkLabel,
  linkUrl,
  newWordsToSave,
  retriedEntry,
  writePickerLanguages,
  type WriteResult,
  type WriteToken,
} from '../utils/writeCompare';
import { useExtensionDeepL } from '../hooks/useExtensionDeepL';
import { recheckExtensionDeepL, writeModeLock, type ExtensionDeepLStatus } from '../utils/extensionDeepL';
import BrowserExtension from './BrowserExtension';
import DeepLWorker from './DeepLWorker';
import LanguageSelect from './LanguageSelect';
import { TabSwitch } from './TabSwitch';
import { Text } from './Text';
import Toast from './Toast';
import { signed, StepBar } from './WordQuiz';

/** The saved words a checked sentence gave Writing and Meaning points to, each with a row per skill (as Quiz's Also got points) */
function WritePoints({ gains, understood = false }: { gains: WriteGain[]; understood?: boolean }) {
  return (
    <View style={styles.pointsBox} accessible accessibilityLabel={`Words that got points: ${gains.map((g) => `${g.entry.word} ${g.skills.map((s) => `${SKILL_NAMES[s.skill]} ${s.from} → ${s.to}`).join(', ')}`).join('; ')}`}>
      <View style={styles.pointsHeader}>
        <Text style={styles.pointsTitle}>Words that got points</Text>
        <Text style={styles.pointsSubtitle} numberOfLines={1}>{understood ? 'saved words you understood' : 'saved words you wrote right'}</Text>
      </View>
      {gains.map(({ entry, skills }) => (
        <View key={entry.id} style={styles.pointsWord}>
          <View style={styles.pointsWordRow}>
            <View style={[styles.pointsDot, { backgroundColor: getMasteryLevelColor(entry.masteryLevel) }]} />
            <Text style={styles.pointsWordText} numberOfLines={1}>{entry.word}</Text>
            <Text style={styles.pointsMeaning} numberOfLines={1}>{entry.definitions?.[0]?.text ?? entry.contexts?.find((c) => c.definition)?.definition ?? ''}</Text>
          </View>
          {skills.map((s) => (
            <View key={s.skill} style={styles.pointsRow}>
              <Ionicons name={SKILL_ICONS[s.skill] as any} size={16} color={s.to > s.from ? Colors.success : Colors.textSecondary} />
              <Text style={[styles.pointsName, s.to === s.from && styles.pointsNone]} numberOfLines={1}>{`${SKILL_NAMES[s.skill]} ${s.to}%`}</Text>
              <StepBar before={s.from} after={s.to} />
              <Text style={[styles.pointsChip, s.to === s.from && styles.pointsChipNone]}>{signed(s.to - s.from)}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A sentence kept from Write mode: what you meant, what you wrote and DeepL's translation */
export interface WriteEntry {
  id: string;
  from: string;
  to: string;
  source: string;
  guess: string;
  translation: string;
  hints?: string[];
  /** Yours put back into the language you wrote in, by DeepL */
  back?: string;
  /** Built from DeepL's scrambled words: half points */
  built?: boolean;
  /**
   * Translate (LYR-190): `source` is foreign text (in `to`) found in the wild, `guess` your translation into `from`,
   * `translation` DeepL's and `back` yours put back into `to`. Without it, a Write entry
   */
  mode?: 'translate';
  /** Where the foreign text came from */
  link?: string;
  at: number;
}

/** Write: your language into the one you learn. Translate (LYR-190): foreign text from anywhere into yours */
type Direction = 'write' | 'translate';

/** What's typed and checked in one direction, kept while the other is open */
interface Draft {
  source: string;
  guess: string;
  hints: string[];
  step: Step;
  result: CheckedResult | null;
  lineIndex: number;
  link: string;
  savedId: string | null;
}
type CheckedResult = { result: WriteResult; translation: string; source: string; back?: string };

interface WriteSettings {
  from: string;
  to?: string;
}
interface WriteToday {
  day: string;
  points: number;
  sentences: number;
}

const SETTINGS_KEY = '@lyricsionary_write_settings';
const ENTRIES_KEY = '@lyricsionary_write_entries';
const TODAY_KEY = '@lyricsionary_write_today';
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isSettings = (v: unknown): v is WriteSettings => isObject(v) && typeof v.from === 'string';
const isEntries = (v: unknown): v is WriteEntry[] => Array.isArray(v);
const isToday = (v: unknown): v is WriteToday => isObject(v) && typeof v.day === 'string' && typeof v.points === 'number';

const PROMPTS = [
  'What did you do last weekend?',
  'What are you looking forward to this week?',
  'Describe the room you are in right now.',
  'What did you eat today, and was it good?',
  'Which song is stuck in your head, and why?',
  'What would you do with a free day tomorrow?',
  'Tell a friend about a place you want to visit.',
  'What annoyed you recently?',
  'What is something you learned this week?',
  'How did you sleep last night?',
  'Describe a person you admire.',
  'What are your plans for tonight?',
  'What was the weather like today?',
  'What do you miss about being a child?',
  'Ask someone for a favour, politely.',
  'Explain why you are learning this language.',
];

type Step = 'write' | 'result';

interface Props {
  /** The open song's language, the one to write in until another is picked */
  songLanguage?: string;
  /** Learn's Song | Quiz | Write switch, under the header */
  modeSwitch: React.ReactNode;
  /** Word Details for the right panel (wide web), shown when a checked word is clicked */
  lookupPanel?: React.ReactNode;
}

/**
 * Learn's Write mode: write what's on your mind in a language you know, try it in the one you're
 * learning while DeepL translates it out of sight, then compare the two word by word. Each right
 * word earns a point (a close one half), and a saved word written right counts toward its Writing.
 */
export default function WriteMode(props: Props) {
  const extension = useExtensionDeepL();
  const hasFake = typeof (globalThis as { __fakeDeepL?: unknown }).__fakeDeepL === 'function';
  const lock = writeModeLock(Platform.OS === 'web', extension, hasFake);
  if (lock) return <ExtensionLock status={lock} modeSwitch={props.modeSwitch} />;
  return <WriteModeBody {...props} />;
}

/**
 * Web only (LYR-184): DeepL can't load inside the web app, so Write mode needs the browser extension, which
 * opens DeepL in a background tab and reads its translation. Until it's installed and connected, this shows
 * in Write mode's place, with the downloads
 */
function ExtensionLock({ status, modeSwitch }: { status: ExtensionDeepLStatus; modeSwitch: React.ReactNode }) {
  const reload = () => {
    if (typeof window !== 'undefined') window.location.reload();
  };
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.switchRow}>{modeSwitch}</View>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.lockBody}>
        <View style={styles.lockCard}>
          <Ionicons name="extension-puzzle-outline" size={32} color={Colors.primaryLight} />
          <Text style={styles.lockTitle}>
            {status === 'disconnected' ? 'Reload to connect the extension' : 'Write mode needs the browser extension'}
          </Text>
          <Text style={styles.lockText}>
            {status === 'disconnected'
              ? 'The Lyricsionary extension was updated or reloaded since this page opened, so it can’t reach DeepL for this page yet.'
              : 'DeepL can’t run inside the web app. The Lyricsionary extension opens DeepL in a background tab and reads its translation for you.'}
          </Text>
          {status === 'checking' ? (
            <View style={[styles.rowCenter, styles.lockChecking]}>
              <ActivityIndicator size="small" color={Colors.primaryLight} />
              <Text style={styles.tip}>Looking for the extension…</Text>
            </View>
          ) : (
            <>
              {status === 'missing' && <BrowserExtension />}
              <View style={styles.lockButtons}>
                <TouchableOpacity style={styles.primary} onPress={reload} accessibilityRole="button">
                  <Text style={styles.primaryText}>Reload page</Text>
                </TouchableOpacity>
                {status === 'missing' && (
                  <TouchableOpacity style={styles.outline} onPress={recheckExtensionDeepL} accessibilityRole="button">
                    <Ionicons name="refresh" size={16} color={Colors.primaryLight} />
                    <Text style={styles.outlineText}>Check again</Text>
                  </TouchableOpacity>
                )}
              </View>
              {status === 'missing' && <Text style={styles.tip}>Installed it? Reload this page so the extension can connect.</Text>}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function WriteModeBody({ songLanguage, modeSwitch, lookupPanel }: Props) {
  // Wide web and landscape (LYR-144): the two boxes side by side, Saved (or Word Details) in a right panel
  const [width, setWidth] = useState(0);
  const { sideBySide, panel } = writeLayout(width);
  // Side by side without the panel (a phone in landscape, a narrow window): one short header row, Saved a pill in it
  const compact = sideBySide && !panel;
  const isWide = useIsWide();
  const lookupOpen = useEmbeddedLookup((s) => !!s.params);
  const words = useStore((s) => s.words);
  const recordLineAnswer = useStore((s) => s.recordLineAnswer);
  const addOrUpdateWord = useStore((s) => s.addOrUpdateWord);
  const boostLineMeaning = useStore((s) => s.boostLineMeaning);
  // The saved words the checked sentence gave points to, shown under the sentence
  const [gains, setGains] = useState<WriteGain[]>([]);
  const [settings, setSettings] = usePersistedState<WriteSettings>(SETTINGS_KEY, { from: 'English' }, isSettings);
  const [entries, setEntries] = usePersistedState<WriteEntry[]>(ENTRIES_KEY, [], isEntries);
  const [today, setToday] = usePersistedState<WriteToday>(TODAY_KEY, { day: '', points: 0, sentences: 0 }, isToday);
  const from = settings.from;
  const to = settings.to ?? (songLanguage && !isSameLanguage(songLanguage, from) ? getLanguageNameFromCode(songLanguage) ?? songLanguage : 'German');
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  const [tabPicked, setTab] = useState<'new' | 'saved'>('new');
  // Translate (LYR-190): the other way round, foreign text from anywhere into your language
  const [direction, setDirection] = useState<Direction>('write');
  const translating = direction === 'translate';
  // The pasted text's language and the one you translate it into
  const sourceLang = translating ? to : from;
  const guessLang = translating ? from : to;
  // Where pasted text came from, and whether its box is open
  const [link, setLink] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  // The pasted text shows as words to tap once it's in, until the pencil opens it again
  const [editingSource, setEditingSource] = useState(true);
  const drafts = useRef<Partial<Record<Direction, Draft>>>({});
  // With Saved in the right panel there are no tabs
  const tab = panel ? 'new' : tabPicked;
  const [step, setStep] = useState<Step>('write');
  const [source, setSource] = useState('');
  const [guess, setGuess] = useState('');
  const [hints, setHints] = useState<string[]>([]);
  const [prompt, setPrompt] = useState<string | null>(null);
  // DeepL's latest translation and the text it's of
  const [deepl, setDeepl] = useState<{ source: string; text: string; dir: Direction } | null>(null);
  // Yours put back into the language you wrote in, to take another way of saying it
  const [back, setBack] = useState<{ source: string; text: string; dir: Direction } | null>(null);
  const [backWaitOver, setBackWaitOver] = useState(false);
  // Bumped by Check, so what's typed goes to DeepL at once instead of after the typing pause
  const [flushKey, setFlushKey] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [slow, setSlow] = useState(false);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<CheckedResult | null>(null);
  // The line being tried, when several were written
  const [lineIndex, setLineIndex] = useState(0);
  // The saved entry shown or retried, so saving again updates it
  // Build it from words: DeepL's words scrambled, tapped in order into My translation
  const [tiles, setTiles] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const guessRef = useRef<TextInput>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sameText = (a: string, b: string) => a.trim().replace(/\s+/g, ' ') === b.trim().replace(/\s+/g, ' ');
  // Pasted text is tried a sentence at a time
  const sourceText = translating ? splitSentences(source) : source;
  const fullTranslation = deepl && deepl.dir === direction && sourceText.trim() && sameText(deepl.source, sourceText) ? deepl.text : null;
  // Several lines are tried one at a time, each against its own line of the translation
  const lines = writeLines(sourceText, fullTranslation);
  const line = lines[Math.min(lineIndex, Math.max(lines.length - 1, 0))];
  const lineSource = line?.source ?? source.trim();
  const translation = fullTranslation ? line?.translation ?? fullTranslation : null;
  const lastLine = lineIndex >= lines.length - 1;
  const backText = back && back.dir === direction && guess.trim() && sameText(back.source, guess) ? back.text : null;
  const todayPoints = today.day === localDayOf(Date.now()) ? today : { points: 0, sentences: 0 };

  useEffect(() => {
    setTiles(null);
    setPicked([]);
  }, [translation]);

  const startBuilding = () => {
    if (!translation) return;
    setTiles(scrambleWords(translation));
    setPicked([]);
    setGuess('');
    setHints([]);
  };
  const stopBuilding = () => {
    setTiles(null);
    setPicked([]);
    setTimeout(() => guessRef.current?.focus(), 50);
  };
  const pickTiles = (next: number[]) => {
    setPicked(next);
    setGuess(tiles ? next.map((i) => tiles[i]).join(' ') : '');
  };

  // DeepL taking long: offer to load it again
  useEffect(() => {
    setSlow(false);
    if (!source.trim() || fullTranslation) return;
    const timer = setTimeout(() => setSlow(true), 20000);
    return () => clearTimeout(timer);
  }, [source, fullTranslation, reloadKey]);

  const showToast = (message: string, undo?: () => void) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  };
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  // Two words are forms of one saved word, e.g. kann and konnte under können
  const sameWord = (a: string, b: string) =>
    words.some((w) => isSameLanguage(w.language, to) && hasSpelling(w, a) && hasSpelling(w, b));

  const check = (text = translation) => {
    if (!text || !guess.trim()) return;
    let compared: WriteResult;
    // DeepL's line word for word reads back as the pasted sentence itself, so there's no way back to wait for
    const backUsed = backText ?? (translating && isExactMatch(guess, text) ? lineSource : null);
    if (translating) {
      // Translate grades the foreign words your translation carried over
      const read = compareTranslating(lineSource, guess, text, backUsed, { hints, sameWord });
      compared = tiles ? builtFromWords(read) : read;
    } else {
      const plain = compareWriting(guess, text, { hints, sameWord });
      // Said another way than DeepL's, but it reads back as what you wrote: all of it counts
      const read = shouldAccept(plain, backText, lineSource) ? acceptWriting(plain) : plain;
      compared = tiles ? builtFromWords(read) : read;
    }
    setResult({ result: compared, translation: text, source: lineSource, back: backUsed ?? undefined });
    setStep('result');
    setChecking(false);
    const day = localDayOf(Date.now());
    const base = today.day === day ? today : { day, points: 0, sentences: 0 };
    setToday({ day, points: base.points + compared.points, sentences: base.sentences + 1 });
    // Saved words written right count toward Writing (not when picked from the scrambled words) and give Meaning a little, even before it is full
    const found = translating && !compared.foreign ? [] : writeGains(words, compared, to, Date.now());
    setGains(found);
    // A saved sentence tried again: the saved score follows, unless this attempt did worse
    const saved = entries.find((e) => e.id === savedId && e.from === from && e.to === to);
    const attempt = { source: lineSource, guess: guess.trim(), translation: text, hints, back: backUsed ?? undefined, built: compared.built || undefined };
    const updated = saved && retriedEntry(saved, attempt, entryResult(saved, sameWord), compared);
    if (updated) setEntries(entries.map((e) => (e.id === updated.id ? updated : e)));
    const writing = found.filter((g) => g.skills.some((s) => s.skill === 'writing' && s.to > s.from)).map((g) => ({ id: g.entry.id, correct: true }));
    const meaning = found.filter((g) => g.skills.some((s) => s.skill === 'meaning' && s.to > s.from)).map((g) => g.entry.id);
    void (async () => {
      if (writing.length) await recordLineAnswer('write-sentence', writing);
      if (meaning.length) await boostLineMeaning(meaning);
    })();
  };

  // DeepL's line word for word needs no way back
  const exact = !!translation && isExactMatch(guess, translation);

  // Check pressed before DeepL was done (both ways): checks once it is, or without the way back after a while
  useEffect(() => {
    if (!checking) return;
    setFlushKey(Date.now());
    setBackWaitOver(false);
    const timer = setTimeout(() => setBackWaitOver(true), 8000);
    return () => clearTimeout(timer);
  }, [checking]);
  useEffect(() => {
    if (checking && translation && (backText || backWaitOver || exact)) check(translation);
  }, [checking, translation, backText, backWaitOver, exact]);

  const reset = () => {
    useEmbeddedLookup.getState().close();
    setTiles(null);
    setPicked([]);
    setStep('write');
    setSource('');
    setGuess('');
    setHints([]);
    setResult(null);
    setGains([]);
    setSavedId(null);
    setChecking(false);
    setPrompt(null);
    setLineIndex(0);
    setLink('');
    setLinkOpen(false);
    setEditingSource(true);
  };

  // Write and Translate keep what's typed in each, so swapping back finds it as it was
  const switchDirection = (next: Direction) => {
    if (next === direction) return;
    drafts.current[direction] = { source, guess, hints, step, result, lineIndex, link, savedId };
    const d = drafts.current[next];
    useEmbeddedLookup.getState().close();
    setTiles(null);
    setPicked([]);
    setChecking(false);
    setGains([]);
    setPrompt(null);
    setSource(d?.source ?? '');
    setGuess(d?.guess ?? '');
    setHints(d?.hints ?? []);
    setStep(d?.step ?? 'write');
    setResult(d?.result ?? null);
    setLineIndex(d?.lineIndex ?? 0);
    setLink(d?.link ?? '');
    setLinkOpen(false);
    setSavedId(d?.savedId ?? null);
    setEditingSource(!d?.source.trim());
    setDirection(next);
  };

  const pasteSource = async () => {
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (!text) return showToast('Nothing to paste. Copy some text first');
      setSource(text);
      setEditingSource(false);
      setTimeout(() => guessRef.current?.focus(), 50);
    } catch {
      showToast("Couldn't read the clipboard. Paste into the box instead");
    }
  };

  const nextLine = () => {
    setTiles(null);
    setPicked([]);
    setGuess('');
    setHints([]);
    setResult(null);
    setGains([]);
    setSavedId(null);
    setLineIndex(lineIndex + 1);
    setStep('write');
    setTimeout(() => guessRef.current?.focus(), 50);
  };

  const retry = () => {
    setGuess('');
    setPicked([]);
    if (tiles) setTiles(scrambleWords(tiles.join(' ')));
    setHints([]);
    setResult(null);
    setGains([]);
    setStep('write');
    setTimeout(() => guessRef.current?.focus(), 50);
  };

  const canCheck = !!guess.trim() && !!source.trim() && !checking;
  const checkNow = () => {
    if (!canCheck) return;
    if (translation && (backText || exact)) check();
    else setChecking(true);
  };
  // Ctrl+Enter (Cmd+Enter) checks from either box on web; a plain Enter still makes a new line
  const onKeyPress = Platform.OS === 'web' ? (e: any) => {
    if (!isCheckShortcut(e?.nativeEvent)) return;
    e.preventDefault?.();
    checkNow();
  } : undefined;

  const hint = () => {
    if (!translation) return;
    const word = nextHint(guess, translation, hints);
    if (!word) return;
    setHints([...hints, word]);
    setGuess((g) => (g.trim() ? `${g.trimEnd()} ${word}` : word));
  };

  const save = () => {
    if (!result) return;
    const entry: WriteEntry = {
      id: savedId ?? `w${Date.now()}`,
      from,
      to,
      source: result.source,
      guess: guess.trim(),
      translation: result.translation,
      hints,
      back: result.back,
      built: result.result.built || undefined,
      ...(translating ? { mode: 'translate' as const, link: link.trim() || undefined } : {}),
      at: Date.now(),
    };
    setEntries([entry, ...entries.filter((e) => e.id !== entry.id)]);
    setSavedId(entry.id);
    showToast('Saved. Find it under Saved');
  };

  const unsave = (id: string) => {
    const before = entries;
    setEntries(entries.filter((e) => e.id !== id));
    if (savedId === id) setSavedId(null);
    showToast('Deleted from Saved', () => {
      setEntries(before);
      setToast(null);
    });
  };

  const openEntry = (entry: WriteEntry) => {
    setTiles(null);
    setPicked([]);
    setSettings({ ...settings, from: entry.from, to: entry.to });
    const dir: Direction = entry.mode === 'translate' ? 'translate' : 'write';
    setDirection(dir);
    setLink(entry.link ?? '');
    setLinkOpen(false);
    setEditingSource(false);
    setSource(entry.source);
    setGuess(entry.guess);
    setHints(entry.hints ?? []);
    setDeepl({ source: dir === 'translate' ? splitSentences(entry.source) : entry.source, text: entry.translation, dir });
    setGains([]);
    setResult({ result: entryResult(entry, sameWord), translation: entry.translation, source: entry.source, back: entry.back });
    setLineIndex(0);
    setSavedId(entry.id);
    setStep('result');
    setTab('new');
  };

  // A saved sentence tried again: what you wrote is filled in, DeepL's line blurred until Check
  const retryEntry = (entry: WriteEntry) => {
    setTiles(null);
    setPicked([]);
    setSettings({ ...settings, from: entry.from, to: entry.to });
    const dir: Direction = entry.mode === 'translate' ? 'translate' : 'write';
    setDirection(dir);
    setLink(entry.link ?? '');
    setLinkOpen(false);
    setEditingSource(false);
    setSource(entry.source);
    setDeepl({ source: dir === 'translate' ? splitSentences(entry.source) : entry.source, text: entry.translation, dir });
    setGuess('');
    setHints([]);
    setResult(null);
    setGains([]);
    setChecking(false);
    setPrompt(null);
    setLineIndex(0);
    setSavedId(entry.id);
    setStep('write');
    setTab('new');
    setTimeout(() => guessRef.current?.focus(), 100);
  };

  const lookUp = (word: string) => {
    if (!result) return;
    const saved = findSavedWord(words, word, to);
    // The sentence in the language you learn is the line, the other its translation
    const [line, other] = translating ? [result.source, result.translation] : [result.translation, result.source];
    openWordDetails({ word, wordId: saved?.id, lyricsLine: line, translationLine: other, originalLanguages: [to], source: 'Learn' });
  };

  // Translate: a word of the pasted text, looked up before checking (with DeepL's line once it's in)
  const lookUpForeign = (word: string, line: string) => {
    const saved = findSavedWord(words, word, to);
    openWordDetails({ word, wordId: saved?.id, lyricsLine: line, translationLine: step === 'result' && result?.source === line ? result.translation : undefined, originalLanguages: [to], source: 'Learn' });
  };

  // Translate: the words of the checked sentence you didn't get and haven't saved, to save with it as their context
  const toSave = useMemo(
    () => (result && translating ? newWordsToSave(result.result, (w) => !!findSavedWord(words, w, to) || !!findSavedWord(words, w.toLowerCase(), to)) : []),
    [result, translating, words, to]
  );
  const saveNewWords = async () => {
    if (!result || !toSave.length) return;
    const list = toSave;
    for (const word of list) {
      await addOrUpdateWord(word, to, undefined, [{ context: result.source, translation: result.translation }], 'Seen');
    }
    showToast(list.length === 1 ? `Saved ${list[0]}` : `Saved ${list.length} words`);
  };

  const savedHere = useMemo(() => entries.filter((e) => isSameLanguage(e.to, to)).sort((a, b) => b.at - a.at), [entries, to]);
  const isSaved = !!savedId && entries.some((e) => e.id === savedId);

  /* ─── Parts ─────────────────────────────────────── */
  const flag = (language: string) => <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>;

  const label = (language: string, text: string, right?: React.ReactNode) => (
    <View style={styles.labelRow}>
      {flag(language)}
      <Text style={styles.label}>{text}</Text>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );

  const deeplCard = (
    <View style={styles.box}>
      {label(
        guessLang,
        'DEEPL',
        translation ? (
          <View style={styles.readyRow}>
            <Ionicons name="checkmark-circle-outline" size={14} color={Colors.success} />
            <Text style={styles.ready}>ready</Text>
          </View>
        ) : source.trim() ? (
          slow ? (
            <TouchableOpacity onPress={() => setReloadKey((k) => k + 1)} hitSlop={8} style={styles.readyRow} accessibilityRole="button" accessibilityLabel="Load DeepL again">
              <Ionicons name="refresh" size={14} color={Colors.primaryLight} />
              <Text style={styles.retry}>Slow, retry</Text>
            </TouchableOpacity>
          ) : (
            <ActivityIndicator size="small" color={Colors.primaryLight} />
          )
        ) : null
      )}
      <View>
        <Text style={[styles.blurred, !translation && styles.blurredWaiting]} numberOfLines={4}>
          {translation ?? (source.trim() ? lineSource : 'Your sentence in ' + guessLang + ' shows up here')}
        </Text>
        {!!source.trim() && (
          <View style={styles.hiddenOver} pointerEvents="none">
            <Ionicons name="eye-off-outline" size={15} color={Colors.primaryLight} />
            <Text style={styles.hiddenText}>{translation ? 'Hidden until you check' : 'Translating, kept hidden'}</Text>
          </View>
        )}
      </View>
    </View>
  );

  const tokens = <S extends string>(list: WriteToken<S>[], tappable = true) => (
    <View style={styles.tokens}>
      {list.map((t, i) =>
        t.word ? (
          <TouchableOpacity
            key={i}
            disabled={!tappable}
            onPress={() => lookUp(t.text)}
            style={[styles.token, tokenStyle[t.status as string]]}
            accessibilityRole="button"
            accessibilityLabel={`${t.text}, ${t.status}${t.match && t.match !== t.text ? `, ${t.match}` : ''}`}
          >
            <Text style={[styles.tokenText, tokenTextStyle[t.status as string]]}>{t.text}</Text>
          </TouchableOpacity>
        ) : t.text.trim() ? (
          <Text key={i} style={styles.punct}>
            {t.text.trim()}
          </Text>
        ) : null
      )}
    </View>
  );

  const titleBlock = (
    <View style={sideBySide && styles.titleWide}>
      <Text style={styles.title} numberOfLines={1}>
        {translating ? `Translate from ${to}` : `Write in ${to}`}
      </Text>
      <Text style={styles.subtitle} numberOfLines={1}>
        Today: {formatPoints(todayPoints.points)} {todayPoints.points === 1 ? 'point' : 'points'}
        {todayPoints.sentences ? ` · ${todayPoints.sentences} ${todayPoints.sentences === 1 ? 'sentence' : 'sentences'}` : ''}
      </Text>
    </View>
  );

  const header = (
    <View style={[styles.header, sideBySide && styles.headerWide]}>
      {/* The Song | Quiz | Write switch sits at the top, as in Song and Quiz; wide, all on one row */}
      <View style={[styles.switchRow, sideBySide && styles.switchRowWide]}>{modeSwitch}</View>
      {/* Compact, the To pill names the language and today's points show after Check */}
      {!compact && titleBlock}
      {sideBySide && <View style={styles.flex} />}
      <View style={[styles.langRow, sideBySide && styles.langRowWide]}>
        {/* Translate swaps the pills: the language you learn first, as that's what's pasted */}
        <TouchableOpacity style={styles.langPill} onPress={() => setPicking(translating ? 'to' : 'from')} accessibilityRole="button" accessibilityLabel={translating ? `Translate from ${to}` : `Write from ${from}`}>
          {flag(sourceLang)}
          {(!compact || translating) && <Text style={styles.langText}>{sourceLang}</Text>}
          <Ionicons name="chevron-down" size={13} color={Colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.swap}
          onPress={() => {
            setTab('new');
            switchDirection(translating ? 'write' : 'translate');
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={translating ? `Swap: write in ${to}` : `Swap: translate from ${to}`}
        >
          <Ionicons name="swap-horizontal" size={17} color={Colors.primaryLight} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.langPill} onPress={() => setPicking(translating ? 'from' : 'to')} accessibilityRole="button" accessibilityLabel={translating ? `Translate into ${from}` : `Write in ${to}`}>
          {flag(guessLang)}
          {(!compact || !translating) && <Text style={styles.langText}>{guessLang}</Text>}
          <Ionicons name="chevron-down" size={13} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>
      {compact && (
        <TouchableOpacity
          style={[styles.langPill, tab === 'saved' && styles.pillOn]}
          onPress={() => setTab(tab === 'saved' ? 'new' : 'saved')}
          accessibilityRole="button"
          accessibilityState={{ selected: tab === 'saved' }}
          accessibilityLabel={tab === 'saved' ? 'Back to writing' : 'Saved sentences'}
        >
          <Ionicons name={tab === 'saved' ? 'create-outline' : 'bookmark-outline'} size={14} color={tab === 'saved' ? Colors.white : Colors.textSecondary} />
          <Text style={[styles.langText, tab === 'saved' && ui.chipTextOn]}>{tab === 'saved' ? 'Write' : 'Saved'}</Text>
          {tab !== 'saved' && savedHere.length > 0 && (
            <View style={styles.count}>
              <Text style={styles.countText}>{savedHere.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      )}
    </View>
  );

  const tabs = (
    <View style={styles.tabs}>
      {/* The underlined tabs Write had before the app-wide switch style (LYR-183), as asked back */}
      <TabSwitch
        underline
        selected={tab === 'saved' ? 'saved' : direction}
        onSelect={(key) => {
          if (key === 'saved') return setTab('saved');
          setTab('new');
          switchDirection(key);
        }}
        options={[
          { key: 'write', label: 'Write', icon: 'create-outline' },
          { key: 'translate', label: 'Translate', icon: 'globe-outline' },
          { key: 'saved', label: 'Saved', icon: 'bookmark-outline', badge: savedHere.length },
        ]}
      />
    </View>
  );

  const promptBlock = prompt ? (
    <TouchableOpacity style={styles.promptRow} onPress={() => setPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)])} accessibilityRole="button" accessibilityLabel="Another prompt">
      <Ionicons name="bulb-outline" size={15} color={Colors.warning} />
      <Text style={styles.promptText}>{prompt}</Text>
      <Ionicons name="shuffle" size={15} color={Colors.textSecondary} />
    </TouchableOpacity>
  ) : null;

  const askPrompt = (
    <TouchableOpacity style={[styles.promptAsk, sideBySide && styles.promptAskWide]} onPress={() => setPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)])} accessibilityRole="button">
      <Ionicons name="bulb-outline" size={15} color={sideBySide ? Colors.warning : Colors.textSecondary} />
      <Text style={styles.tip}>
        Stuck for ideas? <Text style={styles.link}>Give me a prompt</Text>
      </Text>
    </TouchableOpacity>
  );

  // Translate: the pasted text's words, each saved one in its level colour, tapped to look up
  const foreignWords = (text: string, big = false) => (
    <View style={styles.tokens}>
      {text.split('\n').map((sentence, li) => (
        <React.Fragment key={li}>
          {compareWriting('', sentence).translation.map((t, i) => {
            if (!t.word) return t.text.trim() ? <Text key={`${li}-${i}`} style={styles.punct}>{t.text.trim()}</Text> : null;
            const saved = findSavedWord(words, t.text, to) ?? findSavedWord(words, t.text.toLowerCase(), to);
            return (
              <TouchableOpacity key={`${li}-${i}`} onPress={() => lookUpForeign(t.text, sentence)} style={styles.foreignWord} accessibilityRole="button" accessibilityLabel={`Look up ${t.text}`}>
                <Text style={[styles.tokenText, big && styles.foreignBig, saved ? { color: getMasteryLevelColor(saved.masteryLevel) } : styles.foreignNew]}>{t.text}</Text>
              </TouchableOpacity>
            );
          })}
        </React.Fragment>
      ))}
    </View>
  );

  const linkChip = !!link.trim() && (
    <TouchableOpacity style={styles.linkChip} onPress={() => void Linking.openURL(linkUrl(link)).catch(() => undefined)} accessibilityRole="link" accessibilityLabel={`Open ${linkLabel(link)}`}>
      <Ionicons name="link-outline" size={13} color={Colors.textSecondary} />
      <Text style={styles.linkText}>{linkLabel(link)}</Text>
    </TouchableOpacity>
  );

  const foundBox = (
    <View style={[styles.box, (editingSource || !source.trim()) && styles.boxFocus, sideBySide && styles.boxSide, compact && styles.boxCompact]}>
      {label(
        to,
        lines.length > 1 && !editingSource ? `FOUND IN THE WILD · ${lines.length} SENTENCES` : 'FOUND IN THE WILD',
        editingSource || !source.trim() ? (
          compact ? undefined : <Text style={styles.labelHint}>{to} text from anywhere</Text>
        ) : (
          <View style={styles.readyRow}>
            <TouchableOpacity onPress={() => setEditingSource(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Edit the text">
              <Ionicons name="pencil" size={15} color={Colors.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity onPress={reset} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear the text">
              <Ionicons name="close" size={17} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        )
      )}
      {editingSource || !source.trim() ? (
        <TextInput
          style={[styles.input, sideBySide && styles.inputSide, compact && styles.inputCompact]}
          value={source}
          onChangeText={setSource}
          onBlur={() => source.trim() && setEditingSource(false)}
          onKeyPress={onKeyPress}
          multiline
          autoFocus={!source && editingSource}
          placeholder={`Paste a sentence or a paragraph in ${to}`}
          placeholderTextColor={Colors.textMuted}
        />
      ) : (
        foreignWords(sourceText, true)
      )}
      {linkOpen && (
        <TextInput
          style={[styles.input, styles.linkInput]}
          value={link}
          onChangeText={setLink}
          onBlur={() => setLinkOpen(false)}
          onSubmitEditing={() => setLinkOpen(false)}
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="Where it's from, e.g. a link"
          placeholderTextColor={Colors.textMuted}
        />
      )}
      <View style={styles.foundRow}>
        {!source.trim() && (
          <TouchableOpacity style={styles.smallOutline} onPress={pasteSource} accessibilityRole="button">
            <Ionicons name="clipboard-outline" size={15} color={Colors.primaryLight} />
            <Text style={styles.outlineText}>Paste</Text>
          </TouchableOpacity>
        )}
        {!linkOpen && (link.trim() ? (
          <>
            {linkChip}
            <TouchableOpacity onPress={() => setLinkOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Change where it's from">
              <Ionicons name="pencil" size={13} color={Colors.textMuted} />
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity style={styles.smallOutline} onPress={() => setLinkOpen(true)} accessibilityRole="button">
            <Ionicons name="link-outline" size={15} color={Colors.primaryLight} />
            <Text style={styles.outlineText}>Add where it's from</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const sourceBox = translating ? foundBox : (
    <View style={[styles.box, sideBySide && styles.boxSide, compact && styles.boxCompact]}>
      {label(from, "WHAT'S ON YOUR MIND", compact ? undefined : <Text style={styles.labelHint}>any language you know</Text>)}
      <TextInput
        style={[styles.input, sideBySide && styles.inputSide, compact && styles.inputCompact]}
        value={source}
        onChangeText={setSource}
        onKeyPress={onKeyPress}
        multiline
        autoFocus={!source}
        placeholder={`Write a sentence or a few lines in ${from}`}
        placeholderTextColor={Colors.textMuted}
      />
    </View>
  );

  const buildLink = (
    <TouchableOpacity
      style={[styles.promptAsk, !translation && styles.disabled]}
      disabled={!translation}
      onPress={startBuilding}
      accessibilityRole="button"
      accessibilityLabel="Build it from words: pick DeepL's scrambled words in order"
    >
      <Ionicons name="extension-puzzle-outline" size={15} color={Colors.textSecondary} />
      <Text style={styles.tip}>
        Don't know where to begin? <Text style={styles.link}>Build it from words</Text>
      </Text>
    </TouchableOpacity>
  );

  const translationBox = (
    <View style={[styles.box, styles.boxFocus, sideBySide && styles.boxSide, compact && styles.boxCompact]}>
      {label(guessLang, lines.length > 1 ? `MY TRANSLATION · ${translating ? 'SENTENCE' : 'LINE'} ${lineIndex + 1} OF ${lines.length}` : 'MY TRANSLATION')}
      {lines.length > 1 && (translating ? foreignWords(lineSource) : <Text style={styles.sourceNow}>{lineSource}</Text>)}
      {tiles ? (
        <View style={styles.builtRow}>
          {picked.length === 0 && <Text style={styles.builtEmpty}>Tap the words below in order</Text>}
          {picked.map((i, at) => (
            <TouchableOpacity
              key={i}
              style={[styles.tile, styles.tileOn]}
              onPress={() => pickTiles(picked.filter((_, k) => k !== at))}
              accessibilityRole="button"
              accessibilityLabel={`${tiles[i]}, tap to put back`}
            >
              <Text style={styles.tileText}>{tiles[i]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <TextInput
          ref={guessRef}
          style={[styles.input, sideBySide && styles.inputSide, compact && styles.inputCompact]}
          value={guess}
          onChangeText={setGuess}
          onKeyPress={onKeyPress}
          multiline
          autoCapitalize="sentences"
          autoCorrect={false}
          placeholder={translating ? (source.trim() ? `Say it in ${from}` : `Then say it in ${from} here`) : source.trim() ? `Write it in ${to}` : `Then try it in ${to} here`}
          placeholderTextColor={Colors.textMuted}
        />
      )}
      {/* Side by side, Build it from words sits at the foot of the box it fills */}
      {sideBySide && !tiles && (
        <>
          <View style={styles.flex} />
          {buildLink}
        </>
      )}
    </View>
  );

  const bank = tiles ? (
    <View style={styles.bank}>
      <View style={styles.builtRow}>
        {tiles.map((word, i) =>
          picked.includes(i) ? (
            <View key={i} style={[styles.tile, styles.tileUsed]}>
              <Text style={[styles.tileText, styles.tileTextUsed]}>{word}</Text>
            </View>
          ) : (
            <TouchableOpacity key={i} style={styles.tile} onPress={() => pickTiles([...picked, i])} accessibilityRole="button">
              <Text style={styles.tileText}>{word}</Text>
            </TouchableOpacity>
          )
        )}
      </View>
      <View style={styles.bankFoot}>
        <Text style={styles.tip}>Half points, as the words are given</Text>
        <TouchableOpacity onPress={stopBuilding} hitSlop={8} style={styles.readyRow} accessibilityRole="button">
          <Ionicons name="create-outline" size={14} color={Colors.primaryLight} />
          <Text style={styles.link}>Type instead</Text>
        </TouchableOpacity>
      </View>
    </View>
  ) : null;

  const writeTip = (
    <Text style={[styles.tip, sideBySide && styles.flex]}>
      {translating
        ? `DeepL translates it into ${from} in the background and stays blurred until you check. Then the ${to} words you understood turn green. Tap any word to look it up; Hint adds the next missing word (no points for it). Long text goes a sentence at a time.`
        : 'DeepL translates in the background as you type and stays blurred until you check. Hint adds the next missing word (no points for it). Several lines are checked one at a time.'}
    </Text>
  );

  const checkButtons = (
    <View style={[styles.buttons, sideBySide && styles.buttonsWide]}>
      {sideBySide && writeTip}
      <TouchableOpacity style={[styles.outline, (!translation || !!tiles) && styles.disabled]} disabled={!translation || !!tiles} onPress={hint} accessibilityRole="button" accessibilityLabel="Hint: add the next missing word">
        <Ionicons name="bulb-outline" size={16} color={Colors.primaryLight} />
        <Text style={styles.outlineText}>Hint</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.primary, sideBySide ? styles.primaryWide : styles.flex, (!guess.trim() || !source.trim()) && styles.disabled]}
        disabled={!canCheck}
        onPress={checkNow}
        accessibilityRole="button"
      >
        {checking ? (
          <View style={styles.readyRow}>
            <ActivityIndicator size="small" color={Colors.white} />
            <Text style={styles.primaryText}>Waiting for DeepL…</Text>
          </View>
        ) : (
          <View style={styles.readyRow}>
            <Text style={styles.primaryText}>Check</Text>
            {Platform.OS === 'web' && sideBySide && <Text style={styles.shortcut}>Ctrl ⏎</Text>}
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  /* ─── Steps ─────────────────────────────────────── */
  const writeStep = sideBySide ? (
    <>
      {!translating && (promptBlock ?? askPrompt)}
      <View style={styles.sideRow}>
        {sourceBox}
        {translationBox}
      </View>
      {bank}
      {deeplCard}
      {checkButtons}
    </>
  ) : (
    <>
      {!translating && promptBlock}
      {sourceBox}
      {deeplCard}
      {translationBox}
      {bank ?? buildLink}
      {checkButtons}
      {writeTip}
      {!prompt && !translating && askPrompt}
    </>
  );

  const translateResult = result && result.result.foreign !== undefined && (
    <>
      <View style={styles.scoreCard}>
        <View style={styles.scoreRow}>
          <Text style={styles.scoreBig}>+{formatPoints(result.result.points)}</Text>
          <View style={styles.flex}>
            <ScoreBar result={result.result} />
            <View style={styles.legend}>
              <Legend color={Colors.success} text={result.result.foreign ? `${result.result.right} understood` : `${result.result.right} right`} />
              {result.result.close > 0 && <Legend color={Colors.warning} text={`${result.result.close} close`} />}
              {result.result.hinted > 0 && <Legend color={Colors.primaryLight} text={`${result.result.hinted} hinted`} />}
              {result.result.missed > 0 && <Legend color={Colors.danger} text={`${result.result.missed} missed`} />}
              {result.result.built && <Legend color={Colors.textMuted} text="built from words, half points" />}
            </View>
          </View>
        </View>
      </View>
      <View style={styles.box}>
        {label(to, 'FOUND IN THE WILD', linkChip || undefined)}
        {result.result.foreign ? tokens(result.result.translation) : foreignWords(result.source)}
        {toSave.length > 0 && (
          <TouchableOpacity style={styles.promptAsk} onPress={saveNewWords} accessibilityRole="button" accessibilityLabel={`Save ${toSave.join(', ')}`}>
            <Ionicons name="add" size={15} color={Colors.primaryLight} />
            <Text style={styles.tip}>
              <Text style={styles.link}>{toSave.length === 1 ? 'Save the new word' : `Save ${toSave.length} new words`}</Text> {toSave.join(', ')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={sideBySide ? styles.sideRow : styles.stack}>
        <View style={[styles.box, sideBySide && styles.flex]}>
          {label(from, 'DEEPL')}
          {result.result.foreign ? <Text style={styles.plainLine}>{result.translation}</Text> : tokens(result.result.translation, false)}
        </View>
        <View style={[styles.box, sideBySide && styles.flex]}>
          {label(from, 'MY TRANSLATION')}
          {result.result.foreign ? <Text style={styles.plainLine}>{guess}</Text> : tokens(result.result.guess, false)}
        </View>
      </View>
      {gains.length > 0 && <WritePoints gains={gains} understood />}
      <Text style={styles.tip}>
        {result.result.foreign
          ? `Green ${to} words came back when DeepL put yours into ${to}, so you understood them. Close (yellow) came back in another form, worth half a point. ${isWide ? 'Click' : 'Tap'} any word to look it up or save it.`
          : `DeepL couldn't put yours back into ${to} in time, so it's compared with DeepL's ${from} word by word.`}
      </Text>
    </>
  );

  const resultStep = result && (translating ? translateResult : (
    <>
      <View style={styles.scoreCard}>
        <View style={styles.scoreRow}>
          <Text style={styles.scoreBig}>+{formatPoints(result.result.points)}</Text>
          <View style={styles.flex}>
            <ScoreBar result={result.result} />
            <View style={styles.legend}>
              <Legend color={Colors.success} text={result.result.accepted ? `all ${result.result.right} right` : `${result.result.right} right`} />
              {result.result.close > 0 && <Legend color={Colors.warning} text={`${result.result.close} close`} />}
              {result.result.hinted > 0 && <Legend color={Colors.primaryLight} text={`${result.result.hinted} hinted`} />}
              {result.result.missed > 0 && <Legend color={Colors.danger} text={`${result.result.missed} missed`} />}
              {result.result.built && <Legend color={Colors.textMuted} text="built from words, half points" />}
            </View>
          </View>
        </View>
        <Text style={styles.sourceHint}>
          {getFlagForLanguage(from)} {result.source}
        </Text>
      </View>
      {result.result.accepted && (
        <View style={styles.sameBanner}>
          <Ionicons name="checkmark-circle-outline" size={18} color={Colors.success} />
          <Text style={styles.sameText}>
            Same meaning, said another way. Yours reads back as: <Text style={styles.sameQuote}>{result.back}</Text>
          </Text>
        </View>
      )}
      <View style={sideBySide ? styles.sideRow : styles.stack}>
      <View style={[styles.box, sideBySide && styles.flex]}>
        {label(to, result.result.accepted ? 'DEEPL · ANOTHER WAY TO SAY IT' : 'DEEPL')}
        {tokens(result.result.accepted ? result.result.translation.map((t) => ({ ...t, status: undefined })) : result.result.translation)}
        {result.result.orderDiffers && (
          <View style={styles.orderChip}>
            <Ionicons name="swap-horizontal" size={13} color={Colors.textSecondary} />
            <Text style={styles.orderText}>The word order differs from yours</Text>
          </View>
        )}
      </View>
      <View style={[styles.box, sideBySide && styles.flex]}>
        {label(to, 'MY TRANSLATION')}
        {tokens(result.result.guess)}
      </View>
      </View>
      {gains.length > 0 && <WritePoints gains={gains} />}
      <Text style={styles.tip}>
        {isWide ? 'Click any word to see it on the right.' : 'Tap any word to look it up or save it.'} Close (yellow) is the right word in another form, worth half a point.
      </Text>
    </>
  ));

  const savedList = (
    <>
      {savedHere.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="bookmark-outline" size={28} color={Colors.textMuted} />
          <Text style={styles.tip}>Sentences you save in {to}, written or translated, show up here.</Text>
        </View>
      ) : (
        savedHere.map((entry) => (
          <SavedEntry key={entry.id} entry={entry} sameWord={sameWord} onOpen={() => openEntry(entry)} onRetry={() => retryEntry(entry)} onRemove={() => unsave(entry.id)} />
        ))
      )}
    </>
  );

  const savedPanel = (
    <View style={styles.flex}>
      <View style={styles.panelHeader}>
        <Ionicons name="bookmark-outline" size={16} color={Colors.text} />
        <Text style={styles.panelTitle} numberOfLines={1}>
          Saved in {to}
        </Text>
        {savedHere.length > 0 && (
          <View style={styles.count}>
            <Text style={styles.countText}>{savedHere.length}</Text>
          </View>
        )}
      </View>
      {savedHere.length > 0 && <Text style={[styles.tip, styles.panelSub]}>Recall each one before you reveal it.</Text>}
      <ScrollView style={styles.flex} contentContainerStyle={styles.panelBody}>
        {savedList}
      </ScrollView>
    </View>
  );

  // Word Details sits on the right whenever Learn hosts it (wide web), over the boxes when there's no panel
  const showLookup = isWide && lookupOpen && !!lookupPanel;

  return (
    <View style={styles.container} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      <View style={[styles.flex, styles.row]}>
      <View style={[styles.flex, styles.main]}>
      {header}
      {!sideBySide && tabs}
      <ScrollView style={styles.flex} contentContainerStyle={[styles.body, sideBySide && styles.bodyWide]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {tab === 'saved' ? savedList : step === 'write' ? writeStep : resultStep}
      </ScrollView>
      {tab === 'new' && step === 'result' && (
        <View style={[styles.dock, sideBySide && styles.dockWide]}>
          <TouchableOpacity style={styles.outline} onPress={isSaved && savedId ? () => unsave(savedId) : save} accessibilityRole="button" accessibilityLabel={isSaved ? 'Remove from Saved' : 'Save'}>
            <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={16} color={Colors.primaryLight} />
            <Text style={styles.outlineText}>{isSaved ? 'Saved' : 'Save'}</Text>
          </TouchableOpacity>
          {sideBySide && <View style={styles.flex} />}
          <TouchableOpacity style={styles.outline} onPress={retry} accessibilityRole="button" accessibilityLabel="Try again">
            <Ionicons name="refresh" size={16} color={Colors.primaryLight} />
            {sideBySide && <Text style={styles.outlineText}>Try again</Text>}
          </TouchableOpacity>
          {lastLine ? (
            <TouchableOpacity style={[styles.primary, sideBySide ? styles.primaryWide : styles.flex]} onPress={reset} accessibilityRole="button">
              <Text style={styles.primaryText}>{translating ? 'Translate another' : 'Write another'}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={[styles.primary, sideBySide ? styles.primaryWide : styles.flex, styles.rowCenter]} onPress={nextLine} accessibilityRole="button">
              <Text style={styles.primaryText}>
                {translating ? 'Next sentence' : 'Next line'} {lineIndex + 2}/{lines.length}
              </Text>
              <Ionicons name="arrow-forward" size={16} color={Colors.white} />
            </TouchableOpacity>
          )}
        </View>
      )}
      </View>
      {panel && <View style={styles.panel}>{showLookup ? lookupPanel : savedPanel}</View>}
      </View>
      {!panel && showLookup && <View style={styles.lookupOver}>{lookupPanel}</View>}
      <DeepLWorker from={sourceLang} to={guessLang} text={sourceText} reloadKey={reloadKey} flushKey={flushKey} onTranslation={(s, text) => setDeepl({ source: s, text, dir: direction })} />
      {/* Yours back into the pasted text's language: another way of saying it (Write), the words understood (Translate) */}
      <DeepLWorker from={guessLang} to={sourceLang} text={step === 'write' ? guess : ''} reloadKey={reloadKey} flushKey={flushKey} onTranslation={(s, text) => setBack({ source: s, text, dir: direction })} />
      {picking && (
        <LanguageSelect
          value={picking === 'from' ? from : to}
          open
          onClose={() => setPicking(null)}
          priorityLanguages={writePickerLanguages(entries, from, to, songLanguage)}
          onValueChange={(language) => {
            setSettings(picking === 'from' ? { ...settings, from: language } : { ...settings, to: language });
            setPicking(null);
          }}
        />
      )}
      {toast && (
        <View style={[styles.toast, tab === 'new' && step === 'result' && styles.toastOverDock]} pointerEvents="box-none">
          <Toast message={toast.message} onUndo={toast.undo} />
        </View>
      )}
    </View>
  );
}


/** A saved entry's result, taken as all right when it read back as what was written */
function entryResult(entry: WriteEntry, sameWord: (a: string, b: string) => boolean): WriteResult {
  if (entry.mode === 'translate') {
    const read = compareTranslating(entry.source, entry.guess, entry.translation, entry.back, { hints: entry.hints, sameWord });
    return entry.built ? builtFromWords(read) : read;
  }
  const plain = compareWriting(entry.guess, entry.translation, { hints: entry.hints, sameWord });
  const read = shouldAccept(plain, entry.back, entry.source) ? acceptWriting(plain) : plain;
  return entry.built ? builtFromWords(read) : read;
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

/** Right, close, hinted and missed words as one bar, growing in when shown */
function ScoreBar({ result }: { result: WriteResult }) {
  const total = Math.max(result.total, 1);
  const parts = [
    { value: result.right, color: Colors.success },
    { value: result.close, color: Colors.warning },
    { value: result.hinted, color: Colors.primaryLight },
    { value: result.missed, color: Colors.danger },
  ];
  return (
    <View style={styles.bar}>
      {parts.map((p, i) => (p.value ? <BarPart key={i} share={p.value / total} color={p.color} /> : null))}
    </View>
  );
}

function BarPart({ share, color }: { share: number; color: string }) {
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withTiming(share * 100, { duration: 500 });
  }, [share]);
  const style = useAnimatedStyle(() => ({ width: `${width.value}%` }));
  return <Animated.View style={[styles.barPart, { backgroundColor: color }, style]} />;
}

// When each saved sentence was revealed. In memory only, so a new app start shows Try again again
const revealedAt = new Map<string, number>();

function SavedEntry({
  entry,
  sameWord,
  onOpen,
  onRetry,
  onRemove,
}: {
  entry: WriteEntry;
  sameWord: (a: string, b: string) => boolean;
  onOpen: () => void;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const result = useMemo(() => entryResult(entry, sameWord), [entry]);
  // The translation stays blurred until revealed, so the sentence can be recalled first
  const [revealed, setRevealed] = useState(false);
  // Try again is hidden for a while after the translation was seen, as it would be no recall
  const [, setTick] = useState(0);
  // Newly saved sentences wait 12 hours, so it is recalled and not just repeated
  const cooldown = Math.max(retryCooldownLeft(revealedAt.get(entry.id), Date.now()), savedWaitLeft(entry.at, Date.now()));
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setTick((n) => n + 1), Math.min(cooldown + 50, 60000));
    return () => clearTimeout(timer);
  }, [cooldown > 0, Math.floor(Date.now() / 60000)]);
  const reveal = () => {
    revealedAt.set(entry.id, Date.now());
    setRevealed(true);
    setTick((n) => n + 1);
  };
  const share = result.total ? result.points / result.total : 0;
  const tone = share >= 0.75 ? Colors.success : share >= 0.4 ? Colors.warning : Colors.danger;
  const day = new Date(entry.at);
  const when =
    localDayOf(entry.at) === localDayOf(Date.now())
      ? 'Today'
      : localDayOf(entry.at) === localDayOf(Date.now() - 86400000)
        ? 'Yesterday'
        : day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <View style={styles.entry}>
      {entry.mode === 'translate' && (
        <View style={styles.entryKind}>
          <Ionicons name="globe-outline" size={13} color={Colors.textSecondary} />
          <Text style={styles.entryKindText}>Translated</Text>
          {!!entry.link && (
            <TouchableOpacity style={styles.linkChip} onPress={() => void Linking.openURL(linkUrl(entry.link!)).catch(() => undefined)} accessibilityRole="link" accessibilityLabel={`Open ${linkLabel(entry.link)}`}>
              <Ionicons name="link-outline" size={12} color={Colors.textSecondary} />
              <Text style={styles.linkText}>{linkLabel(entry.link)}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {entry.mode === 'translate' && revealed && result.foreign ? (
        <View style={styles.tokens}>
          {result.translation.map((t, i) =>
            t.word ? (
              <View key={i} style={[styles.token, styles.tokenSmall, tokenStyle[t.status as string]]}>
                <Text style={[styles.tokenTextSmall, tokenTextStyle[t.status as string]]}>{t.text}</Text>
              </View>
            ) : t.text.trim() ? (
              <Text key={i} style={styles.punctSmall}>
                {t.text.trim()}
              </Text>
            ) : null
          )}
        </View>
      ) : (
        <Text style={[styles.entrySource, entry.mode === 'translate' && styles.plainLine]}>{entry.source}</Text>
      )}
      {entry.mode === 'translate' ? (
        revealed ? (
          <TouchableOpacity onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open the result">
            <Text style={styles.plainLine}>{entry.translation}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={reveal} accessibilityRole="button" accessibilityLabel="Reveal the translation">
            <Text style={[styles.blurred, styles.blurredSmall]} numberOfLines={3}>
              {entry.translation}
            </Text>
          </TouchableOpacity>
        )
      ) : revealed ? (
        <TouchableOpacity onPress={onOpen} style={styles.tokens} accessibilityRole="button" accessibilityLabel="Open the result">
          {(result.accepted ? result.guess : result.translation).map((t, i) =>
            t.word ? (
              <View key={i} style={[styles.token, styles.tokenSmall, tokenStyle[t.status as string]]}>
                <Text style={[styles.tokenTextSmall, tokenTextStyle[t.status as string]]}>{t.text}</Text>
              </View>
            ) : t.text.trim() ? (
              <Text key={i} style={styles.punctSmall}>
                {t.text.trim()}
              </Text>
            ) : null
          )}
        </TouchableOpacity>
      ) : (
        <TouchableOpacity onPress={reveal} accessibilityRole="button" accessibilityLabel="Reveal the translation">
          <Text style={[styles.blurred, styles.blurredSmall]} numberOfLines={3}>
            {result.accepted ? entry.guess : entry.translation}
          </Text>
        </TouchableOpacity>
      )}
      <View style={styles.entryMeta}>
        <View style={[styles.scoreChip, { backgroundColor: tone + '26' }]}>
          <Text style={[styles.scoreChipText, { color: tone }]}>
            {formatPoints(result.points)}/{result.total}
          </Text>
        </View>
        <Text style={styles.entryWhen}>{when}</Text>
        <View style={styles.flex} />
        <TouchableOpacity style={styles.smallButton} onPress={() => (revealed ? setRevealed(false) : reveal())} hitSlop={6} accessibilityRole="button">
          <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={14} color={Colors.primaryLight} />
          <Text style={styles.smallButtonText}>{revealed ? 'Hide' : 'Reveal'}</Text>
        </TouchableOpacity>
        {cooldown === 0 ? (
          <TouchableOpacity style={styles.smallButton} onPress={onRetry} hitSlop={6} accessibilityRole="button" accessibilityLabel="Try it again">
            <Ionicons name="refresh" size={14} color={Colors.primaryLight} />
            <Text style={styles.smallButtonText}>Try again</Text>
          </TouchableOpacity>
        ) : (
          <View style={[styles.smallButton, styles.smallButtonDisabled]} accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityLabel={`Try again in ${formatWaitLeft(cooldown)}`}>
            <Ionicons name="refresh" size={14} color={Colors.textMuted} />
            <Text style={[styles.smallButtonText, { color: Colors.textMuted }]}>{formatWaitLeft(cooldown)}</Text>
          </View>
        )}
        <TouchableOpacity onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel="Delete from Saved">
          <Ionicons name="trash-outline" size={17} color={Colors.danger} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const tokenStyle: Record<string, object> = StyleSheet.create({
  right: { backgroundColor: 'rgba(0,184,148,0.14)' },
  close: { backgroundColor: 'rgba(253,203,110,0.15)' },
  hinted: { backgroundColor: 'rgba(162,155,254,0.15)' },
  wrong: { backgroundColor: 'rgba(255,107,107,0.15)', borderBottomWidth: 1.5, borderColor: Colors.danger },
  missed: { backgroundColor: 'rgba(255,107,107,0.15)', borderBottomWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.danger },
});
const tokenTextStyle: Record<string, object> = StyleSheet.create({
  // DeepL's line shown as another way to say it has no marks
  undefined: { color: Colors.text },
  right: { color: Colors.success },
  close: { color: Colors.warning },
  hinted: { color: Colors.primaryLight },
  wrong: { color: Colors.danger },
  missed: { color: Colors.danger },
});

const styles = StyleSheet.create({
  pointsBox: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  pointsHeader: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  pointsSubtitle: { flexShrink: 1, fontSize: 12, color: Colors.textMuted },
  pointsMeaning: { flex: 1, fontSize: 12, color: Colors.textMuted },
  pointsNone: { color: Colors.textSecondary },
  pointsChipNone: { color: Colors.textSecondary, backgroundColor: 'rgba(160, 160, 184, 0.12)' },
  pointsTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  pointsWord: { gap: 6 },
  pointsWordRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointsDot: { width: 8, height: 8, borderRadius: 4 },
  pointsWordText: { fontSize: 15, fontWeight: '700', color: Colors.text },
  pointsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointsName: { width: 118, fontSize: 14, color: Colors.success },
  pointsChip: { minWidth: 44, fontSize: 12, fontWeight: '700', textAlign: 'center', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden', color: Colors.success, backgroundColor: 'rgba(0, 184, 148, 0.15)' },
  container: { flex: 1, backgroundColor: Colors.background },
  row: { flexDirection: 'row' },
  main: { minWidth: 0 },
  stack: { gap: 10 },
  // Wide web and landscape (LYR-144)
  headerWide: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 6 },
  switchRowWide: { marginBottom: 0 },
  titleWide: { flexShrink: 1 },
  langRowWide: { marginTop: 0 },
  bodyWide: { paddingHorizontal: 20, paddingTop: 10, gap: 14 },
  sideRow: { flexDirection: 'row', gap: 14, alignItems: 'stretch' },
  boxSide: { flex: 1, minWidth: 0, minHeight: 200, paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  inputSide: { fontSize: 17, lineHeight: 25, minHeight: 120 },
  promptAskWide: { marginTop: 0, alignSelf: 'flex-start' },
  buttonsWide: { alignItems: 'center', gap: 12 },
  primaryWide: { width: 220 },
  pillOn: ui.chipOn,
  boxCompact: { minHeight: 130, paddingVertical: 10 },
  inputCompact: { minHeight: 60 },
  shortcut: { fontSize: 11.5, fontWeight: '500', color: 'rgba(255,255,255,0.75)', marginLeft: 4 },
  dockWide: { paddingHorizontal: 20 },
  panel: { width: WRITE_PANEL_SIZE, borderLeftWidth: 1, borderLeftColor: Colors.border, backgroundColor: '#13131F' },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 16 },
  panelTitle: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: Colors.text },
  panelSub: { paddingHorizontal: 16, marginTop: 4 },
  panelBody: { padding: 12, gap: 10, paddingBottom: 24 },
  lookupOver: { position: 'absolute', top: 0, right: 0, bottom: 0, width: '50%', minWidth: 340, maxWidth: 440, borderLeftWidth: 1, borderLeftColor: Colors.border, backgroundColor: Colors.background },
  flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 2 },
  title: { fontSize: 18, fontWeight: '700', color: Colors.text },
  subtitle: { fontSize: 14, color: Colors.textSecondary, marginTop: 2 },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  langPill: { ...ui.chip, paddingHorizontal: 10 },
  // Translate (LYR-190)
  swap: { width: 34, height: 32, borderRadius: 16, borderWidth: 1, borderColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  foreignWord: { paddingHorizontal: 1 },
  foreignBig: { fontSize: 18, lineHeight: 27 },
  foreignNew: { color: Colors.text },
  foundRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  smallOutline: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, borderWidth: 1.5, borderColor: Colors.primary, paddingVertical: 6, paddingHorizontal: 10 },
  linkChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 11, borderWidth: 1, borderColor: Colors.border, paddingVertical: 2, paddingHorizontal: 8 },
  linkText: { fontSize: 12.5, color: Colors.textSecondary },
  linkInput: { minHeight: 0, fontSize: 15 },
  plainLine: { fontSize: 16, lineHeight: 23, color: Colors.text },
  entryKind: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  entryKindText: { fontSize: 12, color: Colors.textSecondary },
  langText: ui.chipText,
  flag: { fontSize: 13 },
  switchRow: { flexDirection: 'row', marginBottom: 14 },
  tabs: { marginTop: 10 },
  count: ui.count,
  countText: ui.countText,
  body: { padding: 12, gap: 10, paddingBottom: 24 },
  // Write mode locked on the web until the extension is connected (LYR-184)
  lockBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  lockCard: { width: '100%', maxWidth: 460, alignItems: 'center', gap: 12, padding: 20, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  lockTitle: { fontSize: 18, fontWeight: '700', color: Colors.text, textAlign: 'center' },
  lockText: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary, textAlign: 'center' },
  lockChecking: { alignItems: 'center' },
  lockButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  box: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11, gap: 6 },
  boxFocus: { borderColor: Colors.primary, borderWidth: 1.5 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: ui.sectionLabel,
  labelHint: { fontSize: 11.5, color: Colors.textMuted },
  input: { fontSize: 16, lineHeight: 23, color: Colors.text, minHeight: 48, padding: 0, textAlignVertical: 'top' },
  sourceNow: { fontSize: 14, color: Colors.textSecondary },
  rowCenter: { flexDirection: 'row', gap: 6 },
  readyRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ready: { fontSize: 12, fontWeight: '600', color: Colors.success },
  retry: { fontSize: 12, fontWeight: '600', color: Colors.primaryLight },
  // Blurred the way Learn blurs a hidden translation (a shadow-only text shows as dark text on Android)
  blurred: { fontSize: 16, lineHeight: 24, color: Colors.text, filter: 'blur(5px)' },
  blurredSmall: { fontSize: 15, lineHeight: 21 },
  smallButton: { ...ui.outlineButtonCompact, minHeight: 28, gap: 4, paddingHorizontal: 8 },
  smallButtonDisabled: ui.disabled,
  smallButtonText: ui.outlineCompactText,
  blurredWaiting: { color: Colors.textMuted },
  hiddenOver: { ...StyleSheet.absoluteFillObject, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  hiddenText: { fontSize: 13, fontWeight: '600', color: Colors.primaryLight },
  tip: { fontSize: 12.5, lineHeight: 18, color: Colors.textSecondary },
  center: { textAlign: 'center' },
  link: { fontSize: 12.5, color: Colors.primaryLight, fontWeight: '700' },
  promptAsk: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  promptRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(253,203,110,0.35)', backgroundColor: 'rgba(253,203,110,0.08)', paddingHorizontal: 12, paddingVertical: 9 },
  promptText: { flex: 1, fontSize: 14, color: Colors.text },
  buttons: { flexDirection: 'row', gap: 8 },
  primary: { backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 15, fontWeight: '700', color: Colors.white },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, borderColor: Colors.primary, paddingVertical: 10, paddingHorizontal: 12 },
  outlineText: { fontSize: 15, color: Colors.primaryLight },
  disabled: { opacity: 0.45 },
  dock: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.background },
  scoreCard: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.card, padding: 12, gap: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreBig: { fontSize: 28, fontWeight: '700', color: Colors.success },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.surfaceLight, gap: 2 },
  barPart: { height: '100%' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 2 },
  legendText: { fontSize: 12, color: Colors.textSecondary },
  sourceHint: { fontSize: 12.5, fontStyle: 'italic', color: Colors.textMuted },
  tokens: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, rowGap: 7 },
  token: { borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1 },
  tokenText: { fontSize: 17, lineHeight: 24 },
  punct: { fontSize: 17, lineHeight: 24, color: Colors.textSecondary, marginLeft: -4 },
  tokenSmall: { paddingHorizontal: 3, paddingVertical: 0 },
  tokenTextSmall: { fontSize: 15, lineHeight: 21 },
  punctSmall: { fontSize: 15, lineHeight: 21, color: Colors.textSecondary, marginLeft: -4 },
  sameBanner: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 9, backgroundColor: 'rgba(0,184,148,0.1)', borderWidth: 1, borderColor: 'rgba(0,184,148,0.35)' },
  sameText: { flex: 1, fontSize: 13.5, lineHeight: 19, color: Colors.text },
  sameQuote: { fontSize: 13.5, fontStyle: 'italic', color: Colors.textSecondary },
  orderChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: Colors.surfaceLight, borderRadius: Radius.badge, paddingHorizontal: 9, paddingVertical: 4, marginTop: 2 },
  orderText: { fontSize: 12, color: Colors.textSecondary },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40 },
  entry: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11, gap: 6 },
  entrySource: { fontSize: 13, color: Colors.textSecondary },
  entryMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  scoreChip: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  scoreChipText: { fontSize: 11.5, fontWeight: '700' },
  toast: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  toastOverDock: { bottom: 76 },
  entryWhen: { fontSize: 12, color: Colors.textMuted },
  builtRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 36, alignItems: 'center' },
  builtEmpty: { fontSize: 14, color: Colors.textMuted },
  bank: { gap: 8, paddingHorizontal: 2 },
  bankFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tile: { borderRadius: Radius.tile, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceLight, paddingHorizontal: 10, paddingVertical: 6 },
  tileOn: ui.tileOn,
  tileUsed: { opacity: 0.25 },
  tileText: { fontSize: 16, color: Colors.text },
  tileTextUsed: { color: Colors.textMuted },
});

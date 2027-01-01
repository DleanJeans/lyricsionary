import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRtlLanguage } from '../constants/languages';
import { Colors, ui } from '../constants/theme';
import { useIsWide } from '../hooks/useLayout';
import { useKeyboardUp } from '../hooks/useKeyboardUp';
import { isLanguage } from '../languages';
import { KOREAN, RUSSIAN, type AlphabetId } from '../languages/alphabets';
import { canSignIn } from '../services/cloudAuth';
import { finishProfileSetup, profileHasContent, syncedNative, type SetupStart } from '../services/profileSetup';
import { signIn, useSyncStatus } from '../services/sync/cloudSync';
import { appBack } from '../utils/appBack';
import { fitScale, setupLanguages, startLabel } from '../utils/profileSetup';
import { readsCyrillic } from '../utils/alphabetSetting';
import { setupLines } from '../utils/setupLines';
import { describeSyncProgress } from '../utils/syncProgress';
import Collapse from './Collapse';
import LanguageSearchInput from './LanguageSearchInput';
import SwipeBack from './SwipeBack';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

type Step = 'native' | 'learn';

/** Comes in from where it's told, fading; a new `key` plays it again */
function ComeIn({ x = 0, y = 0, fill, children }: { x?: number; y?: number; fill?: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [p]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateX: (1 - p.value) * x }, { translateY: (1 - p.value) * y }] }));
  return <Animated.View style={[fill && styles.fill, style]}>{children}</Animated.View>;
}

/** Rows of blank lyrics around the line, as on the app's icon: the widths of the words, and how far left the row starts */
const BARS: { words: number[]; left: number }[] = [
  { words: [90, 140, 70, 110], left: -60 },
  { words: [130, 60, 120, 90], left: -25 },
  { words: [60, 130, 90, 170], left: -20 },
  { words: [110, 60, 150, 80], left: -46 },
  { words: [90, 150, 60, 120], left: -34 },
  { words: [140, 70, 110, 100], left: -12 },
  { words: [70, 120, 100, 140], left: -40 },
  { words: [110, 90, 150, 60], left: -70 },
];

function Bars({ from, to, wide }: { from: number; to: number; wide: boolean }) {
  return BARS.slice(from, to).map(({ words, left }) => (
    <View key={left} style={[styles.bars, { gap: wide ? 15 : 9, marginLeft: left }]}>
      {[...words, ...words].map((width, i) => <View key={i} style={{ width, height: wide ? 20 : 12, borderRadius: 11, backgroundColor: '#2C2C49' }} />)}
    </View>
  ));
}

/** One line whatever its length: a long one is drawn smaller, so the picture keeps its height in every language */
function OneLine({ children }: { children: React.ReactNode }) {
  const [room, setRoom] = useState(0);
  const [needs, setNeeds] = useState(0);
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <View style={styles.endless}>
        <View
          onLayout={(e) => setNeeds(e.nativeEvent.layout.width)}
          style={[styles.oneLine, { opacity: room && needs ? 1 : 0, transform: [{ scale: fitScale(room, needs) }] }]}
        >
          {children}
        </View>
      </View>
    </View>
  );
}

/** A lyric line in the language being learned over the native one: what the two questions are for */
function Preview({ native, learning, wide, top }: { native: string; learning?: string; wide: boolean; top: number }) {
  const { language, line, meaning } = setupLines(native, learning);
  const rtl = isRtlLanguage(language);
  const size = wide ? 36 : 23;
  const word = { fontSize: size, lineHeight: Math.round(size * 1.35), fontWeight: '700' as const, color: Colors.text };
  // A word each: the picked out one is a box of its own
  const words = (text: string) => text.split(' ').filter(Boolean);
  const space = Math.round(size * 0.26);
  return (
    <View style={[styles.preview, wide ? styles.previewWide : { paddingTop: top + 14, paddingBottom: 14 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Bars from={wide ? 0 : 2} to={4} wide={wide} />
      <View style={wide ? styles.saysWide : styles.says}>
        <ComeIn key={language} y={8}>
          <OneLine>
            <View style={[styles.line, rtl && styles.rtl]}>
              {words(line[0]).map((w) => <Text key={w} style={[word, { marginEnd: space }]}>{w}</Text>)}
              <View style={[styles.picked, line[2].startsWith(' ') && (rtl ? { marginLeft: space } : { marginRight: space })]}>
                <Text style={word}>{line[1]}</Text>
              </View>
              {words(line[2]).map((w, i) => <Text key={i} style={[word, rtl ? { marginLeft: space } : { marginRight: space }]}>{w}</Text>)}
            </View>
          </OneLine>
        </ComeIn>
        <ComeIn key={`${language} in ${native}`} y={8}>
          <OneLine>
            <Text style={wide ? styles.meaningWide : styles.meaning}>
              {meaning ? <>{meaning[0]}<Text style={[wide ? styles.meaningWide : styles.meaning, styles.meaningWord]}>{meaning[1]}</Text>{meaning[2]}</> : ' '}
            </Text>
          </OneLine>
        </ComeIn>
      </View>
      <Bars from={4} to={wide ? 8 : 6} wide={wide} />
    </View>
  );
}

interface RowProps {
  language: { name: string; flag: string };
  on: boolean;
  /** Several can be ticked, in squares; else one, in a circle */
  several: boolean;
  half: boolean;
  onPress: (language: string) => void;
  /** Under it while it's picked */
  children?: React.ReactNode;
}

const Row = memo(function Row({ language, on, several, half, onPress, children }: RowProps) {
  return (
    <View style={half ? styles.half : undefined}>
      <View style={[styles.row, on && styles.rowOn]}>
        <TouchableOpacity
          style={styles.rowButton}
          onPress={() => onPress(language.name)}
          accessibilityRole={several ? 'checkbox' : 'radio'}
          accessibilityState={several ? { checked: on } : { selected: on }}
          accessibilityLabel={language.name}
        >
          <Text style={styles.flag}>{language.flag}</Text>
          <Text style={[styles.name, on && styles.nameOn]}>{language.name}</Text>
          <View style={[styles.tick, several && styles.square, on && styles.tickOn]}>{on && <Ionicons name="checkmark" size={16} color={Colors.white} />}</View>
        </TouchableOpacity>
        {children && <Collapse open={on}>{children}</Collapse>}
      </View>
    </View>
  );
});

/**
 * The first screen of an empty profile (LYR-610): its native language, then the languages to learn, or signing in for
 * who has used the app before. Drawn in the app's place, which opens under it once it's `onDone`
 */
export default function ProfileSetup({ start, onDone }: { start: SetupStart; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const { width, height } = useWindowDimensions();
  const columns = wide && width >= 1000;
  const [step, setStep] = useState<Step>('native');
  const [came, setCame] = useState<'first' | 'on' | 'back'>('first');
  const [native, setNative] = useState(start.native);
  const [learning, setLearning] = useState<string[]>([]);
  const [alphabetPicks, setAlphabetPicks] = useState<Partial<Record<AlphabetId, boolean>>>({});
  const teaches = {
    russian: alphabetPicks.russian ?? !readsCyrillic(native),
    korean: alphabetPicks.korean ?? native !== 'Korean',
  };
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const keyboardUp = useKeyboardUp();
  const [syncing, setSyncing] = useState(start.signedIn && canSignIn);
  const [signingIn, setSigningIn] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const left = useRef(false);

  const leave = (answers?: Parameters<typeof finishProfileSetup>[0]) => {
    if (left.current) return;
    left.current = true;
    Keyboard.dismiss();
    void finishProfileSetup(answers).catch((e) => console.error("The setup's answers weren't saved", e));
    onDone();
  };

  const go = (next: Step) => {
    Keyboard.dismiss();
    setQuery('');
    setNote(null);
    setCame(next === 'learn' ? 'on' : 'back');
    setStep(next);
  };
  const back = useRef<() => boolean>(() => false);
  back.current = () => {
    if (step === 'native' || syncing) return false;
    go('native');
    return true;
  };
  useEffect(() => {
    const listener = appBack.addEventListener('hardwareBackPress', () => back.current());
    return () => listener.remove();
  }, []);

  // Signed in: the first sync says whether this account has anything
  const { user, authReady, syncing: running, progress, lastResult, error } = useSyncStatus();
  useEffect(() => {
    if (!syncing || running) return;
    if (error || (authReady && !user)) {
      setSyncing(false);
      setNote(error ?? null);
      return;
    }
    if (!user || !lastResult) return;
    if (profileHasContent()) return leave();
    void syncedNative().then((language) => {
      if (language) setNative(language);
      setSyncing(false);
      setNote('This account has no words or songs yet. Pick your languages to start.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncing, running, error, authReady, user, lastResult]);

  const startSignIn = async () => {
    setSigningIn(true);
    setNote(null);
    try {
      await signIn();
      setSyncing(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (!/popup-closed|cancelled-popup/i.test(message)) setNote(message);
    } finally {
      setSigningIn(false);
    }
  };

  const picks = step === 'native';
  const pick = useCallback(
    (language: string) => {
      Keyboard.dismiss();
      if (picks) {
        setNative(language);
        setLearning((l) => l.filter((x) => x !== language));
      } else setLearning((l) => (l.includes(language) ? l.filter((x) => x !== language) : [...l, language]));
    },
    [picks],
  );

  const languages = useMemo(() => setupLanguages(step, native, query), [step, native, query]);
  const row = (language: (typeof languages)[number]) => {
    const course = picks ? undefined : [RUSSIAN, KOREAN].find((c) => isLanguage(language.name, c.language));
    return (
      <Row key={language.code} language={language} on={picks ? native === language.name : learning.includes(language.name)} several={!picks} half={columns} onPress={pick}>
        {course ? (
          <View style={styles.alphabet}>
            <SwitchRow
              label="Teach me the alphabet"
              hint={`${course.all.length} letters in ${course.lessons.length} short lessons, asked in Review`}
              value={teaches[course.id]}
              onValueChange={(on) => setAlphabetPicks((p) => ({ ...p, [course.id]: on }))}
            />
          </View>
        ) : undefined}
      </Row>
    );
  };

  if (syncing) {
    const shown = describeSyncProgress(progress);
    return (
      <View style={[styles.screen, styles.sync]}>
        <ActivityIndicator size="large" color={Colors.primaryLight} />
        <View style={styles.syncTexts}>
          <Text style={[styles.title, styles.center]}>Getting your words and songs</Text>
          <Text style={[styles.sub, styles.center]}>{running && shown.percent !== null ? shown.text : 'Your languages come with them'}</Text>
        </View>
        <TouchableOpacity style={styles.skip} onPress={() => setSyncing(false)} accessibilityRole="button">
          <Text style={styles.skipText}>Pick languages instead</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // The device's language on top, but not in the results of a search
  const device = picks && !query.trim() ? languages.find((l) => l.name === start.device) : undefined;
  // Too low for the questions and a list: they scroll with it (a phone on its side)
  const low = height < 520;
  const question = (
    <View style={low && styles.scrolled}>
      <Text style={wide ? styles.titleWide : styles.title}>{picks ? "What's your native language?" : 'What do you want to learn?'}</Text>
      <Text style={wide ? styles.subWide : styles.sub}>{picks ? 'Songs and books are translated into it.' : 'Pick as many as you like. You can change this in Settings.'}</Text>
      {note && <Text style={styles.note} accessibilityLiveRegion="polite">{note}</Text>}
      <View style={styles.search}>
        <LanguageSearchInput value={query} onChangeText={setQuery} onFocus={() => setSearching(true)} onBlur={() => setSearching(false)} />
      </View>
    </View>
  );
  const typing = Platform.OS === 'web' ? searching : keyboardUp;
  const preview = <Preview native={native} learning={learning[learning.length - 1]} wide={wide} top={insets.top} />;
  const signInShown = picks && canSignIn && !start.added && !user;

  return (
    <SwipeBack onBack={() => void back.current()}>
      <View style={[styles.screen, wide && styles.wide]}>
        {wide ? <View style={styles.side}>{preview}</View> : <Collapse open={!typing && height >= 640}>{preview}</Collapse>}
        <View style={[styles.ask, wide && styles.askWide, (wide || typing || height < 640) && { paddingTop: insets.top + (wide ? 20 : 0) }]}>
          <View style={styles.top}>
            {picks ? (
              <View style={styles.icon} />
            ) : (
              <TouchableOpacity style={styles.icon} onPress={() => go('native')} accessibilityRole="button" accessibilityLabel="Back">
                <Ionicons name="arrow-back" size={22} color={Colors.textSecondary} />
              </TouchableOpacity>
            )}
            <View style={styles.dots} accessible accessibilityLabel={`Question ${picks ? 1 : 2} of 2`}>
              <View style={[styles.dot, picks && styles.dotOn]} />
              <View style={[styles.dot, !picks && styles.dotOn]} />
            </View>
            <TouchableOpacity style={styles.skip} onPress={() => leave()} accessibilityRole="button" accessibilityLabel="Skip the setup">
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>
          <ComeIn key={step} x={came === 'first' ? 0 : came === 'on' ? 36 : -36} fill>
            {!low && question}
            <ScrollView
              style={styles.list}
              contentContainerStyle={[styles.listContent, columns && styles.grid]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets
              accessibilityRole={picks ? 'radiogroup' : undefined}
            >
              {low && question}
              {device && <Text style={styles.label}>{"Your device's language"}</Text>}
              {device && row(device)}
              {device && <Text style={styles.label}>All languages</Text>}
              {languages.filter((l) => l !== device).map(row)}
              {!languages.length && <Text style={styles.none}>No languages match your search</Text>}
            </ScrollView>
          </ComeIn>
          <View style={[styles.foot, wide && styles.footWide, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
            <TouchableOpacity
              style={[ui.button, wide && styles.nextWide, !picks && !learning.length && ui.disabled]}
              disabled={!picks && !learning.length}
              onPress={() => (picks ? go('learn') : leave({ native, learning, russianAlphabet: teaches.russian, koreanAlphabet: teaches.korean }))}
              accessibilityRole="button"
              accessibilityState={{ disabled: !picks && !learning.length }}
            >
              <Text style={[ui.buttonText, styles.center]}>{picks ? `Continue with ${native}` : startLabel(learning)}</Text>
            </TouchableOpacity>
            {signInShown && (
              <TouchableOpacity style={styles.signIn} onPress={() => void startSignIn()} disabled={signingIn} accessibilityRole="button" accessibilityLabel="Sign in with Google">
                {signingIn ? <ActivityIndicator size="small" color={Colors.primaryLight} /> : <Ionicons name="logo-google" size={16} color={Colors.primaryLight} />}
                <Text style={styles.signInText}>
                  Used Lyricsionary before? <Text style={styles.signInLink}>Sign in</Text>
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </SwipeBack>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flex: 1, backgroundColor: Colors.background },
  wide: { flexDirection: 'row' },
  side: { width: '42%', maxWidth: 560 },
  preview: { backgroundColor: Colors.surface, overflow: 'hidden', gap: 13 },
  previewWide: { flex: 1, justifyContent: 'center', gap: 26 },
  bars: { flexDirection: 'row' },
  says: { paddingHorizontal: 24, paddingVertical: 4 },
  saysWide: { paddingHorizontal: 40, paddingVertical: 8 },
  // Wide enough for any line to be as long as it is, to measure it
  endless: { width: 4000, flexDirection: 'row' },
  oneLine: { flexShrink: 0, transformOrigin: 'left center' },
  line: { flexDirection: 'row', alignItems: 'center' },
  rtl: { flexDirection: 'row-reverse', justifyContent: 'flex-end' },
  picked: { backgroundColor: Colors.primary, borderRadius: 7, paddingHorizontal: 7, marginLeft: -2 },
  // Left like the line over it, also in a language written from the right
  meaning: { textAlign: 'left', marginTop: 4, fontSize: 16, lineHeight: 24, color: Colors.textSecondary },
  meaningWide: { textAlign: 'left', marginTop: 10, fontSize: 21, lineHeight: 30, color: Colors.textSecondary },
  meaningWord: { fontWeight: '700', color: Colors.primaryLight },
  ask: { flex: 1 },
  askWide: { paddingHorizontal: 36 },
  top: { flexDirection: 'row', alignItems: 'center', height: 48, paddingHorizontal: 8 },
  icon: { width: 60, height: 44, paddingLeft: 12, justifyContent: 'center' },
  dots: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.border },
  dotOn: { width: 22, backgroundColor: Colors.primaryLight },
  skip: { minWidth: 60, minHeight: 44, paddingHorizontal: 12, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontSize: 14, fontWeight: '600', color: Colors.textSecondary },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: Colors.text, paddingHorizontal: 20 },
  titleWide: { fontSize: 32, lineHeight: 40, fontWeight: '700', color: Colors.text, paddingHorizontal: 20 },
  sub: { marginTop: 4, fontSize: 14, lineHeight: 20, color: Colors.textSecondary, paddingHorizontal: 20 },
  subWide: { marginTop: 6, fontSize: 16, lineHeight: 23, color: Colors.textSecondary, paddingHorizontal: 20 },
  center: { textAlign: 'center' },
  note: { marginTop: 8, fontSize: 14, lineHeight: 20, color: Colors.warning, paddingHorizontal: 20 },
  search: { marginTop: 14, marginBottom: 6, marginHorizontal: 20 },
  // In the list, which has a padding of its own
  scrolled: { width: '100%', marginHorizontal: 0 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 12, paddingBottom: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  half: { width: '50%', paddingHorizontal: 4 },
  label: { width: '100%', paddingTop: 10, paddingBottom: 4, paddingHorizontal: 8, fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  none: { width: '100%', paddingVertical: 16, paddingHorizontal: 8, color: Colors.textSecondary },
  // Its color was the screen's all along: Android draws a background that comes later without the round corners
  row: { borderRadius: 12, marginBottom: 2, backgroundColor: Colors.background },
  rowOn: { backgroundColor: '#26214B' },
  rowButton: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 12 },
  flag: { width: 28, fontSize: 22, textAlign: 'center' },
  name: { flex: 1, fontSize: 16, color: Colors.text },
  nameOn: { fontWeight: '600' },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  square: { borderRadius: 7 },
  tickOn: { borderColor: Colors.primary, backgroundColor: Colors.primary },
  alphabet: { marginLeft: 52, marginRight: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: `${Colors.primaryLight}40` },
  foot: { paddingTop: 12, paddingHorizontal: 20, gap: 4, borderTopWidth: 1, borderTopColor: Colors.border },
  footWide: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  nextWide: { minWidth: 210 },
  signIn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44 },
  signInText: { fontSize: 14, color: Colors.textSecondary },
  signInLink: { fontSize: 14, fontWeight: '600', color: Colors.primaryLight },
  sync: { alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  syncTexts: { alignItems: 'center' },
});

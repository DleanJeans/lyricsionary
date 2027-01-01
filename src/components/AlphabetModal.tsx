import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radius, ui } from '../constants/theme';
import { commonWords, hasAlphabetVoice, saveLetters, useLetters, useWordSources } from '../hooks/useLetters';
import type { Alphabet } from '../languages/alphabets';
import { answerLetter, introduceLetters, isKnownLetter, knownLetters, LETTER_QUIZZES, markKnownLetters, metLetters, nextLesson, readableCount, soundOf, type LetterQuiz } from '../utils/letters';
import AppModal from './AppModal';
import BlocksIntro from './BlocksIntro';
import { InModal } from './InModal';
import LetterCard from './LetterCard';
import LetterQuestion from './LetterQuestion';
import LetterSegments from './LetterSegments';
import LetterSpeaker from './LetterSpeaker';
import ReadableWords from './ReadableWords';
import SwipeBack from './SwipeBack';
import { Text } from './Text';

type View_ =
  | { at: 'grid' }
  | { at: 'one'; letter: string }
  /** Korean's page on how letters stack, before its first lesson */
  | { at: 'blocks' }
  | { at: 'lesson'; lesson: number; i: number }
  | { at: 'check'; lesson: number; i: number; results: boolean[]; answered: boolean }
  | { at: 'end'; lesson: number; results: boolean[] }
  /** The words behind the count, and the view it was pressed in */
  | { at: 'words'; from: View_ };

/** How many common words can be read; pressed, it opens them */
function Readable({ count, from, onPress }: { count: number; from?: number; onPress: () => void }) {
  return (
    <TouchableOpacity style={[ui.card, styles.readableCard]} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${count} of the 1,000 most common words, see the words`}>
      <View style={styles.readableRow}>
        <Text style={styles.readable}>
          <Text style={styles.readableCount}>{count}</Text>
          {from === undefined ? ' of the 1,000 most common words are readable for you now' : ` of the 1,000 most common words, up from ${from}`}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={Colors.primaryLight} />
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${count / 10}%` }]} />
      </View>
    </TouchableOpacity>
  );
}

interface Props {
  alphabet: Alphabet;
  onClose: () => void;
  startLesson?: boolean;
}

/** An alphabet course: all its letters, its lessons and "I know some" */
export default function AlphabetModal({ visible, ...props }: Props & { visible: boolean }) {
  if (!visible) return null;
  return <Course {...props} />;
}

function Course({ alphabet, onClose, startLesson }: Props) {
  const { lessons, letters: letterData, upperAndLower, code, language } = alphabet;
  const total = alphabet.all.length;
  const common = commonWords(alphabet);
  const progress = useLetters();
  const sources = useWordSources();
  const insets = useSafeAreaInsets();
  const ear = hasAlphabetVoice(alphabet);
  const [view, setView] = useState<View_ | null>(null);
  const [picking, setPicking] = useState<string[] | null>(null);
  const upcoming = nextLesson(alphabet, progress);
  const lessonStart = (lesson: number): View_ => (alphabet.blocks && lesson === 0 ? { at: 'blocks' } : { at: 'lesson', lesson, i: 0 });
  // Opened from a lesson's button: that lesson, once the saved letters are read
  const shown: View_ = view ?? (startLesson && upcoming >= 0 ? lessonStart(upcoming) : { at: 'grid' });
  const known = knownLetters(alphabet, progress, ear);
  const met = metLetters(progress);
  const readable = useMemo(() => readableCount(common, met), [progress]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => (shown.at === 'grid' ? onClose() : setView(shown.at === 'words' ? shown.from : { at: 'grid' }));

  const header = (title: string, detail: string) => (
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
      <TouchableOpacity onPress={back} hitSlop={10} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
        <Ionicons name="close" size={24} color={Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
  const button = (label: string, onPress: () => void, o: { outline?: boolean; disabled?: boolean; detail?: string } = {}) => (
    <TouchableOpacity style={[o.outline ? ui.outlineButton : ui.button, styles.action, o.disabled && ui.disabled]} disabled={o.disabled} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ alignItems: 'center', flexShrink: 1 }}>
        <Text style={o.outline ? ui.outlineText : ui.buttonText}>{label}</Text>
        {o.detail ? <Text style={styles.buttonDetail}>{o.detail}</Text> : null}
      </View>
    </TouchableOpacity>
  );

  let body: React.ReactNode;
  let footer: React.ReactNode = null;
  if (shown.at === 'grid') {
    body = (
      <>
        {header(`${language} letters`, `${known} of ${total} known`)}
        <Readable count={readable} onPress={() => setView({ at: 'words', from: shown })} />
        {picking && <Text style={styles.pickHint}>Tap the letters you can already read.</Text>}
        {lessons.map((lesson, n) => (
          <View key={lesson.title} style={{ gap: 6 }}>
            <Text style={ui.sectionLabel}>{`${n + 1}. ${lesson.title}`}</Text>
            <View style={styles.grid}>
              {[...lesson.letters].map((c) => {
                const state = progress[c];
                const data = letterData[c];
                const on = picking?.includes(c);
                return (
                  <TouchableOpacity
                    key={c}
                    style={[ui.tile, styles.tile, on && ui.tileOn]}
                    onPress={() => (picking ? setPicking(on ? picking.filter((x) => x !== c) : [...picking, c]) : setView({ at: 'one', letter: c }))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: !!on }}
                    accessibilityLabel={`${c}, ${data.like}${isKnownLetter(state, ear) ? ', known' : ''}`}
                  >
                    <Text style={[styles.tileLetter, !state && { color: Colors.textSecondary }]}>{upperAndLower(c)}</Text>
                    <Text style={styles.tileSound}>{data.tile ?? soundOf(c)}</Text>
                    {data.ipa ? <Text style={styles.tileIpa}>{data.ipa}</Text> : null}
                    <View style={styles.steps}>
                      <LetterSegments height={3} done={LETTER_QUIZZES.map((q) => (state?.got.includes(q) ? true : null))} />
                    </View>
                  </TouchableOpacity>
                );
              })}
              {/* Keeps a short row's tiles as wide as the rest */}
              {Array.from({ length: Math.max(0, 5 - lesson.letters.length) }, (_, i) => <View key={i} style={styles.spacer} />)}
            </View>
          </View>
        ))}
      </>
    );
    footer = picking ? (
      <>
        {button('Cancel', () => setPicking(null), { outline: true })}
        {button(picking.length ? `Mark ${picking.length} as known` : 'Mark as known', () => {
          void saveLetters((p) => markKnownLetters(p, picking, Date.now()));
          setPicking(null);
        }, { disabled: !picking.length })}
      </>
    ) : upcoming < 0 ? null : (
      <>
        {button('I know some', () => setPicking([]), { outline: true })}
        {button(`Lesson ${upcoming + 1}`, () => setView(lessonStart(upcoming)), { detail: [...lessons[upcoming].letters].join(' ') })}
      </>
    );
  } else if (shown.at === 'words') {
    body = <ReadableWords alphabet={alphabet} progress={progress} />;
  } else if (shown.at === 'one') {
    body = (
      <>
        {header('Letter', `${known} of ${total} known`)}
        <LetterCard letter={shown.letter} />
      </>
    );
  } else if (shown.at === 'blocks') {
    body = (
      <>
        {header('Lesson 1', 'How letters stack')}
        <BlocksIntro />
      </>
    );
    footer = button('First letter', () => setView({ at: 'lesson', lesson: 0, i: 0 }));
  } else if (shown.at === 'lesson') {
    const letters = [...lessons[shown.lesson].letters];
    body = (
      <>
        {header(`Lesson ${shown.lesson + 1}`, `New letter ${shown.i + 1} of ${letters.length}`)}
        <LetterSegments done={Array.from({ length: letters.length * 2 }, (_, i) => (i < shown.i ? true : null))} />
        <LetterCard letter={letters[shown.i]} />
      </>
    );
    footer = (
      <>
        {shown.i > 0 && button('Back', () => setView({ ...shown, i: shown.i - 1 }), { outline: true })}
        {button(shown.i < letters.length - 1 ? 'Next letter' : 'Quick check', () => {
          if (shown.i < letters.length - 1) return setView({ ...shown, i: shown.i + 1 });
          void saveLetters((p) => introduceLetters(p, letters, Date.now()));
          setView({ at: 'check', lesson: shown.lesson, i: 0, results: [], answered: false });
        })}
      </>
    );
  } else if (shown.at === 'check') {
    const letters = [...lessons[shown.lesson].letters];
    const letter = letters[shown.i];
    const quiz: LetterQuiz = ear && shown.i % 2 ? 'ear' : 'sound';
    const last = shown.i === letters.length - 1;
    body = (
      <>
        {header(`Lesson ${shown.lesson + 1}`, quiz === 'ear' ? 'By ear' : 'Pick the sound')}
        <LetterSegments done={[...letters.map(() => true), ...letters.map((_, i) => shown.results[i] ?? null)]} />
        <LetterQuestion
          key={letter}
          letter={letter}
          quiz={quiz}
          word={{ word: letterData[letter].word, meaning: letterData[letter].meaning, own: false }}
          met={met}
          onAnswer={(right) => {
            void saveLetters((p) => answerLetter(p, letter, quiz, right, Date.now(), true));
            setView({ ...shown, results: [...shown.results, right], answered: true });
          }}
        />
      </>
    );
    footer = button(last ? 'Finish lesson' : 'Next', () =>
      setView(last ? { at: 'end', lesson: shown.lesson, results: shown.results } : { ...shown, i: shown.i + 1, answered: false }), { disabled: !shown.answered });
  } else {
    const letters = new Set(lessons.slice(0, shown.lesson).flatMap((l) => [...l.letters]));
    const before = readableCount(common, letters);
    const lines = sources(alphabet).lines.join(' ').toLowerCase();
    body = (
      <View style={styles.end}>
        <Ionicons name="trophy-outline" size={40} color={Colors.primaryLight} />
        <Text style={styles.title}>{`Lesson ${shown.lesson + 1} done`}</Text>
        <Text style={[styles.detail, { textAlign: 'center', flex: 0 }]}>{`${shown.results.filter(Boolean).length} of ${shown.results.length} right. Review asks these letters again in 4 hours.`}</Text>
        <Readable count={readable} from={before} onPress={() => setView({ at: 'words', from: shown })} />
        <View style={[ui.card, styles.words]}>
          <Text style={ui.sectionLabel}>Now you can read</Text>
          {[...lessons[shown.lesson].letters].map((c) => {
            const { word, meaning } = letterData[c];
            return (
              <View key={c} style={styles.wordRow}>
                <Text style={styles.word}>{word}</Text>
                <Text style={styles.meaning}>{lines.includes(word) ? `${meaning}, in your songs` : meaning}</Text>
                {ear && <LetterSpeaker text={word} code={code} size={36} label={`Hear ${word}`} />}
              </View>
            );
          })}
        </View>
      </View>
    );
    footer = button('Back to letters', () => setView({ at: 'grid' }));
  }

  return (
    <AppModal visible animationType="slide" onRequestClose={back}>
      <SwipeBack onBack={back}>
        <InModal.Provider value>
          <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
            {/* One scroll per view, so each starts at its top */}
            {shown.at === 'words' ? (
              // Its own list scrolls
              <View style={[styles.column, { flex: 1 }]}>
                <View style={styles.wordsHeader}>{header(`${language} words`, '1,000 most common')}</View>
                {body}
              </View>
            ) : (
              <ScrollView key={`${shown.at}${'i' in shown ? shown.i : ''}`} style={styles.column} contentContainerStyle={styles.body}>
                {body}
              </ScrollView>
            )}
            {footer ? <View style={[styles.column, styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>{footer}</View> : <View style={{ height: insets.bottom }} />}
          </View>
        </InModal.Provider>
      </SwipeBack>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background, alignItems: 'center' },
  column: { width: '100%', maxWidth: 560 },
  body: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, minHeight: 44 },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  detail: { flex: 1, fontSize: 13, color: Colors.textSecondary },
  close: { marginLeft: 'auto' },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  action: { flex: 1, minHeight: 48, paddingVertical: 6 },
  buttonDetail: { fontSize: 12, color: Colors.white },
  readableCard: { alignSelf: 'stretch', gap: 7, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 },
  readableRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordsHeader: { paddingHorizontal: 16, paddingBottom: 4 },
  readable: { flex: 1, fontSize: 14, color: Colors.text },
  readableCount: { fontSize: 22, fontWeight: '700', color: Colors.text },
  bar: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: Colors.success },
  pickHint: { fontSize: 14, color: Colors.primaryLight },
  grid: { flexDirection: 'row', gap: 6 },
  tile: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 3, paddingTop: 5, paddingBottom: 6, borderRadius: Radius.tile },
  spacer: { flex: 1 },
  tileLetter: { fontSize: 19, fontWeight: '600', color: Colors.text },
  tileSound: { fontSize: 12, color: Colors.textSecondary },
  tileIpa: { fontSize: 11, color: Colors.textMuted },
  steps: { alignSelf: 'stretch', marginTop: 'auto', paddingTop: 3 },
  end: { alignItems: 'center', gap: 12, paddingTop: 24 },
  words: { alignSelf: 'stretch', padding: 12, gap: 8 },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { fontSize: 18, fontWeight: '600', color: Colors.text },
  meaning: { flex: 1, fontSize: 14, color: Colors.textSecondary, textAlign: 'right' },
});

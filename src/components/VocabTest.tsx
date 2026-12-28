import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import AppModal from './AppModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { headerTop } from '../utils/headerTop';
import { getFlagForLanguage, getLanguageNameFromCode, languageKey } from '../constants/languages';
import { Colors, ui, Radius } from '../constants/theme';
import { useStore } from '../store/useStore';
import { cefrColor, cefrScale, CEFR_LEVELS } from '../utils/cefr';
import { makeKnownListChecker } from '../utils/knownList';
import { skillPoints, wordScore } from '../utils/skills';
import { findSavedWord } from '../utils/wordForms';
import { isGermanLanguage } from '../languages/german';
import { songWordIndex } from '../utils/lyricGaps';
import { checkWiktionaryWords } from '../utils/wiktionary';
import {
  answersFromMarked, BAND_SIZE, bandCount, continueBand, isTestDone, knownShare, makeCheckedPage, STOP_BELOW, testResult, vocabList, WHOLE_BAND_FROM, wordsToMark,
  type Page, type PageAnswer, type VocabList,
} from '../utils/vocabTest';
import SwipeBack from './SwipeBack';
import { Text } from './Text';

const n = (value: number) => value.toLocaleString('en-US');
const ROW_HEIGHT = 42;
const ROW_GAP = 7;

type Phase = 'intro' | 'test' | 'result' | 'done';

/**
 * How many words of a language the user knows, from pages of words further and further down its frequency
 * list (vocabTest.ts), then the known ones marked known at 100% on the known list in one go
 */
export default function VocabTest({ language, onClose }: { language: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const list = useMemo(() => vocabList(language), [language]);
  const name = getLanguageNameFromCode(language) ?? language;
  const [phase, setPhase] = useState<Phase>('intro');
  const [answers, setAnswers] = useState<PageAnswer[]>([]);
  const [page, setPage] = useState<Page | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [pageSize, setPageSize] = useState(20);
  // Working out the result takes a moment, so the button shows it's busy first
  const [finishing, setFinishing] = useState(false);
  const finish = () => {
    setFinishing(true);
    requestAnimationFrame(() => setTimeout(() => {
      setPhase('result');
      setFinishing(false);
    }, 0));
  };
  const usedFakes = useRef(new Set<string>());
  // A result used again isn't saved over itself
  const reused = useRef(false);
  const saveVocabResult = useStore((s) => s.saveVocabResult);
  useEffect(() => {
    if (phase === 'result' && !reused.current && answers.length) void saveVocabResult(language, answers);
  }, [phase, answers, language, saveVocabResult]);
  // The same function on every render, so a tap redraws only the box it changes
  const togglePicked = useCallback((i: number) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    return next;
  }), []);
  // Pages answered, kept to step back to
  const pages = useRef<Page[]>([]);
  // Pages being made: each word is looked up on Wiktionary first, so the next page is made while this one is answered
  const upcoming = useRef(new Map<number, { size: number; page: Promise<Page> }>());
  const [loading, setLoading] = useState(false);
  // Words looked up on Wiktionary so far, out of about a test's worth (15 pages of 20)
  const [checked, setChecked] = useState(0);
  // The first page asked this time: 0, or where an earlier test is gone on from
  const [firstBand, setFirstBand] = useState(0);
  const showing = useRef(0);
  const prepare = useCallback((band: number, size: number) => {
    if (!list || band >= bandCount(list)) return;
    const made = upcoming.current.get(band);
    if (made && (made.size === size || pages.current[band])) return made.page;
    const page = makeCheckedPage(list, band, size, usedFakes.current, async (words) => {
      const found = await checkWiktionaryWords(words, name);
      setChecked((n) => n + words.length);
      return found;
    });
    upcoming.current.set(band, { size, page });
    return page;
  }, [list, name]);
  useEffect(() => {
    if (phase === 'test' && page) void prepare(page.band + 1, pageSize);
  }, [phase, page, pageSize, prepare]);
  if (!list) return null;
  // About as many words as the pages left will look up
  const toCheck = (bandCount(list) - firstBand) * 20;

  const startPage = async (band: number, pastAnswers: PageAnswer[]) => {
    const ticket = ++showing.current;
    setLoading(true);
    const next = pages.current[band] ?? await prepare(band, pageSize)!;
    if (ticket !== showing.current) return;
    pages.current[band] = next;
    setPage(next);
    // A page come back to keeps its picks
    const answer = pastAnswers.find((a) => a.band === band);
    setPicked(new Set((answer?.items ?? []).map((item, i) => (item.picked ? i : -1)).filter((i) => i >= 0)));
    setLoading(false);
  };
  const answerPage = () => {
    if (!page) return;
    const answer: PageAnswer = {
      band: page.band, shown: [], picked: [], fakesShown: 0, fakesPicked: 0,
      items: page.words.map((w, i) => ({ word: w.word, fake: w.rank === undefined, picked: picked.has(i) })),
    };
    page.words.forEach((w, i) => {
      if (w.rank === undefined) {
        answer.fakesShown++;
        if (picked.has(i)) answer.fakesPicked++;
      } else {
        answer.shown.push(w.rank);
        if (picked.has(i)) answer.picked.push(w.rank);
      }
    });
    const next = [...answers.filter((a) => a.band < page.band), answer];
    setAnswers(next);
    if (isTestDone(next, list)) finish();
    else void startPage(page.band + 1, answers);
  };
  const back = () => {
    showing.current++;
    setLoading(false);
    // The first page asked this time has none before it
    if (!page || !pages.current[page.band - 1]) return setPhase('intro');
    const previous = pages.current[page.band - 1];
    const answer = answers.find((a) => a.band === page.band - 1);
    setPage(previous);
    setPicked(new Set((answer?.items ?? []).map((item, i) => (item.picked ? i : -1)).filter((i) => i >= 0)));
  };

  // A new test from the first page, or an earlier one's answers gone on with from a later page
  const start = (band: number, past: PageAnswer[]) => {
    reused.current = false;
    setAnswers(past);
    // Made-up words already seen aren't shown again
    usedFakes.current = new Set(past.flatMap((a) => (a.items ?? []).filter((i) => i.fake).map((i) => i.word)));
    pages.current = [];
    upcoming.current = new Map();
    setFirstBand(band);
    setChecked(0);
    setPage(null);
    setPhase('test');
    void startPage(band, past);
  };

  return (
    <AppModal visible animationType="slide" onRequestClose={onClose}>
      <SwipeBack onBack={onClose}>
      <View style={[styles.screen, { paddingTop: headerTop(insets.top, 8), paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
          <Text style={styles.title} numberOfLines={1}>{phase === 'result' || phase === 'done' ? `Your ${name} vocabulary` : 'Vocabulary test'}</Text>
          {phase === 'test' && answers.length > 0 && (
            <TouchableOpacity onPress={finish} disabled={finishing} style={styles.finish} accessibilityRole="button" accessibilityLabel="Finish the test now">
              <Text style={styles.finishText}>Finish</Text>
            </TouchableOpacity>
          )}
        </View>
        {phase === 'intro' && (
          <Intro
            name={name}
            list={list}
            language={language}
            onReuse={(old, rebuilt) => {
              reused.current = true;
              setAnswers(old);
              if (rebuilt) void saveVocabResult(language, old, true);
              setPhase('result');
            }}
            onStart={() => start(0, [])}
            onContinue={(old, band) => start(band, old)}
          />
        )}
        {phase === 'test' && !page && (
          <View style={[styles.body, { alignItems: 'center', justifyContent: 'center', gap: 10 }]}>
            <CheckProgress checked={checked} total={toCheck} />
          </View>
        )}
        {phase === 'test' && page && (
          <>
            <View style={styles.body}>
              <View style={styles.progressRow}>
                <Text style={styles.muted}>{`Words ${n(page.band * BAND_SIZE + 1)}–${n((page.band + 1) * BAND_SIZE)}`}</Text>
                <Text style={styles.muted}>{`Page ${page.band + 1} of up to ${bandCount(list)}`}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.trackFill, { width: `${((page.band + 1) / bandCount(list)) * 100}%` }]} />
              </View>
              <Text style={styles.muted}>Tap the words you could say the meaning of</Text>
              {/* As many rows as fit, two words a row, from the next page on */}
              <View
                style={{ flex: 1 }}
                onLayout={(e) => {
                  const rows = Math.floor((e.nativeEvent.layout.height + ROW_GAP) / (ROW_HEIGHT + ROW_GAP));
                  setPageSize(Math.max(10, Math.min(24, rows * 2)));
                }}
              >
                <View style={styles.grid}>
                  {page.words.map((w, i) => (
                    <WordBox key={`${page.band}-${i}`} index={i} word={w.word} on={picked.has(i)} onToggle={togglePicked} />
                  ))}
                </View>
              </View>
              <Text style={[styles.muted, { textAlign: 'center' }]}>{`${picked.size} of ${page.words.length} picked`}</Text>
            </View>
            <View style={styles.buttons}>
              <TouchableOpacity style={[styles.button, styles.ghost]} onPress={back} disabled={finishing} accessibilityRole="button">
                <Ionicons name="chevron-back" size={16} color={Colors.textSecondary} />
                <Text style={styles.ghostText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.button, styles.primary, { flex: 2 }]} onPress={answerPage} disabled={finishing || loading} accessibilityRole="button">
                {finishing || loading ? (
                  <>
                    <ActivityIndicator color={Colors.white} />
                    <Text style={styles.primaryText}>{finishing ? 'Working out your result…' : `Checking words ${Math.min(checked, toCheck)}/${toCheck}`}</Text>
                  </>
                ) : <Text style={styles.primaryText}>Next</Text>}
              </TouchableOpacity>
            </View>
          </>
        )}
        {(phase === 'result' || phase === 'done') && (
          <Result language={language} list={list} answers={answers} done={phase === 'done'} onDone={() => setPhase('done')} onRetake={() => setPhase('intro')} onClose={onClose} />
        )}
      </View>
      </SwipeBack>
    </AppModal>
  );
}

/**
 * One word on a test page. It toggles as the finger comes down, not on release, with no fade, and only
 * the box tapped redraws
 */
const WordBox = memo(function WordBox({ index, word, on, onToggle }: { index: number; word: string; on: boolean; onToggle: (i: number) => void }) {
  return (
    <Pressable
      style={[styles.word, on && styles.wordOn]}
      onPressIn={() => onToggle(index)}
      // Web holds pressIn back 50ms and drops it for a click let go sooner, e.g. a light trackpad tap (LYR-141)
      {...{ delayPressIn: 0 }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={word}
    >
      <Text style={styles.wordText} numberOfLines={1}>{word}</Text>
      {on && <Ionicons name="checkmark" size={18} color={Colors.success} />}
    </Pressable>
  );
});

/** Every page's words as answered: which picks were real words, which were made up, and the made-up ones left alone */
function AnswerReview({ answers, falseAlarms, onClose }: { answers: PageAnswer[]; falseAlarms: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <AppModal visible animationType="slide" onRequestClose={onClose}>
      <SwipeBack onBack={onClose}>
      <View style={[styles.screen, { paddingTop: headerTop(insets.top, 8) }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back to the result">
            <Ionicons name="arrow-back" size={24} color={Colors.text} />
          </TouchableOpacity>
          <Text style={styles.title}>Your answers</Text>
        </View>
        <View style={styles.legend}>
          <Legend icon="checkmark" color={Colors.success} label="Picked, real" />
          <Legend icon="close" color={Colors.danger} label="Picked, made up" />
          <Legend icon="remove" color={Colors.textMuted} label="Made up, left" />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: Math.max(insets.bottom, 16) + 16 }}>
          {answers.map((a) => (
            <View key={a.band} style={{ gap: 7 }}>
              <View style={styles.progressRow}>
                <Text style={styles.reviewBand}>{`Words ${n(a.band * BAND_SIZE + 1)}\u2013${n((a.band + 1) * BAND_SIZE)}`}</Text>
                <Text style={styles.muted}>{`${Math.round(knownShare(a, falseAlarms) * 100)}% known`}</Text>
              </View>
              <View style={styles.grid}>
                {(a.items ?? []).map((item, i) => (
                  <View
                    key={i}
                    style={[
                      styles.word,
                      item.picked && !item.fake && styles.wordOn,
                      item.picked && item.fake && styles.wordFakePicked,
                      !item.picked && item.fake && styles.wordFake,
                    ]}
                  >
                    <Text style={[styles.wordText, !item.picked && !item.fake && { color: Colors.textSecondary, fontWeight: '400' }, item.fake && { fontStyle: 'italic' }]} numberOfLines={1}>
                      {item.word}
                    </Text>
                    {item.picked && !item.fake && <Ionicons name="checkmark" size={18} color={Colors.success} />}
                    {item.picked && item.fake && <Ionicons name="close" size={18} color={Colors.danger} />}
                    {!item.picked && item.fake && <Text style={styles.fakeTag}>made up</Text>}
                  </View>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
      </SwipeBack>
    </AppModal>
  );
}

function Legend({ icon, color, label }: { icon: string; color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <Ionicons name={icon as any} size={14} color={color} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function Intro({ name, list, language, onStart, onReuse, onContinue }: {
  name: string; list: VocabList; language: string; onStart: () => void; onReuse: (answers: PageAnswer[], rebuilt: boolean) => void;
  onContinue: (answers: PageAnswer[], band: number) => void;
}) {
  const saved = useStore((s) => s.vocabResults[languageKey(language)]);
  const knownLists = useStore((s) => s.knownLists);
  const words = useStore((s) => s.words);
  // A test taken before answers were kept: rebuilt from the words known now, on the known list or saved
  // with Meaning at 100% (batches taken back or moved over don't matter)
  const rebuilt = useMemo(() => {
    if (saved) return [];
    const key = languageKey(language);
    const known = [...(knownLists[key] ?? []), ...words.filter((w) => languageKey(w.language) === key && (skillPoints(w, 'meaning') ?? 0) >= 100).map((w) => w.word.toLowerCase())];
    return answersFromMarked(known, list);
  }, [saved, knownLists, words, language, list]);
  const reuse = saved?.answers ?? rebuilt;
  const estimate = reuse.length ? testResult(reuse, list).estimate : 0;
  const next = continueBand(reuse, list);
  const from = next === null ? '' : n(next * BAND_SIZE + 1);
  return (
    <>
      <ScrollView style={styles.body} contentContainerStyle={{ gap: 12 }}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{`How many ${name} words do you know?`}</Text>
          <Text style={styles.cardText}>
            {`You'll see pages of about 20 words, each page ${BAND_SIZE} words further down the list of the ${n(list.words.length)} most common. Tap the ones you could say the meaning of, then Next. Some words are made up: picking them lowers your score.`}
          </Text>
        </View>
        <View style={styles.card}>
          <Row label="Words a page" value="about 20" />
          <Row label="Stops when" value={`a page is under ${STOP_BELOW * 100}% known`} />
          <Row label="Then" value="mark the words you know as known" last />
        </View>
        {reuse.length > 0 && !saved && (
          <Text style={styles.note}>Your last result is rebuilt from the words it marked known, so it's approximate. A new test keeps its answers.</Text>
        )}
        {next !== null && (
          <Text style={styles.note}>{`Continuing keeps your last answers and asks from word ${from} on, so you don't go over the earlier words again.`}</Text>
        )}
        <Text style={styles.note}>{`Words from ${list.source}. Made-up words are built from letter patterns of ${name} words.`}</Text>
      </ScrollView>
      {next !== null && (
        <View style={styles.buttons}>
          <TouchableOpacity style={[styles.button, styles.primary]} onPress={() => onContinue(reuse, next)} accessibilityRole="button">
            <Text style={styles.primaryText}>{`Continue from word ${from}`}</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.buttons}>
        {reuse.length > 0 && (
          <TouchableOpacity style={[styles.button, styles.ghost]} onPress={() => onReuse(reuse, !saved)} accessibilityRole="button">
            <Text style={styles.ghostText}>{`Use my last result (≈ ${n(estimate)})`}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[styles.button, next === null ? styles.primary : styles.ghost]} onPress={onStart} accessibilityRole="button">
          <Text style={next === null ? styles.primaryText : styles.ghostText}>{reuse.length ? 'Test again' : 'Start the test'}</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

function Row({ label, value, strong, last, color }: { label: string; value: string; strong?: boolean; last?: boolean; color?: string }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={[styles.rowLabel, strong && { color: Colors.text }]}>{label}</Text>
      <Text style={[styles.rowValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

/** A bar of how many words Wiktionary has been asked about, out of about a whole test's worth */
function CheckProgress({ checked, total }: { checked: number; total: number }) {
  const done = Math.min(checked, total);
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: 8, paddingHorizontal: 24 }}>
      <Text style={styles.muted}>Checking the words on Wiktionary…</Text>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${(done / total) * 100}%` }]} />
      </View>
      <Text style={styles.muted}>{`${done}/${total}`}</Text>
    </View>
  );
}

function Result({ language, list, answers, done, onDone, onRetake, onClose }: {
  language: string; list: VocabList; answers: PageAnswer[]; done: boolean; onDone: () => void; onRetake: () => void; onClose: () => void;
}) {
  const words = useStore((s) => s.words);
  const knownLists = useStore((s) => s.knownLists);
  const [raise, setRaise] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [marked, setMarked] = useState(0);
  const result = useMemo(() => testResult(answers, list), [answers, list]);
  // What marking would do: words already saved are left as they are (or raised to 100%), ones on the list skipped
  const plan = useMemo(() => {
    const all = wordsToMark(result, list);
    const isListed = makeKnownListChecker(knownLists);
    // Saved words looked up by spelling once, not the whole word list searched for each of thousands of words
    const index = isGermanLanguage([language]) ? null : songWordIndex(words, [language]);
    const savedAs = (word: string) => (index ? index.get(word.toLowerCase()) : findSavedWord(words, word, language));
    const add: string[] = [];
    const saved: string[] = [];
    let listed = 0;
    for (const word of all) {
      const entry = savedAs(word);
      if (entry) {
        if (wordScore(entry) < 100) saved.push(entry.id);
      } else if (isListed(word, language)) listed++;
      else add.push(word);
    }
    return { all, add, saved, skipped: all.length - add.length - listed, listed };
  }, [result, list, words, knownLists, language]);
  const wholeWords = result.wholeBands.length * BAND_SIZE;
  const lastWhole = result.wholeBands.length ? Math.max(...result.wholeBands) : -1;
  const scale = cefrScale(language);
  const level = CEFR_LEVELS[scale.words.filter((w) => result.estimate >= w).length - 1];

  const mark = async () => {
    setBusy(true);
    const { addKnownWords, setWordsSkill } = useStore.getState();
    const batch = await addKnownWords(language, plan.add, 'Vocabulary test');
    if (raise && plan.saved.length) await setWordsSkill(plan.saved, 'meaning', 100);
    setBatchId(batch?.id ?? null);
    setMarked(plan.add.length + (raise ? plan.saved.length : 0));
    setBusy(false);
    onDone();
  };
  const undo = async () => {
    if (batchId) await useStore.getState().removeKnownBatch(batchId);
    setBatchId(null);
    onClose();
  };

  const maxBand = Math.max(...result.bands.map((b) => b.band), 0);
  return (
    <>
      <ScrollView style={styles.body} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
        <View style={styles.card}>
          <View style={styles.estimateRow}>
            <Text style={styles.estimate}>{`≈ ${n(result.estimate)}`}</Text>
            <Text style={styles.cardText}>{`words, ±${n(result.margin)}`}</Text>
            {level && <View style={[styles.levelPill, { backgroundColor: cefrColor(level) }]}><Text style={[styles.levelText, { color: Colors.white }]}>{level}</Text></View>}
          </View>
          {/* Each band's share known: green from where whole bands stop being marked */}
          <View style={styles.chart} accessibilityLabel="Share of each band of words you know">
            {result.bands.map((b) => (
              <View key={b.band} style={styles.barSlot}>
                <View style={[styles.bar, { height: `${Math.max(2, b.share * 100)}%`, backgroundColor: b.share >= WHOLE_BAND_FROM ? Colors.success : Colors.primaryLight }]} />
              </View>
            ))}
          </View>
          <View style={styles.progressRow}>
            <Text style={styles.axis}>1</Text>
            <Text style={styles.axis}>{n((maxBand + 1) * BAND_SIZE)}</Text>
          </View>
        </View>
        {done ? (
          <View style={styles.card}>
            <Row label="Meaning marked known (100%)" value={n(marked)} strong last color={Colors.success} />
          </View>
        ) : (
          <View style={styles.card}>
            {wholeWords > 0 && <Row label={`Words 1–${n((lastWhole + 1) * BAND_SIZE)}, bands ${WHOLE_BAND_FROM * 100}%+ known`} value={n(wholeWords)} />}
            {result.partWords.length > 0 && <Row label="Past those, each band's share known: the words you picked, then its most common" value={n(result.partWords.length)} />}
            {plan.skipped > 0 && <Row label="Already saved, left as they are" value={`−${n(plan.skipped)}`} />}
            {plan.listed > 0 && <Row label="Already marked known" value={`−${n(plan.listed)}`} />}
            <Row label="Mark Meaning as known (100%)" value={n(plan.add.length + (raise ? plan.saved.length : 0))} strong color={Colors.success} />
            <View style={[styles.row, { borderBottomWidth: 0 }]}>
              <Text style={styles.rowLabel}>{`Raise my saved words' Meaning to 100% too (${n(plan.saved.length)})`}</Text>
              <Switch value={raise} onValueChange={setRaise} disabled={!plan.saved.length} trackColor={{ true: Colors.primary, false: Colors.surfaceLight }} thumbColor={Colors.white} accessibilityLabel="Raise my saved words' Meaning to 100% too" />
            </View>
          </View>
        )}
        {answers.some((a) => a.items) && (
        <TouchableOpacity style={styles.reviewButton} onPress={() => setReviewing(true)} accessibilityRole="button">
          <Ionicons name="list-outline" size={16} color={Colors.primaryLight} />
          <Text style={styles.reviewButtonText}>Check my answers</Text>
          <Ionicons name="chevron-forward" size={16} color={Colors.primaryLight} />
        </TouchableOpacity>
        )}
        {reviewing && <AnswerReview answers={answers} falseAlarms={result.falseAlarms} onClose={() => setReviewing(false)} />}
        {result.falseAlarms > 0 && (
          <View style={styles.warn}>
            <Ionicons name="warning-outline" size={16} color={Colors.warning} />
            <Text style={styles.warnText}>
              {result.unreliable
                ? `You picked ${Math.round(result.falseAlarms * 100)}% of the made-up words, so this result isn't reliable. Try again, picking only words you could explain.`
                : `You picked ${Math.round(result.falseAlarms * 100)}% of the made-up words, so each page's share was lowered to match.`}
            </Text>
          </View>
        )}
        <Text style={styles.note}>
          {done
            ? 'They show as known in Learn and count toward your level. Saving one from its card in Learn makes it a word at 100% on every skill, and deleting it puts it back.'
            : 'Marked words are kept as a plain list, not saved words, and stay out of Review. Saving one from its card in Learn makes it a word at 100% on every skill, and deleting it puts it back.'}
        </Text>
      </ScrollView>
      <View style={styles.buttons}>
        {done ? (
          <>
            {batchId && (
              <TouchableOpacity style={[styles.button, styles.ghost]} onPress={undo} accessibilityRole="button">
                <Ionicons name="arrow-undo-outline" size={16} color={Colors.textSecondary} />
                <Text style={styles.ghostText}>Undo</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.button, styles.primary, { flex: 2 }]} onPress={onClose} accessibilityRole="button">
              <Text style={styles.primaryText}>Done</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity style={[styles.button, styles.ghost]} onPress={result.unreliable ? onRetake : onClose} accessibilityRole="button">
              <Text style={styles.ghostText}>{result.unreliable ? 'Try again' : 'Not now'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.primary, { flex: 2 }, (busy || !(plan.add.length || (raise && plan.saved.length))) && { opacity: 0.5 }]}
              onPress={mark}
              disabled={busy || !(plan.add.length || (raise && plan.saved.length))}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator color={Colors.white} /> : (
                <Text style={styles.primaryText}>{`Mark ${n(plan.add.length + (raise ? plan.saved.length : 0))} words known`}</Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  flag: { fontSize: 20 },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: Colors.text },
  finish: { backgroundColor: Colors.surfaceLight, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
  finishText: { fontSize: 13, color: Colors.textSecondary, fontWeight: '700' },
  body: { flex: 1, paddingHorizontal: 16, gap: 10 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between' },
  muted: { fontSize: 13, color: Colors.textSecondary },
  track: { height: 6, borderRadius: 3, backgroundColor: Colors.surfaceLight, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: 3, backgroundColor: Colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: ROW_GAP },
  word: {
    width: '48.5%', height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface,
  },
  wordOn: { borderColor: Colors.success, backgroundColor: 'rgba(0,184,148,0.12)' },
  wordFakePicked: { borderColor: Colors.danger, backgroundColor: 'rgba(255,107,107,0.12)' },
  wordFake: { borderStyle: 'dashed', borderColor: Colors.textMuted, backgroundColor: 'transparent' },
  fakeTag: { fontSize: 11, color: Colors.textMuted },
  reviewButton: { ...ui.outlineButton, justifyContent: 'flex-start', gap: 8, paddingHorizontal: 14 },
  reviewButtonText: { ...ui.outlineText, flex: 1 },
  reviewBand: { fontSize: 14, fontWeight: '700', color: Colors.text },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 16, paddingBottom: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendText: { fontSize: 12, color: Colors.textSecondary },
  wordText: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: Colors.text },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  button: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.button, paddingVertical: 15, paddingHorizontal: 8 },
  primary: { backgroundColor: Colors.primary },
  primaryText: { fontSize: 16, fontWeight: '700', color: Colors.white },
  ghost: { borderWidth: 1, borderColor: Colors.border },
  ghostText: { textAlign: 'center', fontSize: 14, color: Colors.textSecondary },
  card: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, padding: 14 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.text, marginBottom: 6 },
  cardText: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowLabel: { flex: 1, fontSize: 13.5, color: Colors.textSecondary },
  rowValue: { fontSize: 14, fontWeight: '700', color: Colors.text },
  note: { fontSize: 12, lineHeight: 17, color: Colors.textMuted },
  estimateRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  estimate: { fontSize: 32, fontWeight: '700', color: Colors.text },
  levelPill: { marginLeft: 'auto', backgroundColor: Colors.primary, borderRadius: Radius.badge, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'center' },
  levelText: { fontSize: 13, fontWeight: '700', color: Colors.white },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 80, gap: 2, marginTop: 10 },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  axis: { fontSize: 11, color: Colors.textMuted, marginTop: 4 },
  warn: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  warnText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: Colors.warning },
});

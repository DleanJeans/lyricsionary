import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import AppModal from './AppModal';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFlagForLanguage, getLanguageNameFromCode, languageKey } from '../constants/languages';
import { Colors, getMasteryLevelColor, Radius } from '../constants/theme';
import { usePersistedState } from '../hooks/usePersistedState';
import { useStore } from '../store/useStore';
import { CEFR_LEVELS, cefrColor, cefrFill, cefrSkills, quizzesLabel, quizzesLeftLabel, PRE_A1, type CefrPart, type CefrProgress } from '../utils/cefr';
import { isMarkedKnown, isSpeakingOn, SKILL_ICONS, SKILL_NAMES, type Skill } from '../utils/skills';
import { knownListCount } from '../utils/knownList';
import { levelDetails } from '../utils/reviewSetup';
import { hasVocabTest } from '../utils/vocabTest';
import LanguageGrowth, { GrowthGain, useGrowth } from './LanguageGrowth';
import Mark100Icon from './Mark100Icon';
import ProgressRing from './ProgressRing';
import VocabTest from './VocabTest';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

const n = (count: number) => count.toLocaleString('en-US');
const languageName = (language: string) => getLanguageNameFromCode(language) ?? language;

/** "53 to A0.3", or "Top level" when there's no next step */
export const toNextLabel = (p: CefrProgress) => (p.step.goalLabel ? `${n(p.step.goal - p.mastered)} to ${p.step.goalLabel}` : 'Top level');

/** What the level page says is left: "53 more to reach A0.3, 508 to A1" */
export const reachText = (p: CefrProgress) =>
  !p.step.goalLabel ? 'The top level' : `${n(p.step.goal - p.mastered)} more to reach ${p.step.goalLabel}${p.next && p.step.goalLabel !== p.next ? `, ${n(p.to - p.mastered)} to ${p.next}` : ''}`;

/** "\u2248632 quizzes to B1.9", beside the words left (LYR-660); nothing at the top level */
export const quizzesToNextLabel = (p: CefrProgress) => (quizzesLeftLabel(p) ? `${quizzesLeftLabel(p)} to ${p.step.goalLabel}` : null);
/** What a screen reader hears after the words left */
const quizzesHeard = (p: CefrProgress) => (p.quizzesLeft ? `, about ${quizzesLabel(p.quizzesLeft)}` : '');

const MOVE_MS = 350;

/** The level as a small outlined pill in its level color; a new level fades its text in and the colors blend. `step` keeps room for a decimal, so A0 and A0.2 are as wide */
export function CefrPill({ level, small, step }: { level: string; small?: boolean; step?: boolean }) {
  const color = cefrColor(level);
  const tint = useSharedValue(color);
  // The background is its own animated color: an animated color value can't take a '2E' alpha suffix
  const wash = useSharedValue(color + '2E');
  React.useEffect(() => {
    tint.value = withTiming(color, { duration: MOVE_MS });
    wash.value = withTiming(color + '2E', { duration: MOVE_MS });
  }, [color, tint, wash]);
  const boxStyle = useAnimatedStyle(() => ({ borderColor: tint.value, backgroundColor: wash.value }));
  const textStyle = useAnimatedStyle(() => ({ color: tint.value }));
  return (
    <Animated.View style={[pillStyles.pill, small && pillStyles.pillSmall, step && pillStyles.pillStep, boxStyle]}>
      <Animated.Text key={level} entering={FadeIn.duration(MOVE_MS)} style={[styles.pillText, { fontSize: small ? 11 : 13 }, textStyle]}>
        {level}
      </Animated.Text>
    </Animated.View>
  );
}

/** A thin bar of how far it is to the next step, or with `whole` to the next level; it slides and changes color when the progress does */
export function CefrMiniBar({ progress, width, height = 4, whole }: { progress: CefrProgress; width?: number; height?: number; whole?: boolean }) {
  const shown = whole ? progress.fraction : progress.step.part;
  const fraction = useSharedValue(shown);
  const tint = useSharedValue(cefrColor(progress.level));
  React.useEffect(() => {
    fraction.value = withTiming(shown, { duration: MOVE_MS });
    tint.value = withTiming(cefrColor(progress.level), { duration: MOVE_MS });
  }, [shown, progress.level, fraction, tint]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${Math.round(fraction.value * 100)}%`, backgroundColor: tint.value }));
  return (
    <View style={[styles.miniTrack, { height, borderRadius: height / 2 }, { width: width ?? '100%' }]}>
      <Animated.View style={[styles.miniFill, fillStyle]} />
    </View>
  );
}

/** The flag with a ring of how far it is to the next level, and the level with its step as a badge */
export function CefrFlagRing({ progress, size = 36, badge = true }: { progress: CefrProgress; size?: number; /** Off where the level is written elsewhere */ badge?: boolean }) {
  return (
    <View style={badge ? { width: size + 8, height: size + 4 } : { width: size, height: size }}>
      <ProgressRing
        percent={progress.fraction * 100}
        size={size}
        thickness={3}
        color={cefrColor(progress.level)}
        accessibilityLabel={`${languageName(progress.language)} vocabulary ${progress.step.label}, ${toNextLabel(progress)}${quizzesHeard(progress)}`}
      >
        <Text style={{ fontSize: size * 0.5 }}>{getFlagForLanguage(progress.language)}</Text>
      </ProgressRing>
      {badge && (
        <View style={[styles.badge, { backgroundColor: cefrColor(progress.level) }]}>
          <Text style={[styles.badgeText]}>{progress.step.label}</Text>
        </View>
      )}
    </View>
  );
}

/**
 * The language's level on the Words screen: the A1 to C2 ladder with the next level filling up, or a
 * one-line strip of it. Tapping it switches between the two; the arrow opens the ladder sheet.
 */
export function CefrCard({ progress, onOpen }: { progress: CefrProgress; onOpen: () => void }) {
  const [compact, setCompact] = usePersistedState('@lyricsionary_cefr_compact', false, (v): v is boolean => typeof v === 'boolean');
  const reachedIndex = CEFR_LEVELS.indexOf(progress.level as never);
  const openButton = (
    <TouchableOpacity onPress={onOpen} hitSlop={10} accessibilityRole="button" accessibilityLabel="What the vocabulary level means">
      <Ionicons name="chevron-up-circle-outline" size={18} color={Colors.textSecondary} />
    </TouchableOpacity>
  );
  return (
    <Pressable
      style={styles.card}
      onPress={() => setCompact(!compact)}
      accessibilityRole="button"
      accessibilityLabel={`Vocabulary level ${progress.step.label}, ${n(progress.mastered)} words known, ${toNextLabel(progress)}${quizzesHeard(progress)}. Tap to ${compact ? 'show the ladder' : 'make it smaller'}`}
    >
      <View style={styles.cardRow}>
        {compact ? (
          <Text style={styles.cardText} numberOfLines={1}>
            <Text style={[styles.cardStrong, { color: cefrColor(progress.level) }]}>{progress.step.label}</Text> · {n(progress.mastered)} words known
          </Text>
        ) : (
          <Text style={styles.cardText} numberOfLines={1}>
            Vocabulary ≈ <Text style={[styles.cardStrong, { color: cefrColor(progress.level) }]}>{progress.step.label}</Text>
          </Text>
        )}
        <Text style={styles.cardText} numberOfLines={1}>
          {progress.step.goalLabel ? (
            compact ? (
              <>
                {n(progress.step.goal - progress.mastered)} to <Text style={[styles.cardStrong, { color: cefrColor(progress.step.goalLabel) }]}>{progress.step.goalLabel}</Text>
              </>
            ) : (
              <>
                <Text style={styles.cardStrong}>{n(progress.mastered)}</Text> / {n(progress.step.goal)} to {progress.step.goalLabel}
              </>
            )
          ) : (
            <Text style={styles.cardStrong}>{n(progress.mastered)} words</Text>
          )}
        </Text>
        {openButton}
      </View>
      {compact ? (
        <View style={{ marginTop: 8 }}>
          <CefrMiniBar progress={progress} height={6} />
        </View>
      ) : (
        <View style={styles.ladder}>
          {CEFR_LEVELS.map((level, i) => {
            const done = i <= reachedIndex;
            const current = i === reachedIndex + 1;
            return (
              <View key={level} style={[styles.step, done && { backgroundColor: cefrColor(level) }, current && { borderWidth: 1.5, borderColor: cefrColor(level) }]}>
                {current && <View style={[styles.stepFill, { width: `${Math.round(progress.fraction * 100)}%`, backgroundColor: cefrColor(level) + '73' }]} />}
                <Text style={[styles.stepText, (done || current) && styles.stepTextOn]}>{level}</Text>
              </View>
            );
          })}
        </View>
      )}
      {progress.quizzesLeft ? <Text style={styles.cardQuizzes}>{quizzesToNextLabel(progress)}</Text> : null}
    </Pressable>
  );
}

/** Where a level row's icons start: past the level pill and its gap, where the bar starts (LYR-680) */
export const LEVEL_INDENT = 44;
/** The column of a level row's icons (flag, 100, arrow, flame), so the texts beside them line up */
export const LEVEL_ICON = 20;

/**
 * A language's level row, in the sidebar's Progress tab and Review setup (LYR-680): flag and name, then the level
 * reached as a filled pill, the bar to the next step, and `action` for that step
 */
export function LevelRowHead({ progress, action, narrow }: { progress: CefrProgress; action?: React.ReactNode; /** The sidebar, where a name reaches over the button, so the button stays under it */ narrow?: boolean }) {
  return (
    <View>
      <View style={styles.rowName}>
        <Text style={styles.rowFlag}>{getFlagForLanguage(progress.language)}</Text>
        <Text style={styles.rowLanguage}>{languageName(progress.language)}</Text>
      </View>
      <View style={[styles.rowBar, narrow && styles.rowBarUnder]}>
        <View style={[styles.rowLevel, { backgroundColor: cefrFill(progress.level) }]}>
          <Text style={styles.rowLevelText}>{progress.step.label}</Text>
        </View>
        <View style={styles.rowTrack}>
          <CefrMiniBar progress={progress} />
        </View>
        {action}
      </View>
    </View>
  );
}

/** Under a level row's bar: the words known of the next step's, then what's left of them */
export function LevelRowTexts({ progress }: { progress: CefrProgress }) {
  const { words, left } = levelDetails(progress);
  return (
    <View style={styles.rowTexts}>
      <View style={styles.rowLine}>
        <View style={styles.rowIcon}>
          <Mark100Icon size={15} />
        </View>
        <Text style={styles.rowDetail}>{words}</Text>
      </View>
      {left && (
        <View style={styles.rowLine}>
          <View style={styles.rowIcon}>
            <Ionicons name="trending-up" size={14} color={cefrColor(progress.next ?? progress.level)} />
          </View>
          <Text style={styles.rowDetail}>{left}</Text>
        </View>
      )}
    </View>
  );
}

/** Each language's level in a row; tapping one picks it */
export function CefrLanguageRows({ all, onPress, action }: { all: CefrProgress[]; onPress: (p: CefrProgress) => void; /** At the end of a row's bar: the next step, as a button where it can be reached (LYR-591) */ action?: (p: CefrProgress) => React.ReactNode }) {
  return (
    <>
      {all.map((p, i) => (
        <TouchableOpacity
          key={p.language}
          style={[styles.langRow, i === all.length - 1 && { borderBottomWidth: 0 }]}
          onPress={() => onPress(p)}
          accessibilityRole="button"
          accessibilityLabel={`${languageName(p.language)} vocabulary ${p.step.label}, ${n(p.mastered)} words, ${toNextLabel(p)}${quizzesHeard(p)}`}
        >
          <LevelRowHead progress={p} action={action?.(p)} narrow />
          <LevelRowTexts progress={p} />
        </TouchableOpacity>
      ))}
    </>
  );
}

/** The ladder of a language's levels with the words each needs, what counts, and what's on the way */
export function CefrSheet({ progress, onClose }: { progress: CefrProgress | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  if (!progress) return null;
  return <CefrSheetBody progress={progress} onClose={onClose} bottom={insets.bottom} />;
}

const PART_COLORS: Record<CefrPart, string> = { whole: getMasteryLevelColor('Known'), partial: getMasteryLevelColor('Recalled') };
const PART_LABELS: Record<CefrPart, string> = { whole: '100 points', partial: 'Under 100 points' };

function CefrSheetBody({ progress: opened, onClose, bottom }: { progress: CefrProgress; onClose: () => void; bottom: number }) {
  const words = useStore((s) => s.words);
  const speakingOff = useStore((s) => s.speakingOff);
  const setSpeakingOn = useStore((s) => s.setSpeakingOn);
  const speaking = isSpeakingOn(opened.language);
  // Each skill's level and their average, Speaking only when it's practiced in the language
  const knownLists = useStore((s) => s.knownLists);
  const bySkill = React.useMemo(() => cefrSkills(words, opened.language, knownLists), [words, opened.language, speakingOff, knownLists]);
  // The Meaning level as it is now, e.g. after a vocabulary test marked words known with the sheet open
  const progress = bySkill.skills.find((p) => p.skill === 'meaning') ?? opened;
  const { scale, mastered, parts } = progress;
  // The skill the growth graph shows, picked in the skill rows under it (LYR-432)
  const growth = useGrowth(opened.language);
  const [graphSkill, setGraphSkill] = React.useState<Skill | 'average'>('meaning');
  const shownProgress = [...bySkill.skills, bySkill.average].find((p) => p.skill === graphSkill) ?? progress;
  const shownSkill = shownProgress.skill;
  const shownLevel = shownProgress.level;
  const top = scale.words[scale.words.length - 1];
  const barEnd = Math.max(progress.next ? progress.to : top, mastered, 1);
  // Whole and part words' share of the bar, whole ones first
  const shown = (['whole', 'partial'] as CefrPart[]).filter((l) => parts[l] > 0);
  const filled = shown.reduce((sum, l) => sum + parts[l], 0) / barEnd;
  const reachedIndex = CEFR_LEVELS.indexOf(progress.level as never);
  return (
    <AppModal visible transparent animationType="slide" onRequestClose={onClose}>
      {/* The backdrop is a sibling, not a parent, so it doesn't take the sheet's touches and the list scrolls */}
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.grab} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {getFlagForLanguage(progress.language)} {languageName(progress.language)} vocabulary
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: Math.max(bottom, 48) + 16 }} showsVerticalScrollIndicator={false}>
            <View style={styles.big}>
              <Text style={[styles.bigLevel, { color: cefrColor(progress.level) }]}>{progress.step.label}</Text>
              <Text style={styles.bigText}>
                <Text style={styles.cardStrong}>{n(mastered)}</Text> words known by meaning{'\n'}
                {reachText(progress)}
                {progress.quizzesLeft ? `\n${quizzesToNextLabel(progress)}` : ''}
              </Text>
            </View>
            <View style={styles.sheetBar}>
              {shown.map((l) => (
                <View key={l} style={{ flex: parts[l] / barEnd, backgroundColor: PART_COLORS[l] }} />
              ))}
              <View style={{ flex: Math.max(0, 1 - filled) }} />
            </View>
            <View style={styles.legend}>
              {(['whole', 'partial'] as CefrPart[]).map((l) => (
                <View key={l} style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: PART_COLORS[l] }]} />
                  <Text style={styles.legendText}>{PART_LABELS[l]}</Text>
                </View>
              ))}
            </View>
            <LanguageGrowth language={opened.language} skill={shownSkill} level={shownLevel} growth={growth} />
            <Text style={styles.skillsTitle}>Skills</Text>
            {[...bySkill.skills, bySkill.average].map((p) => (
              <TouchableOpacity key={p.skill} style={[styles.skillPick, p.skill === shownSkill && styles.skillPicked]} onPress={() => setGraphSkill(p.skill)} accessibilityRole="button" accessibilityState={{ selected: p.skill === shownSkill }} accessibilityLabel={`${p.skill === 'average' ? 'Average' : SKILL_NAMES[p.skill]}: show its growth`}>
              <View style={[styles.skillRow, p.skill === 'average' && styles.skillAverage]}>
                <Ionicons name={(p.skill === 'average' ? 'stats-chart-outline' : SKILL_ICONS[p.skill]) as any} size={16} color={Colors.primaryLight} />
                <Text style={[styles.skillName, p.skill === 'average' && { fontWeight: '700' }]}>{p.skill === 'average' ? 'Average' : SKILL_NAMES[p.skill]}</Text>
                <CefrPill level={p.step.label} small step />
                <Text style={styles.skillWords}>{`${n(p.mastered)} ${p.mastered === 1 ? "word" : "words"}`}</Text>
                <GrowthGain gained={growth.gained(p.skill)} style={styles.skillGain} />
              </View>
              <View style={styles.skillBar}>
                <CefrMiniBar progress={p} />
                <Text style={styles.skillNext}>{[toNextLabel(p), quizzesLeftLabel(p)].filter(Boolean).join(' · ')}</Text>
              </View>
              </TouchableOpacity>
            ))}
            <KnownWordList language={progress.language} />
            <SwitchRow
              label={`Practice speaking in ${languageName(progress.language)}`}
              hint="Off leaves Speaking out of word scores and levels, and skips speaking quizzes."
              value={speaking}
              onValueChange={(on) => void setSpeakingOn(progress.language, on)}
            />
            {CEFR_LEVELS.map((level, i) => {
              const reached = i <= reachedIndex;
              const current = i === reachedIndex + 1;
              return (
                <View key={level} style={[styles.rung, i === CEFR_LEVELS.length - 1 && { borderBottomWidth: 0 }]}>
                  <Text style={[styles.rungLevel, reached && styles.rungReached, !reached && !current && styles.rungFuture, { color: cefrColor(level) }, !reached && !current && { opacity: 0.45 }]}>{level}</Text>
                  {reached && <Ionicons name="checkmark" size={16} color={cefrColor(level)} />}
                  {current && (
                    <View style={styles.rungBar}>
                      <CefrMiniBar progress={progress} height={6} whole />
                    </View>
                  )}
                  <Text style={[styles.rungWords, !reached && !current && styles.rungFuture]}>{n(scale.words[i])}</Text>
                </View>
              );
            })}
            <View style={styles.note}>
              <Ionicons name="information-circle-outline" size={16} color={Colors.textSecondary} />
              <Text style={styles.noteText}>
                A rough estimate from vocabulary only, not grammar. Each skill counts a word by its points, so 100 is a whole
                word and 25 a quarter of one; forms count once with their word, a phrase counts as one word, and ignored words don't count. Points to
                the next step are rough too: 100 for a word in each skill, and 100 for each extra meaning. Listening
                counts only words with a recording. {scale.source}.
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </AppModal>
  );
}

/** A language's words marked known without being saved (knownList.ts): the test that adds them, and each batch to take back */
function KnownWordList({ language }: { language: string }) {
  const knownLists = useStore((s) => s.knownLists);
  const allBatches = useStore((s) => s.knownBatches);
  const removeKnownBatch = useStore((s) => s.removeKnownBatch);
  const [testing, setTesting] = React.useState(false);
  const [confirming, setConfirming] = React.useState<string | null>(null);
  const key = languageKey(language);
  const batches = allBatches.filter((b) => b.language === key);
  const words = useStore((s) => s.words);
  const byHand = React.useMemo(() => words.filter((w) => languageKey(w.language) === key && isMarkedKnown(w)).map((w) => w.word), [words, key]);
  const [showByHand, setShowByHand] = React.useState(false);
  const count = knownListCount(knownLists, language) + byHand.length;
  const canTest = hasVocabTest(language);
  if (!canTest && !count) return null;
  return (
    <View style={styles.known}>
      <View style={styles.knownHeader}>
        <Ionicons name="list-outline" size={16} color={Colors.primaryLight} />
        <Text style={styles.knownTitle}>Marked known</Text>
        <Text style={styles.knownCount}>{`${n(count)} ${count === 1 ? 'word' : 'words'}`}</Text>
      </View>
      {batches.map((b) => (
        <View key={b.id} style={styles.batchRow}>
          <Text style={styles.batchText} numberOfLines={2}>{`${b.source} \u00b7 ${new Date(b.at).toLocaleDateString()} \u00b7 ${n(b.words.length)}`}</Text>
          {confirming === b.id ? (
            <TouchableOpacity onPress={() => { setConfirming(null); void removeKnownBatch(b.id); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Confirm removing these words">
              <Text style={[styles.batchAction, { color: Colors.danger }]}>Remove them?</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => setConfirming(b.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove these words from the known list">
              <Ionicons name="trash-outline" size={16} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      ))}
      {byHand.length > 0 && (
        <>
          <TouchableOpacity style={styles.batchRow} onPress={() => setShowByHand((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showByHand }}>
            <Text style={styles.batchText}>{`Set to 100% by hand \u00b7 ${n(byHand.length)}`}</Text>
            <Ionicons name={showByHand ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.textSecondary} />
          </TouchableOpacity>
          {showByHand && <Text style={styles.byHandWords}>{byHand.join(', ')}</Text>}
        </>
      )}
      {canTest && (
        <TouchableOpacity style={styles.testButton} onPress={() => setTesting(true)} accessibilityRole="button">
          <Ionicons name="checkbox-outline" size={16} color={Colors.white} />
          <Text style={styles.testButtonText}>{knownListCount(knownLists, language) ? 'Test my vocabulary again' : 'Test my vocabulary'}</Text>
        </TouchableOpacity>
      )}
      <Text style={styles.speakHint}>Words you already know. Those from a test are kept as a plain list: they show as known in Learn and stay out of Review. Saving one from its card in Learn makes it a word at 100%, and unsaving it puts it back. Words you set to 100% by hand keep their meaning and lines, and stay off the Words screen and out of Review.</Text>
      {testing && <VocabTest language={language} onClose={() => setTesting(false)} />}
    </View>
  );
}

export const pillStyles = StyleSheet.create({
  pill: {
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: 'rgba(108,92,231,0.18)',
    borderRadius: Radius.badge,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillSmall: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: Radius.badge },
  pillStep: { minWidth: 40, alignItems: 'center' },
});

const styles = StyleSheet.create({
  known: { marginTop: 14, gap: 8 },
  knownHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  knownTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: Colors.text },
  knownCount: { fontSize: 13, color: Colors.textSecondary },
  batchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  batchText: { flex: 1, fontSize: 12.5, color: Colors.textSecondary },
  byHandWords: { fontSize: 12.5, lineHeight: 19, color: Colors.textSecondary },
  batchAction: { fontSize: 12.5, fontWeight: '700' },
  testButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: Colors.primary, borderRadius: 12, paddingVertical: 10 },
  testButtonText: { fontSize: 14, fontWeight: '700', color: Colors.white },
  pillPre: { borderColor: Colors.border, backgroundColor: 'transparent' },
  pillText: { color: Colors.primaryLight, fontWeight: '700' },
  pillTextPre: { color: Colors.textSecondary },
  skillNext: { marginTop: 4, fontSize: 12, color: Colors.textSecondary },
  cardQuizzes: { marginTop: 8, fontSize: 12, color: Colors.textSecondary },
  skillBar: { marginLeft: 26, marginBottom: 6 },
  miniTrack: { backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  miniFill: { height: '100%', backgroundColor: Colors.primaryLight },
  badge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: Colors.primary,
    borderRadius: 7,
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  badgeText: { fontSize: 9, fontWeight: '700', color: Colors.white },
  card: {
    marginHorizontal: 4,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.card,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardText: { fontSize: 13, color: Colors.textSecondary, flexShrink: 1, marginRight: 'auto' },
  cardStrong: { fontSize: 13, color: Colors.text, fontWeight: '700' },
  ladder: { flexDirection: 'row', gap: 3, marginTop: 9 },
  step: {
    flex: 1,
    height: 22,
    borderRadius: 6,
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stepDone: { backgroundColor: Colors.primary },
  stepCurrent: { borderWidth: 1.5, borderColor: Colors.primaryLight },
  stepFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(162,155,254,0.45)' },
  stepText: { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  stepTextOn: { color: Colors.white },
  langRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowName: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingLeft: LEVEL_INDENT },
  rowFlag: { width: LEVEL_ICON, fontSize: 15 },
  rowLanguage: { flexShrink: 1, fontSize: 15, color: Colors.text },
  // The button is taller than the bar, so it reaches into the lines above and below, which keeps them close to it
  rowBar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 26, marginTop: -5, marginBottom: -5 },
  rowBarUnder: { marginTop: 0 },
  rowLevel: { minWidth: 36, alignItems: 'center', borderRadius: Radius.badge, paddingHorizontal: 3 },
  rowLevelText: { fontSize: 11, lineHeight: 16, fontWeight: '700', color: Colors.white, textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  rowTrack: { flex: 1, minWidth: 0 },
  rowTexts: { paddingLeft: LEVEL_INDENT, paddingTop: 4 },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  rowIcon: { width: LEVEL_ICON, alignItems: 'flex-start' },
  rowDetail: { flex: 1, minWidth: 0, fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '90%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  grab: { width: 36, height: 4, borderRadius: 2, backgroundColor: Colors.border, alignSelf: 'center', marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: Colors.text },
  big: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, marginBottom: 10 },
  bigLevel: { fontSize: 40, fontWeight: '700', color: Colors.primaryLight },
  bigText: { fontSize: 13, color: Colors.textSecondary, lineHeight: 19, flex: 1 },
  sheetBar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: Colors.surfaceLight },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, marginTop: 10, marginBottom: 8 },
  legendItem: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendWeight: { fontSize: 12, color: Colors.textMuted },
  legendText: { fontSize: 12, color: Colors.textSecondary },
  skillsTitle: { fontSize: 13, fontWeight: '700', color: Colors.text, marginTop: 6, marginBottom: 2 },
  skillRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  skillAverage: { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 2, paddingTop: 8 },
  skillName: { flex: 1, fontSize: 13, color: Colors.text },
  skillWords: { width: 80, textAlign: 'right', fontSize: 12, color: Colors.textSecondary },
  skillPick: { paddingHorizontal: 8, borderRadius: 10 },
  skillPicked: { backgroundColor: Colors.surfaceLight },
  skillGain: { minWidth: 48, textAlign: 'right', fontSize: 13 },
  speakHint: { fontSize: 12, color: Colors.textMuted, marginBottom: 8 },
  rung: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  rungLevel: { width: 30, fontSize: 14, fontWeight: '700', color: Colors.text },
  rungReached: { color: Colors.primaryLight },
  rungFuture: { color: Colors.textMuted },
  rungBar: { flex: 1, justifyContent: 'center' },
  rungWords: { marginLeft: 'auto', fontSize: 13, color: Colors.textSecondary },
  note: { flexDirection: 'row', gap: 6, marginTop: 10 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17, color: Colors.textSecondary },
});

import { languageKey } from '../constants/languages';
import type { WordEntry } from '../types';
import { skillWeight } from './cefr';
import { knownListSpelling, type KnownBatch } from './knownList';
import { carryFromLevel, isSpeakingOn, SKILLS, type SenseSkill, type Skill, type TypeResult } from './skills';
import { localDay, streakDay, streakNoon } from './wordQuiz';

/**
 * How many words each language had in each skill at the end of each day, for the growth graphs (LYR-432),
 * counted as its level counts them (cefr.ts) but without the words a vocabulary test marked known: those were
 * known already, so taking a test doesn't look like growth. A day keeps only the languages that changed on it.
 */
export type SkillCounts = Partial<Record<Skill, number>>;
export type LevelHistory = Record<string, Record<string, SkillCounts>>;

export const LEVEL_HISTORY_KEY = '@lyricsionary_level_history';
export const isLevelHistory = (v: unknown): v is LevelHistory => !!v && typeof v === 'object' && !Array.isArray(v);

/** A graph is at least this many days long, however new the language is */
export const MIN_HISTORY_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Words of a language with the forms linked to a saved base word together, as the level counts them once */
function wordFamilies(words: WordEntry[], key: string): WordEntry[][] {
  const ids = new Set(words.map((w) => w.id));
  const families = new Map<string, WordEntry[]>();
  for (const w of words) {
    if (languageKey(w.language) !== key) continue;
    const root = w.baseId && ids.has(w.baseId) ? w.baseId : w.id;
    const family = families.get(root);
    if (family) family.push(w);
    else families.set(root, [w]);
  }
  return [...families.values()];
}

/** The spellings a language's vocabulary tests marked known, whether still on the list or saved since */
function testedWords(batches: KnownBatch[], key: string): Set<string> {
  return new Set(batches.filter((b) => b.language === key).flatMap((b) => b.words));
}

/** Whether a word counts in the skill's growth: a tested word's meaning was known already, its other skills weren't */
const grows = (w: WordEntry, skill: Skill, tested: Set<string>) => skill !== 'meaning' || !tested.has(knownListSpelling(w.word));

/** The words a language has now in each skill, without tested ones */
export function countSkills(words: WordEntry[], batches: KnownBatch[], language: string): Record<Skill, number> {
  const key = languageKey(language);
  const tested = testedWords(batches, key);
  const counts: Record<Skill, number> = { meaning: 0, listening: 0, writing: 0, speaking: 0 };
  for (const family of wordFamilies(words, key)) {
    // Added up in points, so the same words give the same number in any order
    for (const skill of SKILLS) counts[skill] += Math.round(100 * Math.max(0, ...family.map((w) => (grows(w, skill, tested) ? skillWeight(w, skill) : 0))));
  }
  for (const skill of SKILLS) counts[skill] /= 100;
  return counts;
}

/** Quiz results as they were at `time`: a type answered again since goes back to its last answer before */
function resultsAt(results: Record<string, TypeResult> | undefined, word: WordEntry, time: number, meaningKey?: string): Record<string, TypeResult> {
  const then: Record<string, TypeResult> = {};
  for (const [id, r] of Object.entries(results ?? {})) if (r.at <= time) then[id] = r;
  for (const e of word.history ?? []) {
    if (!e.type || e.at > time || (results?.[e.type]?.at ?? 0) <= time) continue;
    if (meaningKey !== undefined && e.meaningKey !== meaningKey) continue;
    then[e.type] = { correct: !!e.correct, at: e.at };
  }
  return then;
}

/** The word as it was at `time`, as near as its history tells; null before it was saved */
function wordAt(word: WordEntry, time: number): WordEntry | null {
  const events = word.history ?? [];
  if ((word.savedAt ?? events[0]?.at ?? 0) > time) return null;
  // Credit set by hand or by a boost came with the last such change; before it, the level picked by then
  const byHand = events.filter((e) => e.boost || (e.level && !e.saved));
  const settled = !byHand.length || byHand[byHand.length - 1].at <= time;
  const carry = settled ? undefined : carryFromLevel([...events].reverse().find((e) => e.level && e.at <= time)?.level);
  const senses: Record<string, SenseSkill> | undefined =
    word.senses &&
    Object.fromEntries(
      Object.entries(word.senses).map(([key, s]) => [key, { ...s, quizTypes: resultsAt(s.quizTypes, word, time, key), carry: carry ? carry.meaning : s.carry }])
    );
  return { ...word, quizTypes: resultsAt(word.quizTypes, word, time), skillCarry: carry ?? word.skillCarry, ...(senses ? { senses } : {}) };
}

/**
 * The days before the counts were kept, pieced together from the words' answers. An estimate: a word's
 * oldest answers and changes that left no event aren't known. Today isn't included.
 */
export function rebuildLevelHistory(words: WordEntry[], batches: KnownBatch[], now: number): LevelHistory {
  const today = streakDay(now);
  const history: LevelHistory = {};
  for (const key of new Set(words.map((w) => languageKey(w.language)))) {
    const tested = testedWords(batches, key);
    const base: Record<Skill, number> = { meaning: 0, listening: 0, writing: 0, speaking: 0 };
    // What each day added to each skill
    const changes = new Map<string, Record<Skill, number>>();
    for (const family of wordFamilies(words, key)) {
      const times = new Map<string, number>();
      for (const w of family) {
        for (const at of [w.savedAt, ...(w.history ?? []).map((e) => e.at)]) {
          if (at) times.set(streakDay(at), Math.max(times.get(streakDay(at)) ?? 0, at));
        }
      }
      const weights = (time: number) => {
        const then = family.map((w) => wordAt(w, time)).filter((w): w is WordEntry => !!w);
        return SKILLS.map((skill) => Math.max(0, ...then.map((w) => (grows(w, skill, tested) ? skillWeight(w, skill) : 0))));
      };
      // Words with no dates at all were there from the start
      let was = weights(Math.min(...times.values(), now) - 1);
      SKILLS.forEach((skill, i) => (base[skill] += was[i]));
      for (const [day, time] of [...times].sort((a, b) => a[1] - b[1])) {
        if (day >= today) break;
        const is = weights(time);
        if (is.every((v, i) => v === was[i])) continue;
        const change = changes.get(day) ?? { meaning: 0, listening: 0, writing: 0, speaking: 0 };
        SKILLS.forEach((skill, i) => (change[skill] += is[i] - was[i]));
        changes.set(day, change);
        was = is;
      }
    }
    const total = { ...base };
    for (const day of [...changes.keys()].sort()) {
      SKILLS.forEach((skill) => (total[skill] += changes.get(day)![skill]));
      (history[day] ??= {})[key] = { ...total };
    }
  }
  return history;
}

const sameCounts = (a: SkillCounts | undefined, b: SkillCounts) => !!a && SKILLS.every((s) => (a[s] ?? 0) === (b[s] ?? 0));

/** A language's counts at the end of `day`: from that day or the last one before it that changed */
function countsOn(history: LevelHistory, days: string[], key: string, day: string): SkillCounts | undefined {
  for (let i = days.length - 1; i >= 0; i--) if (days[i] <= day && history[days[i]][key]) return history[days[i]][key];
  return undefined;
}

/**
 * The kept days counted again now that every point counts (LYR-593), so the graphs don't show
 * the recount as words gained on one day. `rebuilt` is rebuildLevelHistory under the new rule; each day keeps the
 * larger of the two, as a word deleted since is only in the kept one. Counting it twice changes nothing.
 */
export function restateLevelHistory(kept: LevelHistory, rebuilt: LevelHistory): LevelHistory {
  const days = [...new Set([...Object.keys(kept), ...Object.keys(rebuilt)])].sort();
  const keys = [...new Set(Object.values(rebuilt).flatMap((day) => Object.keys(day)))];
  const next: LevelHistory = { ...kept };
  // Where each language stood on the day reached so far: as kept, as rebuilt, and as written
  const was: Record<string, SkillCounts> = {};
  const now: Record<string, SkillCounts> = {};
  const written: Record<string, SkillCounts> = {};
  for (const day of days) {
    for (const [key, counts] of Object.entries(kept[day] ?? {})) written[key] = was[key] = counts;
    for (const key of keys) {
      if (rebuilt[day]?.[key]) now[key] = rebuilt[day][key];
      if (!now[key]) continue;
      const larger = Object.fromEntries(SKILLS.map((s) => [s, Math.max(was[key]?.[s] ?? 0, now[key][s] ?? 0)])) as Record<Skill, number>;
      if (sameCounts(written[key], larger)) continue;
      next[day] = { ...next[day], [key]: larger };
      written[key] = larger;
    }
  }
  return next;
}

/** The history with today's counts as they are now; the same object when nothing changed */
export function recordLevelDay(history: LevelHistory, words: WordEntry[], batches: KnownBatch[], now: number): LevelHistory {
  const today = streakDay(now);
  const days = Object.keys(history).sort();
  let next = history;
  for (const key of new Set(words.map((w) => languageKey(w.language)))) {
    const counts = countSkills(words, batches, key);
    if (sameCounts(countsOn(history, days, key, today), counts)) continue;
    next = { ...next, [today]: { ...next[today], [key]: counts } };
  }
  return next;
}

export interface LevelSeries {
  /** Every day from the first one kept to the last, e.g. "2026-12-21" */
  days: string[];
  /** The words at the end of each day; the last is `total` */
  points: number[];
}

/** The skills an average is over: Speaking only when it's practiced in the language */
const averaged = (language: string) => SKILLS.filter((s) => s !== 'speaking' || isSpeakingOn(language));

const pick = (counts: SkillCounts | undefined, language: string, skill: Skill | 'average') => {
  if (skill !== 'average') return counts?.[skill] ?? 0;
  const skills = averaged(language);
  return skills.reduce((sum, s) => sum + (counts?.[s] ?? 0), 0) / Math.max(1, skills.length);
};

/**
 * A language's words in a skill by day, up to now or the end of the day `until` is in. `current` is
 * countSkills now and `total` the words its level counts now: what they differ by (tested words) was known
 * all along, so it's added to every day. Every language starts on the same day, so one range fits them all.
 */
export function levelSeries(
  history: LevelHistory,
  language: string,
  skill: Skill | 'average',
  { current, total, now, until = now }: { current: SkillCounts; total: number; now: number; until?: number }
): LevelSeries {
  const key = languageKey(language);
  const kept = Object.keys(history).sort();
  const last = streakNoon(until);
  const lastDay = localDay(last);
  const live = lastDay === streakDay(now);
  const extra = total - pick(current, language, skill);
  const latestStart = localDay(last - (MIN_HISTORY_DAYS - 1) * DAY_MS);
  const first = kept.length && kept[0] < latestStart ? kept[0] : latestStart;
  const days: string[] = [];
  for (let t = last; localDay(t) >= first; t = new Date(t).setDate(new Date(t).getDate() - 1)) days.unshift(localDay(t));
  let value = 0;
  let k = 0;
  const points = days.map((day) => {
    for (; k < kept.length && kept[k] <= day; k++) {
      const counts = history[kept[k]][key];
      if (counts) value = pick(counts, language, skill);
    }
    return Math.max(0, value + extra);
  });
  if (live) points[points.length - 1] = total;
  return { days, points };
}

/** e.g. "3 weeks", "17 days", "1 month" */
export function spanLabel(days: number): string {
  if (days === 30) return '1 month';
  if (days % 7 === 0) return days === 7 ? '1 week' : `${days / 7} weeks`;
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-21" as "21 Dec" */
export const dayLabel = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

/** The days in view, as indexes into a series */
export interface DayRange {
  from: number;
  to: number;
}

/** The shortest range: 3 days back */
export const MIN_RANGE = 3;

/** The last `back` days, or all of a shorter series */
export const lastDays = (count: number, back: number): DayRange => ({ from: Math.max(0, count - 1 - back), to: count - 1 });

export type RangePart = 'from' | 'to' | 'window';

/** The range after a handle, or the whole window, is dragged by a number of days */
export function dragRange(start: DayRange, part: RangePart, by: number, count: number): DayRange {
  const end = count - 1;
  const min = Math.min(MIN_RANGE, end);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (part === 'from') return { from: clamp(start.from + by, 0, start.to - min), to: start.to };
  if (part === 'to') return { from: start.from, to: clamp(start.to + by, start.from + min, end) };
  const move = clamp(by, -start.from, end - start.to);
  return { from: start.from + move, to: start.to + move };
}

/** Words gained each day over the given lines, in at most `max` bars, as heights 0 to 1 */
export function gainBars(lines: number[][], max = 60): number[] {
  const count = lines[0]?.length ?? 0;
  const bars = Math.min(max, count);
  const sums = new Array<number>(bars).fill(0);
  for (const line of lines) for (let i = 1; i < line.length; i++) sums[Math.floor((i * bars) / count)] += Math.max(0, line[i] - line[i - 1]);
  const most = Math.max(...sums, 0);
  // Square root, so one big day doesn't flatten the others
  return sums.map((s) => (most ? Math.sqrt(s / most) : 0));
}

/** The words axis: fitted to the values with a little room, so small growth fills the graph, and round marks on it */
export function graphScale(values: number[], marks: number): { lo: number; hi: number; ticks: number[] } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 4) hi = lo + 4;
  const room = (hi - lo) * 0.08;
  lo = Math.max(0, lo - room);
  hi += room;
  const ticksOf = (step: number) => {
    const ticks: number[] = [];
    for (let t = Math.ceil(lo / step - 1e-6) * step; t <= hi + 1e-6; t += step) ticks.push(t);
    return ticks;
  };
  const steps = [1];
  for (let p = 1; p <= 10000; p *= 10) steps.push(2 * p, 5 * p, 10 * p);
  const step = steps.reverse().find((s) => ticksOf(s).length >= marks) ?? 1;
  return { lo, hi, ticks: ticksOf(step) };
}

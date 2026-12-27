import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { CefrPill } from '../../components/CefrLevel';
import Popover, { usePopover } from '../../components/Popover';
import SwitchRow from '../../components/SwitchRow';
import { Text } from '../../components/Text';
import { getLanguageNameFromCode } from '../../constants/languages';
import { Colors } from '../../constants/theme';
import { usePersistedState } from '../../hooks/usePersistedState';
import { loadBookText } from '../../services/bookText';
import type { Book, Song } from '../../types';
import { CEFR_LEVELS, cefrColor } from '../../utils/cefr';
import { lyricsToLearn } from '../../utils/ignoredLines';
import { bookRating, loadBookRatings, rateBook } from './bookRatings';
import { hasLevels, levelList, rateText, wordLevel, type TextRatingInfo } from './levels';

const LICENSE = 'CC BY-NC-SA 4.0';
const sourceLine = (language: string) => `${levelList(language)?.source} (CEFRLex, UCLouvain) · ${LICENSE}`;

/** The pill itself, which opens `children` in a card under it, or only shows the level without them */
function Pill({ level, label, width, children }: { level: string | null; label: string; width?: number; children?: React.ReactNode }) {
  const popover = usePopover();
  const pill = level ? <CefrPill level={level} small /> : <View style={styles.none}><Text style={styles.noneText}>–</Text></View>;
  if (!children) return <View accessibilityLabel={label}>{pill}</View>;
  return (
    <>
      <TouchableOpacity onPress={popover.open} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}>
        <View ref={popover.ref} collapsable={false}>{pill}</View>
      </TouchableOpacity>
      {popover.anchor && <Popover anchor={popover.anchor} onClose={popover.close} width={width}>{children}</Popover>}
    </>
  );
}

/** Whether any of these words' languages has a list, so a list of them keeps a level column (LYR-567) */
export const hasLevelColumn = (words: { language: string }[]) => words.some((w) => hasLevels(w.language));

/**
 * A word's level. With `detail` (a word's card and page) it opens how often each level's textbooks use it,
 * and a word the list hasn't says so; without (a list's row) such a word shows nothing. `column` is for the
 * pill left of a list's words: a word without a level keeps its place, so the words stay in line
 */
export function WordLevelPill({ word, language, forms, detail = false, column = false }: { word: string; language: string; forms?: string[]; detail?: boolean; column?: boolean }) {
  const found = wordLevel(word, language, forms);
  // A language without a list keeps the column too, so a list of several languages stays in line
  if (column && !found) return <View style={styles.column} />;
  if (found === undefined || !word.trim()) return null;
  if (!found) {
    if (!detail) return null;
    return (
      <Pill level={null} label="No level">
        <Text style={styles.title}>No level</Text>
        <Text style={styles.text}>“{word}” isn’t in {levelList(language)?.source}, which lists the words found in {getLanguageNameFromCode(language) ?? language} textbooks. Slang and rare words often aren’t.</Text>
      </Pill>
    );
  }
  if (!detail) {
    const pill = <Pill level={found.level} label={`Level ${found.level}`} />;
    return column ? <View style={styles.column}>{pill}</View> : pill;
  }
  const most = Math.max(...found.freqs);
  return (
    <Pill level={found.level} label={`Level ${found.level}, show how often each level uses it`}>
      <Text style={styles.title}>{found.given ? `${found.level} · FLELex’s level for this word` : `${found.level} · first used in ${found.level} textbooks`}</Text>
      {found.lemma !== word.toLocaleLowerCase() && <Text style={styles.text}>As “{found.lemma}”</Text>}
      <View style={styles.bars}>
        {CEFR_LEVELS.slice(0, found.freqs.length).map((level, i) => (
          <View key={level} style={styles.barColumn}>
            <View style={[styles.bar, { height: Math.max(2, (found.freqs[i] / most) * 48), backgroundColor: cefrColor(level) }]} />
            <Text style={styles.barLabel}>{level}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.source}>How often textbooks of each level use it.{'\n'}{sourceLine(language)}</Text>
    </Pill>
  );
}

function Mix({ counts }: { counts: number[] }) {
  return (
    <View style={styles.mix}>
      {CEFR_LEVELS.map((level, i) => (counts[i] ? <View key={level} style={{ flex: counts[i], backgroundColor: cefrColor(level) }} /> : null))}
    </View>
  );
}

function Rating({ rating, language, style }: { rating: TextRatingInfo; language: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.rating, style]}>
      <Pill level={rating.level} width={300} label={`Rated ${rating.level}, ${rating.harder}% of words B2 and up, show the split`}>
        <Text style={styles.title}>{`${rating.percents.slice(0, CEFR_LEVELS.indexOf(rating.level) + 1).reduce((a, b) => a + b, 0)}% of its words are ${rating.level} or easier`}</Text>
        <Mix counts={rating.counts} />
        <View style={styles.legend}>
          {CEFR_LEVELS.map((level, i) => (
            <View key={level} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: cefrColor(level) }]} />
              <Text style={styles.text}>{`${level} ${rating.percents[i]}%`}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.source}>
          Each different word counts once.{rating.missing ? ` ${rating.missing} with no level ${rating.missing === 1 ? 'is' : 'are'} left out.` : ''}{'\n'}
          {sourceLine(language)}
        </Text>
      </Pill>
      <View style={styles.ratingBody}>
        <Mix counts={rating.counts} />
        <Text style={styles.ratingText}>{`${rating.harder}% B2 and up`}</Text>
      </View>
    </View>
  );
}

// A song's rating, kept until the song changes (a changed song is a new object)
const songRatings = new WeakMap<object, TextRatingInfo | null>();

/** A song's level: the one covering 90% of its words; nothing when its language has no list */
export function SongRating({ song, style }: { song: Pick<Song, 'originalLyrics' | 'originalLanguages' | 'ignoredLines'>; style?: StyleProp<ViewStyle> }) {
  // By its main language: another language's words would mostly be missing from that list
  const language = song.originalLanguages?.[0];
  if (!language || !hasLevels(language)) return null;
  let rating = songRatings.get(song);
  if (rating === undefined) songRatings.set(song, (rating = rateText(lyricsToLearn(song), language)));
  return rating ? <Rating rating={rating} language={language} style={style} /> : null;
}

// The books are read one at a time so a list of them doesn't stall taps
let reading: Promise<unknown> = Promise.resolve();

/** A downloaded book's level, over all its chapters; worked out only while its screen shows */
export function BookRating({ book, style }: { book: Pick<Book, 'id' | 'languages' | 'textAt' | 'notHere'>; style?: StyleProp<ViewStyle> }) {
  const main = book.languages[0];
  const language = !book.notHere && main && hasLevels(main) ? main : undefined;
  const key = `${book.id}:${book.textAt ?? 0}:${language}`;
  // Not while the Library builds this screen out of sight (LYR-493)
  const focused = useIsFocused();
  const [, setRead] = useState(0);
  useEffect(() => {
    if (!language) return;
    let shown = true;
    void loadBookRatings().then(() => {
      if (!shown) return;
      if (bookRating(key) !== undefined) return setRead((n) => n + 1);
      if (!focused) return;
      reading = reading.then(async () => {
        if (!shown || bookRating(key) !== undefined) return;
        const text = await loadBookText(book.id);
        if (!text) return;
        await new Promise((resolve) => setTimeout(resolve, 0));
        await rateBook(key, text.chapters.flatMap((c) => c.paragraphs.flat()).join('\n'), language);
        if (shown) setRead((n) => n + 1);
      }).catch((e) => console.warn('Rating a book failed', e));
    });
    return () => {
      shown = false;
    };
  }, [key, language, book.id, focused]);
  const rating = bookRating(key);
  return language && rating ? <Rating rating={rating} language={language} style={style} /> : null;
}

const LYRICS_KEY = '@lyricsionary_cefr_lyrics';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
// Every place that reads the setting hears of a change at once
const listeners = new Set<(on: boolean) => void>();

function useLyricsSetting(): [boolean, (on: boolean) => void] {
  const [stored, store] = usePersistedState(LYRICS_KEY, false, isBoolean);
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    listeners.add(setOn);
    return () => void listeners.delete(setOn);
  }, []);
  const set = useCallback((value: boolean) => {
    store(value);
    listeners.forEach((hear) => hear(value));
  }, [store]);
  return [on ?? stored, set];
}

/** Learn's switch for the levels under the words of the lyrics, off by default */
export function LyricLevelsSwitch(): React.ReactElement | null {
  const [on, set] = useLyricsSetting();
  return <SwitchRow label="Word levels in lyrics" hint="The CEFR level under each French, Spanish or English word." value={on} onValueChange={set} />;
}

/** What goes under each word of a lyric line while the switch is on, else undefined; '' keeps a gap's place */
export function useLyricLevels(): ((word: string, language: string | undefined) => React.ReactNode) | undefined {
  const [on] = useLyricsSetting();
  return useMemo(() => {
    if (!on) return undefined;
    return (word: string, language: string | undefined) => {
      const found = word && language ? wordLevel(word, language) : null;
      return <Text style={[styles.under, !!found && { color: cefrColor(found.level) }]}>{found ? found.level : ' '}</Text>;
    };
  }, [on]);
}

const styles = StyleSheet.create({
  column: { minWidth: 32, alignItems: 'center' },
  none: { borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.textSecondary, borderRadius: 9, paddingHorizontal: 9 },
  noneText: { fontSize: 11, color: Colors.textSecondary },
  title: { fontSize: 13, fontWeight: '700', color: Colors.text },
  text: { fontSize: 12, color: Colors.textSecondary },
  source: { fontSize: 11, lineHeight: 15, color: Colors.textSecondary },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  bar: { alignSelf: 'stretch', borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barLabel: { fontSize: 10, color: Colors.textSecondary },
  mix: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 1, alignSelf: 'stretch' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  ratingBody: { flex: 1, maxWidth: 220, gap: 3 },
  ratingText: { fontSize: 11, color: Colors.textSecondary },
  under: { fontSize: 9, lineHeight: 12, fontWeight: '700', textAlign: 'center' },
});

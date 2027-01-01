import React, { memo, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ViewToken } from 'react-native';
import { Colors } from '../constants/theme';
import { useAlphabetLookups } from '../hooks/useAlphabetLookups';
import { commonWords, hasAlphabetVoice } from '../hooks/useLetters';
import type { Alphabet } from '../languages/alphabets';
import { letterStage, metLetters, splitByLetters, type LetterProgress, type LetterStage } from '../utils/letters';
import Bone from './Bone';
import LetterSpeaker from './LetterSpeaker';
import PageList from './PageList';
import { TabSwitch } from './TabSwitch';
import { Text } from './Text';

const STAGE_COLOR: Record<LetterStage, string> = { known: Colors.success, learning: Colors.orange, new: Colors.danger };
const STAGE_NAME: Record<LetterStage, string> = { known: 'known', learning: 'still learning', new: 'not learned yet' };
const STAGES: LetterStage[] = ['known', 'learning', 'new'];

type Item = { word: string } | { title: string; count: number };
type Tab = 'readable' | 'partly';

const weakest = (stages: LetterStage[]): LetterStage => (stages.includes('new') ? 'new' : stages.includes('learning') ? 'learning' : 'known');

const plural = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`;
const partTitle = (missing: 1 | 2 | 3) => (missing === 3 ? '3 or more letters to go' : missing === 1 ? '1 letter to go' : '2 letters to go');
const keyOf = (item: Item) => ('word' in item ? item.word : item.title);

/** One word: its letters colored by how well they're known, its IPA and meaning, and its sound */
const WordRow = memo(function WordRow({ alphabet, word, ipa, meaning, loading, stages, speaker }: {
  alphabet: Alphabet;
  word: string;
  ipa?: string;
  meaning?: string;
  /** Still being looked up: grey shapes where they'll be */
  loading: boolean;
  stages: Map<string, LetterStage>;
  speaker: boolean;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.main}>
        <View style={styles.top}>
          <Text style={styles.word} accessibilityLabel={word}>
            {[...word].map((c, i) => (
              // A Korean block takes the color of its weakest letter
              <Text key={i} style={[styles.word, { color: STAGE_COLOR[weakest(alphabet.lettersOf(c).map((l) => stages.get(l) ?? 'new'))] }]}>{c}</Text>
            ))}
          </Text>
          {ipa ? <Text style={styles.ipa}>{ipa}</Text> : loading ? <Bone style={styles.ipaBone} /> : null}
        </View>
        {meaning ? <Text style={styles.meaning}>{meaning}</Text> : loading ? <Bone style={styles.meaningBone} /> : <Text style={styles.meaning}>No meaning to show</Text>}
      </View>
      {speaker && <LetterSpeaker text={alphabet.spelling(word)} code={alphabet.code} size={44} label={`Hear ${word}`} plain />}
    </View>
  );
});

/**
 * The common words behind the course's count (LYR-611): the ones that can be read with the letters met, and the rest
 * by how many letters they still need. IPA and meanings are the saved word's, else read from Wiktionary for the rows
 * on screen and kept, as Learn does for a song's words
 */
export default function ReadableWords({ alphabet, progress }: { alphabet: Alphabet; progress: LetterProgress }) {
  const ear = hasAlphabetVoice(alphabet);
  const [tab, setTab] = useState<Tab>('readable');
  const parts = useMemo(() => splitByLetters(commonWords(alphabet), metLetters(progress)), [alphabet, progress]);
  const stages = useMemo(() => new Map(alphabet.all.map((c) => [c, letterStage(progress[c], ear)])), [alphabet, progress, ear]);
  const items = useMemo<Item[]>(
    () => (tab === 'readable' ? parts.readable.map((word) => ({ word })) : parts.partly.flatMap((p) => [{ title: partTitle(p.missing), count: p.words.length }, ...p.words.map((word) => ({ word }))])),
    [parts, tab]
  );
  const heads = useMemo(() => items.flatMap((item, i) => ('title' in item ? [i] : [])), [items]);
  const partlyCount = parts.partly.reduce((n, p) => n + p.words.length, 0);

  const [visible, setVisible] = useState<{ from: number; to: number } | null>(null);
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const at = viewableItems.flatMap((v) => (v.index === null || v.index === undefined ? [] : [v.index]));
    if (at.length) setVisible({ from: Math.min(...at), to: Math.max(...at) });
  }).current;
  const paragraphs = useMemo(() => items.map((item) => ('word' in item ? [alphabet.spelling(item.word)] : [])), [alphabet, items]);
  const { lookUp, stamp } = useAlphabetLookups(alphabet, paragraphs, visible);

  const renderItem = ({ item }: { item: Item }) => {
    if ('title' in item) {
      return (
        <View style={styles.head}>
          <Text style={styles.headTitle}>{item.title}</Text>
          <Text style={styles.headCount}>{plural(item.count)}</Text>
        </View>
      );
    }
    const { ipa, meaning, loading } = lookUp(item.word);
    return (
      <WordRow
        alphabet={alphabet}
        word={item.word}
        ipa={ipa}
        meaning={meaning}
        loading={loading}
        stages={stages}
        speaker={ear}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.bar}>
        <TabSwitch<Tab>
          fill
          options={[
            { key: 'readable', label: 'Can read', badge: parts.readable.length },
            { key: 'partly', label: 'Partly', badge: partlyCount },
          ]}
          selected={tab}
          onSelect={(next) => { setVisible(null); setTab(next); }}
        />
        <View style={styles.legend}>
          {STAGES.map((stage) => (
            <Text key={stage} style={styles.legendText}>
              <Text style={[styles.legendLetter, { color: STAGE_COLOR[stage] }]}>{alphabet.sample}</Text>
              {` ${STAGE_NAME[stage]}`}
            </Text>
          ))}
        </View>
      </View>
      {/* One list per tab, so each starts at its top */}
      <PageList
        key={tab}
        data={items}
        keyExtractor={keyOf}
        renderItem={renderItem}
        extraData={stamp}
        stickyHeaderIndices={heads}
        initialNumToRender={16}
        onViewableItemsChanged={onViewableItemsChanged}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>{tab === 'readable' ? 'Take a lesson, and the words you can read show here.' : 'You can read all of them.'}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignSelf: 'stretch' },
  bar: { paddingHorizontal: 16, paddingBottom: 6, gap: 8 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 2 },
  legendText: { fontSize: 13, color: Colors.textSecondary },
  legendLetter: { fontSize: 16, fontWeight: '700' },
  list: { paddingHorizontal: 16, paddingBottom: 16 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingTop: 10, paddingBottom: 6, backgroundColor: Colors.background },
  headTitle: { fontSize: 14, fontWeight: '600', color: Colors.text },
  headCount: { fontSize: 13, color: Colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 5, borderTopWidth: 1, borderTopColor: Colors.border },
  main: { flex: 1, minWidth: 0, gap: 1 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 9 },
  word: { fontSize: 20, fontWeight: '600' },
  ipa: { fontSize: 14, color: Colors.textSecondary },
  meaning: { fontSize: 14, color: Colors.textSecondary },
  ipaBone: { alignSelf: 'center', width: 64, height: 12, borderRadius: 6 },
  meaningBone: { width: 110, height: 12, borderRadius: 6, marginVertical: 3.5 },
  empty: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', paddingVertical: 24 },
});

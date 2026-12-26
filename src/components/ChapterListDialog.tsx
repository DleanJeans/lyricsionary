import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import type { BookChapter } from '../types';
import { chapterEntries, currentEntry, isOpen, shownEntries, type ChapterEntry } from '../utils/books/chapterSections';
import Dialog, { dialogStyles } from './Dialog';
import { Text } from './Text';

/** Rows drawn at once, and added at a time after them, so a long book's list opens right away */
const FIRST_ROWS = 40;
const MORE_ROWS = 60;
const INDENT = 16;
/** Deeper rows stay here, so a narrow phone keeps room for their text */
const MAX_INDENT = 4;

interface Props {
  visible: boolean;
  title: string;
  hint?: string;
  chapters: BookChapter[] | undefined;
  /** The chapter and paragraph being read */
  chapter: number;
  paragraph: number;
  /** A chapter, or with `paragraph` a heading inside it */
  onPick: (chapter: number, paragraph?: number) => void;
  onClose: () => void;
}

/** A book's chapters with the headings inside them (LYR-415); a row with others under it folds */
export default function ChapterListDialog({ visible, title, hint, onClose, ...list }: Props) {
  // Kept while the reader is open, so the list opens again as it was left
  const [tapped, setTapped] = useState<ReadonlyMap<string, boolean>>(new Map());
  const { chapters } = list;
  useEffect(() => setTapped(new Map()), [chapters]);
  return (
    <Dialog visible={visible} title={title} onClose={onClose} closeButton>
      {!!hint && <Text style={dialogStyles.hint}>{hint}</Text>}
      {visible && chapters && <ChapterList {...list} chapters={chapters} tapped={tapped} setTapped={setTapped} />}
    </Dialog>
  );
}

function ChapterList({
  chapters,
  chapter,
  paragraph,
  onPick,
  tapped,
  setTapped,
}: Pick<Props, 'chapter' | 'paragraph' | 'onPick'> & {
  chapters: BookChapter[];
  tapped: ReadonlyMap<string, boolean>;
  setTapped: React.Dispatch<React.SetStateAction<ReadonlyMap<string, boolean>>>;
}) {
  const entries = useMemo(() => chapterEntries(chapters), [chapters]);
  const rows = useMemo(() => shownEntries(entries, chapter, tapped), [entries, chapter, tapped]);
  const folders = useMemo(() => entries.filter((e) => e.holds), [entries]);
  const anyOpen = folders.some((e) => isOpen(e, chapter, tapped));

  // The place being read; when it's folded away, the row it's in
  const reading = useMemo(() => currentEntry(entries, chapter, paragraph), [entries, chapter, paragraph]);
  const readingAt = useMemo(() => {
    const path = reading ? [...reading.parents, reading.key] : [];
    return rows.reduce((at, row, i) => (path.includes(row.key) ? i : at), 0);
  }, [rows, reading]);

  const [count, setCount] = useState(() => readingAt + FIRST_ROWS);
  useEffect(() => {
    if (count >= rows.length) return;
    const timer = setTimeout(() => setCount((c) => c + MORE_ROWS), 50);
    return () => clearTimeout(timer);
  }, [count, rows.length]);

  // Opens with the place being read in view
  const scroll = useRef<ScrollView>(null);
  const height = useRef(0);
  const readingY = useRef<number | null>(null);
  const placed = useRef(false);
  const place = () => {
    if (placed.current || !height.current || readingY.current === null) return;
    placed.current = true;
    scroll.current?.scrollTo({ y: Math.max(0, readingY.current - height.current / 3), animated: false });
  };
  const onReadingLayout = useRef((y: number) => {
    readingY.current = y;
    place();
  }).current;

  const pick = useRef(onPick);
  pick.current = onPick;
  const onRowPick = useCallback((entry: ChapterEntry) => pick.current(entry.chapter, entry.paragraph), []);
  const onFold = useCallback((key: string, open: boolean) => setTapped((t) => new Map(t).set(key, open)), [setTapped]);

  return (
    <>
      {folders.length > 0 && (
        <TouchableOpacity style={styles.all} onPress={() => setTapped(new Map(folders.map((e) => [e.key, !anyOpen])))} accessibilityRole="button">
          <Ionicons name={anyOpen ? 'contract-outline' : 'expand-outline'} size={15} color={Colors.primaryLight} />
          <Text style={styles.allText}>{anyOpen ? 'Collapse all' : 'Expand all'}</Text>
        </TouchableOpacity>
      )}
      <ScrollView
        ref={scroll}
        onLayout={(e) => {
          height.current = e.nativeEvent.layout.height;
          place();
        }}
      >
        {rows.slice(0, count).map((entry, i) => (
          <ChapterRow
            key={entry.key}
            entry={entry}
            open={!!entry.holds && isOpen(entry, chapter, tapped)}
            on={i === readingAt}
            onPick={onRowPick}
            onFold={onFold}
            onReadingLayout={i === readingAt ? onReadingLayout : undefined}
          />
        ))}
      </ScrollView>
    </>
  );
}

const ChapterRow = memo(function ChapterRow({
  entry,
  open,
  on,
  onPick,
  onFold,
  onReadingLayout,
}: {
  entry: ChapterEntry;
  open: boolean;
  on: boolean;
  onPick: (entry: ChapterEntry) => void;
  onFold: (key: string, open: boolean) => void;
  onReadingLayout?: (y: number) => void;
}) {
  const section = entry.paragraph !== undefined;
  return (
    <View
      style={[styles.row, { marginLeft: INDENT * Math.min(entry.depth, MAX_INDENT) }, on && styles.rowOn]}
      onLayout={onReadingLayout && ((e) => onReadingLayout(e.nativeEvent.layout.y))}
    >
      <TouchableOpacity style={styles.pick} onPress={() => onPick(entry)} accessibilityRole="button" accessibilityState={{ selected: on }}>
        <Text style={[styles.text, section && styles.sectionText, on && styles.textOn]}>{entry.title}</Text>
      </TouchableOpacity>
      {entry.holds && (
        <TouchableOpacity
          style={styles.fold}
          onPress={() => onFold(entry.key, !open)}
          accessibilityRole="button"
          accessibilityLabel={`${open ? 'Collapse' : 'Expand'} ${entry.title}`}
          accessibilityState={{ expanded: open }}
        >
          <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={18} color={Colors.textSecondary} />
        </TouchableOpacity>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  all: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6, minHeight: 32, paddingHorizontal: 10 },
  allText: { color: Colors.primaryLight, fontSize: 14, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'stretch', borderRadius: 8 },
  rowOn: { backgroundColor: Colors.surfaceLight },
  pick: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 4 },
  text: { color: Colors.textSecondary, fontSize: 15 },
  sectionText: { fontSize: 14 },
  textOn: { color: Colors.text, fontWeight: '600' },
  fold: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

import React, { useEffect, useRef, useState } from 'react';
import { View, ScrollView, StyleSheet, Pressable, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './Text';
import { Colors } from '../constants/theme';
import { autoGrowWeb } from '../utils/autoGrowInput';
import { lineInputRows } from '../utils/lineInputRows';
import { columnRowCount, editCell, mergeCellUp } from '../utils/columnLines';
import { sidewaysTouch } from '../utils/sidewaysTouch';

const GUTTER = 44;
const MIN_COLUMN = 300;

interface Props {
  /** Lyrics of each column: the original first, then every translation */
  columns: string[];
  /** One header cell per column, drawn by the screen */
  headers: React.ReactNode[];
  activeColumn: number;
  onActivate: (column: number) => void;
  onChange: (column: number, text: string) => void;
  /** A line opened from Learn: highlighted, scrolled to, and focused in the original when asked */
  revealLine?: { index: number; key: string; focus?: boolean } | null;
  onLeaveRevealedLine?: () => void;
  /** Picking rows instead of editing: tapping a row ticks it */
  selection?: { selected: Set<number>; onToggle: (index: number) => void } | null;
}

// The original and every translation side by side, rows lined up by line number.
// A row is as tall as its tallest cell, so wrapped lines never push the columns out of step.
export default function EditorColumns({ columns, headers, activeColumn, onActivate, onChange, revealLine, onLeaveRevealedLine, selection }: Props) {
  const rows = columnRowCount(columns);
  const lineSets = columns.map((c) => c.split('\n'));
  const inputRefs = useRef<Record<string, any>>({});
  const cursorRef = useRef<Record<string, number>>({});
  const [focusTarget, setFocusTarget] = useState<{ column: number; row: number; cursor?: number } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const rowYRef = useRef<Record<number, number>>({});
  const pendingRevealRef = useRef<{ index: number; focus?: boolean } | null>(null);

  const reveal = () => {
    const pending = pendingRevealRef.current;
    const y = pending ? rowYRef.current[pending.index] : undefined;
    if (!pending || y === undefined) return;
    pendingRevealRef.current = null;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 40), animated: true });
    if (pending.focus) inputRefs.current[`0-${pending.index}`]?.focus();
  };
  useEffect(() => {
    if (!revealLine) return;
    pendingRevealRef.current = { index: revealLine.index, focus: revealLine.focus };
    const timer = setTimeout(reveal, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealLine?.key]);

  useEffect(() => {
    if (!focusTarget) return;
    const { column, row, cursor } = focusTarget;
    const ref = inputRefs.current[`${column}-${row}`];
    if (ref) {
      ref.focus();
      if (cursor !== undefined) {
        requestAnimationFrame(() => {
          if (typeof ref.setNativeProps === 'function') ref.setNativeProps({ selection: { start: cursor, end: cursor } });
          else (ref as unknown as HTMLTextAreaElement).setSelectionRange?.(cursor, cursor);
        });
      }
    }
    setFocusTarget(null);
  }, [focusTarget, columns]);

  const apply = (column: number, edit: { lyrics: string; focusRow?: number; cursor?: number }) => {
    onChange(column, edit.lyrics);
    if (edit.focusRow !== undefined) setFocusTarget({ column, row: edit.focusRow, cursor: edit.cursor });
  };

  const renderCell = (column: number, row: number) => {
    const lines = lineSets[column];
    const exists = row < lines.length;
    const key = `${column}-${row}`;
    return (
      <View key={column} style={[styles.cell, activeColumn === column && styles.cellActive]}>
        <TextInput
          ref={(el) => { if (el) { inputRefs.current[key] = el; if (Platform.OS === 'web') autoGrowWeb(el); } }}
          style={[styles.input, column === 0 ? styles.inputOriginal : null]}
          numberOfLines={lineInputRows(Platform.OS)}
          value={exists ? lines[row] : ''}
          placeholder={exists ? undefined : '–'}
          placeholderTextColor={Colors.textMuted}
          onChangeText={(text) => {
            apply(column, editCell(columns[column], row, text));
            if (Platform.OS === 'web') autoGrowWeb(inputRefs.current[key]);
          }}
          onKeyPress={(e) => {
            if (e.nativeEvent.key !== 'Backspace' || (cursorRef.current[key] ?? 0) !== 0 || !exists) return;
            const merged = mergeCellUp(columns[column], row);
            if (!merged) return;
            (e as any).preventDefault?.();
            apply(column, merged);
          }}
          onSelectionChange={(e) => { cursorRef.current[key] = e.nativeEvent.selection.start; }}
          multiline
          blurOnSubmit={false}
          scrollEnabled={false}
          onFocus={() => {
            onActivate(column);
            if (revealLine && revealLine.index !== row) onLeaveRevealedLine?.();
          }}
          editable={!selection}
          pointerEvents={selection ? 'none' : 'auto'}
        />
      </View>
    );
  };

  const renderRow = (row: number) => {
    const picked = selection?.selected.has(row);
    const body = (
      <View
        style={[styles.row, (picked || revealLine?.index === row) && styles.rowHighlight]}
        onLayout={(e) => { rowYRef.current[row] = e.nativeEvent.layout.y; if (pendingRevealRef.current?.index === row) reveal(); }}
      >
        <Pressable style={styles.gutter} onPress={() => inputRefs.current[`${activeColumn}-${row}`]?.focus()} disabled={!!selection}>
          {selection ? (
            <Ionicons name={picked ? 'checkbox' : 'square-outline'} size={20} color={picked ? Colors.primary : Colors.textMuted} />
          ) : (
            <Text style={[styles.number, revealLine?.index === row && styles.numberRevealed]}>{row + 1}</Text>
          )}
        </Pressable>
        {columns.map((_, c) => renderCell(c, row))}
      </View>
    );
    if (!selection) return <View key={row}>{body}</View>;
    return (
      <Pressable key={row} onPress={() => selection.onToggle(row)} accessibilityRole="checkbox" accessibilityState={{ checked: !!picked }} accessibilityLabel={`Line ${row + 1}`}>
        {body}
      </Pressable>
    );
  };

  return (
    <View style={styles.frame}>
      <ScrollView horizontal {...sidewaysTouch} style={styles.horizontal} contentContainerStyle={styles.horizontalContent} showsHorizontalScrollIndicator={false}>
        <View style={styles.grid}>
          <View style={styles.headerRow}>
            <View style={styles.gutter} />
            {headers.map((h, c) => <View key={c} style={styles.headerCell}>{h}</View>)}
          </View>
          <ScrollView ref={scrollRef} style={styles.vertical} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            {Array.from({ length: rows }, (_, r) => renderRow(r))}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, overflow: 'hidden' },
  horizontal: { flex: 1 },
  horizontalContent: { flexGrow: 1, minWidth: '100%' },
  grid: { flex: 1, minWidth: GUTTER + MIN_COLUMN },
  vertical: { flex: 1 },
  headerRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Colors.border, backgroundColor: '#171728' },
  headerCell: { flex: 1, minWidth: MIN_COLUMN, borderLeftWidth: 1, borderLeftColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowHighlight: { backgroundColor: 'rgba(108, 92, 231, 0.18)' },
  gutter: { width: GUTTER, paddingTop: 9, paddingRight: 8, alignItems: 'flex-end' },
  number: { color: Colors.textMuted, fontSize: 13 },
  numberRevealed: { color: Colors.primaryLight, fontWeight: '700' },
  cell: { flex: 1, minWidth: MIN_COLUMN, borderLeftWidth: 1, borderLeftColor: Colors.border, paddingHorizontal: 8, paddingVertical: 3 },
  cellActive: { backgroundColor: 'rgba(108, 92, 231, 0.04)' },
  input: {
    color: Colors.text,
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: 4,
    paddingHorizontal: 4,
    textAlignVertical: 'top',
    ...({ outlineStyle: 'none', outlineWidth: 0 } as object),
  },
  inputOriginal: {},
});

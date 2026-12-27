import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useFloatingBarSpace, useListBottomInset } from '../navigation/floatingTabBar';
import { Colors, ui } from '../constants/theme';
import { getFlagForLanguage, isSameLanguage } from '../constants/languages';
import { useIsWide } from '../hooks/useLayout';
import { useLibrary } from '../store/useLibrary';
import { useSnippets } from '../store/useSnippets';
import { BOOK_COLUMN_GAP, bookColumns } from '../utils/books/columns';
import { TOAST_UNDO_MS } from '../utils/pendingDelete';
import { matchesSearch } from '../utils/search';
import { openSnippetCard } from '../navigation/openText';
import { snippetSource, sortSnippets } from '../utils/snippets/snippets';
import ActionSheet, { SheetAction } from './ActionSheet';
import Chip from './Chip';
import HidingList from './HidingList';
import { LibraryRows } from './LibraryBody';
import type { HidingRows } from '../hooks/useHidingRows';
import LanguageSelect from './LanguageSelect';
import SnippetCard from './SnippetCard';
import SnippetDialog, { type SnippetDialogRequest } from './SnippetDialog';
import SongPickDialog from './SongPickDialog';
import { Text } from './Text';
import Toast from './Toast';
import type { Snippet } from '../types';

interface Props {
  /** The Library's measured width, so the columns are right the first time */
  width: number;
  /** Shows the snippets whose text or source has it */
  query: string;
  request: SnippetDialogRequest | null;
  setRequest: (request: SnippetDialogRequest | null) => void;
  hiding: HidingRows;
}

/** The Library's list of snippets (LYR-488). `request` is what its paste dialog opens on */
function SnippetsTab({ width, query, request, setRequest, hiding }: Props) {
  const navigation = useNavigation<any>();
  const focused = useIsFocused();
  const bottomInset = useListBottomInset();
  const barSpace = useFloatingBarSpace();
  const wide = useIsWide();
  const columns = bookColumns(width, wide);
  const snippets = useSnippets((s) => s.snippets);
  const loaded = useSnippets((s) => s.loaded);
  const [filter, setFilter] = useState<string | null>(null);
  const [menu, setMenu] = useState<Snippet | null>(null);
  const [languageFor, setLanguageFor] = useState<Snippet | null>(null);
  const [songFor, setSongFor] = useState<Snippet | null>(null);
  const [deleted, setDeleted] = useState<Snippet | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const sorted = useMemo(() => sortSnippets(snippets), [snippets]);
  const languages = useMemo(() => {
    const counts: { language: string; count: number }[] = [];
    for (const s of sorted) {
      const found = counts.find((c) => isSameLanguage(c.language, s.language));
      if (found) found.count++;
      else counts.push({ language: s.language, count: 1 });
    }
    return counts;
  }, [sorted]);
  // A filter that ran out of snippets shows them all again
  const picked = languages.length > 1 && filter && languages.some((l) => l.language === filter) ? filter : null;
  const shown = useMemo(
    () => sorted.filter((s) => (!picked || isSameLanguage(s.language, picked)) && (!query.trim() || matchesSearch(s.text, query) || matchesSearch(snippetSource(s), query))),
    [sorted, picked, query],
  );
  // Held in All: its menu opens here
  const held = useLibrary((s) => s.held);
  useEffect(() => {
    if (held?.kind !== 'snippet') return;
    useLibrary.setState({ held: null });
    setMenu(snippets.find((s) => s.id === held.id) ?? null);
  }, [held, snippets]);

  // Ctrl+V outside a text field opens the paste dialog on what was pasted
  const open = !!request || !!menu || !!languageFor || !!songFor;
  useEffect(() => {
    if (Platform.OS !== 'web' || !focused || open || typeof document === 'undefined') return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const text = event.clipboardData?.getData('text') ?? '';
      if (!text.trim()) return;
      event.preventDefault();
      setRequest({ pasted: text });
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [focused, open, setRequest]);

  const read = (snippet: Snippet) => openSnippetCard(snippet.id, navigation);
  const remove = (snippet: Snippet) => {
    setMenu(null);
    useSnippets.getState().removeSnippet(snippet.id);
    setDeleted(snippet);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDeleted(null), TOAST_UNDO_MS);
  };

  // The same element until the snippets or columns change, so a tab switch doesn't redraw the cards (LYR-493)
  const list = useMemo(
    () => (
    <HidingList
      {...hiding.listProps}
      key={columns}
      data={shown}
      keyExtractor={(s) => s.id}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? styles.columns : undefined}
      contentContainerStyle={[styles.list, { paddingTop: hiding.top, paddingBottom: 40 + bottomInset }]}
      ListEmptyComponent={
        loaded && query.trim() ? (
          <Text style={styles.emptyText}>No matches</Text>
        ) : loaded ? (
          <View style={styles.empty}>
            <Ionicons name="chatbubble-ellipses-outline" size={40} color={Colors.textMuted} />
            <Text style={styles.emptyText}>
              Nothing here yet. Copy a comment, a message or a paragraph, then paste it here to read it with colors, IPA and meanings.
            </Text>
            <Pressable style={({ pressed }) => [ui.button, pressed && ui.pressed]} onPress={() => setRequest({})} accessibilityRole="button">
              <Ionicons name="clipboard-outline" size={18} color={Colors.white} />
              <Text style={ui.buttonText}>Paste</Text>
            </Pressable>
          </View>
        ) : null
      }
      renderItem={({ item }) => (
        <View style={columns > 1 ? { flex: 1, maxWidth: `${100 / columns}%` as const } : undefined}>
          <SnippetCard snippet={item} onPress={() => read(item)} onLongPress={() => setMenu(item)} />
        </View>
      )}
    />
    ),
    [shown, columns, loaded, query, bottomInset, hiding.top, hiding.listProps],
  );

  return (
    <View style={styles.tab}>
      {list}
      <LibraryRows hiding={hiding}>
        {languages.length > 1 && (
          <View style={styles.chips}>
            <Chip label={`All ${sorted.length}`} on={!picked} onPress={() => setFilter(null)} />
            {languages.map((l) => (
              <Chip key={l.language} label={`${getFlagForLanguage(l.language)} ${l.language} ${l.count}`} on={picked === l.language} onPress={() => setFilter(l.language)} />
            ))}
          </View>
        )}
      </LibraryRows>
      {!!deleted && (
        <View style={[styles.toast, { bottom: 12 + barSpace }]}>
          <Toast
            message="Snippet deleted"
            onUndo={() => {
              useSnippets.getState().restoreSnippet(deleted);
              setDeleted(null);
            }}
          />
        </View>
      )}

      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} head={<Text style={styles.menuTitle}>{menu ? snippetSource(menu) : ''}</Text>}>
        <SheetAction
          icon="language-outline"
          label="Change language"
          onPress={() => {
            setLanguageFor(menu);
            setMenu(null);
          }}
        />
        <SheetAction
          icon="create-outline"
          label="Edit text or source"
          onPress={() => {
            if (menu) setRequest({ edit: menu });
            setMenu(null);
          }}
        />
        <SheetAction
          icon="musical-notes-outline"
          label={menu?.songId ? 'Link to another song' : 'Link a song'}
          onPress={() => {
            setSongFor(menu);
            setMenu(null);
          }}
        />
        <SheetAction icon="trash-outline" label="Delete" destructive onPress={() => menu && remove(menu)} />
      </ActionSheet>
      <LanguageSelect
        open={!!languageFor}
        value={languageFor?.language ?? ''}
        onValueChange={(language) => languageFor && useSnippets.getState().updateSnippet(languageFor.id, { language })}
        onClose={() => setLanguageFor(null)}
      />
      <SongPickDialog
        visible={!!songFor}
        linked={!!songFor?.songId}
        onClose={() => setSongFor(null)}
        onPick={(song) => {
          if (songFor) useSnippets.getState().updateSnippet(songFor.id, { songId: song?.id, songName: song?.songName, songArtist: song?.artistName });
          setSongFor(null);
        }}
      />
      <SnippetDialog request={request} onClose={() => setRequest(null)} />
    </View>
  );
}

export default memo(SnippetsTab);

const styles = StyleSheet.create({
  tab: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  columns: { gap: BOOK_COLUMN_GAP, alignItems: 'flex-start' },
  list: { gap: 10 },
  empty: { alignItems: 'center', gap: 16, paddingTop: 60, paddingHorizontal: 24 },
  emptyText: { color: Colors.textSecondary, textAlign: 'center', fontSize: 15, lineHeight: 22 },
  toast: { position: 'absolute', left: 0, right: 0 },
  menuTitle: { fontSize: 16, fontWeight: '700', color: Colors.text },
});

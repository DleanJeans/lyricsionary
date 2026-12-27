import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { Colors } from '../constants/theme';
import type { HidingRows } from '../hooks/useHidingRows';
import { useFindShortcut } from '../hooks/useFindShortcut';
import { usePersistedState } from '../hooks/usePersistedState';
import { useLibraryLeaving } from '../navigation/librarySlide';
import { LIBRARY_FILTER_KEY } from '../store/useLibrary';
import { isLibraryFilter, LIBRARY_FILTERS, libraryRouteOf, type LibraryFilter } from '../utils/navTabs';
import { GLASS_BAR_HEIGHT } from '../utils/glassHeader';
import AddMenu from './AddMenu';
import { GlassActions, GlassBar, GlassPill, type GlassAction } from './GlassHeader';
import IconButton from './IconButton';
import { TabSwitch } from './TabSwitch';
import { Text, TextInput } from './Text';

export interface LibrarySearch {
  open: boolean;
  query: string;
  placeholder: string;
  onChange: (query: string) => void;
  /** Opens the search, or closes it and clears it */
  onToggle: () => void;
}

interface Props {
  filter: LibraryFilter;
  hiding: HidingRows;
  /** The screen's own buttons, before search and Add */
  actions?: React.ReactNode;
  /** The same buttons for the glass header */
  glassActions?: GlassAction[];
  search?: LibrarySearch;
}

/** The title and Add the four Library screens share (LYR-494), at the same height on each. The filter pills are in LibraryBody.
 * In Liquid Glass the pills take the title's place, so they stay in reach down a long list (LYR-566) */
export default function LibraryHeader({ filter, hiding, actions, glassActions = [], search }: Props) {
  const navigation = useNavigation<any>();
  const focused = useIsFocused();
  const leaving = useLibraryLeaving(libraryRouteOf(filter));
  const [, setFilter] = usePersistedState<LibraryFilter>(LIBRARY_FILTER_KEY, 'all', isLibraryFilter);

  useEffect(() => {
    if (!focused) return;
    setFilter(filter);
    // The other three are built out of sight a moment later, so switching to them is quick (LYR-493)
    const timer = setTimeout(() => {
      for (const f of LIBRARY_FILTERS) if (f.key !== filter) navigation.preload(f.route);
    }, 800);
    return () => clearTimeout(timer);
  }, [focused, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  useFindShortcut({
    isFocused: () => navigation.isFocused(),
    onFind: () => (search?.open ? inputRef.current?.focus() : search?.onToggle()),
    searchOpen: !!search?.open,
    onClose: () => search?.onToggle(),
    canFind: !!search,
  });

  const input = search?.open && (
    <TextInput
      style={[styles.input, hiding.glassTop !== null && styles.inputGlass]}
      placeholder={search.placeholder}
      placeholderTextColor={Colors.textMuted}
      value={search.query}
      onChangeText={search.onChange}
      autoFocus={focused}
      ref={inputRef}
    />
  );

  if (hiding.glassTop !== null) {
    return (
      // Moved away rather than see-through while its list leaves: glass goes out for good at opacity 0
      <View style={[styles.glassHeader, leaving && styles.away]} pointerEvents="box-none">
        <GlassBar glass={{ hidden: hiding.hidden, top: hiding.glassTop }} side={0}>
          {search?.open ? (
            <>
              {input}
              <GlassActions actions={[{ key: 'close', icon: 'close', label: 'Close search', onPress: search.onToggle }]} />
            </>
          ) : (
            <>
              <GlassPill>
                <TabSwitch options={GLASS_FILTERS} selected={filter} onSelect={(key) => navigation.navigate(libraryRouteOf(key))} short glass />
              </GlassPill>
              <GlassActions actions={search ? [...glassActions, { key: 'search', icon: 'search-outline', label: 'Open search', onPress: search.onToggle }] : glassActions}>
                <AddMenu glass />
              </GlassActions>
            </>
          )}
        </GlassBar>
      </View>
    );
  }

  return (
    <View style={[styles.header, leaving && styles.leaving]}>
      <View style={styles.row}>
        {search?.open ? (
          <>
            {input}
            <IconButton shortcutKey="Esc" icon="close" label="Close search" onPress={search.onToggle} />
          </>
        ) : (
          <>
            <Text style={styles.title}>Library</Text>
            {actions}
            {search && <IconButton shortcutKey="Find" icon="search" label="Open search" onPress={search.onToggle} />}
            <AddMenu />
          </>
        )}
      </View>
    </View>
  );
}

/** On the glass only the open one has room for its name */
const FILTER_ICONS = { all: 'albums-outline', songs: 'musical-notes-outline', books: 'library-outline', snippets: 'document-text-outline' } as const;
const GLASS_FILTERS = LIBRARY_FILTERS.map(({ key, label }) => ({ key, label, icon: FILTER_ICONS[key] }));

const styles = StyleSheet.create({
  // Over the list, which comes after it and starts behind it
  glassHeader: { height: GLASS_BAR_HEIGHT, zIndex: 3 },
  away: { transform: [{ translateX: 10000 }] },
  inputGlass: { height: GLASS_BAR_HEIGHT, paddingVertical: 0, borderRadius: GLASS_BAR_HEIGHT / 2 },
  header: { marginBottom: 10 },
  leaving: { opacity: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 44 },
  // Grows, so the buttons sit at the right edge; never shrinks, so the word can't break (LYR-477)
  title: { flexGrow: 1, flexShrink: 0, fontSize: 24, fontWeight: '700', color: Colors.text },
  input: {
    flex: 1,
    // Without it the input keeps its default width on web and pushes the button beside it off screen
    minWidth: 0,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: Colors.text,
    fontSize: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});

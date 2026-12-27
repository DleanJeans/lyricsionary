import React, { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { Colors } from '../constants/theme';
import { useFindShortcut } from '../hooks/useFindShortcut';
import { useIsWide } from '../hooks/useLayout';
import { usePersistedState } from '../hooks/usePersistedState';
import { useLibraryLeaving } from '../navigation/librarySlide';
import { LIBRARY_FILTER_KEY } from '../store/useLibrary';
import { isLibraryFilter, LIBRARY_FILTERS, libraryRouteOf, pillsFill, type LibraryFilter } from '../utils/navTabs';
import AddMenu from './AddMenu';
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
  /** The screen's own buttons, before search and Add */
  actions?: React.ReactNode;
  search?: LibrarySearch;
}

/** The title, Add and filter pills the four Library screens share (LYR-494), at the same height on each */
export default function LibraryHeader({ filter, actions, search }: Props) {
  const navigation = useNavigation<any>();
  const focused = useIsFocused();
  const wide = useIsWide();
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

  return (
    <View style={[styles.header, leaving && styles.leaving]}>
      <View style={styles.row}>
        {search?.open ? (
          <>
            <TextInput
              style={styles.input}
              placeholder={search.placeholder}
              placeholderTextColor={Colors.textMuted}
              value={search.query}
              onChangeText={search.onChange}
              autoFocus={focused}
              ref={inputRef}
            />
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
      <View style={!pillsFill(Platform.OS, wide) && styles.narrowPills}>
        <TabSwitch
          options={LIBRARY_FILTERS}
          selected={filter}
          onSelect={(key) => navigation.navigate(libraryRouteOf(key))}
          fill={pillsFill(Platform.OS, wide)}
          // Equal widths would squeeze "Snippets" on a narrow phone with large text
          fit={pillsFill(Platform.OS, wide)}
          cycleKey="X"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 10, marginBottom: 12 },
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
  narrowPills: { alignItems: 'flex-start' },
});

import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlatList, Platform, Pressable, StatusBar, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AppModal from './AppModal';
import { searchLanguages } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useKeyboardTop } from '../hooks/useKeyboardTop';
import { languageSections, placeDropdown, type Rect } from '../utils/dropdownPlace';
import LanguageSearchInput from './LanguageSearchInput';
import { Text } from './Text';

type Language = { code: string; name: string; flag: string };

export interface LanguageDropdownProps {
  /** What it opens from, as measureInWindow gives it */
  anchor: Rect;
  width: number;
  align: 'left' | 'right';
  /** The language picked now, or every one picked when `multiple` */
  value?: string | string[];
  /** Several can be ticked: a tap ticks or unticks and the list stays open */
  multiple?: boolean;
  /** `anchor` was measured inside a Modal */
  inModal?: boolean;
  languages: Language[];
  /** Listed first */
  likely: (string | undefined)[];
  /** A tap on a language picks it; there is nothing to confirm */
  onPick: (language: string) => void;
  /** A red last row that takes the pick away */
  removeText?: string;
  onRemove?: () => void;
  onClose: () => void;
}

/** The keyboard would cover half the list, so only a mouse and keyboard start in the search box */
const hasKeyboard = () => Platform.OS === 'web' && !!globalThis.matchMedia?.('(pointer: fine)').matches;

/** A searchable list of languages attached to what opened it (LYR-540). Drawn while there is something to pick */
export default function LanguageDropdown({ anchor, width, align, value, multiple, inModal, languages, likely, onPick, removeText, onRemove, onClose }: LanguageDropdownProps) {
  const [query, setQuery] = useState('');
  const screen = useWindowDimensions();
  // The Modal's own height: on Android the window's leaves out the system bars
  const [height, setHeight] = useState(screen.height);
  const keyboardTop = useKeyboardTop();
  const insets = useSafeAreaInsets();
  // On Android the translucent Modal starts above the status bar, but measureInWindow of the app's window doesn't count it
  const statusBar = Platform.OS === 'android' && !inModal ? StatusBar.currentHeight ?? 0 : 0;
  // A browser's keyboard or toolbars shrink the window but not the Modal
  const floor = keyboardTop ?? (Platform.OS === 'web' ? Math.min(height, screen.height) : height - insets.bottom);
  const place = placeDropdown({ ...anchor, y: anchor.y + statusBar }, { width: screen.width, height }, floor, width, align);

  const { top, rest } = languageSections(languages, likely);
  const searching = !!query.trim();
  const list = searching ? searchLanguages([...top, ...rest], query) : [...top, ...rest];
  const firstOfRest = searching || !top.length ? undefined : rest[0]?.name;

  return (
    <AppModal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.menu, place]}>
          <View style={styles.search}>
            <LanguageSearchInput value={query} onChangeText={setQuery} autoFocus={hasKeyboard()} />
          </View>
          <FlatList
            data={list}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(item) => item.code}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            initialNumToRender={12}
            ListEmptyComponent={<Text style={styles.none}>No languages match your search</Text>}
            renderItem={({ item }) => {
              const on = Array.isArray(value) ? value.includes(item.name) : item.name === value;
              return (
                <>
                  {item.name === firstOfRest && <View style={styles.separator} />}
                  <TouchableOpacity
                    style={[styles.row, on && styles.rowOn]}
                    accessibilityRole={multiple ? 'checkbox' : 'radio'}
                    accessibilityLabel={item.name}
                    accessibilityState={multiple ? { checked: on } : { selected: on }}
                    onPress={() => onPick(item.name)}
                  >
                    <Text style={styles.flag}>{item.flag}</Text>
                    <Text style={[styles.name, on && styles.nameOn]}>{item.name}</Text>
                    {on && <Ionicons name="checkmark" size={18} color={Colors.primaryLight} />}
                  </TouchableOpacity>
                </>
              );
            }}
          />
          {!!removeText && (
            <TouchableOpacity style={styles.remove} accessibilityRole="button" onPress={onRemove}>
              <Ionicons name="trash-outline" size={18} color={Colors.danger} />
              <Text style={[styles.name, { color: Colors.danger }]}>{removeText}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </AppModal>
  );
}

const BORDER = '#3A3A58';

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.6,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 8 },
  },
  search: { padding: 8 },
  list: { flexGrow: 0, flexShrink: 1 },
  listContent: { paddingHorizontal: 6, paddingBottom: 6 },
  separator: { height: 1, backgroundColor: BORDER, marginVertical: 4, marginHorizontal: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 10, borderRadius: 8 },
  rowOn: { backgroundColor: `${Colors.primary}40` },
  flag: { fontSize: 20 },
  name: { flex: 1, fontSize: 15, color: Colors.text },
  nameOn: { fontWeight: '600' },
  none: { paddingVertical: 12, paddingHorizontal: 10, color: Colors.textSecondary },
  remove: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: BORDER },
});

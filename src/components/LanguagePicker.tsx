import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity } from 'react-native';
import { LANGUAGES, searchLanguages } from '../constants/languages';
import { Colors } from '../constants/theme';
import { selectedFirst } from '../utils/selectedFirst';
import Dialog, { DialogButtons } from './Dialog';
import LanguageSearchInput from './LanguageSearchInput';
import { Text } from './Text';

interface LanguagePickerProps {
  visible: boolean;
  title: string;
  /** The languages picked now, ticked when it opens */
  value: string[];
  /** Several can be ticked, the ones already picked on top; else a tap moves the tick */
  multiple?: boolean;
  /** The languages to choose from: all of them unless given */
  languages?: { code: string; name: string; flag: string }[];
  /** Listed first (e.g. the song's); the rest sit behind "Show more languages", though searching still finds them all */
  priorityLanguages?: string[];
  /** Or made from what is ticked, e.g. "Use Vietnamese" */
  confirmText: string | ((picked: string[]) => string);
  onConfirm: (languages: string[]) => void;
  /** A red last row under the languages that takes the pick away */
  removeText?: string;
  onRemove?: () => void;
  onClose: () => void;
}

/** Picks one language or several, everywhere in the app (LYR-347). Nothing changes until the confirm button */
export default function LanguagePicker({ visible, title, value, multiple, languages = LANGUAGES, priorityLanguages, confirmText, onConfirm, removeText, onRemove, onClose }: LanguagePickerProps) {
  const [picked, setPicked] = useState(value);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  // Each opening (or next question in the same picker) starts from what is picked now, with an empty search
  useEffect(() => {
    if (!visible) return;
    setPicked(value);
    setQuery('');
    setShowAll(false);
  }, [visible, title]);

  // By the saved value, so rows don't jump while ticking
  const ordered = useMemo(() => (multiple ? selectedFirst(languages, value) : languages), [multiple, languages, value]);
  const priority = (priorityLanguages ?? []).filter(Boolean);
  const priorityList = priority.length ? languages.filter((l) => priority.includes(l.name) || picked.includes(l.name)) : [];
  const collapsed = priorityList.length > 0 && !showAll && !query.trim();

  const press = (name: string) => {
    if (!multiple) setPicked([name]);
    else setPicked(picked.includes(name) ? picked.filter((l) => l !== name) : [...picked, name]);
  };

  return (
    <Dialog visible={visible} title={title} onClose={onClose} footer={<DialogButtons onCancel={onClose} confirmText={typeof confirmText === 'string' ? confirmText : confirmText(picked)} disabled={!multiple && !picked.length} onConfirm={() => onConfirm(picked)} />}>
      {languages.length > 8 && <LanguageSearchInput value={query} onChangeText={setQuery} />}
      <FlatList
        data={collapsed ? priorityList : searchLanguages(ordered, query)}
        extraData={picked}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.code}
        style={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const on = picked.includes(item.name);
          return (
            <TouchableOpacity
              style={[styles.row, on && styles.rowOn]}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityLabel={item.name}
              accessibilityState={multiple ? { checked: on } : { selected: on }}
              onPress={() => press(item.name)}
            >
              <Text style={styles.flag}>{item.flag}</Text>
              <Text style={[styles.name, on && styles.nameOn]}>{item.name}</Text>
              {on && <Ionicons name="checkmark" size={20} color={Colors.primaryLight} />}
            </TouchableOpacity>
          );
        }}
        ListFooterComponent={
          collapsed ? (
            <TouchableOpacity style={styles.showMore} accessibilityRole="button" onPress={() => setShowAll(true)}>
              <Ionicons name="add-circle-outline" size={20} color={Colors.primaryLight} />
              <Text style={styles.showMoreText}>Show more languages</Text>
            </TouchableOpacity>
          ) : null
        }
      />
      {!!removeText && (
        <TouchableOpacity style={styles.row} accessibilityRole="button" onPress={onRemove}>
          <Ionicons name="trash-outline" size={20} color={Colors.danger} />
          <Text style={[styles.name, { color: Colors.danger }]}>{removeText}</Text>
        </TouchableOpacity>
      )}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1, maxHeight: 400 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 12, borderRadius: 10 },
  rowOn: { backgroundColor: Colors.surfaceLight },
  flag: { fontSize: 22 },
  name: { flex: 1, fontSize: 16, color: Colors.text },
  nameOn: { fontWeight: '600' },
  showMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48 },
  showMoreText: { fontSize: 15, fontWeight: '600', color: Colors.primaryLight },
});

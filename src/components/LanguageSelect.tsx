import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, Modal, FlatList, StyleSheet } from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { getFlagForLanguage, LANGUAGES, languageLabel, searchLanguages } from '../constants/languages';
import LanguageSearchInput from './LanguageSearchInput';

interface LanguageSelectProps {
  value: string;
  onValueChange: (language: string) => void;
  placeholder?: string;
  /** Languages listed first (e.g. the song's); the rest sit behind a "Show more languages" button, though searching still finds them all */
  priorityLanguages?: string[];
  /** Opened from elsewhere: the picker shows while `open` and the button isn't drawn */
  open?: boolean;
  onClose?: () => void;
}


export default function LanguageSelect({ value, onValueChange, placeholder = 'Select Language', priorityLanguages, open, onClose }: LanguageSelectProps) {
  const [showModalState, setShowModalState] = useState(false);
  const controlled = open !== undefined;
  const showModal = controlled ? open : showModalState;
  const setShowModal = (visible: boolean) => {
    setShowModalState(visible);
    if (!visible) onClose?.();
  };
  const [selectedLanguage, setSelectedLanguage] = useState(value);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const priority = (priorityLanguages ?? []).filter(Boolean);
  const priorityList = priority.length
    ? LANGUAGES.filter((l) => priority.includes(l.name) || l.name === selectedLanguage)
    : [];
  const collapsed = priorityList.length > 0 && !showAll && !query.trim();

  useEffect(() => {
    setSelectedLanguage(value);
  }, [value]);
  useEffect(() => {
    if (open) {
      setQuery('');
      setShowAll(false);
    }
  }, [open]);

  const handleSelect = () => {
    onValueChange(selectedLanguage);
    setShowModal(false);
  };

  const selectedLang = LANGUAGES.find(l => l.name === value);
  const displayText = selectedLang ? `${selectedLang.flag} ${selectedLang.name}` : value ? `${getFlagForLanguage(value)} ${languageLabel(value)}` : placeholder;

  return (
    <>
      {!controlled && <TouchableOpacity
        style={styles.selectButton}
        accessibilityRole="button"
        accessibilityLabel={value ? `Language: ${languageLabel(value)}` : placeholder}
        onPress={() => {
          setSelectedLanguage(value);
          setQuery('');
          setShowAll(false);
          setShowModal(true);
        }}
      >
        <Text style={[styles.selectText, !value && styles.selectPlaceholder]}>
          {displayText}
        </Text>
        <Ionicons name="chevron-down" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>}

      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Language</Text>
            <LanguageSearchInput value={query} onChangeText={setQuery} />
            <FlatList
              data={collapsed ? priorityList : searchLanguages(LANGUAGES, query)}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.modalItem,
                    selectedLanguage === item.name && styles.modalItemSelected,
                  ]}
                  accessibilityRole="radio"
                  accessibilityLabel={item.name}
                  accessibilityState={{ selected: selectedLanguage === item.name }}
                  onPress={() => setSelectedLanguage(item.name)}
                >
                  <Text style={styles.modalItemEmoji}>{item.flag}</Text>
                  <Text
                    style={[
                      styles.modalItemText,
                      selectedLanguage === item.name && styles.modalItemTextSelected,
                    ]}
                  >
                    {item.name}
                  </Text>
                  {selectedLanguage === item.name && (
                    <Ionicons name="checkmark" size={20} color={Colors.primary} />
                  )}
                </TouchableOpacity>
              )}
              ListFooterComponent={collapsed ? (
                <TouchableOpacity style={styles.showMore} accessibilityRole="button" onPress={() => setShowAll(true)}>
                  <Ionicons name="add-circle-outline" size={20} color={Colors.primary} />
                  <Text style={styles.showMoreText}>Show more languages</Text>
                </TouchableOpacity>
              ) : null}
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalAdd} onPress={handleSelect}>
                <Text style={styles.modalAddText}>Select</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selectButton: {
    backgroundColor: Colors.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  selectText: {
    fontSize: 15,
    color: Colors.text,
    flex: 1,
  },
  selectPlaceholder: {
    color: Colors.textMuted,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: '85%',
    maxWidth: 400,
    maxHeight: '70%',
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 16,
    textAlign: 'center',
  },
  modalList: {
    maxHeight: 400,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  modalItemSelected: {
    backgroundColor: Colors.surfaceLight,
  },
  modalItemEmoji: {
    fontSize: 24,
    marginRight: 12,
  },
  modalItemText: {
    flex: 1,
    fontSize: 16,
    color: Colors.text,
  },
  modalItemTextSelected: {
    fontWeight: '600',
    color: Colors.primary,
  },
  showMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  showMoreText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.primary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalCancel: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: Colors.background,
    alignItems: 'center',
  },
  modalCancelText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  modalAdd: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  modalAddText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
});

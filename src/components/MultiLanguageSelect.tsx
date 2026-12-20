import React, { useState } from 'react';
import { View, TouchableOpacity, Modal, FlatList, StyleSheet } from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../constants/theme';
import { LANGUAGES, searchLanguages } from '../constants/languages';
import { selectedFirst } from '../utils/selectedFirst';
import LanguageSearchInput from './LanguageSearchInput';

interface MultiLanguageSelectProps {
  value: string[];
  onValueChange?: (languages: string[]) => void;
  placeholder?: string;
  availableLanguages?: string[];
  showModal?: boolean;
  hideInput?: boolean;
  onClose?: () => void;
}

export default function MultiLanguageSelect({
  value,
  onValueChange,
  placeholder = 'Select Languages',
  availableLanguages,
  showModal: externalShowModal,
  hideInput,
  onClose,
}: MultiLanguageSelectProps) {
  const [internalShowModal, setInternalShowModal] = useState(false);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(value);
  const [query, setQuery] = useState('');

  // Use external control if provided, otherwise use internal state
  const showModal = externalShowModal !== undefined ? externalShowModal : internalShowModal;

  // Update selectedLanguages when value prop changes
  React.useEffect(() => {
    setSelectedLanguages(value);
  }, [value]);

  // Start each opening with an empty search
  React.useEffect(() => {
    if (showModal) setQuery('');
  }, [showModal]);

  // Filter languages based on availableLanguages prop
  const languagesToShow = availableLanguages
    ? LANGUAGES.filter((lang) => availableLanguages.includes(lang.name))
    : LANGUAGES;
  // Selected languages go on top, ordered by the saved value so rows don't jump while toggling
  const orderedLanguages = React.useMemo(() => selectedFirst(languagesToShow, value), [languagesToShow, value]);

  const handleSelect = () => {
    if (onValueChange) {
      onValueChange(selectedLanguages);
    }
    if (onClose) {
      onClose();
    } else {
      setInternalShowModal(false);
    }
  };

  const handleCancel = () => {
    setSelectedLanguages(value); // Reset to original value
    if (onClose) {
      onClose();
    } else {
      setInternalShowModal(false);
    }
  };

  const toggleLanguage = (langName: string) => {
    if (selectedLanguages.includes(langName)) {
      setSelectedLanguages(selectedLanguages.filter((l) => l !== langName));
    } else {
      setSelectedLanguages([...selectedLanguages, langName]);
    }
  };

  const getDisplayText = () => {
    if (value.length === 0) {
      return placeholder;
    }
    const flags = value
      .map((langName) => LANGUAGES.find((l) => l.name === langName)?.flag)
      .filter(Boolean)
      .join(' ');
    return flags;
  };

  return (
    <>
      {!hideInput && (
        <TouchableOpacity
          style={styles.selectButton}
          accessibilityRole="button"
          accessibilityLabel={value.length ? `Original languages: ${value.join(', ')}` : placeholder}
          onPress={() => {
            setSelectedLanguages(value);
            setInternalShowModal(true);
          }}
        >
          <Text numberOfLines={1} style={[styles.selectText, value.length === 0 && styles.selectPlaceholder]}>{getDisplayText()}</Text>
          <Ionicons name="chevron-down" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
      )}

      <Modal visible={showModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Original Languages</Text>
            {languagesToShow.length > 8 && <LanguageSearchInput value={query} onChangeText={setQuery} />}
            <FlatList
              data={searchLanguages(orderedLanguages, query)}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => {
                const isSelected = selectedLanguages.includes(item.name);
                return (
                  <TouchableOpacity
                    style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                    accessibilityRole="checkbox"
                    accessibilityLabel={item.name}
                    accessibilityState={{ checked: isSelected }}
                    onPress={() => toggleLanguage(item.name)}
                  >
                    <Text style={styles.modalItemEmoji}>{item.flag}</Text>
                    <Text style={[styles.modalItemText, isSelected && styles.modalItemTextSelected]}>{item.name}</Text>
                    {isSelected && <Ionicons name="checkmark" size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              }}
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={handleCancel}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalAdd} onPress={handleSelect}>
                <Text style={styles.modalAddText}>Done</Text>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flex: 1,
    paddingVertical: 14,
  },
  selectText: {
    fontSize: 16,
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
    maxWidth: 440,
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
  },
  modalList: {
    maxHeight: 300,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 12,
  },
  modalItemSelected: {
    backgroundColor: Colors.surfaceLight,
  },
  modalItemEmoji: {
    fontSize: 22,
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
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  modalCancel: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  modalCancelText: {
    color: Colors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  modalAdd: {
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 10,
  },
  modalAddText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '600',
  },
});

import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors } from '../constants/theme';
import { hasRussianVoice, useLetters } from '../hooks/useLetters';
import { ALPHABET, knownLetters } from '../utils/letters';
import AlphabetModal from './AlphabetModal';
import { languageRowStyles as styles } from './LanguageRows';
import { Text } from './Text';

/** Settings > Learning: the way into the alphabet course, Russian song or not */
export default function AlphabetSettings() {
  const progress = useLetters();
  const [open, setOpen] = useState(false);
  return (
    <>
      <TouchableOpacity style={styles.row} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Russian letters">
        <Text style={styles.flag}>{getFlagForLanguage('Russian')}</Text>
        <Text style={styles.name}>Russian letters</Text>
        <Text style={own.known}>{`${knownLetters(progress, hasRussianVoice())} of ${ALPHABET.length} known`}</Text>
        <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
      </TouchableOpacity>
      <AlphabetModal visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const own = StyleSheet.create({ known: { fontSize: 13, color: Colors.textSecondary } });

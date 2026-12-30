import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors } from '../constants/theme';
import { hasRussianVoice, useLetters, useShowsLetters } from '../hooks/useLetters';
import { ALPHABET, knownLetters } from '../utils/letters';
import AlphabetModal from './AlphabetModal';
import Collapse from './Collapse';
import { languageRowStyles as styles } from './LanguageRows';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

/** Settings > Learning: whether the alphabet course shows (LYR-636), and the way into it, Russian song or not */
export default function AlphabetSettings() {
  const progress = useLetters();
  const [shown, setShown] = useShowsLetters(progress);
  const [open, setOpen] = useState(false);
  return (
    <>
      <SwitchRow label="Russian alphabet" hint="Shows its letters and lessons in Review. Turned off, what you learned is kept." value={shown} onValueChange={setShown} />
      <Collapse open={shown}>
      <TouchableOpacity style={styles.row} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Russian letters">
        <Text style={styles.flag}>{getFlagForLanguage('Russian')}</Text>
        <Text style={styles.name}>Russian letters</Text>
        <Text style={own.known}>{`${knownLetters(progress, hasRussianVoice())} of ${ALPHABET.length} known`}</Text>
        <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
      </TouchableOpacity>
      </Collapse>
      <AlphabetModal visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const own = StyleSheet.create({ known: { fontSize: 13, color: Colors.textSecondary } });

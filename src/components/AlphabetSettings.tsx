import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { getFlagForLanguage } from '../constants/languages';
import { Colors } from '../constants/theme';
import { hasAlphabetVoice, useLetters, useShowsLetters } from '../hooks/useLetters';
import { ALPHABETS, type Alphabet } from '../languages/alphabets';
import { knownLetters } from '../utils/letters';
import AlphabetModal from './AlphabetModal';
import Collapse from './Collapse';
import { languageRowStyles as styles } from './LanguageRows';
import SwitchRow from './SwitchRow';
import { Text } from './Text';

/** Settings > Learning: whether each alphabet course shows (LYR-636), and the way into it, a song in it or not */
export default function AlphabetSettings() {
  return (
    <>
      {ALPHABETS.map((alphabet) => (
        <Course key={alphabet.id} alphabet={alphabet} />
      ))}
    </>
  );
}

function Course({ alphabet }: { alphabet: Alphabet }) {
  const progress = useLetters();
  const [shown, setShown] = useShowsLetters(alphabet, progress);
  const [open, setOpen] = useState(false);
  const name = `${alphabet.language} letters`;
  return (
    <>
      <SwitchRow label={`${alphabet.language} alphabet`} hint="Shows its letters and lessons in Review. Turned off, what you learned is kept." value={shown} onValueChange={setShown} />
      <Collapse open={shown}>
      <TouchableOpacity style={styles.row} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={name}>
        <Text style={styles.flag}>{getFlagForLanguage(alphabet.language)}</Text>
        <Text style={styles.name}>{name}</Text>
        <Text style={own.known}>{`${knownLetters(alphabet, progress, hasAlphabetVoice(alphabet))} of ${alphabet.all.length} known`}</Text>
        <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
      </TouchableOpacity>
      </Collapse>
      <AlphabetModal alphabet={alphabet} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const own = StyleSheet.create({ known: { fontSize: 13, color: Colors.textSecondary } });

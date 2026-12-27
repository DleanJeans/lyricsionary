import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getFlagForLanguage, LANGUAGES } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useNativeLanguages } from '../utils/nativeLanguages';
import LanguagePicker from './LanguagePicker';
import { AddLanguageRow, languageRowStyles as styles } from './LanguageRows';
import { Text } from './Text';

/** Settings: the languages the user already knows, a row each. Their words aren't looked up on Wiktionary in the background */
export default function NativeLanguages() {
  const [native, setNative] = useNativeLanguages();
  const [adding, setAdding] = useState(false);
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Native languages</Text>
      <Text style={styles.hint}>Words in these languages aren't fetched from Wiktionary on their own, so it doesn't rate-limit you. Tapping or looking one up still works.</Text>
      <View>
        {native.map((language) => (
          <View key={language} style={styles.row}>
            <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
            <Text style={styles.name}>{language}</Text>
            <TouchableOpacity
              style={local.remove}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${language} from native languages`}
              onPress={() => setNative(native.filter((l) => l !== language))}
            >
              <Ionicons name="close" size={20} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))}
        <AddLanguageRow label="Add native language" onPress={() => setAdding(true)} />
      </View>
      <LanguagePicker
        visible={adding}
        title="Add native language"
        value={[]}
        languages={LANGUAGES.filter((l) => !native.includes(l.name))}
        confirmText="Add"
        onConfirm={([language]) => {
          setNative([...native, language]);
          setAdding(false);
        }}
        onClose={() => setAdding(false)}
      />
    </View>
  );
}

const local = StyleSheet.create({
  // Its icon lines up with the card's right edge
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
});

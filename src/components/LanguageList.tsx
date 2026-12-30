import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getFlagForLanguage, LANGUAGES } from '../constants/languages';
import { Colors } from '../constants/theme';
import LanguageSelect from './LanguageSelect';
import { AddLanguageRow, languageRowStyles as styles } from './LanguageRows';
import { Text } from './Text';

interface Props {
  title: string;
  hint: string;
  addLabel: string;
  languages: string[];
  onChange: (languages: string[]) => void;
  /** Not offered to add, beside the ones listed */
  without?: string[];
}

/** Settings > Learning: a list of languages, a row each, with a last row that adds one */
export default function LanguageList({ title, hint, addLabel, languages, onChange, without = [] }: Props) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.hint}>{hint}</Text>
      <View>
        {languages.map((language) => (
          <View key={language} style={styles.row}>
            <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
            <Text style={styles.name}>{language}</Text>
            <TouchableOpacity
              style={local.remove}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${language} from ${title.toLowerCase()}`}
              onPress={() => onChange(languages.filter((l) => l !== language))}
            >
              <Ionicons name="close" size={20} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
        ))}
        <LanguageSelect
          value=""
          learningFirst={false}
          languages={LANGUAGES.filter((l) => !languages.includes(l.name) && !without.includes(l.name))}
          onValueChange={(language) => onChange([...languages, language])}
          trigger={(open) => <AddLanguageRow label={addLabel} onPress={open} />}
        />
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  // Its icon lines up with the card's right edge
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
});

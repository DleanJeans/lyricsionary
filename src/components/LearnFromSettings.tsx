import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getFlagForLanguage, getLanguageNameFromCode, isSameLanguage, LANGUAGES } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { DEFAULT_LEARN_FROM, useLearnFrom, withException, withoutException } from '../utils/learnFrom';
import { useNativeLanguages } from '../utils/nativeLanguages';
import { selectedFirst } from '../utils/selectedFirst';
import LanguagePicker from './LanguagePicker';
import { AddLanguageRow, languageRowStyles as styles } from './LanguageRows';
import { Text } from './Text';

/** What the picker asks: the default, which language to add, or what `language` is learned from */
type Ask = { kind: 'default' } | { kind: 'add' } | { kind: 'from'; language: string };

/** An empty `language` is a row whose From isn't picked yet */
function FromPill({ language, picked, label, onPress }: { language: string; picked?: boolean; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={[local.pill, picked && local.pillPicked]} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <Text style={language ? local.pillText : local.pillEmpty}>{language ? `${getFlagForLanguage(language)} ${language}` : 'Select'}</Text>
      <Ionicons name="chevron-down" size={14} color={Colors.text} />
    </TouchableOpacity>
  );
}

/** Settings: the language songs and books are translated into, and the languages learned from another one (LYR-499) */
export default function LearnFromSettings() {
  const [setting, setSetting] = useLearnFrom();
  const [native] = useNativeLanguages();
  const songs = useStore((s) => s.songs);
  // Kept while the picker fades out, so its title doesn't change on the way
  const [ask, setAsk] = useState<Ask>({ kind: 'default' });
  const [open, setOpen] = useState(false);
  const show = (next: Ask) => {
    setAsk(next);
    setOpen(true);
  };
  const close = () => setOpen(false);

  const defaultFrom = setting.default ?? DEFAULT_LEARN_FROM;
  const exceptionOf = (language: string) => setting.except.find((e) => isSameLanguage(e.language, language));
  const learned = useMemo(
    () => [...new Set(songs.flatMap((s) => s.originalLanguages ?? []).map((l) => getLanguageNameFromCode(l) ?? l))],
    [songs],
  );

  const picker =
    ask.kind === 'default'
      ? {
          title: 'Learn from',
          value: [defaultFrom],
          languages: selectedFirst(LANGUAGES, native),
          confirmText: ([l]: string[]) => (l ? `Use ${l}` : 'Use'),
          onConfirm: ([language]: string[]) => {
            setSetting({ ...setting, default: language });
            close();
          },
        }
      : ask.kind === 'add'
        ? {
            title: 'Add a language you learn',
            value: [],
            languages: selectedFirst(LANGUAGES.filter((l) => !exceptionOf(l.name)), learned),
            confirmText: 'Add',
            onConfirm: ([language]: string[]) => {
              setSetting(withException(setting, language, ''));
              close();
            },
          }
        : {
            title: `Learn ${ask.language} from`,
            value: exceptionOf(ask.language)?.from ? [exceptionOf(ask.language)!.from] : [],
            languages: selectedFirst(LANGUAGES.filter((l) => l.name !== ask.language), native),
            confirmText: ([l]: string[]) => (l ? `Use ${l}` : 'Use'),
            onConfirm: ([from]: string[]) => {
              setSetting(withException(setting, ask.language, from));
              close();
            },
            removeText: exceptionOf(ask.language) ? `Remove, use default (${defaultFrom})` : undefined,
            onRemove: () => {
              setSetting(withoutException(setting, ask.language));
              close();
            },
          };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Learn from</Text>
      <Text style={styles.hint}>The language your songs and books are translated into, in DeepL translations, Learn, quizzes and Write.</Text>
      <View style={styles.row}>
        <Text style={styles.name}>Default</Text>
        <FromPill language={defaultFrom} label={`Learn from ${defaultFrom} by default`} onPress={() => show({ kind: 'default' })} />
      </View>
      <Text style={styles.title}>Except</Text>
      <View>
        {setting.except.map(({ language, from }) => (
          <View key={language} style={styles.row}>
            <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
            <Text style={styles.name}>{language}</Text>
            <Ionicons name="arrow-forward" size={16} color={Colors.textMuted} />
            <FromPill language={from} picked={!!from} label={from ? `Learn ${language} from ${from}` : `Pick what ${language} is learned from`} onPress={() => show({ kind: 'from', language })} />
          </View>
        ))}
        <AddLanguageRow label="Add a language" onPress={() => show({ kind: 'add' })} />
      </View>
      <LanguagePicker visible={open} onClose={close} {...picker} />
    </View>
  );
}

const local = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingLeft: 12,
    paddingRight: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceLight,
  },
  pillPicked: { borderColor: Colors.primary, backgroundColor: `${Colors.primary}2A` },
  pillText: { fontSize: 14, color: Colors.text },
  pillEmpty: { fontSize: 14, color: Colors.textMuted },
});

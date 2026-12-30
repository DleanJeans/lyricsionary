import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getFlagForLanguage, getLanguageNameFromCode, isSameLanguage, LANGUAGES } from '../constants/languages';
import { Colors } from '../constants/theme';
import { useIsWide } from '../hooks/useLayout';
import { useStore } from '../store/useStore';
import { DEFAULT_LEARN_FROM, useLearnFrom, withException, withoutException } from '../utils/learnFrom';
import { useLearningLanguages } from '../utils/learningLanguages';
import { useNativeLanguages } from '../utils/nativeLanguages';
import type { Rect } from '../utils/dropdownPlace';
import LanguageDropdown, { type LanguageDropdownProps } from './LanguageDropdown';
import { AddLanguageRow, languageRowStyles as styles } from './LanguageRows';
import { Text } from './Text';

/** What the dropdown asks: the default, which language to add, or what `language` is learned from */
type Ask = { kind: 'default' } | { kind: 'add' } | { kind: 'from'; language: string };

const idOf = (ask: Ask) => (ask.kind === 'from' ? `from ${ask.language}` : ask.kind);

/** The widths of the dropdown where there is room for one of its own; on a phone it takes its row's */
const ADD_WIDTH = 300;
const FROM_WIDTH = 280;

/** An empty `language` is a row whose From isn't picked yet */
function FromPill({ language, picked, open, label, onPress }: { language: string; picked?: boolean; open: boolean; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={[local.pill, picked && local.pillPicked, open && local.pillOpen]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={onPress}>
      <Text style={language ? local.pillText : local.pillEmpty}>{language ? `${getFlagForLanguage(language)} ${language}` : 'Select'}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={Colors.text} />
    </TouchableOpacity>
  );
}

/** Settings: the language songs and books are translated into, and the languages learned from another one (LYR-499) */
export default function LearnFromSettings() {
  const [setting, setSetting] = useLearnFrom();
  const [native] = useNativeLanguages();
  const [learning] = useLearningLanguages();
  const songs = useStore((s) => s.songs);
  const isWide = useIsWide();
  const [dropdown, setDropdown] = useState<{ ask: Ask; anchor: Rect } | null>(null);
  // Each row and each thing tapped in it, by the dropdown's id: a phone's dropdown opens from the row
  const rows = useRef<Record<string, View | null>>({});
  const triggers = useRef<Record<string, View | null>>({});
  const show = (ask: Ask) => {
    const id = idOf(ask);
    const from = (isWide && ask.kind !== 'add' ? triggers : rows).current[id];
    from?.measureInWindow((x, y, width, height) => setDropdown({ ask, anchor: { x, y, width, height } }));
  };
  const close = () => setDropdown(null);
  const isOpen = (ask: Ask) => !!dropdown && idOf(dropdown.ask) === idOf(ask);

  const defaultFrom = setting.default ?? DEFAULT_LEARN_FROM;
  const exceptionOf = (language: string) => setting.except.find((e) => isSameLanguage(e.language, language));
  const learned = useMemo(
    () => [...new Set(songs.flatMap((s) => s.originalLanguages ?? []).map((l) => getLanguageNameFromCode(l) ?? l))],
    [songs],
  );

  const picker = (ask: Ask): Omit<LanguageDropdownProps, 'anchor' | 'width' | 'align' | 'onClose'> => {
    if (ask.kind === 'default') {
      return {
        value: defaultFrom,
        languages: LANGUAGES,
        likely: [defaultFrom, ...native],
        onPick: (language) => {
          setSetting({ ...setting, default: language });
          close();
        },
      };
    }
    if (ask.kind === 'add') {
      return {
        languages: LANGUAGES.filter((l) => !exceptionOf(l.name)),
        likely: [...learning, ...learned],
        onPick: (language) => {
          setSetting(withException(setting, language, ''));
          close();
        },
      };
    }
    const from = exceptionOf(ask.language)?.from || undefined;
    return {
      value: from,
      languages: LANGUAGES.filter((l) => l.name !== ask.language),
      likely: [from, ...native, DEFAULT_LEARN_FROM],
      onPick: (language) => {
        setSetting(withException(setting, ask.language, language));
        close();
      },
      removeText: `Remove, use default (${defaultFrom})`,
      onRemove: () => {
        setSetting(withoutException(setting, ask.language));
        close();
      },
    };
  };

  const pill = (ask: Ask, language: string, picked: boolean, label: string) => (
    <View ref={(view) => { triggers.current[idOf(ask)] = view; }} collapsable={false}>
      <FromPill language={language} picked={picked} open={isOpen(ask)} label={label} onPress={() => show(ask)} />
    </View>
  );
  const rowRef = (ask: Ask) => (view: View | null) => {
    rows.current[idOf(ask)] = view;
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Learn from</Text>
      <Text style={styles.hint}>The language your songs and books are translated into, in DeepL translations, Learn, quizzes and Write.</Text>
      <View ref={rowRef({ kind: 'default' })} collapsable={false} style={styles.row}>
        <Text style={styles.name}>Default</Text>
        {pill({ kind: 'default' }, defaultFrom, false, `Learn from ${defaultFrom} by default`)}
      </View>
      <Text style={styles.title}>Except</Text>
      <View>
        {setting.except.map(({ language, from }) => (
          <View key={language} ref={rowRef({ kind: 'from', language })} collapsable={false} style={styles.row}>
            <Text style={styles.flag}>{getFlagForLanguage(language)}</Text>
            <Text style={styles.name}>{language}</Text>
            <Ionicons name="arrow-forward" size={16} color={Colors.textMuted} />
            {pill({ kind: 'from', language }, from, !!from, from ? `Learn ${language} from ${from}` : `Pick what ${language} is learned from`)}
          </View>
        ))}
        <View ref={rowRef({ kind: 'add' })} collapsable={false}>
          <AddLanguageRow label="Add a language" onPress={() => show({ kind: 'add' })} />
        </View>
      </View>
      {dropdown && (
        <LanguageDropdown
          key={idOf(dropdown.ask)}
          {...picker(dropdown.ask)}
          anchor={dropdown.anchor}
          width={isWide ? (dropdown.ask.kind === 'add' ? ADD_WIDTH : FROM_WIDTH) : dropdown.anchor.width}
          align={isWide && dropdown.ask.kind !== 'add' ? 'right' : 'left'}
          onClose={close}
        />
      )}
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
  pillOpen: { borderColor: Colors.primaryLight },
  pillText: { fontSize: 14, color: Colors.text },
  pillEmpty: { fontSize: 14, color: Colors.textMuted },
});

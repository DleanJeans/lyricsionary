import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { ui } from '../constants/theme';
import { LANGUAGES } from '../constants/languages';
import { SCREEN_PADDING } from '../utils/sheetInset';
import { sidewaysTouch } from '../utils/sidewaysTouch';

interface LanguageTabButtonsProps {
  selectedLanguages: string[];
  onLanguagesChange: (languages: string[]) => void;
  availableLanguages: string[];
  languageCounts?: Record<string, number>;
}

interface FilterChipProps {
  /** Shown before the label, e.g. a flag */
  icon: React.ReactNode;
  label: string;
  count: number;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}

// A selectable filter pill with a count, like the language filters
export function FilterChip({ icon, label, count, selected, onPress, accessibilityLabel }: FilterChipProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.tabButton,
        selected && styles.tabButtonSelected,
        pressed && styles.tabButtonPressed,
      ]}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
    >
      {icon}
      <Text style={[styles.languageName, selected && styles.languageNameSelected]}>
        {label}
      </Text>
      {count > 0 && (
        <View style={[styles.badge, selected && styles.badgeSelected]}>
          <Text style={[styles.badgeText, selected && styles.badgeTextSelected]}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export default function LanguageTabButtons({
  selectedLanguages,
  onLanguagesChange,
  availableLanguages,
  languageCounts = {},
}: LanguageTabButtonsProps) {
  const languagesToShow = LANGUAGES.filter((lang) =>
    availableLanguages.includes(lang.name)
  ).sort((a, b) => {
    // Sort by count (most to least)
    const countA = languageCounts[a.name] ?? 0;
    const countB = languageCounts[b.name] ?? 0;
    return countB - countA;
  });

  const toggleLanguage = (langName: string) => {
    if (selectedLanguages.includes(langName)) {
      // Deselect if already selected
      onLanguagesChange([]);
    } else {
      // Select only this language (single selection)
      onLanguagesChange([langName]);
    }
  };

  return (
    <ScrollView
      horizontal
      {...sidewaysTouch}
      showsHorizontalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      {languagesToShow.map((language) => (
        <FilterChip
          key={language.code}
          icon={<Text style={styles.flag}>{language.flag}</Text>}
          label={language.name}
          count={languageCounts[language.name] ?? 0}
          selected={selectedLanguages.includes(language.name)}
          onPress={() => toggleLanguage(language.name)}
          accessibilityLabel={language.name + ' language filter'}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    maxHeight: 60,
  },
  contentContainer: {
    paddingHorizontal: SCREEN_PADDING,
    paddingVertical: 8,
    gap: 8,
  },
  // The app's filter chip (LYR-183)
  tabButton: ui.chip,
  tabButtonSelected: ui.chipOn,
  tabButtonPressed: ui.pressed,
  flag: {
    fontSize: 16,
  },
  languageName: ui.chipText,
  languageNameSelected: ui.chipTextOn,
  badge: ui.count,
  badgeSelected: ui.countOn,
  badgeText: ui.countText,
  badgeTextSelected: ui.countTextOn,
});

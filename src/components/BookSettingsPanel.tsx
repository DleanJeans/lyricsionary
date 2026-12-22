import React, { type ReactNode, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import LanguageSelect from './LanguageSelect';
import { Colors, ui } from '../constants/theme';
import { getFlagForLanguage } from '../constants/languages';
import { PORTUGUESE_VARIANT_LABELS } from '../languages/portuguese';
import { useBookSettings } from '../store/useBookSettings';
import { useBooks } from '../store/useBooks';
import { useStore } from '../store/useStore';
import { BOOK_FONT_MAX, BOOK_FONT_MIN, HIDE_BUTTON_DELAY_MAX, HIDE_BUTTON_DELAY_MIN, HIDE_BUTTON_DELAY_STEP, LINE_SPACINGS } from '../utils/books/readSettings';
import RangeSlider from './RangeSlider';
import type { Book } from '../types';

const chipIconColor = (on: boolean) => (on ? Colors.white : Colors.textSecondary);

function Chip({ label, icon, on, onPress }: { label: string; icon: ReactNode; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.chip, on && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      {icon}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Tile({ label, icon, on, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; on: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.tile, on && styles.tileOn]} onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: on }}>
      <Ionicons name={icon} size={22} color={on ? Colors.primaryLight : Colors.textSecondary} />
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileState}>{on ? 'On' : 'Off'}</Text>
    </TouchableOpacity>
  );
}

/**
 * Book Settings (LYR-214): the Learn settings that fit reading a book, kept as the book reader's own
 * (useBookSettings). No preview: it sits beside or under the page, which changes as you tap. Phones show it in
 * a sheet over the page, wide layouts in the right panel.
 */
export default function BookSettingsPanel({ book, onClose, onEditBook }: { book: Book; onClose: () => void; onEditBook: () => void }) {
  const s = useBookSettings();
  const updateBook = useBooks((b) => b.updateBook);
  const portugueseVariant = useStore((st) => st.portugueseVariant);
  const setPortugueseVariant = useStore((st) => st.setPortugueseVariant);
  const [languageOpen, setLanguageOpen] = useState(false);
  const language = book.languages[0] ?? '';
  const sizeShare = (s.fontSize - BOOK_FONT_MIN) / (BOOK_FONT_MAX - BOOK_FONT_MIN);

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>Book Display Settings</Text>
        <TouchableOpacity onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close Book display settings">
          <Ionicons name="close" size={24} color={Colors.text} />
        </TouchableOpacity>
      </View>
      <View style={styles.body}>
        <Text style={styles.section}>Text size</Text>
        <View style={styles.sizeRow}>
          <TouchableOpacity
            style={[styles.sizeButton, s.fontSize <= BOOK_FONT_MIN && styles.disabled]}
            onPress={() => s.changeFontSize(-2)}
            disabled={s.fontSize <= BOOK_FONT_MIN}
            accessibilityRole="button"
            accessibilityLabel="Smaller text"
          >
            <Text style={styles.sizeButtonText}>A-</Text>
          </TouchableOpacity>
          <View style={styles.sizeTrack}>
            <View style={[styles.sizeFill, { width: `${Math.round(sizeShare * 100)}%` }]} />
          </View>
          <Text style={styles.sizeValue} numberOfLines={1}>{s.fontSize}</Text>
          <TouchableOpacity
            style={[styles.sizeButton, s.fontSize >= BOOK_FONT_MAX && styles.disabled]}
            onPress={() => s.changeFontSize(2)}
            disabled={s.fontSize >= BOOK_FONT_MAX}
            accessibilityRole="button"
            accessibilityLabel="Bigger text"
          >
            <Text style={styles.sizeButtonText}>A+</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.section}>Line spacing</Text>
        <View style={styles.chips}>
          {LINE_SPACINGS.map((spacing) => (
            <Chip
              key={spacing.value}
              label={spacing.label}
              icon={<Ionicons name="reorder-three-outline" size={18} color={chipIconColor(s.lineSpacing === spacing.value)} />}
              on={s.lineSpacing === spacing.value}
              onPress={() => s.set({ lineSpacing: spacing.value })}
            />
          ))}
        </View>

        <Text style={styles.section}>Above words</Text>
        <View style={styles.chips}>
          <Chip label="Emoji" icon={<Ionicons name="happy-outline" size={18} color={chipIconColor(s.showEmoji)} />} on={s.showEmoji} onPress={() => s.toggle('showEmoji')} />
          <Chip label="Meaning" icon={<Ionicons name="book-outline" size={18} color={chipIconColor(s.showMeaning)} />} on={s.showMeaning} onPress={() => s.toggle('showMeaning')} />
          <Chip label="IPA" icon={<Ionicons name="volume-medium-outline" size={18} color={chipIconColor(s.showIpa)} />} on={s.showIpa} onPress={() => s.toggle('showIpa')} />
          {s.showIpa && (
            <Chip
              label="Slashes"
              icon={<Text style={[styles.slashes, { color: chipIconColor(s.showIpaBrackets) }]}>/ /</Text>}
              on={s.showIpaBrackets}
              onPress={() => s.toggle('showIpaBrackets')}
            />
          )}
          {s.showIpa && language === 'Portuguese' && (
            <Chip
              label={`Portuguese IPA: ${PORTUGUESE_VARIANT_LABELS[portugueseVariant].name}`}
              icon={<Ionicons name="language-outline" size={18} color={chipIconColor(true)} />}
              on
              onPress={() => setPortugueseVariant(portugueseVariant === 'br' ? 'pt' : 'br')}
            />
          )}
        </View>

        <Text style={styles.section}>Words</Text>
        <View style={styles.chips}>
          <Chip label="Wide spacing" icon={<Ionicons name="resize-outline" size={18} color={chipIconColor(s.wideWordSpacing)} />} on={s.wideWordSpacing} onPress={() => s.toggle('wideWordSpacing')} />
          <Chip
            label={`Label gap ${s.annotationGap}`}
            icon={<Ionicons name="swap-horizontal-outline" size={18} color={chipIconColor(s.annotationGap > 0)} />}
            on={s.annotationGap > 0}
            onPress={s.cycleAnnotationGap}
          />
          <Chip label="New words" icon={<Ionicons name="sparkles-outline" size={18} color={chipIconColor(s.highlightNewWords)} />} on={s.highlightNewWords} onPress={() => s.toggle('highlightNewWords')} />
          <Chip label="Quiet 100% Meaning" icon={<Ionicons name="checkmark-done-outline" size={18} color={chipIconColor(s.quietKnownWords)} />} on={s.quietKnownWords} onPress={() => s.toggle('quietKnownWords')} />
        </View>

        <View style={styles.tiles}>
          <Tile label="Mastery colors" icon="color-palette-outline" on={s.showMasteryLevelColors} onPress={() => s.toggle('showMasteryLevelColors')} />
          <Tile label="Auto-play audio" icon="volume-high-outline" on={s.autoPlayAudio} onPress={() => s.toggle('autoPlayAudio')} />
          <Tile label="Tap page to hide menus" icon="expand-outline" on={s.tapToHideMenus} onPress={() => s.toggle('tapToHideMenus')} />
        </View>

        <>
            <Text style={styles.section}>Corner button fades after</Text>
            <View style={styles.sizeRow}>
              <RangeSlider label="Seconds before the corner button fades" value={s.hideButtonDelay} min={HIDE_BUTTON_DELAY_MIN} max={HIDE_BUTTON_DELAY_MAX} step={HIDE_BUTTON_DELAY_STEP} onChange={(n) => s.hideButtonDelay !== n && s.set({ hideButtonDelay: n })} />
              <Text style={[styles.sizeValue, { minWidth: 44 }]} numberOfLines={1}>{`${s.hideButtonDelay}s`}</Text>
            </View>
          </>

        <Text style={styles.section}>Book</Text>
        <View style={styles.chips}>
          <Chip
            label={`Language: ${language || 'not set'}`}
            icon={language ? <Text style={styles.flag}>{getFlagForLanguage(language)}</Text> : <Ionicons name="language-outline" size={18} color={Colors.textSecondary} />}
            on={false}
            onPress={() => setLanguageOpen(true)}
          />
        </View>
        <TouchableOpacity style={styles.editButton} onPress={onEditBook} accessibilityRole="button">
          <Ionicons name="create-outline" size={18} color={Colors.primaryLight} />
          <Text style={styles.editButtonText}>Edit book</Text>
        </TouchableOpacity>
      </View>
      <LanguageSelect
        value={language}
        open={languageOpen}
        onClose={() => setLanguageOpen(false)}
        onValueChange={(next) => {
          if (next && next !== language) updateBook(book.id, { languages: [next, ...book.languages.slice(1).filter((l) => l !== next)] });
          setLanguageOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  close: { padding: 4 },
  body: { paddingHorizontal: 20, paddingBottom: 20 },
  section: { ...ui.sectionLabel, marginTop: 18, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: ui.chip,
  chipOn: ui.chipOn,
  chipText: ui.chipText,
  chipTextOn: ui.chipTextOn,
  slashes: { fontSize: 15, fontWeight: '600' },
  flag: { fontSize: 16 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sizeButton: {
    minWidth: 44,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sizeButtonText: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  sizeTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Colors.border, overflow: 'hidden' },
  sizeFill: { height: 6, borderRadius: 3, backgroundColor: Colors.primary },
  sizeValue: { minWidth: 32, flexShrink: 0, textAlign: 'center', color: Colors.text, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 20 },
  tile: { ...ui.tile, flex: 1, gap: 6, padding: 14 },
  tileOn: ui.tileOn,
  tileLabel: { fontSize: 14, fontWeight: '600', color: Colors.text, marginTop: 4 },
  tileState: { fontSize: 12, color: Colors.textSecondary },
  editButton: { ...ui.outlineButton, marginTop: 14 },
  editButtonText: ui.outlineText,
});

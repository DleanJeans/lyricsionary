import React, { useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import LanguageSelect from './LanguageSelect';
import { Colors } from '../constants/theme';
import Chip from './Chip';
import BookFontSection from './BookFontSection';
import BookFontsPage from './BookFontsPage';
import SwitchRow from './SwitchRow';
import { chipIconColor, FramePaddingSetting, SettingsHeader, settingsStyles, Tile } from './SettingsControls';
import { getFlagForLanguage } from '../constants/languages';
import { PORTUGUESE_VARIANT_LABELS } from '../languages/portuguese';
import { useBookSettings } from '../store/useBookSettings';
import { useBooks } from '../store/useBooks';
import { useStore } from '../store/useStore';
import { BOOK_FONT_MAX, BOOK_FONT_MIN, HIDE_BUTTON_DELAY_MAX, HIDE_BUTTON_DELAY_MIN, HIDE_BUTTON_DELAY_STEP, LINE_SPACINGS, WORD_DETAILS_PLACES } from '../utils/books/readSettings';
import { PLACE_ICONS } from './WordDetailsPlaceSwitch';
import RangeSlider from './RangeSlider';
import { useIsWide } from '../hooks/useLayout';
import { MARGIN_SLIDERS, MARGIN_STEP, marginMax, PAGE_MARGIN_DEFAULTS, PAGE_WIDTHS } from '../utils/books/margins';
import type { Book } from '../types';

/**
 * Book Settings (LYR-214): the Learn settings that fit reading a book, kept as the book reader's own
 * (useBookSettings). No preview: it sits beside or under the page, which changes as you tap. Phones show it in
 * a sheet over the page, wide layouts in the right panel.
 */
export default function BookSettingsPanel({ book, onClose, onEditBook, editLabel, onLanguage }: { book: Book; onClose: () => void; onEditBook: () => void; /** A snippet's (LYR-488), which isn't a listed book */ editLabel?: string; onLanguage?: (language: string) => void }) {
  const s = useBookSettings();
  const isWide = useIsWide();
  const updateBook = useBooks((b) => b.updateBook);
  const portugueseVariant = useStore((st) => st.portugueseVariant);
  const setPortugueseVariant = useStore((st) => st.setPortugueseVariant);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [fontsOpen, setFontsOpen] = useState(false);
  // Where Word Editor opens is a choice on wide web screens only; phones keep the sheet (LYR-247)
  const placeChoice = isWide && Platform.OS === 'web';
  const language = book.languages[0] ?? '';
  const sizeShare = (s.fontSize - BOOK_FONT_MIN) / (BOOK_FONT_MAX - BOOK_FONT_MIN);

  if (fontsOpen) return <BookFontsPage language={language} onBack={() => setFontsOpen(false)} />;

  return (
    <View>
      <SettingsHeader title="Book Display Settings" closeLabel="Close Book display settings" onClose={onClose} />
      <View style={styles.body}>
        <BookFontSection language={language} onManage={() => setFontsOpen(true)} />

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

        <Text style={styles.section}>Page width</Text>
        <View style={styles.chips}>
          {PAGE_WIDTHS.map((width) => (
            <Chip
              key={width.value}
              label={width.label}
              icon={<Ionicons name={width.value === 'full' ? 'resize-outline' : 'reader-outline'} size={18} color={chipIconColor(s.pageWidth === width.value)} />}
              on={s.pageWidth === width.value}
              onPress={() => s.set({ pageWidth: width.value })}
            />
          ))}
        </View>

        <Text style={styles.section}>Margins</Text>
        {MARGIN_SLIDERS.map(({ key, label }) => {
          const max = marginMax(key, isWide);
          const value = Math.min(s[key], max);
          return (
            <View key={key} style={styles.sizeRow}>
              <Text style={styles.marginLabel}>{label}</Text>
              <RangeSlider label={`${label} margin`} value={value} min={0} max={max} step={MARGIN_STEP} onChange={(n) => s[key] !== n && s.set({ [key]: n })} />
              <Text style={styles.sizeValue} numberOfLines={1}>{value}</Text>
            </View>
          );
        })}
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => {
            const { pageWidth, ...margins } = PAGE_MARGIN_DEFAULTS;
            s.set(margins);
          }}
          accessibilityRole="button"
        >
          <Ionicons name="refresh-outline" size={18} color={Colors.primaryLight} />
          <Text style={styles.editButtonText}>Reset margins</Text>
        </TouchableOpacity>

        {placeChoice && (
          <>
            <Text style={styles.section}>Word Editor opens</Text>
            <View style={styles.chips}>
              {WORD_DETAILS_PLACES.map((p) => (
                <Chip
                  key={p.value}
                  label={p.label}
                  icon={<Ionicons name={PLACE_ICONS[p.value]} size={18} color={chipIconColor(s.wordDetailsPlace === p.value)} />}
                  on={s.wordDetailsPlace === p.value}
                  onPress={() => s.set({ wordDetailsPlace: p.value })}
                />
              ))}
            </View>
          </>
        )}

        {isWide && (
          <View style={styles.keepRow}>
            <SwitchRow
              label="Keep right panel open"
              hint="The text stays in place when you close settings or Word Editor"
              value={s.keepPanel}
              onValueChange={(keepPanel) => s.set({ keepPanel })}
            />
          </View>
        )}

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
          <Chip label="Justify text" icon={<Ionicons name="reorder-four-outline" size={18} color={chipIconColor(s.justifyText)} />} on={s.justifyText} onPress={() => s.toggle('justifyText')} />
          <Chip label="Blur translation" icon={<Ionicons name="eye-off-outline" size={18} color={chipIconColor(s.blurTranslation)} />} on={s.blurTranslation} onPress={() => s.toggle('blurTranslation')} />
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

        <FramePaddingSetting value={s.framePadding} onChange={(framePadding) => s.framePadding !== framePadding && s.set({ framePadding })} />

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

        <Text style={styles.section}>{onLanguage ? 'Snippet' : 'Book'}</Text>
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
          <Text style={styles.editButtonText}>{editLabel ?? 'Edit book'}</Text>
        </TouchableOpacity>
      </View>
      <LanguageSelect
        value={language}
        open={languageOpen}
        onClose={() => setLanguageOpen(false)}
        onValueChange={(next) => {
          if (next && next !== language) {
                if (onLanguage) onLanguage(next);
                else updateBook(book.id, { languages: [next, ...book.languages.slice(1).filter((l) => l !== next)] });
              }
          setLanguageOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ...settingsStyles,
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
  keepRow: { marginTop: 18 },
  marginLabel: { minWidth: 56, color: Colors.text, fontSize: 15 },
});

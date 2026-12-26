import { useEffect, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import BackHeader from './BackHeader';
import Chip from './Chip';
import { Text, TextInput } from './Text';
import { Colors, ui } from '../constants/theme';
import { useBookFonts } from '../store/useBookFonts';
import { useBookSettings } from '../store/useBookSettings';
import { bookFontStyle, findBookFont, fontCovers, isLargeFont, sampleName, sampleText, searchBookFonts, type BookFont } from '../utils/books/bookFonts';

const PAGE = 20;

/**
 * Search Google Fonts, try one on the open page, add and remove them (LYR-482). It takes the place of Book Display
 * Settings' list; FontTryBar, under the panel or the sheet, keeps or drops the one being tried.
 */
export default function BookFontsPage({ language, onBack }: { language: string; onBack: () => void }) {
  const [query, setQuery] = useState('');
  const [onlyCovered, setOnlyCovered] = useState(true);
  const [shownCount, setShownCount] = useState(PAGE);
  const [removed, setRemoved] = useState<{ family: string; wasChosen: boolean } | null>(null);
  const added = useBookSettings((s) => s.fonts);
  const chosen = useBookSettings((s) => s.font);
  const save = useBookSettings((s) => s.set);
  const { ready, progress, failed, samples, preview, sample, tryOut, add, cancel, remove, done } = useBookFonts();
  useEffect(() => done, [done]);

  const sampleLine = sampleText(language);
  const q = query.trim();
  const matches = searchBookFonts(q, onlyCovered && language ? language : undefined);
  const results = q ? matches.slice(0, shownCount) : matches.filter((f) => !added.includes(f.family));
  const yours = q ? [] : added.map((family) => findBookFont(family)!).filter(Boolean);
  const wanted = [...yours, ...results].map((f) => f.family).filter((family) => !ready[family]).join('|');
  useEffect(() => {
    // Waits for the typing to pause, so a word doesn't ask for every font it passes on the way
    const timer = setTimeout(() => wanted.split('|').filter(Boolean).forEach((family) => sample(family, sampleLine)), 300);
    return () => clearTimeout(timer);
  }, [wanted, sampleLine, sample]);
  const offline = [...yours, ...results].some((f) => samples[sampleName(f.family, sampleLine)] === 'failed' || failed[f.family]);

  const row = (font: BookFont) => {
    const { family } = font;
    const isAdded = added.includes(family);
    const trying = preview === family;
    const loading = progress[family];
    const state = samples[sampleName(family, sampleLine)];
    const missing = !!language && !fontCovers(family, language);
    const tags = [font.category, !font.italic && !font.slanted && 'No italic', !font.bold && 'No bold', isLargeFont(font) && 'Large download'].filter(Boolean).join(' · ');
    return (
      <View key={family} style={[styles.row, trying && styles.rowOn]}>
        <TouchableOpacity style={styles.info} onPress={() => tryOut(family)} accessibilityRole="button" accessibilityLabel={`Try ${family} on your page`} accessibilityState={{ selected: trying }}>
          <Text style={styles.name}>{family}</Text>
          <Text style={styles.meta}>
            {tags}
            {missing && <Text style={styles.warnText}>{` · No ${language} letters`}</Text>}
            {trying && !loading && ready[family] && <Text style={styles.showing}>{missing ? '' : ' · On your page'}</Text>}
          </Text>
          {ready[family] ? (
            <Text style={[styles.sample, bookFontStyle(family)]}>{sampleLine}</Text>
          ) : state === 'ready' ? (
            <Text style={[styles.sample, { fontFamily: sampleName(family, sampleLine) }]}>{sampleLine}</Text>
          ) : state === 'failed' ? null : (
            <View style={styles.skeleton} />
          )}
          {!!loading && <Text style={styles.meta}>{`Downloading ${loading.done} of ${loading.total} files`}</Text>}
          {!!failed[family] && !ready[family] && <Text style={styles.warnText}>Couldn’t download. Check your connection.</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, (isAdded || !!loading) && styles.quietButton]}
          onPress={() => {
            if (isAdded) {
              setRemoved({ family, wasChosen: chosen === family });
              remove(family);
            } else if (loading) cancel(family);
            else void add(family);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${isAdded ? 'Remove' : loading ? 'Cancel' : 'Add'} ${family}`}
        >
          <Text style={[styles.buttonText, (isAdded || !!loading) && styles.quietText]}>{isAdded ? 'Remove' : loading ? 'Cancel' : 'Add'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.page}>
      <BackHeader title="Fonts" onBack={onBack} />
      <TextInput
        style={styles.search}
        value={query}
        onChangeText={(text) => {
          setQuery(text);
          setShownCount(PAGE);
        }}
        placeholder="Search Google Fonts"
        placeholderTextColor={Colors.textMuted}
        autoCorrect={false}
        accessibilityLabel="Search Google Fonts"
      />
      {!!language && (
        <View style={styles.filters}>
          <Chip label={`Has ${language} letters`} on={onlyCovered} onPress={() => setOnlyCovered(!onlyCovered)} />
        </View>
      )}
      {offline && <Text style={styles.banner}>You seem to be offline. Fonts you added still work. Connect to the internet to preview or add more.</Text>}
      {!!removed && (
        <View style={styles.removed}>
          <Text style={styles.removedText}>{`Removed ${removed.family}`}</Text>
          <TouchableOpacity
            onPress={() => {
              save({ fonts: [...added, removed.family], ...(removed.wasChosen ? { font: removed.family } : {}) });
              setRemoved(null);
            }}
            accessibilityRole="button"
          >
            <Text style={styles.undo}>Undo</Text>
          </TouchableOpacity>
        </View>
      )}
      {yours.length > 0 && (
        <>
          <Text style={styles.section}>Your fonts</Text>
          {yours.map(row)}
        </>
      )}
      {!q && <Text style={styles.section}>Good for reading · tap one to try it on your page</Text>}
      {results.map(row)}
      {!!q && matches.length > shownCount && (
        <TouchableOpacity style={styles.more} onPress={() => setShownCount(shownCount + PAGE)} accessibilityRole="button">
          <Text style={ui.outlineText}>{`Show more (${matches.length - shownCount})`}</Text>
        </TouchableOpacity>
      )}
      {!!q && matches.length === 0 && (
        searchBookFonts(q).length > 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{`No font called “${q}” has ${language} letters.`}</Text>
            <TouchableOpacity style={styles.more} onPress={() => setOnlyCovered(false)} accessibilityRole="button">
              <Text style={ui.outlineText}>Show all fonts</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{`No font called “${q}” on Google Fonts. Check the spelling.`}</Text>
          </View>
        )
      )}
      {!!preview && <View style={styles.roomForBar} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20 },
  search: { borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: Colors.text },
  filters: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  banner: { marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, fontSize: 13, color: Colors.warning },
  removed: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: Colors.surfaceLight },
  removedText: { flex: 1, color: Colors.text, fontSize: 14 },
  undo: { color: Colors.primaryLight, fontWeight: '700', fontSize: 14 },
  section: { ...ui.sectionLabel, marginTop: 18, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  rowOn: { backgroundColor: Colors.surfaceLight, marginHorizontal: -20, paddingHorizontal: 20 },
  info: { flex: 1, minWidth: 0 },
  name: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  meta: { color: Colors.textSecondary, fontSize: 12 },
  warnText: { color: Colors.warning, fontSize: 12 },
  showing: { color: Colors.primaryLight, fontSize: 12, fontWeight: '700' },
  sample: { color: Colors.text, fontSize: 20, marginTop: 4, ...(Platform.OS === 'web' ? ({ wordBreak: 'break-word' } as object) : null) },
  skeleton: { height: 20, width: '85%', borderRadius: 6, marginTop: 8, backgroundColor: Colors.surfaceLight },
  button: { minWidth: 80, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: Colors.primary },
  quietButton: { borderColor: Colors.border },
  buttonText: { color: Colors.primaryLight, fontWeight: '700', fontSize: 14 },
  quietText: { color: Colors.textSecondary },
  more: { ...ui.outlineButton, marginTop: 14 },
  empty: { paddingVertical: 28 },
  emptyText: { color: Colors.textSecondary, fontSize: 14, textAlign: 'center' },
  roomForBar: { height: 72 },
});

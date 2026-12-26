import { StyleSheet, View } from 'react-native';
import Chip from './Chip';
import { Text } from './Text';
import { Colors } from '../constants/theme';
import { useBookFonts } from '../store/useBookFonts';
import { useBookSettings } from '../store/useBookSettings';

/** Under Book Display Settings while a font is tried on the page (LYR-482): keep it or stop */
export default function FontTryBar() {
  const preview = useBookFonts((s) => s.preview);
  const loading = useBookFonts((s) => (s.preview ? s.progress[s.preview] : undefined));
  const setPreview = useBookFonts((s) => s.setPreview);
  const add = useBookFonts((s) => s.add);
  const added = useBookSettings((s) => (preview ? s.fonts.includes(preview) : false));
  if (!preview) return null;
  return (
    <View style={styles.bar}>
      <Text style={styles.text}>{loading ? `Downloading ${preview}…` : `Trying ${preview} on your page`}</Text>
      <Chip label="Stop" on={false} onPress={() => setPreview(null)} />
      <Chip label={added ? 'Use it' : 'Add and use'} on onPress={() => void add(preview)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: Colors.surfaceLight, borderTopWidth: 1, borderTopColor: Colors.border },
  text: { flex: 1, minWidth: 80, color: Colors.text, fontSize: 14 },
});

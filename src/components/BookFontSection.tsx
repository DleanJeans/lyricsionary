import { useEffect } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './Text';
import Chip from './Chip';
import { settingsStyles } from './SettingsControls';
import { Colors } from '../constants/theme';
import { useBookFonts } from '../store/useBookFonts';
import { useBookSettings } from '../store/useBookSettings';
import { bookFontStyle, fontCovers } from '../utils/books/bookFonts';

/** The Font choice in Book Display Settings (LYR-482): the app's own, the added fonts, and the way to more */
export default function BookFontSection({ language, onManage }: { language: string; onManage: () => void }) {
  const font = useBookSettings((s) => s.font);
  const fonts = useBookSettings((s) => s.fonts);
  const set = useBookSettings((s) => s.set);
  const { ready, failed, progress, ensure } = useBookFonts();
  useEffect(() => {
    for (const family of fonts) void ensure(family);
  }, [fonts, ensure]);
  const covered = (family: string) => !language || fontCovers(family, language);

  return (
    <>
      <Text style={settingsStyles.section}>Font</Text>
      <View style={settingsStyles.chips}>
        <Chip label="Default" on={!font} onPress={() => set({ font: '' })} />
        {fonts.map((family) => (
          <Chip
            key={family}
            label={covered(family) ? family : `${family} ⚠`}
            labelStyle={ready[family] ? bookFontStyle(family) : undefined}
            on={font === family}
            onPress={() => {
              set({ font: family });
              void ensure(family);
            }}
          />
        ))}
      </View>
      {!!font && !covered(font) && <Text style={styles.warn}>{`${font} has no ${language} letters, so this book shows in the default font.`}</Text>}
      {!!font && !!progress[font] && <Text style={styles.note}>{`Downloading ${font}…`}</Text>}
      {!!font && !!failed[font] && !ready[font] && <Text style={styles.warn}>{`${font} isn’t on this device yet. Connect to the internet and tap it again.`}</Text>}
      <TouchableOpacity style={settingsStyles.editButton} onPress={onManage} accessibilityRole="button">
        <Ionicons name="add-outline" size={18} color={Colors.primaryLight} />
        <Text style={settingsStyles.editButtonText}>Add or remove fonts</Text>
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: 8, fontSize: 13, color: Colors.textSecondary },
  warn: { marginTop: 8, fontSize: 13, color: Colors.warning },
});

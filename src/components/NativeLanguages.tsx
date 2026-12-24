import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useNativeLanguages } from '../utils/nativeLanguages';
import MultiLanguageSelect from './MultiLanguageSelect';
import { Text } from './Text';

/** Settings: the languages the user already knows. Their words aren't looked up on Wiktionary in the background */
export default function NativeLanguages() {
  const [native, setNative] = useNativeLanguages();
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Native languages</Text>
      <Text style={styles.hint}>Words in these languages aren't fetched from Wiktionary on their own, so it doesn't rate-limit you. Tapping or looking one up still works.</Text>
      <MultiLanguageSelect title="Native languages" value={native} onValueChange={setNative} placeholder="Select native languages" />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  title: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  hint: { fontSize: 13, color: Colors.textSecondary },
});

import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { getPushToken } from '../services/pushToken';
import { Text } from './Text';

/** Settings' App, on the phone: copies the token that build notifications (pnpm ota) are sent to */
export default function PushTokenRow() {
  const [pushStatus, setPushStatus] = React.useState<string | null>(null);
  const copyPushToken = async () => {
    setPushStatus('Getting token…');
    const { token, error } = await getPushToken();
    if (!token) return setPushStatus(error ?? 'No token');
    await Clipboard.setStringAsync(token);
    setPushStatus('Copied, set it as EXPO_PUSH_TOKEN for pnpm ota');
  };
  return (
    <View style={styles.row}>
      <Ionicons name="key-outline" size={18} color={Colors.textSecondary} />
      <Text style={styles.text}>{pushStatus ?? 'Push token for build notifications (pnpm ota)'}</Text>
      <TouchableOpacity onPress={() => void copyPushToken()} accessibilityLabel="Copy push token">
        <Ionicons name="copy-outline" size={20} color={Colors.primary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, fontSize: 13, color: Colors.textSecondary },
});

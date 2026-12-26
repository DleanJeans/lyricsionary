import { rememberReadSong, reloadForUpdate } from '../utils/otaResume';
import { DARK_RELOAD } from '../utils/darkReload';
import { flushPendingQuizSaves } from '../utils/pendingQuizSaves';
import { flushWrites } from '../services/storageWrites';
import React, { useState } from 'react';
import { Platform } from 'react-native';
import { isWebUpdateAvailable } from '../utils/webUpdate';
import { useStore } from '../store/useStore';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { Colors, Radius, Opacity } from '../constants/theme';

/** The restart button's label: the web app reloads its page */
export const RESTART_LABEL = Platform.OS === 'web' ? 'Reload' : 'Restart';

/** Updates and Restart (Reload on web), side by side and the same size (stacked when too narrow), docked at the bottom of the sidebar and in Settings' App */
export default function VersionInfo({ compact = false }: { compact?: boolean }) {
  const [isChecking, setIsChecking] = useState(false);
  const updateReady = useStore((s) => s.updateReady);
  const notify = (title: string, message: string) => {
    if (Platform.OS === 'web') window.alert(`${title}\n${message}`);
    else Alert.alert(title, message, [{ text: 'OK' }]);
  };

  // An answer still waiting to be saved goes into its word first, so the quiz result that comes back after the reload is saved (LYR-165)
  const saveBeforeReload = async () => {
    try {
      await flushPendingQuizSaves();
      await flushWrites();
    } catch {}
  };

  const handleUpdateCheck = async () => {
    if (Platform.OS === 'web') {
      setIsChecking(true);
      try {
        if (await isWebUpdateAvailable()) {
          await saveBeforeReload();
          window.location.reload();
        }
        else notify('No Updates', 'You are already running the latest version.');
      } catch (error) {
        notify('Update Check Failed', 'Could not reach the server. Please try again later.');
        console.error('Error checking for updates:', error);
      } finally {
        setIsChecking(false);
      }
      return;
    }
    if (__DEV__) {
      Alert.alert(
        'Development Mode',
        'Update checking is only available in production builds.',
        [{ text: 'OK' }]
      );
      return;
    }

    setIsChecking(true);
    try {
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        await Updates.fetchUpdateAsync();
        await reloadForUpdate();
      } else {
        Alert.alert(
          'No Updates',
          'You are already running the latest version.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      Alert.alert(
        'Update Check Failed',
        'Failed to update. Please try again later.',
        [{ text: 'OK' }]
      );
      console.error('Error checking for updates:', error);
    } finally {
      setIsChecking(false);
    }
  };

  const handleRestart = async () => {
    await saveBeforeReload();
    if (Platform.OS === 'web') {
      window.location.reload();
      return;
    }
    await rememberReadSong();
    try {
      await Updates.reloadAsync(DARK_RELOAD);
    } catch (error) {
      Alert.alert('Restart Failed', 'Could not restart the app. Close and reopen it instead.');
      console.error('Error restarting app:', error);
    }
  };

  // A found update: one button that reloads into it (the two buttons come back after the reload)
  if (updateReady) {
    const label = 'Update available. Reload to update.';
    return (
      <View style={[styles.container, compact && styles.column]}>
        <TouchableOpacity style={[styles.button, styles.primaryButton, compact && styles.square]} onPress={handleRestart} accessibilityRole="button" accessibilityLabel={label}>
          {/* The download cloud means an update is ready, nothing else (LYR-447) */}
          <Ionicons name="cloud-download-outline" size={ICON_SIZE} color={Colors.text} />
          {!compact && <Text style={styles.buttonText}>{label}</Text>}
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, compact && styles.column]}>
      <TouchableOpacity
        style={[styles.button, styles.primaryButton, compact && styles.square, isChecking && styles.buttonDisabled]}
        onPress={handleUpdateCheck}
        disabled={isChecking}
        accessibilityRole="button"
        accessibilityLabel="Check updates"
      >
        {isChecking ? (
          <ActivityIndicator size="small" color={Colors.text} style={styles.spinner} />
        ) : (
          <Ionicons name="sync-outline" size={ICON_SIZE} color={Colors.text} />
        )}
        {!compact && <Text style={styles.buttonText}>Check updates</Text>}
      </TouchableOpacity>

      {/* Force restart: expo-updates is in the installed APK, so this works on old builds */}
      <TouchableOpacity style={[styles.button, styles.restartButton, compact && styles.square]} onPress={handleRestart} accessibilityRole="button" accessibilityLabel={RESTART_LABEL}>
        <Ionicons name="power-outline" size={ICON_SIZE} color={Colors.text} />
        {!compact && <Text style={styles.buttonText}>{RESTART_LABEL}</Text>}
      </TouchableOpacity>
    </View>
  );
}

const ICON_SIZE = 16;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // Both buttons share one size; the second wraps under the first when the sidebar is too narrow
  button: {
    flexGrow: 1,
    flexBasis: 116,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: Radius.button,
    gap: 5,
  },
  // The collapsed sidebar (LYR-248): icon buttons, one under the other
  column: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
    alignItems: 'center',
  },
  square: {
    width: 40,
    height: 40,
    flexGrow: 0,
    flexBasis: 'auto',
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  primaryButton: {
    backgroundColor: Colors.primary,
  },
  restartButton: {
    backgroundColor: Colors.surfaceLight,
  },
  buttonDisabled: {
    opacity: Opacity.disabled,
  },
  spinner: {
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  buttonText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 12,
    color: Colors.text,
    fontWeight: '600',
  },
});

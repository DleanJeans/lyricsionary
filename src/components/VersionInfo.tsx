import { reloadForUpdate } from '../utils/otaResume';
import { flushPendingQuizSaves } from '../utils/pendingQuizSaves';
import { flushWrites } from '../services/storageWrites';
import React, { useState } from 'react';
import { Platform } from 'react-native';
import { isWebUpdateAvailable } from '../utils/webUpdate';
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
export const RESTART_LABEL = Platform.OS === 'web' ? 'Reload' : 'Restart app';

/** Updates and Restart (Reload on web), side by side at the bottom of the sidebar and in Settings' App, for a quick reload */
export default function VersionInfo() {
  const [isChecking, setIsChecking] = useState(false);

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
    try {
      await Updates.reloadAsync();
    } catch (error) {
      Alert.alert('Restart Failed', 'Could not restart the app. Close and reopen it instead.');
      console.error('Error restarting app:', error);
    }
  };

  return (
    <View style={styles.container}>
      {/* Check for updates button */}
      <TouchableOpacity
        style={[styles.updateButton, isChecking && styles.updateButtonDisabled]}
        onPress={handleUpdateCheck}
        disabled={isChecking}
        accessibilityRole="button"
        accessibilityLabel="Check for updates"
      >
        {isChecking ? (
          <ActivityIndicator size="small" color={Colors.text} />
        ) : (
          <>
            <Ionicons name="refresh-outline" size={18} color={Colors.text} />
            <Text style={styles.updateButtonText}>Updates</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Force restart: expo-updates is in the installed APK, so this works on old builds */}
      <TouchableOpacity style={styles.restartButton} onPress={handleRestart} accessibilityRole="button">
        <Ionicons name={Platform.OS === 'web' ? 'reload-outline' : 'power-outline'} size={18} color={Colors.text} />
        <Text style={styles.updateButtonText}>{RESTART_LABEL}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 8,
  },
  updateButton: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.button,
    gap: 8,
    flex: 1,
  },
  restartButton: {
    flex: 1,
    backgroundColor: Colors.surfaceLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: Radius.button,
    gap: 8,
  },
  updateButtonDisabled: {
    opacity: Opacity.disabled,
  },
  updateButtonText: {
    fontSize: 13,
    color: Colors.text,
    fontWeight: '600',
  },
});

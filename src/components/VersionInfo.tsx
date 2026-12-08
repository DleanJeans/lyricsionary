import { reloadForUpdate } from '../utils/otaResume';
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
import { Colors } from '../constants/theme';

export default function VersionInfo() {
  const [isChecking, setIsChecking] = useState(false);

  const notify = (title: string, message: string) => {
    if (Platform.OS === 'web') window.alert(`${title}\n${message}`);
    else Alert.alert(title, message, [{ text: 'OK' }]);
  };

  const handleUpdateCheck = async () => {
    if (Platform.OS === 'web') {
      setIsChecking(true);
      try {
        if (await isWebUpdateAvailable()) window.location.reload();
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
      >
        {isChecking ? (
          <ActivityIndicator size="small" color={Colors.text} />
        ) : (
          <>
            <Ionicons name="refresh-outline" size={18} color={Colors.text} />
            <Text style={styles.updateButtonText}>Check for Updates</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Force restart: expo-updates is in the installed APK, so this works on old builds */}
      <TouchableOpacity style={styles.restartButton} onPress={handleRestart}>
        <Ionicons name="power-outline" size={18} color={Colors.text} />
        <Text style={styles.updateButtonText}>Restart app</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  updateButton: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    gap: 8,
    marginTop: 4,
  },
  restartButton: {
    backgroundColor: Colors.surfaceLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    gap: 8,
  },
  updateButtonDisabled: {
    opacity: 0.6,
  },
  updateButtonText: {
    fontSize: 13,
    color: Colors.text,
    fontWeight: '600',
  },
});

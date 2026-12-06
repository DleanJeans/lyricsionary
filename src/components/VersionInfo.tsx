import { reloadForUpdate } from '../utils/otaResume';
import React, { useState, useEffect } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Linking,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { Colors } from '../constants/theme';
import Constants from 'expo-constants';

export default function VersionInfo() {
  const [isChecking, setIsChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    updateGroupId: string | null;
  }>({ updateGroupId: null });

  useEffect(() => {
    // Get current update information
    const easUpdatesMetadata = Constants.manifest2?.metadata as any;
    const updateGroupId = easUpdatesMetadata?.updateGroup || 'dev';

    setUpdateInfo({ updateGroupId });
  }, []);

  // Extract update group ID (first 8 characters of updateGroupId)
  const updateGroupId = updateInfo.updateGroupId ? updateInfo.updateGroupId.substring(0, 8) : 'dev';

  // Get project info from app.json
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const owner = Constants.expoConfig?.owner || 'dleanjeans';
  const slug = Constants.expoConfig?.slug || 'lyricsionary';

  // Build URLs
  const updateGroupUrl = updateInfo.updateGroupId && projectId
    ? `https://expo.dev/accounts/${owner}/projects/${slug}/updates/${updateInfo.updateGroupId}`
    : null;

  const handleUpdateCheck = async () => {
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
    try {
      await Updates.reloadAsync();
    } catch (error) {
      Alert.alert('Restart Failed', 'Could not restart the app. Close and reopen it instead.');
      console.error('Error restarting app:', error);
    }
  };

  const handleLinkPress = (url: string | null) => {
    if (url) {
      Linking.openURL(url).catch((err) =>
        console.error('Failed to open URL:', err)
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* Update Group ID */}
      <TouchableOpacity
        style={styles.infoRow}
        onPress={() => handleLinkPress(updateGroupUrl)}
        disabled={!updateGroupUrl}
      >
        <Text style={styles.label}>Update Group ID:</Text>
        <View style={styles.valueRow}>
          <Text style={styles.value}>{updateGroupId}</Text>
          {updateGroupUrl && (
            <Ionicons name="open-outline" size={14} color={Colors.textSecondary} />
          )}
        </View>
      </TouchableOpacity>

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
  infoRow: {
    gap: 4,
  },
  label: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  value: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: 'monospace',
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

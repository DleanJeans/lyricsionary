import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * This phone's Expo push token, so scripts (scripts/ota.sh) can notify it through Expo's push API
 * instead of ntfy. Null on web, on an APK built before google-services.json was added (Firebase isn't initialized there, so
 * getExpoPushTokenAsync throws, which is caught),
 * and when notifications aren't allowed. The error is returned as text for the settings row.
 */
export async function getPushToken(): Promise<{ token: string | null; error?: string }> {
  if (Platform.OS === 'web') return { token: null, error: 'Not available on web' };
  try {
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted && !(current.canAskAgain && (await Notifications.requestPermissionsAsync()).granted)) {
      return { token: null, error: 'Allow notifications first' };
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data };
  } catch (error) {
    return { token: null, error: error instanceof Error ? error.message : String(error) };
  }
}

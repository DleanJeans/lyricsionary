import { rememberReadSong, reloadForUpdate } from '../utils/otaResume';
import { DARK_RELOAD } from '../utils/darkReload';
import { flushPendingQuizSaves } from '../utils/pendingQuizSaves';
import { flushWrites } from '../services/storageWrites';
import React, { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { isWebUpdateAvailable } from '../utils/webUpdate';
import { useStore } from '../store/useStore';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Text } from './Text';
import Popover from './Popover';
import { openChangelog } from '../navigation/navigationRef';
import { afterModalsClose } from '../utils/modalClose';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { Colors, Radius, Opacity } from '../constants/theme';

/** The restart button's label: the web app reloads its page */
export const RESTART_LABEL = Platform.OS === 'web' ? 'Reload' : 'Restart';

/** What a button's speech bubble says (LYR-451) */
const BUBBLES = {
  noUpdates: { icon: 'checkmark-circle-outline', color: Colors.success, title: 'No updates', message: 'You are already running the latest version.' },
  unreachable: { icon: 'cloud-offline-outline', color: Colors.danger, title: 'Update check failed', message: 'Could not reach the server. Please try again later.' },
  updateFailed: { icon: 'cloud-offline-outline', color: Colors.danger, title: 'Update check failed', message: 'Failed to update. Please try again later.' },
  development: { icon: 'information-circle-outline', color: Colors.primaryLight, title: 'Development mode', message: 'Update checking is only available in production builds.' },
  restartFailed: { icon: 'alert-circle-outline', color: Colors.danger, title: 'Restart failed', message: 'Could not restart the app. Close and reopen it instead.' },
} as const;

const BUBBLE_WIDTH = 240;
/** "No updates" goes away by itself, leaving time to tap its link; the others stay until a tap */
const BUBBLE_MS = 8000;

type Bubble = { kind: keyof typeof BUBBLES; anchor: { x: number; y: number; width: number; height: number } };

/** Updates and Restart (Reload on web), side by side and the same size (stacked when too narrow), docked at the bottom of the sidebar and in Settings' App */
export default function VersionInfo({ compact = false, dense, onLeave }: { compact?: boolean; /** The wide sidebar's buttons sized by their labels (LYR-679) */ dense?: boolean; /** The phone's drawer closes before another screen opens */ onLeave?: () => void }) {
  const [isChecking, setIsChecking] = useState(false);
  const updateReady = useStore((s) => s.updateReady);
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const checkRef = useRef<View>(null);
  const restartRef = useRef<View>(null);

  // The bubble comes out of the button it is about
  const say = (kind: Bubble['kind']) => {
    const button = kind === 'restartFailed' ? restartRef : checkRef;
    button.current?.measureInWindow((x, y, width, height) => setBubble({ kind, anchor: { x, y, width, height } }));
  };

  useEffect(() => {
    if (bubble?.kind !== 'noUpdates') return;
    const timer = setTimeout(() => setBubble(null), BUBBLE_MS);
    return () => clearTimeout(timer);
  }, [bubble]);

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
        else say('noUpdates');
      } catch (error) {
        say('unreachable');
        console.error('Error checking for updates:', error);
      } finally {
        setIsChecking(false);
      }
      return;
    }
    if (__DEV__) {
      say('development');
      return;
    }

    setIsChecking(true);
    try {
      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        await Updates.fetchUpdateAsync();
        await reloadForUpdate();
      } else {
        say('noUpdates');
      }
    } catch (error) {
      say('updateFailed');
      console.error('Error checking for updates:', error);
    } finally {
      setIsChecking(false);
    }
  };

  // The update button: restarts into the downloaded update and comes back to the open song or book (LYR-367)
  const handleUpdateRestart = async () => {
    if (Platform.OS === 'web') return handleRestart();
    try {
      await reloadForUpdate();
    } catch (error) {
      say('restartFailed');
      console.error('Error restarting app:', error);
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
      say('restartFailed');
      console.error('Error restarting app:', error);
    }
  };

  const shown = bubble && BUBBLES[bubble.kind];
  const showChangelog = () => {
    setBubble(null);
    onLeave?.();
    afterModalsClose(openChangelog);
  };
  const speech = (
    <Popover anchor={bubble?.anchor ?? null} onClose={() => setBubble(null)} width={BUBBLE_WIDTH} over>
      {shown && (
        <View style={styles.bubble} accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Ionicons name={shown.icon} size={20} color={shown.color} />
          <View style={styles.bubbleText}>
            <Text style={styles.bubbleTitle}>{shown.title}</Text>
            <Text style={styles.bubbleMessage}>
              {shown.message}
              {bubble?.kind === 'noUpdates' && (
                <>
                  {' '}
                  <Text style={styles.bubbleLink} onPress={showChangelog} accessibilityRole="link">Changelog</Text>
                </>
              )}
            </Text>
          </View>
        </View>
      )}
    </Popover>
  );

  // A found update: one button that reloads into it (the two buttons come back after the reload)
  if (updateReady) {
    const label = 'Update available. Reload to update.';
    return (
      <View style={[styles.container, dense && styles.denseRow, compact && styles.column]}>
        <TouchableOpacity ref={restartRef} style={[styles.button, dense && styles.dense, styles.primaryButton, compact && styles.square]} onPress={handleUpdateRestart} accessibilityRole="button" accessibilityLabel={label}>
          <Ionicons name="cloud-download-outline" size={ICON_SIZE} color={Colors.text} />
          {!compact && <Text style={styles.buttonText}>{label}</Text>}
        </TouchableOpacity>
        {speech}
      </View>
    );
  }

  return (
    <View style={[styles.container, dense && styles.denseRow, compact && styles.column]}>
      <TouchableOpacity
        ref={checkRef}
        style={[styles.button, dense && styles.dense, dense && styles.denseCheck, styles.primaryButton, compact && styles.square, isChecking && styles.buttonDisabled]}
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
      <TouchableOpacity ref={restartRef} style={[styles.button, dense && styles.dense, styles.restartButton, compact && styles.square]} onPress={handleRestart} accessibilityRole="button" accessibilityLabel={RESTART_LABEL}>
        <Ionicons name="power-outline" size={ICON_SIZE} color={Colors.text} />
        {!compact && <Text style={styles.buttonText}>{RESTART_LABEL}</Text>}
      </TouchableOpacity>
      {speech}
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
  // The wide sidebar's footer (LYR-679): each button starts at its label's width. On one row nearly all the spare
  // room goes to Check updates; wrapped, Reload still fills its own row
  dense: {
    flexBasis: 'auto',
    paddingHorizontal: 14,
  },
  denseCheck: {
    flexGrow: 1000,
  },
  denseRow: {
    gap: 6,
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
  bubble: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bubbleText: {
    flex: 1,
    gap: 2,
  },
  bubbleTitle: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: '700',
  },
  bubbleMessage: {
    fontSize: 12,
    lineHeight: 17,
    color: Colors.textSecondary,
  },
  bubbleLink: {
    color: Colors.primaryLight,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  buttonText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 12,
    color: Colors.text,
    fontWeight: '600',
  },
});

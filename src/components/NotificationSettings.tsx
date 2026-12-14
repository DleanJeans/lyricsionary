import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React from 'react';
import { Platform, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { getPushToken } from '../services/pushToken';
import { allowReviewReminders } from '../services/reviewReminder';
import { allowWordQuizzes, QUIZ_NOTIFICATION_FREQUENCIES, sendTestWordQuiz } from '../services/wordQuizNotification';
import { REMINDER_HOUR, STREAK_SAVER_HOUR } from '../utils/reviewReminder';
import { Text } from './Text';

/** Settings' Notifications (Android only): the review reminder and the one-word quiz in a notification */
export default function NotificationSettings() {
  const reviewReminder = useStore((s) => s.reviewReminder);
  const setReviewReminder = useStore((s) => s.setReviewReminder);
  const toggleReminder = async (on: boolean) => {
    // Turned on only once notifications are allowed
    if (on && !(await allowReviewReminders())) return;
    await setReviewReminder(on);
  };
  const quizNotification = useStore((s) => s.wordQuizNotification);
  const setQuizNotification = useStore((s) => s.setWordQuizNotification);
  const toggleQuizNotification = async (on: boolean) => {
    if (on && !(await allowWordQuizzes())) return;
    await setQuizNotification({ on });
  };
  const [testStatus, setTestStatus] = React.useState<string | null>(null);
  const sendTest = async () => {
    if (!(await allowWordQuizzes())) return setTestStatus('Allow notifications first');
    const sent = await sendTestWordQuiz(useStore.getState().words, quizNotification);
    setTestStatus(sent ? 'Sent, check your notifications' : 'No due word fits a notification');
  };
  const [pushStatus, setPushStatus] = React.useState<string | null>(null);
  const copyPushToken = async () => {
    setPushStatus('Getting token…');
    const { token, error } = await getPushToken();
    if (!token) return setPushStatus(error ?? 'No token');
    await Clipboard.setStringAsync(token);
    setPushStatus('Copied, set it as EXPO_PUSH_TOKEN for pnpm ota');
  };
  const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
  const reminderTime = clock(REMINDER_HOUR);
  if (Platform.OS === 'web') return null;
  return (
    <View style={styles.container}>
      {(
        <View style={styles.reminderRow}>
          <Ionicons name="notifications-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.reminderText}>Remind me at {reminderTime} when words are due, and at {clock(STREAK_SAVER_HOUR)} before a streak breaks</Text>
          <Switch
            value={reviewReminder}
            onValueChange={(on) => void toggleReminder(on)}
            trackColor={{ true: Colors.primary, false: Colors.border }}
            thumbColor={Colors.white}
            accessibilityLabel="Daily review reminder"
          />
        </View>
      )}
      {(
        <View style={styles.reminderRow}>
          <Ionicons name="help-circle-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.reminderText}>Ask me one word in a notification I can answer there, between 9 AM and 9 PM</Text>
          <Switch
            value={quizNotification.on}
            onValueChange={(on) => void toggleQuizNotification(on)}
            trackColor={{ true: Colors.primary, false: Colors.border }}
            thumbColor={Colors.white}
            accessibilityLabel="One-word quiz notification"
          />
        </View>
      )}
      {quizNotification.on && (
        <View style={styles.reminderRow}>
          <Text style={styles.reminderText}>How often</Text>
          {QUIZ_NOTIFICATION_FREQUENCIES.map((hours) => (
            <TouchableOpacity
              key={hours}
              onPress={() => void setQuizNotification({ everyHours: hours })}
              style={[styles.frequencyChip, quizNotification.everyHours === hours && styles.frequencyChipOn]}
              accessibilityLabel={`Every ${hours} hours`}
            >
              <Text style={[styles.frequencyText, quizNotification.everyHours === hours && styles.frequencyTextOn]}>{hours}h</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={styles.reminderRow}>
        <Ionicons name="key-outline" size={18} color={Colors.textSecondary} />
        <Text style={styles.reminderText}>{pushStatus ?? 'Push token for build notifications (pnpm ota)'}</Text>
        <TouchableOpacity onPress={() => void copyPushToken()} accessibilityLabel="Copy push token">
          <Ionicons name="copy-outline" size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>
      {(
        <View style={styles.reminderRow}>
          <Ionicons name="paper-plane-outline" size={18} color={Colors.textSecondary} />
          <Text style={styles.reminderText}>{testStatus ?? 'Send a test quiz now. Your answer counts.'}</Text>
          <TouchableOpacity onPress={() => void sendTest()} style={styles.frequencyChip} accessibilityLabel="Send a test quiz notification">
            <Text style={styles.frequencyText}>Send</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reminderText: { flex: 1, fontSize: 13, color: Colors.text },
  frequencyChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: Colors.border },
  frequencyChipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  frequencyText: { fontSize: 13, color: Colors.textSecondary },
  frequencyTextOn: { color: Colors.white },
});

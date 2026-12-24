import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Colors } from '../constants/theme';
import { useStore } from '../store/useStore';
import { allowReviewReminders } from '../services/reviewReminder';
import { allowWordQuizzes, QUIZ_NOTIFICATION_FREQUENCIES, sendTestWordQuiz } from '../services/wordQuizNotification';
import { REMINDER_HOUR, STREAK_SAVER_HOUR } from '../utils/reviewReminder';
import Chip from './Chip';
import SwitchRow from './SwitchRow';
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
  const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
  const reminderTime = clock(REMINDER_HOUR);
  if (Platform.OS === 'web') return null;
  return (
    <View style={styles.container}>
      <SwitchRow
        icon="notifications-outline"
        label={`Remind me at ${reminderTime} when words are due, and at ${clock(STREAK_SAVER_HOUR)} before a streak breaks`}
        value={reviewReminder}
        onValueChange={(on) => void toggleReminder(on)}
        accessibilityLabel="Daily review reminder"
      />
      <SwitchRow
        icon="help-circle-outline"
        label="Ask me one word in a notification I can answer there, between 9 AM and 9 PM"
        value={quizNotification.on}
        onValueChange={(on) => void toggleQuizNotification(on)}
        accessibilityLabel="One-word quiz notification"
      />
      {quizNotification.on && (
        <View style={styles.reminderRow}>
          <Text style={styles.reminderText}>How often</Text>
          {QUIZ_NOTIFICATION_FREQUENCIES.map((hours) => (
            <Chip
              key={hours}
              label={`${hours}h`}
              on={quizNotification.everyHours === hours}
              onPress={() => void setQuizNotification({ everyHours: hours })}
              accessibilityLabel={`Every ${hours} hours`}
            />
          ))}
        </View>
      )}
      <View style={styles.reminderRow}>
        <Ionicons name="paper-plane-outline" size={18} color={Colors.textSecondary} />
        <Text style={styles.reminderText}>{testStatus ?? 'Send a test quiz now. Your answer counts.'}</Text>
        <Chip label="Send" on={false} onPress={() => void sendTest()} accessibilityLabel="Send a test quiz notification" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  reminderText: { flex: 1, fontSize: 15, color: Colors.text },
});

import * as Notifications from 'expo-notifications';

/** Takes down the open profile's reminders and quizzes before another one opens, which schedules its own. Web has none */
export async function clearNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
}

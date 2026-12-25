/** Web has no push token. Kept apart so the web build never imports expo-notifications, which warns as soon as it loads */
export async function getPushToken(): Promise<{ token: string | null; error?: string }> {
  return { token: null, error: 'Not available on web' };
}

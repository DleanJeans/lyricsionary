vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { eas: { projectId: 'proj' } } } } }));
const notifications = vi.hoisted(() => ({
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  getExpoPushTokenAsync: vi.fn(),
}));
vi.mock('expo-notifications', () => notifications);

import { getPushToken } from '../src/services/pushToken';

describe('Push token', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns the Expo push token with the EAS project id', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true });
    notifications.getExpoPushTokenAsync.mockResolvedValue({ data: 'ExponentPushToken[abc]' });
    expect(await getPushToken()).toEqual({ token: 'ExponentPushToken[abc]' });
    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'proj' });
  });

  it('asks for permission first and says so when it is refused', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await getPushToken()).toEqual({ token: null, error: 'Allow notifications first' });
  });

  it('returns the error text on an APK without Firebase', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true });
    notifications.getExpoPushTokenAsync.mockRejectedValue(new Error('Default FirebaseApp is not initialized'));
    expect(await getPushToken()).toEqual({ token: null, error: 'Default FirebaseApp is not initialized' });
  });
});

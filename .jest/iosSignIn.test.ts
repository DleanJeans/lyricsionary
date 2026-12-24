import { vi } from 'vitest';

/** canSignIn in a build for this platform, whose config has this `extra` */
async function canSignInWith(OS: string, extra: Record<string, unknown>): Promise<boolean> {
  vi.resetModules();
  vi.doMock('react-native', () => ({ Platform: { OS }, TurboModuleRegistry: { get: () => ({}) } }));
  vi.doMock('expo-constants', () => ({ default: { expoConfig: { extra } } }));
  vi.doMock('@react-native-async-storage/async-storage', () => ({ default: {} }));
  vi.doMock('firebase/auth', () => ({}));
  vi.doMock('../src/services/firebase', () => ({ firebaseApp: () => ({}) }));
  return (await import('../src/services/cloudAuth')).canSignIn;
}

describe('Google sign-in on the phone', () => {
  it("isn't offered on an iPhone build without its iOS client, where it can't work", async () => {
    expect(await canSignInWith('ios', {})).toBe(false);
    expect(await canSignInWith('ios', { iosGoogleSignIn: true })).toBe(true);
  });

  it('stays on Android whatever the iPhone has', async () => {
    expect(await canSignInWith('android', {})).toBe(true);
  });
});

vi.mock('expo-updates', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
import { downloadUpdateFromCrash } from '../src/utils/crashUpdate';

// LYR-231: the Something went wrong screen can download and apply an update
describe('downloadUpdateFromCrash', () => {
  const mk = (available: boolean) => ({
    checkForUpdateAsync: vi.fn().mockResolvedValue({ isAvailable: available }),
    fetchUpdateAsync: vi.fn().mockResolvedValue({}),
    reloadAsync: vi.fn().mockResolvedValue(undefined),
  });
  it('fetches then reloads when an update exists', async () => {
    const u = mk(true);
    expect(await downloadUpdateFromCrash({ web: false, updates: u })).toBe('reloading');
    expect(u.fetchUpdateAsync).toHaveBeenCalled();
    expect(u.reloadAsync).toHaveBeenCalled();
  });
  it('does nothing when up to date', async () => {
    const u = mk(false);
    expect(await downloadUpdateFromCrash({ web: false, updates: u })).toBe('none');
    expect(u.reloadAsync).not.toHaveBeenCalled();
  });
  it('is unavailable without expo-updates and failed on errors', async () => {
    expect(await downloadUpdateFromCrash({ web: false, updates: {} as any })).toBe('unavailable');
    const u = mk(true);
    u.fetchUpdateAsync.mockRejectedValue(new Error('x'));
    expect(await downloadUpdateFromCrash({ web: false, updates: u })).toBe('failed');
  });
  it('reloads the page on web when a new bundle is deployed', async () => {
    const reloadWeb = vi.fn();
    expect(await downloadUpdateFromCrash({ web: true, isWebUpdateAvailable: async () => true, reloadWeb })).toBe('reloading');
    expect(reloadWeb).toHaveBeenCalled();
    expect(await downloadUpdateFromCrash({ web: true, isWebUpdateAvailable: async () => false, reloadWeb })).toBe('none');
  });
});

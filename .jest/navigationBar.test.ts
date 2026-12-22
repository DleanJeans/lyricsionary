vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));
import { hasNavigationBar, setNavigationBarHidden } from '../src/utils/navigationBar';

describe('navigationBar guard (LYR-233)', () => {
  it('does nothing without the native module', () => {
    expect(hasNavigationBar()).toBe(false);
    expect(() => setNavigationBarHidden(true)).not.toThrow();
  });
});

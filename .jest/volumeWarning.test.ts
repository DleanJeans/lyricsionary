import { volumeWarning } from '../src/utils/volumeWarningRule';

const NEVER = -Infinity;

describe('volumeWarning', () => {
  it('stays quiet at normal volume', () => {
    expect(volumeWarning(0.5, 1000, NEVER, NEVER)).toBeNull();
    expect(volumeWarning(0.15, 1000, NEVER, 900)).toBeNull();
  });
  it('warns on muted and very low volume', () => {
    expect(volumeWarning(0, 1000, NEVER, NEVER)).toBe('Device sound is muted');
    expect(volumeWarning(0.1, 1000, NEVER, NEVER)).toBe('Device sound is very low');
  });
  it('does not repeat within the cooldown for slow taps', () => {
    expect(volumeWarning(0.1, 30_000, 1000, 1000)).toBeNull();
  });
  it('warns again on a quick second tap even inside the cooldown', () => {
    expect(volumeWarning(0.1, 5000, 1000, 3000)).toBe('Device sound is very low');
  });
  it('warns again after the cooldown', () => {
    expect(volumeWarning(0, 70_000, 1000, 1000)).toBe('Device sound is muted');
  });
  it('a quick second tap at normal volume stays quiet', () => {
    expect(volumeWarning(0.6, 5000, 1000, 3000)).toBeNull();
  });
});

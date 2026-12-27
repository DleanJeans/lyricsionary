import { readFileSync } from 'node:fs';
import { FLOATING_BAR_HEIGHT, floatingBarBottom, floatingBarSpace, hasFloatingTabBar } from '../src/utils/floatingTabBar';

const source = (file: string) => readFileSync(file, 'utf8');

describe('the floating iPhone tab bar (LYR-527)', () => {
  it('is only on a narrow iPhone', () => {
    expect(hasFloatingTabBar('ios', false)).toBe(true);
    expect(hasFloatingTabBar('ios', true)).toBe(false);
    expect(hasFloatingTabBar('android', false)).toBe(false);
    expect(hasFloatingTabBar('web', false)).toBe(false);
  });

  it('sits close to the bottom edge', () => {
    expect(floatingBarBottom(34)).toBe(21);
    expect(floatingBarBottom(0)).toBe(12);
    expect(floatingBarSpace('ios', false, 34)).toBe(21 + FLOATING_BAR_HEIGHT);
    expect(floatingBarSpace('android', false, 34)).toBe(0);
  });

  // An over-the-air update reaches apps built without the glass module: importing the package there would crash them
  it('loads the glass package only after checking the app has it', () => {
    const file = source('src/navigation/floatingTabBar.tsx');
    expect(file).not.toMatch(/^import (?!type).*expo-glass-effect/m);
    expect(file.indexOf("requireOptionalNativeModule('ExpoGlassEffect')")).toBeLessThan(file.indexOf("require('expo-glass-effect')"));
  });

  it('wraps every tab screen so it stays clear of the bar', () => {
    expect(source('src/navigation/AppNavigator.tsx')).toContain('screenLayout=');
  });

  // Words on Learn and in the reader show through the glass too, not only in the lists
  it('lets Learn and the reader run behind the bar', () => {
    expect(source('src/screens/LearnScreen.tsx')).toContain('<RunsUnderBar name="Learn" />');
    expect(source('src/screens/ReadScreen.tsx')).toContain('<RunsUnderBar name="Read" />');
  });
});

import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(file, 'utf8');

// LYR-524: on Android every switch of tabs laid the shown tab out from nothing, since display: none drops a layout
describe('hidden tabs on Android', () => {
  const fallback = read('node_modules/@react-navigation/bottom-tabs/lib/module/views/ScreenFallback.js');

  it('keep their layout once they have been shown', () => {
    expect(fallback).toContain("if (!enabled && Platform.OS === 'android')");
    expect(fallback).toContain("hidden && (shown.current ? { opacity: 0 } : { display: 'none' })");
  });

  it('stay in place in the native tree: moving one stopped its layout animations halfway', () => {
    expect(fallback).toContain('style: [style, { zIndex: 0 }, hidden &&');
  });

  it('take no taps, are not read out, and let go of the keyboard', () => {
    expect(fallback).toContain("pointerEvents: hidden ? 'none' : 'auto'");
    expect(fallback).toContain("importantForAccessibility: hidden ? 'no-hide-descendants' : 'auto'");
    expect(fallback).toContain('if (hidden && shown.current) Keyboard.dismiss();');
  });

  it('stay attached, so the page in Web keeps running, but Web does not go on drawing', () => {
    const navigator = read('src/navigation/AppNavigator.tsx');
    expect(navigator).toContain('detachInactiveScreens={false}');
    expect(navigator).toMatch(/name="Web" component=\{WebTab\}/);
    expect(navigator).toContain("!useIsFocused() && { display: 'none' }");
  });
  // The phone apps bundle Reanimated's src, the web its lib
  it.each(['src/createAnimatedComponent/AnimatedComponent.tsx', 'lib/module/createAnimatedComponent/AnimatedComponent.js'])(
    'put moved views in place at once with the system animations off, also ones not on screen yet (%s)', (file) => {
      expect(read(`node_modules/react-native-reanimated/${file}`))
        .toMatch(/if \(type === LayoutAnimationType\.LAYOUT && isReducedMotionEnabledInSystem\(\)\) \{\s*return;/);
    });

  it.each(['src/layoutReanimation/animationsManager.ts', 'lib/module/layoutReanimation/animationsManager.js'])(
    'let the last step of a move be drawn before the move ends (%s)', (file) => {
      expect(read(`node_modules/react-native-reanimated/${file}`))
        .toMatch(/requestAnimationFrame\(\(\) => global\._notifyAboutEnd\(tag, false\)\)/);
    });
});

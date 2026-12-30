import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(file, 'utf8');

// LYR-524: on Android every switch of tabs laid the shown tab out from nothing, since display: none drops a layout
describe('hidden tabs on phones', () => {
  const fallback = read('node_modules/@react-navigation/bottom-tabs/lib/module/views/ScreenFallback.js');

  it('keep their layout once they have been shown', () => {
    expect(fallback).toContain("if (!enabled && (Platform.OS === 'android' || Platform.OS === 'ios'))");
    expect(fallback).toContain("hidden && (shown.current ? Platform.OS === 'ios' ? AWAY : { opacity: 0 } : { display: 'none' })");
  });

  // Under a parent at opacity 0 the glass of a header went out, and stayed out when its tab came back
  it('are moved off the screen on iPhone, never made see-through, so their Liquid Glass stays', () => {
    expect(fallback).toMatch(/const AWAY = \{\s*transform: \[\{\s*translateX: 10000\s*\}\]\s*\};/);
  });

  it('stay in place in the native tree: moving one stopped its layout animations halfway', () => {
    expect(fallback).toContain("style: [style, Platform.OS === 'android' && { zIndex: 0 }, hidden &&");
  });

  it('take no taps, are not read out, and let go of the keyboard', () => {
    expect(fallback).toContain("pointerEvents: hidden ? 'none' : 'auto'");
    expect(fallback).toContain("importantForAccessibility: hidden ? 'no-hide-descendants' : 'auto'");
    expect(fallback).toContain('if (hidden && shown.current) Keyboard.dismiss();');
  });

  // LYR-569: on iPhone, views dropped by display: none are reused with their drag recognizers still on them
  it('keep the views of the Quiz and Write panes of Learn on iPhone too', () => {
    const learn = read('src/screens/LearnScreen.tsx');
    expect(learn).toMatch(/hiddenPane: Platform\.OS === 'ios' \? \{ \.\.\.StyleSheet\.absoluteFillObject, opacity: 0, zIndex: -1 \}/);
    expect(learn).toContain("pointerEvents={inQuiz ? 'auto' : 'none'}");
    expect(learn).toContain("pointerEvents={writing ? 'auto' : 'none'}");
  });

  it('stay attached, so the page in Web keeps running, but Web does not go on drawing', () => {
    const navigator = read('src/navigation/AppNavigator.tsx');
    expect(navigator).toContain('detachInactiveScreens={false}');
    expect(navigator).toMatch(/name="Web" component=\{WebTab\}/);
    expect(navigator).toContain("hidden && { display: 'none' }");
  });

  // LYR-634: out of the window, iOS suspends a web page, so DeepL never translated behind Learn
  it('keep the Web view in the window on iPhone, so DeepL translates behind other tabs', () => {
    const navigator = read('src/navigation/AppNavigator.tsx');
    expect(navigator).toContain("const hidden = !useIsFocused() && Platform.OS !== 'ios';");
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

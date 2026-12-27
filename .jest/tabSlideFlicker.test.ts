import { readFileSync } from 'fs';
import { join } from 'path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Animated: {
    Value: class {
      constructor(public place: number, public config: object) {}
    },
    View: ({ children, pointerEvents }: any) => h('div', { 'data-touch': pointerEvents }, children),
  },
}));

const { default: SlidingView, slideFrom } = await import('../src/components/SlidingView');
const read = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');

// LYR-584: for a frame or two of each slide, both tabs were drawn in the same place
describe('sliding between tabs', () => {
  it('starts from a place the phone has from the start, not one it is told later', () => {
    expect(slideFrom(300)).toMatchObject({ place: 300, config: { useNativeDriver: true } });
  });

  it('draws what it holds, also one inside another', () => {
    const markup = renderToStaticMarkup(
      h(SlidingView, { style: {}, children: ['outer ', h(SlidingView, { key: 'i', style: {}, pointerEvents: 'none', children: 'inner' })] }),
    );
    expect(markup).toBe('<div data-touch="auto">outer <div data-touch="none">inner</div></div>');
  });

  it.each(['hooks/useTabSlide.ts', 'navigation/librarySlide.tsx'])('never sets a place after drawing it (%s)', (file) => {
    const source = read(file);
    expect(source).toContain('slideFrom(');
    expect(source).not.toContain('.setValue(');
    expect(source).not.toContain('new Animated.Value(');
  });

  it.each(['components/TabPane.tsx', 'navigation/librarySlide.tsx'])('keeps new content from drawing the moving view again (%s)', (file) => {
    const source = read(file);
    expect(source).toContain('<SlidingView style={');
    expect(source).not.toContain('<Animated.View');
    // A style written in place is new each time
    expect(source).not.toContain('<SlidingView style={[');
  });

  it('puts the Library lists in place in the render that shows the picked one, both moved by one value', () => {
    expect(read('navigation/AppNavigator.tsx')).toContain('layout={({ state, children }) => <LibrarySlides state={state}>{children}</LibrarySlides>}');
    const source = read('navigation/librarySlide.tsx');
    expect(source.match(/Animated\.timing\(/g)).toHaveLength(1);
    expect(source).toContain('slide.progress.interpolate(');
  });
});

import { readFileSync } from 'fs';
import { join } from 'path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const started: string[] = [];
vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Easing: { out: (e: unknown) => e, cubic: 'cubic' },
  Animated: {
    timing: (_: unknown, { toValue }: any) => ({
      start: (done: (r: object) => void) => {
        started.push(`to ${toValue}`);
        done({ finished: true });
      },
      stop: () => started.push('stopped'),
    }),
    Value: class {
      constructor(public place: number, public config: object) {}
    },
    View: ({ children, pointerEvents }: any) => h('div', { 'data-touch': pointerEvents }, children),
  },
}));

const { default: SlidingView, slideFrom, slideTo } = await import('../src/components/SlidingView');
const read = (file: string) => readFileSync(join(__dirname, '../src', file), 'utf8');

// LYR-584: for a frame or two of each slide, both tabs were drawn in the same place
describe('sliding between tabs', () => {
  it('starts from a place the phone has from the start, not one it is told later', () => {
    expect(slideFrom(300)).toMatchObject({ place: 300, config: { useNativeDriver: true } });
  });

  it('starts moving only once the render that shows the views is out, and not if it is stopped before', () => {
    const frames = new Map<number, () => void>();
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.set(frames.size + 1, run).size);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
    const end = vi.fn();
    slideTo(slideFrom(0), 1, 220, end);
    expect(started).toEqual([]);
    frames.get(1)!();
    expect(started).toEqual(['to 1']);
    expect(end).toHaveBeenCalledOnce();
    slideTo(slideFrom(0), 1, 220, end)();
    expect(frames.has(2)).toBe(false);
    vi.unstubAllGlobals();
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
    expect(source).toContain('slideTo(');
    expect(source).not.toContain('.setValue(');
    expect(source).not.toContain('Animated.timing(');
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
    expect(source.match(/slideTo\(/g)).toHaveLength(1);
    expect(source).toContain('slide.progress.interpolate(');
  });
});

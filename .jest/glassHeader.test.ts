import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { phoneReaderPills } from '../src/utils/books/readerHeader';
import { GLASS_BAR_HEIGHT, glassFade, glassFadeOpacity, glassHiddenAfter } from '../src/utils/glassHeader';

const source = (file: string) => readFileSync(`src/${file}`, 'utf8');

describe("Read's and Song's Liquid Glass header (LYR-566)", () => {
  const height = 200;

  it('slides the plain rows away with a scroll down and back with any scroll up', () => {
    let hidden = glassHiddenAfter(0, 0, 120, height, true);
    expect(hidden).toBe(120);
    hidden = glassHiddenAfter(hidden, 120, 400, height, true);
    expect(hidden).toBe(height);
    hidden = glassHiddenAfter(hidden, 400, 350, height, true);
    expect(hidden).toBe(150);
    expect(glassHiddenAfter(hidden, 350, 0, height, true)).toBe(0);
  });

  // A book opens in the middle of its chapter: rows joining above it move the page by thousands
  it('keeps the rows while the page moves by itself', () => {
    expect(glassHiddenAfter(0, 0, 4000, height, false)).toBe(0);
    expect(glassHiddenAfter(0, 500, 700, height, false)).toBe(0);
    expect(glassHiddenAfter(0, 0, 4000, height, true)).toBe(0);
    expect(glassHiddenAfter(height, 900, 5000, height, false)).toBe(height);
  });

  it('never leaves a gap over the text at the top', () => {
    expect(glassHiddenAfter(height, 900, 0, height, false)).toBe(0);
    expect(glassHiddenAfter(height, 900, 30, height, false)).toBe(30);
  });

  it('fades the text only once the rows leave', () => {
    expect(glassFadeOpacity(0)).toBe(0);
    expect(glassFadeOpacity(200)).toBe(1);
    expect(glassFade(55)).toContain('rgba(15, 15, 26, 0) 100%');
    // Drawn on the phone, where the gradient is React Native's own style
    expect(source('components/GlassHeader.tsx')).toContain('gradientStyle(Platform.OS, glassFade(top))');
  });

  it('has room in the reader for the rows left under the glass', () => {
    expect(GLASS_BAR_HEIGHT).toBe(40);
    // Pick words is in the glass, so the chapter's name gets its room
    expect(phoneReaderPills({ width: 343, versions: true, quick: false })).toEqual({ beside: true, pill: 44 });
    expect(phoneReaderPills({ width: 328, versions: true, quick: true }).beside).toBe(false);
    expect(phoneReaderPills({ width: 328, versions: true, quick: true, pickAbove: true })).toEqual({ beside: true, pill: 36 });
  });

  // The text reaches up behind the header, over anything above it that isn't one of these rows (LYR-633)
  it('keeps everything above the lyrics in the rows over them', () => {
    const screen = source('screens/LearnScreen.tsx');
    const above = screen.slice(screen.indexOf('const lyricsView = ('), screen.indexOf('<GlassPlace glass={glass} />'));
    const rows = above.slice(above.indexOf('<GlassRows glass={glass}>'), above.indexOf('</GlassRows>'));
    expect(rows.match(/<SpotifyNowPlaying/g)).toHaveLength(1);
    for (const part of ['<YouTubeVideo', '<SpotifyBar', '<ReviewCard']) expect(rows).toContain(part);
    expect(above.slice(0, above.indexOf('<GlassRows glass={glass}>'))).not.toContain('<View');
  });

  // An update over the air also reaches apps without the glass module
  it('takes the glass only from floatingTabBar, and never puts glass on glass', () => {
    const header = source('components/GlassHeader.tsx');
    expect(header).toContain("import { Glass, OVER_TEXT_BARS } from '../navigation/floatingTabBar'");
    expect(header).not.toContain('expo-glass-effect');
    expect(header.match(/<Glass /g)).toHaveLength(1);
    expect(source('components/TabSwitch.tsx')).not.toContain('floatingTabBar');
  });

  it('is on both screens, on phones only', () => {
    expect(source('screens/ReadScreen.tsx')).toMatch(/useGlassHeader\('read', \{\s+on: !isWide/);
    expect(source('screens/LearnScreen.tsx')).toMatch(/useGlassHeader\('learn', \{\s+on: !!song && !isWide/);
  });
});

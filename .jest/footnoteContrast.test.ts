import fs from 'fs';
import { describe, expect, it, vi } from 'vitest';

// A footnote's mark is read on the dark page (LYR-485)
vi.mock('react-native', () => ({ StyleSheet: { create: <T>(s: T) => s } }));

import { Colors } from '../src/constants/theme';

const luminance = (rgb: number[]) =>
  rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const contrast = (a: number[], b: number[]) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

describe('footnote mark colour', () => {
  it('reaches 4.5:1 on the page and on a highlighted paragraph', () => {
    // Tint.selected: the primary at 18% over what's behind
    const tinted = rgb(Colors.primary).map((v, i) => v * 0.18 + rgb(Colors.background)[i] * 0.82);
    for (const behind of [rgb(Colors.background), rgb(Colors.surface), rgb(Colors.surfaceLight), tinted]) {
      expect(contrast(rgb(Colors.primaryLight), behind)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('is the colour of the mark in the text and in the version pane', () => {
    expect(fs.readFileSync('src/components/LyricLineWords.tsx', 'utf8')).toContain('color: Colors.primaryLight }}>{mark.label}');
    expect(fs.readFileSync('src/screens/ReadScreen.tsx', 'utf8')).toContain('besideMark: { color: Colors.primaryLight }');
  });
});

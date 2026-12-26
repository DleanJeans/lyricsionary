import { vi } from 'vitest';
import React from 'react';

// Draw components as plain tags, so the line's element tree can be read without a renderer
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'RNText',
  ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (s: unknown) => s, flatten: (s: unknown) => s },
  I18nManager: { isRTL: false },
  Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default },
}));
vi.mock('../src/components/Text', () => ({ Text: 'Text', TextInput: 'TextInput' }));
vi.mock('../src/utils/preloadedIpa', () => ({ getPreloadedIpa: () => undefined, getPreloadedWord: () => undefined }));

import { renderLyricLine } from '../src/components/LyricLineWords';
import PickInk, { WordOutline, outlineShape } from '../src/components/PickInk';
import { createWordPicks } from '../src/utils/wordPicks';
import { buildLangCtx } from '../src/utils/langCtx';
import type { WordEntry } from '../src/types';

/** Every pressable text in a drawn line, with its own string and color */
function pressables(node: unknown, out: { text: string; color?: string; press: () => void }[] = [], frames: string[] = []) {
  if (Array.isArray(node)) node.forEach((child) => pressables(child, out, frames));
  else if (React.isValidElement(node) && node.type === WordOutline) {
    const { picks, word, line, token, selected } = node.props as React.ComponentProps<typeof WordOutline>;
    if (outlineShape(picks, word, line, token, selected)) frames.push(word);
  }
  else if (React.isValidElement(node) && node.type === PickInk) {
    pressables((node.props as React.ComponentProps<typeof PickInk>).draw(false), out, frames);
  } else if (React.isValidElement(node)) {
    const props = node.props as { onPress?: () => void; children?: unknown; style?: { color?: string } };
    if (props.onPress && typeof props.children === 'string') out.push({ text: props.children, color: props.style?.color, press: props.onPress });
    pressables(props.children, out, frames);
  }
  return out;
}

function draw(text: string, language: string, markMode: boolean, picked: string[] = [], words: WordEntry[] = []) {
  const ctx = buildLangCtx(words, [language]);
  const tapped: string[] = [];
  const picks = createWordPicks<string>();
  if (markMode) picks.start();
  for (const word of picked) picks.add(word, word);
  const frames: string[] = [];
  const parts = pressables(renderLyricLine({
    text,
    lineIndex: 0,
    lineLanguages: [language],
    wordLanguagesOf: () => [language],
    ctx,
    lookups: {
      saved: ctx.findSavedEntry, entry: ctx.findWordEntry, ignored: () => false, listed: () => false,
      gap: () => undefined, compound: () => null, splits: () => [],
    },
    findWordContext: () => undefined,
    fittingMeaning: () => '',
    settings: {
      fontSize: 16, showIpa: false, showIpaBrackets: true, showEmoji: false, showMeaning: false,
      showMasteryLevelColors: false, quietKnownWords: false, highlightNewWords: false, wideWordSpacing: false, annotationGap: 0,
    },
    flagsOn: false,
    selectedWord: null,
    selectedLineIndex: null,
    selectedOccurrence: 1,
    picks,
    onWordPress: (word) => tapped.push(word),
  } as Parameters<typeof renderLyricLine>[0]), [], frames);
  const tap = (part: string) => {
    parts.find((p) => p.text === part)!.press();
    return tapped.at(-1);
  };
  return { tap, frames, ctx };
}

describe('picking an elided word (LYR-334)', () => {
  it.each([
    ["l'Amérique", "l'", 'Amérique', 'French'],
    ["d'amour", "d'", 'amour', 'French'],
    ["qu'il", "qu'", 'il', 'French'],
    ["j'aime", "j'", 'aime', 'French'],
    ["dell'umanità", "dell'", 'umanità', 'Italian'],
  ])('picks the tapped part of %s, as a normal tap does', (word, start, rest, language) => {
    for (const markMode of [false, true]) {
      const line = draw(word, language, markMode);
      expect(line.tap(rest)).toBe(rest);
      expect(line.tap(start)).toBe(start);
    }
  });

  it('frames only the picked part', () => {
    const line = draw("l'Amérique", 'French', true, ['amérique']);
    expect(line.frames).toEqual(['amérique']);
  });

  it('picks the part after the elided start when dragged across', () => {
    const { ctx } = draw("l'Amérique", 'French', true);
    expect(ctx.pickTargetOf("l'Amérique,")).toBe('Amérique');
    expect(ctx.pickTargetOf("aujourd'hui")).toBe("aujourd'hui");
    expect(ctx.pickTargetOf('monde')).toBe('monde');
  });

  it('keeps a word saved whole, like c\'est', () => {
    const saved = { id: '1', word: "c'est", language: 'French', pronunciation: '', contexts: [], lastLookedUp: 0, masteryLevel: 'Seen' } as WordEntry;
    expect(buildLangCtx([saved], ['French']).pickTargetOf("c'est")).toBe("c'est");
  });
});

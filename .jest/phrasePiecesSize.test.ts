import { vi } from 'vitest';
import React from 'react';

vi.mock('react-native', () => ({
  View: 'View',
  Text: 'RNText',
  ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (s: unknown) => s, flatten: (s: unknown) => s },
  I18nManager: { isRTL: false },
  Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
}));
vi.mock('../src/components/Text', () => ({ Text: 'AppText', TextInput: 'TextInput' }));

import { renderLyricLine } from '../src/components/LyricLineWords';
import { buildLangCtx } from '../src/utils/langCtx';
import type { WordEntry } from '../src/types';

// Each piece of a saved phrase can be held on its own, and must be drawn at the phrase's size: the app's Text
// gives any text without a size the default 14
it('draws the pieces of an underlined phrase as plain spans, which keep its size', () => {
  const phrase = { id: 'p', word: 'maîtrise de soi', language: 'French', pronunciation: '', lastLookedUp: 0, masteryLevel: 'Seen', contexts: [] } as WordEntry;
  const ctx = buildLangCtx([phrase], ['French']);
  const line = renderLyricLine({
    text: 'manquent de maîtrise de soi.',
    lineIndex: 0,
    lineLanguages: ['French'],
    wordLanguagesOf: () => ['French'],
    ctx,
    lookups: {
      saved: ctx.findSavedEntry, entry: ctx.findWordEntry, ignored: () => false, listed: () => false,
      gap: () => undefined, compound: () => null, splits: () => ctx.savedSplitPhrases,
    },
    findWordContext: () => null,
    fittingMeaning: () => '',
    settings: {
      fontSize: 30, showIpa: false, showIpaBrackets: false, showEmoji: false, showMeaning: false,
      showMasteryLevelColors: true, quietKnownWords: false, highlightNewWords: false, wideWordSpacing: false, annotationGap: 0,
    },
    flagsOn: false,
    onWordHold: () => true,
  } as any);

  const pieces: { type: unknown; text: unknown }[] = [];
  const walk = (node: any) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!React.isValidElement(node)) return;
    const props = node.props as any;
    if (['maîtrise', 'de', 'soi'].includes(props.children) && props.onLongPress) pieces.push({ type: node.type, text: props.children });
    walk(props.children);
  };
  walk(line);

  expect(pieces.map((p) => p.text)).toEqual(['maîtrise', 'de', 'soi']);
  expect(pieces.map((p) => p.type)).toEqual(['RNText', 'RNText', 'RNText']);
});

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
vi.mock('../src/utils/preloadedIpa', () => ({
  getPreloadedIpa: (_language: string, word: string) => (word === 'feuille' ? 'fœj' : undefined),
  getPreloadedWord: (_language: string, word: string) =>
    word === 'feuille' ? { ipa: 'fœj', definitions: [{ text: 'leaf', partOfSpeech: 'noun' }, { text: 'sheet of paper, page', partOfSpeech: 'noun' }] } : undefined,
}));

import { renderLyricLine, type LyricLineInput } from '../src/components/LyricLineWords';
import PickInk from '../src/components/PickInk';
import PhraseBridge from '../src/components/PhraseBridge';
import { bridgeWidth, reportWordRect } from '../src/utils/phraseBridge';
import { createWordPicks } from '../src/utils/wordPicks';
import { buildLangCtx } from '../src/utils/langCtx';
import { pickWordContext } from '../src/utils/meaningDisplay';
import { fittingMeaning } from '../src/utils/fittingMeaning';
import { getMasteryLevelColor, Colors } from '../src/constants/theme';
import type { WordEntry } from '../src/types';

const entry = (word: string, masteryLevel: WordEntry['masteryLevel'], definition: string, extra: Partial<WordEntry['contexts'][0]> = {}): WordEntry => ({
  id: word, word, language: 'French', pronunciation: `/${word}/`, lastLookedUp: 0, masteryLevel,
  contexts: [{ context: 'Une feuille qui se gondole', songId: 's1', definition, ...extra } as WordEntry['contexts'][0]],
});

const line = 'Une feuille qui se gondole';
const translation = 'A page that curls';

function draw(words: WordEntry[], overrides: Partial<LyricLineInput> = {}) {
  const ctx = buildLangCtx(words, ['French']);
  return renderLyricLine({
    text: line,
    lineIndex: 0,
    lineLanguages: ['French'],
    wordLanguagesOf: () => ['French'],
    ctx,
    lookups: {
      saved: ctx.findSavedEntry,
      entry: ctx.findWordEntry,
      ignored: () => false,
      listed: () => false,
      gap: () => undefined,
      compound: () => null,
      splits: () => ctx.savedSplitPhrases,
    },
    lineTranslation: translation,
    findWordContext: (e, text, at) => pickWordContext(e.contexts, 's1', text, at),
    fittingMeaning: (e, c) => fittingMeaning(e, c, translation),
    settings: {
      fontSize: 16, showIpa: true, showIpaBrackets: true, showEmoji: true, showMeaning: true,
      showMasteryLevelColors: true, quietKnownWords: false, highlightNewWords: false, wideWordSpacing: false, annotationGap: 0,
    },
    flagsOn: false,
    selectedWord: 'gondole',
    selectedLineIndex: 0,
    selectedOccurrence: 1,
    ...overrides,
  });
}

// Every text drawn, with its color and press handler, in order
type Drawn = { text: string; color?: string; onPress?: unknown };
function texts(node: unknown, inherited?: string, out: Drawn[] = [], press?: unknown): Drawn[] {
  if (node == null || typeof node === 'boolean') return out;
  if (typeof node === 'string' || typeof node === 'number') {
    if (String(node).trim()) out.push({ text: String(node), color: inherited, onPress: press });
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => texts(child, inherited, out, press));
    return out;
  }
  const el = node as React.ReactElement<any>;
  const style = [el.props?.style].flat(3).reduce((acc: any, s: any) => ({ ...acc, ...(s || {}) }), {});
  const color = style.color ?? inherited;
  const onPress = el.props?.onPress ?? press;
  if (el.type === 'Text' && typeof el.props.children === 'string' && el.props.children.trim()) {
    out.push({ text: el.props.children, color, onPress });
    return out;
  }
  texts(el.props?.children, color, out, onPress);
  return out;
}

describe('a lyric line drawn by the shared code (Learn and Look Up context cards)', () => {
  const words = [
    entry('une', 'Seen', 'a'),
    entry('se', 'Recognized', 'if'),
    entry('gondole', 'Recalled', 'curls'),
    entry('qui', 'Known', 'that'),
  ];

  it('colors each saved word by its level and the page word as selected', () => {
    const drawn = texts(draw(words));
    const colorOf = (text: string) => drawn.find((d) => d.text === text)?.color;
    expect(colorOf('Une')).toBe(getMasteryLevelColor('Seen'));
    expect(colorOf('se')).toBe(getMasteryLevelColor('Recognized'));
    expect(colorOf('qui')).toBe(getMasteryLevelColor('Known'));
    expect(colorOf('gondole')).toBe(Colors.primary);
  });

  it('shows the meaning and IPA above saved words, and a meaning from the translation above an unsaved one', () => {
    const all = texts(draw(words)).map((d) => d.text);
    expect(all).toEqual(expect.arrayContaining(['a', '/une/', 'if', 'curls', '/gondole/']));
    // feuille isn't saved: its preloaded IPA and the meaning the translation has ("page")
    expect(all).toEqual(expect.arrayContaining(['/fœj/', 'sheet of paper']));
  });

  it('leaves out a meaning hidden above (hideAbove)', () => {
    const hidden = [entry('se', 'Recognized', 'if', { hideAbove: true }), ...words.filter((w) => w.word !== 'se')];
    expect(texts(draw(hidden)).map((d) => d.text)).not.toContain('if');
  });

  it('makes words tappable only when a press handler is given', () => {
    expect(texts(draw(words)).some((d) => d.onPress)).toBe(false);
    const onWordPress = vi.fn();
    const une = texts(draw(words, { onWordPress })).find((d) => d.text === 'Une');
    (une?.onPress as () => void)();
    expect(onWordPress).toHaveBeenCalledWith('Une', 1, undefined);
  });
});

describe('an elided word with an ignored part', () => {
  it("mutes the ignored part (IFS in L'IFS) like the standalone word", () => {
    const ctx = buildLangCtx([], ['French']);
    const drawn = texts(draw([], {
      text: "Voir L'IFS", lineIndex: 0, selectedWord: undefined,
      lookups: { ...({} as any), saved: ctx.findSavedEntry, entry: ctx.findWordEntry, ignored: (w: string) => w.toLowerCase() === 'ifs', listed: () => false, gap: () => undefined, compound: () => null, splits: () => ctx.savedSplitPhrases },
    }));
    expect(drawn.find((d) => d.text === 'IFS')?.color).toBe(Colors.textMuted);
  });
});

describe('fittingMeaning', () => {
  it('picks the saved meaning the translation has when the context one is not in it', () => {
    const auch: WordEntry = {
      id: 'auch', word: 'auch', language: 'German', pronunciation: '', lastLookedUp: 0,
      contexts: [{ context: 'x', definition: 'even' } as WordEntry['contexts'][0], { context: 'y', definition: 'too' } as WordEntry['contexts'][0]],
    };
    expect(fittingMeaning(auch, { definition: 'even' }, 'I think you are, too')).toBe('too');
    expect(fittingMeaning(auch, { definition: 'even' }, 'even now')).toBeNull();
    expect(fittingMeaning(auch, { definition: 'even' }, undefined)).toBeNull();
  });
});

describe('Look Up context cards', () => {
  it('draw their line with the shared code, not a copy of Learn', () => {
    const { readFileSync } = require('fs') as typeof import('fs');
    const { join } = require('path') as typeof import('path');
    const card = readFileSync(join(__dirname, '../src/components/ContextLyricLine.tsx'), 'utf8');
    const learn = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');
    expect(card).toContain('renderLyricLine(');
    expect(learn).toContain('renderLyricLine(');
    expect(card).not.toContain('getMasteryLevelColor');
  });

  it('colors French spaced punctuation like the word before it', () => {
    // fait is only in the known-words list, not saved, so it doesn't group with the ? and » after it
    const ctx = buildLangCtx([], ['French']);
    const drawn = texts(draw([], {
      text: 'Tu as fait ? »',
      selectedWord: undefined,
      lookups: { saved: ctx.findSavedEntry, entry: ctx.findWordEntry, ignored: () => false, listed: (w: string) => w === 'fait', gap: () => undefined, compound: () => null, splits: () => ctx.savedSplitPhrases },
    }));
    const colorOf = (text: string) => drawn.find((d) => d.text === text)?.color;
    expect(colorOf('fait')).toBe(getMasteryLevelColor('Known'));
    expect(colorOf('?')).toBe(getMasteryLevelColor('Known'));
    expect(colorOf('»')).toBe(getMasteryLevelColor('Known'));
  });

  it('colors punctuation after an elided saved word like the word', () => {
    const drawn = texts(draw([entry('t\'aime', 'Recalled', 'you love')], { text: 'Lui dire « je t\'aime »,', selectedWord: undefined }));
    const last = drawn[drawn.length - 1];
    expect(last.text).toContain('»');
    expect(last.color).toBe(getMasteryLevelColor('Recalled'));
  });
});

// LYR-274: in a justified book paragraph the spaces are the parent's gap
describe('justified line', () => {
  it('draws no space tokens', () => {
    const count = (node: any): number => React.Children.toArray(node.props.children).length;
    expect(count(draw([], { inline: true, justifyGap: 5 }))).toBe(5);
    expect(count(draw([], { inline: true }))).toBe(9);
  });

  // LYR-351: a phrase's words are spread like any others, and still show and tap as the phrase
  it('underlines each word of a spread saved phrase and keeps its IPA over the first', () => {
    const phrase = entry('donne de quoi', 'Seen', 'gives enough to');
    const drawn = texts(draw([phrase], { text: 'donne de quoi répondre', inline: true, justifyGap: 5, selectedWord: null }));
    expect(drawn.filter((t) => t.text === '/donne de quoi/')).toHaveLength(1);
    expect(drawn.filter((t) => ['donne', 'de', 'quoi'].includes(t.text))).toHaveLength(3);
  });

  it('joins the underline of a spread saved phrase across its two gaps', () => {
    const bridges = (node: any): any[] => React.Children.toArray(node?.props?.children).flatMap((c: any) => (c.type === PhraseBridge ? [c] : bridges(c)));
    const found = bridges(draw([entry('donne de quoi', 'Seen', 'gives')], { text: 'donne de quoi répondre', inline: true, justifyGap: 5, selectedWord: null }));
    expect(found.map((b) => [b.props.from, b.props.to])).toEqual([[0, 2], [2, 4]]);
  });

  it('measures the gap only between words on the same row', () => {
    reportWordRect(7, 0, { x: 0, y: 0, width: 40, height: 30 });
    reportWordRect(7, 2, { x: 55, y: 0, width: 20, height: 30 });
    reportWordRect(7, 4, { x: 0, y: 40, width: 30, height: 30 });
    expect(bridgeWidth(7, 0, 2)).toBe(15);
    expect(bridgeWidth(7, 2, 4)).toBe(0);
  });

  it('keeps a selected phrase justified', () => {
    const text = 'donne de quoi répondre';
    const pressed: [string, number][] = [];
    const props = { text, inline: true, selectedWord: 'donne de quoi', selectedLineIndex: 0, onWordPress: (w: string, o: number) => pressed.push([w, o]) };
    const items = React.Children.toArray((draw([], { ...props, justifyGap: 5 }) as any).props.children);
    expect(items).toHaveLength(4);
    const drawn = texts(draw([], { ...props, justifyGap: 5 }));
    for (const word of ['donne', 'de', 'quoi']) expect(drawn.find((t) => t.text === word)?.color).toBe(Colors.primary);
    drawn.filter((t) => t.onPress).forEach((t) => t.onPress!());
    expect(pressed).toEqual([['donne de quoi', 1], ['donne de quoi', 1], ['donne de quoi', 1], ['répondre', 1]]);
  });
});

describe('picked and dragged words (LYR-330)', () => {
  const words = [entry('gondole', 'Seen', 'curls')];
  const drawPicked = (text: string, picks = createWordPicks<string>()) => {
    const colors = () => {
      const lit = (node: any): any =>
        Array.isArray(node) ? node.map(lit)
        : !React.isValidElement(node) ? node
        : (node as any).type === PickInk ? lit((node as any).props.draw(picks.isLit((node as any).props.word, (node as any).props.line, (node as any).props.token)))
        : React.cloneElement(node as any, undefined, lit((node as any).props.children));
      return texts(lit(draw(words, { text, selectedWord: null, selectedLineIndex: null, picks }))).filter((t) => t.color === Colors.primary).map((t) => t.text).join('|');
    };
    return { picks, colors };
  };

  it('a picked word lights with the punctuation around and after it, everywhere it is', () => {
    const { picks, colors } = drawPicked('(Gondole) qui se gondole ?');
    expect(colors()).toBe('');
    picks.toggle('gondole', '');
    expect(colors()).toBe('(|Gondole|)|gondole| ?');
    picks.clear();
    expect(colors()).toBe('');
  });

  it('a drag lights the tokens under it, both parts of l’envers with its comma', () => {
    const { picks, colors } = drawPicked("à l'envers, oui");
    picks.drag({ line: 0, from: 2, to: 2 });
    expect(colors()).toBe("l'|envers|,");
    picks.drag({ line: 1, from: 2, to: 2 });
    expect(colors()).toBe('');
    picks.drag(null);
    picks.toggle('envers', '');
    expect(colors()).toBe('envers|,');
  });
});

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
import PickInk, { SaidBand, WordOutline, outlineShape } from '../src/components/PickInk';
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

/** The words a drawn line frames, each with its frame's shape (outlineShape) */
function framed(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => framed(child, out));
  else if (React.isValidElement(node)) {
    const props = node.props as any;
    if (node.type === WordOutline) {
      const shape = outlineShape(props.picks, props.word, props.line, props.token, props.selected);
      if (shape) out.push(props.word + (shape.trim() ? `:${shape.trim()}` : ''));
    } else if (node.type === PickInk) framed(props.draw(false), out);
    else framed(props.children, out);
  }
  return out;
}

describe('a lyric line drawn by the shared code (Learn and Look Up context cards)', () => {
  const words = [
    entry('une', 'Seen', 'a'),
    entry('se', 'Recognized', 'if'),
    entry('gondole', 'Recalled', 'curls'),
    entry('qui', 'Known', 'that'),
  ];

  it('colors each saved word by its level and frames the selected one, which keeps its color', () => {
    const drawn = texts(draw(words));
    const colorOf = (text: string) => drawn.find((d) => d.text === text)?.color;
    expect(colorOf('Une')).toBe(getMasteryLevelColor('Seen'));
    expect(colorOf('se')).toBe(getMasteryLevelColor('Recognized'));
    expect(colorOf('qui')).toBe(getMasteryLevelColor('Known'));
    expect(colorOf('gondole')).toBe(getMasteryLevelColor('Recalled'));
    expect(framed(draw(words))).toEqual(['gondole']);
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
});

describe('picked and dragged words (LYR-330, framed since LYR-463)', () => {
  const words = [entry('gondole', 'Seen', 'curls')];
  const drawPicked = (text: string, picks = createWordPicks<string>()) => ({
    picks,
    frames: () => framed(draw(words, { text, selectedWord: null, selectedLineIndex: null, picks })).join('|'),
  });

  it('frames a picked word everywhere it is', () => {
    const { picks, frames } = drawPicked('(Gondole) qui se gondole ?');
    expect(frames()).toBe('');
    picks.toggle('gondole', '');
    expect(frames()).toBe('gondole|gondole');
    picks.clear();
    expect(frames()).toBe('');
  });

  it('joins the frames of the words a finger drags over', () => {
    const { picks, frames } = drawPicked('se gondole, oui');
    picks.drag({ line: 0, from: 0, to: 4 });
    expect(frames()).toBe('se:after|gondole:before after|oui:before');
    picks.drag({ line: 1, from: 0, to: 4 });
    expect(frames()).toBe('');
    picks.drag(null);
    expect(frames()).toBe('');
  });

  it('keeps punctuation and a footnote mark outside the frame', () => {
    const picks = createWordPicks<string>();
    const edges: string[] = [];
    const walk = (node: any) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (React.isValidElement<any>(node)) {
        if (node.type === WordOutline && node.props.word === 'gondole') edges.push(`${node.props.leading}|${node.props.trailing}`);
        walk((node.props as any).children);
      }
    };
    walk(draw(words, { text: 'se “gondole[10].”', picks }));
    expect(edges).toEqual(['“|[10].”']);
  });

  it('frames only the picked part of an elided word', () => {
    const { picks, frames } = drawPicked("à l'envers, oui");
    picks.toggle('envers', '');
    expect(frames()).toBe('envers');
  });
});

describe('the sentence a voice is reading (LYR-419)', () => {
  it('has a band behind every word, and its spaces, only while it is said', () => {
    const picks = createWordPicks<string>();
    const count = (node: any): number[] => {
      let bands = 0;
      let spaces = 0;
      const walk = (n: any): void => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!React.isValidElement(n)) return;
        const { type, props } = n as any;
        if (type === SaidBand) bands++;
        else if (props.children === ' ' && props.style?.backgroundColor) spaces++;
        walk(props.children);
      };
      walk(node);
      return [bands, spaces];
    };
    expect(count(draw([], { picks, inline: true, said: true }))).toEqual([5, 4]);
    expect(count(draw([], { picks, inline: true }))).toEqual([0, 0]);
  });
});

describe('the frames of an elided word dragged over (LYR-498)', () => {
  it('are open towards each other, so no border stands between the pieces', () => {
    const picks = createWordPicks<string>();
    picks.drag({ line: 0, from: 2, to: 2 });
    expect(outlineShape(picks, "l'", 0, 2, false, 0, 2)).toBe(' after');
    expect(outlineShape(picks, 'essence', 0, 2, false, 1, 2)).toBe('before ');
  });
});

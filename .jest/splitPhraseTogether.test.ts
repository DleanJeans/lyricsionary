import { vi } from 'vitest';
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));
let n = 0;
vi.mock('uuid', () => ({ v4: () => `id${++n}` }));

import { renderLyricLine } from '../src/components/LyricLineWords';
import { buildLangCtx } from '../src/utils/langCtx';
import { pickWordContext } from '../src/utils/meaningDisplay';
import { findSavedWord } from '../src/utils/wordForms';
import { phraseTogether } from '../src/utils/splitGap';
import { useStore } from '../src/store/useStore';
import { flushWrites } from '../src/services/storageWrites';
import type { WordEntry } from '../src/types';

const line = 'Und komm mir vor als bin ich dumm';
const translation = "and feel like I'm being stupid";

const word = (id: string, spelling: string, definition: string | undefined, extra: Partial<WordEntry> = {}): WordEntry => ({
  id, word: spelling, language: 'German', pronunciation: '', lastLookedUp: 0, masteryLevel: 'Seen',
  contexts: definition ? [{ context: line, songId: 's1', definition } as WordEntry['contexts'][0]] : [],
  ...extra,
});

function draw(words: WordEntry[], selectedWord: string | null = null) {
  const ctx = buildLangCtx(words, ['German']);
  return renderLyricLine({
    text: line,
    lineIndex: 0,
    lineLanguages: ['German'],
    wordLanguagesOf: () => ['German'],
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
    fittingMeaning: () => null,
    settings: {
      fontSize: 16, showIpa: true, showIpaBrackets: true, showEmoji: true, showMeaning: true,
      showMasteryLevelColors: true, quietKnownWords: false, highlightNewWords: false, wideWordSpacing: false, annotationGap: 0,
    },
    flagsOn: false,
    selectedWord,
    selectedLineIndex: 0,
    selectedOccurrence: 1,
  });
}

// The texts drawn above each lyric word (meaning, IPA), by the word, in line order
function above(node: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const walk = (el: any) => {
    if (el == null || typeof el !== 'object') return;
    if (Array.isArray(el)) return el.forEach(walk);
    const kids = [el.props?.children].flat(5);
    // A word is a View holding an annotation View and the word's Text
    const annotation = kids.find((k: any) => k?.type === 'View');
    // The word's Text sits in a View of its own, which its selection frame hugs
    const inner = kids.flatMap((k: any) => (k?.type === 'View' && k !== annotation ? [k.props?.children].flat(5) : []));
    const wordText = inner.find((k: any) => k?.type === 'Text' && (k.props?.onPress !== undefined || k.props?.style?.lineHeight));
    if (el.type === 'View' && annotation && wordText) {
      const strings: string[] = [];
      const collect = (x: any) => {
        if (x == null || typeof x === 'boolean') return;
        if (typeof x === 'string') { if (x.trim()) strings.push(x); return; }
        if (Array.isArray(x)) return x.forEach(collect);
        collect(x.props?.children);
      };
      const lyric: string[] = [];
      collect(annotation);
      const collectLyric = (x: any) => {
        if (x == null || typeof x === 'boolean') return;
        if (typeof x === 'string') { if (x.trim()) lyric.push(x.trim()); return; }
        if (Array.isArray(x)) return x.forEach(collectLyric);
        collectLyric(x.props?.children);
      };
      collectLyric(wordText);
      out[lyric.join('')] = strings;
      return;
    }
    walk(el.props?.children);
  };
  walk(node);
  return out;
}

describe('a phrase whose words sit apart (LYR-79)', () => {
  it('is saved with its words together', () => {
    expect(phraseTogether('komm … vor')).toBe('komm vor');
    expect(phraseTogether('give up')).toBe('give up');
  });

  it('finds the phrase saved with its words together before one saved apart', () => {
    const apart = word('a', 'komm … vor', undefined);
    const together = word('t', 'komm vor', 'feel');
    expect(findSavedWord([apart, together], 'komm … vor', 'German')?.id).toBe('t');
    expect(findSavedWord([apart], 'komm … vor', 'German')?.id).toBe('a');
  });

  it('shows the meaning saved with its words together above them, when it was also saved apart', () => {
    // Saved apart by its level button, and again from Look Up with the words together and the meaning "feel"
    const words = [word('a', 'komm … vor', undefined), word('t', 'komm vor', 'feel'), word('k', 'komm', 'come')];
    const shown = above(draw(words, 'komm … vor'));
    expect(shown.komm).toContain('feel');
    expect(shown.vor ?? []).not.toContain('feel');
  });

  it('gives each word one word of a two-word meaning', () => {
    const words = [word('t', 'komm vor', 'feel like', { forms: ['komm … vor'] })];
    const shown = above(draw(words));
    expect(shown.komm).toContain('feel');
    expect(shown.vor).toContain('like');
  });
});

describe('saving a phrase whose words sit apart', () => {
  beforeEach(() => {
    useStore.setState({ words: [], ignoredWords: [], activity: {}, knownLists: {} as any });
  });

  it('saves komm … vor as komm vor with the words apart as a form', async () => {
    await useStore.getState().addOrUpdateWord('komm … vor', 'German', undefined, undefined, 'Seen');
    await flushWrites();
    const [saved] = useStore.getState().words;
    expect(saved.word).toBe('komm vor');
    expect(saved.forms).toEqual(['komm … vor']);
    // Saving it again finds the same word, and Look Up's komm vor is that word
    await useStore.getState().addOrUpdateWord('komm … vor', 'German', undefined, undefined, 'Recognized');
    expect(useStore.getState().words).toHaveLength(1);
    expect(findSavedWord(useStore.getState().words, 'komm vor', 'German')?.id).toBe(saved.id);
    expect(JSON.parse((await AsyncStorage.getItem('@lyricsionary_words'))!)[0].word).toBe('komm vor');
  });

  it('adds the words apart as a form to the phrase already saved with them together', async () => {
    useStore.setState({ words: [word('t', 'komm vor', 'feel')] });
    await useStore.getState().addOrUpdateWord('komm … vor', 'German', undefined, undefined, 'Recognized');
    const words = useStore.getState().words;
    expect(words).toHaveLength(1);
    expect(words[0].forms).toEqual(['komm … vor']);
    expect(words[0].contexts[0].definition).toBe('feel');
  });

  it('saves a picked phrase the same way', async () => {
    await useStore.getState().setPickedWordsSkills([{ word: 'komm … vor', context: { context: line, songId: 's1' } }], 'German', { value: 50 });
    const [saved] = useStore.getState().words;
    expect(saved.word).toBe('komm vor');
    expect(saved.forms).toEqual(['komm … vor']);
  });
});

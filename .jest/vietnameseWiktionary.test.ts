import { vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => import('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setPersistedState } from '../src/hooks/usePersistedState';
import { flushWrites } from '../src/services/storageWrites';
import { pickDefinition } from '../src/utils/definitionHighlight';
import { hasKnownDefinitions, knownLookupTexts, loadKnownLookups, rememberLookup, resetKnownLookupsForTests, unpackLookup } from '../src/utils/knownLookups';
import { currentLearnFrom, LEARN_FROM_KEY, NO_LEARN_FROM, setCurrentLearnFrom, watchLearnFrom, withException } from '../src/utils/learnFrom';
import { meaningsKey, readsVietnamese } from '../src/utils/meaningsWiktionary';
import { findNativeWiktionaryPage, getNativeWiktionaryUrl, showsNativeWiktionary, wiktionaryFlag } from '../src/utils/nativeWiktionary';
import { getFreshPreloadedWord, getPreloadedWord, hasPreloadedIpa, preloadedIpaKey, setPreloadedWord } from '../src/utils/preloadedIpa';
import { parseVietnamesePage } from '../src/utils/vietnameseWiktionaryPage';
import { getWiktionaryDefinitions, onWiktionaryRead, peekWiktionaryDefinitions } from '../src/utils/wiktionary';
import { resetWiktionaryFetchForTests } from '../src/utils/wiktionaryFetch';

const viForEnglish = withException(NO_LEARN_FROM, 'English', 'Vietnamese');

// Cut down from vi.wiktionary.org, 2026-12-27
const h = (level: number, id: string) => `<div class="mw-heading mw-heading${level}"><h${level} id="${id}"><span id="x"></span>${id}</h${level}></div>`;
const LOVE = h(2, 'Tiếng_Anh') + h(3, 'Cách_phát_âm') + '<ul><li>IPA: <span class="IPA">/ˈləv/</span></li></ul>' + h(3, 'Danh_từ') +
  '<ol><li><a href="/wiki/l%C3%B2ng">Lòng</a> yêu, tình thương.\n<dl><dd><i>a mother\'s <b>love</b></i> — tình thương của mẹ</dd></dl></li><li>(Thông tục) Người đáng yêu; vật đáng yêu.</li></ol>' +
  h(4, 'Thành_ngữ') + '<ul><li>to play for love: Chơi vì thích.</li></ul>' +
  h(3, 'Ngoại_động_từ') + '<ol><li>Yêu, thương, yêu mến.</li></ol>' +
  h(4, 'Chia_động_từ') + '<ol><li>Cách chia động từ cổ.</li></ol>' + h(3, 'Tham_khảo') + '<ul><li>Hồ Ngọc Đức</li></ul>';
const LOVED = h(2, 'Tiếng_Anh') + h(3, 'Động_từ') +
  '<ol><li><span class="use-with-mention"><a>Quá khứ</a> và <a>phân từ</a> quá khứ&#32;của&#32;<span class="mention"><a href="/wiki/love" title="love">love</a></span></span></li></ol>' +
  h(3, 'Tính_từ') + '<ol><li><a>Thân</a> ái; <a>yêu quý</a>.</li></ol>';
const LOVES = h(2, 'Tiếng_Anh') + h(3, 'Động_từ') +
  '<ol><li><a>Động từ</a> chia ở <a>ngôi thứ ba</a> <a>số ít</a>&#32;của&#32;<a href="/wiki/love">love</a></li></ol>';
const WENT = h(2, 'Tiếng_Anh') + h(3, 'Động_từ') + '<ol><li>động từ quá khứ của <a>go</a>.</li></ol>';
const GO = h(2, 'Tiếng_Việt') + h(3, 'Động_từ') + '<ol><li>Vietnamese word</li></ol>' + h(2, 'Tiếng_Anh') + h(3, 'Nội_động_từ') + '<ol><li>Đi, đi đến, đi tới.</li></ol>';

const viPages: Record<string, string> = { love: LOVE, loved: LOVED, loves: LOVES, went: WENT, go: GO };
const formOf = (lemma: string) => `<span class="form-of-definition">third-person singular of <span class="form-of-definition-link"><i class="mention"><a title="${lemma}">${lemma}</a></i></span></span>`;
const enDefinitions: Record<string, string> = { love: 'strong affection', goes: formOf('go'), gizmo: 'gadget' };
const texts = (list: { text: string }[] | null | undefined) => list?.map((d) => d.text);

function mockWiktionary({ viDown = false } = {}) {
  const fetch = vi.fn(async (url: string) => {
    const { hostname, pathname, searchParams } = new URL(url);
    const json = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body });
    if (hostname === 'vi.wiktionary.org') {
      if (viDown) return json({}, 500);
      const title = (searchParams.get('page') ?? searchParams.get('titles'))!;
      if (searchParams.get('action') === 'query') return json({ query: { pages: [title in viPages ? { title } : { title, missing: true }] } });
      return title in viPages ? json({ parse: { text: viPages[title] } }) : json({ error: { code: 'missingtitle' } });
    }
    if (pathname.startsWith('/api/rest_v1')) {
      const found = enDefinitions[decodeURIComponent(pathname.split('/').pop()!)];
      return found ? json({ en: [{ partOfSpeech: 'Verb', language: 'English', definitions: [{ definition: found }] }] }) : json(null, 404);
    }
    return json({ query: { pages: [{ title: searchParams.get('titles') }] }, parse: { text: h(2, 'English') } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

beforeEach(() => {
  resetWiktionaryFetchForTests();
  setCurrentLearnFrom(viForEnglish);
});
afterEach(() => {
  setCurrentLearnFrom(NO_LEARN_FROM);
  vi.unstubAllGlobals();
});

// LYR-539
describe('a page of Vietnamese Wiktionary', () => {
  it('gives short meanings by part of speech, without examples, idioms, labels or conjugation notes', () => {
    expect(parseVietnamesePage(LOVE, ['Tiếng_Anh'])?.glosses).toEqual([
      ['lòng yêu', 'tình thương', 'người đáng yêu', 'vật đáng yêu'].map((text) => ({ partOfSpeech: 'Noun', text })),
      ['yêu', 'thương', 'yêu mến'].map((text) => ({ partOfSpeech: 'Verb', text })),
    ]);
  });
  it('tells the word a form is of, and reads only its language', () => {
    expect(parseVietnamesePage(LOVED, ['Tiếng_Anh'])?.lemmas).toEqual([{ word: 'love', partOfSpeech: 'Verb' }]);
    expect(parseVietnamesePage(LOVES, ['Tiếng_Anh'])).toEqual({ glosses: [], definitions: [], lemmas: [{ word: 'love', partOfSpeech: 'Verb' }] });
    expect(parseVietnamesePage(WENT, ['Tiếng_Anh'])?.lemmas).toEqual([{ word: 'go', partOfSpeech: 'Verb' }]);
    expect(texts(parseVietnamesePage(GO, ['Tiếng_Anh'])?.glosses[0])).toEqual(['đi', 'đi đến', 'đi tới']);
    expect(parseVietnamesePage(LOVE, ['Tiếng_Pháp'])).toBeUndefined();
  });
});

describe('meanings of a language learned from Vietnamese', () => {
  it('is only read there for the languages set so', () => {
    expect(readsVietnamese('en')).toBe(true);
    expect(readsVietnamese('German')).toBe(false);
    expect(readsVietnamese('Vietnamese', { default: 'Vietnamese', except: [] })).toBe(false);
    expect(readsVietnamese('English', withException(NO_LEARN_FROM, 'English', 'French'))).toBe(false);
  });

  it('come from Vietnamese Wiktionary, a form taking its base word\'s', async () => {
    mockWiktionary();
    expect(texts(await getWiktionaryDefinitions('Love', 'English'))).toContain('yêu');
    expect(texts(await getWiktionaryDefinitions('loves', 'English'))?.[0]).toBe('yêu');
    expect(texts(await getWiktionaryDefinitions('went', 'English'))).toEqual(['đi', 'đi đến', 'đi tới']);
    // No page there: English Wiktionary knows it's a form of go
    expect(texts(await getWiktionaryDefinitions('goes', 'English'))).toEqual(['đi', 'đi đến', 'đi tới']);
  });

  it('are the English ones for a word it doesn\'t have, but not when it can\'t be read', async () => {
    mockWiktionary();
    expect(texts(await getWiktionaryDefinitions('gizmo', 'English'))).toEqual(['gadget']);
    mockWiktionary({ viDown: true });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await getWiktionaryDefinitions('Gizmo', 'English')).toBeNull();
    warn.mockRestore();
  });

  it('stay apart from the English ones', async () => {
    mockWiktionary();
    await getWiktionaryDefinitions('love', 'English');
    setCurrentLearnFrom(NO_LEARN_FROM);
    expect(peekWiktionaryDefinitions('love', 'English')).toBeUndefined();
    expect(texts(await getWiktionaryDefinitions('love', 'English'))).toEqual(['strong affection']);
    setCurrentLearnFrom(viForEnglish);
    expect(texts(peekWiktionaryDefinitions('love', 'en'))).toContain('yêu');
  });

  it('stay apart when kept and synced', async () => {
    const mock = mockWiktionary();
    resetKnownLookupsForTests();
    const stop = onWiktionaryRead(({ word, language, readAs = language, definitions }) => rememberLookup({ word, language: readAs, definitions }));
    await getWiktionaryDefinitions('LOVE', 'English');
    stop();
    rememberLookup({ word: 'hug', language: meaningsKey('English'), definitions: [{ partOfSpeech: 'Verb', text: 'ôm' }] });
    rememberLookup({ word: 'hug', language: 'English', definitions: [{ partOfSpeech: 'Verb', text: 'embrace' }] });
    expect(knownLookupTexts().map((t) => unpackLookup(t.data)!.language).sort()).toEqual(['english', 'english<vi', 'english<vi']);
    await flushWrites();
    resetKnownLookupsForTests();
    mock.mockClear();
    await loadKnownLookups();
    expect(hasKnownDefinitions('en', 'hug')).toBe(true);
    expect(texts(await getWiktionaryDefinitions('hug', 'English'))).toEqual(['ôm']);
    setCurrentLearnFrom(NO_LEARN_FROM);
    expect(texts(await getWiktionaryDefinitions('hug', 'English'))).toEqual(['embrace']);
    expect(mock).not.toHaveBeenCalled();
  });

  it('are looked up again for Learn\'s unsaved words once the setting changes, their IPA staying', () => {
    const key = preloadedIpaKey('English', 'kiss');
    setCurrentLearnFrom(NO_LEARN_FROM);
    setPreloadedWord(key, { ipa: '/kɪs/', definition: 'peck', definitions: [{ partOfSpeech: 'Noun', text: 'peck' }], language: 'English', readAs: meaningsKey('English') });
    expect(hasPreloadedIpa(key)).toBe(true);
    setCurrentLearnFrom(viForEnglish);
    expect(hasPreloadedIpa(key)).toBe(false);
    expect(getFreshPreloadedWord('English', 'kiss')).toBeUndefined();
    expect(getPreloadedWord('English', 'kiss')).toEqual({ ipa: '/kɪs/', language: 'English' });
    setPreloadedWord(key, { ipa: '/kɪs/', definition: 'hôn', language: 'English', readAs: meaningsKey('English') });
    expect(getFreshPreloadedWord('English', 'kiss')?.definition).toBe('hôn');
  });
});

it('a noun made of a verb is found in a translation that has the verb', () => {
  const nouns = ['cuộc chạy đua', 'sự chạy', 'sự vận hành'].map((text) => ({ partOfSpeech: 'Noun', text }));
  expect(pickDefinition(nouns, 'Trẻ em thích chạy')).toBe('chạy');
  expect(pickDefinition(nouns, 'Trẻ em thích ngủ')).toBeNull();
});

describe('the Word Editor\'s page', () => {
  it('is Vietnamese Wiktionary\'s at the language\'s heading, with a flag to the English one', async () => {
    mockWiktionary();
    const url = `https://vi.m.wiktionary.org/wiki/love?minervanightmode=1#Tiếng_Anh`;
    expect(await findNativeWiktionaryPage('love', 'English')).toBe(url);
    expect(await getNativeWiktionaryUrl('Love', 'English')).toBe(url);
    expect(await findNativeWiktionaryPage('gizmo', 'English')).toBeNull();
    expect(showsNativeWiktionary(url, 'English')).toBe(true);
    expect(wiktionaryFlag('English', true)).toBe('🇬🇧');
    expect(wiktionaryFlag('English', false)).toBe('🇻🇳');
    expect(wiktionaryFlag('French', false)).toBe('🇫🇷');
  });
});

it('the setting is read before the app opens and follows changes', async () => {
  setCurrentLearnFrom(NO_LEARN_FROM);
  await AsyncStorage.setItem(LEARN_FROM_KEY, JSON.stringify(viForEnglish));
  await watchLearnFrom();
  expect(currentLearnFrom()).toEqual(viForEnglish);
  void setPersistedState(LEARN_FROM_KEY, { except: [] });
  expect(currentLearnFrom()).toEqual({ except: [] });
});

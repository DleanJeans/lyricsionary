import { afterEach, describe, expect, it, vi } from 'vitest';
import { addPersonPrefix, addPronoun, getPersonForm, getPronounCompound, getWiktionaryDefinitions } from '../src/utils/wiktionary';

const link = (t: string) => `<a rel="mw:WikiLink" href="./${t}#Italian" title="${t}">${t}</a>`;
// Definitions as in Wiktionary's amati and scoprirti pages
const AMATI = `compound of ${link('ama')}, the <a href="./Appendix:Glossary#second_person">second-person</a> <a href="./Appendix:Glossary#singular_number">singular</a> <a href="./Appendix:Glossary#imperative">imperative</a> form of ${link('amare')}, with ${link('ti')}`;
const SCOPRIRTI = `compound of the infinitive ${link('scoprire')} with ${link('ti')}`;

const page = (partOfSpeech: string, ...definitions: string[]) => ({
  it: [{ partOfSpeech, language: 'Italian', definitions: definitions.map((definition) => ({ definition })) }],
});

describe('getPronounCompound', () => {
  it('reads the verb behind an imperative', () => {
    expect(getPronounCompound(AMATI)).toEqual({ lemma: 'amare', pronoun: 'yourself', gloss: undefined });
  });
  it('reads an infinitive', () => {
    expect(getPronounCompound(SCOPRIRTI)).toEqual({ lemma: 'scoprire', pronoun: 'yourself', gloss: undefined });
  });
  it('maps the other clitics and ignores unknown ones', () => {
    expect(getPronounCompound('compound of the infinitive scoprire with mi')?.pronoun).toBe('me');
    expect(getPronounCompound('compound of the infinitive scoprire with lo')).toBeUndefined();
    expect(getPronounCompound('a compound of two things')).toBeUndefined();
  });
});

describe('addPronoun', () => {
  it('adds it after the meaning once', () => {
    expect(addPronoun('love', 'yourself')).toBe('love yourself');
    expect(addPronoun('to love yourself', 'yourself')).toBe('to love yourself');
  });
});

describe('Italian -ti compounds', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (pages: Record<string, unknown>) =>
    vi.stubGlobal('fetch', async (url: string) => {
      const data = pages[decodeURIComponent(url.split('/').pop()!)];
      return data ? { status: 200, ok: true, json: async () => data } : { status: 404, ok: false };
    });

  it('suggests the verb meanings with yourself for amati', async () => {
    stub({
      amati: page('Verb', AMATI),
      amare: page('Verb', 'to <a title="love">love</a>', 'to <a title="like">like</a>'),
    });
    const result = await getWiktionaryDefinitions('amati', 'Italian');
    expect(result?.map((d) => d.text)).toEqual(['love yourself', 'like yourself']);
  });

  it('suggests the verb meanings with yourself for scoprirti, not the raw sentence', async () => {
    stub({
      scoprirti: page('Verb', SCOPRIRTI),
      scoprire: page('Verb', 'to <a title="discover">discover</a>', 'to <a title="uncover">uncover</a>'),
    });
    const result = await getWiktionaryDefinitions('scoprirti', 'Italian');
    expect(result?.map((d) => d.text)).toEqual(['discover yourself', 'uncover yourself']);
  });
});

describe('Italian -mi imperatives', () => {
  afterEach(() => vi.unstubAllGlobals());
  // Definitions as in Wiktionary's dammi and dimmi pages
  const compound = (short: string, verb: string, gloss = '') =>
    `compound of ${link(short)}, the <a href="./Appendix:Glossary#second_person">second-person</a> singular imperative form of ${link(verb)}, with ${link('mi')}${gloss}`;

  it('suggests "give me" for dammi, not "compound of da\'"', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const title = decodeURIComponent(url.split('/').pop()!);
      const data = title === 'dammi' ? page('Verb', compound("da'", 'dare', '  (“give me”)')) : title === 'dare' ? page('Verb', 'to <a title="give">give</a>', 'to <a title="hand">hand</a>') : null;
      return data ? { status: 200, ok: true, json: async () => data } : { status: 404, ok: false };
    });
    const result = await getWiktionaryDefinitions('dammi', 'Italian');
    expect(result?.map((d) => d.text)).toEqual(['give me', 'hand me']);
  });

  it('suggests "call me" for chiamami', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const title = decodeURIComponent(url.split('/').pop()!);
      const data = title === 'chiamami' ? page('Verb', compound('chiama', 'chiamare')) : title === 'chiamare' ? page('Verb', 'to <a title="call">call</a>', 'to <a title="name">name</a>') : null;
      return data ? { status: 200, ok: true, json: async () => data } : { status: 404, ok: false };
    });
    const result = await getWiktionaryDefinitions('chiamami', 'Italian');
    expect(result?.map((d) => d.text)).toEqual(['call me', 'name me']);
  });

  // Definitions as in Wiktionary's chiami page
  it('suggests "you call" and "call" for chiami', async () => {
    const form = (text: string) => `<span class="form-of-definition use-with-mention">${text}</span>`;
    const inflection = `<span class="form-of-definition use-with-mention">inflection of <span class="form-of-definition-link">${link('chiamare')}</span>:</span><ol><li>${form('<a href="./Appendix:Glossary#second_person">second-person</a> singular present indicative')}</li><li>${form('third-person singular imperative')}</li></ol>`;
    vi.stubGlobal('fetch', async (url: string) => {
      const title = decodeURIComponent(url.split('/').pop()!);
      const data = title === 'chiami' ? page('Verb', inflection, form('second-person singular present indicative')) : title === 'chiamare' ? page('Verb', 'to <a title="call">call</a>', 'to <a title="name">name</a>') : null;
      return data ? { status: 200, ok: true, json: async () => data } : { status: 404, ok: false };
    });
    const result = await getWiktionaryDefinitions('chiami', 'Italian');
    expect(result?.map((d) => d.text)).toEqual(['you call', 'call', 'name']);
  });

  it('reads a definition without a quoted meaning', () => {
    expect(getPronounCompound(compound("di'", 'dire'))).toEqual({ lemma: 'dire', pronoun: 'me', gloss: undefined });
  });
});

describe('Italian person forms', () => {
  afterEach(() => vi.unstubAllGlobals());
  const CAMBIERAI = `<a href="./Appendix:Glossary#second_person">second-person</a> <a href="./Appendix:Glossary#singular_number">singular</a> <a href="./Appendix:Glossary#future_tense">future</a> of ${link('cambiare')}`;

  it('reads the person, tense and verb', () => {
    expect(getPersonForm(CAMBIERAI)).toEqual({ lemma: 'cambiare', prefix: 'you will' });
    expect(getPersonForm('first-person singular present of cambiare')).toEqual({ lemma: 'cambiare', prefix: 'I' });
    expect(getPersonForm('third-person singular future of cambiare')).toBeUndefined();
    expect(getPersonForm('second-person singular imperfect of cambiare')).toBeUndefined();
  });
  it('puts the pronoun in front and drops "to"', () => {
    expect(addPersonPrefix('to change', 'you will')).toBe('you will change');
  });
  it('suggests "you will change" for cambierai', async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      const title = decodeURIComponent(url.split('/').pop()!);
      const data = title === 'cambierai' ? page('Verb', CAMBIERAI) : title === 'cambiare' ? page('Verb', 'to <a title="change">change</a>', 'to <a title="exchange">exchange</a>') : null;
      return data ? { status: 200, ok: true, json: async () => data } : { status: 404, ok: false };
    });
    const result = await getWiktionaryDefinitions('cambierai', 'Italian');
    expect(result?.map((d) => d.text)).toEqual(['you will change', 'you will exchange']);
  });
});

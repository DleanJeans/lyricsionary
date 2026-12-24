import { afterEach, describe, expect, it, vi } from 'vitest';
import { addPersonPrefix, addReflexive, getPersonForm, getReflexiveCompound, getWiktionaryDefinitions } from '../src/utils/wiktionary';

const link = (t: string) => `<a rel="mw:WikiLink" href="./${t}#Italian" title="${t}">${t}</a>`;
// Definitions as in Wiktionary's amati and scoprirti pages
const AMATI = `compound of ${link('ama')}, the <a href="./Appendix:Glossary#second_person">second-person</a> <a href="./Appendix:Glossary#singular_number">singular</a> <a href="./Appendix:Glossary#imperative">imperative</a> form of ${link('amare')}, with ${link('ti')}`;
const SCOPRIRTI = `compound of the infinitive ${link('scoprire')} with ${link('ti')}`;

const page = (partOfSpeech: string, ...definitions: string[]) => ({
  it: [{ partOfSpeech, language: 'Italian', definitions: definitions.map((definition) => ({ definition })) }],
});

describe('getReflexiveCompound', () => {
  it('reads the verb behind an imperative', () => {
    expect(getReflexiveCompound(AMATI)).toEqual({ lemma: 'amare', reflexive: 'yourself' });
  });
  it('reads an infinitive', () => {
    expect(getReflexiveCompound(SCOPRIRTI)).toEqual({ lemma: 'scoprire', reflexive: 'yourself' });
  });
  it('maps the other clitics and ignores unknown ones', () => {
    expect(getReflexiveCompound('compound of the infinitive scoprire with mi')?.reflexive).toBe('myself');
    expect(getReflexiveCompound('compound of the infinitive scoprire with lo')).toBeUndefined();
    expect(getReflexiveCompound('a compound of two things')).toBeUndefined();
  });
});

describe('addReflexive', () => {
  it('adds it after the meaning once', () => {
    expect(addReflexive('love', 'yourself')).toBe('love yourself');
    expect(addReflexive('to love yourself', 'yourself')).toBe('to love yourself');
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

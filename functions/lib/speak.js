'use strict';
// Word audio (LYR-649): one clip per word and language, spoken once by Google Cloud Text-to-Speech, saved, and
// given to everyone who asks after. Kept free of Firebase so the unit tests can run it (.jest/cloudVoiceServer.test.ts)
const { createHash } = require('node:crypto');

/** Words and short phrases only: a longer text is left to the device's voice */
const MAX_CHARS = 100;
/** Under the 4 million free characters a month that Standard and WaveNet each have, so a bill can't come */
const MONTHLY_LIMIT = 3_500_000;

// The app's codes that Google calls something else, and the accent where a language has several
const GOOGLE_CODES = { 'zh': 'cmn-CN', 'zh-cn': 'cmn-CN', 'zh-hk': 'yue-HK', 'yue': 'yue-HK', 'ar': 'ar-XA', 'no': 'nb-NO', 'tl': 'fil-PH' };
const ACCENTS = { en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', it: 'it-IT', pt: 'pt-PT', nl: 'nl-NL' };
// Only the two kinds with the large free allowance, best first
const KINDS = ['-Wavenet-', '-Standard-'];

/** The voice for a language among Google's, or undefined when it has none of the cheap kinds */
function pickVoice(voices, lang) {
  const want = GOOGLE_CODES[lang.toLowerCase()] ?? lang;
  const base = want.toLowerCase().split('-')[0];
  const preferred = (want.includes('-') ? want : ACCENTS[base] ?? `${base}-${base}`).toLowerCase();
  const codeOf = (v) => (v.languageCodes?.[0] ?? '').toLowerCase();
  const usable = voices
    .filter((v) => codeOf(v).split('-')[0] === base && KINDS.some((kind) => v.name.includes(kind)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const accent = usable.filter((v) => codeOf(v) === preferred);
  const pool = accent.length ? accent : usable;
  for (const kind of KINDS) {
    const voice = pool.find((v) => v.name.includes(kind));
    if (voice) return { name: voice.name, languageCode: voice.languageCodes[0] };
  }
  return undefined;
}

/** The text and language asked for, tidied; undefined when it isn't a word or short phrase */
function readRequest(query) {
  const { text, lang } = query ?? {};
  if (typeof text !== 'string' || typeof lang !== 'string' || !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(lang)) return undefined;
  const clean = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!clean || [...clean].length > MAX_CHARS) return undefined;
  return { text: clean, lang };
}

const clipPath = ({ text, lang }) => `tts/v1/${lang.toLowerCase()}/${createHash('sha256').update(text).digest('hex')}.mp3`;

/** Google bills by the month in Pacific time */
const monthOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' }).format(date);

/**
 * clips: load(path) and save(path, mp3). reserve(month, characters, limit): counts them, false when over.
 * listVoices() and synthesize(text, voice): Google's. Returns { status, audio? }
 */
function createSpeak({ clips, reserve, listVoices, synthesize, now = () => new Date(), limit = MONTHLY_LIMIT }) {
  let voices;
  return async function speak(query) {
    const asked = readRequest(query);
    if (!asked) return { status: 400 };
    const path = clipPath(asked);
    const saved = await clips.load(path);
    if (saved) return { status: 200, audio: saved };
    voices ??= listVoices().catch((error) => {
      voices = undefined;
      throw error;
    });
    const voice = pickVoice(await voices, asked.lang);
    if (!voice) return { status: 404 };
    // Counted before it's spoken, so requests arriving together can't pass the limit between them
    if (!(await reserve(monthOf(now()), [...asked.text].length, limit))) return { status: 429 };
    const audio = await synthesize(asked.text, voice);
    await clips.save(path, audio);
    return { status: 200, audio };
  };
}

module.exports = { MAX_CHARS, MONTHLY_LIMIT, pickVoice, readRequest, clipPath, monthOf, createSpeak };

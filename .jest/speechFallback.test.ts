import { canSpeakWith, isSpeechUrl, parseSpeechUrl, SPEECH_LABEL, speechLang, speechUrl, voiceFor, withSpeechFallback } from '../src/utils/speechFallback';

const recording = { title: 'De-Liebe.ogg', url: 'https://upload.wikimedia.org/De-Liebe.ogg', label: 'Germany' };

describe('speechLang', () => {
  it('takes a language name or code', () => {
    expect(speechLang('German')).toBe('de');
    expect(speechLang('de')).toBe('de');
    expect(speechLang('pt_BR')).toBe('pt');
  });
  it('picks Mandarin for Chinese and the Hong Kong voice for Cantonese', () => {
    expect(speechLang('Chinese')).toBe('zh-CN');
    expect(speechLang('Cantonese')).toBe('zh-HK');
  });
});

describe('speech URLs', () => {
  it('round-trips a phrase with spaces, colons and accents', () => {
    const url = speechUrl(' hört auf: ça ', 'German');
    expect(isSpeechUrl(url)).toBe(true);
    expect(parseSpeechUrl(url)).toEqual({ lang: 'de', text: 'hört auf: ça' });
  });
  it('leaves recordings alone', () => {
    expect(isSpeechUrl(recording.url)).toBe(false);
    expect(parseSpeechUrl(recording.url)).toBeNull();
    expect(parseSpeechUrl('speech:de:')).toBeNull();
  });
});

describe('voiceFor', () => {
  const voices = [
    { language: 'en-US', identifier: 'en' },
    { language: 'de-AT', identifier: 'at' },
    { language: 'de-DE', identifier: 'de' },
    { language: 'zh-TW', identifier: 'tw' },
    { language: 'zh_HK', identifier: 'hk' },
  ];
  it('prefers the exact tag, then the same language', () => {
    expect(voiceFor(voices, 'de-DE')?.identifier).toBe('de');
    expect(voiceFor(voices, 'de')?.identifier).toBe('at');
    expect(voiceFor(voices, 'fr')).toBeUndefined();
  });
  it("doesn't swap Mandarin and Cantonese voices", () => {
    expect(voiceFor(voices, 'zh-CN')?.identifier).toBe('tw');
    expect(voiceFor(voices, 'zh-HK')?.identifier).toBe('hk');
    expect(voiceFor([{ language: 'zh-HK' }], 'zh-CN')).toBeUndefined();
    expect(voiceFor([{ language: 'zh-CN' }], 'zh-HK')).toBeUndefined();
    expect(voiceFor([{ language: 'yue-HK' }], 'zh-HK')).toBeDefined();
  });
  it('reads browser voices (lang)', () => {
    expect(voiceFor([{ lang: 'ja-JP' }], 'ja')).toEqual({ lang: 'ja-JP' });
  });
});

describe('canSpeakWith', () => {
  it('needs a voice for the language', () => {
    expect(canSpeakWith([{ language: 'en-US' }], 'de')).toBe(false);
    expect(canSpeakWith([{ language: 'de-DE' }], 'de')).toBe(true);
  });
  it('gives it a try when the engine lists no voices', () => {
    expect(canSpeakWith([], 'de')).toBe(true);
  });
});

describe('withSpeechFallback', () => {
  it('keeps the recordings when there are some', () => {
    const audio = [recording];
    expect(withSpeechFallback(audio, 'Liebe', 'German', true)).toBe(audio);
  });
  it('adds one voice item when there are none', () => {
    expect(withSpeechFallback([], 'ich liebe dich', 'German', true)).toEqual([
      { title: '', url: 'speech:de:ich%20liebe%20dich', label: SPEECH_LABEL },
    ]);
  });
  it('adds nothing without a voice, a word or a language', () => {
    expect(withSpeechFallback([], 'Liebe', 'German', false)).toEqual([]);
    expect(withSpeechFallback([], '  ', 'German', true)).toEqual([]);
    expect(withSpeechFallback([], undefined, 'German', true)).toEqual([]);
    expect(withSpeechFallback([], 'Liebe', undefined, true)).toEqual([]);
  });
});

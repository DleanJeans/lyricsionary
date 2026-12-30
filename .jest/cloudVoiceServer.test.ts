import { createSpeak, monthOf, pickVoice, readRequest } from '../functions/lib/speak.js';

const voice = (name: string) => ({ name, languageCodes: [name.split('-').slice(0, 2).join('-')] });
const VOICES = ['pt-BR-Wavenet-A', 'pt-PT-Standard-A', 'pt-PT-Wavenet-B', 'pt-PT-Chirp3-HD-A', 'cmn-CN-Wavenet-A', 'yue-HK-Standard-A', 'sv-SE-Standard-A', 'sw-KE-Chirp3-HD-A'].map(voice);

function server(limit = 100) {
  const saved = new Map<string, Buffer>();
  const spoken: string[] = [];
  let used = 0;
  const speak = createSpeak({
    clips: { load: async (path: string) => saved.get(path), save: async (path: string, audio: Buffer) => void saved.set(path, audio) },
    reserve: async (_month: string, characters: number, max: number) => (used + characters > max ? false : ((used += characters), true)),
    listVoices: async () => VOICES,
    synthesize: async (text: string, chosen: { name: string }) => {
      spoken.push(`${chosen.name}:${text}`);
      return Buffer.from(text);
    },
    limit,
  });
  return { speak, spoken, used: () => used };
}

describe('the word-audio server', () => {
  it('picks a WaveNet voice of the accent, then Standard, never a dearer kind', () => {
    expect(pickVoice(VOICES, 'pt')?.name).toBe('pt-PT-Wavenet-B');
    expect(pickVoice(VOICES, 'zh-CN')?.name).toBe('cmn-CN-Wavenet-A');
    expect(pickVoice(VOICES, 'zh-HK')?.name).toBe('yue-HK-Standard-A');
    expect(pickVoice(VOICES, 'sv')?.name).toBe('sv-SE-Standard-A');
    expect(pickVoice(VOICES, 'sw')).toBeUndefined();
  });

  it('speaks a word once and gives the saved clip after', async () => {
    const { speak, spoken, used } = server();
    expect((await speak({ text: 'pra', lang: 'pt' })).status).toBe(200);
    expect((await speak({ text: ' pra ', lang: 'pt' })).audio?.toString()).toBe('pra');
    expect(spoken).toEqual(['pt-PT-Wavenet-B:pra']);
    expect(used()).toBe(3);
  });

  it('stops at the monthly limit but still serves saved clips', async () => {
    const { speak, spoken } = server(5);
    await speak({ text: 'casa', lang: 'pt' });
    expect((await speak({ text: 'gato', lang: 'pt' })).status).toBe(429);
    expect((await speak({ text: 'casa', lang: 'pt' })).status).toBe(200);
    expect(spoken).toHaveLength(1);
  });

  it('turns down what is not a word or has no voice', async () => {
    const { speak, spoken } = server();
    expect((await speak({ text: 'a'.repeat(101), lang: 'pt' })).status).toBe(400);
    expect((await speak({ text: ['a', 'b'], lang: 'pt' })).status).toBe(400);
    expect((await speak({ text: 'a', lang: '../x' })).status).toBe(400);
    expect((await speak({ text: 'a', lang: 'sw' })).status).toBe(404);
    expect(spoken).toEqual([]);
    expect(readRequest({ text: 'a  b', lang: 'zh-CN' })).toEqual({ text: 'a b', lang: 'zh-CN' });
    expect(monthOf(new Date('2027-01-01T03:00:00Z'))).toBe('2026-12');
  });
});

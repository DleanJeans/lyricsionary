import { CLOUD_VOICE_URL, cloudClipPlayed, cloudClipUrl, isCloudClipUrl, resetCloudVoice, RETRY_MS } from '../src/services/cloudVoice';

describe('the server voice clip', () => {
  beforeEach(() => resetCloudVoice());

  it('is asked for by language and word', () => {
    const url = cloudClipUrl('  guten   Tag ', 'de', 0)!;
    expect(url).toBe(`${CLOUD_VOICE_URL}?lang=de&text=guten%20Tag`);
    expect(isCloudClipUrl(url)).toBe(true);
    expect(isCloudClipUrl('https://upload.wikimedia.org/a.mp3')).toBe(false);
  });

  it('leaves long texts to the device', () => {
    expect(cloudClipUrl('a'.repeat(101), 'de', 0)).toBeUndefined();
    expect(cloudClipUrl('  ', 'de', 0)).toBeUndefined();
  });

  it('is not asked for again soon after failing', () => {
    const url = cloudClipUrl('pra', 'pt', 0)!;
    cloudClipPlayed(url, false, 0);
    expect(cloudClipUrl('pra', 'pt', 1)).toBeUndefined();
    expect(cloudClipUrl('casa', 'pt', 1)).toBeDefined();
    expect(cloudClipUrl('pra', 'pt', RETRY_MS)).toBe(url);
  });

  it('pauses after three failures in a row, not three with a success between', () => {
    const fail = (word: string) => cloudClipPlayed(cloudClipUrl(word, 'pt', 0)!, false, 0);
    fail('a');
    fail('b');
    cloudClipPlayed(cloudClipUrl('c', 'pt', 0)!, true, 0);
    fail('d');
    fail('e');
    expect(cloudClipUrl('f', 'pt', 1)).toBeDefined();
    fail('f');
    expect(cloudClipUrl('g', 'pt', 1)).toBeUndefined();
    expect(cloudClipUrl('g', 'pt', RETRY_MS)).toBeDefined();
  });
});

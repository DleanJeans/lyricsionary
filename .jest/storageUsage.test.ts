import { formatBytes, storageUsage, utf8Bytes } from '../src/utils/storageUsage';

describe('Storage usage', () => {
  it('counts UTF-8 bytes, including accents and emoji', () => {
    expect(utf8Bytes('abc')).toBe(3);
    expect(utf8Bytes('ü')).toBe(2);
    expect(utf8Bytes('夜')).toBe(3);
    expect(utf8Bytes('🎵')).toBe(4);
  });

  it('groups keys by kind, largest first, settings and caches apart', () => {
    const { total, groups } = storageUsage([
      ['@lyricsionary_songs', 'x'.repeat(1000)],
      ['@lyricsionary_words', 'x'.repeat(500)],
      ['@lyricsionary_known_lists', 'x'.repeat(10)],
      ['@lyricsionary_vocab_results', 'x'.repeat(10)],
      ['@lyricsionary_synced_lyrics', 'x'.repeat(50)],
      ['@lyricsionary_learn_settings', 'x'.repeat(5)],
      ['@lyricsionary_empty', null],
      ['firebase:other', 'x'.repeat(9999)],
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Songs', 'Words', 'Cache', 'Known words', 'Settings and other']);
    expect(groups.find((g) => g.label === 'Known words')!.bytes).toBe('@lyricsionary_known_lists'.length + 10 + '@lyricsionary_vocab_results'.length + 10);
    expect(total).toBe(groups.reduce((s, g) => s + g.bytes, 0));
  });

  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(830 * 1024)).toBe('830 KB');
    expect(formatBytes(12.4 * 1024 * 1024)).toBe('12.4 MB');
  });
});

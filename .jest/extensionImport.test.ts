import { EXTENSION_DOWNLOADS } from '../src/constants/extension';
import { editorParamsFromImport, importFromMessage, keepsFormLanguages, namesForImport, songFromPageTitle, versionForImport } from '../src/utils/extensionImport';

declare const require: (path: string) => any;
const build = require('../scripts/build-extension.js');

describe('songFromPageTitle', () => {
  it('reads Genius titles', () => {
    expect(
      songFromPageTitle(
        '鈴木雅之 (Masayuki Suzuki) – DADDY ! DADDY ! DO ! Lyrics | Genius Lyrics',
        'https://genius.com/x',
      ),
    ).toEqual({
      songName: 'DADDY ! DADDY ! DO !',
      artistName: '鈴木雅之 (Masayuki Suzuki)',
    });
  });
  it('reads LyricsTranslate titles', () => {
    expect(
      songFromPageTitle('Rammstein - Sonne lyrics + English translation', 'https://lyricstranslate.com/en/sonne'),
    ).toEqual({
      songName: 'Sonne',
      artistName: 'Rammstein',
    });
  });
  it('puts the song first on Letras', () => {
    expect(
      songFromPageTitle(
        'Despacito (tradução) - Luis Fonsi - LETRAS.MUS.BR',
        'https://www.letras.mus.br/luis-fonsi/despacito/traducao.html',
      ),
    ).toEqual({
      songName: 'Despacito',
      artistName: 'Luis Fonsi',
    });
  });
  it('reads "Song Lyrics by Artist"', () => {
    expect(songFromPageTitle('Sonne Lyrics by Rammstein', 'https://example.com')).toEqual({
      songName: 'Sonne',
      artistName: 'Rammstein',
    });
  });
  it('drops the Lyrics.com site name', () => {
    expect(songFromPageTitle('Dr.Bohl - DU DUMMER Lyrics | Lyrics.com', 'https://www.lyrics.com/lyric-lf/1/a/b')).toEqual({
      songName: 'DU DUMMER',
      artistName: 'Dr.Bohl',
    });
  });

  it('leaves Google searches empty', () => {
    expect(songFromPageTitle('sonne rammstein lyrics - Google Search', 'https://www.google.com/search?q=x')).toEqual({
      songName: '',
      artistName: '',
    });
  });
});

describe('namesForImport', () => {
  const none = { songName: '', artistName: '' };
  const typed = { songName: 'Du Dummer', artistName: 'Dr.Bohl' };
  const title = 'DU DUMMER Dr.Bohl lyrics - Google Search';

  it("keeps the form's names when the page has none", () => {
    expect(namesForImport(none, { ...typed, lyrics: '' }, title)).toEqual(typed);
    expect(namesForImport(none, { ...typed, lyrics: 'La la' }, title)).toEqual(typed);
  });

  it("drops another song's names", () => {
    expect(namesForImport(none, { songName: 'Sonne', artistName: 'Rammstein', lyrics: 'Eins' }, title)).toEqual(none);
    expect(namesForImport(none, { songName: '', artistName: 'Rammstein', lyrics: 'Eins' }, title)).toEqual(none);
  });

  it("uses the page's names when it has them", () => {
    expect(namesForImport(typed, { songName: 'Sonne', artistName: 'Rammstein', lyrics: '' }, title)).toEqual(typed);
  });
});

describe('keepsFormLanguages (LYR-403)', () => {
  const none = { songName: '', artistName: '' };
  const form = { songName: 'Nuova', artistName: 'Test', lyrics: '' };

  it('keeps the pick for the song searched for, or when nothing else is filled in', () => {
    expect(keepsFormLanguages(none, form, 'x - Google Search')).toBe(true);
    expect(keepsFormLanguages({ songName: 'NUOVA', artistName: 'Test' }, form, 'Test – NUOVA Lyrics')).toBe(true);
    expect(keepsFormLanguages({ songName: 'Sonne', artistName: 'R' }, { ...none, lyrics: '' }, 'R – Sonne')).toBe(true);
  });

  it("drops another song's", () => {
    expect(keepsFormLanguages({ songName: 'Sonne', artistName: 'R' }, form, 'R – Sonne')).toBe(false);
    expect(keepsFormLanguages(none, { ...form, lyrics: 'La la' }, 'Sonne - Google Search')).toBe(false);
  });
});

describe('versionForImport (LYR-402)', () => {
  const saved = { songId: 's', lyrics: 'La la', extras: [{ id: 'a', lyrics: 'x' }, { id: 'b', lyrics: '' }], hasTranslations: true };

  it('fills the version the search was for', () => {
    expect(versionForImport({ songId: 's', extraId: 'b' }, saved)).toBe(2);
    expect(versionForImport({ songId: 's' }, { ...saved, lyrics: '' })).toBe(0);
  });

  it('adds a version rather than write over one filled meanwhile', () => {
    expect(versionForImport({ songId: 's', extraId: 'a' }, saved)).toBe(3);
    expect(versionForImport({ songId: 's', extraId: 'gone' }, saved)).toBe(3);
    expect(versionForImport({ songId: 's' }, saved)).toBe(3);
  });

  it('starts a new song when not asked for here, or from a form with only names', () => {
    expect(versionForImport(null, saved)).toBeNull();
    expect(versionForImport({ songId: 'other' }, saved)).toBeNull();
    expect(versionForImport({}, { lyrics: '', extras: [], hasTranslations: false })).toBeNull();
    expect(versionForImport({}, { lyrics: '', extras: [], hasTranslations: true })).toBe(0);
  });

  it('asks before an import replaces unsaved edits', () => {
    const editor = require('fs').readFileSync('src/screens/EditorScreen.tsx', 'utf8');
    expect(editor).toContain('if (hasUnsavedEditsRef.current && !replaceEditsRef.current)');
    expect(editor).toContain('title="Replace unsaved edits?"');
  });
});

describe('importFromMessage', () => {
  const payload = {
    type: 'lyrics',
    text: 'Hallo\nWelt',
    title: 't',
    url: 'https://example.com',
  };
  it('takes an import from the extension', () => {
    expect(
      importFromMessage({
        source: 'lyricsionary-extension',
        type: 'import',
        payload,
      }),
    ).toEqual(payload);
  });
  it('ignores other messages', () => {
    expect(
      importFromMessage({
        source: 'someone-else',
        type: 'import',
        payload,
      }),
    ).toBeNull();
    expect(
      importFromMessage({
        source: 'lyricsionary-extension',
        type: 'hello',
      }),
    ).toBeNull();
    expect(
      importFromMessage({
        source: 'lyricsionary-extension',
        type: 'import',
        payload: {
          type: 'lyrics',
          text: '  ',
        },
      }),
    ).toBeNull();
    expect(importFromMessage('nope')).toBeNull();
  });
});

describe('editorParamsFromImport', () => {
  it('starts a new song with the page translation as a tab', () => {
    const params = editorParamsFromImport({
      type: 'lyrics',
      text: 'Hier kommt die Sonne',
      title: 'Rammstein - Sonne lyrics + English translation',
      url: 'https://lyricstranslate.com/en/sonne',
      languageCode: 'de',
      translation: 'Here comes the sun',
      translationLanguage: 'English',
    });
    expect(params.scrapedNewSong).toEqual({
      songName: 'Sonne',
      artistName: 'Rammstein',
    });
    expect(params.scrapedLyrics).toBe('Hier kommt die Sonne');
    expect(params.scrapedLanguageCode).toBe('de');
    expect(params.scrapedTargetTab).toBe(0);
    expect(params.scrapedTranslations).toEqual([
      {
        language: 'English',
        lyrics: 'Here comes the sun',
        url: 'https://lyricstranslate.com/en/sonne',
        title: 'Rammstein - Sonne lyrics + English translation',
      },
    ]);
  });

  it('brings Genius versions along and skips the ones it could not read', () => {
    const params = editorParamsFromImport({
      type: 'lyrics',
      text: '夜に駆ける',
      title: 'YOASOBI – 夜に駆ける Lyrics | Genius Lyrics',
      url: 'https://genius.com/Yoasobi-yoru-ni-kakeru-lyrics',
      languageCode: 'ja',
      geniusVersions: [
        {
          url: 'https://genius.com/Yoasobi-yoru-ni-kakeru-lyrics',
          language: 'ja',
          isOriginal: true,
          text: '夜に駆ける',
          title: 'orig',
        },
        {
          url: 'https://genius.com/Genius-romanizations-yoasobi-yoru-ni-kakeru-romanized-lyrics',
          language: 'romanization',
          isOriginal: false,
          text: 'Yoru ni kakeru',
          title: 'rom',
        },
        {
          url: 'https://genius.com/Genius-english-translations-yoasobi-racing-into-the-night-english-translation-lyrics',
          language: 'en',
          isOriginal: false,
        },
      ],
    });
    expect(params.scrapedLyrics).toBe('夜に駆ける');
    expect(params.scrapedSourceUrl).toBe('https://genius.com/Yoasobi-yoru-ni-kakeru-lyrics');
    expect(params.scrapedTranslations?.map((t) => t.lyrics)).toEqual([
      'Yoru ni kakeru',
    ]);
    expect(params.scrapedNewSong).toEqual({
      songName: '夜に駆ける',
      artistName: 'YOASOBI',
    });
  });
});

describe('build-extension', () => {
  it('writes manifests for Chrome and Firefox', () => {
    const chrome = build.manifestFor('chrome', '1.2.3');
    const firefox = build.manifestFor('firefox', '1.2.3');
    expect(chrome.manifest_version).toBe(3);
    expect(chrome.background).toEqual({
      service_worker: 'background.js',
    });
    expect(firefox.background).toEqual({
      scripts: [
        'config.js',
        'background.js',
      ],
    });
    expect(firefox.browser_specific_settings.gecko.id).toBeTruthy();
    // Pages are only read on a click
    expect(chrome.permissions).toEqual([
      'activeTab',
      'scripting',
      'storage',
      // For self-update.js
      'alarms',
    ]);
    expect(chrome.content_scripts[0].matches).toEqual(build.APP_MATCHES);
    // The sites a tab opened by the app is read on without a click
    expect(chrome.host_permissions).toEqual([...build.APP_MATCHES, ...build.AUTO_READ_MATCHES]);
  });

  it("runs the app's own scrapers on a page", async () => {
    const { _detectLyricsLogic } = build.loadAppModule('src/utils/detectLyricsJS.ts');
    const { _scrapeLyricsLogic } = build.loadAppModule('src/utils/scrapeLyricsJS.ts');
    const source = build.scrapersSource(_detectLyricsLogic, _scrapeLyricsLogic);
    const lyricsEl = {
      innerText: 'Line one\nLine two',
    };
    const window: any = {
      location: {
        href: 'https://www.songlyrics.com/a/b-lyrics/',
        hostname: 'www.songlyrics.com',
      },
    };
    const document = {
      title: 'B Lyrics by A',
      querySelector: (selector: string) => (selector === '#songLyricsDiv' ? lyricsEl : null),
      querySelectorAll: () => [],
      body: {
        innerText: 'whole page',
      },
    };
    new Function('window', 'document', source)(window, document);
    await expect(window.__lyricsionaryDetect()).resolves.toBe(true);
    const scraped = await window.__lyricsionaryScrape();
    expect(scraped).toMatchObject({
      type: 'lyrics',
      text: 'Line one\nLine two',
      title: 'B Lyrics by A',
      fallback: false,
    });
  });

  it('serves the zips the sidebar links to, named with the version', () => {
    const fs = require('fs');
    const { version } = require('../extension/version.json');
    expect(EXTENSION_DOWNLOADS).toEqual({
      chrome: `/extension/lyricsionary-chrome-${version}.zip`,
      firefox: `/extension/lyricsionary-firefox-${version}.zip`,
    });
    const workflow = fs.readFileSync('.github/workflows/web.yml', 'utf8');
    expect(workflow).toContain('cp extension/dist/lyricsionary-*.zip dist/extension/');
    const build = fs.readFileSync('scripts/build-extension.js', 'utf8');
    expect(build).toContain('`lyricsionary-${browser}-${version}.zip`');
  });
});

describe('EXTENSION_STEPS', () => {
  it('has install steps for Chrome and Firefox', async () => {
    const { EXTENSION_STEPS } = await import('../src/constants/extension');
    expect(EXTENSION_STEPS.chrome.length).toBeGreaterThan(0);
    expect(EXTENSION_STEPS.firefox.length).toBeGreaterThan(0);
  });
});

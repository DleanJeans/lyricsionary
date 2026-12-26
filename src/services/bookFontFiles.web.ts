/**
 * An added book font's files on web (LYR-482): kept in their own IndexedDB database, so they're there offline, and
 * handed to the browser as font faces. Phone: bookFontFiles.ts.
 */
import { createWebStore } from './webStore';
import { faceName, fontCssUrl, parseFontCss, sampleName, type BookFont, type CssFace } from '../utils/books/bookFonts';

type StoredFace = Omit<CssFace, 'url'> & { data: ArrayBuffer };

const store = createWebStore<StoredFace[]>('lyricsionary-fonts', 'fonts');
const registered = new Set<string>();
/** Files fetched at a time: a Korean or Chinese font comes in hundreds of small ones */
const AT_A_TIME = 8;

async function get(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Google Fonts answered ${response.status}`);
  return response;
}

async function addFace(name: string, source: ArrayBuffer | string, unicodeRange?: string): Promise<void> {
  const face = new FontFace(name, source, unicodeRange ? { unicodeRange } : {});
  // A string source is fetched only now; bytes are read at once, so a broken file is found here
  await face.load();
  // The DOM types leave out the set's add
  (document.fonts as unknown as { add: (f: FontFace) => void }).add(face);
}

export async function loadBookFontFiles(font: BookFont, onProgress?: (done: number, total: number) => void): Promise<void> {
  if (registered.has(font.family)) return;
  let faces = await store.get(font.family).catch(() => null);
  if (!faces) {
    const css = parseFontCss(await (await get(fontCssUrl(font))).text(), font);
    if (!css.length) throw new Error('No files for this font');
    const fetched: StoredFace[] = [];
    let next = 0;
    let done = 0;
    await Promise.all(
      Array.from({ length: AT_A_TIME }, async () => {
        while (next < css.length) {
          const i = next++;
          const { url, ...rest } = css[i];
          fetched[i] = { ...rest, data: await (await get(url)).arrayBuffer() };
          onProgress?.(++done, css.length);
        }
      }),
    );
    faces = fetched;
    await store.put(font.family, faces).catch((e) => console.warn('Keeping the font failed', e));
  }
  for (const { face, data, unicodeRange } of faces) await addFace(faceName(font.family, face), data.slice(0), unicodeRange);
  registered.add(font.family);
}

export async function loadBookFontSample(font: BookFont, text: string): Promise<void> {
  const faces = parseFontCss(await (await get(fontCssUrl(font, text))).text(), font);
  if (!faces.length) throw new Error('No sample for this font');
  for (const face of faces) await addFace(sampleName(font.family, text), `url(${face.url})`, face.unicodeRange);
}

export async function deleteBookFontFiles(font: BookFont): Promise<void> {
  // The faces stay with the page until it's reloaded, so the font still counts as registered
  await store.remove(font.family);
  registered.delete(font.family);
}

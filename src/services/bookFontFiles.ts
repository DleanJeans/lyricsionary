/**
 * An added book font's files on the phone (LYR-482): TTFs in the app's documents, never in AsyncStorage, so they're
 * there offline. Web: bookFontFiles.web.ts.
 */
import { requireOptionalNativeModule } from 'expo';
import * as Font from 'expo-font';
import { faceName, facesOf, fontCssUrl, parseFontCss, sampleName, type BookFont } from '../utils/books/bookFonts';
import { profileFolder } from './profiles/folder';

function fileSystem(): typeof import('expo-file-system') {
  if (!requireOptionalNativeModule('FileSystem')) throw new Error("This build can't save font files.");
  return require('expo-file-system');
}

async function folderOf(font: BookFont) {
  const { Directory } = fileSystem();
  return new Directory(await profileFolder('fonts', { create: false }), font.family.replace(/[^\w-]/g, '_'));
}

async function cssFaces(font: BookFont, text?: string) {
  const response = await fetch(fontCssUrl(font, text));
  if (!response.ok) throw new Error(`Google Fonts answered ${response.status}`);
  return parseFontCss(await response.text(), font);
}

/** Downloads the font's files unless they're here, then registers them */
export async function loadBookFontFiles(font: BookFont, onProgress?: (done: number, total: number) => void): Promise<void> {
  const { File } = fileSystem();
  const folder = await folderOf(font);
  // Written last, so a download cut off half way is made again
  const done = new File(folder, 'done');
  if (!done.exists) {
    const faces = await cssFaces(font);
    if (!faces.length) throw new Error('No files for this font');
    if (!folder.exists) folder.create({ intermediates: true });
    for (let i = 0; i < faces.length; i++) {
      onProgress?.(i + 1, faces.length);
      const file = new File(folder, `${faces[i].face}.ttf`);
      if (file.exists) file.delete();
      await File.downloadFileAsync(faces[i].url, file);
    }
    done.create();
  }
  for (const face of facesOf(font)) {
    const file = new File(folder, `${face}.ttf`);
    if (file.exists) await Font.loadAsync(faceName(font.family, face), { uri: file.uri });
  }
}

/** A few letters of the font, to show it in the list before it's added */
export async function loadBookFontSample(font: BookFont, text: string): Promise<void> {
  const { File, Paths } = fileSystem();
  const name = sampleName(font.family, text);
  const file = new File(Paths.cache, `${name}.ttf`);
  // Downloaded here rather than by expo-font, which goes by a URL's ending and these have none
  if (!file.exists) {
    const [face] = await cssFaces(font, text);
    if (!face) throw new Error('No sample for this font');
    await File.downloadFileAsync(face.url, file);
  }
  await Font.loadAsync(name, { uri: file.uri });
}

export async function deleteBookFontFiles(font: BookFont): Promise<void> {
  const folder = await folderOf(font);
  if (folder.exists) folder.delete();
}

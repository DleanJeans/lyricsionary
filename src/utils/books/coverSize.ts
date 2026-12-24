/**
 * Book covers are kept at most this wide (LYR-309): the Books grid draws them about 230 points wide at most,
 * and an EPUB's full-size picture is many times bigger on the device, in Drive and in backups.
 */
export const COVER_WIDTH = 600;
export const COVER_QUALITY = 0.8;

/** A picture's width, read from its header without drawing it; null when it isn't a JPEG, PNG, GIF or WebP */
export function imageWidth(dataUri: string): number | null {
  const comma = dataUri.indexOf(',');
  if (!dataUri.startsWith('data:image/') || !dataUri.slice(0, comma).endsWith(';base64')) return null;
  let bytes: string;
  try {
    bytes = atob(dataUri.slice(comma + 1));
  } catch {
    return null;
  }
  const at = (i: number) => bytes.charCodeAt(i);
  const be16 = (i: number) => at(i) * 256 + at(i + 1);
  const le16 = (i: number) => at(i) + at(i + 1) * 256;
  let width: number | null = null;
  if (bytes.startsWith('\x89PNG')) width = be16(16) * 65536 + be16(18);
  else if (bytes.startsWith('GIF8')) width = le16(6);
  else if (bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WEBP') {
    const kind = bytes.slice(12, 16);
    if (kind === 'VP8 ') width = le16(26) & 0x3fff;
    else if (kind === 'VP8L') width = (le16(21) & 0x3fff) + 1;
    else if (kind === 'VP8X') width = le16(24) + at(26) * 65536 + 1;
  } else if (bytes.startsWith('\xff\xd8')) {
    // JPEG: the size is in the start-of-frame segment, after any EXIF and color profile segments
    for (let i = 2; i + 8 < bytes.length && at(i) === 0xff; ) {
      const marker = at(i + 1);
      if (marker === 0xff) {
        i += 1;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        width = be16(i + 7);
        break;
      }
      i += 2 + be16(i + 2);
    }
  }
  return width && width > 0 ? width : null;
}

/** Whether a cover is wider than covers are kept; false for a picture whose size can't be read */
export const tooWide = (dataUri: string) => (imageWidth(dataUri) ?? 0) > COVER_WIDTH;

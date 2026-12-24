import { COVER_QUALITY, COVER_WIDTH, tooWide } from '../utils/books/coverSize';

/** Shrinks a cover to 600 px wide on web, with a canvas (LYR-309). Phone: coverShrink.ts. */
export async function shrinkCover(cover: string): Promise<string> {
  if (!tooWide(cover)) return cover;
  const image = new Image();
  image.src = cover;
  try {
    await image.decode();
  } catch {
    // Can't be drawn here: kept as it is
    return cover;
  }
  if (image.naturalWidth <= COVER_WIDTH) return cover;
  const canvas = document.createElement('canvas');
  canvas.width = COVER_WIDTH;
  canvas.height = Math.round((image.naturalHeight * COVER_WIDTH) / image.naturalWidth);
  const context = canvas.getContext('2d');
  if (!context) return cover;
  // JPEG has no transparency, which would come out black
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const small = canvas.toDataURL('image/jpeg', COVER_QUALITY);
  return small.startsWith('data:image/jpeg') ? small : cover;
}

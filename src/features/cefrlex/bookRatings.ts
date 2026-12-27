import AsyncStorage from '@react-native-async-storage/async-storage';
import { rateText, type TextRatingInfo } from './levels';

/** Each downloaded book's rating, saved: reading a whole book to rate it takes seconds */
const KEY = '@lyricsionary_book_ratings';

// By book id, text and language
const ratings = new Map<string, TextRatingInfo | null>();
let loading: Promise<void> | undefined;

export const bookRating = (key: string) => ratings.get(key);

/** Reads the saved ratings, once */
export function loadBookRatings(): Promise<void> {
  return (loading ??= AsyncStorage.getItem(KEY)
    .then((saved) => {
      for (const [key, rating] of Object.entries<TextRatingInfo | null>(JSON.parse(saved ?? '{}'))) ratings.set(key, rating);
    })
    .catch((e) => console.warn('Failed to load book ratings', e)));
}

/** Rates a book's text and saves the rating, in place of the one for an older text of that book */
export async function rateBook(key: string, text: string, language: string): Promise<void> {
  const rating = rateText(text, language);
  const id = key.slice(0, key.indexOf(':') + 1);
  for (const old of ratings.keys()) if (old.startsWith(id)) ratings.delete(old);
  ratings.set(key, rating);
  await AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(ratings)));
}

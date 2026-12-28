import { MAIN_PROFILE } from './types';

/** Every IndexedDB database of a profile on web. An added profile's are deleted with it, so a new one goes here */
export const PROFILE_DATABASES = [
  'lyricsionary',
  'lyricsionary-books',
  'lyricsionary-book-covers',
  'lyricsionary-book-uploads',
  'lyricsionary-book-files',
  'lyricsionary-fonts',
] as const;

export type ProfileDatabase = (typeof PROFILE_DATABASES)[number];

export const databaseOf = (name: ProfileDatabase, profile: string) => (profile === MAIN_PROFILE ? name : `${name}--${profile}`);

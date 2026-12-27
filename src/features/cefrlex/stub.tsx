import type { ReactNode } from 'react';
import type * as feature from './views';

/** What a build without CEFRLex gets (metro.config.js): the same names, showing nothing */
export const hasLevelColumn: typeof feature.hasLevelColumn = () => false;
export const WordLevelPill: typeof feature.WordLevelPill = () => null;
export const SongRating: typeof feature.SongRating = () => null;
export const BookRating: typeof feature.BookRating = () => null;
export const LyricLevelsSwitch: typeof feature.LyricLevelsSwitch = () => null;
export const useLyricLevels: typeof feature.useLyricLevels = () => undefined as ((word: string, language: string | undefined) => ReactNode) | undefined;

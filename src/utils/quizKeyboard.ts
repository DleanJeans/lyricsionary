import { Platform, type KeyboardTypeOptions } from 'react-native';
import { isLanguage } from '../languages';
import { accentKeysFor } from './accentKeys';

/**
 * The keyboard for a box typed in the language being learned. On Android, "visible password" is the only
 * setup that makes Gboard drop its suggestions (LYR-574), but it shows plain Latin letters only: so it is
 * asked for only where those are enough, in English and in the languages with a row of accent keys.
 * Korean, Russian, Japanese and the rest keep their own keyboard.
 */
export function quizKeyboardType(language: string): KeyboardTypeOptions | undefined {
  if (Platform.OS !== 'android') return undefined;
  return isLanguage(language, 'English') || accentKeysFor(language).length > 0 ? 'visible-password' : undefined;
}

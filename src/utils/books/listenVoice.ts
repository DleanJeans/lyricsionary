import { Platform } from 'react-native';
import type { NoVoice } from '../../hooks/useBookListening';

export const DEVICE_VOICE = Platform.OS === 'web' ? "Browser's voice" : "Phone's voice";

/** What to do when nothing can read the book's language aloud */
export function noVoiceHelp(why: Exclude<NoVoice, null>, language = 'its language'): string {
  if (why === 'app') return Platform.OS === 'web' ? "This browser can't speak. Try another one." : "This install of the app can't speak. A newer one can.";
  if (why === 'language') return "This book has no language yet. Set it in Book display settings, and the voice knows how to read it.";
  if (Platform.OS === 'web') return `This browser has no voice for ${language}. Another browser may have one, or add the voice in your computer's settings.`;
  if (Platform.OS === 'ios') return `This iPhone has no voice for ${language}.`;
  return `This phone has no voice for ${language}. Search its settings for "text-to-speech", and install the voice there.`;
}

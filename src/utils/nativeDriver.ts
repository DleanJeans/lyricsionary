import { Platform } from 'react-native';

// The web has no native animated module: asking for it logs a warning and runs in JS anyway
export const USE_NATIVE_DRIVER = Platform.OS !== 'web';

import { Platform } from 'react-native';

// The Web tab (in-app browser) only exists in the app; on web the browser itself is the browser
export const HAS_WEB_TAB = Platform.OS !== 'web';

// Opens a page in the Web tab, or in a new browser tab where the app runs on the web
export function openWebPage(navigation: { navigate: (name: any) => void }, url: string, setWebUrl: (url: string) => void) {
  if (!HAS_WEB_TAB) {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener');
    return;
  }
  setWebUrl(url);
  navigation.navigate('Web');
}

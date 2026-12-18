import { useEffect } from 'react';
import { Platform } from 'react-native';
import { navigationRef } from '../navigation/navigationRef';
import { APP_SOURCE, EXTENSION_SOURCE, editorParamsFromImport, importFromMessage } from '../utils/extensionImport';
import { watchExtensionDeepL } from '../utils/extensionDeepL';

/**
 * Web only: takes songs from the browser extension (extension/app-bridge.js) into a new song in the Editor.
 * Says it's ready once the app can open the Editor; the bridge holds a song until then
 */
export function useExtensionImport(ready: boolean) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    // Before the app is ready too, so the Editor knows early whether the extension does DeepL
    watchExtensionDeepL();
    if (!ready) return;
    const sayReady = () =>
      window.postMessage(
        {
          source: APP_SOURCE,
          type: 'ready',
        },
        window.location.origin,
      );
    const onMessage = (event: MessageEvent) => {
      // Only the bridge running in this very page, never another site or frame
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.source === EXTENSION_SOURCE && event.data.type === 'hello') {
        sayReady();
        return;
      }
      const data = importFromMessage(event.data);
      if (!data || !navigationRef.isReady()) return;
      const params = editorParamsFromImport(data);
      const nav = navigationRef as any;
      if (navigationRef.getRootState()?.routeNames.includes('Tabs'))
        nav.navigate('Tabs', {
          screen: 'Editor',
          params,
        });
      else nav.navigate('Editor', params);
    };
    window.addEventListener('message', onMessage);
    sayReady();
    return () => window.removeEventListener('message', onMessage);
  }, [
    ready,
  ]);
}

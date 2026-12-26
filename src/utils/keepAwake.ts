import { requireOptionalNativeModule } from 'expo';

/** Comes with every Expo app; asked for by hand, so an install without it just lets the screen sleep */
type KeepAwake = { activate: (tag: string) => Promise<unknown>; deactivate: (tag: string) => Promise<unknown> };

const TAG = 'lyricsionary-listen';

/** Keeps the phone's screen on until the returned function is called */
export function keepScreenOn(): () => void {
  const module = requireOptionalNativeModule<KeepAwake>('ExpoKeepAwake');
  void module?.activate(TAG).catch(() => {});
  return () => void module?.deactivate(TAG).catch(() => {});
}

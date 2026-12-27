import AsyncStorage from '@react-native-async-storage/async-storage';

/** Which install counted a stretch of time, so synced times add up (LYR-556). Never synced or exported itself */
export const DEVICE_ID_KEY = '@lyricsionary_device_id';

let id: Promise<string> | null = null;

export const deviceId = (): Promise<string> =>
  (id ??= AsyncStorage.getItem(DEVICE_ID_KEY).then(async (saved) => {
    if (saved) return saved;
    const made = Math.random().toString(36).slice(2, 10);
    await AsyncStorage.setItem(DEVICE_ID_KEY, made).catch(() => {});
    return made;
  })
  // A read that fails is tried again next time, rather than saving another id over the one there
  .catch(() => {
    id = null;
    return 'unsaved';
  }));

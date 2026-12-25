import AsyncStorage from '@react-native-async-storage/async-storage';
import { isMusicSource, type MusicSourceId } from '../utils/musicSources';

/** Which source plays songs on this device. The store holds it for screens; this copy is for services */

export const MUSIC_SOURCE_KEY = '@lyricsionary_music_source';

let current: MusicSourceId = 'spotify';
export const currentMusicSource = () => current;

export function setCurrentMusicSource(source: MusicSourceId): void {
  current = source;
}

export const saveMusicSource = (source: MusicSourceId) => AsyncStorage.setItem(MUSIC_SOURCE_KEY, JSON.stringify(source));

export async function savedMusicSource(): Promise<MusicSourceId> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(MUSIC_SOURCE_KEY)) ?? 'null');
    return isMusicSource(saved) ? saved : 'spotify';
  } catch {
    return 'spotify';
  }
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { docId, type RecordKind } from './records';

export const SYNC_STATE_KEY = '@lyricsionary_sync_state';

/**
 * Forgets what the last sync saw of some records (a whole kind, or one), for data that is no longer stored here
 * at all: a wiped or partly wiped store, not deletions (the app keeps an empty list when everything is deleted).
 * With no hash, a record missing here comes back from the cloud instead of being deleted there. Returns whether
 * anything was forgotten; the caller then pulls everything again.
 */
export function forgetHashes(hashes: Record<string, string>, kind: RecordKind, id?: string): boolean {
  const found = Object.keys(hashes).filter((doc) => (id === undefined ? doc.startsWith(`${kind}~`) : doc === docId(kind, id)) && hashes[doc] !== 'deleted');
  for (const doc of found) delete hashes[doc];
  return found.length > 0;
}

/**
 * Called when the app starts and finds no saved songs, words or books list: before anything new is saved there,
 * which would look like all the others were deleted (LYR-476)
 */
export async function forgetSynced(kind: RecordKind): Promise<void> {
  try {
    const json = await AsyncStorage.getItem(SYNC_STATE_KEY);
    const state = json ? (JSON.parse(json) as { cursor: number; hashes: Record<string, string>; snippetHashes?: Record<string, string> }) : null;
    // Snippets' hashes are kept apart (LYR-488)
    const hashes = kind === 'snippet' ? state?.snippetHashes : state?.hashes;
    if (!state || !hashes || !forgetHashes(hashes, kind)) return;
    state.cursor = 0;
    await AsyncStorage.setItem(SYNC_STATE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Cloud sync: could not forget what was synced before', e);
  }
}

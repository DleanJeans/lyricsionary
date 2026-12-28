import { rawStore } from './raw/rawStore';
import { isProfileId, MAIN_PROFILE, parseProfileList } from './types';

export const OPEN_PROFILE_KEY = '@profiles_open';
export const PROFILE_LIST_KEY = '@profiles_list';

let opened: string | null = null;
let opening: Promise<string> | null = null;

async function readOpen(): Promise<string> {
  const id = await rawStore.read(OPEN_PROFILE_KEY);
  if (id === null || !isProfileId(id)) return MAIN_PROFILE;
  const json = await rawStore.read(PROFILE_LIST_KEY);
  try {
    // Removed meanwhile, e.g. in another tab
    const profile = parseProfileList(json).added.find((p) => p.id === id);
    return profile && !profile.removing ? id : MAIN_PROFILE;
  } catch {
    // A list that can't be read says nothing against the profile that was open
    return id;
  }
}

/**
 * The profile this run of the app is in (LYR-602). Every read and write of storage waits for it. It never changes
 * until the app restarts, so a save or a sync that's under way can't end up in another profile. When it can't be
 * read this fails, and so does all storage, rather than guessing; the next read tries again.
 */
export function openProfile(): Promise<string> {
  opening ??= readOpen().then(
    (id) => (opened = id),
    (e) => {
      opening = null;
      throw e;
    },
  );
  return opening;
}

/** The same once it's known, for code that can't wait. It's known as soon as anything was read from storage */
export function openProfileNow(): string {
  if (opened === null) throw new Error("The open profile isn't known yet");
  return opened;
}

/** Marks the profile the next start opens. The running app stays in the one it's in */
export const markOpen = (id: string): Promise<void> => rawStore.write(OPEN_PROFILE_KEY, id);

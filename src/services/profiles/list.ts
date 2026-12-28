import { create } from 'zustand';
import { LEARN_FROM_KEY } from '../../utils/learnFrom';
import { NATIVE_LANGUAGES_KEY } from '../../utils/nativeLanguages';
import { openProfile, PROFILE_LIST_KEY } from './openProfile';
import { deleteStorageOf, rawStore, readFromMain, writeInto } from './raw/rawStore';
import { MAIN_PROFILE, NO_PROFILES, parseProfileList, type Profile, type ProfileList } from './types';

/** The profiles (LYR-602), for the sidebar and Settings. `open` is null until it's known: nothing about profiles shows then */
export const useProfiles = create<{ open: string | null; list: ProfileList; main: MainAccount | null }>(() => ({ open: null, list: NO_PROFILES, main: null }));

/** How the first profile is signed in, to name and picture it while another one is open */
interface MainAccount {
  displayName?: string | null;
  photoURL?: string | null;
}

async function mainAccount(): Promise<MainAccount | null> {
  try {
    return JSON.parse((await readFromMain('@lyricsionary_cached_user')) ?? 'null') as MainAccount | null;
  } catch {
    return null;
  }
}

/** The list as it's saved now, which another tab may have changed */
export async function readProfileList(): Promise<ProfileList> {
  const list = parseProfileList(await rawStore.read(PROFILE_LIST_KEY));
  useProfiles.setState({ list });
  return list;
}

let changing: Promise<unknown> = Promise.resolve();

/** Reads the list, changes it and saves it, one change at a time. Nothing is saved when it can't be read or the change throws */
export function changeProfileList<T>(change: (list: ProfileList) => Promise<{ list: ProfileList; result: T }> | { list: ProfileList; result: T }): Promise<T> {
  const next = changing.then(async () => {
    const before = await readProfileList();
    const { list, result } = await change(before);
    if (list !== before) await rawStore.write(PROFILE_LIST_KEY, JSON.stringify(list));
    useProfiles.setState({ list });
    return result;
  });
  changing = next.catch(() => {});
  return next;
}

export async function loadProfiles(): Promise<void> {
  const open = await openProfile();
  await readProfileList();
  const main = open === MAIN_PROFILE ? null : await mainAccount();
  useProfiles.setState({ open, main });
  await finishRemovals(open);
}

const MAX_NAME = 40;
const cleanName = (name: string) => name.trim().slice(0, MAX_NAME);

/** Adds an empty profile that only knows its native language, and returns its id. It isn't opened */
export async function addProfile({ name, native }: { name: string; native: string }): Promise<string> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
  // Its settings first: a profile only counts once it's on the list
  await writeInto(id, {
    [NATIVE_LANGUAGES_KEY]: JSON.stringify([native]),
    [LEARN_FROM_KEY]: JSON.stringify({ default: native, except: [] }),
  });
  const profile: Profile = { id, name: cleanName(name) || `${native} speaker`, native, addedAt: Date.now() };
  await changeProfileList((list) => ({ list: { ...list, added: [...list.added, profile] }, result: undefined }));
  return id;
}

export const renameProfile = (id: string, name: string): Promise<void> =>
  changeProfileList((list) => {
    const kept = cleanName(name);
    if (id === MAIN_PROFILE) return { list: { ...list, mainName: kept || undefined }, result: undefined };
    return { list: kept ? { ...list, added: list.added.map((p) => (p.id === id ? { ...p, name: kept } : p)) } : list, result: undefined };
  });

/**
 * Takes an added profile off the list for good and unlinks its account; its data goes now, or at the next start
 * when it's the open one (or open in another tab). The first profile is never removed.
 */
export async function removeProfile(id: string): Promise<void> {
  if (id === MAIN_PROFILE) throw new Error("Your own profile can't be removed.");
  await changeProfileList((list) => ({
    list: {
      ...list,
      added: list.added.map((p) => (p.id === id ? { ...p, removing: true } : p)),
      accounts: Object.fromEntries(Object.entries(list.accounts).filter(([, a]) => a.profile !== id)),
    },
    result: undefined,
  }));
  const open = await openProfile();
  if (id !== open) await finishRemovals(open);
}

/** Deletes the data of the profiles being removed. One that can't be finished is tried again at the next start */
async function finishRemovals(open: string): Promise<void> {
  const { list } = useProfiles.getState();
  for (const { id } of list.added.filter((p) => p.removing && p.id !== open && p.id !== MAIN_PROFILE)) {
    try {
      if (await deleteStorageOf(id)) await changeProfileList((l) => ({ list: { ...l, added: l.added.filter((p) => p.id !== id) }, result: undefined }));
    } catch (e) {
      console.warn("A removed profile's data couldn't be deleted yet", e);
    }
  }
}

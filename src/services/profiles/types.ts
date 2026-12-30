/** The profile that was there before profiles (LYR-602). Its data stays where it always was, and it can't be removed */
export const MAIN_PROFILE = 'main';

export interface Profile {
  id: string;
  /** Empty when it was added without one, until its setup names it */
  name: string;
  /** The native language its setup was answered with; empty until then (LYR-610) */
  native: string;
  addedAt: number;
  /** Being removed: no longer listed or opened, its data goes as soon as it can */
  removing?: boolean;
}

export interface LinkedAccount {
  profile: string;
  email: string | null;
}

export interface ProfileList {
  /** The added ones; the first profile isn't listed */
  added: Profile[];
  /** The first profile's name, once it's renamed */
  mainName?: string;
  /** Which profile each Google account is linked with, by its uid. It stays linked after signing out */
  accounts: Record<string, LinkedAccount>;
}

export const NO_PROFILES: ProfileList = { added: [], accounts: {} };

export const isProfileId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{4,20}$/.test(id) && id !== MAIN_PROFILE;

/** The saved list; throws when it can't be read, so nothing is ever written over it by mistake */
export function parseProfileList(json: string | null): ProfileList {
  if (json === null) return NO_PROFILES;
  const saved = JSON.parse(json) as Partial<ProfileList> | null;
  if (!saved || typeof saved !== 'object' || !Array.isArray(saved.added) || typeof saved.accounts !== 'object' || !saved.accounts) throw new Error("The list of profiles couldn't be read.");
  return { ...saved, added: saved.added.filter((p) => isProfileId(p?.id)), accounts: saved.accounts };
}

/** The profiles to show and open */
export const listedProfiles = (list: ProfileList) => list.added.filter((p) => !p.removing);

export const accountOf = (list: ProfileList, profile: string): (LinkedAccount & { uid: string }) | undefined => {
  const found = Object.entries(list.accounts).find(([, a]) => a.profile === profile);
  return found && { uid: found[0], ...found[1] };
};

const addedName = (profile?: Profile) => (profile ? profile.name || 'New profile' : 'Removed profile');

export const profileName = (list: ProfileList, id: string, fallback = 'My profile'): string =>
  id === MAIN_PROFILE ? list.mainName || fallback : addedName(list.added.find((p) => p.id === id));

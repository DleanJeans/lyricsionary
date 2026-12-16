import { create } from 'zustand';
import type { RootTabParamList } from '../types';

export type LookupParams = NonNullable<RootTabParamList['WordLookup']>;

interface EmbeddedLookupState {
  /** The screen ('Learn' or 'Words') showing Look Up in its right panel while it is wide, else null */
  hosted: string | null;
  params: LookupParams | null;
  setHosted: (hosted: string | null) => void;
  open: (params: LookupParams) => void;
  close: () => void;
  /** Goes up each time the panel's X closes it, so the screen clears the word it shows (LYR-13) */
  dismissals: number;
  /** Closes the panel from its X: the screen behind it lets go of the word too */
  dismiss: () => void;
}

/** Wide Learn and Words show Look Up beside the lyrics instead of as a full screen; this holds what it shows */
export const useEmbeddedLookup = create<EmbeddedLookupState>((set) => ({
  hosted: null,
  params: null,
  setHosted: (hosted) => set(hosted ? { hosted } : { hosted: null, params: null }),
  open: (params) => set({ params }),
  close: () => set({ params: null }),
  dismissals: 0,
  dismiss: () => set((s) => ({ params: null, dismissals: s.dismissals + 1 })),
}));

/** Opens Look Up in the right panel of Learn or Words when it is there, otherwise as a screen */
export function openLookup(navigation: { navigate: (name: string, params?: any) => void }, params: LookupParams) {
  const { hosted, open } = useEmbeddedLookup.getState();
  if (hosted && hosted === params.source) open(params);
  else navigation.navigate('WordLookup', params);
}

/** Saving a word leaves Look Up as a screen, but keeps it open when it sits in Learn's right panel */
export function shouldLeaveAfterSave(embedded: boolean): boolean {
  return !embedded;
}

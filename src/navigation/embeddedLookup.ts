import { create } from 'zustand';
import type { RootTabParamList } from '../types';

export type LookupParams = NonNullable<RootTabParamList['WordLookup']>;

interface EmbeddedLookupState {
  /** True while a wide Learn screen shows Look Up in its right panel */
  hosted: boolean;
  params: LookupParams | null;
  setHosted: (hosted: boolean) => void;
  open: (params: LookupParams) => void;
  close: () => void;
}

/** Wide Learn shows Look Up beside the lyrics instead of as a full screen; this holds what it shows */
export const useEmbeddedLookup = create<EmbeddedLookupState>((set) => ({
  hosted: false,
  params: null,
  setHosted: (hosted) => set(hosted ? { hosted } : { hosted, params: null }),
  open: (params) => set({ params }),
  close: () => set({ params: null }),
}));

/** Opens Look Up in Learn's right panel when it is there, otherwise as a screen */
export function openLookup(navigation: { navigate: (name: string, params?: any) => void }, params: LookupParams) {
  const { hosted, open } = useEmbeddedLookup.getState();
  if (hosted && params.source === 'Learn') open(params);
  else navigation.navigate('WordLookup', params);
}

import { create } from 'zustand';
import type { RootTabParamList } from '../types';

export type LookupParams = NonNullable<RootTabParamList['WordLookup']>;

interface EmbeddedLookupState {
  /** The screen ('Learn' or 'Words') showing Look Up in its right panel while it is wide, else null */
  hosted: string | null;
  params: LookupParams | null;
  setHosted: (hosted: string | null) => void;
  /** Stops hosting, but only if that screen still hosts: a screen left behind must not take the panel from
   * the one just opened (Words losing focus after Learn took over left Learn with none, LYR-112) */
  release: (hosted: string) => void;
  open: (params: LookupParams) => void;
  /** Goes up each time Word Details is opened, in the panel or as a screen */
  opens: number;
  close: () => void;
  /** Goes up each time the panel's X closes it, so the screen clears the word it shows (LYR-13) */
  dismissals: number;
  /** Closes the panel from its X: the screen behind it lets go of the word too */
  dismiss: () => void;
}

/** Hosts the panel in `name` while it is wide and focused, else lets go of it if it is still its host */
export function hostLookupWhile(name: string, hosting: boolean): () => void {
  const { setHosted, release } = useEmbeddedLookup.getState();
  if (hosting) setHosted(name);
  else release(name);
  return () => useEmbeddedLookup.getState().release(name);
}

/** Wide Learn and Words show Look Up beside the lyrics instead of as a full screen; this holds what it shows */
export const useEmbeddedLookup = create<EmbeddedLookupState>((set) => ({
  hosted: null,
  params: null,
  setHosted: (hosted) => set(hosted ? { hosted } : { hosted: null, params: null }),
  release: (hosted) => set((s) => (s.hosted === hosted ? { hosted: null, params: null } : {})),
  open: (params) => set({ params }),
  opens: 0,
  close: () => set({ params: null }),
  dismissals: 0,
  dismiss: () => set((s) => ({ params: null, dismissals: s.dismissals + 1 })),
}));

/** Whether `name`'s right panel is showing the Word Editor */
export const showsLookupIn = (s: Pick<EmbeddedLookupState, 'hosted' | 'params'>, name: string) => s.hosted === name && !!s.params;

/** Runs `letGo` each time the user closes Word Details, so a screen unselects the word it showed there.
 * Every screen that highlights the tapped word subscribes; returns the unsubscribe */
export function onLookupDismissed(letGo: () => void): () => void {
  return useEmbeddedLookup.subscribe((state, prev) => {
    if (state.dismissals !== prev.dismissals) letGo();
  });
}

// Shows Look Up as a full screen; navigationRef.ts sets it when it loads (importing that here would pull
// React Navigation into every test of this store)
let showScreen: (params: LookupParams) => void = () => {};
export function setWordLookupScreen(show: (params: LookupParams) => void) {
  showScreen = show;
}

/**
 * THE way to open Word Details (Look Up), from anywhere (LYR-123): in the right panel whenever a screen
 * shows one (wide web: Learn, Words, Review history), else as its own screen. Never navigate to
 * 'WordLookup' by hand: that opened it full screen beside an empty panel more than once (LYR-112, LYR-123),
 * and .jest/wordDetailsPanel.test.ts fails on it.
 * `navigation` is the caller's, when it has one (a panel's own navigation keeps "back" inside the panel);
 * `beforeScreen` runs only when it opens as a screen, e.g. a review stepping aside for it.
 */
export function openWordDetails(
  params: LookupParams,
  options: { navigation?: { navigate: (name: string, params?: any) => void }; beforeScreen?: () => void } = {},
): 'panel' | 'screen' {
  const { hosted, open, opens } = useEmbeddedLookup.getState();
  useEmbeddedLookup.setState({ opens: opens + 1 });
  if (hosted) {
    open(params);
    return 'panel';
  }
  options.beforeScreen?.();
  if (options.navigation) options.navigation.navigate('WordLookup', params);
  else showScreen(params);
  return 'screen';
}

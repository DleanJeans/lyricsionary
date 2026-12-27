import { create } from 'zustand';
import type { PickedBookFile } from '../services/bookText';
import type { TextKind } from '../types';

/** The remembered Library filter (LYR-494): the route the Library tab opens */
export const LIBRARY_FILTER_KEY = '@lyricsionary_library_filter';

interface LibraryState {
  /** Width of the list area, shared so a screen built out of sight has its columns right */
  width: number;
  setWidth: (width: number) => void;
  /** A file picked from Add, for Books to import */
  importing: Promise<PickedBookFile | null> | null;
  /** A card held in All, for its own screen to open the menu of */
  held: { kind: TextKind; id: string } | null;
}

export const useLibrary = create<LibraryState>((set) => ({
  width: 0,
  // A hidden screen measures 0, which would change its columns and build its list again
  setWidth: (width) => width > 0 && set({ width }),
  importing: null,
  held: null,
}));

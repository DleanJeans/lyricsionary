import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { create } from 'zustand';
import { noteLoaded, noteLoadFailed, persist } from '../services/storageWrites';
import { forgetSynced } from '../services/sync/wiped';
import { snippetAsBook, snippetBookId, snippetIdOf } from '../utils/snippets/snippets';
import type { Book, Snippet } from '../types';
import { useBooks } from './useBooks';

/** Short pasted texts (LYR-488), apart from the books: each syncs as its own record */

export const SNIPPETS_KEY = '@lyricsionary_snippets';

export type SnippetDraft = Pick<Snippet, 'text' | 'language' | 'sourceKind' | 'sourceName' | 'songId' | 'songName' | 'songArtist'>;

interface SnippetsState {
  snippets: Snippet[];
  loaded: boolean;
  loadSnippets: () => Promise<void>;
  /** Saves new ones, listed in the order given */
  addSnippets: (drafts: SnippetDraft[]) => Snippet[];
  updateSnippet: (id: string, changes: Partial<SnippetDraft>) => void;
  removeSnippet: (id: string) => void;
  /** Puts a removed one back as it was (Undo) */
  restoreSnippet: (snippet: Snippet) => void;
  /** Takes what changed or was deleted on another device */
  applyRemote: (changes: { id: string; snippet: Snippet | null }[]) => Promise<void>;
}

let loading: Promise<void> | null = null;

const save = (snippets: Snippet[]) => persist(SNIPPETS_KEY, () => JSON.stringify(snippets)).catch((e) => console.warn('Saving snippets failed', e));

/** The reader can't stay on a snippet that is gone: the Read tab goes back to the book read last */
function leaveSnippets(ids: string[]) {
  const { currentBookId, books } = useBooks.getState();
  if (!ids.some((id) => snippetBookId(id) === currentBookId)) return;
  const latest = [...books].sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0))[0];
  useBooks.setState({ currentBookId: latest?.id ?? null });
}

export const useSnippets = create<SnippetsState>((set, get) => {
  const put = (snippets: Snippet[]) => {
    set({ snippets });
    void save(snippets);
  };
  return {
    snippets: [],
    loaded: false,

    loadSnippets: () => (loading ??= (async () => {
      const json = await AsyncStorage.getItem(SNIPPETS_KEY);
      if (json === null) await forgetSynced('snippet');
      let snippets: Snippet[] = [];
      try {
        snippets = json ? (JSON.parse(json) as Snippet[]) : [];
        noteLoaded(SNIPPETS_KEY);
      } catch (e) {
        console.error('Failed to load snippets', e);
        noteLoadFailed(SNIPPETS_KEY);
      }
      set({ snippets, loaded: true });
    })().catch((e) => {
      loading = null;
      noteLoadFailed(SNIPPETS_KEY);
      throw e;
    })),

    addSnippets: (drafts) => {
      const now = Date.now();
      // A millisecond apart, so one paste keeps its order in the newest-first list
      const added = drafts.map((draft, i) => ({ ...draft, id: uuidv4(), createdAt: now - i, updatedAt: now }));
      put([...added, ...get().snippets]);
      return added;
    },

    updateSnippet: (id, changes) => {
      if (get().snippets.some((s) => s.id === id)) put(get().snippets.map((s) => (s.id === id ? { ...s, ...changes, updatedAt: Date.now() } : s)));
    },

    removeSnippet: (id) => {
      put(get().snippets.filter((s) => s.id !== id));
      leaveSnippets([id]);
    },

    restoreSnippet: (snippet) => {
      if (!get().snippets.some((s) => s.id === snippet.id)) put([snippet, ...get().snippets]);
    },

    applyRemote: async (changes) => {
      const byId = new Map(get().snippets.map((s) => [s.id, s]));
      for (const { id, snippet } of changes) {
        if (snippet) byId.set(id, snippet);
        else byId.delete(id);
      }
      const snippets = [...byId.values()];
      set({ snippets });
      leaveSnippets(changes.filter((c) => !c.snippet).map((c) => c.id));
      await save(snippets);
    },
  };
});

/** The book with this id, or the snippet it names as one */
export function useBookOrSnippet(bookId?: string | null): Book | undefined {
  const id = snippetIdOf(bookId);
  const book = useBooks((s) => (id ? undefined : s.books.find((b) => b.id === bookId)));
  const snippet = useSnippets((s) => (id ? s.snippets.find((x) => x.id === id) : undefined));
  return useMemo(() => (snippet ? snippetAsBook(snippet) : book), [snippet, book]);
}

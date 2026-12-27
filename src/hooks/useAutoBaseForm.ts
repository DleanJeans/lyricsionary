import { useEffect } from 'react';
import type { WordEntry } from '../types';
import { autoSetBaseForm } from '../utils/autoBaseForm';

/** A saved word tapped in Learn or Read, e.g. veux, takes the saved word it's a form of, vouloir, as its base form */
export function useAutoBaseForm(entry: WordEntry | null | undefined) {
  // Its type can arrive just after it's saved
  const types = entry?.contexts?.map((c) => c.partOfSpeech).join();
  useEffect(() => {
    if (entry?.id) void autoSetBaseForm(entry.id, { savedOnly: true });
  }, [entry?.id, types]);
}

import type { TextKind } from '../types';

/** A song, book or snippet's name and icon, wherever the kind shows (LYR-494) */
export const TEXT_KIND_LABELS: Record<TextKind, string> = { song: 'Song', book: 'Book', snippet: 'Snippet' };
export const TEXT_KIND_ICONS = { song: 'musical-notes-outline', book: 'library-outline', snippet: 'chatbubble-ellipses-outline' } as const;

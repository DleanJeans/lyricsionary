import { useEffect, useRef, useState, type RefObject } from 'react';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { followTrack, PICKED_MS, type Followed } from '../utils/followPlayer';
import { isQuizSongLocked } from '../utils/quizSongLock';

/** Follow Spotify in Learn (LYR-612). Returns the playing track's name while it has no saved song, else null */
export function useFollowPlayer({
  on,
  busy,
  track,
  song,
  openKey,
  focus,
  focusedRef,
  focusCount,
  onOpen,
}: {
  on: boolean;
  /** Something on the open song is in use: following waits */
  busy: boolean;
  track: { trackName: string; artists: string } | null;
  song: Song | undefined;
  /** When the song was last opened by hand */
  openKey: number | undefined;
  /** A line someone came to see */
  focus: unknown;
  focusedRef: RefObject<boolean>;
  /** Counts the returns to Learn */
  focusCount: number;
  onOpen: (song: Song) => void;
}): string | null {
  const songs = useStore((s) => s.songs);
  const seen = useRef<Followed | null>(null);
  const pickedAt = useRef(0);
  const [unsaved, setUnsaved] = useState<string | null>(null);
  // Declared before the effect below, which reads it on the same pass
  useEffect(() => {
    if (openKey) pickedAt.current = Math.max(pickedAt.current, openKey);
  }, [openKey]);
  useEffect(() => {
    if (focus) pickedAt.current = Date.now();
  }, [focus]);
  useEffect(() => {
    // Switched on again, it goes to what plays then
    if (!on) {
      seen.current = null;
      setUnsaved(null);
      return;
    }
    if (!track) {
      setUnsaved(null);
      return;
    }
    if (busy || !focusedRef.current) return;
    const next = followTrack(seen.current, track, songs, song, Date.now() - pickedAt.current < PICKED_MS);
    // The song of the quiz question being asked stays shut until it's answered
    if (next.open && isQuizSongLocked(next.open.id)) return;
    seen.current = next.seen;
    setUnsaved(next.unsaved ? track.trackName : null);
    if (next.open) onOpen(next.open);
    // onOpen is new each draw, and only the track, the songs or what Learn is doing can change the answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, busy, track?.trackName, track?.artists, songs, focusCount]);
  return unsaved;
}

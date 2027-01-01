import { useEffect, useRef, useState, type RefObject } from 'react';
import { useStore } from '../store/useStore';
import type { Song } from '../types';
import { followTrack, PICKED_MS, type Followed } from '../utils/followPlayer';
import { isQuizSongLocked } from '../utils/quizSongLock';

/**
 * Follow Spotify in Learn (LYR-612). Returns the track followed to that has no saved song, whose lyrics Learn
 * offers in place of the open song (LYR-667), else null. It stays while the player is paused.
 */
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
}): { trackName: string; artists: string } | null {
  const songs = useStore((s) => s.songs);
  const seen = useRef<Followed | null>(null);
  const pickedAt = useRef(0);
  const [unsaved, setUnsaved] = useState<{ trackName: string; artists: string } | null>(null);
  // A song picked by hand takes the offer's place until the player moves on
  const dismiss = () => {
    if (seen.current) seen.current = { ...seen.current, done: true };
    setUnsaved(null);
  };
  // Declared before the effect below, which reads it on the same pass
  useEffect(() => {
    if (!openKey) return;
    pickedAt.current = Math.max(pickedAt.current, openKey);
    if (Date.now() - openKey < PICKED_MS) dismiss();
  }, [openKey]);
  const lastSong = useRef(song?.id);
  useEffect(() => {
    if (lastSong.current && song?.id !== lastSong.current) dismiss();
    lastSong.current = song?.id;
  }, [song?.id]);
  useEffect(() => {
    if (!focus) return;
    pickedAt.current = Date.now();
    dismiss();
  }, [focus]);
  useEffect(() => {
    // Switched on again, it goes to what plays then
    if (!on) {
      seen.current = null;
      setUnsaved(null);
      return;
    }
    if (!track) return;
    if (busy || !focusedRef.current) return;
    const next = followTrack(seen.current, track, songs, song, Date.now() - pickedAt.current < PICKED_MS);
    // The song of the quiz question being asked stays shut until it's answered
    if (next.open && isQuizSongLocked(next.open.id)) return;
    seen.current = next.seen;
    setUnsaved(next.unsaved ? { trackName: track.trackName, artists: track.artists } : null);
    if (next.open) onOpen(next.open);
    // onOpen is new each draw, and only the track, the songs or what Learn is doing can change the answer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, busy, track?.trackName, track?.artists, songs, focusCount]);
  return unsaved;
}

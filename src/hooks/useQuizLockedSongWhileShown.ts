import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useReducer, useRef, useSyncExternalStore } from 'react';
import { getQuizLockedSong, subscribeQuizLockedSong } from '../utils/quizSongLock';

/**
 * useQuizLockedSong for a screen out of sight while the quiz runs, like Songs behind Learn: it keeps the
 * song it had while another screen shows and catches up once shown. Each question locked and unlocked
 * its song, drawing all of Songs again twice a question behind the quiz.
 */
export function useQuizLockedSongWhileShown(): string | null {
  const navigation = useContext(NavigationContext);
  const shown = useRef<boolean>(navigation?.isFocused() ?? true);
  const kept = useRef(getQuizLockedSong());
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const read = () => {
    if (shown.current) kept.current = getQuizLockedSong();
    return kept.current;
  };
  const value = useSyncExternalStore(subscribeQuizLockedSong, read, read);
  useEffect(() => {
    if (!navigation) return;
    const offFocus = navigation.addListener('focus', () => {
      shown.current = true;
      if (kept.current !== getQuizLockedSong()) refresh();
    });
    const offBlur = navigation.addListener('blur', () => {
      shown.current = false;
    });
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  return value;
}

import { NavigationContext } from '@react-navigation/native';
import { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { answerTimer } from '../utils/answerTimer';

/** The quizzes inside are off screen but kept, e.g. Learn's review while Song mode shows */
export const QuizAwayContext = createContext(false);
/** The quizzes inside were seen before, e.g. a review picked up where it was left, so they aren't timed */
export const QuizResumedContext = createContext(false);

/** One quiz's answer time (answerTimer). `waiting` while it isn't ready to be answered yet */
export function useAnswerTimer({ waiting = false, resumed = false }: { waiting?: boolean; resumed?: boolean }) {
  const away = useContext(QuizAwayContext);
  const resumedAround = useContext(QuizResumedContext);
  const navigation = useContext(NavigationContext);
  const [timer] = useState(() => {
    const t = answerTimer();
    if (resumed || resumedAround) t.drop();
    return t;
  });
  useEffect(() => {
    if (away) timer.away();
    else if (!waiting) timer.ready();
  }, [away, waiting, timer]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') timer.drop();
    });
    return () => subscription?.remove();
  }, [timer]);
  // Another tab or screen opened over it
  useEffect(() => navigation?.addListener('blur', () => timer.away()), [navigation, timer]);
  return timer;
}

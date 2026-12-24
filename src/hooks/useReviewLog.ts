import { useEffect, useState } from 'react';
import { loadReviewLogs, subscribeReviewLogs, type ReviewLog } from '../utils/reviewLog';

/** One saved review by its id, kept up to date as answers and Review done's result are saved */
export function useReviewLog(id: string | undefined): ReviewLog | undefined {
  const [review, setReview] = useState<ReviewLog | undefined>(undefined);
  useEffect(() => {
    if (!id) {
      setReview(undefined);
      return;
    }
    let alive = true;
    // A copy, so a log changed in place still re-renders
    const read = () => loadReviewLogs().then((logs) => {
      const found = logs.find((l) => l.id === id);
      if (alive) setReview(found ? { ...found, items: [...found.items] } : undefined);
    });
    read();
    const unsubscribe = subscribeReviewLogs(read);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [id]);
  return review;
}

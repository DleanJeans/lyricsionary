import { create } from 'zustand';
import { tooWide } from '../utils/books/coverSize';

/**
 * Shrinks a cover to 600 px wide on the phone (LYR-309). The app has no native image resizer, so a hidden
 * WebView draws it on a canvas (components/CoverShrinker), which an over-the-air update can deliver.
 * Web: coverShrink.web.ts.
 */

const TIMEOUT_MS = 20_000;

export interface ShrinkJob {
  id: number;
  cover: string;
  /** The smaller picture, or null when this one can't be resized */
  done: (small: string | null) => void;
  failed: (error: Error) => void;
}

/** The covers waiting for the WebView, the first one being drawn */
export const useShrinkJobs = create<{ jobs: ShrinkJob[] }>(() => ({ jobs: [] }));

let lastId = 0;

const drop = (id: number) => useShrinkJobs.setState((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) }));

/**
 * The cover at most 600 px wide: itself when it's that small already or can't be resized. Rejects when the
 * WebView didn't answer, so it can be tried again.
 */
export function shrinkCover(cover: string): Promise<string> {
  if (!tooWide(cover)) return Promise.resolve(cover);
  return new Promise((resolve, reject) => {
    const id = ++lastId;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(timer);
      unsubscribe();
      drop(id);
    };
    // Its time starts when it's the one being drawn, not while it waits behind others
    const watch = (jobs: ShrinkJob[]) => {
      if (timer === undefined && jobs[0]?.id === id) {
        timer = setTimeout(() => {
          finish();
          reject(new Error("The cover couldn't be resized in time."));
        }, TIMEOUT_MS);
      }
    };
    const unsubscribe = useShrinkJobs.subscribe((s) => watch(s.jobs));
    const job: ShrinkJob = {
      id,
      cover,
      done: (small) => {
        finish();
        resolve(small ?? cover);
      },
      failed: (error) => {
        finish();
        reject(error);
      },
    };
    useShrinkJobs.setState((s) => ({ jobs: [...s.jobs, job] }));
  });
}

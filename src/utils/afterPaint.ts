/**
 * Runs work once the screen has drawn what a tap changed: after the next frame, when the JS thread is
 * free. A tap's own feedback (a row turning Known, its Undo toast) shows at once, and the heavier change
 * it starts (saving the word, every list that shows it) comes right after. Resolves with the work's result.
 */
export function afterPaint<T>(work: () => T | Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () =>
      setTimeout(() => {
        try {
          Promise.resolve(work()).then(resolve, reject);
        } catch (e) {
          reject(e);
        }
      }, 0);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else run();
  });
}

/**
 * Works a text's answer out once and keeps it, until there are too many to keep: quizzes and lists ask the same
 * about each lyric line and saved meaning over and over, and an older phone takes a while over each
 */
export function cachedText<T>(compute: (text: string) => T, max = 20000): (text: string) => T {
  const cache = new Map<string, T>();
  return (text) => {
    let value = cache.get(text);
    if (value === undefined) {
      if (cache.size > max) cache.clear();
      cache.set(text, (value = compute(text)));
    }
    return value;
  };
}

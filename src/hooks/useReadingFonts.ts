import { useEffect, useRef, useState } from 'react';
import { useBookFonts } from '../store/useBookFonts';
import { useBookSettings } from '../store/useBookSettings';
import { fontCovers } from '../utils/books/bookFonts';

/**
 * The fonts the Read screen draws a book and the version beside it in (LYR-482): the one being tried or else the
 * chosen one, once it's ready, for the languages it has the letters of. `keepPlace` holds the reading place while
 * the text wraps anew.
 */
export function useReadingFonts(language: string | undefined, besideLanguage: string | undefined, keepPlace: () => (() => void) | undefined) {
  const chosen = useBookSettings((s) => s.font);
  const preview = useBookFonts((s) => s.preview);
  const ready = useBookFonts((s) => s.ready);
  const ensure = useBookFonts((s) => s.ensure);
  // On a device that only synced the choice, this downloads it
  useEffect(() => {
    if (chosen) void ensure(chosen);
  }, [chosen, ensure]);

  const wanted = preview && ready[preview] ? preview : chosen;
  const next = wanted && ready[wanted] ? wanted : '';
  const [shown, setShown] = useState(next);
  const last = useRef(next);
  useEffect(() => {
    if (last.current === next) return;
    last.current = next;
    const restore = keepPlace();
    setShown(next);
    if (!restore) return;
    const timers = [setTimeout(restore, 50), setTimeout(restore, 300)];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next]);

  const inLanguage = (l: string | undefined) => (shown && fontCovers(shown, l) ? shown : undefined);
  return { bookFamily: inLanguage(language), versionFamily: inLanguage(besideLanguage) };
}

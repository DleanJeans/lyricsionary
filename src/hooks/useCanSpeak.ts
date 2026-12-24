import { useEffect, useState } from 'react';
import { canSpeak } from '../services/textToSpeech';
import { speechLang } from '../utils/speechFallback';

/** Whether the device has a voice for the language; false until it has answered */
export function useCanSpeak(language: string | undefined): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setOk(false);
    if (!language) return;
    let cancelled = false;
    canSpeak(speechLang(language)).then(
      (yes) => !cancelled && setOk(yes),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [language]);
  return ok;
}

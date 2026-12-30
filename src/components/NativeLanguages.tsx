import React from 'react';
import { useNativeLanguages } from '../utils/nativeLanguages';
import LanguageList from './LanguageList';

/** Settings: the languages the user already knows. Their words aren't looked up on Wiktionary in the background */
export default function NativeLanguages() {
  const [native, setNative] = useNativeLanguages();
  return (
    <LanguageList
      title="Native languages"
      hint="Words in these languages aren't fetched from Wiktionary on their own, so it doesn't rate-limit you, and they're ignored in lyrics of a language you're learning, as names are. Tapping or looking one up still works."
      addLabel="Add native language"
      languages={native}
      onChange={setNative}
    />
  );
}

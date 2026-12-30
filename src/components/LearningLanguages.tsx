import React from 'react';
import { useLearningLanguages } from '../utils/learningLanguages';
import { useNativeLanguages } from '../utils/nativeLanguages';
import LanguageList from './LanguageList';

/** Settings: the languages being learned, asked first by a new profile's setup (LYR-610) */
export default function LearningLanguages() {
  const [learning, setLearning] = useLearningLanguages();
  const [native] = useNativeLanguages();
  return (
    <LanguageList
      title="Learning"
      hint="Listed first wherever you pick a language."
      addLabel="Add a language to learn"
      languages={learning}
      onChange={setLearning}
      without={native}
    />
  );
}

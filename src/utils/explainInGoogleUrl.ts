// The Explain in Google question: what a word or phrase means in a lyric line
export const explainInGoogleQuery = (word: string, language: string, line: string) =>
  `What does ${word} mean in this ${language} lyric line ${line}?`;

// Web opens it in a new tab (Google's AI answer no longer shows inside an iframe), so no igu=1
export const explainInGoogleTabUrl = (word: string, language: string, line: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(explainInGoogleQuery(word, language, line))}`;

export const explainInGoogleFrameUrl = (word: string, language: string, line: string) =>
  `https://www.google.com/search?igu=1&q=${encodeURIComponent(explainInGoogleQuery(word, language, line))}`;

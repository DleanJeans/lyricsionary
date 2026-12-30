/**
 * One made-up lyric line in the languages people learn most, for the picture of the setup (LYR-610): the language
 * learned over the native one. In three parts, the word picked out in the middle
 */
type Line = [before: string, word: string, after: string];

const LINES: Record<string, Line> = {
  English: ['The ', 'moon', ' dances on the sea'],
  Spanish: ['La ', 'luna', ' baila sobre el mar'],
  French: ['La ', 'lune', ' danse sur la mer'],
  German: ['Der ', 'Mond', ' tanzt auf dem Meer'],
  Italian: ['La ', 'luna', ' danza sul mare'],
  Portuguese: ['A ', 'lua', ' dança sobre o mar'],
  Japanese: ['', '月', 'が海の上で踊る'],
  Korean: ['', '달', '이 바다 위에서 춤춘다'],
  Chinese: ['', '月亮', '在海上跳舞'],
  Russian: ['', 'Луна', ' танцует над морем'],
  Arabic: ['', 'القمر', ' يرقص فوق البحر'],
  Hindi: ['', 'चाँद', ' समुद्र पर नाचता है'],
  Thai: ['', 'พระจันทร์', 'เต้นรำบนทะเล'],
  Vietnamese: ['', 'Trăng', ' nhảy múa trên biển'],
  Turkish: ['', 'Ay', ' denizin üstünde dans ediyor'],
  Dutch: ['De ', 'maan', ' danst op de zee'],
  Swedish: ['', 'Månen', ' dansar på havet'],
  Polish: ['', 'Księżyc', ' tańczy na morzu'],
  Danish: ['', 'Månen', ' danser på havet'],
  Greek: ['Το ', 'φεγγάρι', ' χορεύει πάνω στη θάλασσα'],
  Indonesian: ['', 'Bulan', ' menari di atas laut'],
  Norwegian: ['', 'Månen', ' danser på havet'],
  Romanian: ['', 'Luna', ' dansează pe mare'],
  Ukrainian: ['', 'Місяць', ' танцює над морем'],
};

/** The line to learn from and its translation; the translation is left out where there's no line in it */
export function setupLines(native: string, learning?: string): { language: string; line: Line; meaning?: Line } {
  const language = learning && LINES[learning] ? learning : native === 'French' ? 'Spanish' : 'French';
  return { language, line: LINES[language], meaning: language === native ? undefined : LINES[native] };
}

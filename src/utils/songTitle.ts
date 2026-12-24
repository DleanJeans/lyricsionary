/** Whether there is anything to show as the song's title: a name, an artist or a language. With nothing, the boxes stay open instead of collapsing into an empty title. */
export function hasSongTitle(songName: string, artistName: string, languages: string[]): boolean {
  return !!songName.trim() || !!artistName.trim() || languages.length > 0;
}

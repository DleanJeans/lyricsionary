// Moves the already-selected languages to the top, keeping each group's original order
export function selectedFirst<T extends { name: string }>(languages: T[], selected: string[]): T[] {
  return [...languages.filter((l) => selected.includes(l.name)), ...languages.filter((l) => !selected.includes(l.name))];
}

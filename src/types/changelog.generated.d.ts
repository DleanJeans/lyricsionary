// Written by scripts/changelog.js as Metro starts, and not committed, so it may be missing when types are checked
declare module '*changelog.generated.json' {
  const entries: import('../utils/changelog').ChangelogEntry[];
  export default entries;
}

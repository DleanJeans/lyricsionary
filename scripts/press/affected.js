// Which parts of the app a set of changed files can touch, by following imports from each screen. Used by
// scripts/press-buttons.js to press only those buttons after a push.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

// Each entry: the files its buttons start from. `sidebar` is the sidebar and the tab bar, which are on every screen
const ENTRIES = {
  sidebar: ['src/navigation/DrawerContent.tsx', 'src/navigation/CustomTabBar.tsx'],
  library: ['src/screens/LibraryScreen.tsx'],
  songs: ['src/screens/SongsScreen.tsx'],
  books: ['src/screens/BooksScreen.tsx'],
  snippets: ['src/screens/SnippetsScreen.tsx'],
  learn: ['src/screens/LearnScreen.tsx'],
  read: ['src/screens/ReadScreen.tsx'],
  editor: ['src/screens/EditorScreen.tsx'],
  words: ['src/screens/WordsScreen.tsx'],
  word: ['src/screens/WordLookupScreen.tsx'],
  history: ['src/screens/ReviewHistoryScreen.tsx'],
  changelog: ['src/screens/ChangelogScreen.tsx'],
  settings: ['src/screens/SettingsScreen.tsx'],
  // What an empty profile opens on
  setup: ['src/components/ProfileSetup.tsx'],
};

const EXTENSIONS = ['', '.web.tsx', '.web.ts', '.tsx', '.ts', '/index.tsx', '/index.ts'];

function resolveImport(from, spec, exists) {
  if (!spec.startsWith('.')) return null;
  const base = path.posix.join(path.posix.dirname(from), spec);
  for (const ext of EXTENSIONS) {
    const file = base + ext;
    if (/\.(ts|tsx)$/.test(file) && exists(file)) return file;
  }
  return null;
}

const IMPORT = /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm;

function closure(start, read, exists) {
  const seen = new Set();
  const queue = [...start];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file) || !exists(file)) continue;
    seen.add(file);
    for (const [, spec] of read(file).matchAll(IMPORT)) {
      const next = resolveImport(file, spec, exists);
      if (next) queue.push(next);
    }
  }
  return seen;
}

const onDisk = (file) => {
  try {
    return fs.statSync(path.join(ROOT, file)).isFile();
  } catch {
    return false;
  }
};
const readDisk = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// Changes that can't alter what a button does in the web app
const HARMLESS = /^(\.jest|\.maestro|e2e|\.eas|docs|extension|ticket-screenshots)\/|\.md$|\.native\.tsx?$|\.android\.tsx?$|\.ios\.tsx?$/;

/** The entries to press for these changed files: all of them when a file isn't traced to particular screens */
function affectedEntries(changed, { read = readDisk, exists = onDisk, entries = ENTRIES } = {}) {
  const graphs = Object.entries(entries).map(([name, start]) => [name, closure(start, read, exists)]);
  const names = new Set();
  for (const file of changed) {
    if (HARMLESS.test(file)) continue;
    const users = graphs.filter(([, files]) => files.has(file)).map(([name]) => name);
    // A file only the app's shell uses (App.tsx, navigation, package.json) can change anything
    if (!users.length) return Object.keys(entries);
    users.forEach((name) => names.add(name));
  }
  return Object.keys(entries).filter((name) => names.has(name));
}

module.exports = { ENTRIES, affectedEntries };

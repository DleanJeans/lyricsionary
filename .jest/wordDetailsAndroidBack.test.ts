import { readFileSync } from 'fs';
import { join } from 'path';

const screen = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
const listener = screen.slice(screen.indexOf("BackHandler.addEventListener('hardwareBackPress'"), screen.indexOf('backHandler.remove()'));

describe('Word Details: Android Back', () => {
  // The listener outlives the word it was added on, so going anywhere from its own closure went back to
  // an earlier word's page instead of the screen Word Details was opened from, e.g. Read
  it('goes where the page shown now says, not where an earlier one did', () => {
    expect(listener).toContain('cancelRef.current()');
    expect(listener).not.toContain('navigation.');
    expect(screen).toContain('cancelRef.current = handleCancel;');
  });
});

describe('Word Details: a word picked in a context card', () => {
  const openLineWord = screen.slice(screen.indexOf('const openLineWord ='), screen.indexOf('const handleCancel ='));
  const handleCancel = screen.slice(screen.indexOf('const handleCancel ='), screen.indexOf('cancelRef.current = handleCancel;'));

  // LYR-319: each picked word stacked a level, so back walked through every word before closing
  it('takes the place of the current one, keeping only where Word Details was first opened from', () => {
    expect(openLineWord).toContain('openedFrom: route.params?.openedFrom ?? { source, songId, bookId },');
    expect(openLineWord).not.toContain('from: route.params,');
    expect(screen).not.toContain('backToPage');
  });

  it('closes to that place, not to the picked word\'s song', () => {
    expect(handleCancel).toContain('const opened = route.params?.openedFrom ?? { source, songId, bookId };');
    expect(handleCancel).not.toContain("navigate('WordLookup'");
  });
});

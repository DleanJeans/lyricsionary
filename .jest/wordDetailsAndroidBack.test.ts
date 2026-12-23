import { readFileSync } from 'fs';
import { join } from 'path';

const screen = readFileSync(join(__dirname, '../src/screens/WordLookupScreen.tsx'), 'utf8');
const listener = screen.slice(screen.indexOf("BackHandler.addEventListener('hardwareBackPress'"), screen.indexOf('backHandler.remove()'));

describe('Word Details: Android Back', () => {
  // The listener outlives the word it was added on, so going anywhere from its own closure went back to
  // an earlier word's page instead of the screen Word Details was opened from, e.g. Read
  it('goes where the page shown now says, not where an earlier one did', () => {
    expect(listener).toContain('cancelRef.current()');
    expect(listener).not.toContain('backToPage');
    expect(listener).not.toContain('navigation.');
    expect(screen).toContain('cancelRef.current = handleCancel;');
  });
});

import { formatDocumentTitle, spacedRouteName } from '../src/navigation/documentTitle';

describe('web document title', () => {
  it('adds the app name after the screen name', () => {
    expect(formatDocumentTitle(undefined, { name: 'Learn' })).toBe('Learn | Lyricsionary');
  });
  it('shows the looked-up word for WordLookup', () => {
    expect(formatDocumentTitle(undefined, { name: 'WordLookup', params: { word: ' Haus ' } })).toBe('Haus | Lyricsionary');
  });
  it('spaces camelCase route names when there is no word', () => {
    expect(formatDocumentTitle(undefined, { name: 'WordLookup' })).toBe('Word Lookup | Lyricsionary');
    expect(spacedRouteName('SongsListScreen')).toBe('Songs List Screen');
    expect(spacedRouteName('Words')).toBe('Words');
  });
  it('prefers an explicit title option', () => {
    expect(formatDocumentTitle({ title: 'Custom' }, { name: 'Learn' })).toBe('Custom | Lyricsionary');
  });
});

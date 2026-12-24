import { reviewResultTarget } from '../src/utils/reviewResult';

const entry: any = { word: 'plus', contexts: [{ context: 'Y a plus rien', songId: 's1', occurrence: 1 }] };

describe('reviewResultTarget', () => {
  it('opens the saved context song at the asked line', () => {
    expect(reviewResultTarget({ entry, line: 'Y a plus rien' })).toEqual({ songId: 's1', word: 'plus', line: 'Y a plus rien', occurrence: 1 });
  });
  it('uses the unsaved line song', () => {
    expect(reviewResultTarget({ entry, line: 'Autre', unsaved: { songId: 's2', songName: 'X' } as any })?.songId).toBe('s2');
  });
  it('is null without a line or song', () => {
    expect(reviewResultTarget({ entry })).toBeNull();
    expect(reviewResultTarget({ entry: { word: 'a', contexts: [] } as any, line: 'x' })).toBeNull();
  });
});

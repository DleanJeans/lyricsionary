import { learnAddressParams, songPathFromState, startsLaunchReview } from '../src/navigation/wordUrl';
import { resumeHostedReview, getHostedReview, startReview, endReview } from '../src/navigation/reviewHost';

const learn = (params: any) => ({ routes: [{ name: 'Learn', params }] });
const address = (params: any) => songPathFromState(learn(params), () => undefined);

vi.mock('../src/navigation/navigationRef', () => ({ navigationRef: { isReady: () => false } }));
vi.mock('../src/utils/reviewProgress', () => ({ clearReviewProgress: () => {} }));
vi.mock('../src/utils/quizSongLock', () => ({ setQuizLockedSong: () => {} }));
vi.mock('../src/services/quizSongStatus', () => ({ resetQuizSongSkip: () => {}, setQuizSongStatus: () => {} }));

describe('a reload keeps the song being read (LYR-367)', () => {
  it('gives a song read while a review waits its own address, not /learn', () => {
    // The launch review opened this song by itself, then Song was tapped
    const params = { songId: 'a', byReview: true };
    const next = learnAddressParams(params, { quizShown: false, songId: 'a' });
    expect(next).toEqual({ songId: 'a', byReview: false });
    expect(startsLaunchReview(address({ ...params, ...next })!)).toBe(false);
  });
  it('gives a song open with no address of its own (e.g. from Editor) one', () => {
    expect(learnAddressParams(undefined, { quizShown: false, songId: 'a' })).toEqual({ songId: 'a', byReview: false });
  });
  it('keeps the quiz at /learn', () => {
    expect(learnAddressParams({ songId: 'a' }, { quizShown: true, songId: 'a' })).toEqual({ byReview: true });
    expect(learnAddressParams({ songId: 'a', byReview: true }, { quizShown: true, songId: 'a' })).toBeNull();
  });
  it('leaves a song that only holds the screen, or none, alone', () => {
    expect(learnAddressParams({ songId: 'a', byReview: true }, { quizShown: false, songId: 'a', placeholder: 'a' })).toBeNull();
    expect(learnAddressParams(undefined, { quizShown: false })).toBeNull();
  });
  it('brings a review carried on behind the song forward when come back to', () => {
    startReview({ dueItems: [], behind: true }, { open: false });
    expect(getHostedReview()?.behind).toBe(true);
    resumeHostedReview();
    expect(getHostedReview()?.behind).toBe(false);
    endReview();
  });
});

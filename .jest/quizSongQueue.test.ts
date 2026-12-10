import { playQuizTrackVia } from '../src/utils/quizTrackPlayback';

const URI = 'spotify:track:quiz';
let calls: string[];
let queue: string[];
const player = {
  play: async (_u: string, ms: number) => void calls.push(`play ${ms}`),
  queue: async (u: string) => void (calls.push('queue'), queue.push(u)),
  queueHead: async () => queue[0],
  skipToNext: async () => void calls.push('next'),
  seek: async (ms: number) => void calls.push(`seek ${ms}`),
  sleep: async () => {},
};

beforeEach(() => {
  calls = [];
  queue = [];
});

describe('playQuizTrackVia', () => {
  it('plays directly when nothing plays from a playlist or album', async () => {
    await playQuizTrackVia(player, URI, 0, null);
    expect(calls).toEqual(['play 0']);
  });

  it('queues the song and skips to it so the playlist carries on', async () => {
    await playQuizTrackVia(player, URI, 0, 'playlist');
    expect(calls).toEqual(['queue', 'next']);
  });

  it('seeks to the start position after skipping', async () => {
    await playQuizTrackVia(player, URI, 30000, 'album');
    expect(calls).toEqual(['queue', 'next', 'seek 30000']);
  });

  it('plays directly when earlier queued items would be skipped to first', async () => {
    queue = ['spotify:track:other'];
    await playQuizTrackVia(player, URI, 5, 'playlist');
    expect(calls).toEqual(['queue', 'play 5']);
  });
});

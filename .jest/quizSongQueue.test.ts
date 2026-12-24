import { MAX_SKIPPED_QUEUE, playQuizTrackVia } from '../src/utils/quizTrackPlayback';

const URI = 'spotify:track:quiz';
let calls: string[];
let queue: string[];
const player = {
  play: async (_u: string, ms: number) => void calls.push(`play ${ms}`),
  queue: async (u: string) => void (calls.push(`queue ${u}`), queue.push(u)),
  queueUris: async () => queue,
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
    queue = ['p1', 'p2'];
    // Spotify puts a new song ahead of the playlist's upcoming songs
    player.queue = async (u) => void (calls.push(`queue ${u}`), queue.unshift(u));
    await playQuizTrackVia(player, URI, 0, 'playlist');
    expect(calls).toEqual([`queue ${URI}`, 'next']);
  });

  it('seeks to the start position after skipping', async () => {
    player.queue = async (u) => void (calls.push(`queue ${u}`), queue.unshift(u));
    await playQuizTrackVia(player, URI, 30000, 'album');
    expect(calls).toEqual([`queue ${URI}`, 'next', 'seek 30000']);
  });

  it('skips past the user queue and queues it again behind the song, in order', async () => {
    player.queue = async (u) => {
      calls.push(`queue ${u}`);
      // The new song goes after the user's songs and before the playlist's
      queue.splice(2, 0, u);
    };
    queue = ['u1', 'u2', 'p1', 'p2'];
    await playQuizTrackVia(player, URI, 0, 'playlist');
    expect(calls).toEqual([`queue ${URI}`, 'next', 'next', 'next', 'queue u1', 'queue u2']);
  });

  it('queues the song that was playing right behind the quiz song, ahead of the user queue', async () => {
    player.queue = async (u) => {
      calls.push(`queue ${u}`);
      queue.splice(1, 0, u);
    };
    queue = ['u1', 'p1'];
    await playQuizTrackVia(player, URI, 0, 'playlist', 'playing');
    expect(calls).toEqual([`queue ${URI}`, 'next', 'next', 'queue playing', 'queue u1']);
  });

  it("doesn't queue the playing song again when it is the quiz song", async () => {
    player.queue = async (u) => void (calls.push(`queue ${u}`), queue.unshift(u));
    await playQuizTrackVia(player, URI, 0, 'playlist', URI);
    expect(calls).toEqual([`queue ${URI}`, 'next']);
  });

  it('plays directly when too many songs are queued', async () => {
    const many = Array.from({ length: MAX_SKIPPED_QUEUE + 1 }, (_, i) => `u${i}`);
    player.queue = async (u) => void (calls.push(`queue ${u}`), queue.splice(many.length, 0, u));
    queue = [...many, 'p1'];
    await playQuizTrackVia(player, URI, 5, 'playlist');
    expect(calls).toEqual([`queue ${URI}`, 'play 5']);
  });
});

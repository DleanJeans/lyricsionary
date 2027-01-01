import { readFileSync } from 'fs';
import { join } from 'path';
import { MIN_VIDEO_HEIGHT, videoHeight } from '../src/utils/youtube';

const source = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

describe("Learn's YouTube video (LYR-670)", () => {
  it('stays as wide as its box on a narrow phone, and is never shorter than YouTube allows', () => {
    expect(videoHeight(328)).toBe(MIN_VIDEO_HEIGHT);
    expect(videoHeight(480)).toBe(270);
    // An aspect ratio with a minimum height widened the video past the box's right edge
    expect(source('components/YouTubeVideo.tsx')).not.toMatch(/frame: \{[^}]*aspectRatio/);
  });

  it('scrolls up with the header rows instead of pinning them', () => {
    expect(source('screens/LearnScreen.tsx')).toMatch(/pinned: searchOpen \|\| markMode \|\| settingsOpen \|\| \(lineByLine/);
  });

  it('has a note that can be dismissed', () => {
    expect(source('components/YouTubeVideo.tsx')).toMatch(/accessibilityLabel="Dismiss"/);
  });

  it('picks its video with a round YouTube button like Spotify\'s (LYR-674)', () => {
    const video = source('components/YouTubeVideo.tsx');
    expect(video).toMatch(/style=\{\[musicButton[\s\S]*?<MusicSourceIcon source="youtube"/);
    expect(video).not.toMatch(/>Change video</);
    expect(source('components/SpotifyMenu.tsx')).toMatch(/style=\{\[musicButton/);
  });
});

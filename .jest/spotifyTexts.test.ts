// @ts-nocheck
import fs from 'fs';
import path from 'path';

// Phone shows short labels; wide web shows only the name and keeps the explanation as a hover tooltip
describe('Spotify card wording', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/components/SpotifyConnect.tsx'), 'utf8');
  it('has short phone labels and name-only web labels', () => {
    expect(src).toContain("autoplay: 'Autoplay from Songs'");
    expect(src).toContain("songMode: 'Song mode (plays quiz song from start)'");
    expect(src).toContain("songMode: 'Song mode' }");
  });
  it('keeps the long explanations as tooltips', () => {
    expect(src).toContain('Autoplay a song when opening it from Songs');
    expect(src).toContain('listening quizzes pause it');
  });
});

import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// LYR-346: Review's setup had a wider gap under All | Songs | Books with a song open in Songs' Learn than in Books'
describe("Songs' and Books' Review share their components", () => {
  const learn = read('src/screens/LearnScreen.tsx');
  const books = read('src/screens/BookLearnScreen.tsx');
  const pane = read('src/components/HostedReviewPane.tsx');

  it('draws the header above the review with ReviewHeader, never its own', () => {
    expect(pane).toContain('<ReviewHeader>');
    expect(learn).toContain('<ReviewHeader>');
    expect(learn).not.toContain('noSongHeader');
    for (const screen of [learn, books]) expect(screen).toContain('<ReviewSwitches');
  });

  it('opens the review through HostedReviewSession', () => {
    expect(books).toContain('<HostedReviewPane');
    expect(pane).toContain('<HostedReviewSession');
    expect(learn).toContain('<HostedReviewSession');
    expect(learn).not.toContain('<ReviewSession');
  });
});

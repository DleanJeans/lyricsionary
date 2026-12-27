import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

// LYR-346: Review's setup had a wider gap under its source switch with a song open than without one
describe("Learn's Review shares its components with and without a song", () => {
  const learn = read('src/screens/LearnScreen.tsx');
  const pane = read('src/components/HostedReviewPane.tsx');

  it('draws the header above the review with ReviewHeader, never its own', () => {
    expect(pane).toContain('<ReviewHeader>');
    expect(learn).toContain('<ReviewHeader>');
    expect(learn).not.toContain('noSongHeader');
    expect(learn).toContain('<ReviewSwitches');
  });

  it('opens the review through HostedReviewSession', () => {
    expect(learn).toContain('<HostedReviewPane');
    expect(pane).toContain('<HostedReviewSession');
    expect(learn).toContain('<HostedReviewSession');
    expect(learn).not.toContain('<ReviewSession');
  });
});

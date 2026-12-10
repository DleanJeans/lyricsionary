// @ts-nocheck
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (f: string) => readFileSync(join(__dirname, '..', '.github', 'workflows', f), 'utf8');

describe('ntfy success alerts carry the commit message', () => {
  it('web deployed shows the commit and no URL in the body', () => {
    const lines = read('web.yml').split('\n');
    const i = lines.findIndex((l) => l.includes('Title: Lyricsionary: web deployed'));
    expect(lines[i + 1]).toContain('-d "$commit"');
    expect(lines[i + 1]).not.toContain('url');
  });
  it('preview build ready', () => {
    const line = read('eas.yml').split('\n').find((l) => l.includes('outputs.zip-filename }}" "https://ntfy.sh'))!;
    expect(line).toContain('$commit');
  });
});

describe('OTA alert title prefix', () => {
  it('uses Lyricsionary', () => {
    expect(read('eas.yml')).toContain('ntfy-title: Lyricsionary');
  });
});

describe('ntfy alerts have no commit hash', () => {
  it.each(['web.yml', 'eas.yml'])('%s', (f) => {
    expect(read(f)).not.toContain('GITHUB_SHA:0:7');
  });
});

describe('ntfy titles are capitalized', () => {
  it.each(['web.yml', 'eas.yml'])('%s', (f) => {
    expect(read(f)).not.toContain('Title: lyricsionary:');
  });
});

describe('ntfy alerts use an em dash after the commit message', () => {
  it.each(['web.yml', 'eas.yml'])('%s', (f) => {
    expect(read(f)).not.toContain('$commit - ');
  });
});

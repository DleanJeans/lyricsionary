// @ts-nocheck
import { readFileSync } from 'fs';
import { join } from 'path';

const eas = readFileSync(join(__dirname, '..', '.github', 'workflows', 'eas.yml'), 'utf8');

describe('eas.yml has no label triggers (each billed job rounds up to a minute)', () => {
  it('does not run on pull_request labels', () => {
    expect(eas).not.toContain('pull_request:');
    expect(eas).not.toContain("github.event.label.name");
  });
  it('skips the shared Check labels job', () => {
    expect(eas).toContain('skip-check-labels: true');
    expect(eas).not.toContain('ota-label');
  });
});

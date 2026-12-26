import fs from 'fs';
import path from 'path';

// LYR: on web, stock Reanimated runs every layout transition by scaling the element from its old size to
// its new one, which stretched the Read header when Book Display Settings opened. patches/ takes the scale out.
const dir = path.dirname(require.resolve('react-native-reanimated/package.json'));
const files = ['src/layoutReanimation/web/animationsManager.ts', 'lib/module/layoutReanimation/web/animationsManager.js'];

describe('layout transitions on web', () => {
  it.each(files)('never scale an element (%s)', (file) => {
    const code = fs.readFileSync(path.join(dir, file), 'utf8');
    expect(code).toContain('scaleX: 1,');
    expect(code).toContain('scaleY: 1,');
    expect(code).not.toContain('snapshot.width / rect.width');
    expect(code).not.toContain('snapshot.height / rect.height');
  });
});

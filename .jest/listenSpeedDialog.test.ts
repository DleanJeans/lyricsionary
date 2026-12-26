import fs from 'fs';
import path from 'path';

// LYR-487: the speed button and the Listening settings' Speed row open one speed dialog
const read = (file: string) => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');

describe('reading speed dialog', () => {
  it('opens from the listening bar and from the settings, and silences the arrow keys while open', () => {
    const screen = read('screens/ReadScreen.tsx');
    expect(screen.match(/setSpeedOpen\(true\)/g)).toHaveLength(2);
    expect(screen).toContain('useListenKeys(listener, !speedOpen && ');
    expect(screen).toContain('{speedOpen && <ListenSpeedDialog');
  });

  it('keeps your quick speeds on every device, as the speed is', () => {
    expect(read('services/platformSettings.ts')).toContain("'listenRate', 'listenSpeeds'");
  });
});

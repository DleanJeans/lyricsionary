import { readFileSync } from 'fs';
import { join } from 'path';

const source = readFileSync(join(__dirname, '../src/screens/LearnScreen.tsx'), 'utf8');

test('the song loading cover never clips the header (LYR-365)', () => {
  // No guessed header height: the switch row and long names make it taller
  const style = source.slice(source.indexOf('  loadingOverlay: {'), source.indexOf('  loadingText: {'));
  expect(style).toContain('top: 0,');
  // Inside the view under the phone header; wide layouts start it under the measured header
  const main = source.indexOf('style={isWide ? styles.wideMain : styles.narrowMain}');
  expect(source.indexOf('styles.loadingOverlay')).toBeGreaterThan(main);
  expect(source).toContain('isWide && { top: wideHeaderHeight }');
  expect(source).toContain('setWideHeaderHeight(e.nativeEvent.layout.height)');
});

// @ts-nocheck
import fs from 'fs';
import path from 'path';
import { weekCaption } from '../src/utils/activity';

// LYR-47: the three stat tiles fold into one line under the 7-day chart, and each bar shows its count
describe('sidebar progress week', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/components/ProgressStats.tsx'), 'utf8');

  it('says the week in one line', () => {
    expect(weekCaption({ answers: 491, saved: 100 })).toBe('491 answers · 100 words saved in 7 days');
    expect(weekCaption({ answers: 1, saved: 1 })).toBe('1 answer · 1 word saved in 7 days');
    expect(weekCaption({ answers: 0, saved: 3 })).toBe('3 words saved in 7 days');
    expect(weekCaption({ answers: 12, saved: 0 })).toBe('12 answers in 7 days');
  });

  it('has no stat tiles', () => {
    expect(src).not.toMatch(/<Stat |function Stat\(/);
  });

  it('shows each day’s count above its bar', () => {
    const chart = src.slice(src.indexOf('function WeekChart'), src.indexOf('export default'));
    expect(chart).toMatch(/d\.answers > 0 && \(\s*<Text style=\{styles\.chartCount\}/);
    expect(chart.indexOf('styles.chartCount')).toBeLessThan(chart.indexOf('styles.chartBar,'));
  });
});

// LYR-47: time in the app is a table: Today and 7 days columns, a row per language and a Total row
describe('time in the app table', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/components/UsageTime.tsx'), 'utf8');
  it('has a header with both columns and a Total row', () => {
    expect(src).toMatch(/>Today</);
    expect(src).toMatch(/>7 days</);
    expect(src).toMatch(/name="Total"/);
  });
  it('right-aligns the time cells in fixed-width columns', () => {
    expect(src).toMatch(/cell: \{ textAlign: 'right'/);
    expect(src).toMatch(/today: \{ minWidth: TODAY_WIDTH/);
    expect(src).toMatch(/week: \{ minWidth: WEEK_WIDTH/);
  });
});

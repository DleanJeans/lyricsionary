import { clampSidebarWidth, SIDE_NAV_MAX_WIDTH } from '../src/hooks/useLayout';

// Word Detail pads its left by the live sidebar width, so that width must stay a sane number
describe('sidebar width used by Word Detail', () => {
  it('stays within the max', () => {
    expect(clampSidebarWidth(9999)).toBe(SIDE_NAV_MAX_WIDTH);
  });
});

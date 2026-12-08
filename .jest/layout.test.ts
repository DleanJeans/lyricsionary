jest.mock('react-native', () => ({ useWindowDimensions: () => ({ width: 1000 }) }));
import * as layout from '../src/hooks/useLayout';

describe('web layout', () => {
  it('has no max content width, so wide screens use the full width', () => {
    expect((layout as Record<string, unknown>).MAX_CONTENT_WIDTH).toBeUndefined();
    expect(layout.SIDE_NAV_WIDTH).toBe(220);
  });
});

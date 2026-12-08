import { autoGrowWeb } from '../src/utils/autoGrowInput';

describe('autoGrowWeb', () => {
  beforeEach(() => { (globalThis as any).document = {}; });
  afterEach(() => { delete (globalThis as any).document; });

  it('sets height to the scroll height', () => {
    const el = { style: { height: '' }, scrollHeight: 30 };
    autoGrowWeb(el);
    expect(el.style.height).toBe('30px');
  });
  it('ignores missing elements', () => {
    expect(() => autoGrowWeb(null)).not.toThrow();
  });
});

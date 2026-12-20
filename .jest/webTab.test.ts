import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

describe('openWebPage on web', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('has no Web tab and opens a browser tab instead of navigating', async () => {
    const open = vi.fn();
    (globalThis as any).window = { open };
    const { HAS_WEB_TAB, openWebPage } = await import('../src/utils/webTab');
    const navigate = vi.fn();
    const setWebUrl = vi.fn();
    openWebPage({ navigate }, 'https://example.com', setWebUrl);
    expect(HAS_WEB_TAB).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(setWebUrl).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener');
  });

  it('navigates to the Web tab in the app', async () => {
    vi.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
    const { HAS_WEB_TAB, openWebPage } = await import('../src/utils/webTab');
    const navigate = vi.fn();
    const setWebUrl = vi.fn();
    openWebPage({ navigate }, 'https://example.com', setWebUrl);
    expect(HAS_WEB_TAB).toBe(true);
    expect(setWebUrl).toHaveBeenCalledWith('https://example.com');
    expect(navigate).toHaveBeenCalledWith('Web');
  });
});

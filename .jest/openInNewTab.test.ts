import { describe, expect, it, vi } from 'vitest';
import { canOpenInNewTab, openInNewTab } from '../src/utils/openInNewTab';

describe('openInNewTab', () => {
  it('only allows http(s) urls', () => {
    expect(canOpenInNewTab('https://genius.com/x')).toBe(true);
    expect(canOpenInNewTab('about:blank')).toBe(false);
    expect(canOpenInNewTab('')).toBe(false);
  });
  it('opens a new tab', () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    openInNewTab('https://a.com');
    expect(open).toHaveBeenCalledWith('https://a.com', '_blank', 'noopener,noreferrer');
    vi.unstubAllGlobals();
  });
});

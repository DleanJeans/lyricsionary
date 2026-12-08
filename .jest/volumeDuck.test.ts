import { createVolumeDucker, duckedVolume } from '../src/utils/volumeDuck';

function setup(volume: number | null = 80, opts: { failSet?: boolean } = {}) {
  let current = volume;
  const sets: number[] = [];
  const ducker = createVolumeDucker({
    getVolume: async () => current,
    setVolume: async (v) => {
      if (opts.failSet) throw new Error('403');
      sets.push(v);
      current = v;
    },
    ratio: 0.3,
    restoreDelayMs: 700,
    maxDuckMs: 20000,
  });
  return { ducker, sets, volume: () => current };
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('volume ducking for listening replays', () => {
  it('lowers the volume and restores the original after the clip ends', async () => {
    const { ducker, sets, volume } = setup(80);
    await ducker.duck();
    expect(volume()).toBe(24);
    await ducker.restore();
    jest.advanceTimersByTime(700);
    await flush();
    expect(volume()).toBe(80);
    expect(sets).toEqual([24, 80]);
  });

  it('rapid replays keep the original volume, not the lowered one', async () => {
    const { ducker, volume } = setup(60);
    await ducker.duck();
    await ducker.duck();
    await ducker.restore();
    jest.advanceTimersByTime(300);
    await ducker.duck(); // replayed right after the clip ended: stays ducked
    jest.advanceTimersByTime(1000);
    await flush();
    expect(volume()).toBe(18);
    expect(ducker.saved()).toBe(60);
    await ducker.restore();
    jest.advanceTimersByTime(700);
    await flush();
    expect(volume()).toBe(60);
  });

  it('restores right away when the quiz goes', async () => {
    const { ducker, volume } = setup(50);
    await ducker.duck();
    await ducker.restoreNow();
    expect(volume()).toBe(50);
    expect(ducker.saved()).toBeNull();
  });

  it('restores on its own if the clip never reports its end', async () => {
    const { ducker, volume } = setup(90);
    await ducker.duck();
    jest.advanceTimersByTime(20000);
    await flush();
    expect(volume()).toBe(90);
  });

  it('does nothing when the volume cannot be read or is already low', async () => {
    for (const v of [null, 3]) {
      const { ducker, sets } = setup(v);
      await ducker.duck();
      await ducker.restoreNow();
      expect(sets).toEqual([]);
    }
  });

  it('never throws and forgets the original when setting the volume fails', async () => {
    const { ducker } = setup(70, { failSet: true });
    await expect(ducker.duck()).resolves.toBeUndefined();
    expect(ducker.saved()).toBeNull();
    await expect(ducker.restoreNow()).resolves.toBeUndefined();
  });

  it('rounds and clamps the lowered volume', () => {
    expect(duckedVolume(33, 0.3)).toBe(10);
    expect(duckedVolume(100, 2)).toBe(100);
  });
});

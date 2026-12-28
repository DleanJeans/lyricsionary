/** The phone's storage in memory, under every profile. It stays over a restart of the app (vi.resetModules) */
export const disk: Map<string, string> = ((globalThis as any).__disk ??= new Map<string, string>());
/** Keys that can't be read just now */
export const unreadable: Set<string> = ((globalThis as any).__unreadable ??= new Set<string>());

const read = (key: string) => {
  if (unreadable.has(key)) throw new Error(`Can't read ${key}`);
  return disk.get(key) ?? null;
};

export default {
  getItem: async (key: string) => read(key),
  setItem: async (key: string, value: string) => void disk.set(key, value),
  removeItem: async (key: string) => void disk.delete(key),
  mergeItem: async (key: string, value: string) => void disk.set(key, JSON.stringify({ ...JSON.parse(disk.get(key) ?? '{}'), ...JSON.parse(value) })),
  getAllKeys: async () => [...disk.keys()],
  multiGet: async (keys: string[]) => keys.map((key) => [key, read(key)] as [string, string | null]),
  multiSet: async (pairs: [string, string][]) => pairs.forEach(([key, value]) => disk.set(key, value)),
  multiRemove: async (keys: string[]) => keys.forEach((key) => disk.delete(key)),
  multiMerge: async () => {},
};

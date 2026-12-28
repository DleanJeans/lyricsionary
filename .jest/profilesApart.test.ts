import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PROFILE_DATABASES } from '../src/services/profiles/databases';

// LYR-602: nothing in the app may get round the open profile's own storage

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.tsx?$/.test(f.name) ? [`${dir}/${f.name}`] : []));
const sources = [...files('src'), 'App.tsx', 'index.ts'].map((file) => ({ file, text: readFileSync(file, 'utf8') }));
const having = (pattern: RegExp) => sources.filter((s) => pattern.test(s.text)).map((s) => s.file);

describe('Profiles stay apart (LYR-602)', () => {
  it("gives the whole phone app the open profile's storage, and only services/profiles the phone's", () => {
    const { resolver } = createRequire(import.meta.url)('../metro.config.js');
    const resolve = (from: string, platform: string) =>
      resolver.resolveRequest({ originModulePath: `${process.cwd()}/${from}`, resolveRequest: () => ({ filePath: 'the package' }) }, '@react-native-async-storage/async-storage', platform).filePath.replace(`${process.cwd()}/`, '');
    for (const platform of ['android', 'ios']) {
      for (const from of ['src/store/useStore.ts', 'src/services/storageWrites.ts', 'App.tsx', 'node_modules/x/index.js']) expect(resolve(from, platform)).toBe('src/services/profiles/scopedAsyncStorage.ts');
      for (const from of ['src/services/profiles/scopedAsyncStorage.ts', 'src/services/profiles/rawStore.ts']) expect(resolve(from, platform)).toBe('the package');
    }
    expect(resolve('src/store/useStore.ts', 'web')).toBe('src/services/webAsyncStorage.ts');
  });

  it("keeps the phone's own storage to the two files that look after profiles", () => {
    expect(having(/from '@react-native-async-storage\/async-storage'/).filter((f) => f.startsWith('src/services/profiles/')).sort()).toEqual([
      'src/services/profiles/rawStore.ts',
      'src/services/profiles/scopedAsyncStorage.ts',
      // Only asks whether storage is scoped
      'src/services/profiles/switchProfile.ts',
    ]);
    expect(having(/async-storage\/async-storage\//)).toEqual([]);
  });

  it("keeps files in the open profile's folder", () => {
    expect(having(/Paths\.document|documentDirectory/).sort()).toEqual(['src/services/profiles/folder.ts', 'src/services/profiles/rawStore.ts']);
  });

  it('deletes every database of a removed profile on web', () => {
    const named = sources.flatMap((s) => [...s.text.matchAll(/createWebStore(?:<[^(]*>)?\('([^']+)'/g)].map((m) => m[1]));
    expect(named.sort()).toEqual([...PROFILE_DATABASES].sort());
    expect(having(/createIdbStore(<[^(]*>)?\(/).sort()).toEqual(['src/services/idb.ts', 'src/services/profiles/rawStore.web.ts', 'src/services/webStore.ts']);
  });
});

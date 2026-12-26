import { readFileSync } from 'node:fs';

const read = (file: string) => readFileSync(file, 'utf8');
const storage = 'node_modules/@react-native-async-storage/async-storage/android/src/main/java/com/reactnativecommunity/asyncstorage';

describe("Android storage doesn't delete or cap what's saved (LYR-475)", () => {
  it('never deletes the database because opening it failed', () => {
    const supplier = read(`${storage}/ReactDatabaseSupplier.java`);
    const open = supplier.slice(supplier.indexOf('boolean ensureDatabase()'), supplier.indexOf('public synchronized SQLiteDatabase get()'));
    expect(open).toContain('getWritableDatabase()');
    expect(open).not.toContain('deleteDatabase()');
  });

  it('keeps a copy of a database found corrupted', () => {
    const supplier = read(`${storage}/ReactDatabaseSupplier.java`);
    expect(supplier).toContain('DATABASE_VERSION, new KeepCorruptCopy(context))');
  });

  it('reads a row bigger than 2 MB and has room for more than 6 MB', () => {
    expect(read(`${storage}/AsyncStorageModule.java`)).toContain('setWindow(new CursorWindow(');
    expect(read('plugins/withJVMMemory.js')).toContain("setGradleProperty('AsyncStorage_db_size_in_MB', '100')");
  });

  it("doesn't restart for an update under a reimport", () => {
    expect(read('src/services/resumeUpdate.ts')).toContain('useReimports.getState().parts');
  });
});

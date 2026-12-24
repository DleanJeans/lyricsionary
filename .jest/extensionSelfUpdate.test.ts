import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(__dirname, '..');

// self-update.js run with a stand-in for chrome, the build on disk and session storage given by the test
function load(
  disk: {
    build: string;
  },
  session: Record<string, any> = {},
) {
  const chrome = {
    runtime: {
      getURL: (file: string) => file,
      reload: vi.fn(),
    },
    storage: {
      session: {
        get: async () => ({
          ...session,
        }),
        set: async (values: Record<string, any>) => Object.assign(session, values),
      },
    },
    alarms: {
      onAlarm: {
        addListener: vi.fn(),
      },
      get: async () => undefined,
      create: vi.fn(),
    },
    tabs: {
      remove: vi.fn(async () => {}),
    },
  };
  const context = vm.createContext({
    chrome,
    fetch: async () => ({
      json: async () => ({
        ...disk,
      }),
    }),
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'extension/src/self-update.js'), 'utf8'), context);
  const check = () => vm.runInContext('reloadIfUpdated()', context) as Promise<void>;
  return {
    chrome,
    session,
    check,
  };
}

describe('extension self-update', () => {
  it('reloads only once the build on disk changes', async () => {
    const disk = {
      build: 'a',
    };
    const { chrome, check } = load(disk);
    await check();
    await check();
    expect(chrome.runtime.reload).not.toHaveBeenCalled();
    disk.build = 'b';
    await check();
    expect(chrome.runtime.reload).toHaveBeenCalledTimes(1);
  });

  it('waits for a lookup or translation, then closes idle DeepL tabs', async () => {
    const session: Record<string, any> = {
      loadedBuild: 'a',
      deeplTabs: {
        7: {
          pending: {
            id: '1',
          },
        },
      },
    };
    const { chrome, check } = load(
      {
        build: 'b',
      },
      session,
    );
    await check();
    expect(chrome.runtime.reload).not.toHaveBeenCalled();
    session.deeplTabs = {
      7: {
        pending: null,
      },
    };
    await check();
    expect(chrome.tabs.remove).toHaveBeenCalledWith(7);
    expect(chrome.runtime.reload).toHaveBeenCalled();
  });
});

// The updater downloading a stand-in build from a folder (curl reads file:// too)
describe.skipIf(process.platform === 'win32')('extension/update-mac.sh', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lyr-update-'));
  const dir = path.join(tmp, 'installed');
  const publish = (files: Record<string, string>) => {
    const out = path.join(tmp, 'build');
    fs.rmSync(out, {
      recursive: true,
      force: true,
    });
    fs.mkdirSync(out);
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(out, name), text);
    fs.mkdirSync(path.join(tmp, 'site/extension'), {
      recursive: true,
    });
    const zip = path.join(tmp, 'site/extension/lyricsionary-chrome.zip');
    fs.rmSync(zip, {
      force: true,
    });
    execFileSync(
      'zip',
      [
        '-qr',
        zip,
        '.',
      ],
      {
        cwd: out,
      },
    );
  };
  const update = (target = dir) =>
    execFileSync(
      'bash',
      [
        path.join(root, 'extension/update-mac.sh'),
        'update',
        target,
      ],
      {
        env: {
          ...process.env,
          LYRICSIONARY_URL: `file://${tmp}/site`,
        },
        stdio: 'pipe',
      },
    ).toString();
  const manifest = '{"name":"Lyricsionary Importer"}';

  afterAll(() =>
    fs.rmSync(tmp, {
      recursive: true,
      force: true,
    }),
  );

  it('installs, updates, and does nothing for the same build', () => {
    publish({
      'manifest.json': manifest,
      'build.json': '{"build":"a"}',
      'old.js': '1',
    });
    expect(update()).toContain('Updated');
    expect(update()).toBe('');
    publish({
      'manifest.json': manifest,
      'build.json': '{"build":"b"}',
      'new.js': '2',
    });
    expect(update()).toContain('Updated');
    expect(fs.readdirSync(dir).sort()).toEqual([
      'build.json',
      'manifest.json',
      'new.js',
    ]);
  });

  it('leaves a folder with other files alone', () => {
    const other = path.join(tmp, 'other');
    fs.mkdirSync(other);
    fs.writeFileSync(path.join(other, 'mine.txt'), 'keep');
    expect(() => update(other)).toThrow(/other files/);
    expect(fs.readdirSync(other)).toEqual([
      'mine.txt',
    ]);
  });
});

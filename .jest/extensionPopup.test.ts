import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(__dirname, '..');

// popup.js run with stand-ins for chrome and the few DOM calls it makes before and on the first button press
async function openPopup(url = 'https://genius.com/song') {
  const element = () => {
    const listeners: Record<string, () => void> = {};
    return {
      innerHTML: '',
      textContent: '',
      className: '',
      children: [] as any[],
      appendChild(child: any) {
        this.children.push(child);
      },
      addEventListener: (type: string, fn: () => void) => {
        listeners[type] = fn;
      },
      click: () => listeners.click?.(),
      insertAdjacentHTML: vi.fn(),
    };
  };
  const main = element();
  const version = element();
  const executeScript = vi.fn(async () => [
    {
      result: undefined,
    },
  ]);
  const chrome = {
    runtime: {
      getManifest: () => ({
        version: '1.2.3',
      }),
    },
    scripting: {
      executeScript,
    },
    tabs: {
      query: async () => [
        {
          id: 1,
          url,
          title: 'A song',
        },
      ],
    },
  };
  const context = vm.createContext({
    chrome,
    Intl,
    URL,
    URLSearchParams,
    window: {
      location: {
        search: '',
      },
    },
    document: {
      getElementById: (id: string) => (id === 'main' ? main : version),
      createElement: element,
    },
    LYRICSIONARY_APP_URL: 'https://lyricsionary.expo.app/',
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'extension/src/popup.js'), 'utf8'), context);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return {
    main,
    version,
    executeScript,
  };
}

describe('extension popup', () => {
  it('shows the version and reads nothing until the button is pressed', async () => {
    const { main, version, executeScript } = await openPopup();
    expect(version.textContent).toBe('v1.2.3');
    expect(executeScript).not.toHaveBeenCalled();
    const [read] = main.children;
    expect(read.innerHTML).toContain('Read this page');
    read.click();
    expect(executeScript).toHaveBeenCalled();
  });

  it('offers no button on a page that cannot be read', async () => {
    const { main, version } = await openPopup('chrome://extensions');
    expect(version.textContent).toBe('v1.2.3');
    expect(main.children).toHaveLength(0);
    expect(main.innerHTML).toContain('Open a lyrics page first');
  });
});

import { useBookFonts } from '../src/store/useBookFonts';
import { useBookSettings } from '../src/store/useBookSettings';
import * as files from '../src/services/bookFontFiles';

vi.mock('../src/services/bookFontFiles', () => ({
  loadBookFontFiles: vi.fn(async () => {}),
  loadBookFontSample: vi.fn(async () => {}),
  deleteBookFontFiles: vi.fn(async () => {}),
}));
vi.mock('../src/store/useBookSettings', async () => {
  const { create } = await import('zustand');
  return { useBookSettings: create<any>((set) => ({ font: '', fonts: [], set })) };
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// LYR-482: trying, adding and removing a book font
describe('book fonts store', () => {
  it('deletes the files of a font that was only tried', async () => {
    useBookFonts.getState().tryOut('Lora');
    await settle();
    expect(useBookFonts.getState().preview).toBe('Lora');
    useBookFonts.getState().done();
    await settle();
    expect(useBookFonts.getState().preview).toBeNull();
    expect(files.deleteBookFontFiles).toHaveBeenCalledTimes(1);
  });

  it('adds, chooses and removes a font', async () => {
    vi.mocked(files.deleteBookFontFiles).mockClear();
    await useBookFonts.getState().add('Literata');
    expect(useBookSettings.getState()).toMatchObject({ font: 'Literata', fonts: ['Literata'] });
    useBookFonts.getState().done();
    await settle();
    expect(files.deleteBookFontFiles).not.toHaveBeenCalled();
    useBookFonts.getState().remove('Literata');
    expect(useBookSettings.getState()).toMatchObject({ font: '', fonts: [] });
    useBookFonts.getState().done();
    await settle();
    expect(files.deleteBookFontFiles).toHaveBeenCalledTimes(1);
  });

  it('adds nothing that was cancelled or failed to download', async () => {
    const adding = useBookFonts.getState().add('Merriweather');
    useBookFonts.getState().cancel('Merriweather');
    await adding;
    vi.mocked(files.loadBookFontFiles).mockRejectedValueOnce(new Error('offline'));
    await useBookFonts.getState().add('PT Serif');
    expect(useBookSettings.getState().fonts).toEqual([]);
    expect(useBookFonts.getState().failed['PT Serif']).toBe(true);
  });
});

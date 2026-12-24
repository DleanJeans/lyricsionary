import AsyncStorage from '@react-native-async-storage/async-storage';
import { flushWrites } from '../src/services/storageWrites';
import { READ_VIEW_KEY, useReadingFocus } from '../src/store/useReadingFocus';

vi.mock('@react-native-async-storage/async-storage', async () => ({
  default: (await vi.importActual<any>('@react-native-async-storage/async-storage/jest/async-storage-mock')).default,
}));

describe('Read screen view after a reload', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useReadingFocus.setState({ hidden: false, coverMini: false });
  });

  it('comes back with the UI hidden and the cover shrunk', async () => {
    useReadingFocus.getState().setHidden(true);
    useReadingFocus.getState().setCoverMini(true);
    await flushWrites();
    useReadingFocus.setState({ hidden: false, coverMini: false });
    await useReadingFocus.getState().load();
    expect(useReadingFocus.getState().hidden).toBe(true);
    expect(useReadingFocus.getState().coverMini).toBe(true);
  });

  it('keeps the defaults with nothing or junk saved', async () => {
    await useReadingFocus.getState().load();
    expect(useReadingFocus.getState().coverMini).toBe(false);
    await AsyncStorage.setItem(READ_VIEW_KEY, '{oops');
    await useReadingFocus.getState().load();
    expect(useReadingFocus.getState().hidden).toBe(false);
  });
});

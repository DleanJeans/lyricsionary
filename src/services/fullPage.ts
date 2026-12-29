import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { create } from 'zustand';

/**
 * iPhone: a full page screenshot is being made (LYR-628, modules/full-page-screenshot). The phone draws the page's own
 * layers, so a list has to draw the rows it would leave out, and drops them again after.
 */
export const useFullPage = create<{ on: boolean }>(() => ({ on: false }));

/** The phone says when it's done; a list never stays this long in case it doesn't */
const LONGEST_MS = 10_000;

/** The tallest page is 14,400 points, about 20 screens of an iPhone, which can all be on one side of the list's place */
export const FULL_PAGE_SCREENS = 20;
const LIST_PROPS = { windowSize: 2 * FULL_PAGE_SCREENS + 1, maxToRenderPerBatch: 20 };

/** For a FlatList, after its own props */
export const useFullPageList = (): typeof LIST_PROPS | undefined => useFullPage((s) => (s.on ? LIST_PROPS : undefined));

interface FullPageModule {
  addListener(event: 'onCapture', listener: (event: { capturing: boolean }) => void): unknown;
}
// Null in a build from before the module was added, which still gets this code over the air
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<FullPageModule>('FullPageScreenshot') : null;

let timer: ReturnType<typeof setTimeout> | undefined;
native?.addListener('onCapture', ({ capturing }) => {
  clearTimeout(timer);
  if (capturing) timer = setTimeout(() => useFullPage.setState({ on: false }), LONGEST_MS);
  useFullPage.setState({ on: capturing });
});

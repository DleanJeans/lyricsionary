import { Platform } from 'react-native';

/** Only iPhones with a notch or a Dynamic Island have a top inset this tall (an iPad's is 24, a home button phone's 20) */
const NOTCHED_INSET = 44;
/** iOS reports a taller inset than the notch or the island covers, so a header can start this far inside it */
const UNUSED_BELOW_NOTCH = 4;

/** Where a header at the top of a screen starts: `gap` under the status bar, or just inside an iPhone's notch inset (LYR-548) */
export function headerTop(insetTop: number, gap = 12): number {
  if (Platform.OS === 'ios' && insetTop >= NOTCHED_INSET) return insetTop - UNUSED_BELOW_NOTCH;
  return insetTop + gap;
}

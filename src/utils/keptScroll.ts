/** The least height a scroll view's content needs for the scroll to stay where it is (KeptScrollView) */
export const heightToKeep = (offset: number, viewport: number): number => Math.max(0, Math.ceil(offset + viewport));

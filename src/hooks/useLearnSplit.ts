import { useRef, useState } from 'react';
import { clampSplitWidth } from '../utils/splitWidth';
import { usePersistedState } from './usePersistedState';
import { useResizeDrag } from './useResizeDrag';

/**
 * Learn's wide split: the right panel's width, resized by dragging the line beside it. One saved width,
 * so Songs' and Books' Learn split the same way. `rightWidth` is 0 until the line has been dragged.
 */
export function useLearnSplit() {
  const [storedRightWidth, setStoredRightWidth] = usePersistedState('@lyricsionary_learn_split_width', 0, (v): v is number => typeof v === 'number');
  const [mainWidth, setMainWidth] = useState(0);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const rightWidth = clampSplitWidth(dragWidth ?? storedRightWidth, mainWidth);
  const dragStart = useRef(0);
  const rightWidthRef = useRef(0);
  rightWidthRef.current = rightWidth || Math.round(mainWidth * 0.4);
  const mainWidthRef = useRef(0);
  mainWidthRef.current = mainWidth;
  const splitResizer = useResizeDrag({
    onStart: () => {
      dragStart.current = rightWidthRef.current;
    },
    // The right panel grows as the line moves left
    onMove: (dx) => setDragWidth(clampSplitWidth(dragStart.current - dx, mainWidthRef.current)),
    onEnd: (dx) => {
      const w = clampSplitWidth(dragStart.current - dx, mainWidthRef.current);
      setDragWidth(null);
      setStoredRightWidth(w);
    },
  });
  return { rightWidth, setMainWidth, splitResizer };
}

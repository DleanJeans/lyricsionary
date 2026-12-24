import { useCallback, useSyncExternalStore } from 'react';
import { bridgeWidth, onWordRects } from '../utils/phraseBridge';
import BridgeUnderline, { type PhraseBridgeProps } from './BridgeUnderline';

/** The underline of a justified phrase across the gap after one of its words (LYR-351) */
export default function PhraseBridge({ line, from, to, ...underline }: PhraseBridgeProps) {
  const width = useCallback(() => bridgeWidth(line, from, to), [line, from, to]);
  return <BridgeUnderline {...underline} width={useSyncExternalStore(onWordRects, width, width)} />;
}

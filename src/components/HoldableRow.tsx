import React, { useEffect, useRef } from 'react';
import { Platform, TouchableOpacity, type TouchableOpacityProps } from 'react-native';

/** A row whose long press (and, on web, right-click) runs onHold */
export default function HoldableRow({ onHold, ...props }: TouchableOpacityProps & { onHold: () => void }) {
  const ref = useRef<any>(null);
  const hold = useRef(onHold);
  hold.current = onHold;
  useEffect(() => {
    const node = ref.current as HTMLElement | null;
    if (Platform.OS !== 'web' || !node?.addEventListener) return;
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      hold.current();
    };
    node.addEventListener('contextmenu', onContextMenu);
    return () => node.removeEventListener('contextmenu', onContextMenu);
  }, []);
  return <TouchableOpacity ref={ref} {...props} onLongPress={onHold} />;
}

import React, { useEffect, useRef } from 'react';
import { Platform, TouchableOpacity, type TouchableOpacityProps } from 'react-native';

/**
 * A row whose long press (and, on web, right-click) runs onHold. On web, onHoverChange tells when the mouse
 * comes onto the row and leaves it, for buttons that show on hover
 */
export default function HoldableRow({ onHold, onHoverChange, ...props }: TouchableOpacityProps & { onHold: () => void; onHoverChange?: (hovered: boolean) => void }) {
  const ref = useRef<any>(null);
  const hold = useRef(onHold);
  hold.current = onHold;
  const hover = useRef(onHoverChange);
  hover.current = onHoverChange;
  useEffect(() => {
    const node = ref.current as HTMLElement | null;
    if (Platform.OS !== 'web' || !node?.addEventListener) return;
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      hold.current();
    };
    const onEnter = () => hover.current?.(true);
    const onLeave = () => hover.current?.(false);
    node.addEventListener('contextmenu', onContextMenu);
    node.addEventListener('mouseenter', onEnter);
    node.addEventListener('mouseleave', onLeave);
    return () => {
      node.removeEventListener('contextmenu', onContextMenu);
      node.removeEventListener('mouseenter', onEnter);
      node.removeEventListener('mouseleave', onLeave);
    };
  }, []);
  return <TouchableOpacity ref={ref} {...props} onLongPress={onHold} />;
}

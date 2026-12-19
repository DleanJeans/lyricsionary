/**
 * Web: tracks the mouse over a line block with pointerenter/pointerleave, which don't fire when the mouse moves
 * onto something inside the block. A Pressable's onHoverIn/onHoverOut can't be used here: react-native-web ends a
 * Pressable's hover as soon as the mouse is over a Pressable inside it, so the hover buttons (Pressables) vanished
 * the moment the mouse reached them
 */
export function lineBlockHover(setHovered: (hovered: boolean) => void) {
  // A tap on a touch screen isn't a hover
  const mouse = (e: PointerLike) => e.nativeEvent?.pointerType !== 'touch';
  return {
    onPointerEnter: (e: PointerLike) => {
      if (mouse(e)) setHovered(true);
    },
    onPointerLeave: (e: PointerLike) => {
      if (mouse(e)) setHovered(false);
    },
  };
}

type PointerLike = {
  nativeEvent?: {
    pointerType?: string;
  };
};

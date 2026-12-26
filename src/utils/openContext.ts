interface ContextCard {
  uid: number;
  isNew?: boolean;
}

/**
 * The one context card open in Word Editor's Meanings tab, or undefined when all are folded. It is the card tapped
 * last, else the one the lookup opened onto, else the new or first one. A card folded with its arrow stays
 * folded until it's opened again (LYR-426). `shown` leaves out the contexts that aren't drawn
 */
export function openContextUid(
  all: ContextCard[],
  shown: ContextCard[],
  { openUid, foldedUid, anchorUid, openByDefault }: { openUid?: number; foldedUid?: number; anchorUid?: number; openByDefault: boolean }
): number | undefined {
  const uid =
    openByDefault && shown.length === 1
      ? shown[0].uid
      : openUid !== undefined && all.some((b) => b.uid === openUid)
        ? openUid
        : anchorUid ?? (openByDefault ? (shown.find((b) => b.isNew) ?? shown[0])?.uid : undefined);
  return uid === foldedUid ? undefined : uid;
}

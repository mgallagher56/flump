import { useState } from "react";

/**
 * Whether a sheet is a card, decided as it opens and kept until it opens again. iOS still draws a
 * sheet while it slides or fades away, so a window resized while it was up must not change it then.
 */
export function useShapeAtOpening(visible: boolean, roomy: boolean): boolean {
  const [shape, setShape] = useState({ visible, asCard: roomy });
  if (shape.visible === visible) {
    return shape.asCard;
  }
  const asCard = visible ? roomy : shape.asCard;
  setShape({ visible, asCard });
  return asCard;
}

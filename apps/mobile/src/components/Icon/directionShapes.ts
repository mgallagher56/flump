/**
 * The direction glyphs (spec 3.5: chevrons, arrows, the tick, the cross, minus and search), which stay with lucide on every
 * platform (W6, G16), copied as plain path data so the app needs no lucide dependency (E12 S4). From
 * lucide-react 1.74.0, ISC licence (https://lucide.dev/license), drawn on a 24 by 24 grid with a
 * 2 point round stroke. Every other glyph is a stamp glyph from `@flump/icons/native` (M3). Plain
 * data (one type import, erased): web's `mobileNavParity.test.tsx` checks each against
 * lucide-react's own shape.
 */
import type { DirectionIconName } from "./iconNames";

/** Each glyph's `<path>` data, in lucide's order. */
export const DIRECTION_SHAPES: Readonly<Record<DirectionIconName, ReadonlyArray<string>>> = {
  "chevron-right": ["m9 18 6-6-6-6"],
  "chevron-left": ["m15 18-6-6 6-6"],
  // The Home hero's change line (E12 S5), as web's HeroFigure delta.
  "arrow-up": ["m5 12 7-7 7 7", "M12 19V5"],
  "arrow-down": ["M12 5v14", "m19 12-7 7-7-7"],
  "arrow-right": ["M5 12h14", "m12 5 7 7-7 7"],
  "chevron-up": ["m18 15-6-6-6 6"],
  "chevron-down": ["m6 9 6 6 6-6"],
  check: ["M20 6 9 17l-5-5"],
  x: ["M18 6 6 18", "m6 6 12 12"],
  minus: ["M5 12h14"],
  search: ["m21 21-4.34-4.34", "M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0"],
};

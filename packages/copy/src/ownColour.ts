/** A person's own colour (Flump Plus). A file of its own, so only the wheel's code carries it. */

/** The wheel under "Your own". */
export const OWN_COLOUR = {
  hue: "Colour",
  strength: "Strength",
  note: "Flump makes your colour lighter or darker where it needs to, so you can read every word.",
  sample: "How your colour looks in light and dark",
  light: "Light",
  dark: "Dark",
  button: "Button",
  save: "Use this colour",
} as const;

/** Names for the way round the wheel, each up to its last degree, for a screen reader. */
const HUE_NAMES: ReadonlyArray<readonly [upTo: number, name: string]> = [
  [15, "Pink"],
  [40, "Red"],
  [75, "Orange"],
  [115, "Yellow"],
  [160, "Green"],
  [205, "Teal"],
  [275, "Blue"],
  [320, "Purple"],
  [360, "Pink"],
];

/** The nearest plain name of a colour, from 0 to 360 round the wheel. */
export const hueName = (hue: number): string =>
  HUE_NAMES.find(([upTo]) => hue <= upTo)?.[1] ?? "Pink";

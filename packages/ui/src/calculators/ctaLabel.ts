const TRAILING_ARROWS = ["->", "→", "›", "»", ">"] as const;

/**
 * Calculators draw their own arrow icon after the sign-up label, so a caller's label that already
 * ends in an arrow ("Interactive preview →") would show two. Strip any trailing arrow characters.
 * A loop rather than one regex, so a long run of spaces cannot make it slow (CodeQL
 * js/polynomial-redos).
 */
export const ctaLabel = (text: string): string => {
  let label = text.trimEnd();
  for (;;) {
    const arrow = TRAILING_ARROWS.find((a) => label.endsWith(a));
    if (arrow === undefined) {
      return label;
    }
    label = label.slice(0, -arrow.length).trimEnd();
  }
};

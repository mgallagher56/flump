/** 16% in hex: a clear press that leaves the words as dark as they were. */
const FAINT = "29";

/**
 * Android's ripple for a face with rounded corners. It is drawn over the face, clipped to the
 * corners (a background ripple is square and lights them), so it is drawn over the words too: a
 * solid colour there fades them. Faint, and in the words' own ink, it tints only the face.
 */
export const pressInk = (ink: string): { color: string; foreground: true } => ({
  color: `${ink}${FAINT}`,
  foreground: true,
});

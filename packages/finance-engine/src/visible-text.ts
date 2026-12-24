/** Characters that end a line or drive a screen, and the braille blank: each stands for a gap. */
const BREAKS = /[\p{Cc}\p{Zl}\p{Zp}\u2800]/gu;

/**
 * Characters that draw nothing on a screen but that a language model still reads: format characters
 * (zero-width, direction marks, soft hyphens and the "tag" copies of A to Z), blank fillers,
 * variation selectors, private use characters, broken halves of a pair, code points that are never
 * characters, and three blanks no category covers (object replacement, Khitan filler, null notehead).
 */
const HIDDEN =
  /[\u{16FE4}\p{Cf}\p{Co}\p{Cs}\p{Default_Ignorable_Code_Point}\p{Noncharacter_Code_Point}\uFFFC\u{1D159}]/gu;

/**
 * User-typed text as a person sees it, on one line. Used on everything a connected AI app reads, so
 * a name cannot carry words its owner cannot see. An emoji made of several joined ones comes apart.
 */
export function visibleText(text: string): string {
  return text.replaceAll(BREAKS, " ").replaceAll(HIDDEN, "").replaceAll(/\s+/g, " ").trim();
}

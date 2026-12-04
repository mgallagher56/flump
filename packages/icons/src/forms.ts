/**
 * How a stamp glyph is drawn (W6, G16; docs/design/app-redesign/PRODUCTION-PLAN.md). Every glyph
 * in `svg/` is a list of parts on a 24-unit grid, each with a role; both forms are drawn from the
 * same parts, on web (`web.generated.ts`) and on native (`native.generated.ts`, for
 * react-native-svg):
 *
 *   role     line form            solid form (the default)
 *   body     stroked, 2 units     filled, plus a 2-unit stroke so the silhouette matches the line
 *   stem     stroked, 2 units     stroked in ink, 2.5 units (or the part's own weight)
 *   detail   stroked, 2 units     cut out of the ink, 1.75 units (or the part's own weight)
 *   hole     stroked, 2 units     cut out of the ink as a filled shape
 *   slash    stroked, 2 units     inked at 2.2 units over a 4.4-unit cut, so it stands clear
 *
 * The line form is for filled primary buttons and forced colours. Both forms are drawn at
 * `GLYPH_SCALE` about the centre, so the 2-unit outline of a body stays inside the 24-unit box.
 */

export type GlyphRole = "body" | "stem" | "detail" | "hole" | "slash";
export type GlyphForm = "solid" | "line";

export const GLYPH_ROLES: ReadonlyArray<GlyphRole> = ["body", "stem", "detail", "hole", "slash"];

/** Stroke widths in grid units. A stem's or a detail's own weight replaces its default. */
export const GLYPH_WEIGHTS = {
  line: 2,
  body: 2,
  stem: 2.5,
  detail: 1.75,
  slashInk: 2.2,
  slashCut: 4.4,
} as const;

export const GLYPH_SCALE = 0.92;

/** The transform that draws the parts at `GLYPH_SCALE` about the centre of the 24-unit box. */
export const GLYPH_TRANSFORM = `translate(12 12) scale(${GLYPH_SCALE}) translate(-12 -12)`;

/*
 * PROTOTYPE ONLY (app design prototypes branch, never merged): the take B stamp icons, drawn from
 * iconArtwork.ts. `IconArt` inlines one glyph for the sheet; `ArtStyles` turns every glyph into CSS
 * masks so the prototype screens show the same drawings in place of the library glyphs.
 *
 * Forced colours: the sheet's icons carry the plain line glyph, shown only there; on the screens
 * the mask switches to the line form in the system text colour.
 */
import { type FC, useId } from "react";
import {
  type ArtVariant,
  artSvg,
  GLYPHS,
  type Glyph,
  lucideClasses,
  variantFor,
} from "./iconArtwork";

export const IconArt: FC<{ glyph: Glyph; size: number; variant?: ArtVariant }> = ({
  glyph,
  size,
  variant,
}) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <span
      className="art"
      data-art={glyph.lucide}
      data-art-tone={glyph.tone}
      data-size={size}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: our own static path data, no input.
      dangerouslySetInnerHTML={{
        __html: artSvg(glyph, variant ?? variantFor(size), { id, plain: true, size }),
      }}
      style={{ width: size, height: size }}
    />
  );
};

/** A glyph on its grid with the keylines, line form or solid form, for the construction panel. */
export const ArtOnGrid: FC<{ glyph: Glyph; form: "line" | "small"; px: number }> = ({
  glyph,
  form,
  px,
}) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const ticks = Array.from({ length: 25 }, (_, i) => i);
  return (
    <span className="art-grid" style={{ width: px, height: px }}>
      <svg aria-hidden="true" focusable="false" height={px} viewBox="0 0 24 24" width={px}>
        <g className="art-grid__lines">
          {ticks.map((i) => (
            <path d={`M${i} 0V24M0 ${i}H24`} key={i} />
          ))}
        </g>
        <g className="art-grid__keys">
          <rect height="20" width="20" x="2" y="2" />
          <rect height="18" rx="2" width="18" x="3" y="3" />
          <circle cx="12" cy="12" r="9" />
        </g>
      </svg>
      <span
        className="art-grid__glyph"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: our own static path data, no input.
        dangerouslySetInnerHTML={{ __html: unscaled(artSvg(glyph, form, { id, size: px })) }}
      />
    </span>
  );
};

/** On the grid the glyph is shown at its true grid size (no 0.92 inset). */
const unscaled = (svg: string) =>
  svg.replaceAll("translate(12 12) scale(0.92) translate(-12 -12)", "");

/* ------------------------------------------------------------------ the screens' stylesheet */

const uri = (svg: string) =>
  `url("data:image/svg+xml,${svg
    .replace(/"/g, "'")
    .replace(/%/g, "%25")
    .replace(/#/g, "%23")
    .replace(/</g, "%3C")
    .replace(/>/g, "%3E")}")`;

const L2 = 'html[data-proto-level="2"]';
const ALL = GLYPHS.flatMap(lucideClasses)
  .map((c) => `.${c}`)
  .join(",");
/** Where a glyph stays a plain line: on a filled primary button. */
const PLAIN = '[data-variant="primary"]';
/** Icon tiles and the bottom bar's icons: the ring form, the small form below 24px. */
const TILE = ":is([data-tile-tone],[data-proto-nav-icon])";

const buildCss = (): string => {
  const perGlyph = GLYPHS.map((g) => {
    const sel = lucideClasses(g)
      .map((c) => `svg.${c}`)
      .join(",");
    const v = (variant: ArtVariant) => uri(artSvg(g, variant, { ink: "black" }));
    return `:is(${sel}){--art-s:${v("small")};--art-r:${v("ring")};--art-k:${v("specks")};--art-l:${v("line")};}`;
  }).join("\n");
  // The sheets keep today's library stamp beside the new set for comparison.
  // The :not(#…) matches every glyph; it only lifts these rules above the older stamp styles
  // (round four and five), whose long selectors would otherwise keep their paper disc.
  const glyph = `svg:is(${ALL}):not(.proto-sheet__tile *):not(#proto-art-lift)`;
  return `
${perGlyph}
@media not (forced-colors: active) {
  /* Inline icons: the solid glyph in the text's own colour, no disc. */
  ${L2} ${glyph}:not(${PLAIN} *) {
    background: currentColor !important;
    -webkit-mask: var(--art-s) center / 100% 100% no-repeat;
    mask: var(--art-s) center / 100% 100% no-repeat;
    padding: 0 !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    filter: none !important;
    scale: 1 !important;
  }
  ${L2} ${glyph} > * { visibility: hidden; }
  /* Filled primary buttons: the plain line form. */
  ${L2} ${PLAIN} ${glyph} {
    background: currentColor !important;
    -webkit-mask: var(--art-l) center / 100% 100% no-repeat;
    mask: var(--art-l) center / 100% 100% no-repeat;
  }
  /* Tiles: flat ink straight on the surface, no paper seal; the ring from 24px. */
  ${L2} ${TILE}:has(> ${glyph}) {
    container-type: inline-size;
    background: none !important;
    box-shadow: none !important;
    border: 0 !important;
  }
  ${L2} ${TILE} > ${glyph} {
    width: 100% !important;
    height: 100% !important;
    color: var(--t-ink) !important;
    background: var(--t-ink) !important;
    -webkit-mask-image: var(--art-r);
    mask-image: var(--art-r);
  }
  @container (max-width: 23px) {
    ${L2} ${TILE} > ${glyph} { -webkit-mask-image: var(--art-s); mask-image: var(--art-s); }
  }
  @container (min-width: 36px) {
    ${L2} ${TILE} > ${glyph} { -webkit-mask-image: var(--art-k); mask-image: var(--art-k); }
  }
}
@media (forced-colors: active) {
  ${L2} ${glyph} {
    forced-color-adjust: none;
    background: CanvasText !important;
    -webkit-mask: var(--art-l) center / 100% 100% no-repeat;
    mask: var(--art-l) center / 100% 100% no-repeat;
  }
  ${L2} ${glyph} > * { visibility: hidden; }
}
`;
};

let cached: string | null = null;

/** The stylesheet that puts the take B glyphs on every prototype screen at level 2. */
export const ArtStyles: FC = () => {
  cached ??= buildCss();
  // biome-ignore lint/security/noDangerouslySetInnerHtml: generated from our own path data.
  return <style data-proto-art="" dangerouslySetInnerHTML={{ __html: cached }} />;
};

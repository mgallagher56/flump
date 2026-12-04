/**
 * The runtime behind every generated web glyph (`web.generated.ts`). A glyph takes the props call
 * sites give lucide-react glyphs, so a call site changes its import path only.
 *
 * Forms: with no `form`, both forms render, the line form hidden by its `display="none"` attribute,
 * so the solid form shows wherever no stylesheet says otherwise; the web app's stylesheet
 * (`@repo/ui` app-look.css) shows the line form instead inside filled primary buttons and under
 * forced colours (A2, R9). `form="solid"` or `form="line"` draws that form alone. Ink is `currentColor` only (the `color` prop sets the CSS colour it reads);
 * the solid form cuts its details out with an SVG mask whose id comes from `useId`, so two of the
 * same glyph on one page never share a mask. No gradient, no filter: the stamp supplies the
 * material.
 */
import { createElement, useId } from "react";
import type { ComponentType, ReactNode, Ref, SVGProps } from "react";
import { GLYPH_TRANSFORM, GLYPH_WEIGHTS } from "./forms.js";
import type { GlyphForm, GlyphRole } from "./forms.js";

/** One part: role, path data and, for a stem or a detail, its solid-form weight. */
export type GlyphPart = readonly [role: GlyphRole, d: string, weight?: number];

export interface GlyphProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {
  /** Width and height, as lucide's `size` (default 24). */
  size?: number | string;
  /** The line form's stroke width; the solid form keeps its own weights and ignores it. */
  strokeWidth?: number | string;
  /** Accepted for lucide parity and ignored. */
  absoluteStrokeWidth?: boolean;
  /** Sets the CSS colour the glyph inks with (`currentColor`), as lucide's `color`. */
  color?: string;
  /**
   * `solid` or `line` draws that form alone. Omitted, both render and the solid form shows unless
   * a stylesheet switches to the line form (filled primary buttons, forced colours).
   */
  form?: GlyphForm;
  ref?: Ref<SVGSVGElement>;
}

/**
 * Any glyph a stamp or an icon slot takes: a stamp glyph from this package, or a lucide-react
 * direction glyph (chevrons, arrows, close, tick, external link, minus), which stay with the library.
 */
export type IconComponent = ComponentType<GlyphProps>;

export type GlyphComponent = ComponentType<GlyphProps> & {
  /** The glyph's parts, as in its SVG source (the stamp sheet and the parity tests read them). */
  readonly parts: ReadonlyArray<GlyphPart>;
};

interface GlyphSpec {
  /** The lucide component it replaces. */
  readonly name: string;
  /** lucide's class names for it: `lucide-<kebab name>` and any aliases. */
  readonly classes: string;
  readonly parts: ReadonlyArray<GlyphPart>;
}

const INK = "currentColor";
const ROUND = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

const path = (key: number, d: string, props: SVGProps<SVGPathElement>) =>
  createElement("path", { key, d, ...props });

const stroked = (width: number | string, stroke: string) => ({
  fill: "none",
  stroke,
  strokeWidth: width,
  ...ROUND,
});

function lineParts(parts: ReadonlyArray<GlyphPart>, width: number | string): ReactNode {
  return createElement(
    "g",
    { transform: GLYPH_TRANSFORM, ...stroked(width, INK) },
    parts.map(([, d], i) => path(i, d, {})),
  );
}

function solidParts(parts: ReadonlyArray<GlyphPart>, maskId: string): Array<ReactNode> {
  const cuts: Array<ReactNode> = [];
  const ink: Array<ReactNode> = [];
  const slashInk: Array<ReactNode> = [];
  parts.forEach(([role, d, w], i) => {
    if (role === "body") {
      ink.push(
        path(i, d, {
          fill: INK,
          stroke: INK,
          strokeWidth: GLYPH_WEIGHTS.body,
          strokeLinejoin: "round",
        }),
      );
    } else if (role === "stem") {
      ink.push(path(i, d, stroked(w ?? GLYPH_WEIGHTS.stem, INK)));
    } else if (role === "detail") {
      cuts.push(path(i, d, stroked(w ?? GLYPH_WEIGHTS.detail, "black")));
    } else if (role === "hole") {
      cuts.push(path(i, d, { fill: "black" }));
    } else {
      cuts.push(path(i, d, stroked(GLYPH_WEIGHTS.slashCut, "black")));
      slashInk.push(path(i, d, stroked(GLYPH_WEIGHTS.slashInk, INK)));
    }
  });
  const inked = createElement("g", { key: "ink", transform: GLYPH_TRANSFORM }, ink);
  if (cuts.length === 0) {
    return [inked];
  }
  return [
    createElement(
      "mask",
      {
        key: "mask",
        id: maskId,
        maskUnits: "userSpaceOnUse",
        x: 0,
        y: 0,
        width: 24,
        height: 24,
      },
      createElement("rect", { width: 24, height: 24, fill: "white" }),
      createElement("g", { transform: GLYPH_TRANSFORM }, cuts),
    ),
    createElement("g", { key: "masked", mask: `url(#${maskId})` }, inked),
    slashInk.length > 0
      ? createElement("g", { key: "slash", transform: GLYPH_TRANSFORM }, slashInk)
      : null,
  ];
}

/** Builds one glyph component. Pure, so a bundler drops every glyph a page does not import. */
export function createGlyph({ name, classes, parts }: GlyphSpec): GlyphComponent {
  function Glyph({
    size = 24,
    strokeWidth = GLYPH_WEIGHTS.line,
    absoluteStrokeWidth: _absolute,
    color,
    form,
    className,
    style,
    children,
    ...rest
  }: GlyphProps) {
    // useId gives `«r0»` or `_r_0_`; keep only characters every `url(#…)` reader accepts.
    const maskId = `glyph${useId().replaceAll(/[^A-Za-z0-9_-]/g, "")}`;
    const labelled = rest["aria-label"] !== undefined || rest["aria-labelledby"] !== undefined;
    return createElement(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": labelled ? undefined : true,
        "data-form": form ?? "auto",
        className: className ? `lucide ${classes} ${className}` : `lucide ${classes}`,
        style: color === undefined ? style : { ...style, color },
        ...rest,
      },
      form === "line" ? lineParts(parts, strokeWidth) : null,
      form === "solid" ? solidParts(parts, maskId) : null,
      form === undefined
        ? [
            createElement(
              "g",
              { key: "solid", "data-glyph-form": "solid" },
              solidParts(parts, maskId),
            ),
            createElement(
              "g",
              { key: "line", "data-glyph-form": "line", display: "none" },
              lineParts(parts, strokeWidth),
            ),
          ]
        : null,
      children,
    );
  }
  Glyph.displayName = name;
  Glyph.parts = parts;
  return Glyph;
}

// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { CircleAlert, Home, House, Settings, webGlyphs, Zap } from "./web.generated.js";
import type { GlyphComponent } from "./web.generated.js";

const byName: Record<string, GlyphComponent> = webGlyphs;
const glyphs = Object.entries(byName).filter(([name, glyph]) => glyph.displayName === name);

const paints = (markup: string) =>
  [...markup.matchAll(/\s(fill|stroke)="([^"]*)"/g)].map((m) => m[2]);

/** Splits a render into its mask (cut-out shapes, drawn in black and white) and its ink. */
function split(markup: string) {
  const masks = [...markup.matchAll(/<mask\b[\s\S]*?<\/mask>/g)].map((m) => m[0]);
  return { masks, ink: masks.reduce((rest, mask) => rest.replace(mask, ""), markup) };
}

describe("every glyph's render", () => {
  it.each(glyphs)(
    "%s inks with currentColor only, with no gradient, filter or image",
    (_, Glyph) => {
      for (const form of ["solid", "line"] as const) {
        const markup = renderToStaticMarkup(<Glyph form={form} />);
        expect(markup).not.toMatch(
          /<(linearGradient|radialGradient|filter|pattern|image|style|use)\b/,
        );
        expect(markup).not.toMatch(/filter=|url\((?!#glyph)/);
        const { masks, ink } = split(markup);
        for (const paint of paints(ink)) {
          expect(["none", "currentColor"]).toContain(paint);
        }
        expect(paints(ink)).toContain("currentColor");
        for (const mask of masks) {
          for (const paint of paints(mask)) {
            expect(["white", "black", "none"]).toContain(paint);
          }
        }
        if (form === "line") {
          expect(masks).toEqual([]);
        }
      }
    },
  );
});

describe("mask ids", () => {
  it("are unique when the same glyph renders twice, and each glyph reads its own mask", () => {
    const markup = renderToStaticMarkup(
      <>
        <CircleAlert />
        <CircleAlert />
        <Settings />
      </>,
    );
    const ids = [...markup.matchAll(/<mask id="([^"]+)"/g)].map((m) => m[1]);
    const refs = [...markup.matchAll(/mask="url\(#([^)]+)\)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(refs).toEqual(ids);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });

  it("are left out when a glyph has nothing to cut", () => {
    expect(renderToStaticMarkup(<Zap />)).not.toContain("<mask");
  });
});

describe("forms", () => {
  it("with no form renders both, the line form hidden, so the solid form shows with no stylesheet", () => {
    const markup = renderToStaticMarkup(<Settings />);
    expect(markup).toContain('data-form="auto"');
    const solid = markup.match(/<g data-glyph-form="solid">[\s\S]*?<\/g><\/g>/)?.[0] ?? "";
    expect(solid).toContain("<mask");
    expect(markup).toMatch(/<g data-glyph-form="line" display="none"><g transform=/);
    expect(markup.match(/data-glyph-form="/g)).toHaveLength(2);
  });

  it("with a form renders that form alone", () => {
    for (const form of ["solid", "line"] as const) {
      const markup = renderToStaticMarkup(<Settings form={form} />);
      expect(markup).toContain(`data-form="${form}"`);
      expect(markup).not.toContain("data-glyph-form");
    }
    expect(renderToStaticMarkup(<Settings form="line" />)).not.toContain("<mask");
  });
});

describe("lucide props", () => {
  it("takes size, className, aria-hidden and focusable as lucide does, with lucide's class names", () => {
    const markup = renderToStaticMarkup(
      <Home size={16} className="x" aria-hidden="false" focusable="false" />,
    );
    expect(markup).toMatch(/^<svg [^>]*width="16" height="16"/);
    expect(markup).toContain('class="lucide lucide-house lucide-home x"');
    expect(markup).toContain('aria-hidden="false"');
    expect(markup).toContain('focusable="false"');
  });

  it("is hidden from assistive technology unless it is labelled", () => {
    expect(renderToStaticMarkup(<House />)).toContain('aria-hidden="true"');
    const labelled = renderToStaticMarkup(<House aria-label="Home" />);
    expect(labelled).not.toContain("aria-hidden");
    expect(labelled).toContain('aria-label="Home"');
  });

  it("keeps the solid weights whatever strokeWidth says; the line form takes strokeWidth", () => {
    expect(renderToStaticMarkup(<House form="solid" strokeWidth={1.5} />)).toBe(
      renderToStaticMarkup(<House form="solid" />),
    );
    const line = renderToStaticMarkup(<House form="line" strokeWidth={1.5} />);
    expect(line).toContain('stroke-width="1.5"');
    expect(line).toContain('data-form="line"');
  });

  it("inks with the colour prop through currentColor and drops absoluteStrokeWidth", () => {
    const markup = renderToStaticMarkup(<House color="red" absoluteStrokeWidth />);
    expect(markup).toContain('style="color:red"');
    expect(markup).not.toMatch(/absolute/i);
  });
});

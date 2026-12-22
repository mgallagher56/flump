// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const css = fs.readFileSync(path.resolve(__dirname, "index.css"), "utf8");

/** Returns the CSS with every top-level `@layer name { ... }` block (and its body) removed. */
const stripLayerBlocks = (source: string): string => {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const m = /@layer\s+[\w\s,-]*\{/.exec(source.slice(i));
    if (!m) {
      out += source.slice(i);
      break;
    }
    out += source.slice(i, i + m.index);
    let depth = 1;
    let j = i + m.index + m[0].length;
    while (j < source.length && depth > 0) {
      if (source[j] === "{") {
        depth++;
      } else if (source[j] === "}") {
        depth--;
      }
      j++;
    }
    i = j;
  }
  return out;
};

const unlayered = stripLayerBlocks(css);

describe("apps/web index.css", () => {
  it("widens the word gaps of every heading as the heading text styles do", () => {
    const rule = css.match(/h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain("word-spacing: 0.12em;");
  });

  it("global focus-visible rule exists, is unlayered and uses the focusRing token", () => {
    expect(unlayered).toMatch(/:focus-visible\s*\{[^}]*outline-style:\s*solid/);
    expect(unlayered).toMatch(/:focus-visible\s*\{[^}]*var\(--colors-border-focus-ring\)/);
    expect(css.lastIndexOf(":focus-visible")).toBeGreaterThan(css.indexOf("@layer base"));
  });

  it("global focus rule does not set outline-offset (component offsets survive) and honours opt-out", () => {
    const rule = /\[tabindex\]:not\(\[tabindex="-1"\]\)[\s\S]*?:focus-visible\s*\{([^}]*)\}/.exec(
      unlayered,
    );
    expect(rule).not.toBeNull();
    expect(rule?.[1]).not.toMatch(/outline-offset/);
    expect(unlayered).toContain("[data-focus-managed]");
  });

  it("checkbox focus ring uses the focusRing token, not the 1.60:1 rgba shadow", () => {
    expect(css).not.toContain("rgba(99, 99, 241, 0.35)");
    expect(css).toMatch(
      /\[data-flp-checkbox\]\):focus-visible\s*\{[^}]*--colors-border-focus-ring/,
    );
  });

  it("checked checkbox fill uses primary-solid with the foreground tick", () => {
    expect(css).toMatch(/:checked\s*\{[^}]*background-color:\s*var\(--colors-primary-solid[^}]*\}/);
    expect(css).not.toMatch(/border-left:\s*2px solid #ffffff/);
  });

  it("checked checkbox border stays primary, not primary-solid", () => {
    const checked = css.match(/:checked\s*\{[^}]*\}/)?.[0] ?? "";
    expect(checked).toMatch(/border-color:\s*var\(--colors-primary,/);
    expect(checked).not.toMatch(/border-color:\s*var\(--colors-primary-solid/);
  });

  it("scroll-padding-top and scroll-padding-bottom are declared outside @layer", () => {
    expect(unlayered).toContain("scroll-padding-top");
    expect(unlayered).toContain("scroll-padding-bottom");
    expect(unlayered).toMatch(
      /max-width:\s*1023\.98px\)\s*\{\s*html\s*\{[^}]*scroll-padding-bottom/,
    );
  });

  it("reduced motion keeps spinners animating with a pulse, not iteration-count 1", () => {
    expect(unlayered).toContain("[data-spinner]");
    expect(unlayered).toMatch(/@keyframes flp-spinner-pulse/);
    expect(unlayered).toMatch(/\[data-spinner\][\s\S]*?animation-iteration-count:\s*infinite/);
  });

  it("maps fills and the text on them to system colour pairs in forced colours", () => {
    const block = css.match(/@media \(forced-colors: active\)\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(block).toMatch(/--colors-primary-solid:\s*ButtonFace/);
    expect(block).toMatch(/--colors-primary-foreground:\s*ButtonText/);
    expect(block).toMatch(/--colors-surface-contrast:\s*Canvas;/);
    expect(block).toMatch(/--colors-text-on-contrast:\s*CanvasText/);
    expect(block).toMatch(/--colors-surface-hero:\s*Canvas;/);
    expect(block).toMatch(/--colors-text-on-hero:\s*CanvasText/);
    expect(block).toMatch(/--colors-text-hero-figure:\s*CanvasText/);
  });

  it("lights the canvas with a faint primary glow at the top, never fixed, gone in forced colours and print", () => {
    // App redesign 2.10: 1400 by 520px, centred 160px above the page, primary at 7%, scrolls away.
    const body = /@layer base\s*\{[\s\S]*?\n {2}body\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(body).toMatch(
      /background-image:\s*radial-gradient\(\s*1400px 520px at 50% -160px,\s*color-mix\(in oklab, var\(--colors-primary\) 7%, transparent\),\s*transparent 70%\s*\)/,
    );
    expect(body).toMatch(/background-repeat:\s*no-repeat/);
    expect(css).not.toMatch(/background-attachment:\s*fixed/);
    expect(css).toMatch(
      /@media \(forced-colors: active\), print\s*\{\s*body\s*\{\s*background-image:\s*none;?\s*\}/,
    );
  });

  it("prints a print root alone, on A4 pages that each keep their own margins", () => {
    // Unlayered, so the hiding beats every component recipe. The margins are the page's own, so
    // the second and later pages of a long invoice keep them too (Safari ignored the sheet's
    // padding past the first page).
    expect(unlayered).toMatch(
      /@page flump-document\s*\{\s*size:\s*A4;\s*margin:\s*14mm 16mm;\s*\}/,
    );
    expect(unlayered).not.toMatch(/@page flump-document\s*\{[^}]*margin:\s*0;/);
    expect(unlayered).toContain(
      "html:has([data-print-root])\n    :is(body *):not([data-print-root], [data-print-root] *, :has([data-print-root])) {\n    display: none !important;",
    );
    // The elements that hold the sheet (the dialog and its overlay) stop being a fixed, scrolling box.
    expect(unlayered).toMatch(
      /html:has\(\[data-print-root\]\) :has\(\[data-print-root\]\) \{\s*page: flump-document;\s*position: static !important;[^}]*max-height: none !important;\s*overflow: visible !important;/,
    );
    expect(unlayered).toMatch(/\[data-print-root\] \{\s*page: flump-document;/);
  });

  it("gives the print root the system's Canvas and CanvasText in forced colours", () => {
    expect(unlayered).toMatch(
      /@media \(forced-colors: active\) \{\s*\[data-print-root\] \{\s*background: Canvas !important;\s*color: CanvasText !important;/,
    );
    expect(unlayered).toMatch(
      /@media print and \(forced-colors: active\) \{\s*html:has\(\[data-print-root\]\),\s*html:has\(\[data-print-root\]\) :has\(\[data-print-root\]\) \{\s*background: Canvas !important;/,
    );
  });
});

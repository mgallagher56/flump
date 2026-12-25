import { Landmark, PiggyBank } from "@flump/icons/web";
import { materialGradients, stampShadows } from "@flump/tokens";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { APP_LOOK_CSS, appLookRule } from "../../testing/appLookRules";
import { ICON_TILE_DOMAIN_TONE, ICON_TILE_SIZES, IconTile, stampGlyphPx } from "./IconTile";
import { AREA_INK, areaInkGlobalCss } from "./IconTile.areaInk";
import { iconTile } from "./IconTile.styles";

const tileOf = (container: HTMLElement) => domAs(container.firstElementChild, HTMLElement);
const glyphOf = (container: HTMLElement) => domAs(container.querySelector("svg"), SVGSVGElement);
/** The web app's stamp (app-look.css), keyed on the tile's data attributes. */
const STAMP = ':where([data-look="app"]) span[data-tile-tone] {';
const ink = (tone: string) => appLookRule(`[data-tile-tone="${tone}"] {`)["--stamp-ink"];

describe("IconTile", () => {
  it("maps each domain to its one colour (the area map is unchanged)", () => {
    expect(ICON_TILE_DOMAIN_TONE).toEqual({
      "net-worth": "teal",
      mortgage: "teal",
      pension: "sky",
      savings: "sage",
      debt: "apricot",
      pay: "rose",
      tax: "violet",
      budget: "rose",
      accounts: "accent",
    });
  });

  it("draws debt in apricot ink, never rose", () => {
    const { container } = render(<IconTile domain="debt" icon={Landmark} />);
    expect(tileOf(container).getAttribute("data-tile-tone")).toBe("apricot");
    expect(ink("apricot")).toBe("var(--colors-chart-series3)");
  });

  it.each([
    ["teal", "var(--colors-chart-series1)"],
    ["sage", "var(--colors-chart-series2)"],
    ["apricot", "var(--colors-chart-series3)"],
    ["violet", "var(--colors-chart-series4)"],
    ["rose", "var(--colors-chart-series5)"],
    ["sky", "var(--colors-chart-series6)"],
    ["slate", "var(--colors-chart-other)"],
    ["accent", "var(--colors-chart-accounts)"],
  ] as const)("inks the %s stamp with %s", (tone, expected) => {
    const { container } = render(<IconTile icon={Landmark} tone={tone} />);
    expect(tileOf(container).getAttribute("data-tile-tone")).toBe(tone);
    expect(ink(tone)).toBe(expected);
  });

  it("inks a neutral tile with the page's area ink, falling back to primary", () => {
    const { container } = render(<IconTile icon={Landmark} />);
    expect(tileOf(container).getAttribute("data-tile-tone")).toBe("neutral");
    expect(ink("neutral")).toBe("var(--area-ink, var(--colors-primary))");
  });

  it("draws the stamp: a round paper seal from the stamp tokens, no tint", () => {
    const { container } = render(<IconTile domain="savings" icon={PiggyBank} />);
    expect(tileOf(container).getAttribute("data-tile-tone")).toBe("sage");
    expect(appLookRule(STAMP)).toEqual({
      "border-width": "0",
      "border-radius": "var(--radii-full)",
      color: "var(--stamp-ink)",
      background: "var(--gradients-stamp-seal)",
      "box-shadow": "var(--shadows-stamp)",
    });
    // The seal: the ring in the glyph's ink (the tile's colour is the ink), 40% light, 50% dark,
    // over the paper and its lit point; the rim, press and drop from the stamp colours.
    const seal = materialGradients.stampSeal.value;
    expect(seal.base).toContain("color-mix(in oklab, currentColor 40%, transparent) 61% 63%");
    expect(seal._dark).toContain("color-mix(in oklab, currentColor 50%, transparent) 61% 63%");
    expect(seal.base).toContain(
      "{colors.material.stamp.highlight}, {colors.material.stamp.paper} 70%",
    );
    const shadow = stampShadows.stamp.value.base;
    expect(shadow).toContain("{colors.material.stamp.edge}");
    expect(shadow).toContain("{colors.material.stamp.press}");
    expect(shadow).toContain("{colors.material.stamp.shade}");
  });

  it("keeps the marketing tile outside the web app: 40px, rounded, on the tint", () => {
    const style = iconTile.raw({ tone: "sage" });
    expect(style.borderRadius).toBe("lg");
    expect(style.color).toBe("text.primary");
    expect(style.backgroundColor).toBe("surface.tint.sage");
    expect(style.width).toBe("40px");
    expect(iconTile.raw({ tone: "rose", colouredIcon: true }).color).toBe("chart.series5");
  });

  it("is 40px by default with the 20px glyph, solid, in the web app", () => {
    const { container } = render(<IconTile icon={Landmark} />);
    expect(tileOf(container).getAttribute("data-size")).toBe("40");
    expect(glyphOf(container).getAttribute("width")).toBe("20");
    // The stamp's 2.1 is CSS that outranks a lucide svg's 1.75 attribute (the marketing tile's).
    // A stamp glyph shows its solid form; its line form, which only forced colours shows, is 1.75.
    const glyph = glyphOf(container);
    expect(glyph.getAttribute("data-form")).toBe("auto");
    expect(glyph.querySelector('g[data-glyph-form="line"]')?.getAttribute("display")).toBe("none");
    expect(glyph.querySelector('g[data-glyph-form="line"] > g')?.getAttribute("stroke-width")).toBe(
      "1.75",
    );
    expect(
      glyph.querySelector('g[data-glyph-form="solid"] path[fill="currentColor"]'),
    ).not.toBeNull();
    expect(appLookRule("span[data-tile-tone] > svg {")["stroke-width"]).toBe("2.1");
  });

  it("takes the sizes 16 to 40", () => {
    expect(ICON_TILE_SIZES).toEqual([16, 20, 24, 32, 40]);
  });

  it.each([
    // Worked by hand from the sheet's rule (spec 3.3): round(size x 0.78) at 16 and 20,
    // round(size x 0.58) from 24; the 40px app tile keeps the 20px glyph.
    [16, 12], // 16 x 0.78 = 12.48
    [20, 16], // 20 x 0.78 = 15.6
    [24, 14], // 24 x 0.58 = 13.92
    [32, 19], // 32 x 0.58 = 18.56
  ] as const)("at %ipx draws a %ipx glyph", (size, glyph) => {
    expect(stampGlyphPx(size)).toBe(glyph);
    const { container } = render(<IconTile icon={Landmark} size={size} />);
    expect(tileOf(container).getAttribute("data-size")).toBe(String(size));
    expect(appLookRule(`span[data-tile-tone]:where([data-size="${size}"])`)).toEqual({
      width: `${size}px`,
      height: `${size}px`,
    });
    expect(glyphOf(container).getAttribute("width")).toBe(String(glyph));
  });

  it("draws the ring at every size, with no ringless variant left in the look", () => {
    // Coordinator ruling, 2 Dec 2026: the ring at every size, as the approved reference shows.
    for (const size of ICON_TILE_SIZES) {
      const { container, unmount } = render(<IconTile icon={Landmark} size={size} />);
      expect(tileOf(container).hasAttribute("data-ring")).toBe(false);
      unmount();
    }
    expect(APP_LOOK_CSS).not.toContain("data-ring");
    expect(appLookRule(STAMP).background).toBe("var(--gradients-stamp-seal)");
  });

  it("lets an explicit tone override the domain", () => {
    const { container } = render(<IconTile domain="debt" icon={Landmark} tone="teal" />);
    expect(tileOf(container).getAttribute("data-tile-tone")).toBe("teal");
  });

  it("draws the glyph in the ink in the web app whether or not colouredIcon is set", () => {
    const { container } = render(<IconTile colouredIcon icon={Landmark} tone="rose" />);
    // colouredIcon colours only the marketing tile's glyph (an atomic class); the stamp's colour
    // rule weighs one attribute and one element, so the ink wins in the web app.
    expect(tileOf(container).className).toContain("c_chart.series5");
    expect(appLookRule(STAMP).color).toBe("var(--stamp-ink)");
  });

  it("washes a Settings tile with its own ink, by a rule that forced colours and print still undo", () => {
    const wash =
      ':where(#settings-page) span[data-tile-tone]:where(:not([data-tile-tone="neutral"])) {';
    expect(appLookRule(wash).background).toContain("var(--stamp-ink) 16%");
    const at = APP_LOOK_CSS.indexOf(wash);
    expect(at).toBeGreaterThan(APP_LOOK_CSS.indexOf(STAMP));
    expect(at).toBeLessThan(APP_LOOK_CSS.indexOf("@media (forced-colors: active)"));
    expect(at).toBeLessThan(APP_LOOK_CSS.indexOf("@media print"));
  });

  it("drops the paper, shadow and glint in forced colours, glyph in CanvasText", () => {
    const forced = "@media (forced-colors: active)";
    expect(appLookRule(':where([data-look="app"]) span[data-tile-tone] {', forced)).toEqual({
      background: "none",
      "box-shadow": "none",
      "border-width": "1px",
      "border-style": "solid",
      "border-color": "CanvasText",
      color: "CanvasText",
    });
    expect(appLookRule("span[data-tile-tone] > svg {", forced)).toEqual({ filter: "none" });
    // In a link the ring and glyph keep the link's LinkText, after the CanvasText rule.
    const inLink = ':where([data-look="app"] a:not([data-variant])) span[data-tile-tone] {';
    expect(appLookRule(inLink, forced)).toEqual({ "border-color": "LinkText", color: "LinkText" });
    const at = (text: string) => APP_LOOK_CSS.indexOf(text, APP_LOOK_CSS.indexOf(forced));
    expect(at(inLink)).toBeGreaterThan(at(':where([data-look="app"]) span[data-tile-tone] {'));
    expect(appLookRule("span[data-tile-tone] {", "@media print")).toEqual({
      background: "none",
      "box-shadow": "none",
    });
  });

  it("is decorative by default and named when given a label", () => {
    const { container, rerender } = render(<IconTile domain="pension" icon={PiggyBank} />);
    expect(tileOf(container).getAttribute("aria-hidden")).toBe("true");
    expect(glyphOf(container).getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("img")).toBeNull();
    rerender(<IconTile domain="pension" icon={PiggyBank} label="Pension" />);
    expect(screen.getByRole("img", { name: "Pension" }).getAttribute("aria-hidden")).toBeNull();
  });

  it("uses no inline styles", () => {
    const { container } = render(<IconTile domain="mortgage" icon={Landmark} />);
    expect(container.querySelector("[style]")).toBeNull();
  });
});

describe("area inks", () => {
  it("gives each page area its ink, as spec 3.1 lists (debt apricot, never rose)", () => {
    expect(AREA_INK).toEqual({
      accounts: "chart.accounts",
      budget: "chart.series5",
      pay: "chart.series5",
      debt: "chart.series3",
      savings: "chart.series2",
      pension: "chart.series6",
      mortgage: "chart.series1",
      home: "chart.series1",
      settings: "chart.series1",
      other: "chart.series1",
    });
  });

  it("sets --area-ink on each [data-area] in global CSS", () => {
    expect(areaInkGlobalCss['[data-area="debt"]']).toEqual({
      "--area-ink": "token(colors.chart.series3)",
    });
    expect(areaInkGlobalCss['[data-area="accounts"]']).toEqual({
      "--area-ink": "token(colors.chart.accounts)",
    });
    expect(Object.keys(areaInkGlobalCss)).toHaveLength(10);
  });
});

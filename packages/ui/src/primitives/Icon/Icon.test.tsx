import { Info, TrendingUp } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import { render, screen } from "@testing-library/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronDownIcon,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Minus,
  X,
} from "lucide-react";
import { describe, expect, it } from "vite-plus/test";
import { domAs } from "../../testing";
import { APP_LOOK_CSS, appLookRule } from "../../testing/appLookRules";
import { Icon } from "./Icon";
import { ICON_STROKE_WIDTH, STAMP_STROKE_WIDTH } from "./Icon.styles";

/** The small stamp's rules in app-look.css (the web app's look only). */
const STAMP = 'svg[data-stamp="small"]';
const DIRECTION_CLASSES = (APP_LOOK_CSS.match(/:where\(:not\(([^)]*)\)\)/)?.[1] ?? "")
  .split(",")
  .map((name) => name.trim().slice(1));

const lineFormOf = (container: HTMLElement) =>
  container.querySelector('svg > g[data-glyph-form="line"] > g');

const classOf = (glyph: IconComponent) =>
  [...(render(<Icon icon={glyph} />).container.querySelector("svg")?.classList ?? [])].find(
    (name) => name.startsWith("lucide-"),
  ) ?? "";

describe("Icon", () => {
  it("is aria-hidden when it has no label", () => {
    const { container } = render(<Icon icon={TrendingUp} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("role")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("exposes role img and the label when labelled", () => {
    render(<Icon icon={TrendingUp} label="Trending up" />);
    const img = screen.getByRole("img", { name: "Trending up" });
    expect(img.getAttribute("aria-hidden")).toBeNull();
  });

  it("maps size to 16/20/24 and defaults to 20", () => {
    const { container, rerender } = render(<Icon icon={TrendingUp} size="sm" />);
    expect(container.querySelector("svg")?.getAttribute("width")).toBe("16");
    rerender(<Icon icon={TrendingUp} size="lg" />);
    expect(container.querySelector("svg")?.getAttribute("width")).toBe("24");
    rerender(<Icon icon={TrendingUp} />);
    expect(container.querySelector("svg")?.getAttribute("width")).toBe("20");
  });

  it("uses the token stroke width by default and allows override", () => {
    // A direction glyph from lucide-react takes it on the svg.
    const { container, rerender } = render(<Icon icon={ArrowUp} />);
    expect(container.querySelector("svg")?.getAttribute("stroke-width")).toBe(
      String(ICON_STROKE_WIDTH),
    );
    rerender(<Icon icon={ArrowUp} strokeWidth={2.5} />);
    expect(container.querySelector("svg")?.getAttribute("stroke-width")).toBe("2.5");
    // A stamp glyph takes it on its line form only; its solid form keeps its own weights.
    rerender(<Icon icon={TrendingUp} />);
    expect(lineFormOf(container)?.getAttribute("stroke-width")).toBe(String(ICON_STROKE_WIDTH));
    rerender(<Icon icon={TrendingUp} strokeWidth={2.5} />);
    expect(lineFormOf(container)?.getAttribute("stroke-width")).toBe("2.5");
  });

  it("draws a stamp glyph's solid form, with its line form for primary buttons and forced colours", () => {
    const { container } = render(<Icon icon={Info} stamp="small" />);
    const svg = domAs(container.querySelector("svg"), SVGSVGElement);
    expect(svg.getAttribute("data-form")).toBe("auto");
    expect(svg.querySelector('g[data-glyph-form="solid"]')?.getAttribute("display")).toBeNull();
    expect(svg.querySelector('g[data-glyph-form="line"]')?.getAttribute("display")).toBe("none");
    const primary = '[data-variant="primary"]) svg[data-form="auto"] > g[data-glyph-form=';
    expect(appLookRule(`${primary}"solid"]`)).toEqual({ display: "none" });
    expect(appLookRule(`${primary}"line"]`)).toEqual({ display: "inline" });
    const forced = "@media (forced-colors: active)";
    const auto = 'svg[data-form="auto"] > g[data-glyph-form=';
    expect(appLookRule(`${auto}"solid"]`, forced)).toEqual({ display: "none" });
    expect(appLookRule(`${auto}"line"]`, forced)).toEqual({ display: "inline" });
  });

  it("draws no stamp unless asked", () => {
    const { container } = render(<Icon icon={Info} size="sm" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("data-stamp")).toBeNull();
    expect(svg?.hasAttribute("data-stamp-stroke")).toBe(false);
  });

  it("draws the small stamp on opt-in: a disc grown into the padding, stroke 2.2", () => {
    const { container } = render(<Icon icon={Info} size="sm" stamp="small" />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("data-stamp")).toBe("small");
    // The 2.2 stroke is CSS under the web app's look, outranking a direction glyph's plain 1.75
    // attribute, so the marketing site's glyph stays plain. A stamp glyph's line form carries 1.75.
    expect(STAMP_STROKE_WIDTH).toBe(2.2);
    expect(lineFormOf(container)?.getAttribute("stroke-width")).toBe("1.75");
    expect(svg?.hasAttribute("data-stamp-stroke")).toBe(true);
    expect(appLookRule("svg[data-stamp-stroke]")["stroke-width"]).toBe(String(STAMP_STROKE_WIDTH));
    // The glyph box stays 16px: 3px of padding and -3px of margin, so the control never grows.
    expect(svg?.getAttribute("width")).toBe("16");
    expect(appLookRule(STAMP)).toEqual({
      "box-sizing": "content-box",
      padding: "3px",
      margin: "-3px",
      "border-radius": "var(--radii-full)",
      background: "var(--gradients-stamp-disc)",
      "box-shadow": "var(--shadows-stamp-small)",
    });
  });

  it("lets an explicit stroke width win over the stamp's", () => {
    const { container } = render(<Icon icon={Info} stamp="small" strokeWidth={3} />);
    const svg = container.querySelector("svg");
    expect(lineFormOf(container)?.getAttribute("stroke-width")).toBe("3");
    expect(svg?.hasAttribute("data-stamp-stroke")).toBe(false);
  });

  it.each([
    ["ChevronDown", ChevronDown],
    ["ChevronUp", ChevronUp],
    ["ChevronLeft", ChevronLeft],
    ["ChevronRight", ChevronRight],
    ["ArrowRight", ArrowRight],
    ["ArrowLeft", ArrowLeft],
    ["ArrowUp", ArrowUp],
    ["ArrowDown", ArrowDown],
    ["X", X],
    ["Check", Check],
    ["ExternalLink", ExternalLink],
    ["Minus", Minus],
  ] as const)("never stamps the direction glyph %s", (_name, glyph) => {
    const { container } = render(<Icon icon={glyph} stamp="small" />);
    const svg = domAs(container.querySelector("svg"), SVGSVGElement);
    // The stamp's rules skip the glyph by its Lucide class, so it stays a plain line.
    const glyphClass = [...svg.classList].find((name) => name.startsWith("lucide-")) ?? "";
    expect(DIRECTION_CLASSES).toContain(glyphClass);
    expect(svg.getAttribute("stroke-width")).toBe(String(ICON_STROKE_WIDTH));
  });

  it("lists exactly the twelve direction glyphs", () => {
    expect(DIRECTION_CLASSES).toHaveLength(12);
    expect(DIRECTION_CLASSES).not.toContain(classOf(Info));
    // Lucide's own aliases draw the canonical class, so they stay plain too.
    expect(DIRECTION_CLASSES).toContain(classOf(ChevronDownIcon));
  });

  it("keeps a stamped icon's accessibility: hidden when decorative, named when labelled", () => {
    const { container, rerender } = render(<Icon icon={Info} stamp="small" />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("img")).toBeNull();
    rerender(<Icon icon={Info} label="Information" stamp="small" />);
    expect(screen.getByRole("img", { name: "Information" }).getAttribute("aria-hidden")).toBeNull();
  });

  it("plain in forced colours: no disc or shadow, glyph CanvasText, ButtonText in a button", () => {
    const { container } = render(<Icon icon={Info} stamp="small" />);
    expect(container.querySelector("svg")?.getAttribute("data-stamp")).toBe("small");
    const forced = "@media (forced-colors: active)";
    expect(appLookRule(STAMP, forced)).toEqual({
      background: "none",
      "box-shadow": "none",
      color: "CanvasText",
    });
    expect(appLookRule("a[data-variant])) svg[data-stamp", forced)).toEqual({
      color: "ButtonText",
    });
  });

  it("keeps LinkText for a stamped icon inside a link in forced colours", () => {
    const forced = "@media (forced-colors: active)";
    const link = ':where([data-look="app"] a:not([data-variant])) svg[data-stamp="small"]';
    expect(appLookRule(link, forced)).toEqual({ color: "LinkText" });
    // Same weight as the CanvasText rule (0,1,1), so it must come after it to win.
    const at = (text: string) => APP_LOOK_CSS.indexOf(text, APP_LOOK_CSS.indexOf(forced));
    expect(at(link)).toBeGreaterThan(at(STAMP));
  });

  it("merges a custom className", () => {
    const { container } = render(<Icon icon={TrendingUp} className="extra" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("extra");
  });
});

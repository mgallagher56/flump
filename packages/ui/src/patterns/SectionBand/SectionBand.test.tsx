import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { appLookRule } from "../../testing/appLookRules";
import { materialGradients } from "../../tokens";
import { SectionBand, type SectionBandTone } from "./SectionBand";
import { sectionBandRecipe } from "./SectionBand.styles";

describe("SectionBand", () => {
  it("labels a marketing band with its h2 and marks its tone", () => {
    render(
      <SectionBand id="example" subtitle="One line." title="A section" tone="teal">
        <p>Body</p>
      </SectionBand>,
    );
    const section = screen.getByRole("region", { name: "A section" });
    expect(section.getAttribute("id")).toBe("example");
    expect(section.getAttribute("data-tone-band")).toBe("teal");
    expect(screen.getByRole("heading", { level: 2, name: "A section" })).toBeDefined();
    expect(screen.getByText("One line.")).toBeDefined();
    expect(screen.getByText("Body")).toBeDefined();
  });

  it.each<SectionBandTone>(["canvas", "card", "teal", "hero", "contrast"])(
    "renders the %s tone",
    (tone) => {
      render(
        <SectionBand id={`band-${tone}`} title={`Band ${tone}`} tone={tone}>
          <p>Body</p>
        </SectionBand>,
      );
      expect(
        screen.getByRole("region", { name: `Band ${tone}` }).getAttribute("data-tone-band"),
      ).toBe(tone);
    },
  );

  it("gives the charcoal contrast band a border.section top edge in dark only", () => {
    render(
      <SectionBand id="band-edge" title="Band edge" tone="contrast">
        <p>Body</p>
      </SectionBand>,
    );
    const band = screen.getByRole("region", { name: "Band edge" });
    expect(band.className).toContain("bd-t-c_border.section");
    expect(band.className).toContain("dark:bd-t-w_1px");
    expect(band.className).toContain("bd-t-w_0");
  });

  it("uses a heading inside the children as the label when there is no title", () => {
    render(
      <SectionBand id="plain" labelledBy="inner">
        <h2 id="inner">Inner heading</h2>
      </SectionBand>,
    );
    expect(screen.getByRole("region", { name: "Inner heading" })).toBeDefined();
  });

  it("app variant renders a left-aligned labelled section with a muted description", () => {
    render(
      <SectionBand
        id="stand"
        subtitle="Your figures this month."
        title="Where you stand"
        variant="app"
      >
        <div>Body</div>
      </SectionBand>,
    );
    const section = screen.getByRole("region", { name: "Where you stand" });
    expect(section.hasAttribute("data-tone-band")).toBe(false);
    expect(screen.getByRole("heading", { level: 2, name: "Where you stand" })).toBeDefined();
    expect(screen.getByText("Your figures this month.")).toBeDefined();
  });
});

describe("SectionBand app variant headings", () => {
  it("shows a title given without a subtitle", () => {
    render(<SectionBand id="sb" title="Your accounts" variant="app" />);
    expect(screen.getByRole("heading", { level: 2, name: "Your accounts" })).toBeDefined();
  });
});

describe("SectionBand grain (G1; app redesign 2.4, no reference)", () => {
  type Style = Record<string, any>;

  it("has no grain unless asked, so marketing bands are unchanged", () => {
    expect((sectionBandRecipe.raw({ tone: "card" }) as Style).backgroundImage).toBeUndefined();
    render(<SectionBand data-testid="b" title="Plain" tone="card" />);
    expect(screen.getByTestId("b").getAttribute("data-grain")).toBeNull();
  });

  it("a card band takes the tile over the figure card's sheen", () => {
    expect(
      appLookRule(
        'section[data-tone-band]:where([data-grain="standard"]):where([data-tone-band="card"], [data-tone-band="teal"]) {',
      ),
    ).toEqual({
      "background-image": "var(--grain-standard, none), var(--gradients-sheen)",
      "--colors-text-secondary": "var(--colors-text-on-card-secondary)",
    });
    expect(materialGradients.sheen.value.base).toContain("{colors.text.onContrast} 5%");
    for (const media of ["@media (forced-colors: active)", "@media print"]) {
      expect(appLookRule("section[data-tone-band]:where([data-grain]) {", media)).toEqual({
        "background-image": "none",
      });
    }
  });

  it("a hero band takes the hero's lit corners under the figure tile", () => {
    expect(
      appLookRule(
        'section[data-tone-band]:where([data-grain="figure"]):where([data-tone-band="hero"]) {',
      ),
    ).toEqual({ "background-image": "var(--grain-figure, none), var(--gradients-hero)" });
  });

  it("never grains the canvas band", () => {
    render(<SectionBand data-testid="c" grain="standard" title="Canvas" tone="canvas" />);
    expect(screen.getByTestId("c").getAttribute("data-grain")).toBeNull();
    render(<SectionBand data-testid="h" grain="figure" title="Hero" tone="hero" />);
    expect(screen.getByTestId("h").getAttribute("data-grain")).toBe("figure");
  });
});
